<script lang="ts">
  import { onMount } from 'svelte';
  import { auth, db } from '$lib/firebase';
  import { doc, setDoc, getDoc } from 'firebase/firestore';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import CategorySelector from '$lib/components/CategorySelector.svelte';
  import type { VendorCategory } from '$features/shared/types/vendor';
  import {
    validateBusinessName,
    validateContactName,
    validateEmail,
    validatePhone,
    FIELD_LIMITS
  } from '$lib/utils/vendorValidation';

  let loading = false;
  let submitting = false;
  let user: any = null;
  
  // Form data
  let businessName = '';
  let contactName = '';
  let email = '';
  let phone = '';
  let logoFile: File | null = null;
  let logoUrl = '';
  let logoPreview = '';
  let uploadingLogo = false;
  let clickingUpload = false;
  let removingLogo = false;
  let selectedCategories: VendorCategory[] = [];
  let categoryError = '';
  
  let formErrors: Record<string, string> = {};

  onMount(() => {
    const unsubscribe = auth.onAuthStateChanged(async (u) => {
      if (!u) {
        toast.error('Please log in to access vendor profile setup');
        goto('/auth/login');
        return;
      }
      
      user = u;
      email = u.email || '';
      
      // Check if user has vendor-applicant role
      try {
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        if (userDoc.exists()) {
          const userData = userDoc.data();
          if (userData.role !== 'vendor-applicant') {
            toast.error('Access denied. This page is only for vendor applicants.');
            goto('/');
            return;
          }
          
          // Pre-fill form if data exists in user profile
          if (userData.businessName) businessName = userData.businessName;
          if (userData.contactName) contactName = userData.contactName;
          if (userData.phone) phone = userData.phone;
          if (userData.logoUrl) {
            logoUrl = userData.logoUrl;
            logoPreview = userData.logoUrl;
          }
          
          console.log('✅ Pre-filled vendor profile form with existing user data');
        } else {
          toast.error('User profile not found');
          goto('/');
        }
        
        // Also check for existing vendor profile data and merge
        try {
          const vendorDoc = await getDoc(doc(db, 'vendors', u.uid));
          if (vendorDoc.exists()) {
            const vendorData = vendorDoc.data();
            console.log('🔍 Found existing vendor profile, merging data:', vendorData);
            
            // Merge vendor data (vendor data takes precedence)
            if (vendorData.businessName) businessName = vendorData.businessName;
            if (vendorData.contactName) contactName = vendorData.contactName;
            if (vendorData.contactEmail) email = vendorData.contactEmail;
            if (vendorData.contactPhone || vendorData.phone) phone = vendorData.contactPhone || vendorData.phone;
            if (vendorData.logoUrl) {
              logoUrl = vendorData.logoUrl;
              logoPreview = vendorData.logoUrl;
            }
            
            console.log('✅ Merged vendor profile data into form');
          }
        } catch (vendorError) {
          console.log('ℹ️ No existing vendor profile found (this is normal for new vendors)');
        }
      } catch (error) {
        console.error('Error checking user profile:', error);
        toast.error('Failed to load profile');
      }
      
      loading = false;
    });
    
    return unsubscribe;
  });

  function handleLogoUpload(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    
    if (!file) return;
    
    // Show loading state immediately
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
    
    // Create preview with loading indicator
    const reader = new FileReader();
    reader.onload = async (e) => {
      // Ensure loading indicator shows for at least 500ms for better UX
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
    
    // Add a small delay for visual feedback
    await new Promise(resolve => setTimeout(resolve, 300));
    
    logoFile = null;
    logoPreview = '';
    logoUrl = '';
    delete formErrors.logo;
    
    // Clear file input
    const fileInput = document.getElementById('logo') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
    
    removingLogo = false;
  }

  function handleUploadAreaClick() {
    clickingUpload = true;
    // Trigger the file input click
    const fileInput = document.getElementById('logo') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
    // Reset click loading after a brief moment
    setTimeout(() => {
      clickingUpload = false;
    }, 200);
  }

  async function uploadLogo(): Promise<string | null> {
    if (!logoFile || !user) return null;
    
    uploadingLogo = true;
    
    try {
      console.log('📤 Uploading logo via Cloud Function...');
      
      // Use the new Cloud Function approach instead of direct storage
      const { uploadVendorLogoViaCloudFunction } = await import('$lib/utils');
      const downloadURL = await uploadVendorLogoViaCloudFunction(logoFile, user.uid);
      
      console.log('✅ Logo uploaded successfully via Cloud Function:', downloadURL);
      toast.success('Logo uploaded successfully!');
      return downloadURL;
    } catch (error: any) {
      console.error('Error uploading logo:', error);
      console.error('Error message:', error?.message);
      console.error('Full error object:', JSON.stringify(error, null, 2));
      
      // Provide specific, actionable error messages
      let errorMessage = 'Failed to upload logo. ';
      
      // Provide specific error messages
      if (error?.message?.includes('Invalid file type')) {
        toast.error('Invalid file type. Please select a JPEG, PNG, or WebP image.');
      } else if (error?.message?.includes('File size too large')) {
        toast.error('File is too large. Please select an image smaller than 5MB.');
      } else if (error?.message?.includes('Must be authenticated')) {
        toast.error('Please sign in again to upload files');
      } else if (error?.message?.includes('HTTP error')) {
        toast.error('Upload service is temporarily unavailable. Please try again in a few moments.');
      } else {
        errorMessage += error?.message || 'Unknown error occurred.';
        toast.error(errorMessage, { duration: 6000 });
      }
      
      return null;
    } finally {
      uploadingLogo = false;
    }
  }

  function validateForm() {
    formErrors = {};
    
    // Validate business name
    const businessNameResult = validateBusinessName(businessName);
    if (!businessNameResult.isValid) {
      formErrors.businessName = businessNameResult.error!;
    }
    
    // Validate contact name
    const contactNameResult = validateContactName(contactName);
    if (!contactNameResult.isValid) {
      formErrors.contactName = contactNameResult.error!;
    }
    
    // Validate email
    const emailResult = validateEmail(email);
    if (!emailResult.isValid) {
      formErrors.email = emailResult.error!;
    }
    
    // Validate phone (optional)
    if (phone.trim()) {
      const phoneResult = validatePhone(phone);
      if (!phoneResult.isValid) {
        formErrors.phone = phoneResult.error!;
      }
    }
    
    // Validate categories
    if (selectedCategories.length === 0) {
      formErrors.categories = 'Please select at least one category';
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
      formErrors = formErrors; // Trigger reactivity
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
      formErrors = formErrors; // Trigger reactivity
    }
  }

  function handleEmailInput() {
    if (email.trim()) {
      const result = validateEmail(email);
      if (!result.isValid) {
        formErrors.email = result.error!;
      } else {
        delete formErrors.email;
      }
      formErrors = formErrors; // Trigger reactivity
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
      formErrors = formErrors; // Trigger reactivity
    }
  }

  async function handleSubmit() {
    if (!validateForm() || !user) return;
    
    submitting = true;
    
    try {
      let finalLogoUrl = logoUrl; // Use existing logo URL if no new file
      
      // Upload new logo if selected (logo is optional)
      if (logoFile) {
        console.log('🔄 New logo file selected, starting upload...');
        const uploadedUrl = await uploadLogo();
        if (uploadedUrl) {
          finalLogoUrl = uploadedUrl;
          console.log('✅ Logo uploaded, URL:', uploadedUrl);
        } else {
          console.warn('⚠️ Logo upload failed, but continuing with form submission (logo is optional)');
          toast.warning('Logo upload failed, but your profile will be saved without it.', { 
            duration: 5000 
          });
          // Continue with form submission even if logo upload fails
        }
      }
      
      console.log('💾 Saving profile data to Firestore...');
      
      // Update user document with vendor profile information
      const profileData = {
        businessName: businessName.trim(),
        contactName: contactName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        categories: selectedCategories, // Store the full category objects
        role: 'vendor-applicant', // Keep as vendor-applicant until admin approval
        profileCompleted: true,
        profileCompletedAt: new Date(),
        updatedAt: new Date(),
        logoUrl: finalLogoUrl || '' // Logo is optional, use empty string if not provided
      } as any;
      
      await setDoc(doc(db, 'users', user.uid), profileData, { merge: true });
      
      console.log('✅ Profile saved successfully');
      
      // ✅ CRITICAL: Create session cookie after profile completion
      console.log('🔐 Creating session cookie after profile completion...');
      try {
        const idToken = await user.getIdToken();
        const sessionResponse = await fetch('/api/auth/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ token: idToken })
        });
        
        if (sessionResponse.ok) {
          console.log('✅ Session cookie created successfully after profile completion');
        } else {
          console.error('❌ Failed to create session cookie:', await sessionResponse.text());
        }
      } catch (sessionError) {
        console.error('❌ Session cookie creation error:', sessionError);
        // Don't block the flow, just log the error
      }
      
      toast.success('Vendor profile saved successfully! You can now apply for events.', { duration: 5000 });
      
      // Redirect to vendor application page
      goto('/vendor-application');
      
    } catch (error) {
      console.error('❌ Error saving vendor profile:', error);
      toast.error('Failed to save vendor profile. Please try again.', { duration: 5000 });
    } finally {
      submitting = false;
    }
  }
