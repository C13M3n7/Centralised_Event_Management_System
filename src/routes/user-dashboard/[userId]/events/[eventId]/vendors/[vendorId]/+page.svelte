<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import type { Vendor } from '$features/shared/types/vendor';
  import type { MenuItem } from '$features/fnb/types/menu';
  import { page } from '$app/stores';

  interface PageData {
    vendorInfo: Vendor;
    menuItems: MenuItem[];
    viewOnly: boolean;
  }

  export let data: PageData;

  let searchQuery = '';
  let selectedCategory = 'All';
  let showFilterOptions = false;
  let showFullDescription = false;
  let isBackButtonLoading = false;
  let userIdFromUrl = '';
  let dietaryFilters = {
    halal: false,
    vegetarian: false,
    vegan: false,
  };
  
  // Extract userId from URL
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    }
  }
  
  // Price range state
  let minPrice = data?.menuItems?.length > 0 ? 
    Math.min(...data.menuItems.map(item => item.basePrice)) : 0;
  let maxPrice = data?.menuItems?.length > 0 ? 
    Math.max(...data.menuItems.map(item => item.basePrice)) : 100;
  let priceRange = [minPrice, maxPrice];

  $: vendorInfo = data?.vendorInfo ?? {
    id: '',
    userId: '',
    businessName: '',
    logoUrl: '',
    averageRating: 0,
    contactEmail: '',
    eventId: '',
    createdAt: ''
  };

  $: menuItems = data?.menuItems ?? [];

  // Group items by category
  $: categorizedItems = menuItems.reduce((acc: Record<string, MenuItem[]>, item) => {
    if (item.isAvailable !== false && item.basePrice >= priceRange[0] && item.basePrice <= priceRange[1]) {
      const category = item.category || 'Other';
      const normalizedCategory = category.trim();
      
      if (!acc[normalizedCategory]) {
        acc[normalizedCategory] = [];
      }
      
      if (
        (!dietaryFilters.halal || item.dietaryTags?.includes('halal')) &&
        (!dietaryFilters.vegetarian || item.dietaryTags?.includes('vegetarian')) &&
        (!dietaryFilters.vegan || item.dietaryTags?.includes('vegan'))
      ) {
        acc[normalizedCategory].push(item);
      }
    }
    return acc;
  }, {});

  $: categories = ['All', ...Object.keys(categorizedItems).sort()];

  $: filteredItems = menuItems.filter(item => {
    const matchesSearch = searchQuery === '' || 
      item.name?.toLowerCase()?.includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || 
      item.category === selectedCategory;
    const matchesPrice = item.basePrice >= priceRange[0] && item.basePrice <= priceRange[1];
    const matchesDietary = (
      (!dietaryFilters.halal || item.dietaryTags?.includes('halal')) &&
      (!dietaryFilters.vegetarian || item.dietaryTags?.includes('vegetarian')) &&
      (!dietaryFilters.vegan || item.dietaryTags?.includes('vegan')) 
    );
    return (
      item.isAvailable !== false &&
      matchesSearch &&
      matchesCategory &&
      matchesPrice &&
      matchesDietary
    );
  });

  const formatPrice = (price: number | string | undefined): string => {
    if (price === undefined || price === null) return '0.00';
    return Number(price).toFixed(2);
  };

  function toggleFilter() {
    showFilterOptions = !showFilterOptions;
  }

  function selectCategory(category: string) {
    selectedCategory = category;
  }

  function toggleDietaryFilter(type: keyof typeof dietaryFilters) {
    dietaryFilters[type] = !dietaryFilters[type];
  }

  function updatePriceRange(min: number, max: number) {
    priceRange = [min, max];
  }

  function handleBack() {
    isBackButtonLoading = true;
    
    // Navigate back to the event page with vendors tab active
    const eventId = $page.params.eventId;
    const userId = $page.params.userId;
    goto(`/user-dashboard/${userId}/events/${eventId}?tab=vendors`, {
      replaceState: false,
      noScroll: false,
      keepFocus: false,
      invalidateAll: false
    }).finally(() => {
      isBackButtonLoading = false;
    });
  }
</script>

