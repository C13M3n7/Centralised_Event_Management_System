<script lang="ts">
  import { 
    cart, 
    clearVendorCart, 
    updateCartItemNote, 
    updateCartItem,
    removeCartItem,
    getVendorCartSubtotal,
    getVendorItemCount
  } from '../stores/cartStore';
  import { fade, slide } from 'svelte/transition';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';

  export let isOpen: boolean = false;
  export let onClose: () => void;
  export let vendorId: string;
  export let tableId: string | null = null;
  export let menuItems: any[] = []; // Add menu items prop for variant editing

  let editItemIndex: number | null = null;
  let editQuantity: number = 1;
  let editNote: string = '';
  let selectedEditVariants: any[] = []; // For editing variants in modal
  let originalMenuItem: any = null; // Store the original menu item data
  let showAllVariants: boolean = false; // For collapsible variant display
  let cartContainer: HTMLElement;
  let showTopShadow: boolean = false;
  let showBottomShadow: boolean = false;
  let userIdFromUrl = '';
  let isCheckoutLoading: boolean = false;
  let isBrowseMenuLoading: boolean = false;
  let isClearCartLoading: boolean = false;
  let isClosing: boolean = false;
  
    // Subscribe to page store to get current URL
    $: {
      // Extract userId from URL if path starts with /user-dashboard/
      if ($page.url.pathname.startsWith('/user-dashboard/')) {
        const pathParts = $page.url.pathname.split('/');
        if (pathParts.length > 2) {
          userIdFromUrl = pathParts[2];
        }
      }
    }

  // Derived store values for current vendor
  $: currentVendorCart = $cart[vendorId] || { vendor: null, items: [] };
  $: items = currentVendorCart.items || [];
  $: vendor = currentVendorCart.vendor;
  $: itemCount = getVendorItemCount($cart, vendorId);
  $: subtotal = getVendorCartSubtotal($cart, vendorId);

  function openEditModal(index: number) {
    editItemIndex = index;
    editQuantity = items[index].quantity;
    editNote = items[index].customerNote || '';
    
    // Find the original menu item using originalId or fallback to id
    const cartItem = items[index];
    const menuItemId = cartItem.originalId || cartItem.id;
    originalMenuItem = menuItems.find(item => item.id === menuItemId);
    
    // Initialize editVariants as array for checkbox system
    selectedEditVariants = cartItem.variants ? [...cartItem.variants] : [];
  }

  function handleClearCart() {
    if (confirm('Are you sure you want to clear your cart?')) {
      isClearCartLoading = true;
      try {
        clearVendorCart(vendorId);
      } finally {
        isClearCartLoading = false;
      }
    }
  }

  function checkScrollPosition() {
    if (cartContainer) {
      showTopShadow = cartContainer.scrollTop > 10;
      showBottomShadow = cartContainer.scrollTop < 
        (cartContainer.scrollHeight - cartContainer.clientHeight - 10);
    }
  }

  onMount(() => {
    if (cartContainer) {
      cartContainer.addEventListener('scroll', checkScrollPosition);
      setTimeout(checkScrollPosition, 50);
    }
    
    return () => {
      if (cartContainer) {
        cartContainer.removeEventListener('scroll', checkScrollPosition);
      }
    };
  });

  function saveEdit() {
    if (editItemIndex !== null && items[editItemIndex] && originalMenuItem) {
      const item = items[editItemIndex];
      
      // Remove the old item first
      removeCartItem(vendorId, item.id);
      
      // Use the original menu item's base price
      const originalBasePrice = originalMenuItem.basePrice;
      
      // Use the selected variants array
      const selectedVariantsArray = selectedEditVariants.map((variant: any) => ({
        name: variant.name,
        priceAdjustment: variant.priceAdjustment || 0
      }));
      
      // Add the updated item back with original base price
      updateCartItem(
        vendorId,
        vendor,
        {
          id: originalMenuItem.id, // Use original menu item ID
          name: originalMenuItem.name,
          basePrice: originalBasePrice, // Use original menu item base price
          imageUrl: originalMenuItem.imageUrl || '',
          dietaryTags: originalMenuItem.dietaryTags,
          variants: selectedVariantsArray
        },
        editQuantity
      );
      
      // Update note separately after the new item is added
      setTimeout(() => {
        if (editNote.trim()) {
          // Find the new item ID after it's been added
          const newItems = $cart[vendorId]?.items || [];
          const newItem = newItems[newItems.length - 1]; // Should be the last added item
          if (newItem) {
            updateCartItemNote(vendorId, newItem.id, editNote.trim());
          }
        }
      }, 100);
      
      closeEditModal();
    }
  }

  function closeEditModal() {
    editItemIndex = null;
    selectedEditVariants = [];
    originalMenuItem = null;
    showAllVariants = false;
  }

  // Helper functions for variant editing
  function toggleEditVariant(variant: any) {
    const isSelected = selectedEditVariants.some(v => v.name === variant.name);
    
    if (isSelected) {
      selectedEditVariants = selectedEditVariants.filter(v => v.name !== variant.name);
    } else {
      if (selectedEditVariants.length < 3) { // Max 3 variants
        selectedEditVariants = [...selectedEditVariants, variant];
      }
    }
  }

  function isEditVariantSelected(variant: any): boolean {
    return selectedEditVariants.some(v => v.name === variant.name);
  }

  function handleRemoveItem(index: number) {
    if (items[index]) {
      removeCartItem(vendorId, items[index].id);
    }
  }

  async function proceedToCheckout() {
    isCheckoutLoading = true;
    try {
      // Small delay to ensure loading state is visible
      await new Promise(resolve => setTimeout(resolve, 100));
      onClose();
      // Get the current tableCode from URL params
      const tableCodeParam = $page.url.searchParams.get('tableCode');
      const paymentUrl = `/user-dashboard/${userIdFromUrl}/fnb-payment`;
      
      // Build URL with vendor ID and table code
      const params = new URLSearchParams();
      if (tableCodeParam) params.set('tableCode', tableCodeParam);
      if (vendorId) params.set('vendorId', vendorId);
      
      const finalUrl = params.toString() ? `${paymentUrl}?${params.toString()}` : paymentUrl;
      await goto(finalUrl);
    } finally {
      isCheckoutLoading = false;
    }
  }

  async function browseMenu() {
    isBrowseMenuLoading = true;
    try {
      // Small delay to ensure loading state is visible
      await new Promise(resolve => setTimeout(resolve, 100));
      onClose();
      // Get the current tableCode from URL params
      const tableCodeParam = $page.url.searchParams.get('tableCode');
      const menuUrl = `/user-dashboard/${userIdFromUrl}/E-order`;
      const finalUrl = tableCodeParam ? `${menuUrl}?tableCode=${tableCodeParam}` : menuUrl;
      await goto(finalUrl);
    } finally {
      isBrowseMenuLoading = false;
    }
  }

  onMount(() => {
    if (cartContainer) {
      cartContainer.scrollTop = 0;
    }
  });
