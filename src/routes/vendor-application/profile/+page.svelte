<script lang="ts">
  import { onMount } from 'svelte';
  import { auth, db } from '$lib/firebase';
  import { doc, setDoc, getDoc } from 'firebase/firestore';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import {
    validateBusinessName,
    validateContactName,
    validatePhone,
    FIELD_LIMITS
  } from '$lib/utils/vendorValidation';

  export let data: {
    user: any;
    userDoc: any;
  };

  let submitting = false;
  let isEditing = false;
  let user: any = data.user;
  
  // Form data
  let businessName = '';
  let contactName = '';
  let email = ''; // Read-only, cannot be changed
  let phone = '';
  let logoFile: File | null = null;
  let logoUrl = '';
  let logoPreview = '';
  let uploadingLogo = false;
  let clickingUpload = false;
  let removingLogo = false;
  
  let formErrors: Record<string, string> = {};
  let successMessage = '';
  let errorMessage = '';

  onMount(() => {
    // Initialize data from server
    if (data.userDoc) {
      const userData = data.userDoc;
      email = userData.email || user.email || ''; // Read-only
      
      // Pre-fill form with existing data
      if (userData.businessName) businessName = userData.businessName;
      if (userData.contactName) contactName = userData.contactName;
      if (userData.phone) phone = userData.phone;
      if (userData.logoUrl) {
        logoUrl = userData.logoUrl;
        logoPreview = userData.logoUrl;
      }
      
      console.log('✅ Loaded vendor applicant profile data');
    }
  });

  function handleLogoUpload(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    
    if (!file) return;
    
    uploadingLogo = true;
    
    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      formErrors.logo = 'Please select a valid image file (JPEG, PNG, or WebP)';
      uploadingLogo = false;
      return;
    }
    
    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      formErrors.logo = 'Logo file size must be less than 5MB';
      uploadingLogo = false;
      return;
    }
    
    logoFile = file;
    delete formErrors.logo;
    
    const reader = new FileReader();
    reader.onload = async (e) => {
      await new Promise(resolve => setTimeout(resolve, 500));
      logoPreview = e.target?.result as string;
      uploadingLogo = false;
    };
    reader.onerror = () => {
      formErrors.logo = 'Failed to read file. Please try again.';
      uploadingLogo = false;
    };
    reader.readAsDataURL(file);
  }

  async function removeLogo() {
    removingLogo = true;
    
    await new Promise(resolve => setTimeout(resolve, 300));
    
    logoFile = null;
    logoPreview = '';
    logoUrl = '';
    delete formErrors.logo;
    
    const fileInput = document.getElementById('logo') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
    
    removingLogo = false;
  }

  function handleUploadAreaClick() {
    clickingUpload = true;
    const fileInput = document.getElementById('logo') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
    setTimeout(() => {
      clickingUpload = false;
    }, 200);
  }

  async function uploadLogo(): Promise<string | null> {
    if (!logoFile || !user) return null;
    
    uploadingLogo = true;
    
    try {
      console.log('📤 Uploading logo via Cloud Function...');
      
      const { uploadVendorLogoViaCloudFunction } = await import('$lib/utils');
      const downloadURL = await uploadVendorLogoViaCloudFunction(logoFile, user.uid);
      
      console.log('✅ Logo uploaded successfully:', downloadURL);
      toast.success('Logo uploaded successfully!');
      return downloadURL;
    } catch (error: any) {
      console.error('Error uploading logo:', error);
      
      if (error?.message?.includes('Invalid file type')) {
        toast.error('Invalid file type. Please select a JPEG, PNG, or WebP image.');
      } else if (error?.message?.includes('File size too large')) {
        toast.error('File is too large. Please select an image smaller than 5MB.');
      } else if (error?.message?.includes('Must be authenticated')) {
        toast.error('Please sign in again to upload files');
      } else {
        toast.error('Failed to upload logo. Please try again.', { duration: 6000 });
      }
      
      return null;
    } finally {
      uploadingLogo = false;
    }
  }

  function validateForm() {
    formErrors = {};
    
    const businessNameResult = validateBusinessName(businessName);
    if (!businessNameResult.isValid) {
      formErrors.businessName = businessNameResult.error!;
    }
    
    const contactNameResult = validateContactName(contactName);
    if (!contactNameResult.isValid) {
      formErrors.contactName = contactNameResult.error!;
    }
    
    // Email is read-only, no validation needed
    
    if (phone.trim()) {
      const phoneResult = validatePhone(phone);
      if (!phoneResult.isValid) {
        formErrors.phone = phoneResult.error!;
      }
    }
    
    return Object.keys(formErrors).length === 0;
  }

  // Real-time validation handlers
  function handleBusinessNameInput() {
    if (businessName.trim()) {
      const result = validateBusinessName(businessName);
      if (!result.isValid) {
        formErrors.businessName = result.error!;
      } else {
        delete formErrors.businessName;
      }
      formErrors = formErrors;
    }
  }

  function handleContactNameInput() {
    if (contactName.trim()) {
      const result = validateContactName(contactName);
      if (!result.isValid) {
        formErrors.contactName = result.error!;
      } else {
        delete formErrors.contactName;
      }
      formErrors = formErrors;
    }
  }

  function handlePhoneInput() {
    if (phone.trim()) {
      const result = validatePhone(phone);
      if (!result.isValid) {
        formErrors.phone = result.error!;
      } else {
        delete formErrors.phone;
      }
      formErrors = formErrors;
    }
  }

  const handleEdit = async () => {
    if (!isEditing) {
      isEditing = true;
      successMessage = '';
      errorMessage = '';
      return;
    }

    if (!validateForm() || !user) return;
    
    submitting = true;
    
    try {
      let finalLogoUrl = logoUrl;
      
      // Upload new logo if selected (logo is optional)
      if (logoFile) {
        console.log('🔄 New logo file selected, starting upload...');
        const uploadedUrl = await uploadLogo();
        if (uploadedUrl) {
          finalLogoUrl = uploadedUrl;
          console.log('✅ Logo uploaded, URL:', uploadedUrl);
        } else {
          console.warn('⚠️ Logo upload failed, but continuing with form submission (logo is optional)');
          toast.warning('Logo upload failed, but your other profile changes will be saved.', { 
            duration: 5000 
          });
          // Continue with form submission even if logo upload fails
        }
      }
      
      console.log('💾 Saving profile data to Firestore...');
      
      const profileData = {
        businessName: businessName.trim(),
        contactName: contactName.trim(),
        email: email.trim(), // Email is read-only, won't change
        phone: phone.trim(),
        role: 'vendor-applicant',
        profileCompleted: true,
        profileCompletedAt: new Date(),
        updatedAt: new Date(),
        logoUrl: finalLogoUrl
      } as any;
      
      await setDoc(doc(db, 'users', user.uid), profileData, { merge: true });
      
      console.log('✅ Profile saved successfully');
      
      successMessage = '✅ Profile updated successfully!';
      
      isEditing = false;
      
      // Clear success message after 5 seconds
      setTimeout(() => {
        successMessage = '';
      }, 5000);
      
    } catch (error) {
      console.error('❌ Error saving profile:', error);
      errorMessage = 'Failed to save profile. Please try again.';
      
      setTimeout(() => {
        errorMessage = '';
      }, 10000);
    } finally {
      submitting = false;
    }
  };
  
  const handleBack = () => {
    goto('/vendor-application');
  };
