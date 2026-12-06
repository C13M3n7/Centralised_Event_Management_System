<!-- src/features/fnb/components/VendorCard.svelte -->
<script lang="ts">
  import type { Vendor } from '$features/shared/types/vendor';

  export let vendor: Vendor & { menuPreview?: Array<{id: string, name: string, basePrice: number, imageUrl: string}> };
  export let isLoading: boolean = false;
  
  // Format price helper
  const formatPrice = (price: number): string => {
    return price.toFixed(2);
  };
  
  // Calculate price range from menu preview
  $: priceRange = vendor.menuPreview && vendor.menuPreview.length > 0 
    ? {
        min: Math.min(...vendor.menuPreview.map(item => item.basePrice)),
        max: Math.max(...vendor.menuPreview.map(item => item.basePrice))
      }
    : null;
</script>

<div 
  data-testid="vendor-card"
  class="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-xl transition-all relative"
>
  {#if isLoading}
    <div class="absolute inset-0 bg-white bg-opacity-90 flex items-center justify-center z-10">
      <div class="flex flex-col items-center gap-2">
        <svg class="animate-spin h-8 w-8 text-green-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <span class="text-sm text-gray-600 font-medium">Loading menu...</span>
      </div>
    </div>
  {/if}
  
  <!-- Image with Aspect Ratio -->
  <div class="relative aspect-video overflow-hidden bg-gray-100">
    {#if vendor.logoUrl}
      <img 
        src={vendor.logoUrl} 
        alt={vendor.businessName} 
        class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
        on:error={(e) => { const target = e.target as HTMLImageElement; if (target) target.src = '/images/fnb/default-vendor.jpg'; }}
      />
    {:else}
      <div class="w-full h-full bg-gray-100 flex items-center justify-center">
        <svg class="h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      </div>
    {/if}
  </div>
  
  <!-- Content -->
  <div class="p-4">
    <h3 class="font-medium text-lg text-gray-800 truncate group-hover:text-lime-500 group-hover:font-bold transition-colors duration-200 ease-out">{vendor.businessName}</h3>
    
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
      <!-- Fallback: Show a default category if none exist -->
      <div class="mt-3 flex flex-wrap gap-2">
        <span class="text-xs px-3 py-1 bg-gray-50 text-gray-600 rounded-full border border-gray-200 font-medium">
          Food & Beverage
        </span>
      </div>
    {/if}
    
    <!-- Vendor Features (if any) -->
    {#if vendor.features?.length}
      <div class="mt-2 flex flex-wrap gap-2">
        {#each vendor.features.slice(0, 2) as feature}
          <span class="text-xs px-2 py-1 bg-orange-50 text-orange-600 rounded-full border border-orange-200">
            {feature}
          </span>
        {/each}
      </div>
    {/if}
  </div>
</div>