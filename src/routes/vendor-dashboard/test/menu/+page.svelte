<script lang="ts">
  import { onMount, onDestroy, beforeUpdate } from 'svelte';
  import { fade } from 'svelte/transition';
  import MenuEditor from '$features/vendorDashboard/components/MenuEditor.svelte';
  import type { MenuItem } from '$features/fnb/types/menu';
  import type { Vendor } from '$features/shared/types/vendor';
  import { dummyMenuService, type DummyMenuItem } from '$features/fnb/services/dummyMenuService';

  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
    user: any;
  };

  const { vendorData, isAdmin, eventId, user } = data;
  
  // Use dummy data service for consistent testing
  let vendorDummyData = dummyMenuService.getVendorData();
  let eventDummyData = dummyMenuService.getEventData();
  let vendorId = vendorDummyData.id;
  
  // Test environment data from dummy service
  let currentEventId = eventDummyData.id;
  let currentEventName = eventDummyData.title;
  let availableEvents = [eventDummyData];
  let loadingCurrentEvent = false;
  let unsubscribeMenu: (() => void) | null = null;
  
  // Menu items from dummy service (converted to MenuItem format)
  let menuItems: MenuItem[] = [];

  // Convert dummy menu items to MenuItem format
  function convertDummyToMenuItem(dummyItem: DummyMenuItem): MenuItem {
    return {
      id: dummyItem.id,
      name: dummyItem.name,
      description: dummyItem.description,
      basePrice: dummyItem.basePrice,
      category: dummyItem.category,
      vendorId: vendorDummyData.id,
      vendorBusinessName: vendorDummyData.businessName,
      isAvailable: dummyItem.available,
      preparationTimeMinutes: dummyItem.preparationTime,
      dietaryTags: dummyItem.dietaryTags,
      variants: [],
      averageRating: dummyItem.rating,
      imageUrl: dummyItem.image || '/images/f&b/default-item.jpg'
    };
  }

  // Initialize dummy data
  onMount(() => {
    console.log('🧪 TEST MENU: Loading dummy menu data');
    
    // Subscribe to dummy menu changes
    unsubscribeMenu = dummyMenuService.onMenuChange((dummyItems) => {
      menuItems = dummyItems.map(convertDummyToMenuItem);
      console.log(`✅ TEST: Loaded ${menuItems.length} dummy menu items`);
    });
  });

  onDestroy(() => {
    if (unsubscribeMenu) {
      unsubscribeMenu();
    }
  });

  let showEditor = false;
  let currentItem: MenuItem | null = null;
  let editorMode: 'create' | 'edit' = 'create';
  let loading = false;
  let error = '';
  let searchQuery = '';
  let deletingItemId: string | null = null;
  let activeCategory = 'All';
  let isScrolled = false;
  let isProgrammaticScroll = false;
  let observer: IntersectionObserver;
  let categoryFilterRef: HTMLDivElement;
  let activeCategoryElement: HTMLButtonElement | null = null;
  let showImportModal = false;
  let importingMenu = false;
  let successMessage = '';
  let selectedSourceEventId = '';
  let sourceMenuItems: MenuItem[] = [];
  let selectedItemsToImport: Set<string> = new Set();
  let loadingSourceMenu = false;
  let showDeleteModal = false;
  let itemToDelete: MenuItem | null = null;
  let deletingItem = false;

  // Computed: Extract unique categories from menu items
  $: categories = ['All', ...new Set(menuItems.map(item => item.category || 'Uncategorized'))];
  $: categorizedItems = menuItems.reduce((acc, item) => {
    const category = item.category || 'Uncategorized';
    if (!acc[category]) acc[category] = [];
    acc[category].push(item);
    return acc;
  }, {} as Record<string, MenuItem[]>);
  $: filteredItems = Object.entries(categorizedItems)
    .map(([category, items]) => ({
      category,
      items: items.filter(item =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    }))
    .filter(({ items }) => items.length > 0);

  $: hasItemsToShow = filteredItems.length > 0;

  /**
   * Handle menu events from MenuEditor (Test Mode)
   */
  async function handleMenuEvent(event: CustomEvent) {
    try {
      console.log('🧪 TEST: Menu event:', event.type, event.detail);
      
      switch (event.type) {
        case 'create':
          const dummyItem = await dummyMenuService.withDelay(() => {
            return dummyMenuService.addMenuItem({
              name: event.detail.name,
              description: event.detail.description,
              basePrice: event.detail.basePrice,
              category: event.detail.category,
              available: true,
              preparationTime: event.detail.preparationTimeMinutes || 10,
              dietaryTags: event.detail.dietaryTags || [],
              rating: 4.0,
              image: event.detail.imageUrl
            });
          }, 300);
          
          successMessage = `Successfully added "${dummyItem.name}" to your test menu!`;
          break;
          
        case 'update':
          const updatedItem = await dummyMenuService.withDelay(() => {
            return dummyMenuService.updateMenuItem(event.detail.id, {
              name: event.detail.name,
              description: event.detail.description,
              basePrice: event.detail.basePrice,
              category: event.detail.category,
              preparationTime: event.detail.preparationTimeMinutes,
              dietaryTags: event.detail.dietaryTags,
              image: event.detail.imageUrl
            });
          }, 300);

          if (updatedItem) {
            successMessage = `Successfully updated "${updatedItem.name}" in test menu!`;
          }
          break;
          
        case 'delete':
          const deletedItem = dummyMenuService.getItemById(event.detail.id);
          const deleteSuccess = await dummyMenuService.withDelay(() => {
            return dummyMenuService.deleteMenuItem(event.detail.id);
          }, 300);
          
          if (deleteSuccess && deletedItem) {
            successMessage = `Successfully deleted "${deletedItem.name}" from test menu!`;
          }
          break;
      }
      
      showEditor = false;
      
      // Clear success message after 5 seconds
      setTimeout(() => {
        successMessage = '';
      }, 5000);
      
    } catch (err) {
      console.error('Error handling menu event:', err);
      error = `Failed to ${event.type} item: ${err instanceof Error ? err.message : 'Unknown error'}`;
    }
  }

  function openCreateEditor() {
    currentItem = null;
    editorMode = 'create';
    showEditor = true;
  }

  function openEditEditor(item: MenuItem) {
    currentItem = item;
    editorMode = 'edit';
    showEditor = true;
  }

  const openDeleteModal = (item: MenuItem) => {
    itemToDelete = item;
    showDeleteModal = true;
  };

  const closeDeleteModal = () => {
    showDeleteModal = false;
    itemToDelete = null;
  };

  const confirmDeleteItem = async () => {
    if (!itemToDelete) return;
    
    try {
      deletingItem = true;
      
      // Use dummy service for deletion
      const deletedItemName = itemToDelete.name;
      const deleteSuccess = await dummyMenuService.withDelay(() => {
        return dummyMenuService.deleteMenuItem(itemToDelete!.id);
      }, 300);
      
      if (deleteSuccess) {
        closeDeleteModal();
        successMessage = `Successfully deleted "${deletedItemName}" from your test menu.`;
        
        // Clear success message after 5 seconds
        setTimeout(() => {
          successMessage = '';
        }, 5000);
      }
      
    } catch (err) {
      console.error('Error deleting item:', err);
      error = 'Failed to delete item. Please try again.';
    } finally {
      deletingItem = false;
    }
  };

  const scrollToCategory = (category: string) => {
    isProgrammaticScroll = true;
    activeCategory = category;
    if (category === 'All') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const element = document.getElementById(`category-${category.toLowerCase()}`);
      if (element) {
        const headerOffset = 180;
        const elementPosition = element.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        });
      }
    }
    setTimeout(() => {
      isProgrammaticScroll = false;
    }, 1000);
  };

  const setupObserver = () => {
    if (observer) observer.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticScroll) return;
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const category = entry.target.id.replace('category-', '');
            const newActiveCategory = category === 'all' ? 'All' : category;
            if (categoryFilterRef && (activeCategoryElement = document.querySelector(`[data-category="${activeCategory}"]`))) {
              const filterScroll = categoryFilterRef;
              const element = activeCategoryElement;
              const filterRect = filterScroll.getBoundingClientRect();
              const elementRect = element.getBoundingClientRect();
              const scrollTo = element.offsetLeft - (filterRect.width / 2) + (elementRect.width / 2);
              filterScroll.scrollTo({
                left: scrollTo,
                behavior: 'smooth'
              });
            }
          }
        });
      },
      {
        rootMargin: '-100px 0px -50% 0px',
        threshold: 0.5
      }
    );
    document.querySelectorAll('.category-section').forEach(section => {
      observer.observe(section);
    });
  };

  beforeUpdate(() => {
    if (!loading && menuItems.length > 0) {
      setTimeout(setupObserver, 100);
    }
  });

  onMount(() => {
    console.log('🧪 TEST MENU PAGE - Loading test data for F&B integration testing');
  });
  
  onDestroy(() => {
    if (observer) observer.disconnect();
  });