</script>

{#if isOpen}
  <div
    class="fixed inset-0 z-50 bg-white flex flex-col"
    role="dialog"
    aria-modal="true"
    transition:fade
  >
    <!-- Header -->
    <div class="sticky top-0 z-20 bg-white px-5 py-4 flex items-center justify-between">
      <button
        on:click={onClose}
        disabled={isClosing}
        class="text-gray-900 font-medium text-base disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Close cart summary"
      >
        {#if isClosing}
          <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <div class="text-center">
        <h2 class="text-lg font-semibold text-gray-900">Your Order</h2>
        {#if tableId}
          <p class="text-sm text-gray-500">Table {tableId}</p>
        {/if}
      </div>
      {#if items.length > 0}
        <button 
          on:click={handleClearCart}
          disabled={isClearCartLoading}
          class="text-sm text-gray-500 font-medium hover:text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
        >
          {#if isClearCartLoading}
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Clearing...
          {:else}
            Clear
          {/if}
        </button>
      {:else}
        <div class="w-10"></div>
      {/if}
    </div>

    <!-- Scroll indicators -->
    <div class="sticky top-14 z-10 h-2 w-full pointer-events-none">
      <div 
        class="h-full w-full bg-gradient-to-b from-black/10 to-transparent transition-opacity duration-200"
        class:opacity-0={!showTopShadow}
        class:opacity-100={showTopShadow}
      ></div>
    </div>

    <!-- Content -->
    <div 
      class="flex-1 overflow-y-auto relative"
      bind:this={cartContainer}
    >
      <!-- Vendor info -->
      {#if vendor}
        <div class="px-5 py-4 border-b border-gray-100">
          <div class="flex items-center gap-3">
            {#if vendor.logoUrl}
              <img
                src={vendor.logoUrl}
                alt={vendor.businessName}
                class="h-10 w-10 rounded-full object-cover"
              />
            {:else}
              <div class="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center">
                <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
            {/if}
            <div>
              <p class="font-medium text-gray-900">{vendor.businessName}</p>
              <p class="text-sm text-gray-500">{itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
            </div>
          </div>
        </div>
      {/if}

      <!-- Cart items -->
      {#if items.length === 0}
        <div class="flex flex-col items-center justify-center h-64 text-center px-5">
          <svg
            class="h-16 w-16 text-gray-300"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1"
              d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
            />
          </svg>
          <h3 class="mt-4 text-lg font-medium text-gray-900">Your cart is empty</h3>
          <button
            on:click={browseMenu}
            disabled={isBrowseMenuLoading}
            class="mt-6 rounded-full bg-gray-900 px-6 py-3 text-white font-medium hover:bg-gray-800 active:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {#if isBrowseMenuLoading}
              <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Browsing Menu...
            {:else}
              Browse Menu
            {/if}
          </button>
        </div>
      {:else}
        <div class="divide-y divide-gray-100 pb-24">
          {#each items as item, index (item.id)}
            <div class="px-5 py-4">
              <div class="flex gap-4">
                {#if item.imageUrl}
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    class="h-20 w-20 rounded-lg object-cover"
                  />
                {:else}
                  <div class="h-20 w-20 rounded-lg bg-gray-100 flex items-center justify-center">
                    <svg class="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                  </div>
                {/if}

                <div class="flex-1 flex flex-col">
                  <div class="flex justify-between">
                    <p class="font-medium text-gray-900">{item.name}</p>
                    <p class="font-medium text-gray-900">RM{((item.basePrice + (item.variants?.reduce((adj, variant) => adj + variant.priceAdjustment, 0) || 0)) * item.quantity).toFixed(2)}</p>
                  </div>
                  <p class="text-sm text-gray-500 mt-1">RM{(item.basePrice + (item.variants?.reduce((adj, variant) => adj + variant.priceAdjustment, 0) || 0)).toFixed(2)} × {item.quantity}</p>
                  
                  <!-- Show selected variants -->
                  {#if item.variants && item.variants.length > 0}
                    <div class="mt-2">
                      <p class="text-xs text-gray-500 font-medium mb-1">Selected options:</p>
                      {#each item.variants as variant}
                        <p class="text-xs text-gray-600">
                          • {variant.name}
                          {#if variant.priceAdjustment > 0}
                            <span class="text-green-600">(+RM{variant.priceAdjustment.toFixed(2)})</span>
                          {:else if variant.priceAdjustment < 0}
                            <span class="text-red-600">(-RM{Math.abs(variant.priceAdjustment).toFixed(2)})</span>
                          {/if}
                        </p>
                      {/each}
                    </div>
                  {/if}
                  
                  {#if item.customerNote}
                    <p class="mt-2 text-xs text-gray-500">Note: {item.customerNote}</p>
                  {/if}

                  {#if item.dietaryTags}
                    <div class="mt-2 flex flex-wrap gap-1">
                      {#each item.dietaryTags as tag (tag)}
                        <span class="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded-full">{tag}</span>
                      {/each}
                    </div>
                  {/if}

                  <div class="mt-3 flex gap-4">
                    <button
                      on:click={() => openEditModal(index)}
                      class="text-sm text-gray-900 font-medium hover:text-gray-700 active:text-gray-800 transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      on:click={() => handleRemoveItem(index)}
                      class="text-sm text-gray-900 font-medium hover:text-gray-700 active:text-gray-800 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Bottom scroll indicator -->
    <div class="sticky bottom-16 z-10 h-2 w-full pointer-events-none">
      <div 
        class="h-full w-full bg-gradient-to-t from-black/10 to-transparent transition-opacity duration-200"
        class:opacity-0={!showBottomShadow}
        class:opacity-100={showBottomShadow}
      ></div>
    </div>

    <!-- Checkout footer -->
    {#if items.length > 0}
      <div class="sticky bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-5 py-4">
        <div class="flex justify-between items-center mb-4">
          <span class="text-gray-700">Subtotal</span>
          <span class="font-semibold text-gray-900">RM{subtotal.toFixed(2)}</span>
        </div>
        <button
          on:click={proceedToCheckout}
          disabled={isCheckoutLoading}
          class="w-full rounded-full bg-gray-900 py-4 text-white font-medium hover:bg-gray-800 active:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {#if isCheckoutLoading}
            <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Proceeding to Checkout...
          {:else}
            Proceed to Checkout
          {/if}
        </button>
      </div>
    {/if}
  </div>
{/if}

<!-- Edit Modal -->
{#if editItemIndex !== null && items[editItemIndex]}
  <div
    class="fixed inset-0 z-50 bg-white"
    role="dialog"
    aria-modal="true"
    transition:slide|local={{ duration: 300 }}
  >
    <div class="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between">
      <button
        on:click={closeEditModal}
        class="text-gray-900 font-medium text-base"
      >
        Cancel
      </button>
      <h2 class="text-lg font-semibold text-gray-900">Edit Item</h2>
      <button
        on:click={saveEdit}
        class="text-gray-900 font-medium text-base"
      >
        Done
      </button>
    </div>
  
    <div class="px-5 py-6">
      <div class="mb-6 flex justify-center">
        {#if items[editItemIndex].imageUrl}
          <img
            src={items[editItemIndex].imageUrl}
            alt={items[editItemIndex].name}
            class="h-32 w-32 rounded-lg object-cover"
          />
        {:else}
          <div class="h-32 w-32 rounded-lg bg-gray-100 flex items-center justify-center">
            <svg class="h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
          </div>
        {/if}
      </div>
  
      <div class="mb-6">
        <label for="quantity-input" class="block text-sm font-medium text-gray-700 mb-3">Quantity</label>
        <div class="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-3">
          <button
            on:click={() => editQuantity = Math.max(1, editQuantity - 1)}
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 active:bg-gray-200 transition-colors"
            aria-label="Decrease quantity"
          >
            <svg class="h-5 w-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
            </svg>
          </button>
          <input
            id="quantity-input"
            type="number"
            bind:value={editQuantity}
            min="1"
            class="text-lg font-medium text-center w-10 bg-transparent border-none focus:outline-none"
            aria-label="Quantity"
          />
          <button
            on:click={() => editQuantity++}
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 active:bg-gray-200 transition-colors"
            aria-label="Increase quantity"
          >
            <svg class="h-5 w-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Variant Options Section -->
      {#if originalMenuItem?.variants && originalMenuItem.variants.length > 0}
        <div class="mb-6">
          <div class="flex justify-between items-center mb-3">
            <h5 class="block text-sm font-medium text-gray-700">Customize Options</h5>
            <span class="text-xs text-gray-500">
              {selectedEditVariants.length}/3 selected
            </span>
          </div>
          
          <!-- Show selected variants first -->
          {#if selectedEditVariants.length > 0}
            <div class="mb-3">
              <p class="text-xs font-medium text-gray-600 mb-2">Currently selected:</p>
              <div class="space-y-2">
                {#each selectedEditVariants as variant}
                  <label 
                    class="flex items-center justify-between p-2 border border-blue-300 bg-blue-50 rounded-lg cursor-pointer"
                  >
                    <div class="flex items-center">
                      <input 
                        type="checkbox" 
                        checked={true}
                        on:change={() => toggleEditVariant(variant)}
                        class="mr-3 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <div>
                        <p class="text-sm font-medium text-gray-900">{variant.name}</p>
                      </div>
                    </div>
                    <div class="text-right">
                      {#if variant.priceAdjustment > 0}
                        <span class="text-sm font-medium text-green-600">+RM{variant.priceAdjustment.toFixed(2)}</span>
                      {:else if variant.priceAdjustment < 0}
                        <span class="text-sm font-medium text-red-600">-RM{Math.abs(variant.priceAdjustment).toFixed(2)}</span>
                      {:else}
                        <span class="text-sm text-gray-500">Free</span>
                      {/if}
                    </div>
                  </label>
                {/each}
              </div>
            </div>
          {/if}
          
          <!-- Available variants section with show/hide toggle -->
          {#if originalMenuItem.variants.filter((v: any) => !isEditVariantSelected(v)).length > 0}
            <div>
              <button
                type="button"
                on:click={() => showAllVariants = !showAllVariants}
                class="flex items-center justify-between w-full p-3 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <span class="text-sm font-medium text-gray-700">
                  {showAllVariants ? 'Hide' : 'Show'} available options
                  ({originalMenuItem.variants.filter((v: any) => !isEditVariantSelected(v)).length})
                </span>
                <svg 
                  class="w-4 h-4 text-gray-500 transition-transform duration-200"
                  class:rotate-180={showAllVariants}
                  fill="none" 
                  viewBox="0 0 24 24" 
                  stroke="currentColor"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {#if showAllVariants}
                <div class="mt-2 space-y-2 max-h-60 overflow-y-auto">
                  {#each originalMenuItem.variants.filter((v: any) => !isEditVariantSelected(v)) as variant}
                    <label 
                      class="flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-all hover:bg-gray-50"
                      class:opacity-50={selectedEditVariants.length >= 3}
                    >
                      <div class="flex items-center">
                        <input 
                          type="checkbox" 
                          checked={false}
                          on:change={() => toggleEditVariant(variant)}
                          disabled={selectedEditVariants.length >= 3}
                          class="mr-3 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                        <div>
                          <p class="text-sm font-medium text-gray-900">{variant.name}</p>
                        </div>
                      </div>
                      <div class="text-right">
                        {#if variant.priceAdjustment > 0}
                          <span class="text-sm font-medium text-green-600">+RM{variant.priceAdjustment.toFixed(2)}</span>
                        {:else if variant.priceAdjustment < 0}
                          <span class="text-sm font-medium text-red-600">-RM{Math.abs(variant.priceAdjustment).toFixed(2)}</span>
                        {:else}
                          <span class="text-sm text-gray-500">Free</span>
                        {/if}
                      </div>
                    </label>
                  {/each}
                </div>
              {/if}
            </div>
          {/if}
          
          {#if selectedEditVariants.length >= 3}
            <p class="text-xs text-amber-600 mt-2">
              Maximum 3 options selected
            </p>
          {/if}
          
          <!-- Show total price with selected variants -->
          {#if selectedEditVariants.length > 0}
            <div class="mt-3 p-2 bg-gray-50 rounded-lg">
              <div class="flex justify-between text-sm">
                <span class="text-gray-700">Item Total:</span>
                <span class="font-medium">
                  RM{(originalMenuItem.basePrice + selectedEditVariants.reduce((sum, v) => sum + v.priceAdjustment, 0)).toFixed(2)}
                </span>
              </div>
            </div>
          {/if}
        </div>
      {:else}
        <div class="mb-6">
          <p class="text-sm text-gray-600 italic">
            Note: To modify variants, please remove this item and add it again from the menu with your preferred options.
          </p>
          <div class="mt-3 p-3 bg-gray-50 rounded-lg">
            <p class="text-xs font-medium text-gray-700 mb-2">Current selections:</p>
            {#each selectedEditVariants as variant}
              <div class="flex justify-between items-center text-xs text-gray-600">
                <span>• {variant.name}</span>
                <span>
                  {#if variant.priceAdjustment > 0}
                    +RM{variant.priceAdjustment.toFixed(2)}
                  {:else if variant.priceAdjustment < 0}
                    -RM{Math.abs(variant.priceAdjustment).toFixed(2)}
                  {:else}
                    Free
                  {/if}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
  
      <div>
        <label for="special-instructions" class="block text-sm font-medium text-gray-700 mb-3">Special Instructions</label>
        <textarea
          id="special-instructions"
          bind:value={editNote}
          class="focus:ring-1 focus:ring-gray-300 focus:outline-none w-full px-4 py-3 bg-gray-50 rounded-lg focus:ring-1 focus:ring-gray-300 focus:bg-white border-none"
          rows={3}
          placeholder="Add note (optional)"
        ></textarea>
      </div>
    </div>
  </div>
{/if}

<style>
  button, input, textarea {
    transition: all 0.2s ease;
  }
  
  button:active {
    transform: scale(0.98);
  }

  input[type=number]::-webkit-inner-spin-button, 
  input[type=number]::-webkit-outer-spin-button { 
    -webkit-appearance: none;
    margin: 0;
  }
  input[type=number] {
    appearance: textfield;
    -moz-appearance: textfield;
  }
</style>