</script>

<svelte:head>
  <title>City Services - Vendor Profile</title>
</svelte:head>

<div class="min-h-screen bg-gradient-to-b from-gray-100 via-white to-gray-100 py-10 pt-24">
    <div class="p-6 max-w-2xl mx-auto bg-white bg-opacity-90 rounded-2xl shadow-xl space-y-8 backdrop-blur-md">
      
      <!-- Header -->
      <div class="flex justify-between items-center">
        <span class="text-2xl font-bold text-gray-800">👤 My Profile</span>
        <div class="space-x-3">
          <button 
            on:click={handleEdit} 
            class="px-4 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600 hover:shadow-md transition font-medium disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center space-x-2"
            disabled={submitting}
          >
            {#if submitting}
              <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span>Saving...</span>
            {:else if isEditing}
              <span>💾 Save</span>
            {:else}
              <span>✏️ Edit</span>
            {/if}
          </button>
          <button 
            on:click={handleBack} 
            class="px-4 py-2 rounded-lg bg-gray-200 text-gray-700 hover:bg-gray-300 hover:shadow-md transition font-medium"
          >
            ← Back
          </button>
        </div>
      </div>

      <!-- Success Message -->
      {#if successMessage}
        <div class="p-4 bg-green-50 border-2 border-green-500 rounded-xl shadow-lg animate-fadeIn">
          <p class="text-green-700 font-semibold text-center">{successMessage}</p>
        </div>
      {/if}

      <!-- Error Message -->
      {#if errorMessage}
        <div class="p-4 bg-red-50 border-2 border-red-500 rounded-xl shadow-lg animate-fadeIn">
          <p class="text-red-700 font-semibold text-center">❌ {errorMessage}</p>
        </div>
      {/if}

      <!-- Profile Picture -->
      <div class="flex flex-col items-center space-y-4">
        <div class="relative w-32 h-32 bg-white rounded-full shadow-lg hover:shadow-xl transition-all">
          <img 
            src={logoPreview || "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/defaults%2Fprofile%2Fdefault-profile-picture.jpg?alt=media&token=c277470b-db11-4282-9ae1-32b72cd49e33"} 
            alt="Business Logo" 
            class="w-full h-full object-cover rounded-full border-4 border-gray-300" 
          />
          {#if isEditing && !submitting}
            <div class="absolute inset-0 flex items-center justify-center bg-black/30 rounded-full opacity-0 hover:opacity-100 transition-opacity cursor-pointer" on:click={handleUploadAreaClick} on:keydown={(e) => e.key === 'Enter' && handleUploadAreaClick()} role="button" tabindex="0">
              <span class="text-white text-sm font-medium">Change</span>
            </div>
          {/if}
        </div>
        
        {#if isEditing && !submitting}
          <div class="flex flex-col items-center space-y-2">
            <label class="px-4 py-2 rounded-lg bg-indigo-100 text-indigo-700 hover:bg-indigo-200 cursor-pointer transition font-medium">
              📤 {logoFile ? 'Change Logo' : 'Upload Logo'}
              <input 
                id="logo"
                type="file" 
                accept="image/*" 
                class="hidden"
                on:change={handleLogoUpload}
              />
            </label>
            {#if logoFile}
              <p class="text-sm text-gray-500">Selected: {logoFile.name}</p>
            {/if}
            {#if logoPreview}
              <button 
                type="button" 
                on:click={removeLogo} 
                class="text-sm text-red-600 hover:text-red-800 underline"
                disabled={removingLogo}
              >
                {removingLogo ? 'Removing...' : 'Remove Logo'}
              </button>
            {/if}
          </div>
        {/if}
      </div>

      <!-- Form Fields -->
      <div class="space-y-6">
        <!-- Business Name -->
        <div class="p-4 shadow-lg border-2 border-gray-300 rounded-xl">
          <label for="businessName" class="font-bold text-gray-700">
            🏢 Business Name *
            <span class="text-xs text-gray-500 ml-2 font-normal">({businessName.length}/{FIELD_LIMITS.businessName.max} characters)</span>
          </label>
          <input
            id="businessName"
            class="w-full mt-2 px-4 py-3 rounded-lg bg-white focus:shadow-lg focus:ring-2 focus:ring-blue-300 transition disabled:bg-gray-100 border border-gray-300"
            placeholder="Your Business Name"
            bind:value={businessName}
            on:input={handleBusinessNameInput}
            on:blur={handleBusinessNameInput}
            maxlength={FIELD_LIMITS.businessName.max}
            disabled={!isEditing || submitting}
          />
          {#if formErrors.businessName}
            <p class="mt-1 text-sm text-red-600">{formErrors.businessName}</p>
          {:else}
            <p class="text-xs text-gray-500 mt-1">Letters, numbers, spaces, and basic punctuation only</p>
          {/if}
        </div>

        <!-- Contact Name -->
        <div class="p-4 shadow-lg border-2 border-gray-300 rounded-xl">
          <label for="contactName" class="font-bold text-gray-700">
            👤 Contact Name *
            <span class="text-xs text-gray-500 ml-2 font-normal">({contactName.length}/{FIELD_LIMITS.contactName.max} characters)</span>
          </label>
          <input
            id="contactName"
            class="w-full mt-2 px-4 py-3 rounded-lg bg-white focus:shadow-lg focus:ring-2 focus:ring-green-300 transition disabled:bg-gray-100 border border-gray-300"
            placeholder="Your Full Name"
            bind:value={contactName}
            on:input={handleContactNameInput}
            on:blur={handleContactNameInput}
            maxlength={FIELD_LIMITS.contactName.max}
            disabled={!isEditing || submitting}
          />
          {#if formErrors.contactName}
            <p class="mt-1 text-sm text-red-600">{formErrors.contactName}</p>
          {:else}
            <p class="text-xs text-gray-500 mt-1">Letters, spaces, hyphens, and apostrophes only</p>
          {/if}
        </div>

        <!-- Email -->
        <div class="p-4 shadow-lg border-2 border-gray-300 rounded-xl">
          <label for="email" class="font-bold text-gray-700">
            📧 Email Address *
            <span class="text-xs text-gray-500 ml-2 font-normal">({email.length}/{FIELD_LIMITS.email.max} characters)</span>
          </label>
          <input
            id="email"
            type="email"
            class="w-full mt-2 px-4 py-3 rounded-lg bg-gray-100 focus:shadow-lg focus:ring-2 focus:ring-gray-300 transition border border-gray-300 cursor-not-allowed"
            placeholder="your.email@example.com"
            bind:value={email}
            maxlength={FIELD_LIMITS.email.max}
            readonly
            disabled
          />
          <p class="text-xs text-gray-500 mt-1">Email address cannot be changed for security reasons.</p>
        </div>

        <!-- Phone -->
        <div class="p-4 shadow-lg border-2 border-gray-300 rounded-xl">
          <label for="phone" class="font-bold text-gray-700">
            📞 Phone Number (Optional)
            <span class="text-xs text-gray-500 ml-2 font-normal">({phone.length}/{FIELD_LIMITS.phone.max} characters)</span>
          </label>
          <input
            id="phone"
            class="w-full mt-2 px-4 py-3 rounded-lg bg-white focus:shadow-lg focus:ring-2 focus:ring-purple-300 transition disabled:bg-gray-100 border border-gray-300"
            placeholder="+601234567890"
            bind:value={phone}
            on:input={handlePhoneInput}
            on:blur={handlePhoneInput}
            maxlength={FIELD_LIMITS.phone.max}
            disabled={!isEditing || submitting}
          />
          {#if formErrors.phone}
            <p class="mt-1 text-sm text-red-600">{formErrors.phone}</p>
          {:else}
            <p class="text-xs text-gray-500 mt-1">Digits, spaces, hyphens, plus, and parentheses allowed</p>
          {/if}
        </div>
      </div>

      <!-- Info Banner -->
      <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div class="flex items-center gap-2 mb-2">
          <svg class="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
          </svg>
          <span class="font-medium text-blue-800">Profile Information</span>
        </div>
        <p class="text-sm text-blue-700">
          Keep your profile information up to date. This information will be used for vendor applications and communication.
        </p>
      </div>
    </div>
  </div>

<style>
  input:disabled {
    cursor: not-allowed;
  }
  
  .transition-all {
    transition-property: all;
    transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
    transition-duration: 150ms;
  }
  
  button:active {
    transform: scale(0.98);
  }
  
  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  .animate-fadeIn {
    animation: fadeIn 0.3s ease-in-out;
  }
</style>