</script>
  
<section class="container mx-auto px-4 pb-6 bg-white mt-20">
  <!-- Sticky Header with Search and Actions -->
  <div class="sticky top-0 z-20 bg-white pt-4 pb-2 {isScrolled ? 'shadow-sm' : ''} transition-shadow">
    <!-- Header Section -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
      <div>
        <h1 class="text-2xl font-semibold">Menu Management</h1>
        <p class="text-gray-500 notranslate">
          {loading ? 'Loading...' : `${menuItems.length} item${menuItems.length !== 1 ? 's' : ''} in your menu`}
        </p>
      </div>
    </div>

    <!-- Simple Event Indicator -->
    <div class="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-3 mb-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <div class="flex items-center space-x-2">
            <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span class="text-sm text-gray-600">Managing menu for:</span>
            <span class="font-semibold text-blue-700">{currentEventName}</span>
            <span class="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full notranslate">
              {menuItems.length} items
            </span>
          </div>
        </div>

        <!-- Import Menu Button (Disabled for Test) -->
        <button 
          class="bg-gray-400 text-white px-3 py-2 rounded-lg text-sm font-medium cursor-not-allowed opacity-50"
          disabled
          title="Import feature disabled in test mode"
        >
          <svg class="w-4 h-4 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
          </svg>
          <span>Import (Test Mode)</span>
        </button>
      </div>
    </div>

    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
      <div class="invisible">
        <!-- Spacer to maintain layout -->
      </div>
      
      <!-- Search and Add Button -->
      <div class="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
        <!-- Search Input -->
        <div class="relative flex-1 sm:w-64">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            bind:value={searchQuery}
            placeholder="Search menu items..."
            class="w-full pl-10 pr-4 py-2.5 bg-white rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={loading}
          />
        </div>
        
        <!-- Add Item Button -->
        <button
          on:click={openCreateEditor}
          class="bg-blue-500 text-white px-4 py-2.5 rounded-lg flex items-center justify-center space-x-2 hover:bg-blue-600 transition-colors disabled:opacity-50"
          disabled={loading}
          title="Add new menu item"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          <span>Add Item</span>
        </button>
      </div>
    </div>

    <!-- Category Filter -->
    <div class="relative border-b border-gray-200" bind:this={categoryFilterRef}>
      <div class="flex space-x-6 pb-2 overflow-x-auto scrollbar-hide px-1">
        {#each categories as category}
          <button
            data-category={category}
            on:click|preventDefault={() => scrollToCategory(category)}
            class="flex-shrink-0 pb-2 text-sm font-medium whitespace-nowrap transition-colors relative"
            class:text-lime-500={activeCategory === category}
            class:text-gray-500={activeCategory !== category}
            class:hover:text-gray-700={activeCategory !== category}
          >
            {category}
            {#if activeCategory === category}
              <div class="absolute bottom-0 left-0 right-0 h-0.5 bg-lime-500"></div>
            {/if}
          </button>
        {/each}
      </div>
      <div class="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white to-transparent pointer-events-none"></div>
    </div>
  </div>

  <!-- Success Message -->
  {#if successMessage}
    <div class="bg-lime-50 border-l-4 border-lime-500 p-4 mb-6 rounded" transition:fade>
      <div class="flex items-center justify-between">
        <div class="flex items-center">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-lime-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p class="ml-3 text-sm text-lime-700">{successMessage}</p>
        </div>
        <button
          on:click={() => successMessage = ''}
          class="text-lime-500 hover:text-lime-700"
          aria-label="Close success message"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  {/if}

  <!-- Error Message -->
  {#if error}
    <div class="bg-red-50 border-l-4 border-red-500 p-4 mb-6 rounded">
      <div class="flex items-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <p class="ml-3 text-sm text-red-700">{error}</p>
      </div>
    </div>
  {/if}

  <!-- Loading State -->
  {#if loading && menuItems.length === 0}
    <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
      {#each { length: 6 } as _}
        <div class="bg-white rounded-xl shadow-sm p-4 h-48 animate-pulse">
          <div class="bg-gray-200 h-32 rounded-lg mb-3"></div>
          <div class="bg-gray-200 h-4 rounded w-3/4 mb-2"></div>
          <div class="bg-gray-200 h-3 rounded w-1/2"></div>
        </div>
      {/each}
    </div>
  {:else if filteredItems.length === 0 && !loading}
    <!-- Empty State -->
    <div class="bg-white rounded-xl shadow-sm p-8 text-center">
      <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <h3 class="mt-2 text-lg font-medium text-gray-900">
        {searchQuery ? 'No matching items found' : 'Your menu is empty'}
      </h3>
      <p class="mt-1 text-sm text-gray-500">
        {searchQuery ? 'Try adjusting your search' : 'Get started by adding your first item'}
      </p>
      <div class="mt-6">
        <button
          on:click={() => {
            searchQuery = '';
            openCreateEditor();
          }}
          class="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-500 hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="-ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          Add Menu Item
        </button>
      </div>
    </div>
  {:else}
    <!-- Menu Items Grid -->
    <div class="space-y-8">
      {#each filteredItems as { category, items }}
        <div class="category-section" id={`category-${category.toLowerCase().replace(/\s+/g, '-')}`}>
          <h2 class="text-xl font-semibold mb-4 sticky top-32 bg-white py-2 z-10">
            {category}
            <span class="text-sm font-normal text-gray-500 ml-2 notranslate">
              ({items.length} {items.length === 1 ? 'item' : 'items'})
            </span>
          </h2>
          
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {#each items as item (item.id)}
              <div 
                transition:fade
                class="bg-white rounded-xl shadow-sm overflow-hidden hover:shadow-md transition-shadow"
              >
                <!-- Item Image Section -->
                <div class="relative h-40 bg-gray-100">
                  {#if item.imageUrl}
                    <img 
                      src={item.imageUrl} 
                      alt={item.name} 
                      class="w-full h-full object-cover"
                    />
                  {:else}
                    <div class="w-full h-full flex items-center justify-center text-gray-400">
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                  {/if}
                  
                  <!-- Price Badge -->
                  <div class="absolute top-3 right-3 bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-sm font-semibold shadow-xs">
                    RM{item.basePrice.toFixed(2)}
                  </div>
                  
                  <!-- Availability Badge -->
                  {#if item.isAvailable === false}
                    <div class="absolute top-3 left-3">
                      <span class="bg-red-100 text-red-800 text-xs px-2 py-1 rounded-full">Sold Out</span>
                    </div>
                  {/if}
                  
                  <!-- Dietary Badges -->
                  <div class="absolute bottom-3 left-3 flex flex-wrap gap-1">
                    {#each item.dietaryTags || [] as tag}
                      <span class="text-xs px-2 py-1 rounded-full {
                        tag.toLowerCase().includes('halal') ? 'bg-green-100 text-green-800' :
                        tag.toLowerCase().includes('vegetarian') ? 'bg-purple-100 text-purple-800' :
                        tag.toLowerCase().includes('vegan') ? 'bg-blue-100 text-blue-800' :
                        tag.toLowerCase().includes('spicy') ? 'bg-red-100 text-red-800' :
                        tag.toLowerCase().includes('local') ? 'bg-yellow-100 text-yellow-800' :
                        tag.toLowerCase().includes('traditional') ? 'bg-orange-100 text-orange-800' :
                        tag.toLowerCase().includes('grilled') ? 'bg-gray-100 text-gray-800' :
                        tag.toLowerCase().includes('refreshing') ? 'bg-cyan-100 text-cyan-800' :
                        'bg-gray-100 text-gray-700'
                      }">{tag}</span>
                    {/each}
                  </div>
                </div>
                
                <!-- Item Details -->
                <div class="p-4">
                  <h3 class="font-semibold text-gray-900">{item.name}</h3>
                  
                  <!-- Rating Display -->
                  {#if item.averageRating}
                    <div class="flex items-center mt-1">
                      <div class="flex">
                        {#each { length: 5 } as _, i}
                          {#if i < Math.floor(item.averageRating)}
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                          {:else}
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-gray-300" viewBox="0 0 20 20" fill="currentColor">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                          {/if}
                        {/each}
                      </div>
                      <span class="ml-1 text-xs text-gray-500">
                        ({item.averageRating.toFixed(1)})
                      </span>
                    </div>
                  {/if}
                  
                  {#if item.description}
                    <p class="text-gray-500 text-sm mt-1 line-clamp-2">{item.description}</p>
                  {/if}
                  
                  <!-- Variants Display -->
                  {#if item.variants?.length}
                    <div class="mt-2 space-y-1">
                      {#each item.variants as variant}
                        <div class="flex justify-between text-sm">
                          <span>+ {variant.name}</span>
                          <span>+RM{variant.priceAdjustment.toFixed(2)}</span>
                        </div>
                      {/each}
                    </div>
                  {/if}
                  
                  <!-- Preparation Time -->
                  {#if item.preparationTimeMinutes}
                    <div class="mt-2 text-xs text-gray-500">
                      <svg xmlns="http://www.w3.org/2000/svg" class="inline h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Prep time: {item.preparationTimeMinutes} min
                    </div>
                  {/if}
                </div>
                
                <!-- Action Buttons -->
                <div class="border-t border-gray-100 flex divide-x divide-gray-100">
                  <button 
                    on:click={() => openEditEditor(item)}
                    class="flex-1 py-3 text-center text-blue-500 font-medium flex items-center justify-center space-x-2 hover:bg-gray-50 transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    <span>Edit</span>
                  </button>
                  <button 
                    on:click={() => openDeleteModal(item)}
                    class="flex-1 py-3 text-center text-red-500 font-medium flex items-center justify-center space-x-2 hover:bg-gray-50 transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
  
  <!-- Menu Editor Modal -->
  {#if showEditor}
    <MenuEditor 
      item={currentItem} 
      menuItems={menuItems}
      vendorId={vendorId}
      eventId={currentEventId}
      on:create={handleMenuEvent}
      on:update={handleMenuEvent}
      on:delete={handleMenuEvent}
      on:close={() => showEditor = false}
    />
  {/if}

  <!-- Delete Confirmation Modal -->
  {#if showDeleteModal && itemToDelete}
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md transform transition-all">
        <!-- Modal Header -->
        <div class="bg-gradient-to-r from-red-600 to-red-700 text-white p-4 rounded-t-2xl">
          <div class="flex items-center justify-between">
            <div class="flex items-center space-x-2">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <h3 class="text-xl font-bold">Delete Menu Item</h3>
            </div>
            <button
              on:click={closeDeleteModal}
              class="text-white hover:text-gray-200 transition-colors p-1 rounded"
              aria-label="Close modal"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Modal Content -->
        <div class="p-6">
          <div class="text-center mb-6">
            <div class="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
              <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h4 class="text-lg font-semibold text-gray-900 mb-2">Are you sure you want to delete this item?</h4>
            <p class="text-gray-600 mb-4">This action cannot be undone.</p>
            
            <!-- Item Preview -->
            <div class="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <div class="flex items-start space-x-3">
                {#if itemToDelete.imageUrl}
                  <img 
                    src={itemToDelete.imageUrl} 
                    alt={itemToDelete.name}
                    class="w-16 h-16 object-cover rounded-lg flex-shrink-0"
                    loading="lazy"
                  />
                {:else}
                  <div class="w-16 h-16 bg-gray-200 rounded-lg flex items-center justify-center flex-shrink-0">
                    <svg class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                {/if}
                
                <div class="flex-1 text-left">
                  <h5 class="font-semibold text-gray-900">{itemToDelete.name}</h5>
                  {#if itemToDelete.description}
                    <p class="text-sm text-gray-600 mt-1 line-clamp-2">{itemToDelete.description}</p>
                  {/if}
                  <div class="flex items-center justify-between mt-2">
                    <span class="text-lg font-bold text-green-600">RM{itemToDelete.basePrice.toFixed(2)}</span>
                    {#if itemToDelete.category}
                      <span class="inline-flex items-center px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full">
                        {itemToDelete.category}
                      </span>
                    {/if}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="border-t border-gray-200 p-4 flex justify-end space-x-3">
          <button
            on:click={closeDeleteModal}
            disabled={deletingItem}
            class="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
          <button
            on:click={confirmDeleteItem}
            disabled={deletingItem}
            class="px-6 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
          >
            {#if deletingItem}
              <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              <span>Deleting...</span>
            {:else}
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <span>Delete Item</span>
            {/if}
          </button>
        </div>
      </div>
    </div>
  {/if}
</section>

<style>
  /* Utility classes */
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  
  .scrollbar-hide::-webkit-scrollbar {
    display: none;
  }
  
  .scrollbar-hide {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
</style>