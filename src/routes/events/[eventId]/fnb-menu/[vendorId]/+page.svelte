<script lang="ts">
  import { onMount } from 'svelte';
  import { cart, updateCartItem, getCartItemQuantity } from '$features/fnb/stores/cartStore';
  import CartSummaryModal from '$features/fnb/components/CartSummaryModal.svelte';
  import { goto } from '$app/navigation';
  import type { Vendor } from '$features/shared/types/vendor';
  import type { MenuItem } from '$features/fnb/types/menu';
  import { page } from '$app/stores';
  import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';

  // Define the expected data shape from the server
  interface PageData {
    vendorInfo: Vendor;
    menuItems: MenuItem[];
  }

  export let data: PageData;

  // State with proper typing
  let searchQuery = '';
  let selectedCategory = 'All';
  let showShareOptions = false;
  let showCartModal = false;
  let showFilterOptions = false;
  let showFullDescription = false;
  let isBackButtonLoading = false;
  let isShareLoading = false;
  let isCopyLinkLoading = false;
  let isAddToCartLoading = false;
  let isViewCartLoading = false;
  let dietaryFilters = {
    halal: false,
    vegetarian: false,
    vegan: false,
  };
  
  // Variant selection modal state
  let showVariantModal = false;
  let selectedItem: MenuItem | null = null;
  let selectedVariants: any[] = []; // Changed to array for multiple selections
  let variantQuantity = 1;
  const MAX_VARIANTS = 3;
  
  // Table-related state
  let tableId: string | null = null;
  let tableCode: string | null = null;
  
  // Get table parameters from URL
  $: tableCodeParam = $page.url.searchParams.get('tableCode');
  $: tableIdParam = $page.url.searchParams.get('tableId');
  
  // Set table info if available from URL params
  $: {
    if (tableCodeParam) tableCode = tableCodeParam;
    if (tableIdParam) tableId = tableIdParam;
  }
  
  // Price range state
  let minPrice = data?.menuItems?.length > 0 ? 
    Math.min(...data.menuItems.map(item => item.basePrice)) : 0;
  let maxPrice = data?.menuItems?.length > 0 ? 
    Math.max(...data.menuItems.map(item => item.basePrice)) : 100;
  let priceRange = [minPrice, maxPrice];

  // Safe data access 
  $: vendorInfo = data?.vendorInfo ?? {
    id: '',
    userId: '',
    businessName: '',
    logoUrl: '',        // Added logoUrl with empty string as fallback
    averageRating: 0,   // Added averageRating with 0 as fallback
    contactEmail: '',
    eventId: '',
    createdAt: ''
  };

  $: menuItems = data?.menuItems ?? [];

  // Group items by category, excluding unavailable items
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

  // Derive categories from categorizedItems
  $: categories = ['All', ...Object.keys(categorizedItems).sort()];

  // Filter items based on search, category and availability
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

  // Fetch table info on mount if tableCode exists
  onMount(async () => {
    const tableCodeParam = $page.url.searchParams.get('tableCode');
    if (tableCodeParam) {
      const tableInfo = await getTableInfoByCode(tableCodeParam);
      if (tableInfo) {
        tableId = tableInfo.tableId;
      }
    }
    
    // Check if we should open the cart modal (e.g., when returning from payment page)
    const openCartParam = $page.url.searchParams.get('openCart');
    if (openCartParam === 'true') {
      showCartModal = true;
      // Clean up the URL by removing the openCart parameter
      const url = new URL(window.location.href);
      url.searchParams.delete('openCart');
      window.history.replaceState({}, '', url);
    }
  });

  // Helper function to safely format prices
  const formatPrice = (price: number | string | undefined): string => {
    if (price === undefined || price === null) return '0.00';
    return Number(price).toFixed(2);
  };

  /**
   * Opens variant selection modal for items with variants
   * @param item - The menu item to configure
   */
  function openVariantModal(item: MenuItem) {
    selectedItem = item;
    selectedVariants = [];
    variantQuantity = 1;
    showVariantModal = true;
  }

  /**
   * Closes the variant selection modal
   */
  function closeVariantModal() {
    showVariantModal = false;
    selectedItem = null;
    selectedVariants = [];
    variantQuantity = 1;
  }

  /**
   * Handles variant selection with limit
   */
  function toggleVariant(variant: any) {
    const isSelected = selectedVariants.some(v => v.name === variant.name);
    
    console.log('toggleVariant called:', { 
      variantName: variant.name, 
      isSelected, 
      currentCount: selectedVariants.length,
      selectedVariants: selectedVariants.map(v => v.name)
    });
    
    if (isSelected) {
      // Always allow removing a selected variant
      selectedVariants = selectedVariants.filter(v => v.name !== variant.name);
      console.log('Removed variant. New count:', selectedVariants.length);
    } else {
      // Only add variant if under limit
      if (selectedVariants.length < MAX_VARIANTS) {
        selectedVariants = [...selectedVariants, variant];
        console.log('Added variant. New count:', selectedVariants.length);
      } else {
        console.log('Cannot add - at limit');
      }
      // If at limit, do nothing (don't add)
    }
  }

  /**
   * Checks if variant is selected
   */
  function isVariantSelected(variant: any): boolean {
    return selectedVariants.some(v => v.name === variant.name);
  }

  /**
   * Checks if all required variants are selected
   */
  function areRequiredVariantsSelected(): boolean {
    // Allow items to be added even without selecting variants (variants are optional)
    // This allows flexibility for users who don't want any customizations
    return true;
  }

  /**
   * Calculates the total price including selected variants
   */
  function calculateTotalPrice(): number {
    if (!selectedItem) return 0;
    let total = selectedItem.basePrice;
    
    // Add price adjustments from selected variants
    selectedVariants.forEach(variant => {
      if (variant.priceAdjustment) {
        total += variant.priceAdjustment;
      }
    });
    
    return total;
  }

  /**
   * Adds item with selected variants to cart
   */
  async function addItemWithVariants() {
    if (!selectedItem) return;

    isAddToCartLoading = true;
    try {
      // Convert selected variants to the expected format
      const selectedVariantsArray = selectedVariants.map((variant: any) => ({
        name: variant.name,
        priceAdjustment: variant.priceAdjustment || 0
      }));

      updateCartItem(
        vendorInfo.id,
        {
          id: vendorInfo.id,
          businessName: vendorInfo.businessName,
          logoUrl: vendorInfo.logoUrl
        },
        {
          id: selectedItem.id,
          name: selectedItem.name,
          basePrice: selectedItem.basePrice, // Keep original base price, let cart handle variants
          imageUrl: selectedItem.imageUrl,
          dietaryTags: selectedItem.dietaryTags,
          variants: selectedVariantsArray // Selected variants
        },
        variantQuantity
      );

      closeVariantModal();
    } catch (error) {
      console.error('Failed to add item to cart:', error);
      alert('Failed to add item to cart');
    } finally {
      isAddToCartLoading = false;
    }
  }

  // Reactive cart calculations for current vendor
  $: currentVendorCart = $cart[vendorInfo.id];
  $: currentVendorCartCount = currentVendorCart ? currentVendorCart.items.reduce((sum: number, item: any) => sum + item.quantity, 0) : 0;
  $: currentVendorCartTotal = currentVendorCart ? 
    currentVendorCart.items.reduce((total, item) => {
      const variantAdjustment = item.variants?.reduce((adj, variant) => adj + variant.priceAdjustment, 0) || 0;
      const totalPrice = item.basePrice + variantAdjustment;
      return total + (totalPrice * item.quantity);
    }, 0) : 0;

  // Create a reactive record that updates whenever cart changes - force new object creation
  $: itemQuantitiesRecord = (() => {
    const record: Record<string, number> = {};
    const vendorCart = $cart[vendorInfo.id];
    if (vendorCart && vendorCart.items) {
      vendorCart.items.forEach(cartItem => {
        // Use originalId which is the base menu item ID (same for all variants)
        const baseId = cartItem.originalId;
        record[baseId] = (record[baseId] || 0) + cartItem.quantity;
      });
    }
    return record;
  })();

  /**
   * Gets the current quantity of an item in cart - now properly reactive
   */
  function getItemQuantity(itemId: string): number {
    return itemQuantitiesRecord[itemId] || 0;
  }

  /**
   * Checks if item has meaningful variants (more than just a free standard option)
   */
  function hasMeaningfulVariants(item: MenuItem): boolean {
    if (!item.variants || item.variants.length === 0) {
      return false;
    }
    
    // Filter out duplicate variants and check if they have any price adjustments
    const uniqueVariants = item.variants.filter((variant, index, array) => 
      array.findIndex(v => v.name === variant.name) === index
    );
    
    // If only one variant and it's free, it's not meaningful
    if (uniqueVariants.length === 1 && 
        (uniqueVariants[0].priceAdjustment === 0 || !uniqueVariants[0].priceAdjustment)) {
      return false;
    }
    
    // If all variants are free, it's not meaningful
    const allFree = uniqueVariants.every(v => !v.priceAdjustment || v.priceAdjustment === 0);
    if (allFree && uniqueVariants.length === 1) {
      return false;
    }
    
    return true;
  }

  /**
   * Updates the quantity of an item in the cart
   * @param item - The menu item to update
   * @param change - The quantity change (+1 or -1)
   */
  function handleQuantityChange(item: MenuItem, change: number) {
    // Check if item has meaningful variants and we're adding (not removing)
    if (hasMeaningfulVariants(item) && change > 0) {
      openVariantModal(item);
      return;
    }

    // For items without variants or when removing
    updateCartItem(
      vendorInfo.id,
      {
        id: vendorInfo.id,
        businessName: vendorInfo.businessName,
        logoUrl: vendorInfo.logoUrl
      },
      {
        id: item.id,
        name: item.name,
        basePrice: item.basePrice,
        imageUrl: item.imageUrl,
        dietaryTags: item.dietaryTags,
        variants: []
      },
      change
    );
  }

  /**
   * Handles adding/removing items with animation feedback
   */
  function handleItemUpdate(item: MenuItem, change: number) {
    // Add animation class to the button
    const buttonId = `item-${item.id}-btn`;
    const button = document.getElementById(buttonId);
    if (button) {
      button.classList.add('animate-ping-once');
      setTimeout(() => button.classList.remove('animate-ping-once'), 300);
    }
    
    handleQuantityChange(item, change);
  }

  /**
   * Shares vendor information using Web Share API or falls back to copy link
   */
  async function shareVendor() {
    isShareLoading = true;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Check out ${vendorInfo.businessName}`,
          text: `I found this great vendor at the event! ${vendorInfo.description}`,
          url: window.location.href
        });
      } else {
        showShareOptions = true;
      }
    } catch (error) {
      console.error('Share failed:', error);
    } finally {
      isShareLoading = false;
    }
  }

  /**
   * Copies the current page URL to clipboard
   */
  async function copyLink() {
    isCopyLinkLoading = true;
    try {
      await navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
      showShareOptions = false;
    } catch (error) {
      console.error('Copy failed:', error);
      alert('Failed to copy link');
    } finally {
      isCopyLinkLoading = false;
    }
  }

  /**
   * Scrolls to a specific category section
   * @param category - The category ID to scroll to
   */
  function scrollToCategory(category: string) {
    if (category !== 'All') {
      const element = document.getElementById(`category-${category}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /**
   * Toggles the filter options modal
   */
  function toggleFilter() {
    showFilterOptions = !showFilterOptions;
  }

  /**
   * Selects a category and scrolls to it
   * @param category - The category to select
   */
  function selectCategory(category: string) {
    selectedCategory = category;
    scrollToCategory(category);
  }

  /**
   * Toggles the dietary filter
   * @param type - The dietary type to toggle
   */
  function toggleDietaryFilter(type: keyof typeof dietaryFilters) {
    dietaryFilters[type] = !dietaryFilters[type];
  }

  /**
   * Updates the price range filter
   * @param min - The minimum price
   * @param max - The maximum price
   */
  function updatePriceRange(min: number, max: number) {
    priceRange = [min, max];
  }
</script>

<div class="min-h-screen bg-gray-50 font-sans">
  <!-- Hero Section with Parallax Effect -->
  <div class="relative h-80 overflow-hidden">
    {#if vendorInfo.logoUrl}
      <img 
        src={vendorInfo.logoUrl} 
        alt={vendorInfo.businessName} 
        class="w-full h-full object-cover object-center transform transition-transform duration-300 hover:scale-105"
      />
      <div class="absolute inset-0 bg-gradient-to-b from-black/20 to-black/60"></div>
    {:else}
      <div class="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-20 w-20 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </svg>
      </div>
    {/if}
  </div>

  <!-- Sticky Header with Back Button and Search -->
  <div class="sticky top-0 z-20 bg-white shadow-sm rounded-t-3xl -mt-4">
    <!-- Navigation Bar with Back Button -->
    <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
      <div class="flex items-center gap-3">
        <button 
          on:click={async () => {
            isBackButtonLoading = true;
            const baseUrl = `/events/${$page.params.eventId}/fnb-menu`;
            const url = tableCodeParam ? `${baseUrl}?tableCode=${tableCodeParam}` : baseUrl;
            await goto(url);
            isBackButtonLoading = false;
          }}
          disabled={isBackButtonLoading}
          class="w-9 h-9 flex items-center justify-center bg-gray-100 rounded-full shadow-sm hover:bg-gray-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Go back"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin h-4 w-4 text-gray-800" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="m12 2a10 10 0 0 0-10 10h4a6 6 0 0 1 6-6v-4z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-gray-800" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        <h1 class="text-lg font-semibold text-gray-900">{vendorInfo.businessName}</h1>
      </div>
      
      <button 
        on:click={shareVendor}
        disabled={isShareLoading}
        class="w-9 h-9 flex items-center justify-center bg-gray-100 rounded-full shadow-sm hover:bg-gray-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Share vendor"
      >
        {#if isShareLoading}
          <svg class="animate-spin h-4 w-4 text-gray-800" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="m12 2a10 10 0 0 0-10 10h4a6 6 0 0 1 6-6v-4z"></path>
          </svg>
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-gray-800" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
        {/if}
      </button>
    </div>

    <!-- Search and Filter -->
    <div class="px-5 pt-3 pb-2">
      <div class="relative">
        <input
          type="text"
          bind:value={searchQuery}
          placeholder="Search menu..."
          class="w-full pl-10 pr-4 py-3 bg-gray-100 rounded-lg border-none focus:ring-2 focus:ring-gray-300 focus:bg-white text-sm"
        />
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <button 
          on:click={toggleFilter}
          class="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
          aria-label="toggle filter"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Categories -->
    <div class="px-5 pt-2 pb-3 border-b border-gray-100">
      <div class="flex overflow-x-auto gap-4 pb-2 scrollbar-hide">
        {#each categories as category (category)}
          <button
            on:click={() => selectCategory(category as string)}
            class={`whitespace-nowrap px-1 pb-2 text-sm font-medium transition-all relative ${
              selectedCategory === category 
                ? 'text-gray-900' 
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {category}
            {#if selectedCategory === category}
              <div class="absolute bottom-0 left-0 right-0 h-0.5 bg-gray-900 rounded-full"></div>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  </div>

  <!-- Menu Items Section -->
  <div class="px-5 pb-24">
    {#each Object.entries(categorizedItems) as [category, items]}
      {#if items.length > 0} <!-- Only show categories with available items -->
        <div id={`category-${category}`} class="pt-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-3">{category}</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {#each items as item (item.id)}
              {@const itemQty = itemQuantitiesRecord[item.id] || 0}
              {#if searchQuery === '' || item.name?.toLowerCase()?.includes(searchQuery.toLowerCase())}
                <div class="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100 transition-all hover:shadow-md hover:border-gray-200 relative">
                  <!-- Sold Out Overlay - covers entire card -->
                  {#if item.isAvailable === false}
                    <div class="absolute inset-0 bg-gray-900/60 backdrop-blur-sm z-20 flex items-center justify-center rounded-xl pointer-events-none">
                      <div class="text-center">
                        <div class="bg-red-600 px-6 py-3 rounded-lg shadow-xl">
                          <p class="text-white font-bold text-xl uppercase tracking-wider">Sold Out</p>
                        </div>
                      </div>
                    </div>
                  {/if}
                  
                  <!-- Image with overlay -->
                  <div class="relative aspect-square w-full">
                    {#if item.imageUrl}
                      <img 
                        src={item.imageUrl} 
                        alt={item.name} 
                        class="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    {:else}
                      <div class="w-full h-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                      </div>
                    {/if}
                    
                    <!-- Item info overlay -->
                    <div class="absolute inset-0 bg-gradient-to-t from-black/40 via-black/10 to-transparent p-4 flex flex-col justify-between">
                      <!-- Top badges section -->
                      <div class="flex items-start justify-between">
                        <div class="flex flex-col gap-2">
                          <!-- Sold Out Badge -->
                          {#if item.isAvailable === false}
                            <span class="inline-flex items-center px-3 py-1.5 bg-red-600 text-white text-xs font-bold rounded-full shadow-lg uppercase tracking-wide">
                              <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 mr-1.5" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M13.477 14.89A6 6 0 015.11 6.524l8.367 8.368zm1.414-1.414L6.524 5.11a6 6 0 018.367 8.367zM18 10a8 8 0 11-16 0 8 8 0 0116 0z" clip-rule="evenodd" />
                              </svg>
                              Sold Out
                            </span>
                          <!-- Customizable indicator -->
                          {:else if hasMeaningfulVariants(item)}
                            <span class="inline-flex items-center px-2.5 py-1.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white text-xs font-semibold rounded-full shadow-sm">
                              <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clip-rule="evenodd" />
                              </svg>
                              Customizable
                            </span>
                          {/if}
                        </div>
                      </div>
                      
                      <!-- Item details -->
                      <div>
                        <h3 class="text-lg font-semibold text-white">{item.name}</h3>
                        <p class="text-sm text-white/90">RM{formatPrice(item.basePrice)}</p>
                        {#if hasMeaningfulVariants(item)}
                          <p class="text-xs text-white/80 mt-1">Tap + to customize</p>
                        {/if}
                      </div>
                    </div>
                    
                    <!-- Cart controls -->
                    <div class="absolute top-3 right-3">
                      {#if item.isAvailable === false}
                        <!-- Disabled state for sold out items -->
                        <div class="w-8 h-8 flex items-center justify-center bg-gray-400/90 backdrop-blur rounded-full shadow-sm cursor-not-allowed" title="Item is sold out">
                          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor">
                            <path fill-rule="evenodd" d="M13.477 14.89A6 6 0 015.11 6.524l8.367 8.368zm1.414-1.414L6.524 5.11a6 6 0 018.367 8.367zM18 10a8 8 0 11-16 0 8 8 0 0116 0z" clip-rule="evenodd" />
                          </svg>
                        </div>
                      {:else if itemQty > 0}
                        <div class="flex items-center bg-white/90 backdrop-blur rounded-full shadow-sm overflow-hidden transition-all">
                          <button
                            id={`item-${item.id}-btn`}
                            on:click|stopPropagation={() => handleItemUpdate(item, -1)}
                            class="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:bg-gray-200 transition-colors"
                            aria-label="Decrease quantity"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
                            </svg>
                          </button>
                          <span class="px-2 text-sm font-medium min-w-[1.5rem] text-center">
                            {itemQty}
                          </span>
                          <button
                            on:click|stopPropagation={() => handleItemUpdate(item, 1)}
                            class="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:bg-gray-200 transition-colors"
                            aria-label="Increase quantity"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                            </svg>
                          </button>
                        </div>
                      {:else}
                        <div class="flex items-center bg-white/90 backdrop-blur rounded-full shadow-sm overflow-hidden transition-all">
                          <button
                            id={`item-${item.id}-btn`}
                            on:click|stopPropagation={() => handleQuantityChange(item, -1)}
                            class="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:bg-gray-200 transition-colors"
                            aria-label="Decrease quantity"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
                            </svg>
                          </button>
                          <span class="px-2 text-sm font-medium min-w-[1.5rem] text-center">
                            {getItemQuantity(item.id)}
                          </span>
                          <button
                            id={`item-${item.id}-btn`}
                            on:click|stopPropagation={() => handleItemUpdate(item, 1)}
                            class="w-8 h-8 flex items-center justify-center bg-white/90 backdrop-blur rounded-full shadow-sm text-gray-700 hover:bg-white hover:shadow-md active:scale-95 transition-all"
                            aria-label="Add to cart"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                            </svg>
                          </button>
                        </div>
                      {/if}
                    </div>
                  </div>
                  
                  <!-- Item details -->
                  <div class="p-4">
                    <p class="text-sm text-gray-600 line-clamp-2">{item.description}</p>
                    
                    {#if item.dietaryTags && item.dietaryTags.length > 0}
                      <div class="mt-2 flex flex-wrap gap-1">
                        {#each item.dietaryTags as tag}
                          {#if tag === 'halal'}
                            <span class="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">Halal</span>
                          {:else if tag === 'vegetarian'}
                            <span class="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full">Vegetarian</span>
                          {:else if tag === 'vegan'}
                            <span class="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded-full">Vegan</span>
                          {:else}
                            <span class="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded-full">{tag}</span>
                          {/if}
                        {/each}
                      </div>
                    {/if}
                  </div>
                </div>
              {/if}
            {/each}
          </div>
        </div>
      {/if}
    {/each}
    {#if Object.keys(categorizedItems).length === 0}
      <div class="text-center py-16">
        <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 class="mt-4 text-lg font-medium text-gray-900">No items available</h3>
        <p class="mt-1 text-sm text-gray-500">Try adjusting your filters or search.</p>
      </div>
    {/if}
  </div>

  <!-- Floating Cart Button -->
  {#if currentVendorCartCount > 0}
    <div class="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-20 w-full max-w-md px-5">
      <button 
        data-testid="cart-button"
        on:click={async () => {
          isViewCartLoading = true;
          try {
            await new Promise(resolve => setTimeout(resolve, 100));
            showCartModal = true;
          } finally {
            isViewCartLoading = false;
          }
        }}
        disabled={isViewCartLoading}
        class="w-full py-4 bg-gray-900 text-white rounded-full px-2 font-medium shadow-lg transition-all flex items-center justify-center gap-2 hover:bg-gray-800 active:scale-95 disabled:cursor-not-allowed"
      >
        {#if isViewCartLoading}
          <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span class="font-semibold">Viewing Cart...</span>
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          View Cart ({currentVendorCartCount} items) • RM{currentVendorCartTotal.toFixed(2)}
        {/if}
      </button>
    </div>
  {/if}

  <!-- Cart Summary Modal -->
  {#if showCartModal}
    <CartSummaryModal 
      isOpen={showCartModal}
      onClose={() => showCartModal = false}
      vendorId={vendorInfo.id}
      {tableId}
      menuItems={menuItems}
    />
  {/if}

  <!-- Filter Modal -->
  {#if showFilterOptions}
    <div class="fixed inset-0 bg-black/50 z-30 flex items-end" role="dialog" tabindex="0" aria-label="Filter options" on:click|self={() => showFilterOptions = false} on:keydown={(e) => { if (e.key === 'Escape') showFilterOptions = false; }} aria-hidden="true">
      <div class="bg-white rounded-t-2xl w-full p-5 animate-slide-up">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-semibold text-gray-900">Filters</h3>
          <button on:click={() => showFilterOptions = false} class="text-gray-500 hover:text-gray-700" aria-label="show filter options">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <div class="space-y-6">
          <!-- Price Range -->
          <div>
            <h4 class="text-sm font-medium text-gray-700 mb-3">Price Range</h4>
            <div class="px-2">
              <input 
                type="range" 
                min={minPrice} 
                max={maxPrice} 
                bind:value={priceRange[1]}
                on:input={(e) => updatePriceRange(priceRange[0], Number((e.target as HTMLInputElement).value))}
                class="w-full h-1 bg-gray-200 rounded-full appearance-none cursor-pointer"
              />
              <div class="flex justify-between text-xs text-gray-500 mt-2">
                <span>RM{priceRange[0].toFixed(2)}</span>
                <span>RM{priceRange[1].toFixed(2)}</span>
              </div>
            </div>
          </div>
          
          <!-- Dietary Preferences -->
          <div>
            <h4 class="text-sm font-medium text-gray-700 mb-3">Dietary</h4>
            <div class="grid grid-cols-2 gap-2">
              <button 
                on:click={() => toggleDietaryFilter('halal')}
                class={`px-3 py-2 rounded-lg border text-sm transition-all ${dietaryFilters.halal ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'}`}
              >
                Halal
              </button>
              <button 
                on:click={() => toggleDietaryFilter('vegetarian')}
                class={`px-3 py-2 rounded-lg border text-sm transition-all ${dietaryFilters.vegetarian ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'}`}
              >
                Vegetarian
              </button>
              <button 
                on:click={() => toggleDietaryFilter('vegan')}
                class={`px-3 py-2 rounded-lg border text-sm transition-all ${dietaryFilters.vegan ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'}`}
              >
                Vegan
              </button>
            </div>
          </div>
          
          <button 
            on:click={toggleFilter}
            class="w-full py-4 bg-gray-900 text-white rounded-lg font-medium mt-4 hover:bg-gray-800 transition-all"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Share Modal -->
  {#if showShareOptions}
    <div class="fixed inset-0 bg-black/50 z-40 flex items-center justify-center p-6" role="dialog" tabindex="0" aria-label="Share options" on:click|self={() => showShareOptions = false} on:keydown={(e) => { if (e.key === 'Escape') showShareOptions = false; }} aria-hidden="true">
      <div class="bg-white rounded-xl p-6 w-full max-w-sm">
        <h3 class="text-lg font-semibold text-gray-900">Share this vendor</h3>
        <div class="mt-4 space-y-3">
          <button 
            on:click={copyLink}
            disabled={isCopyLinkLoading}
            class="w-full flex items-center justify-between p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Copy link to clipboard"
          >
            <span class="text-gray-700">
              {#if isCopyLinkLoading}
                Copying...
              {:else}
                Copy link
              {/if}
            </span>
            {#if isCopyLinkLoading}
              <svg class="animate-spin h-5 w-5 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="m12 2a10 10 0 0 0-10 10h4a6 6 0 0 1 6-6v-4z"></path>
              </svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
              </svg>
            {/if}
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Variant Selection Modal -->
  {#if showVariantModal && selectedItem}
    <div 
      class="fixed inset-0 bg-black/50 z-50 flex items-end" 
      role="presentation"
      on:click|self={closeVariantModal}
      on:keydown={(e) => { if (e.key === 'Escape') closeVariantModal(); }}
    >
      <div class="bg-white rounded-t-2xl w-full max-h-[80vh] overflow-y-auto animate-slide-up" role="dialog" tabindex="-1" aria-label="Select variants" on:keydown={(e) => { if (e.key === 'Escape') closeVariantModal(); }}>
        <!-- Header -->
        <div class="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
          <div class="flex justify-between items-center">
            <h3 class="text-lg font-semibold text-gray-900">Customize {selectedItem.name}</h3>
            <button on:click={closeVariantModal} class="text-gray-500 hover:text-gray-700" aria-label="Close variant modal">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Item Image and Base Info -->
        <div class="px-6 py-4 border-b border-gray-100">
          <div class="flex gap-4">
            {#if selectedItem.imageUrl}
              <img src={selectedItem.imageUrl} alt={selectedItem.name} class="w-20 h-20 rounded-lg object-cover" />
            {:else}
              <div class="w-20 h-20 rounded-lg bg-gray-100 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
            {/if}
            <div class="flex-1">
              <h4 class="font-semibold text-gray-900">{selectedItem.name}</h4>
              <p class="text-sm text-gray-600 mt-1">{selectedItem.description || ''}</p>
              <p class="text-lg font-bold text-gray-900 mt-2">RM{formatPrice(calculateTotalPrice())}</p>
            </div>
          </div>
        </div>

        <!-- Variants Selection -->
        <div class="px-6 py-4 space-y-6">
          {#if selectedItem.variants && selectedItem.variants.length > 0}
            <div>
              <div class="flex items-center justify-between mb-3">
                <h5 class="font-medium text-gray-900">
                  Select Options 
                  <span class="text-gray-500 text-sm">(Choose up to {MAX_VARIANTS})</span>
                </h5>
                <span class="text-sm font-medium text-gray-600">
                  {selectedVariants.length}/{MAX_VARIANTS} selected
                </span>
              </div>
              <div class="space-y-2">
                {#each selectedItem.variants.filter((variant, index, array) => 
                  array.findIndex(v => v.name === variant.name) === index
                ) as variant (variant.name)}
                  <div 
                    class="flex items-center justify-between p-3 border rounded-lg transition-all" 
                    class:cursor-pointer={selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name)}
                    class:cursor-not-allowed={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}
                    class:bg-blue-50={selectedVariants.some(v => v.name === variant.name)} 
                    class:border-blue-300={selectedVariants.some(v => v.name === variant.name)}
                    class:bg-gray-50={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}
                    class:border-gray-300={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}
                    class:border-gray-200={selectedVariants.length < MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}
                    class:hover:bg-gray-50={selectedVariants.length < MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}
                    role="button"
                    tabindex={selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name) ? 0 : -1}
                    aria-pressed={selectedVariants.some(v => v.name === variant.name)}
                    aria-label="{variant.name} - {selectedVariants.some(v => v.name === variant.name) ? 'selected' : 'not selected'}"
                    on:click|preventDefault={() => {
                      const canSelect = selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name);
                      if (canSelect) {
                        toggleVariant(variant);
                      }
                    }}
                    on:keydown={(e) => {
                      const canSelect = selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name);
                      if ((e.key === 'Enter' || e.key === ' ') && canSelect) {
                        e.preventDefault();
                        toggleVariant(variant);
                      }
                    }}
                  >
                    <div class="flex items-center">
                      <div class="relative mr-3 flex-shrink-0">
                        <!-- Custom checkbox background -->
                        <div 
                          class="w-5 h-5 rounded border-2 flex items-center justify-center transition-all"
                          class:border-blue-600={selectedVariants.some(v => v.name === variant.name)}
                          class:bg-blue-600={selectedVariants.some(v => v.name === variant.name)}
                          class:border-gray-400={!selectedVariants.some(v => v.name === variant.name)}
                          class:bg-white={!selectedVariants.some(v => v.name === variant.name)}
                          class:opacity-40={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}
                        >
                          {#if selectedVariants.some(v => v.name === variant.name)}
                            <svg class="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="4">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path>
                            </svg>
                          {/if}
                        </div>
                      </div>
                      <div>
                        <p class="font-medium" 
                           class:text-gray-900={selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name)} 
                           class:text-gray-400={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}>
                          {variant.name}
                        </p>
                      </div>
                    </div>
                    <div class="text-right">
                      {#if variant.priceAdjustment > 0}
                        <span class="text-sm font-medium" 
                              class:text-green-600={selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name)} 
                              class:text-gray-400={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}>
                          +RM{formatPrice(variant.priceAdjustment)}
                        </span>
                      {:else if variant.priceAdjustment < 0}
                        <span class="text-sm font-medium" 
                              class:text-red-600={selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name)} 
                              class:text-gray-400={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}>
                          -RM{formatPrice(Math.abs(variant.priceAdjustment))}
                        </span>
                      {:else}
                        <span class="text-sm" 
                              class:text-gray-500={selectedVariants.length < MAX_VARIANTS || selectedVariants.some(v => v.name === variant.name)} 
                              class:text-gray-400={selectedVariants.length >= MAX_VARIANTS && !selectedVariants.some(v => v.name === variant.name)}>
                          Free
                        </span>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
              
              {#if selectedVariants.length >= MAX_VARIANTS}
                <p class="text-xs text-orange-600 mt-2 flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                  Maximum selections reached. Uncheck an option to select a different one.
                </p>
              {/if}
            </div>
          {/if}

          <!-- Quantity Selection -->
          <div>
            <h5 class="font-medium text-gray-900 mb-3">Quantity</h5>
            <div class="flex items-center justify-center bg-gray-50 rounded-lg p-4">
              <button 
                on:click={() => variantQuantity = Math.max(1, variantQuantity - 1)}
                class="w-10 h-10 flex items-center justify-center rounded-full bg-white border border-gray-200 hover:bg-gray-100 active:bg-gray-200 transition-colors"
                aria-label="Decrease quantity"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
                </svg>
              </button>
              <span class="mx-6 text-xl font-semibold min-w-[3rem] text-center">{variantQuantity}</span>
              <button 
                on:click={() => variantQuantity++}
                class="w-10 h-10 flex items-center justify-center rounded-full bg-white border border-gray-200 hover:bg-gray-100 active:bg-gray-200 transition-colors"
                aria-label="Increase quantity"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Footer with Add Button -->
        <div class="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4">
          {#if selectedItem}
            {@const canAddToCart = areRequiredVariantsSelected()}
            <button 
              on:click={addItemWithVariants}
              disabled={!canAddToCart || isAddToCartLoading}
              class={`w-full py-4 rounded-lg font-medium transition-all ${
                (canAddToCart && !isAddToCartLoading)
                  ? 'bg-gray-900 text-white hover:bg-gray-800 active:scale-95' 
                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
              }`}
            >
              {#if isAddToCartLoading}
                <span class="flex items-center justify-center gap-2">
                  <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="m12 2a10 10 0 0 0-10 10h4a6 6 0 0 1 6-6v-4z"></path>
                  </svg>
                  Adding...
                </span>
              {:else if canAddToCart}
                Add {variantQuantity} to Cart • RM{formatPrice(calculateTotalPrice() * variantQuantity)}
              {:else}
                Please select at least one option
              {/if}
            </button>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .animate-slide-up {
    animation: slideUp 0.3s ease-out forwards;
  }
  
  @keyframes slideUp {
    from {
      transform: translateY(100%);
    }
    to {
      transform: translateY(0);
    }
  }
  .animate-ping-once {
    animation: ping 0.3s ease-out;
  }
  
  @keyframes ping {
    0% {
      transform: scale(1);
      opacity: 1;
    }
    50% {
      transform: scale(1.2);
      opacity: 0.7;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }
  
  /* Smooth transitions for all interactive elements */
  button, input, [tabindex] {
    transition: all 0.2s ease;
  }
  
  /* Active state for buttons */
  button:active {
    transform: scale(0.95);
  }
</style>