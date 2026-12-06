<!-- src\features\adminDashboard\components\VendorForm.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { vendorStore } from '$features/adminDashboard/stores/vendorStore';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import type { Vendor, VendorFormData } from '$features/shared/types/vendor';
  import { uploadFile, deleteFile } from '$features/shared/services/storage';
  import { vendorCoreService } from '$features/fnb/services/vendors/vendorCoreService'; // Add this import

  const dispatch = createEventDispatcher();
  export let eventId: string;
  export let vendor: Vendor | null = null;

  // Social media platforms
  const socialMediaPlatforms = [
    { id: 'facebook', name: 'Facebook', icon: 'facebook' },
    { id: 'instagram', name: 'Instagram', icon: 'instagram' },
    { id: 'twitter', name: 'Twitter', icon: 'twitter' },
    { id: 'whatsapp', name: 'WhatsApp', icon: 'whatsapp' },
    { id: 'tiktok', name: 'TikTok', icon: 'tiktok' },
    { id: 'youtube', name: 'YouTube', icon: 'youtube' },
    { id: 'linkedin', name: 'LinkedIn', icon: 'linkedin' },
    { id: 'website', name: 'Website', icon: 'globe' }
  ];

  // Initialize form data
  let formData: VendorFormData = vendor ? { 
    businessName: vendor.businessName,
    contactEmail: vendor.contactEmail,
    contactPhone: vendor.contactPhone || '',
    categories: vendor.categories || [],
    features: vendor.features || [],
    description: vendor.description || '',
    socialLinks: vendor.socialLinks || {},
    logoUrl: vendor.logoUrl,
    averageRating: vendor.averageRating
  } : {
    businessName: '',
    contactEmail: '',
    contactPhone: '',
    categories: [],
    features: [],
    description: '',
    socialLinks: {},
    logoUrl: ''
  };

  let imageFile: File | null = null;
  let isSubmitting = false;
  let availableCategories = ['Food', 'Beverage', 'Dessert', 'Art', 'Craft', 'Clothing', 'Jewelry', 'Other'];
  let availableFeatures = ['Halal', 'Organic', 'Gluten-Free', 'Vegan', 'Vegetarian', 'Other'];

  let customCategory = '';
  let customFeature = '';
  let showCustomCategoryInput = false;
  let showCustomFeatureInput = false;
  let isProcessingImage = false;
  let newSocialMedia = { platform: '', url: '' };
  let showNewSocialInput = false;

  function addSocialMedia() {
    if (newSocialMedia.platform && newSocialMedia.url) {
      formData.socialLinks = {
        ...formData.socialLinks,
        [newSocialMedia.platform]: newSocialMedia.url
      };
      newSocialMedia = { platform: '', url: '' };
      showNewSocialInput = false;
    }
  }

  function removeSocialMedia(platform: string) {
    const { [platform]: _, ...rest } = formData.socialLinks;
    formData.socialLinks = rest;
  }

  async function handleImageUpload(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    const file = input.files[0];
    
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB');
      return;
    }

    try {
      isProcessingImage = true;
      
      if (formData.logoUrl && !formData.logoUrl.startsWith('data:')) {
        try {
          await deleteFile(formData.logoUrl);
        } catch (error) {
          console.warn('Failed to delete old image', error);
        }
      }

      const url = await uploadFile(file, `events/${eventId}/vendors/images`);
      formData.logoUrl = url;
      imageFile = file;
      
    } catch (error) {
      toast.error('Failed to upload image');
      console.error(error);
    } finally {
      isProcessingImage = false;
    }
  }

  async function handleSubmit() {
    // Ensure required arrays exist
    if (!formData.categories) formData.categories = [];
    if (!formData.features) formData.features = [];
    if (!formData.socialLinks) formData.socialLinks = {};

    // Process custom categories/features
    if (showCustomCategoryInput && customCategory) {
      formData.categories = [...formData.categories.filter(c => c !== 'Other'), customCategory];
    }
    if (showCustomFeatureInput && customFeature) {
      formData.features = [...formData.features.filter(f => f !== 'Other'), customFeature];
    }

    if (!formData.businessName) {
      toast.error('Business name is required');
      return;
    }

    if (!formData.contactEmail) {
      toast.error('Email is required for vendor registration');
      return;
    }

    if (isProcessingImage) {
      toast.error('Please wait for image upload to complete');
      return;
    }

    isSubmitting = true;
    
    try {
      if (vendor) {
        // Existing vendor - update directly using vendorCoreService
        const updateData: Partial<VendorFormData> = {
          businessName: formData.businessName,
          contactEmail: formData.contactEmail,
          contactPhone: formData.contactPhone,
          categories: formData.categories,
          features: formData.features,
          description: formData.description,
          socialLinks: formData.socialLinks,
          logoUrl: formData.logoUrl,
          averageRating: formData.averageRating
        };

        await vendorCoreService.updateVendor(eventId, vendor.id, updateData);
        
        toast.success('Vendor updated successfully');
        dispatch('updated', { vendorId: vendor.id, updatedData: updateData });
      } else {
        // New vendor - store data and verify email
        vendorStore.set({
          eventId,
          vendorData: formData,
          isEditing: false,
          vendorId: undefined
        });

        goto('/admin-dashboard/verify-vendor-email');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
      toast.error(`Failed to ${vendor ? 'update' : 'create'} vendor: ${errorMessage}`);
      console.error(error);
    } finally {
      isSubmitting = false;
    }
  }
  const handleClose = () => {
    dispatch('close');
  };

  // Initialize form with vendor data (if editing)
  if (vendor) {
    const customCat = (vendor.categories ?? []).find(c => !availableCategories.includes(c));
    if (customCat) {
      customCategory = customCat;
      showCustomCategoryInput = true;
      formData.categories = [...(vendor.categories ?? []).filter(c => c !== customCat), 'Other'];
    }

    const customFeat = (vendor.features ?? []).find(f => !availableFeatures.includes(f));
    if (customFeat) {
      customFeature = customFeat;
      showCustomFeatureInput = true;
      formData.features = [...(vendor.features ?? []).filter(f => f !== customFeat), 'Other'];
    }
  }
</script>

<div class="bg-white rounded-lg p-6 relative">
  <button 
    on:click={handleClose}
    class="absolute top-4 right-4 text-gray-500 hover:text-gray-700 active:scale-95 transition-all"
    aria-label="Close vendor form"
  >
    <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
    </svg>
  </button>

  <h2 class="text-2xl font-bold mb-6 text-gray-800">
    {vendor ? 'Edit Vendor' : 'Add New Vendor'}
  </h2>
  
  <form on:submit|preventDefault={handleSubmit} class="space-y-6">
    <!-- Business Info -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <label for="businessName" class="block text-sm font-medium text-gray-700 mb-1">
          Business Name <span class="text-red-500">*</span>
        </label>
        <input
          id="businessName"
          bind:value={formData.businessName}
          type="text"
          required
          class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        />
      </div>
  
      <div>
        <label for="averageRating" class="block text-sm font-medium text-gray-700 mb-1">Average Rating</label>
        <select
          id="averageRating"
          bind:value={formData.averageRating}
          class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        >
          <option value={undefined}>Not rated</option>
          <option value={5}>★★★★★ (5)</option>
          <option value={4}>★★★★☆ (4)</option>
          <option value={3}>★★★☆☆ (3)</option>
          <option value={2}>★★☆☆☆ (2)</option>
          <option value={1}>★☆☆☆☆ (1)</option>
        </select>
      </div>
    </div>
  
    <!-- Description -->
    <div>
      <label for="description" class="block text-sm font-medium text-gray-700 mb-1">Description</label>
      <textarea
        id="description"
        bind:value={formData.description}
        rows={4}
        class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
      ></textarea>
    </div>
  
    <!-- Image Upload -->
    <div>
      <label for="vendor_image" class="block text-sm font-medium text-gray-700 mb-1">Vendor Logo</label>
      <div class="flex items-center space-x-4">
        {#if formData.logoUrl}
          <img src={formData.logoUrl} alt="Vendor logo preview" class="w-16 h-16 object-cover rounded-md">
        {:else}
          <div class="w-16 h-16 bg-gray-200 rounded-md flex items-center justify-center">
            <svg class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
        {/if}
        <div class="flex-1">
          <input
            id="vendor_image"
            type="file"
            accept="image/*"
            on:change={handleImageUpload}
            class="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            disabled={isProcessingImage}
          />
          <p class="mt-1 text-xs text-gray-500">
            {#if isProcessingImage}
              Uploading image...
            {:else}
              PNG, JPG up to 5MB
            {/if}
          </p>
        </div>
      </div>
    </div>
  
    <!-- Categories & Features -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <!-- Categories -->
      <div>
        <label for="categories" class="block text-sm font-medium text-gray-700 mb-2">Categories</label>
        <div id="categories" class="space-y-2">
          {#each availableCategories as category}
            <label class="flex items-center">
              <input
                type="checkbox"
                class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                bind:group={formData.categories}
                value={category}
                on:change={(e) => {
                  if (category === 'Other') {
                    showCustomCategoryInput = (e.target as HTMLInputElement).checked;
                    if (!showCustomCategoryInput) {
                      formData.categories = formData.categories.filter(c => c !== customCategory);
                      customCategory = '';
                    }
                  }
                }}
              />
              <span class="ml-2 text-sm text-gray-700">{category}</span>
            </label>
          {/each}
      
          {#if showCustomCategoryInput}
            <div class="ml-6 mt-2">
              <input
                type="text"
                bind:value={customCategory}
                placeholder="Specify category"
                class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
            </div>
          {/if}
        </div>
      </div>
  
      <!-- Features -->
      <div>
        <label for="features" class="block text-sm font-medium text-gray-700 mb-2">Features</label>
        <div class="space-y-2">
          {#each availableFeatures as feature}
            <label class="flex items-center">
              <input
                type="checkbox"
                class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                bind:group={formData.features}
                value={feature}
                on:change={(e) => {
                  if (feature === 'Other') {
                    showCustomFeatureInput = (e.target as HTMLInputElement).checked;
                    if (!showCustomFeatureInput) {
                      formData.features = formData.features.filter(f => f !== customFeature);
                      customFeature = '';
                    }
                  }
                }}
              />
              <span class="ml-2 text-sm text-gray-700">{feature}</span>
            </label>
          {/each}
      
          {#if showCustomFeatureInput}
            <div class="ml-6 mt-2">
              <input
                type="text"
                bind:value={customFeature}
                placeholder="Specify feature"
                class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
            </div>
          {/if}
        </div>
      </div>
    </div>
  
    <!-- Contact Info -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <label for="contactEmail" class="block text-sm font-medium text-gray-700 mb-1">
          Contact Email <span class="text-red-500">*</span>
        </label>
        <input
          id="contactEmail"
          bind:value={formData.contactEmail}
          type="email"
          required
          class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        />
      </div>
  
      <div>
        <label for="contactPhone" class="block text-sm font-medium text-gray-700 mb-1">Contact Phone</label>
        <input
          id="contactPhone"
          bind:value={formData.contactPhone}
          type="tel"
          class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        />
      </div>
    </div>
  
    <!-- Social Media Links -->
    <div>
      <label for="socialMediaLinks" class="block text-sm font-medium text-gray-700 mb-2">Social Media Links</label>
      
      {#if Object.keys(formData.socialLinks).length > 0}
        <div class="space-y-2 mb-4">
          {#each Object.entries(formData.socialLinks) as [platform, url]}
            <div class="flex items-center space-x-2">
              <select
                class="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                bind:value={platform}
                disabled
              >
                {#each socialMediaPlatforms as sm}
                  <option value={sm.id} selected={sm.id === platform}>
                    {sm.name}
                  </option>
                {/each}
              </select>
              <input
                type="url"
                bind:value={formData.socialLinks[platform]}
                class="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                placeholder="https://"
              />
              <button
                type="button"
                on:click={() => removeSocialMedia(platform)}
                class="p-2 text-red-500 hover:text-red-700"
                aria-label={`Remove ${platform} link`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
                </svg>
              </button>
            </div>
          {/each}
        </div>
      {/if}
      
      {#if showNewSocialInput}
        <div class="flex items-center space-x-2 mb-2">
          <select
            class="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
            bind:value={newSocialMedia.platform}
          >
            <option value="">Select platform</option>
            {#each socialMediaPlatforms as sm}
              {#if !formData.socialLinks[sm.id]}
                <option value={sm.id}>{sm.name}</option>
              {/if}
            {/each}
          </select>
          <input
            type="url"
            bind:value={newSocialMedia.url}
            class="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
            placeholder="https://"
          />
          <button
            type="button"
            on:click={addSocialMedia}
            class="p-2 text-green-500 hover:text-green-700"
            disabled={!newSocialMedia.platform || !newSocialMedia.url}
            aria-label="Add social media link"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clip-rule="evenodd" />
            </svg>
          </button>
        </div>
      {:else}
        <button
          type="button"
          on:click={() => showNewSocialInput = true}
          class="text-sm text-blue-600 hover:text-blue-800 flex items-center"
          aria-label="Add Social Media Link"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clip-rule="evenodd" />
          </svg>
          Add Social Media Link
        </button>
      {/if}
    </div>
  
    <!-- Submit Button -->
    <div class="pt-4 flex gap-2">
      <button
        type="button"
        on:click={handleSubmit}
        disabled={isSubmitting}
        class="flex-1 justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {#if isSubmitting}
          <span class="flex items-center">
            <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            {vendor ? 'Updating...' : 'Saving...'}
          </span>
        {:else}
          {vendor ? 'Update Vendor' : 'Save Vendor'}
        {/if}
      </button>
      
      <button
        type="button"
        on:click={handleClose}
        class="flex-1 justify-center py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
      >
        Close
      </button>
    </div>
  </form>
</div>

<style>
  button, [type="button"] {
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.1s, background-color 0.2s;
  }
  button:active {
    transform: scale(0.98);
  }
</style>