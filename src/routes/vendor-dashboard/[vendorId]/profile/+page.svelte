<script lang="ts">
  import type { PageData } from './$types';
  import type { Vendor, VendorCategory } from '$features/shared/types/vendor';
  import { uploadVendorLogo } from '$lib/firebase/storage-upload';
  import { uploadVendorDocuments } from '$lib/utils';
  import { vendorDashboardService } from '$features/fnb/services/vendors/vendorDashboardService';
  import { invalidateAll } from '$app/navigation';
  import CategorySelector from '$lib/components/CategorySelector.svelte';
  import { 
    validateBusinessName, 
    validatePhone, 
    validateDescription, 
    validateWebsite, 
    validateSocialMediaUrl,
    FIELD_LIMITS 
  } from '$lib/utils/vendorValidation';

  export let data: PageData;

  // Form state
  let logoFile: File | null = null;
  let logoPreview: string = data.vendorData.logoUrl || '';
  let documentFile: File | null = null;
  let documentPreview: string = '';
  let documentUrls: string[] = data.vendorData.documentUrls || [];
  let businessName: string = data.vendorData.businessName || '';
  let mobileNumber: string = data.vendorData.contactPhone || '';
  let email: string = data.vendorData.contactEmail || '';
  let businessDescription: string = data.vendorData.description || '';
  let facebookURL: string = data.vendorData.socialLinks?.facebook || '';
  let instagramURL: string = data.vendorData.socialLinks?.instagram || '';
  let websiteURL: string = data.vendorData.socialLinks?.website || '';
  let selectedCategories: VendorCategory[] = data.vendorData.categories || [];
  let categoryError = '';

  // UI state
  let isEditing = false;
  let isLoading = false;
  let successMessage = '';
  let errorMessage = '';

  // Reactive: Update form fields when data changes (but not when editing)
  $: if (data.vendorData && !isEditing) {
    console.log('🔄 Reactive update triggered - documentUrls from server:', data.vendorData.documentUrls);
    logoPreview = data.vendorData.logoUrl || '';
    documentUrls = data.vendorData.documentUrls || [];
    businessName = data.vendorData.businessName || '';
    mobileNumber = data.vendorData.contactPhone || '';
    email = data.vendorData.contactEmail || '';
    businessDescription = data.vendorData.description || '';
    facebookURL = data.vendorData.socialLinks?.facebook || '';
    instagramURL = data.vendorData.socialLinks?.instagram || '';
    websiteURL = data.vendorData.socialLinks?.website || '';
    selectedCategories = data.vendorData.categories || [];
    console.log('✅ Local documentUrls updated to:', documentUrls);
  }

  const handleLogoUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    
    // Validate file
    if (!file.type.startsWith('image/')) {
      errorMessage = 'Please upload an image file';
      setTimeout(() => errorMessage = '', 5000);
      return;
    }

    if (file.size > 2 * 1024 * 1024) { // 2MB limit
      errorMessage = 'Image must be less than 2MB';
      setTimeout(() => errorMessage = '', 5000);
      return;
    }

    logoFile = file;
    
    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      logoPreview = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    
    // Validate file - accept common document types
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      errorMessage = 'Please upload a PDF or image file (JPEG, PNG)';
      setTimeout(() => errorMessage = '', 5000);
      return;
    }

    if (file.size > 5 * 1024 * 1024) { // 5MB limit for documents
      errorMessage = 'Document must be less than 5MB';
      setTimeout(() => errorMessage = '', 5000);
      return;
    }

    documentFile = file;
    
    // Create text preview (just show filename for documents)
    documentPreview = file.name;
  };

  const handleRemoveLogo = () => {
    logoFile = null;
    logoPreview = ''; // Clear the logo entirely
  };

  const handleRemoveDocument = () => {
    documentFile = null;
    documentPreview = '';
  };

  const validateForm = () => {
    // Validate business name
    const businessNameResult = validateBusinessName(businessName);
    if (!businessNameResult.isValid) {
      throw new Error(businessNameResult.error);
    }
    
    // Validate mobile number ONLY if it has content (optional field)
    if (mobileNumber && mobileNumber.trim().length > 0) {
      const phoneResult = validatePhone(mobileNumber);
      if (!phoneResult.isValid) {
        throw new Error(phoneResult.error);
      }
    }
    
    // Validate description (optional)
    if (businessDescription.trim()) {
      const descResult = validateDescription(businessDescription);
      if (!descResult.isValid) {
        throw new Error(descResult.error);
      }
    }
    
    // Validate website URL (optional)
    if (websiteURL.trim()) {
      const websiteResult = validateWebsite(websiteURL);
      if (!websiteResult.isValid) {
        throw new Error(websiteResult.error);
      }
    }
    
    // Validate Facebook URL (optional)
    if (facebookURL.trim()) {
      const fbResult = validateSocialMediaUrl(facebookURL);
      if (!fbResult.isValid) {
        throw new Error('Facebook URL: ' + fbResult.error);
      }
    }
    
    // Validate Instagram URL (optional)
    if (instagramURL.trim()) {
      const igResult = validateSocialMediaUrl(instagramURL);
      if (!igResult.isValid) {
        throw new Error('Instagram URL: ' + igResult.error);
      }
    }
  };

  const handleEdit = async () => {
    if (!isEditing) {
      isEditing = true;
      successMessage = '';
      errorMessage = '';
      return;
    }

    try {
      isLoading = true;
      successMessage = '';
      errorMessage = '';
      
      validateForm();
      
      if (!data.vendorData.id || !data.eventId) {
        throw new Error('Vendor ID or Event ID is missing');
      }
      
      const updateData: Partial<Vendor> = {
        logoUrl: logoPreview,
        businessName,
        contactPhone: mobileNumber,
        description: businessDescription,
        documentUrls: documentUrls,
        categories: selectedCategories, // Add categories to update
        socialLinks: {
          facebook: facebookURL,
          instagram: instagramURL,
          website: websiteURL
        }
      };

      // Upload logo if new file selected
      if (logoFile && logoPreview.startsWith('data:')) {
        const timestamp = Date.now();
        const fileName = `logo_${data.vendorData.id}_${timestamp}.${logoFile.type.split('/')[1] || 'png'}`;
        
        try {
          updateData.logoUrl = await uploadVendorLogo(logoPreview, fileName, data.vendorData.id);
          logoFile = null; // Reset after successful upload
        } catch (uploadError) {
          console.error('Failed to upload logo:', uploadError);
          throw new Error('Failed to upload vendor logo. Please try again.');
        }
      }

      // Upload vendor document if new file selected
      if (documentFile) {
        try {
          const reader = new FileReader();
          const documentDataUrl = await new Promise<string>((resolve, reject) => {
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.onerror = () => reject(new Error('Failed to read document file'));
            if (documentFile) {
              reader.readAsDataURL(documentFile);
            } else {
              reject(new Error('No document file selected'));
            }
          });

          const timestamp = Date.now();
          const fileName = `document_${data.vendorData.id}_${timestamp}_${documentFile.name}`;
          
          console.log('📤 Uploading vendor document:', fileName);
          
          const uploadResult = await uploadVendorDocuments(
            [{ dataUrl: documentDataUrl, fileName, fieldName: 'vendorDocument' }],
            data.vendorData.id,
            data.eventId
          );
          
          console.log('✅ Vendor document uploaded successfully', uploadResult);
          
          // Add the uploaded document URL to the documentUrls array
          if (uploadResult.results && uploadResult.results.length > 0 && uploadResult.results[0].success) {
            const newDocUrl = uploadResult.results[0].url;
            console.log('📎 Adding document URL to array:', newDocUrl);
            documentUrls = [...documentUrls, newDocUrl];
            updateData.documentUrls = documentUrls;
            console.log('📋 Updated documentUrls array:', documentUrls);
            
            // Reset the file input
            documentFile = null;
            documentPreview = '';
          } else {
            console.error('❌ Upload result missing or failed:', uploadResult);
            throw new Error('Document upload did not return a valid URL');
          }
        } catch (uploadError) {
          console.error('Failed to upload vendor document:', uploadError);
          throw new Error('Failed to upload vendor document. Please try again.');
        }
      }

      console.log('💾 Saving vendor profile with data:', updateData);
      await vendorDashboardService.updateVendorProfile(data.eventId, data.vendorData.id, updateData);
      
      successMessage = '✅ Profile updated successfully!';
      isEditing = false;
      
      await invalidateAll();
      
      setTimeout(() => {
        successMessage = '';
      }, 5000);
    } catch (error) {
      console.error('Error updating profile:', error);
      errorMessage = error instanceof Error ? error.message : 'Failed to update profile. Please try again.';
      
      setTimeout(() => {
        errorMessage = '';
      }, 10000);
    } finally {
      isLoading = false;
    }
  };