</script>

<svelte:head>
  <title>City Services - Complete Vendor Profile</title>
</svelte:head>

{#if loading}
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <div class="text-center">
      <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-[#024a72] mx-auto mb-4"></div>
      <p class="text-gray-600">Loading your profile...</p>
    </div>
  </div>
{:else}
  <div class="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12 pt-24">
    <div class="max-w-2xl mx-auto px-4">
      <!-- Header -->
      <div class="text-center mb-8">
        <div class="w-16 h-16 bg-gradient-to-r from-[#024a72] to-[#10b982] rounded-full flex items-center justify-center mx-auto mb-4">
          <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
        <h1 class="text-3xl font-bold text-gray-900 mb-2">Complete Your Vendor Profile</h1>
        <p class="text-gray-600">Please fill in your business information to continue with vendor applications</p>
      </div>

      <!-- Form Card -->
      <div class="bg-white rounded-2xl shadow-xl p-8">
        <form on:submit|preventDefault={handleSubmit} class="space-y-6">
          <!-- Business Name -->
          <div>
            <label for="businessName" class="block text-sm font-medium text-gray-700 mb-2">
              Business Name *
              <span class="text-xs text-gray-500 ml-2">({businessName.length}/{FIELD_LIMITS.businessName.max} characters)</span>
            </label>
            <input
              id="businessName"
              type="text"
              bind:value={businessName}
              on:input={handleBusinessNameInput}
              maxlength={FIELD_LIMITS.businessName.max}
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#024a72] focus:border-[#024a72] transition-colors"
              placeholder="Enter your business name"
              class:border-red-500={formErrors.businessName}
              disabled={submitting}
            />
            {#if formErrors.businessName}
              <p class="mt-1 text-sm text-red-600">{formErrors.businessName}</p>
            {:else}
              <p class="mt-1 text-xs text-gray-500">Letters, numbers, spaces, and basic punctuation only (e.g., &, ', ., -)</p>
            {/if}
          </div>

          <!-- Contact Name -->
          <div>
            <label for="contactName" class="block text-sm font-medium text-gray-700 mb-2">
              Contact Name *
              <span class="text-xs text-gray-500 ml-2">({contactName.length}/{FIELD_LIMITS.contactName.max} characters)</span>
            </label>
            <input
              id="contactName"
              type="text"
              bind:value={contactName}
              on:input={handleContactNameInput}
              maxlength={FIELD_LIMITS.contactName.max}
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#024a72] focus:border-[#024a72] transition-colors"
              placeholder="Enter contact person name"
              class:border-red-500={formErrors.contactName}
              disabled={submitting}
            />
            {#if formErrors.contactName}
              <p class="mt-1 text-sm text-red-600">{formErrors.contactName}</p>
            {:else}
              <p class="mt-1 text-xs text-gray-500">Letters, spaces, hyphens, and apostrophes only</p>
            {/if}
          </div>

          <!-- Email -->
          <div>
            <label for="email" class="block text-sm font-medium text-gray-700 mb-2">
              Email Address *
              <span class="text-xs text-gray-500 ml-2">({email.length}/{FIELD_LIMITS.email.max} characters)</span>
            </label>
            <input
              id="email"
              type="email"
              bind:value={email}
              on:input={handleEmailInput}
              maxlength={FIELD_LIMITS.email.max}
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#024a72] focus:border-[#024a72] transition-colors"
              placeholder="Enter your email address"
              class:border-red-500={formErrors.email}
              disabled={submitting}
            />
            {#if formErrors.email}
              <p class="mt-1 text-sm text-red-600">{formErrors.email}</p>
            {/if}
          </div>

          <!-- Phone -->
          <div>
            <label for="phone" class="block text-sm font-medium text-gray-700 mb-2">
              Phone Number
              <span class="text-xs text-gray-500 ml-2">({phone.length}/{FIELD_LIMITS.phone.max} characters)</span>
            </label>
            <input
              id="phone"
              type="tel"
              bind:value={phone}
              on:input={handlePhoneInput}
              maxlength={FIELD_LIMITS.phone.max}
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#024a72] focus:border-[#024a72] transition-colors"
              placeholder="Enter your phone number (optional)"
              class:border-red-500={formErrors.phone}
              disabled={submitting}
            />
            {#if formErrors.phone}
              <p class="mt-1 text-sm text-red-600">{formErrors.phone}</p>
            {:else}
              <p class="mt-1 text-xs text-gray-500">Digits, spaces, hyphens, plus, and parentheses allowed</p>
            {/if}
          </div>

          <!-- Category Selector -->
          <div class:border-red-500={formErrors.categories} class="p-4 border-2 border-gray-200 rounded-lg">
            <CategorySelector bind:selectedCategories bind:error={categoryError} />
            {#if formErrors.categories}
              <p class="mt-2 text-sm text-red-600">{formErrors.categories}</p>
            {/if}
          </div>

          <!-- Business Logo Banner -->
          <div>
            <label for="logo" class="block text-sm font-medium text-gray-700 mb-2">
              Business Logo Banner
            </label>
            <div class="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3">
              <div class="flex items-start">
                <svg class="w-4 h-4 text-amber-600 mt-0.5 mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p class="text-sm text-amber-700">
                  This logo banner will be displayed as the cover image on your vendor landing page once your application is approved. Choose a high-quality image that represents your brand.
                </p>
              </div>
            </div>
            
            {#if logoPreview}
              <!-- Logo Preview -->
              <div class="mb-4">
                <div class="relative inline-block">
                  <img 
                    src={logoPreview} 
                    alt="Logo preview" 
                    class="w-32 h-32 object-cover rounded-lg border-2 border-gray-200"
                    class:opacity-50={removingLogo}
                  />
                  <button
                    type="button"
                    on:click={removeLogo}
                    class="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center text-xs hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={submitting || uploadingLogo || removingLogo}
                  >
                    {#if removingLogo}
                      <div class="animate-spin rounded-full h-3 w-3 border border-white border-t-transparent"></div>
                    {:else}
                      ×
                    {/if}
                  </button>
                </div>
                <p class="text-sm text-gray-500 mt-2">
                  {#if removingLogo}
                    Removing logo...
                  {:else}
                    Click the × to remove and upload a different banner image
                  {/if}
                </p>
              </div>
            {:else}
              <!-- Upload Area -->
              <div class="relative">
                <input
                  id="logo"
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  on:change={handleLogoUpload}
                  class="hidden"
                  disabled={submitting || uploadingLogo}
                />
                <div 
                  class="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-[#024a72] transition-colors cursor-pointer"
                  class:border-red-500={formErrors.logo}
                  class:opacity-50={uploadingLogo || clickingUpload}
                  on:click={handleUploadAreaClick}
                  on:keydown={(e) => e.key === 'Enter' && handleUploadAreaClick()}
                  role="button"
                  tabindex="0"
                >
                  {#if clickingUpload}
                    <div class="flex flex-col items-center">
                      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-[#024a72] mx-auto mb-2"></div>
                      <p class="text-sm font-medium text-gray-600 mb-1">Opening File Browser...</p>
                      <p class="text-xs text-gray-500">Please select your logo banner</p>
                    </div>
                  {:else if uploadingLogo}
                    <div class="flex flex-col items-center">
                      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-[#024a72] mx-auto mb-2"></div>
                      <p class="text-sm font-medium text-gray-600 mb-1">Processing Image...</p>
                      <p class="text-xs text-gray-500">Please wait while we prepare your logo</p>
                    </div>
                  {:else}
                    <svg class="w-8 h-8 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <p class="text-sm font-medium text-gray-600 mb-1">Upload Logo Banner</p>
                    <p class="text-xs text-gray-500">PNG, JPG, WebP up to 5MB • Recommended: 1200x400px</p>
                  {/if}
                </div>
              </div>
            {/if}
            
            {#if formErrors.logo}
              <p class="mt-1 text-sm text-red-600">{formErrors.logo}</p>
            {/if}
            
            {#if uploadingLogo}
              <div class="mt-2 flex items-center text-sm text-blue-600">
                <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
                Uploading logo...
              </div>
            {/if}
            
            <p class="text-xs text-gray-500 mt-2">
              <strong>Optional:</strong> This banner will serve as your vendor page header and help customers identify your brand at events.
            </p>
          </div>

          <!-- Status Information -->
          <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div class="flex items-start">
              <svg class="w-5 h-5 text-blue-600 mt-0.5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <h4 class="text-sm font-medium text-blue-800 mb-1">Vendor Application Process</h4>
                <p class="text-sm text-blue-700">
                  After completing this profile, you can apply for events. Your vendor status will be "vendor-applicant" until admin approval, after which you'll become a full vendor.
                </p>
              </div>
            </div>
          </div>

          <!-- Submit Button -->
          <div class="pt-6">
            <button
              type="submit"
              class="w-full px-6 py-3 bg-gradient-to-r from-[#024a72] to-[#10b982] text-white rounded-lg hover:from-[#024a72]/90 hover:to-[#10b982]/90 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={submitting || uploadingLogo}
            >
              {#if uploadingLogo}
                <div class="flex items-center justify-center">
                  <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                  Uploading Logo...
                </div>
              {:else if submitting}
                <div class="flex items-center justify-center">
                  <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                  Saving Profile...
                </div>
              {:else if uploadingLogo}
                <div class="flex items-center justify-center">
                  <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                  Processing Image...
                </div>
              {:else}
                Complete Profile & Continue
              {/if}
            </button>
            
            <!-- Required Profile Notice -->
            <div class="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <div class="flex items-start">
                <svg class="w-4 h-4 text-amber-600 mt-0.5 mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 19c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                <p class="text-sm text-amber-700">
                  <strong>Profile completion is required</strong> to proceed as a vendor applicant. All mandatory fields must be filled before you can apply for events.
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
{/if}