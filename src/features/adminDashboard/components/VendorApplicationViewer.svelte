<!-- src/features/adminDashboard/components/VendorApplicationViewer.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { doc, getDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import type { VendorApplication } from '../types/vendorForm';
  import type { AppEvent } from '$features/shared/types/event';
  
  const dispatch = createEventDispatcher();
  
  export let isOpen = false;
  export let application: VendorApplication | null = null;
  export let event: AppEvent | null = null;
  
  let loading = false;
  let vendorProfileData: any = null;
  let userProfileData: any = null;
  
  $: if (isOpen && application) {
    loadVendorProfile();
  }
  
  async function loadVendorProfile() {
    if (!application?.userId) return;
    
    loading = true;
    try {
      // Load vendor profile data (includes logo banner)
      const [userDoc, vendorDoc] = await Promise.all([
        getDoc(doc(db, 'users', application.userId)),
        getDoc(doc(db, 'vendors', application.userId))
      ]);
      
      if (userDoc.exists()) {
        userProfileData = userDoc.data();
      }
      
      if (vendorDoc.exists()) {
        vendorProfileData = vendorDoc.data();
      }
      
      console.log('📋 Loaded vendor profile:', { userProfileData, vendorProfileData });
    } catch (error) {
      console.error('Error loading vendor profile:', error);
    } finally {
      loading = false;
    }
  }
  
  function closeModal() {
    isOpen = false;
    dispatch('close');
  }
  
  function getDisplayValue(key: string, value: any): string {
    if (!value) return 'Not provided';
    
    // Handle file uploads
    if (typeof value === 'string' && value.includes('firebasestorage.googleapis.com')) {
      return 'Document uploaded';
    }
    
    return String(value);
  }
  
  function getDisplayFieldName(key: string, vendorData: any): string {
    // First, check if there's a _title field for this key
    const titleKey = `${key}_title`;
    if (vendorData && vendorData[titleKey]) {
      return vendorData[titleKey];
    }
    
    // Map specific field names for better display (fallback)
    const fieldNameMap: Record<string, string> = {
      'question3': 'Category',
      'businessName': 'Business Name',
      'contactPerson': 'Contact Person',
      'email': 'Email',
      'phone': 'Phone Number',
      'contactPhone': 'Contact Phone',
      'contactEmail': 'Contact Email',
      'contactName': 'Contact Name',
      'phoneNumber': 'Phone Number',
      'businessType': 'Business Type',
      'description': 'Description',
      'website': 'Website',
      'Upload Required Documents': 'Required Documents'
    };
    
    // Return mapped name if exists, otherwise format the key
    return fieldNameMap[key] || key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1');
  }

  function shouldDisplayField(key: string, value: any): boolean {
    // Skip _title fields themselves (they're metadata)
    if (key.endsWith('_title')) {
      return false;
    }
    
    // Skip empty, null, or undefined values
    if (value === null || value === undefined || value === '' || value === 'Not provided') {
      return false;
    }
    
    // Skip duplicate contact information already shown in contact section
    const skipFields = [
      'contactEmail',  // Already shown as Email
      'contactName',   // Already shown as Contact Person
      'contactPhone'   // Already shown as Phone
    ];
    
    if (skipFields.includes(key)) {
      return false;
    }
    
    return true;
  }

  function getFilteredVendorData(vendorData: any): Array<[string, any]> {
    if (!vendorData) return [];
    
    return Object.entries(vendorData).filter(([key, value]) => 
      shouldDisplayField(key, value)
    );
  }
  
  function isFileUpload(value: any): boolean {
    return typeof value === 'string' && value.includes('firebasestorage.googleapis.com');
  }
  
  function getFileName(url: string): string {
    try {
      const urlParts = url.split('/');
      const fileNameWithToken = urlParts[urlParts.length - 1];
      const fileName = fileNameWithToken.split('?')[0];
      return decodeURIComponent(fileName.split('_').slice(1).join('_')); // Remove timestamp prefix
    } catch (error) {
      return 'Document';
    }
  }
  
  function openDocument(url: string) {
    window.open(url, '_blank');
  }
  
  // Helper functions to extract vendor information
  // PRIORITY: Use _title fields to determine what data actually represents
  function getVendorBusinessName(vendorData: any): string {
    if (!vendorData) return 'Unknown Business';
    
    // PRIORITY 1: Search using _title fields (most reliable)
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match business name by title
      if (title && (title.includes('business') || title.includes('brand') || 
                   title.includes('company') || title.includes('shop'))) {
        return (value as string).trim();
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const name = vendorData.businessName || vendorData.companyName || 
                vendorData.brandName || vendorData.name;
    
    return name && typeof name === 'string' && name.trim() ? name.trim() : 'Unknown Business';
  }
  
  function getVendorName(vendorData: any): string {
    if (!vendorData) return 'Unknown Contact';
    
    // PRIORITY 1: Search using _title fields
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match contact person by title
      if (title && (title.includes('contact person') || title.includes('contact name') || 
                   title.includes('representative') || title.includes('pic name') ||
                   title.includes('person in charge'))) {
        return (value as string).trim();
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const name = vendorData.contactPerson || vendorData.contactName || 
                vendorData.ownerName || vendorData.name;
    
    return name && typeof name === 'string' && name.trim() ? name.trim() : 'Unknown Contact';
  }
  
  function getVendorPhone(vendorData: any): string {
    if (!vendorData) return 'No phone provided';
    
    // PRIORITY 1: Search using _title fields (most reliable)
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match phone by title
      if (title && (title.includes('phone') || title.includes('mobile') || 
                   title.includes('whatsapp') || title.includes('contact number'))) {
        // Validate it looks like a phone number (not an email!)
        const cleanValue = (value as string).replace(/[\s\-\(\)]/g, '');
        if (/^\+?\d{8,15}$/.test(cleanValue) && !(value as string).includes('@')) {
          return (value as string).trim();
        }
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const phone = vendorData.phone || vendorData.contactPhone || 
                 vendorData.phoneNumber || vendorData.mobile || vendorData.mobileNumber;
    
    return phone && typeof phone === 'string' && phone.trim() ? phone.trim() : 'No phone provided';
  }
  
  function getVendorEmail(userData: any, vendorData: any): string {
    if (!vendorData) return userData?.email || 'No email provided';
    
    // PRIORITY 1: Search using _title fields in form data
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match email by title
      if (title && (title.includes('email') || title.includes('e-mail') || title.includes('e mail'))) {
        // Validate it's actually an email
        if ((value as string).includes('@') && (value as string).includes('.')) {
          return (value as string).trim();
        }
      }
    }
    
    // PRIORITY 2: Check semantic field names that are actually emails
    if (vendorData.email && vendorData.email.includes('@') && vendorData.email.includes('.')) {
      return vendorData.email;
    }
    if (vendorData.contactEmail) {
      return vendorData.contactEmail;
    }
    
    // PRIORITY 3: Fall back to user data
    return userData?.email || 'No email provided';
  }
  
  function getVendorCategory(vendorData: any): string {
    if (!vendorData) return 'Not specified';
    
    // PRIORITY 1: Search using _title fields
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match category/type by title
      if (title && (title.includes('category') || title.includes('vendor type') || 
                   title.includes('type of business') || title.includes('business type') ||
                   title.includes('business details'))) {
        return (value as string).trim();
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const type = vendorData.category || vendorData.businessType || vendorData.type;
    
    return type && typeof type === 'string' && type.trim() ? type.trim() : 'Not specified';
  }
</script>

{#if isOpen}
  <!-- Modal Backdrop -->
  <div class="fixed inset-0 bg-white bg-opacity-95 flex items-center justify-center z-50 p-3 sm:p-4">
    <div class="bg-white rounded-xl shadow-2xl max-w-6xl w-full h-[90vh] sm:h-[85vh] flex flex-col border border-gray-200">
      <!-- Header -->
      <div class="bg-gradient-to-r from-green-600 to-emerald-600 text-white p-4 sm:p-6">
        <div class="flex justify-between items-start gap-4">
          <div class="flex-1 min-w-0">
            <h2 class="text-xl sm:text-2xl font-bold mb-2">
              📋 Vendor Application Details
            </h2>
            <p class="text-green-100 text-sm sm:text-base truncate">
              {event?.title || 'Event'} • Application ID: {application?.id?.slice(-8)}
            </p>
          </div>
          <button
            on:click={closeModal}
            class="flex-shrink-0 text-white hover:text-gray-200 transition-colors p-2 rounded-lg hover:bg-white hover:bg-opacity-20"
            aria-label="Close modal"
          >
            <svg class="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto">
        {#if loading}
          <div class="flex items-center justify-center p-8 sm:p-12">
            <div class="animate-spin rounded-full h-8 w-8 sm:h-12 sm:w-12 border-b-2 border-green-600"></div>
            <p class="ml-4 text-gray-600 text-sm sm:text-base">Loading application details...</p>
          </div>
        {:else if application}
          <div class="p-4 sm:p-6 space-y-6 sm:space-y-8">
            
            <!-- Logo Banner Section -->
            {#if userProfileData?.logoUrl || vendorProfileData?.logoUrl}
              <div class="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl p-4 sm:p-6 border border-green-200">
                <h3 class="text-base sm:text-lg font-semibold text-gray-900 mb-4 flex items-center">
                  <svg class="w-4 h-4 sm:w-5 sm:h-5 mr-2 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  Business Logo Banner
                </h3>
                
                <div class="bg-white rounded-lg border border-gray-200 p-4">
                  <img 
                    src={userProfileData?.logoUrl || vendorProfileData?.logoUrl} 
                    alt="Business Logo Banner" 
                    class="w-full max-w-md mx-auto h-32 object-cover rounded-lg shadow-sm"
                    on:error={(e) => {
                      const target = e.target as HTMLImageElement;
                      if (target) {
                        target.style.display = 'none';
                        const sibling = target.nextElementSibling as HTMLElement;
                        if (sibling) {
                          sibling.style.display = 'block';
                        }
                      }
                    }}
                  />
                  <div class="hidden text-center text-gray-500 py-8">
                    <svg class="w-12 h-12 mx-auto text-gray-300 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <p>Logo could not be loaded</p>
                  </div>
                  
                  <div class="mt-4 text-center">
                    <a 
                      href={userProfileData?.logoUrl || vendorProfileData?.logoUrl} 
                      target="_blank" 
                      class="inline-flex items-center text-blue-600 hover:text-blue-800 text-sm font-medium"
                    >
                      <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View Full Size
                    </a>
                  </div>
                </div>
                
                <p class="text-xs sm:text-sm text-green-700 mt-3 bg-green-50 p-3 rounded-lg">
                  <strong>Note:</strong> This logo banner will be displayed on the vendor's landing page once approved.
                </p>
              </div>
            {/if}

            <!-- Vendor Profile Information -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <!-- Contact Information -->
              <div class="bg-gray-50 rounded-xl p-4 sm:p-6">
                <h3 class="text-base sm:text-lg font-semibold text-gray-900 mb-4 flex items-center">
                  <svg class="w-4 h-4 sm:w-5 sm:h-5 mr-2 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  Contact Information
                </h3>
                
                <div class="space-y-3">
                  <div class="flex items-start space-x-3">
                    <span class="text-xl sm:text-2xl">🏢</span>
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-gray-900 text-sm sm:text-base">Business Name</p>
                      <p class="text-gray-600 text-sm sm:text-base break-words">{getVendorBusinessName(application.vendorData)}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start space-x-3">
                    <span class="text-xl sm:text-2xl">👤</span>
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-gray-900 text-sm sm:text-base">Contact Person</p>
                      <p class="text-gray-600 text-sm sm:text-base break-words">{getVendorName(application.vendorData)}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start space-x-3">
                    <span class="text-xl sm:text-2xl">📧</span>
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-gray-900 text-sm sm:text-base">Email Address</p>
                      <p class="text-gray-600 text-sm sm:text-base break-words">{getVendorEmail(userProfileData, application.vendorData)}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start space-x-3">
                    <span class="text-xl sm:text-2xl">📱</span>
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-gray-900 text-sm sm:text-base">Phone Number</p>
                      <p class="text-gray-600 text-sm sm:text-base break-words">{getVendorPhone(application.vendorData)}</p>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Business Details -->
              <div class="bg-gray-50 rounded-xl p-4 sm:p-6">
                <h3 class="text-base sm:text-lg font-semibold text-gray-900 mb-4 flex items-center">
                  <svg class="w-4 h-4 sm:w-5 sm:h-5 mr-2 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  Business Details
                </h3>
                
                <div class="space-y-3">
                  <div class="flex items-start space-x-3">
                    <span class="text-xl sm:text-2xl">🏷️</span>
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-gray-900 text-sm sm:text-base">Category</p>
                      <p class="text-gray-600 text-sm sm:text-base break-words">{getVendorCategory(application.vendorData)}</p>
                    </div>
                  </div>
                  
                  <div class="flex items-start space-x-3">
                    <span class="text-2xl">📅</span>
                    <div>
                      <p class="font-medium text-gray-900">Application Date</p>
                      <p class="text-gray-600">
                        {application.submittedAt ? 
                          (typeof application.submittedAt === 'object' && 'seconds' in application.submittedAt ? 
                            new Date((application.submittedAt as any).seconds * 1000).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'long',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            }) : 
                            new Date(application.submittedAt as Date).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'long',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          ) : 'Unknown date'
                        }
                      </p>
                    </div>
                  </div>
                  
                  <div class="flex items-start space-x-3">
                    <span class="text-2xl">📊</span>
                    <div>
                      <p class="font-medium text-gray-900">Status</p>
                      <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium 
                        {application.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                         application.status === 'approved' ? 'bg-green-100 text-green-800' :
                         'bg-red-100 text-red-800'}">
                        {application.status === 'pending' ? '⏳' : application.status === 'approved' ? '✅' : '❌'}
                        {application.status.charAt(0).toUpperCase() + application.status.slice(1)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Application Form Data -->
            <div class="bg-white border border-gray-200 rounded-xl p-4 sm:p-6">
              <h3 class="text-base sm:text-lg font-semibold text-gray-900 mb-4 flex items-center">
                <svg class="w-4 h-4 sm:w-5 sm:h-5 mr-2 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Application Form Data
              </h3>
              
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                {#if application.vendorData}
                  {#each getFilteredVendorData(application.vendorData) as [key, value]}
                    <div class="border border-gray-200 rounded-lg p-3 sm:p-4">
                      <div class="flex justify-between items-start mb-2 gap-2">
                        <h4 class="font-medium text-gray-900 text-xs sm:text-sm flex-1 min-w-0">
                          {getDisplayFieldName(key, application.vendorData)}
                        </h4>
                        {#if isFileUpload(value)}
                          <span class="bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded flex-shrink-0">
                            📎 File
                          </span>
                        {/if}
                      </div>
                      
                      {#if isFileUpload(value)}
                        <div class="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
                          <div class="flex items-center space-x-2">
                            <svg class="w-4 h-4 sm:w-5 sm:h-5 text-red-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span class="font-medium text-gray-900 text-xs sm:text-sm break-words min-w-0 flex-1">{getFileName(value)}</span>
                          </div>
                          
                          <div class="flex flex-col sm:flex-row gap-2">
                            <button
                              on:click={() => openDocument(value)}
                              class="flex items-center justify-center space-x-1 text-green-600 hover:text-green-800 text-xs sm:text-sm font-medium bg-green-50 hover:bg-green-100 px-3 py-2 rounded transition-colors"
                            >
                              <svg class="w-3 h-3 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                              <span>View Document</span>
                            </button>
                            
                            <button
                              on:click={() => navigator.clipboard.writeText(value)}
                              class="flex items-center justify-center space-x-1 text-gray-600 hover:text-gray-800 text-xs sm:text-sm bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded transition-colors"
                              title="Copy URL"
                            >
                              <svg class="w-3 h-3 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                              </svg>
                              <span class="hidden sm:inline">Copy URL</span>
                              <span class="sm:hidden">Copy</span>
                            </button>
                          </div>
                        </div>
                      {:else}
                        <p class="text-gray-600 text-xs sm:text-sm break-words">{getDisplayValue(key, value)}</p>
                      {/if}
                    </div>
                  {/each}
                {:else}
                  <div class="col-span-2 text-center py-8 text-gray-500">
                    <svg class="w-12 h-12 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <p>No application form data available</p>
                  </div>
                {/if}
              </div>
            </div>

            <!-- Admin Notes Section -->
            {#if application.notes}
              <div class="bg-orange-50 border border-orange-200 rounded-xl p-4 sm:p-6">
                <h3 class="text-base sm:text-lg font-semibold text-orange-900 mb-4 flex items-center">
                  <svg class="w-4 h-4 sm:w-5 sm:h-5 mr-2 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  Admin Notes
                </h3>
                <p class="text-orange-800 bg-white p-3 sm:p-4 rounded-lg border border-orange-200 text-xs sm:text-sm break-words">
                  {application.notes}
                </p>
              </div>
            {/if}
          </div>
        {/if}
      </div>

    </div>
  </div>
{/if}