</script>

<svelte:head>
  <title>City Services - Vendor Profile</title>
</svelte:head>

<main class="min-h-screen bg-gray-50 pt-20">
  <!-- Header -->
  <div class="bg-white border-b border-gray-100">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">Profile</h1>
        <p class="text-gray-600 mt-1">Manage your vendor profile information</p>
      </div>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-4">

    <!-- Success/Error Messages -->
    {#if successMessage}
      <div class="mb-6 p-4 bg-green-50 border-l-4 border-green-500 rounded-lg shadow-sm animate-fadeIn">
        <p class="text-green-700 font-medium">{successMessage}</p>
      </div>
    {/if}

    {#if errorMessage}
      <div class="mb-6 p-4 bg-red-50 border-l-4 border-red-500 rounded-lg shadow-sm animate-fadeIn">
        <p class="text-red-700 font-medium">❌ {errorMessage}</p>
      </div>
    {/if}

    <!-- Main Profile Card -->
    <div class="bg-gradient-to-br from-white to-gray-50 rounded-2xl shadow-md p-6 border border-gray-100">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        <!-- LEFT SIDE: Profile Picture & Documents -->
        <div class="flex flex-col items-center lg:items-start space-y-6">
          <!-- Profile Picture -->
          <div class="relative w-full aspect-square bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl shadow-sm flex items-center justify-center overflow-hidden border-2 border-gray-200">
            <img 
              src={logoPreview || "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/defaults%2Fprofile%2Fdefault-profile-picture.jpg?alt=media&token=c277470b-db11-4282-9ae1-32b72cd49e33"} 
              alt="Business Logo" 
              class="w-full h-full object-contain rounded-2xl transition-transform hover:scale-105 duration-300" 
            />
            {#if isEditing && !isLoading}
              <!-- Upload Button -->
              <label class="absolute top-3 left-3 w-12 h-12 bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-xl flex items-center justify-center cursor-pointer hover:from-indigo-700 hover:to-indigo-800 transition-all duration-300 shadow-md hover:shadow-lg hover:scale-110">
                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <input 
                  type="file" 
                  accept="image/*" 
                  class="hidden" 
                  on:change={handleLogoUpload}
                />
              </label>
              <!-- Remove Button -->
              {#if logoPreview && logoPreview !== "https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/defaults%2Fprofile%2Fdefault-profile-picture.jpg?alt=media&token=c277470b-db11-4282-9ae1-32b72cd49e33"}
                <button
                  type="button"
                  on:click={handleRemoveLogo}
                  class="absolute top-3 right-3 w-12 h-12 bg-gradient-to-br from-red-600 to-red-700 rounded-xl flex items-center justify-center cursor-pointer hover:from-red-700 hover:to-red-800 transition-all duration-300 shadow-md hover:shadow-lg hover:scale-110"
                  disabled={isLoading}
                  aria-label="Remove logo"
                >
                  <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              {/if}
            {/if}
          </div>

          {#if isEditing && logoFile}
            <p class="text-sm text-gray-600 text-center">Selected: {logoFile.name}</p>
          {/if}

          <!-- Document Upload Boxes -->
          <div class="w-full max-w-sm space-y-4">
            <h3 class="text-lg font-bold text-gray-800 flex items-center gap-2">
              <svg class="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Vendor Documents
            </h3>
            
            <!-- Show uploaded documents -->
            {#if documentUrls && documentUrls.length > 0}
              <div class="space-y-2">
                {#each documentUrls as docUrl, index}
                  {@const fileName = decodeURIComponent(docUrl.split('/').pop() || 'Document')}
                  {@const displayName = fileName
                    .replace(/^(vendorDocument_\d+_)?document_[^_]+_\d+_/, '')
                    .replace(/^[^_]+_\d+_[^_]+_[^_]+_\d+_/, '')}
                  <div class="p-4 border-2 border-gray-200 rounded-xl bg-gradient-to-r from-white to-gray-50 flex items-center justify-between shadow-sm transition-all duration-300 hover:border-indigo-300">
                    <div class="flex items-center gap-3 flex-1">
                      <svg class="w-6 h-6 text-indigo-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <div class="flex-1 min-w-0">
                        <p class="text-sm font-medium text-gray-700 truncate" title={displayName}>{displayName}</p>
                        <a 
                          href={docUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          class="text-xs text-indigo-600 hover:underline"
                        >
                          View Document
                        </a>
                      </div>
                    </div>
                    {#if isEditing}
                      <button
                        type="button"
                        on:click={() => {
                          documentUrls = documentUrls.filter((_, i) => i !== index);
                        }}
                        class="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                        aria-label="Remove document"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
            
            {#if isEditing}
              <!-- Upload box in edit mode -->
              <label class="block p-6 border-2 border-dashed border-gray-300 rounded-xl hover:border-indigo-500 hover:bg-indigo-50 transition-all duration-300 cursor-pointer bg-gradient-to-br from-white to-gray-50">
                <div class="flex flex-col items-center justify-center text-center">
                  <svg class="w-10 h-10 mb-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  <p class="text-sm font-medium text-gray-700 mb-1">
                    {documentFile ? 'Change Document' : 'Upload New Document'}
                  </p>
                  <p class="text-xs text-gray-500">PDF, JPEG, PNG (Max 5MB)</p>
                  {#if documentPreview}
                    <p class="text-xs text-indigo-600 mt-2 font-medium">📄 {documentPreview}</p>
                  {/if}
                </div>
                <input 
                  type="file" 
                  accept=".pdf,.jpg,.jpeg,.png" 
                  class="hidden" 
                  on:change={handleDocumentUpload}
                  disabled={isLoading}
                />
              </label>
              {#if documentFile}
                <button
                  type="button"
                  on:click={handleRemoveDocument}
                  class="w-full px-4 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition font-medium text-sm"
                  disabled={isLoading}
                >
                  🗑️ Remove Selected File
                </button>
              {/if}
            {:else if !documentUrls || documentUrls.length === 0}
              <!-- Read-only view when no documents -->
              <div class="p-4 border-2 border-gray-200 rounded-xl bg-gradient-to-br from-gray-50 to-gray-100 shadow-sm">
                <div class="flex items-center gap-3">
                  <svg class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <div class="flex-1">
                    <p class="text-sm font-medium text-gray-700">No Documents</p>
                    <p class="text-xs text-gray-500">Upload documents in edit mode</p>
                  </div>
                </div>
              </div>
            {/if}
          </div>
        </div>

        <!-- RIGHT SIDE: Profile Information -->
        <div class="space-y-6 relative">
          {#if !isEditing}
            <!-- EDIT ICON BUTTON -->
            <button 
              on:click={() => { isEditing = true; successMessage = ''; errorMessage = ''; }}
              class="absolute -top-2 right-0 w-10 h-10 bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-xl flex items-center justify-center cursor-pointer hover:from-indigo-700 hover:to-indigo-800 transition-all duration-300 shadow-md hover:shadow-lg hover:scale-110 z-10 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              disabled={isLoading}
              title="Edit Profile"
              aria-label="Edit Profile"
            >
              {#if isLoading}
                <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              {/if}
            </button>
            
            <!-- READ-ONLY VIEW -->
            <div class="space-y-4">
              <button 
                type="button"
                on:click={() => { isEditing = true; }}
                class="w-full p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl border-2 border-gray-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all duration-300 text-left cursor-pointer"
              >
                <h3 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Business Name</h3>
                <p class="text-lg font-semibold text-gray-800">{businessName || 'Not provided'}</p>
              </button>

              <div class="p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl border-2 border-gray-200 shadow-sm">
                <h3 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-2">
                  Email
                  <span class="text-xs text-red-600 font-normal">(Read-only)</span>
                </h3>
                <p class="text-base text-gray-800">{email || 'Not provided'}</p>
              </div>

              <button 
                type="button"
                on:click={() => { isEditing = true; }}
                class="w-full p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl border-2 border-gray-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all duration-300 text-left cursor-pointer"
              >
                <h3 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Phone Number</h3>
                <p class="text-base text-gray-800">{mobileNumber || 'Not provided'}</p>
              </button>

              <button 
                type="button"
                on:click={() => { isEditing = true; }}
                class="w-full p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl border-2 border-gray-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all duration-300 text-left cursor-pointer"
              >
                <h3 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Description</h3>
                <p class="text-base text-gray-800 whitespace-pre-wrap">{businessDescription || 'Not provided'}</p>
              </button>

              <button 
                type="button"
                on:click={() => { isEditing = true; }}
                class="w-full p-4 bg-gradient-to-r from-gray-50 to-white rounded-xl border-2 border-gray-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all duration-300 text-left cursor-pointer"
              >
                <h3 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Social Links</h3>
                <div class="space-y-2">
                  {#if facebookURL}
                    <p class="text-sm flex items-center gap-2">
                      <svg class="w-4 h-4 text-blue-600" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                      </svg>
                      <span class="text-gray-600 font-medium">Facebook:</span>
                      <a href={facebookURL} target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline flex-1 truncate">{facebookURL}</a>
                    </p>
                  {/if}
                  {#if instagramURL}
                    <p class="text-sm flex items-center gap-2">
                      <svg class="w-4 h-4 text-pink-600" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667.072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 1.079 2.126 1.384.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.384.666-.667 1.079-1.335 1.384-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.384-2.126C21.319 1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586.061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898.42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678c-3.405 0-6.162 2.76-6.162 6.162 0 3.405 2.76 6.162 6.162 6.162 3.405 0 6.162-2.76 6.162-6.162 0-3.405-2.76-6.162-6.162-6.162zM12 16c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm7.846-10.405c0 .795-.646 1.44-1.44 1.44-.795 0-1.44-.646-1.44-1.44 0-.794.646-1.439 1.44-1.439.793-.001 1.44.645 1.44 1.439z"/>
                      </svg>
                      <span class="text-gray-600 font-medium">Instagram:</span>
                      <a href={instagramURL} target="_blank" rel="noopener noreferrer" class="text-pink-600 hover:underline flex-1 truncate">{instagramURL}</a>
                    </p>
                  {/if}
                  {#if websiteURL}
                    <p class="text-sm flex items-center gap-2">
                      <svg class="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                      </svg>
                      <span class="text-gray-600 font-medium">Website:</span>
                      <a href={websiteURL} target="_blank" rel="noopener noreferrer" class="text-indigo-600 hover:underline flex-1 truncate">{websiteURL}</a>
                    </p>
                  {/if}
                  {#if !facebookURL && !instagramURL && !websiteURL}
                    <p class="text-sm text-gray-500 italic">No social links provided</p>
                  {/if}
                </div>
              </button>
            </div>

          {:else}
            <!-- EDIT MODE -->
            
            <!-- SAVE/CANCEL BUTTONS -->
            <div class="flex gap-3 mb-6 pb-4 border-b-2 border-gray-200 justify-end">
              <button 
                on:click={handleEdit} 
                class="px-8 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white hover:from-indigo-700 hover:to-indigo-800 transition-all duration-300 font-semibold flex items-center gap-2 disabled:opacity-50 shadow-md transform hover:-translate-y-0.5"
                disabled={isLoading}
              >
                {#if isLoading}
                  <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Saving...
                {:else}
                  Save
                {/if}
              </button>
              <button 
                on:click={() => { isEditing = false; errorMessage = ''; }}
                class="px-6 py-3 rounded-xl border-2 border-gray-300 text-gray-700 hover:bg-gray-100 transition-all duration-300 font-semibold shadow-sm flex items-center gap-2 disabled:opacity-50"
                disabled={isLoading}
              >
                {#if isLoading}
                  <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                {/if}
                Cancel
              </button>
            </div>

            <div class="space-y-5">
              <!-- Business Name -->
              <div>
                <label for="businessName" class="block text-sm font-medium text-gray-700 mb-2">
                  Business Name: *
                </label>
                <input
                  id="businessName"
                  class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all duration-300 bg-white hover:border-gray-400 shadow-sm"
                  placeholder="Business Name"
                  bind:value={businessName}
                  maxlength={FIELD_LIMITS.businessName.max}
                  disabled={isLoading}
                />
                <p class="text-xs text-gray-500 mt-1">{businessName.length}/{FIELD_LIMITS.businessName.max} characters</p>
              </div>

              <!-- Email -->
              <div>
                <label for="email" class="block text-sm font-medium text-gray-700 mb-2">
                  Email: *
                  <span class="text-xs text-red-600 ml-2 font-normal">(Read-only)</span>
                </label>
                <input
                  id="email"
                  type="email"
                  class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 bg-gradient-to-r from-gray-100 to-gray-50 text-gray-600 cursor-not-allowed shadow-sm"
                  value={email}
                  disabled
                  readonly
                />
                <p class="text-xs text-gray-500 mt-1">Email cannot be modified</p>
              </div>

              <!-- Phone Number -->
              <div>
                <label for="mobileNumber" class="block text-sm font-medium text-gray-700 mb-2">
                  Phone Number:
                </label>
                <input
                  id="mobileNumber"
                  class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all duration-300 bg-white hover:border-gray-400 shadow-sm"
                  placeholder="+60-1234567890"
                  bind:value={mobileNumber}
                  maxlength={FIELD_LIMITS.phone.max}
                  disabled={isLoading}
                />
                <p class="text-xs text-gray-500 mt-1">{mobileNumber.length}/{FIELD_LIMITS.phone.max} characters</p>
              </div>

              <!-- Description -->
              <div>
                <label for="businessDescription" class="block text-sm font-medium text-gray-700 mb-2">
                  Description:
                </label>
                <textarea
                  id="businessDescription"
                  class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all duration-300 bg-white hover:border-gray-400 shadow-sm"
                  rows="3"
                  placeholder="Describe your business..."
                  bind:value={businessDescription}
                  maxlength={FIELD_LIMITS.description.max}
                  disabled={isLoading}
                ></textarea>
                <p class="text-xs text-gray-500 mt-1">{businessDescription.length}/{FIELD_LIMITS.description.max} characters</p>
              </div>

              <!-- Category Selector -->
              <div class="pt-4 border-t-2 border-gray-200">
                <CategorySelector bind:selectedCategories bind:error={categoryError} />
              </div>

              <!-- Social Media Links -->
              <div class="space-y-4 pt-4 border-t-2 border-gray-200">
                <h3 class="text-base font-bold text-gray-800 flex items-center gap-2">
                  <svg class="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                  Social Media Links
                </h3>
                
                <div>
                  <label for="facebookURL" class="block text-sm font-medium text-gray-700 mb-2">
                    Facebook URL:
                  </label>
                  <input
                    id="facebookURL"
                    type="url"
                    class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all duration-300 bg-white hover:border-gray-400 shadow-sm"
                    placeholder="https://facebook.com/yourpage"
                    bind:value={facebookURL}
                    maxlength={FIELD_LIMITS.socialMedia.max}
                    disabled={isLoading}
                  />
                </div>

                <div>
                  <label for="instagramURL" class="block text-sm font-medium text-gray-700 mb-2">
                    Instagram URL:
                  </label>
                  <input
                    id="instagramURL"
                    type="url"
                    class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all duration-300 bg-white hover:border-gray-400 shadow-sm"
                    placeholder="https://instagram.com/yourpage"
                    bind:value={instagramURL}
                    maxlength={FIELD_LIMITS.socialMedia.max}
                    disabled={isLoading}
                  />
                </div>

                <div>
                  <label for="websiteURL" class="block text-sm font-medium text-gray-700 mb-2">
                    Website URL:
                  </label>
                  <input
                    id="websiteURL"
                    type="url"
                    class="w-full px-4 py-3 rounded-xl border-2 border-gray-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all duration-300 bg-white hover:border-gray-400 shadow-sm"
                    placeholder="https://yourwebsite.com"
                    bind:value={websiteURL}
                    maxlength={FIELD_LIMITS.website.max}
                    disabled={isLoading}
                  />
                </div>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
</main>