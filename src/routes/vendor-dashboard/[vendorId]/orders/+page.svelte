<!-- src/routes/vendor-dashboard/[vendorId]/orders/+page.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade, fly, scale } from 'svelte/transition';
  import { quintOut } from 'svelte/easing';
  import { collection, query, where, getDocs, doc, getDoc, onSnapshot } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import OrderList from '$features/vendorDashboard/components/OrderList.svelte';
  import EventSwitcher from '$features/vendorDashboard/components/EventSwitcher.svelte';
  import OrderCard from '$features/vendorDashboard/components/OrderCard.svelte';
  import type { OrderStatus } from '$features/fnb/types/order';
  import type { Vendor } from '$features/shared/types/vendor';
  import { selectedEventId, currentEvent, initializeEventContext } from '$lib/stores/vendorEventContext';
  import { showNotificationToast, isOrderToastDismissed } from '$features/shared/stores/notificationToast';

  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
  };

  const { vendorData, isAdmin, eventId: initialEventId } = data;
  const vendorId: string = vendorData?.id ?? '';
  const businessName: string = vendorData?.businessName ?? 'Vendor';

  // View mode
  type ViewMode = 'dashboard' | 'kitchen' | 'history';
  let viewMode: ViewMode = 'dashboard';

  // Current active event for order management - now uses store
  let currentEventName = '';
  let loadingCurrentEvent = false;
  
  // Real-time orders
  let orders: any[] = [];
  let unsubscribeOrders: (() => void) | null = null;
  
  // Track seen orders to prevent duplicate notifications
  let seenOrderIds = new Set<string>();
  
  // Filters
  let filterUrgent = false;
  let filterCash = false;
  let searchQuery = '';
  // Item filter - now supports multiple selection
  let selectedItemNames: string[] = [];
  // Expanded state for outstanding items
  let showAllOutstandingItems = false;
  // Aggregates for outstanding items
  let itemAggregates: ItemAggregate[] = [];
  
  interface ItemAggregate { 
    name: string; 
    pending: number; 
    preparing: number; 
    total: number; 
  }

  // Reactive statement to calculate item aggregates
  $: {
    const map = new Map<string, { pending: number; preparing: number; total: number }>();
    for (const o of orders) {
      if (!o || o.status === 'completed') continue; // only outstanding
      const items = o.items || [];
      for (const item of items) {
        if (!item || typeof item !== 'object' || !('name' in item) || typeof item.name !== 'string' || !item.name) continue;
        const qty = item.quantity || 1;
        const entry = map.get(item.name) || { pending: 0, preparing: 0, total: 0 };
        if (o.status === 'pending' || o.status === 'paid') {
          entry.pending += qty;
        } else if (o.status === 'preparing') {
          entry.preparing += qty;
        }
        entry.total = entry.pending + entry.preparing;
        map.set(item.name, entry);
      }
    }
    itemAggregates = Array.from(map.entries()).map(([name, agg]) => ({ name, ...agg })).sort((a, b) => b.total - a.total);
  }
  
  // Get visible items based on expanded state
  $: visibleItems = showAllOutstandingItems ? itemAggregates : itemAggregates.slice(0, 4);
  $: hasMoreItems = itemAggregates.length > 4;
  
  // Reactive statement to track selected event from store
  $: currentEventId = $selectedEventId;
  $: if ($currentEvent) {
    currentEventName = $currentEvent.title;
  }

  // Debug logging
  console.log('DEBUG Orders Page: Initial data:', { 
    vendorId, 
    initialEventId, 
    currentEventId 
  });

  const tabs: { id: OrderStatus; label: string }[] = [
    { id: 'pending', label: 'Pending (Cash)' },
    { id: 'paid', label: 'New/Paid' },
    { id: 'preparing', label: 'Preparing' },
    { id: 'completed', label: 'Completed' }
  ];

  let activeTab: OrderStatus = 'pending' as OrderStatus;

  // Computed order groups - UPDATED FILTER LOGIC
  $: newOrders = orders.filter(o => 
    (o.status === 'pending' || o.status === 'paid') &&
    (!filterUrgent || calculateWaitTime(o) >= 15) && // FIXED: >= 15 minutes for urgent
    (!filterCash || o.paymentMethod === 'Cash' || o.status === 'pending') && // FIXED: Cash payments OR pending (cash) status
    (!searchQuery || o.id?.includes(searchQuery) || o.tableCode?.includes(searchQuery)) &&
    (selectedItemNames.length === 0 || (o.items || []).some((i: any) => i && typeof i === 'object' && i.name && selectedItemNames.includes(i.name)))
  );
  
  $: preparingOrders = orders.filter(o => 
    o.status === 'preparing' &&
    (!filterUrgent || calculateWaitTime(o) >= 15) && // FIXED: >= 15 minutes for urgent
    (!filterCash || o.paymentMethod === 'Cash') && // FIXED: Only Cash payment method for preparing orders
    (!searchQuery || o.id?.includes(searchQuery) || o.tableCode?.includes(searchQuery)) &&
    (selectedItemNames.length === 0 || (o.items || []).some((i: any) => i && typeof i === 'object' && i.name && selectedItemNames.includes(i.name)))
  );
  
  $: completedOrders = orders.filter(o => 
    o.status === 'completed' &&
    (!filterUrgent || calculateWaitTime(o) >= 15) && // FIXED: >= 15 minutes for urgent
    (!filterCash || o.paymentMethod === 'Cash') && // FIXED: Only Cash payment method
    (!searchQuery || o.id?.includes(searchQuery) || o.tableCode?.includes(searchQuery)) &&
    (selectedItemNames.length === 0 || (o.items || []).some((i: any) => i && typeof i === 'object' && i.name && selectedItemNames.includes(i.name)))
  );
  
  // Ready orders (completed but not yet marked as picked up)
  $: readyOrders = completedOrders.filter(o => !o.pickedUp);

  /**
   * Calculate wait time in minutes from timestamp - ENHANCED
   */
  function calculateWaitTime(order: any): number {
    if (!order.timestamp && !order.createdAt) return 0;
    
    try {
      const now = new Date().getTime();
      let orderTime;
      
      // Priority: timestamp first, then createdAt
      const timeSource = order.timestamp || order.createdAt;
      
      // Handle Firestore timestamp
      if (timeSource.toDate) {
        orderTime = timeSource.toDate().getTime();
      } 
      // Handle string timestamp like "2025-11-18T09:48:57.370Z"
      else if (typeof timeSource === 'string') {
        orderTime = new Date(timeSource).getTime();
      }
      // Handle direct date object
      else {
        orderTime = timeSource;
      }
      
      const minutes = Math.floor((now - orderTime) / 60000);
      console.log(`Wait time for order ${order.id}: ${minutes}m`); // Debug log
      return minutes;
    } catch (error) {
      console.error('Error calculating wait time:', error, order);
      return 0;
    }
  }

  /**
   * Toggle item selection for filtering
   */
  function toggleItemSelection(itemName: string) {
    if (selectedItemNames.includes(itemName)) {
      selectedItemNames = selectedItemNames.filter(name => name !== itemName);
    } else {
      selectedItemNames = [...selectedItemNames, itemName];
    }
  }

  /**
   * Clear all item filters
   */
  function clearItemFilters() {
    selectedItemNames = [];
  }

  /**
   * Load current event details
   */
  const loadCurrentEventDetails = async () => {
    try {
      loadingCurrentEvent = true;
      
      // Get current event details
      if (currentEventId) {
        const eventDoc = await getDoc(doc(db, 'events', currentEventId));
        if (eventDoc.exists()) {
          currentEventName = eventDoc.data().title || 'Unknown Event';
        }
      }
      
      console.log('DEBUG Orders: Current event details loaded:', { 
        currentEventId, 
        currentEventName 
      });
    } catch (error) {
      console.error('Error loading current event details:', error);
    } finally {
      loadingCurrentEvent = false;
    }
  };

  /**
   * Play notification sound
   */
  function playNotificationSound() {
    try {
      const audio = new Audio('https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/videos%2Fnotification.mp3?alt=media&token=4ffcf0b5-fa20-4c53-988c-c8cd10592d23');
      audio.volume = 0.5;
      audio.play().catch((err) => {
        console.log('Audio autoplay blocked - user interaction required');
      });
    } catch (error) {
      console.error('Error playing notification sound:', error);
    }
  }

  /**
   * Setup real-time order listener
   */
  function setupOrderListener(eventId: string) {
    // Clean up existing listener
    if (unsubscribeOrders) {
      unsubscribeOrders();
    }

    // Query fnbpayment collection with vendorId and eventId
    const ordersQuery = query(
      collection(db, 'fnbpayment'),
      where('vendorId', '==', vendorId),
      where('eventId', '==', eventId)
    );

    let isInitialLoad = true;

    unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
      // On initial load, just populate the seen IDs without notifications
      if (isInitialLoad) {
        snapshot.docs.forEach(doc => {
          seenOrderIds.add(doc.id);
        });
        isInitialLoad = false;
      } else {
        // Only trigger notifications for truly new orders
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' && !seenOrderIds.has(change.doc.id)) {
            // New order that we haven't seen before
            const order = change.doc.data();
            // Only notify for paid orders (exclude processing/failed)
            if (order.status === 'paid') {
              // Check if this order was previously dismissed
              if (!isOrderToastDismissed(change.doc.id)) {
                playNotificationSound();
                showNotificationToast(
                  `New order #${change.doc.id.slice(-6).toUpperCase()} from ${order.name || 'Customer'} (RM${order.amount?.toFixed(2) || '0.00'})`,
                  '🛒',
                  'new_order',
                  5000,
                  change.doc.id
                );
              }
            }
            
            // Mark this order as seen
            seenOrderIds.add(change.doc.id);
          }
        });
      }

      // Update orders list - filter out processing/failed orders and map data properly
      orders = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          orderNumber: doc.id.slice(-6).toUpperCase(), // Use last 6 chars of doc ID as order number
          tableCode: data.tableCode,
          tableId: data.tableId,
          customerName: data.name,
          email: data.email,
          items: data.items || [],
          status: data.status,
          paymentMethod: data.method, // Map 'method' to 'paymentMethod'
          amount: data.amount,
          subtotal: data.subtotal,
          serviceFee: data.serviceFee,
          timestamp: data.timestamp,
          createdAt: data.timestamp, // Use timestamp for createdAt
          updatedAt: data.updatedAt,
          pickedUp: data.pickedUp || false,
          // Include other fields that might be needed
          description: data.description,
          vendorName: data.vendorName,
          vendorId: data.vendorId,
          eventId: data.eventId
        };
      }).filter((order: any) => 
        order.status !== 'processing' && order.status !== 'failed'
      );
      
      console.log('Orders updated:', orders.length, 'orders');
    }, (error) => {
      console.error('Error listening to orders:', error);
    });
  }

  /**
   * Update order status in fnbpayment collection
   */
  async function updateOrderStatus(orderId: string, newStatus: OrderStatus) {
    try {
      const { doc: firestoreDoc, updateDoc, serverTimestamp } = await import('firebase/firestore');
      
      // Update in fnbpayment collection
      const orderRef = firestoreDoc(db, 'fnbpayment', orderId);
      const updateData: any = {
        status: newStatus,
        updatedAt: serverTimestamp()
      };
      
      // If marking as completed, set pickedUp to false initially
      if (newStatus === 'completed') {
        updateData.pickedUp = false;
      }
      
      await updateDoc(orderRef, updateData);
      console.log('Order status updated:', orderId, newStatus);
      
      // Show success feedback toast
      const statusText = newStatus === 'preparing' ? 'started preparing' : 
                        newStatus === 'completed' ? 'marked as ready' : 
                        'updated';
      const toastMessage = `Order #${orderId.slice(-6).toUpperCase()} ${statusText}`;
      const toastIcon = newStatus === 'preparing' ? '👨‍🍳' : 
                       newStatus === 'completed' ? '✅' : 
                       '📝';
      
      showNotificationToast(toastMessage, toastIcon, 'status_change', 3000);
      
      console.log(`Order #${orderId.slice(-6)} ${statusText}`);
    } catch (error) {
      console.error('Error updating order status:', error);
      alert('Failed to update order status. Please try again.');
    }
  }
  
  /**
   * Mark order as picked up (set pickedUp to true)
   */
  async function markAsPickedUp(orderId: string) {
    try {
      const { doc: firestoreDoc, updateDoc, serverTimestamp } = await import('firebase/firestore');
      const orderRef = firestoreDoc(db, 'fnbpayment', orderId);
      await updateDoc(orderRef, {
        pickedUp: true,
        pickedUpAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      
      // Show success feedback toast
      showNotificationToast(
        `Order #${orderId.slice(-6).toUpperCase()} marked as picked up`, 
        '📤', 
        'status_change', 
        3000
      );
      
      console.log(`Order #${orderId.slice(-6)} marked as picked up`);
    } catch (error) {
      console.error('Error marking order as picked up:', error);
      alert('Failed to mark order as picked up. Please try again.');
    }
  }

  onMount(async () => {
    // Initialize event context system
    await loadCurrentEventDetails();
    
    // Get available events for context initialization
    const applicationsQuery = query(
      collection(db, 'vendorApplications'),
      where('userId', '==', vendorId),
      where('status', '==', 'approved')
    );
    
    const applicationsSnapshot = await getDocs(applicationsQuery);
    const eventIds = applicationsSnapshot.docs.map(doc => doc.data().eventId);
    
    const events = [];
    for (const eventId of eventIds) {
      try {
        const eventDoc = await getDoc(doc(db, 'events', eventId));
        if (eventDoc.exists()) {
          events.push({
            id: eventId,
            title: eventDoc.data().title || 'Unknown Event'
          });
        }
      } catch (err) {
        console.warn('Error loading event for context:', eventId, err);
      }
    }
    
    // Initialize event context
    initializeEventContext(vendorId, initialEventId, events);
    
    // Setup real-time listener if event is selected
    if (initialEventId) {
      setupOrderListener(initialEventId);
    }
  });

  // Watch for event changes and update listener
  $: if ($selectedEventId && $selectedEventId !== currentEventId) {
    // Clear seen order IDs when switching events
    seenOrderIds.clear();
    setupOrderListener($selectedEventId);
  }

  onDestroy(() => {
    if (unsubscribeOrders) {
      unsubscribeOrders();
    }
  });
</script>

<!-- REST OF THE TEMPLATE REMAINS THE SAME -->

<!-- REST OF THE TEMPLATE REMAINS EXACTLY THE SAME AS BEFORE -->
<svelte:head>
  <title>City Services - Orders</title>
</svelte:head>

<main class="min-h-screen bg-gray-50 pt-20">
  <!-- Header -->
  <div class="bg-white border-b border-gray-100">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-bold text-gray-900">Orders · {businessName}</h1>
          {#if currentEventName}
            <p class="text-gray-600 mt-1">{currentEventName}</p>
          {/if}
        </div>
        
        <div class="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <!-- Event Switcher -->
          {#if isAdmin}
            <EventSwitcher {vendorId} />
          {/if}
          
          <!-- View Mode Toggle -->
          {#if currentEventId}
            <div class="flex gap-2 bg-gray-100 p-1 rounded-xl">
        <button 
          on:click={() => viewMode = 'dashboard'}
          class="px-4 py-2 rounded-lg font-medium transition-all text-sm"
          class:bg-blue-500={viewMode === 'dashboard'}
          class:text-white={viewMode === 'dashboard'}
          class:shadow-sm={viewMode === 'dashboard'}
          class:text-gray-600={viewMode !== 'dashboard'}
        >
          Dashboard
        </button>
        <button 
          on:click={() => viewMode = 'kitchen'}
          class="px-4 py-2 rounded-lg font-medium transition-all text-sm"
          class:bg-orange-500={viewMode === 'kitchen'}
          class:text-white={viewMode === 'kitchen'}
          class:shadow-sm={viewMode === 'kitchen'}
          class:text-gray-600={viewMode !== 'kitchen'}
        >
          Kitchen
        </button>
        <button 
          on:click={() => viewMode = 'history'}
          class="px-4 py-2 rounded-lg font-medium transition-all text-sm"
          class:bg-lime-500={viewMode === 'history'}
          class:text-neutral-900={viewMode === 'history'}
          class:shadow-sm={viewMode === 'history'}
          class:text-gray-600={viewMode !== 'history'}
        >
          History
        </button>
      </div>
          {/if}
        </div>
      </div>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Item Aggregates & Quick Filters (only in dashboard/kitchen view) -->
    {#if currentEventId && (viewMode === 'dashboard' || viewMode === 'kitchen')}
    <!-- Outstanding Items Component -->
    <div class="mb-4">
      <div class="flex flex-col lg:flex-row lg:items-center gap-4">
        <!-- Outstanding Items Section -->
        <div class="flex-1">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-sm font-semibold text-gray-700 whitespace-nowrap">Outstanding Items</span>
            {#if selectedItemNames.length > 0}
              <button
                class="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 whitespace-nowrap font-medium transition-all border-2 border-gray-200 text-sm"
                on:click={clearItemFilters}
              >
                Clear Filters ({selectedItemNames.length})
              </button>
            {/if}
          </div>
          
          <div class="flex flex-wrap gap-2">
            {#each visibleItems as item}
              <button
                class="flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 transition-all text-sm font-medium"
                class:bg-blue-500={selectedItemNames.includes(item.name)}
                class:text-white={selectedItemNames.includes(item.name)}
                class:border-blue-600={selectedItemNames.includes(item.name)}
                class:shadow-md={selectedItemNames.includes(item.name)}
                class:bg-white={!selectedItemNames.includes(item.name)}
                class:border-gray-200={!selectedItemNames.includes(item.name)}
                class:text-gray-600={!selectedItemNames.includes(item.name)}
                class:hover:border-blue-400={!selectedItemNames.includes(item.name)}
                class:hover:bg-blue-50={!selectedItemNames.includes(item.name)}
                on:click={() => toggleItemSelection(item.name)}
              >
                <span class="truncate max-w-[120px]">{item.name}</span>
                <div class="flex items-center gap-1 text-xs">
                  {#if item.pending > 0}
                    <span class="px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-700" class:bg-orange-200={selectedItemNames.includes(item.name)} class:text-orange-800={selectedItemNames.includes(item.name)}>
                      {item.pending}
                    </span>
                  {/if}
                  {#if item.preparing > 0}
                    <span class="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700" class:bg-purple-200={selectedItemNames.includes(item.name)} class:text-purple-800={selectedItemNames.includes(item.name)}>
                      {item.preparing}
                    </span>
                  {/if}
                </div>
              </button>
            {/each}
            
            {#if hasMoreItems}
              <button
                class="flex items-center gap-1 px-4 py-2.5 rounded-xl border-2 border-gray-200 bg-white text-gray-600 hover:border-gray-400 hover:bg-gray-50 transition-all text-sm font-medium"
                on:click={() => showAllOutstandingItems = !showAllOutstandingItems}
              >
                <span>{showAllOutstandingItems ? 'Show Less' : `+${itemAggregates.length - 4} More`}</span>
                <svg class="w-4 h-4 transition-transform" class:rotate-180={showAllOutstandingItems} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            {/if}
            
            {#if itemAggregates.length === 0}
              <p class="text-xs text-gray-500 italic">No outstanding items</p>
            {/if}
          </div>
        </div>
        
        <!-- Filters and Search Section -->
        <div class="flex-1">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-sm font-semibold text-gray-700 whitespace-nowrap">Filters & Search</span>
          </div>
          
          <div class="flex flex-wrap gap-2 items-center">
            <!-- URGENT FILTER - Updated label for clarity -->
            <button 
              class="px-4 py-2.5 rounded-xl text-sm font-medium transition-all border-2 flex-shrink-0"
              class:bg-red-500={filterUrgent}
              class:text-white={filterUrgent}
              class:border-red-600={filterUrgent}
              class:shadow-md={filterUrgent}
              class:bg-white={!filterUrgent}
              class:border-gray-200={!filterUrgent}
              class:text-gray-600={!filterUrgent}
              class:hover:border-red-400={!filterUrgent}
              class:hover:bg-red-50={!filterUrgent}
              on:click={() => filterUrgent = !filterUrgent}
              title="Show orders waiting 15 minutes or more"
            >
              <div class="flex items-center gap-2">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>15+ Min Wait</span>
              </div>
            </button>
            
            <!-- CASH FILTER - Updated label for clarity -->
            <button 
              class="px-4 py-2.5 rounded-xl text-sm font-medium transition-all border-2 flex-shrink-0"
              class:bg-lime-500={filterCash}
              class:text-white={filterCash}
              class:border-lime-600={filterCash}
              class:shadow-md={filterCash}
              class:bg-white={!filterCash}
              class:border-gray-200={!filterCash}
              class:text-gray-600={!filterCash}
              class:hover:border-lime-400={!filterCash}
              class:hover:bg-lime-50={!filterCash}
              on:click={() => filterCash = !filterCash}
              title="Show cash payments and pending cash orders"
            >
              <div class="flex items-center gap-2">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <span>Cash Only</span>
              </div>
            </button>
            
            <div class="relative flex-1 min-w-[200px]">
              <input 
                type="text"
                placeholder="Search by Order ID or Table..."
                class="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-gray-50 text-sm"
                bind:value={searchQuery}
              />
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            
            {#if filterUrgent || filterCash || searchQuery}
              <button 
                class="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-medium transition-all border border-gray-200 flex-shrink-0"
                on:click={() => {
                  filterUrgent = false;
                  filterCash = false;
                  searchQuery = '';
                }}
              >
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <span>Clear Filters</span>
                </div>
              </button>
            {/if}
          </div>
        </div>
      </div>
    </div>
  {/if}

  <!-- No Current Event Available -->
  {#if !loadingCurrentEvent && !currentEventId}
    <div class="bg-gray-50 border border-gray-200 rounded-2xl p-8">
      <div class="text-center">
        <svg class="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <h3 class="text-lg font-semibold text-gray-900 mb-2">No Event Selected</h3>
        <p class="text-gray-600 text-sm">
          Please select an event from the overview page to manage your orders.
        </p>
      </div>
    </div>
  {/if}

  <!-- Dashboard View -->
  {#if currentEventId && viewMode === 'dashboard'}
    <div class="grid grid-cols-1 md:grid-cols-3 gap-5" in:fly={{ y: 20, duration: 400, easing: quintOut }} out:fade={{ duration: 200 }}>
      <!-- Column 1: New Orders -->
      <div class="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl border-2 border-blue-200 overflow-hidden">
        <div class="bg-white bg-opacity-60 backdrop-blur-sm px-5 py-4 border-b border-blue-200">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-blue-900">New Orders</h3>
            <div class="flex items-center gap-2">
              <span class="bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full text-xs font-medium">
                {newOrders.length}
              </span>
            </div>
          </div>
        </div>
        
        <div class="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {#each newOrders as order (order.id)}
            <OrderCard 
              {order}
              onAccept={() => updateOrderStatus(order.id, 'preparing')}
              showTimer={true}
            />
          {:else}
            <div class="text-center text-blue-400 py-16">
              <svg class="w-12 h-12 mx-auto mb-3 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p class="text-sm font-medium">No new orders</p>
            </div>
          {/each}
        </div>
      </div>
      
      <!-- Column 2: Preparing -->
      <div class="bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl border-2 border-purple-200 overflow-hidden">
        <div class="bg-white bg-opacity-60 backdrop-blur-sm px-5 py-4 border-b border-purple-200">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-purple-900">Preparing</h3>
            <span class="bg-purple-100 text-purple-700 px-2.5 py-1 rounded-full text-xs font-medium">
              {preparingOrders.length}
            </span>
          </div>
        </div>
        
        <div class="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {#each preparingOrders as order (order.id)}
            <OrderCard 
              {order}
              onComplete={() => updateOrderStatus(order.id, 'completed')}
              showTimer={true}
              isUrgent={calculateWaitTime(order) > 15}
            />
          {:else}
            <div class="text-center text-purple-400 py-16">
              <svg class="w-12 h-12 mx-auto mb-3 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p class="text-sm font-medium">No orders preparing</p>
            </div>
          {/each}
        </div>
      </div>
      
      <!-- Column 3: Ready for Pickup -->
      <div class="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl border-2 border-emerald-200 overflow-hidden">
        <div class="bg-white bg-opacity-60 backdrop-blur-sm px-5 py-4 border-b border-emerald-200">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-emerald-900">Ready</h3>
            <span class="bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-medium">
              {readyOrders.length}
            </span>
          </div>
        </div>
        
        <div class="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {#each readyOrders as order (order.id)}
            <OrderCard 
              {order}
              showCustomerName={true}
              onPickedUp={() => markAsPickedUp(order.id)}
            />
          {:else}
            <div class="text-center text-emerald-400 py-16">
              <svg class="w-12 h-12 mx-auto mb-3 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p class="text-sm font-medium">No completed orders</p>
            </div>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <!-- Kitchen Display System View -->
  {#if currentEventId && viewMode === 'kitchen'}
    <div class="bg-gradient-to-br from-slate-50 to-gray-100 rounded-2xl p-6 min-h-[70vh] border border-gray-200" in:fly={{ x: 20, duration: 400, easing: quintOut }} out:fade={{ duration: 200 }}>
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">Kitchen Display</h2>
        <p class="text-gray-600 text-sm">Active Orders · {[...newOrders, ...preparingOrders].length}</p>
      </div>
      
      <div class="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        {#each [...newOrders, ...preparingOrders] as order (order.id)}
          {@const waitTime = calculateWaitTime(order)}
          {@const isNew = order.status === 'pending' || order.status === 'paid'}
          <div 
            class="bg-white rounded-2xl p-6 border-2 transition-all hover:shadow-lg"
            class:border-blue-300={isNew}
            class:bg-blue-50={isNew}
            class:border-purple-300={!isNew}
            class:bg-purple-50={!isNew}
          >
            <!-- Header -->
            <div class="flex justify-between items-start mb-5">
              <div 
                class="text-4xl font-bold"
                class:text-blue-600={isNew}
                class:text-purple-600={!isNew}
              >
                #{order.orderNumber}
              </div>
              <div 
                class="text-xl font-bold px-3 py-1.5 rounded-full"
                class:text-red-600={waitTime > 15}
                class:bg-red-100={waitTime > 15}
                class:text-orange-600={waitTime > 10 && waitTime <= 15}
                class:bg-orange-100={waitTime > 10 && waitTime <= 15}
                class:text-gray-600={waitTime <= 10}
                class:bg-gray-100={waitTime <= 10}
              >
                {waitTime}m
              </div>
            </div>
            
            <!-- Status Badge -->
            {#if isNew}
              <div class="text-sm mb-4 bg-blue-500 text-white inline-block px-3 py-1.5 rounded-full font-medium">
                New Order
              </div>
            {:else}
              <div class="text-sm mb-4 bg-purple-500 text-white inline-block px-3 py-1.5 rounded-full font-medium">
                Preparing
              </div>
            {/if}
            
            <!-- Payment Method -->
            {#if order.paymentMethod === 'Cash'}
              <span class="text-xs bg-amber-100 text-amber-700 px-2.5 py-1 rounded-full font-medium ml-2">
                Cash
              </span>
            {/if}
            
            <!-- Items -->
            <div class="space-y-3 mb-6 border-t border-gray-200 pt-4">
              {#each order.items || [] as item}
                <div class="text-lg">
                  <span class="font-bold text-gray-900">{item.quantity}×</span> 
                  <span class="text-gray-700">{item.name}</span>
                  {#if item.note}
                    <div class="text-sm text-orange-700 mt-2 bg-orange-50 px-3 py-2 rounded-lg border border-orange-200">
                      {item.note}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
            
            <!-- Action Button -->
            <div class="grid gap-3">
              {#if order.status === 'pending' || order.status === 'paid'}
                <button 
                  class="bg-blue-600 hover:bg-blue-700 text-white py-3 px-6 rounded-xl text-base font-semibold transition-colors shadow-sm"
                  on:click={() => updateOrderStatus(order.id, 'preparing')}
                >
                  Start Preparing
                </button>
              {:else if order.status === 'preparing'}
                <button 
                  class="bg-purple-600 hover:bg-purple-700 text-white py-3 px-6 rounded-xl text-base font-semibold transition-colors shadow-sm"
                  on:click={() => updateOrderStatus(order.id, 'completed')}
                >
                  Mark Ready
                </button>
              {/if}
            </div>
          </div>
        {:else}
          <div class="col-span-full text-center py-20">
            <svg class="w-16 h-16 mx-auto mb-4 text-gray-400 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p class="text-lg text-gray-500">No active orders</p>
          </div>
        {/each}
      </div>
    </div>
  {/if}
  
  <!-- History View (Completed Orders Only) -->
  {#if viewMode === 'history'}
    <div in:fly={{ y: -20, duration: 400, easing: quintOut }} out:fade={{ duration: 200 }}>
      <!-- Order List (Completed Tab Only) -->
      {#if currentEventId}
        <OrderList 
          status="completed" 
          vendorId={vendorId}
          eventId={currentEventId}
        />
      {:else}
        <div class="bg-gray-50 rounded-lg p-8 text-center">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p class="text-gray-600">Please select an event to view orders.</p>
        </div>
      {/if}
    </div>
  {/if}
  </div>
</main>

<style>
  /* Mobile optimizations */
  @media (max-width: 768px) {
    .grid {
      grid-template-columns: 1fr;
    }
  }
  
  @media (max-width: 640px) {
  }
  
  /* Smooth scrolling for order lists */
  .overflow-y-auto {
    scrollbar-width: thin;
    scrollbar-color: rgba(156, 163, 175, 0.5) transparent;
  }
  
  .overflow-y-auto::-webkit-scrollbar {
    width: 6px;
  }
  
  .overflow-y-auto::-webkit-scrollbar-track {
    background: transparent;
  }
  
  .overflow-y-auto::-webkit-scrollbar-thumb {
    background-color: rgba(156, 163, 175, 0.5);
    border-radius: 3px;
  }
</style>