<div class="min-h-screen bg-gray-50 font-sans">
  <!-- Hero Section -->
  <div class="relative h-80 overflow-hidden">
    {#if vendorInfo.logoUrl}
      <img 
        src={vendorInfo.logoUrl} 
        alt={vendorInfo.businessName} 
        class="w-full h-full object-cover"
      />
      <div class="absolute inset-0 bg-gradient-to-b from-transparent via-black/20 to-black/60"></div>
    {:else}
      <div class="w-full h-full bg-gradient-to-br from-green-600 to-green-800"></div>
    {/if}
    <div class="absolute bottom-4 left-4 right-4 text-white">
      <h1 class="text-3xl font-bold mb-1">{vendorInfo.businessName}</h1>
      {#if vendorInfo.description}
        <p class="text-sm opacity-90">{vendorInfo.description}</p>
      {/if}
    </div>
  </div>

  <!-- Sticky Header with Back Button and Search -->
  <div class="sticky top-16 z-20 bg-white shadow-sm rounded-t-3xl -mt-2">
    <!-- View Only Banner -->
    <div class="bg-blue-50 border-b border-blue-200 px-5 py-3">
      <div class="flex items-center justify-center gap-2 text-blue-800">
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
        <span class="text-sm font-medium">View Only - Menu browsing mode</span>
      </div>
    </div>

    <!-- Back Button -->
    <div class="px-5 pt-4 flex items-center">
      <button
        on:click={handleBack}
        disabled={isBackButtonLoading}
        class="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors disabled:opacity-50"
      >
        {#if isBackButtonLoading}
          <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
        <span class="font-medium">Back</span>
      </button>
    </div>

    <!-- Search Bar -->
    <div class="px-5 py-4">
      <div class="relative">
        <input 
          bind:value={searchQuery}
          type="text"
          placeholder="Search menu..."
          class="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-200 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
        />
        <svg class="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>
    </div>

    <!-- Categories -->
    <div class="px-5 pb-4 overflow-x-auto">
      <div class="flex gap-2">
        {#each categories as category}
          <button
            on:click={() => selectCategory(category)}
            class="px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap"
            class:bg-green-600={selectedCategory === category}
            class:text-white={selectedCategory === category}
            class:bg-gray-100={selectedCategory !== category}
            class:text-gray-700={selectedCategory !== category}
          >
            {category}
          </button>
        {/each}
      </div>
    </div>
  </div>

  <!-- Menu Items Section -->
  <div class="px-5 pb-8 pt-6">
    {#if filteredItems.length === 0}
      <div class="text-center py-12">
        <svg class="mx-auto h-16 w-16 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 class="mt-4 text-lg font-medium text-gray-900">No items found</h3>
        <p class="mt-1 text-sm text-gray-500">Try adjusting your search or filters</p>
      </div>
    {:else}
      {#each Object.entries(categorizedItems) as [category, items]}
        {#if selectedCategory === 'All' || selectedCategory === category}
          <div class="mb-8">
            <h2 class="text-2xl font-bold mb-4 text-gray-900">{category}</h2>
            <div class="grid gap-4">
              {#each items as item}
                <div class="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
                  <div class="flex gap-4 p-4">
                    <!-- Item Image -->
                    {#if item.imageUrl}
                      <div class="w-24 h-24 flex-shrink-0 rounded-xl overflow-hidden">
                        <img 
                          src={item.imageUrl} 
                          alt={item.name}
                          class="w-full h-full object-cover"
                        />
                      </div>
                    {/if}
                    
                    <!-- Item Details -->
                    <div class="flex-1 min-w-0">
                      <h3 class="font-semibold text-gray-900 text-lg">{item.name}</h3>
                      {#if item.description}
                        <p class="text-sm text-gray-600 mt-1 line-clamp-2">{item.description}</p>
                      {/if}
                      
                      <!-- Dietary Tags -->
                      {#if item.dietaryTags && item.dietaryTags.length > 0}
                        <div class="flex gap-1 mt-2">
                          {#each item.dietaryTags as tag}
                            <span class="px-2 py-1 text-xs bg-green-100 text-green-700 rounded-full">
                              {tag}
                            </span>
                          {/each}
                        </div>
                      {/if}
                      
                      <!-- Price -->
                      <div class="mt-2 flex items-center justify-between">
                        <span class="text-lg font-bold text-green-600">
                          RM {formatPrice(item.basePrice)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      {/each}
    {/if}
  </div>
</div>

<style>
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>
