<script lang="ts">
  import { onMount } from 'svelte';
  import type { AppEvent } from '$features/shared/types/event';
  import { vendorCoreService } from '$features/fnb/services/vendors/vendorCoreService';
  import type { Vendor } from '$features/shared/types/vendor';
  import { page } from '$app/stores';
  
  export let event: AppEvent;
  
  let isLoading = true;
  let vendors: Vendor[] = [];
  let error: string | null = null;
  let userIdFromUrl = '';
  let isUserDashboard = false;
  let loadingVendorId: string | null = null; // Track which vendor card is loading

  // Check if we're in user dashboard context
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
        isUserDashboard = true;
      }
    }
  }

  onMount(async () => {
    try {
      // If event.vendors is present and is an array, use it. Otherwise, fetch dynamically.
      if (Array.isArray(event.vendors)) {
        vendors = event.vendors as Vendor[];
      } else if (event.id) {
        isLoading = true;
        vendors = await vendorCoreService.getVendorsByEvent(event.id);
      } else {
        vendors = [];
      }
    } catch (err) {
      console.error('Error loading vendors:', err);
      error = 'Failed to load vendors. Please try again later.';
    } finally {
      isLoading = false;
    }
  });

  function getVendorLink(vendorId: string): string {
    if (isUserDashboard) {
      return `/user-dashboard/${userIdFromUrl}/events/${event.id}/vendors/${vendorId}`;
    }
    return `/events/${event.id}/vendors/${vendorId}`;
  }
</script>

<!-- Vendors Section -->
<div class="bg-white rounded-2xl p-5 mb-2 shadow-md">
    <h2 class="text-[20px] font-medium text-black-900 mb-4">Event Vendors</h2>
    
    {#if error}
        <div class="text-center py-8 text-red-500">
            {error}
        </div>
    {:else if isLoading}
        <div class="text-center py-8">
            <p>Loading vendors...</p>
        </div>
    {:else if vendors.length === 0}
        <div class="text-center py-8">
            <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7v3a4 4 0 008 0V7m-8 4h8m-8 4h8m4-12a4 4 0 00-8 0v1h8V3z" />
            </svg>
            <h3 class="mt-2 text-lg font-medium text-gray-900">No vendors yet</h3>
        </div>
    {:else}
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {#each vendors as vendor (vendor.id)}
                <a 
                    href={getVendorLink(vendor.id)}
                    on:click={() => loadingVendorId = vendor.id}
                    class="block bg-white rounded-xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-xl transition-all active:scale-[0.98] relative"
                >
                    <!-- Loading Overlay -->
                    {#if loadingVendorId === vendor.id}
                        <div class="absolute inset-0 bg-white bg-opacity-90 rounded-xl z-10 flex items-center justify-center">
                            <div class="flex flex-col items-center">
                                <svg class="animate-spin h-8 w-8 text-green-600 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                <p class="text-sm text-gray-600 font-medium">Loading menu...</p>
                            </div>
                        </div>
                    {/if}
                    
                    <!-- Vendor Image -->
                    <div class="relative aspect-video overflow-hidden">
                        {#if vendor.logoUrl}
                            <img 
                                src={vendor.logoUrl} 
                                alt={vendor.businessName} 
                                class="w-full h-full object-contain transition-transform duration-300 hover:scale-105 bg-white p-4"
                                on:error={(e) => {
                                    const target = e.currentTarget as HTMLImageElement;
                                    if (target) target.src = '/images/fnb/default-vendor.jpg';
                                }}
                            />
                        {:else}
                            <div class="w-full h-full bg-gray-100 flex items-center justify-center">
                                <svg class="h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                </svg>
                            </div>
                        {/if}
                    </div>
                    
                    <!-- Vendor Content -->
                    <div class="p-4">
                        <h3 class="font-bold text-lg text-gray-900 truncate">{vendor.businessName}</h3>
                        
                        {#if vendor.description}
                            <p class="mt-1 text-sm text-gray-500 line-clamp-2">{vendor.description}</p>
                        {/if}
                        
                        <!-- Categories Section -->
                        {#if vendor.categories?.length}
                            <div class="mt-3 flex flex-wrap gap-2">
                                {#each vendor.categories.slice(0, 3) as category}
                                    <span class="text-xs px-3 py-1 bg-blue-50 text-blue-600 rounded-full border border-blue-200 font-medium">
                                        {category.name}
                                    </span>
                                {/each}
                                {#if vendor.categories.length > 3}
                                    <span class="text-xs px-3 py-1 bg-gray-50 text-gray-500 rounded-full border border-gray-200">
                                        +{vendor.categories.length - 3} more
                                    </span>
                                {/if}
                            </div>
                        {:else}
                            <div class="mt-3 flex flex-wrap gap-2">
                                <span class="text-xs px-3 py-1 bg-gray-50 text-gray-600 rounded-full border border-gray-200 font-medium">
                                    Food & Beverage
                                </span>
                            </div>
                        {/if}
                        
                        <!-- View Menu indicator -->
                        <div class="mt-4 flex items-center text-sm text-green-600 font-medium">
                            <span>View Menu</span>
                            <svg class="ml-1 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                            </svg>
                        </div>
                    </div>
                </a>
            {/each}
        </div>
    {/if}
</div>

<style>
    .line-clamp-2 {
        display: -webkit-box;
        line-clamp: 2;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
</style>