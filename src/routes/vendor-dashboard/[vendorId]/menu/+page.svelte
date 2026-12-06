<script lang="ts">
  import { onMount, onDestroy, beforeUpdate } from 'svelte';
  import { fade } from 'svelte/transition';
  import MenuEditor from '$features/vendorDashboard/components/MenuEditor.svelte';
  import EventSwitcher from '$features/vendorDashboard/components/EventSwitcher.svelte';
  import { getVendorMenu, addMenuItem, updateMenuItem, deleteMenuItem } from '$features/vendorDashboard/services/vendorService';
  import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import type { MenuItem } from '$features/fnb/types/menu';
  import type { Vendor } from '$features/shared/types/vendor';
  import { selectedEventId, currentEvent, initializeEventContext } from '$lib/stores/vendorEventContext';

  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
  };

  const { vendorData, isAdmin, eventId: initialEventId } = data;
  let vendorId = vendorData.id;
  
  // Current active event for menu management - now uses store
  let currentEventName = '';
  let availableEvents: Array<{id: string, title: string, hasMenu: boolean, itemCount: number}> = [];
  let loadingCurrentEvent = false;
  
  // Reactive statement to track selected event from store
  $: currentEventId = $selectedEventId;
  $: if ($currentEvent) {
    currentEventName = $currentEvent.title || 'Unknown Event';
  } else {
    currentEventName = '';
  }
  
  // Reactive statement to refetch menu when event changes
  $: if (currentEventId) {
    loadMenuItems();
  }

  // Debug: confirm eventId and vendorId
  $: console.log('DEBUG: Svelte page currentEventId:', currentEventId, 'initialEventId:', initialEventId, 'vendorId:', vendorId);

  let menuItems: MenuItem[] = [];
  let showEditor = false;
  let currentItem: MenuItem | null = null;
  let editorMode: 'create' | 'edit' = 'create';
  let loading = true;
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
  let isImportModalOpening = false;
  let creatingItem = false;
  let editingItemId: string | null = null;
  let deletingMenuItemId: string | null = null;
  let closingImportModal = false;
  let resettingImportModal = false;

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

  let lastLoadedEventId: string | null = null;

  /**
   * Load menu items for the current event
   */
  const loadMenuItems = async () => {
    if (!currentEventId) return;
    if (currentEventId === lastLoadedEventId) return; // Prevent duplicate calls
    
    try {
      loading = true;
      error = '';
      console.log('DEBUG: Loading menu items for event:', currentEventId);
      menuItems = await getVendorMenu(currentEventId, vendorId);
      lastLoadedEventId = currentEventId;
      console.log('DEBUG: Menu items loaded:', menuItems.length);
    } catch (err) {
      console.error('Error loading menu items:', err);
      error = 'Failed to load menu items. Please try again.';
      menuItems = [];
    } finally {
      loading = false;
    }
  };

  /**
   * Load current event details and available events for import
   */
  const loadCurrentEventAndImportOptions = async () => {
    try {
      loadingCurrentEvent = true;
      
      // Get all approved vendor applications for this user (for import functionality)
      const applicationsQuery = query(
        collection(db, 'vendorApplications'),
        where('userId', '==', vendorId),
        where('status', '==', 'approved')
      );
      
      const applicationsSnapshot = await getDocs(applicationsQuery);
      const eventIds = applicationsSnapshot.docs.map(doc => doc.data().eventId);
      
      // Get event details and menu counts for import options
      const events = [];
      for (const eventId of eventIds) {
        try {
          // Get event details
          const eventDoc = await getDoc(doc(db, 'events', eventId));
          if (eventDoc.exists()) {
            const eventData = eventDoc.data();
            
            // Get menu item count for this event
            const menuItems = await getVendorMenu(eventId, vendorId);
            
            events.push({
              id: eventId,
              title: eventData.title || 'Unknown Event',
              hasMenu: menuItems.length > 0,
              itemCount: menuItems.length
            });
          }
        } catch (err) {
          console.warn('Error loading event details for', eventId, err);
        }
      }
      
      availableEvents = events;
      
      console.log('DEBUG: Available events loaded for import:', {
        availableEvents: events
      });
      
      return events;
    } catch (error) {
      console.error('Error loading current event and import options:', error);
      return [];
    } finally {
      loadingCurrentEvent = false;
    }
  };

  /**
   * Load menu items from selected source event
   */
  const loadSourceMenuItems = async (sourceEventId: string) => {
    try {
      loadingSourceMenu = true;
      selectedSourceEventId = sourceEventId;
      
      // Get menu items from source event
      const items = await getVendorMenu(sourceEventId, vendorId);
      
      // Filter out items that are already in current menu (prevent duplicates)
      const currentMenuNames = menuItems.map(item => item.name.toLowerCase().trim());
      const availableItems = items.filter(item => 
        !currentMenuNames.includes(item.name.toLowerCase().trim())
      );
      
      sourceMenuItems = availableItems;
      selectedItemsToImport.clear();
      
      if (availableItems.length === 0) {
        error = 'No new items available to import. All items from this event already exist in your current menu.';
      }
    } catch (error) {
      console.error('Error loading source menu:', error);
      error = 'Failed to load menu items from selected event.';
    } finally {
      loadingSourceMenu = false;
    }
  };

  /**
   * Toggle selection of all items
   */
  const toggleSelectAll = () => {
    if (selectedItemsToImport.size === sourceMenuItems.length) {
      // Unselect all
      selectedItemsToImport.clear();
    } else {
      // Select all
      selectedItemsToImport = new Set(sourceMenuItems.map(item => item.id));
    }
    selectedItemsToImport = selectedItemsToImport; // Trigger reactivity
  };

  /**
   * Toggle selection of individual item
   */
  const toggleItemSelection = (itemId: string) => {
    if (selectedItemsToImport.has(itemId)) {
      selectedItemsToImport.delete(itemId);
    } else {
      selectedItemsToImport.add(itemId);
    }
    selectedItemsToImport = selectedItemsToImport; // Trigger reactivity
  };

  /**
   * Import selected menu items from another event
   */
  const importSelectedItems = async () => {
    try {
      if (selectedItemsToImport.size === 0) {
        error = 'Please select at least one item to import.';
        return;
      }

      importingMenu = true;
      
      // Get selected items to import
      const itemsToImport = sourceMenuItems.filter(item => selectedItemsToImport.has(item.id));
      
      // Add each selected menu item to current event
      for (const item of itemsToImport) {
        const { id, ...itemData } = item; // Remove the ID to create new items
        if (!currentEventId) continue; // Skip if no event selected
        await addMenuItem(currentEventId, vendorId, {
          ...itemData,
          dietaryTags: itemData.dietaryTags || []
        });
      }

      // Refresh menu and events
      await fetchMenu();
      await loadCurrentEventAndImportOptions();
      
      // Close modal and show success
      showImportModal = false;
      resetImportModal();
      
      const sourceEvent = availableEvents.find(e => e.id === selectedSourceEventId);
      successMessage = `Successfully imported ${itemsToImport.length} menu item${itemsToImport.length !== 1 ? 's' : ''} from ${sourceEvent?.title || 'the selected event'}!`;
      
      // Clear success message after 5 seconds
      setTimeout(() => {
        successMessage = '';
      }, 5000);
    } catch (error) {
      console.error('Error importing selected items:', error);
      error = 'Failed to import selected menu items. Please try again.';
    } finally {
      importingMenu = false;
    }
  };

  /**
   * Reset import modal state
   */
  const resetImportModal = () => {
    selectedSourceEventId = '';
    sourceMenuItems = [];
    selectedItemsToImport.clear();
    loadingSourceMenu = false;
  };

  /**
   * Close import modal and reset state
   */
  const closeImportModal = () => {
    closingImportModal = true;
    
    setTimeout(() => {
      showImportModal = false;
      resetImportModal();
      closingImportModal = false;
    }, 150);
  };
  
  /**
   * Reset import modal state with loading feedback
   */
  const resetImportModalWithLoading = () => {
    resettingImportModal = true;
    
    setTimeout(() => {
      resetImportModal();
      resettingImportModal = false;
    }, 150);
  };

  /**
   * Fetches menu items from the server for current event
   */
  const fetchMenu = async () => {
    try {
      loading = true;
      error = '';
      
      // Safety check: ensure eventId is available
      if (!currentEventId) {
        error = 'No event ID available. Cannot load menu items without an active event.';
        console.error('ERROR: Cannot fetch menu, currentEventId is null or undefined:', { currentEventId, vendorData });
        return;
      }

      menuItems = await getVendorMenu(currentEventId, vendorId);
      console.log('DEBUG: menuItems fetched for event', currentEventId, ':', menuItems);
    } catch (err) {
      console.error('Error fetching menu:', err);
      error = 'Failed to load menu. Please try again.';
    } finally {
      loading = false;
    }
  };

  async function handleMenuEvent(event: CustomEvent) {
    try {
      // Safety check: ensure eventId is available
      if (!currentEventId) {
        error = 'No event ID available. Cannot manage menu items without an active event.';
        console.error('ERROR: currentEventId is null or undefined:', { currentEventId, vendorData });
        return;
      }

      switch (event.type) {
        case 'create':
          await addMenuItem(currentEventId, vendorId, {
            ...event.detail,
            dietaryTags: event.detail.dietaryTags || []
          });
          // Refresh menu and events list
          await fetchMenu();
          await loadCurrentEventAndImportOptions();
          break;
        case 'update':
          await updateMenuItem(currentEventId, vendorId, event.detail.id, {
            ...event.detail,
            dietaryTags: event.detail.dietaryTags || []
          });
          menuItems = menuItems.map(item =>
            item.id === event.detail.id ? event.detail : item
          );
          break;
        case 'delete':
          // Handle delete by opening custom confirmation modal
          itemToDelete = event.detail;
          showDeleteModal = true;
          showEditor = false; // Close editor
          break;
      }
      
      // Only close editor for create and update, not delete
      if (event.type !== 'delete') {
        showEditor = false;
      }
    } catch (err) {
      console.error('Error handling menu event:', err);
      error = `Failed to ${event.type} item: ${err instanceof Error ? err.message : 'Unknown error'}`;
    }
  }

  function openCreateEditor() {
    creatingItem = true;
    
    // Brief loading feedback before opening editor
    setTimeout(() => {
      currentItem = null;
      editorMode = 'create';
      showEditor = true;
      creatingItem = false;
    }, 150);
  }

  function openEditEditor(item: MenuItem) {
    editingItemId = item.id;
    
    // Brief loading feedback before opening editor
    setTimeout(() => {
      currentItem = item;
      editorMode = 'edit';
      showEditor = true;
      editingItemId = null;
    }, 150);
  }

  const openDeleteModal = (item: MenuItem) => {
    deletingMenuItemId = item.id;
    
    // Brief loading feedback before opening modal
    setTimeout(() => {
      itemToDelete = item;
      showDeleteModal = true;
      deletingMenuItemId = null;
    }, 150);
  };

  const closeDeleteModal = () => {
    showDeleteModal = false;
    itemToDelete = null;
  };

  const confirmDeleteItem = async () => {
    if (!itemToDelete) return;
    
    try {
      deletingItem = true;
      
      // Delete the item from Firebase
      if (currentEventId) {
        await deleteMenuItem(currentEventId, vendorId, itemToDelete.id);
      }
      
      // Update local state immediately
      const deletedItemName = itemToDelete.name;
      menuItems = menuItems.filter(item => item.id !== itemToDelete?.id);
      
      // Close modal and show success
      closeDeleteModal();
      successMessage = `Successfully deleted "${deletedItemName}" from your menu.`;
      
      // Clear success message after 5 seconds
      setTimeout(() => {
        successMessage = '';
      }, 5000);
      
      // Update available events in background (don't let this error affect the delete success)
      try {
        await loadCurrentEventAndImportOptions();
      } catch (eventsError) {
        console.warn('Warning: Could not update events list after deletion:', eventsError);
        // Don't show error to user since deletion was successful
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
      const element = document.getElementById(`category-${category.toLowerCase().replace(/\s+/g, '-')}`);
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
            const categoryId = entry.target.id.replace('category-', '');
            // Find the matching category from the categories array
            const matchingCategory = categories.find(cat => 
              cat.toLowerCase().replace(/\s+/g, '-') === categoryId
            );
            if (matchingCategory) {
              activeCategory = matchingCategory;
              
              // Scroll the filter bar to show the active category
              if (categoryFilterRef && (activeCategoryElement = document.querySelector(`[data-category="${matchingCategory}"]`))) {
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

  onMount(async () => {
    try {
      // Initialize event context system
      const events = await loadCurrentEventAndImportOptions();
      
      // Initialize with available events
      const eventsList = events.map(e => ({ id: e.id, title: e.title }));
      initializeEventContext(vendorId, initialEventId, eventsList);
      
      // Give the store time to initialize, then load menu if currentEventId is set
      setTimeout(() => {
        if ($selectedEventId) {
          loadMenuItems();
        } else {
          console.warn('DEBUG: No selectedEventId after initialization');
          loading = false;
        }
      }, 100);
    } catch (error) {
      console.error('Error initializing menu page:', error);
      error = 'Failed to initialize menu page. Please refresh.';
      loading = false;
    }
  });
  
  // Cleanup function
  onDestroy(() => {
    if (observer) observer.disconnect();
  });
</script>

<svelte:head>
  <title>City Services - Menu Management</title>
</svelte:head>

<main class="min-h-screen bg-gray-50 pt-20">
  <!-- Header -->
  <div class="bg-white border-b border-gray-100">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <!-- Left: Title -->
        <div class="flex-shrink-0">
          <h1 class="text-3xl font-bold text-gray-900">Menu Management</h1>
          <p class="text-gray-600 mt-1">
            {loading ? 'Loading...' : `${menuItems.length} item${menuItems.length !== 1 ? 's' : ''} in your menu`}
          </p>
        </div>
        
        <!-- Center: Event Switcher -->
        <div class="flex-shrink-0">
          <div class="bg-gray-100 rounded-lg pl-3 pr-20 py-1">
            <EventSwitcher {vendorId} size="md" />
          </div>
        </div>
        
        <!-- Right: Import Menu and Search -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-shrink-0">
          <!-- Import Menu Button -->
          <button 
            class="bg-lime-500 hover:bg-lime-600 text-neutral-900 px-4 py-2.5 rounded-xl text-sm font-medium transition-all border-2 border-lime-600 shadow-md flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            on:click={() => {
              const eventsWithMenus = availableEvents.filter(e => e.hasMenu && e.itemCount > 0);
              if (eventsWithMenus.length === 0) {
                error = 'No events with menus available to import from.';
                setTimeout(() => error = '', 3000);
                return;
              }
              isImportModalOpening = true;
              showImportModal = true;
              setTimeout(() => isImportModalOpening = false, 300);
            }}
            disabled={isImportModalOpening}
            title={availableEvents.filter(e => e.hasMenu && e.itemCount > 0).length === 0 ? 'No events with menus available' : 'Import menu items from another event'}
          >
            {#if isImportModalOpening}
              <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Opening...</span>
            {:else}
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
              </svg>
              <span>Import Menu</span>
            {/if}
          </button>
          
          <!-- Search Input -->
          <div class="relative w-64 flex-shrink-0">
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
        </div>
      </div>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Sticky Header with Category Filter -->
    <div class="sticky top-20 z-20 bg-gray-50 pb-4 pt-2 -mx-4 sm:-mx-6 lg:-mx-12 xl:-mx-16 px-4 sm:px-6 lg:px-12 xl:px-16 {isScrolled ? 'shadow-md' : ''} transition-shadow">
  
      <!-- Category Filter -->
      <div class="relative border-b border-gray-200 mb-6" bind:this={categoryFilterRef}>
        <div class="flex items-center justify-between gap-4">
          <div class="flex space-x-6 pb-2 overflow-x-auto scrollbar-hide px-1 flex-1">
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

    <!-- No Current Event Available -->
    {#if !loadingCurrentEvent && !currentEventId}
      <div class="bg-yellow-50 border-l-4 border-yellow-400 p-6 mb-6 rounded-lg">
        <div class="text-center">
          <svg class="w-12 h-12 mx-auto text-yellow-500 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <h3 class="text-lg font-medium text-gray-900 mb-2">No Event Selected</h3>
          <p class="text-gray-600">
            Please select an event from the overview page to manage your menu.
          </p>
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
            class="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-neutral-900 bg-lime-500 hover:bg-lime-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-lime-500"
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
      <div class="space-y-8 pb-60">
        {#each filteredItems as { category, items }}
          <div class="category-section" id={`category-${category.toLowerCase().replace(/\s+/g, '-')}`}>
            <h2 class="text-xl font-semibold mb-4 sticky top-[152px] bg-gray-50 py-3 z-[15] border-b border-gray-200 -mx-4 sm:-mx-6 lg:-mx-12 xl:-mx-16 px-4 sm:px-6 lg:px-12 xl:px-16 shadow-sm">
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
                    <div class="absolute bottom-3 left-3 flex space-x-2">
                      {#if item.dietaryTags?.includes('halal')}
                        <span class="bg-lime-100 text-lime-800 text-xs px-2 py-1 rounded-full">Halal</span>
                      {/if}
                      {#if item.dietaryTags?.includes('vegetarian')}
                        <span class="bg-purple-100 text-purple-800 text-xs px-2 py-1 rounded-full">Vegetarian</span>
                      {/if}
                      {#if item.dietaryTags?.includes('vegan')}
                        <span class="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">Vegan</span>
                      {/if}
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
                      class="flex-1 py-3 text-center text-blue-500 font-medium flex items-center justify-center space-x-2 hover:bg-gray-50 transition-colors disabled:opacity-50"
                      disabled={editingItemId === item.id}
                    >
                      {#if editingItemId === item.id}
                        <div class="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        <span>Loading...</span>
                      {:else}
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        <span>Edit</span>
                      {/if}
                    </button>
                    <button 
                      on:click={() => openDeleteModal(item)}
                      class="flex-1 py-3 text-center text-red-500 font-medium flex items-center justify-center space-x-2 hover:bg-gray-50 transition-colors disabled:opacity-50"
                      disabled={deletingMenuItemId === item.id}
                    >
                      {#if deletingMenuItemId === item.id}
                        <div class="w-5 h-5 border-2 border-red-500 border-t-transparent rounded-full animate-spin"></div>
                        <span>Loading...</span>
                      {:else}
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span>Delete</span>
                      {/if}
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
        {vendorId}
        eventId={currentEventId || ''}
        on:create={handleMenuEvent}
        on:update={handleMenuEvent}
        on:delete={handleMenuEvent}
        on:close={() => showEditor = false}
      />
    {/if}

    <!-- Import Menu Modal -->
    {#if showImportModal}
      <div class="fixed inset-0 bg-white bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div class="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
          <!-- Modal Header -->
          <div class="bg-lime-500 text-white p-6 rounded-t-xl">
            <div class="flex justify-between items-center">
              <div>
                <h3 class="text-lg font-semibold">Import Menu Items</h3>
                <p class="text-lime-100 text-sm mt-1">
                  {#if !selectedSourceEventId}
                    Step 1: Choose an event to import from
                  {:else}
                    Step 2: Select items to import
                  {/if}
                </p>
              </div>
              <button
                on:click={closeImportModal}
                class="text-white hover:text-gray-200 transition-colors p-1 rounded flex items-center justify-center disabled:opacity-50"
                aria-label="Close modal"
                disabled={closingImportModal}
              >
                {#if closingImportModal}
                  <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                {:else}
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                {/if}
              </button>
            </div>
          </div>

          <!-- Modal Content -->
          <div class="p-6">
            <!-- Context Info -->
            <div class="mb-6">
              <p class="text-gray-600 text-sm mb-2">
                Importing to: <span class="font-semibold text-gray-900">{currentEventName}</span>
                {#if menuItems.length > 0}
                  <span class="text-gray-500">({menuItems.length} existing items)</span>
                {/if}
              </p>
              
              <!-- Breadcrumb -->
              {#if selectedSourceEventId}
                <div class="flex items-center text-sm text-gray-500 space-x-2">
                  <button 
                    on:click={resetImportModalWithLoading}
                    class="text-lime-600 hover:text-lime-700 font-medium flex items-center space-x-1 disabled:opacity-50"
                    disabled={resettingImportModal}
                  >
                    {#if resettingImportModal}
                      <div class="w-4 h-4 border-2 border-lime-600 border-t-transparent rounded-full animate-spin"></div>
                      <span>Loading...</span>
                    {:else}
                      <span>Choose Event</span>
                    {/if}
                  </button>
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                  </svg>
                  <span class="font-medium">
                    {availableEvents.find(e => e.id === selectedSourceEventId)?.title || 'Select Items'}
                  </span>
                </div>
              {/if}
            </div>

            {#if !selectedSourceEventId}
              <!-- Step 1: Event Selection -->
              <div class="space-y-3 max-h-64 overflow-y-auto">
                {#each availableEvents.filter(e => {
                  const hasMenuItems = e.hasMenu && e.itemCount > 0;
                  console.log('Showing event:', e.title, 'ID:', e.id, 'Has menu:', hasMenuItems);
                  return hasMenuItems;
                }) as event}
                  <button
                    on:click={() => loadSourceMenuItems(event.id)}
                    disabled={loadingSourceMenu}
                    class="w-full text-left p-4 border border-gray-200 rounded-lg hover:border-lime-500 hover:bg-lime-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div class="flex justify-between items-start">
                      <div class="flex-1">
                        <h4 class="font-medium text-gray-900 mb-1">{event.title}</h4>
                        <div class="flex items-center space-x-2">
                          <span class="inline-flex items-center px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full">
                            📋 {event.itemCount} item{event.itemCount !== 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                      
                      {#if loadingSourceMenu}
                        <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-lime-600"></div>
                      {:else}
                        <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                        </svg>
                      {/if}
                    </div>
                  </button>
                {/each}

                {#if availableEvents.filter(e => e.hasMenu && e.itemCount > 0).length === 0}
                  <div class="text-center py-8">
                    <svg class="w-12 h-12 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p class="text-gray-500">No events with menus available to import from.</p>
                  </div>
                {/if}
              </div>
            {:else}
              <!-- Step 2: Item Selection -->
              <div>
                {#if loadingSourceMenu}
                  <div class="text-center py-8">
                    <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-lime-600 mx-auto mb-4"></div>
                    <p class="text-gray-600">Loading menu items...</p>
                  </div>
                {:else if sourceMenuItems.length === 0}
                  <div class="text-center py-8">
                    <svg class="w-12 h-12 mx-auto text-yellow-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <p class="text-gray-600 mb-2">No new items to import</p>
                    <p class="text-sm text-gray-500">All items from this event already exist in your current menu.</p>
                  </div>
                {:else}
                  <!-- Select All/None Controls -->
                  <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg mb-4">
                    <div class="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="select-all"
                        checked={selectedItemsToImport.size === sourceMenuItems.length && sourceMenuItems.length > 0}
                        indeterminate={selectedItemsToImport.size > 0 && selectedItemsToImport.size < sourceMenuItems.length}
                        on:change={toggleSelectAll}
                        class="w-4 h-4 text-lime-600 border-gray-300 rounded focus:ring-lime-500"
                      />
                      <label for="select-all" class="font-medium text-gray-900">
                        Select All ({sourceMenuItems.length} items)
                      </label>
                    </div>
                    <div class="text-sm text-gray-600">
                      {selectedItemsToImport.size} selected
                    </div>
                  </div>

                  <!-- Menu Items List -->
                  <div class="space-y-2 max-h-64 overflow-y-auto">
                    {#each sourceMenuItems as item}
                      <label class="flex items-start space-x-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors">
                        <input
                          type="checkbox"
                          checked={selectedItemsToImport.has(item.id)}
                          on:change={() => toggleItemSelection(item.id)}
                          class="w-4 h-4 text-lime-600 border-gray-300 rounded focus:ring-lime-500 mt-1"
                        />
                        <div class="flex-1 min-w-0">
                          <div class="flex items-start justify-between">
                            <div class="flex-1">
                              <h4 class="font-medium text-gray-900 text-sm">{item.name}</h4>
                              {#if item.description}
                                <p class="text-xs text-gray-600 mt-1 line-clamp-2">{item.description}</p>
                              {/if}
                              <div class="flex items-center space-x-3 mt-2">
                                <span class="text-sm font-medium text-lime-600">
                                  RM{item.basePrice.toFixed(2)}
                                </span>
                                {#if item.category}
                                  <span class="inline-flex items-center px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full">
                                    {item.category}
                                  </span>
                                {/if}
                                {#if item.dietaryTags && item.dietaryTags.length > 0}
                                  <div class="flex space-x-1">
                                    {#each item.dietaryTags as tag}
                                      <span class="inline-flex items-center px-1.5 py-0.5 bg-yellow-100 text-yellow-800 text-xs rounded">
                                        {tag}
                                      </span>
                                    {/each}
                                  </div>
                                {/if}
                              </div>
                            </div>
                          </div>
                        </div>
                      </label>
                    {/each}
                  </div>
                {/if}
              </div>
            {/if}
          </div>

          <!-- Modal Footer -->
          <div class="border-t border-gray-200 p-4 flex justify-between">
            <button
              on:click={closeImportModal}
              disabled={importingMenu || loadingSourceMenu}
              class="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium disabled:opacity-50"
            >
              Cancel
            </button>
            
            {#if selectedSourceEventId && sourceMenuItems.length > 0}
              <button
                on:click={importSelectedItems}
                disabled={importingMenu || selectedItemsToImport.size === 0}
                class="px-6 py-2.5 bg-lime-500 hover:bg-lime-600 text-neutral-900 font-medium rounded-xl transition-all border-2 border-lime-600 shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
              >
                {#if importingMenu}
                  <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  <span>Importing...</span>
                {:else}
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                  </svg>
                  <span>Import {selectedItemsToImport.size} Item{selectedItemsToImport.size !== 1 ? 's' : ''}</span>
                {/if}
              </button>
            {/if}
          </div>
        </div>
      </div>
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
                      <span class="text-lg font-bold text-lime-600">RM{itemToDelete.basePrice.toFixed(2)}</span>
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
              class="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium disabled:opacity-50 transition-colors flex items-center space-x-2"
            >
              {#if deletingItem}
                <div class="w-4 h-4 border-2 border-gray-600 border-t-transparent rounded-full animate-spin"></div>
                <span>Loading...</span>
              {:else}
                <span>Cancel</span>
              {/if}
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
  </div>
  
  <!-- Floating Add Item Button -->
  <button
    on:click={openCreateEditor}
    class="fixed bottom-8 right-8 w-14 h-14 bg-lime-500 hover:bg-lime-600 text-neutral-900 rounded-full shadow-lg hover:shadow-xl transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed z-50 animate-pulse-slow"
    disabled={loading || !currentEventId || creatingItem}
    title={!currentEventId ? 'Select an event to add menu items' : 'Add new menu item'}
  >
    {#if creatingItem}
      <div class="w-6 h-6 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin"></div>
    {:else}
      <svg xmlns="http://www.w3.org/2000/svg" class="h-7 w-7 text-neutral-900" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
      </svg>
    {/if}
  </button>
  
  <style>
    /* Pulsating animation for Add button */
    @keyframes pulse-slow {
      0%, 100% {
        transform: scale(1);
        box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
      }
      50% {
        transform: scale(1.15);
        box-shadow: 0 25px 35px -5px rgba(132, 204, 22, 0.5), 0 15px 15px -5px rgba(132, 204, 22, 0.4);
      }
    }
    
    .animate-pulse-slow {
      animation: pulse-slow 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite;
    }
    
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

    /* Indeterminate checkbox style */
    input[type="checkbox"]:indeterminate {
      background-image: url("data:image/svg+xml,%3csvg viewBox='0 0 16 16' fill='white' xmlns='http://www.w3.org/2000/svg'%3e%3cpath d='M4 8h8'/%3e%3c/svg%3e");
      background-color: #84cc16;
      border-color: #84cc16;
    }
  </style>
</main>