<!-- src/features/vendorDashboard/components/OrderList.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { getFirestore, collection, query, where, Timestamp, onSnapshot } from 'firebase/firestore';
  import { updateOrderStatus } from '$features/vendorDashboard/services/orderService';
  import type { Order, OrderStatus } from '$features/fnb/types/order';

  export let status: OrderStatus;
  export let vendorId: string;
  export let eventId: string;

  // Debug logging for prop changes
  $: console.log('DEBUG OrderList: Props changed -', { status, vendorId, eventId });
  $: if (eventId) {
    console.log('DEBUG OrderList: eventId prop received:', eventId);
  }

  // State management
  let orders: Order[] = [];
  let isLoading = true;
  let error: string | null = null;
  let unsubscribe: () => void;
  let updatingOrderId: string | null = null;
  
  // Search and filter state
  let searchQuery = '';
  let sortBy: 'newest' | 'oldest' | 'amount-high' | 'amount-low' = 'newest';
  
  // Pagination state
  let currentPage = 1;
  let itemsPerPage = 10;
  
  // Notification system - only for paid orders (Billplz orders)
  let newOrderSound: HTMLAudioElement | null = null;
  let soundError = false;
  let previousPaidOrderCount = 0; // Track previous paid orders

  // Status change popup removed

  // Initialize audio and set up Firestore listener
  onMount(async () => {
    try {
      // Initialize audio with better error handling
      newOrderSound = new Audio('/notification.mp3');
      newOrderSound.preload = 'auto';
      
      newOrderSound.addEventListener('error', () => {
        console.error('Audio loading failed');
        soundError = true;
      });
      
      await newOrderSound.load();
    } catch (e) {
      console.error('Sound initialization failed:', e);
      soundError = true;
    }
  });

  // Set up reactive Firestore listener that responds to prop changes
  $: if (vendorId && eventId) {
    setupOrderListener(vendorId, eventId);
  }

  function setupOrderListener(currentVendorId: string, currentEventId: string) {
    // Clean up existing listener if any
    if (unsubscribe) {
      console.log('DEBUG OrderList: Cleaning up previous listener');
      unsubscribe();
    }
    
    // Reset state
    orders = [];
    isLoading = true;
    error = null;
    previousPaidOrderCount = -1; // Reset to -1 to prevent initial notification
    
    console.log('DEBUG OrderList: Setting up new listener with', { 
      vendorId: currentVendorId, 
      eventId: currentEventId, 
      status 
    });

    const db = getFirestore();
    const paymentsRef = collection(db, 'fnbpayment');
    
    const q = query(
      paymentsRef,
      where('vendorId', '==', currentVendorId),
      where('eventId', '==', currentEventId)
    );

    let isInitialLoad = true;

    try {
      unsubscribe = onSnapshot(q, (querySnapshot) => {
        console.log('DEBUG OrderList: Query snapshot received, docs count:', querySnapshot.size);
        
        const newOrders = querySnapshot.docs.map(doc => {
          const data = doc.data();
          console.log('DEBUG OrderList: Order document:', {
            id: doc.id,
            vendorId: data.vendorId,
            eventId: data.eventId,
            status: data.status,
            amount: data.amount,
            visibleToVendor: data.visibleToVendor
          });
          return {
            id: doc.id,
            ...data
          } as Order;
        }).filter((order: Order) => {
          // Exclude only 'processing' (awaiting payment) and 'failed' orders.
          // Show 'paid' orders immediately so vendors can act without waiting for receipt gating.
          return order.status !== 'processing' && order.status !== 'failed';
        });
        
        console.log('DEBUG OrderList: Total orders fetched:', newOrders.length);
        console.log('DEBUG OrderList: Orders by status:', {
          pending: newOrders.filter(o => o.status === 'pending').length,
          paid: newOrders.filter(o => o.status === 'paid').length,
          preparing: newOrders.filter(o => o.status === 'preparing').length,
          completed: newOrders.filter(o => o.status === 'completed').length
        });
        
        orders = newOrders;
        isLoading = false;

        // Calculate new paid orders only (Billplz orders) - these need sound notifications
        const currentPaidOrders = newOrders.filter(o => o.status === 'paid').length;
        
        // Only play sound if it's not the initial load and there's an actual increase
        if (!isInitialLoad && currentPaidOrders > previousPaidOrderCount && previousPaidOrderCount >= 0) {
          // Automatically play sound for new paid orders (Billplz purchases)
          if (newOrderSound && !soundError) {
            try {
              newOrderSound.currentTime = 0;
              newOrderSound.play().catch(e => {
                console.log('Sound play failed (autoplay blocked) - user interaction required');
                soundError = true;
              });
            } catch (e) {
              console.error('Sound error:', e);
              soundError = true;
            }
          }
        }
        
        previousPaidOrderCount = currentPaidOrders;
        
        // Mark initial load as complete
        if (isInitialLoad) {
          isInitialLoad = false;
        }
      });
    } catch (err) {
      console.error('Error setting up listener:', err);
      error = 'Failed to load orders';
      isLoading = false;
    }
  }

  // Clean up on component destruction
  onDestroy(() => {
    if (unsubscribe) unsubscribe();
    if (newOrderSound) {
      newOrderSound.pause();
      newOrderSound.removeAttribute('src');
      newOrderSound.load();
    }
  });

  import { showNotificationToast } from '$features/shared/stores/notificationToast';
  // Update order status with confirmation popup
  async function changeStatus(orderId: string, newStatus: OrderStatus) {
    updatingOrderId = orderId;
    try {
      await updateOrderStatus(orderId, newStatus);
      // Show toast for status change (no sound), including for 'completed' (but not 'cancelled')
      let statusMsg = '';
      if (newStatus === 'preparing') {
        statusMsg = `Order #${orderId} status updated: Preparing`;
      } else if (newStatus === 'completed') {
        statusMsg = `Order #${orderId} status updated: Ready for Pickup (Completed)`;
      } else {
        statusMsg = `Order #${orderId} status updated: ${newStatus}`;
      }
      if (newStatus !== 'cancelled') {
        showNotificationToast(statusMsg, '\ud83d\udd04');
      }
      // Confirmation popup removed as per user request
    } catch (err) {
      console.error('Failed to update order status:', err);
      alert('Failed to update order status. Please try again.');
    } finally {
      updatingOrderId = null;
    }
  }

  // Filter orders by current status
  $: filteredOrders = orders.filter(order => order.status === status);
  $: console.log('DEBUG OrderList: Filtering orders for status:', status, 'Total orders:', orders.length, 'Filtered orders:', filteredOrders.length);

  // Search and sort filtered orders
  $: searchedAndSortedOrders = (() => {
    let result = filteredOrders;
    
    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(order => 
        order.id.toLowerCase().includes(query) ||
        order.name.toLowerCase().includes(query) ||
        order.email.toLowerCase().includes(query) ||
        order.items.some(item => 
          item.name.toLowerCase().includes(query) ||
          item.variants?.some(v => v.name.toLowerCase().includes(query))
        )
      );
    }
    
    // Apply sorting
    result = [...result].sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return getTimestamp(b.createdAt) - getTimestamp(a.createdAt);
        case 'oldest':
          return getTimestamp(a.createdAt) - getTimestamp(b.createdAt);
        case 'amount-high':
          return b.amount - a.amount;
        case 'amount-low':
          return a.amount - b.amount;
        default:
          return 0;
      }
    });
    
    return result;
  })();

  // Pagination
  $: totalPages = Math.ceil(searchedAndSortedOrders.length / itemsPerPage);
  $: paginatedOrders = searchedAndSortedOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  
  // Reset to page 1 when search query or sort changes
  $: if (searchQuery || sortBy) {
    currentPage = 1;
  }

  // Helper function to get timestamp
  function getTimestamp(dateInput: string | Timestamp): number {
    if (typeof dateInput === 'string') {
      return new Date(dateInput).getTime();
    } else if (dateInput instanceof Timestamp) {
      return dateInput.toMillis();
    }
    return 0;
  }

  // Status transition options
  const statusTransitions: Record<OrderStatus, OrderStatus[]> = {
    processing: [], // No transitions available - awaiting payment
    failed: [], // No transitions available - payment failed
    pending: ['paid'],
    paid: ['preparing'],
    preparing: ['completed'],
    completed: [],
    cancelled: [],
    ready: []
  };

  // Format date/time display
  function formatDateTime(dateInput: string | Timestamp): string {
    let date: Date;
    if (typeof dateInput === 'string') {
      date = new Date(dateInput);
    } else if (dateInput instanceof Timestamp) {
      date = dateInput.toDate();
    } else {
      console.warn('Unexpected date type:', dateInput);
      date = new Date();
    }
    return date.toLocaleString();
  }
</script>

<!-- Status Change Confirmation Popup removed -->

<!-- Main Order List -->
<div class="space-y-4">
  {#if isLoading}
    <div class="text-center py-8">
      <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto"></div>
      <p class="mt-2 text-gray-600">Loading orders...</p>
    </div>
  {:else if error}
    <div class="bg-red-50 border-l-4 border-red-400 p-4 mb-4">
      <div class="flex">
        <div class="flex-shrink-0">
          <svg class="h-5 w-5 text-red-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
          </svg>
        </div>
        <div class="ml-3">
          <p class="text-sm text-red-700">
            {error}
          </p>
        </div>
      </div>
    </div>
  {:else}
    <!-- Search and Sort Controls -->
    <div class="bg-white rounded-lg shadow p-4 space-y-3">
      <div class="flex flex-col sm:flex-row gap-3">
        <!-- Search Input -->
        <div class="flex-1 relative">
          <input
            type="text"
            bind:value={searchQuery}
            placeholder="Search by order ID, customer name, email, or item..."
            class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          {#if searchQuery}
            <button
              on:click={() => searchQuery = ''}
              class="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
              aria-label="Clear search"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          {/if}
        </div>
        
        <!-- Sort Dropdown -->
        <div class="sm:w-64">
          <select
            bind:value={sortBy}
            class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="amount-high">Highest Amount</option>
            <option value="amount-low">Lowest Amount</option>
          </select>
        </div>
      </div>
      
      <!-- Results count -->
      <div class="flex justify-between items-center text-sm text-gray-600">
        <span>
          Showing {paginatedOrders.length} of {searchedAndSortedOrders.length} orders
          {#if searchQuery}
            <button 
              on:click={() => searchQuery = ''} 
              class="ml-2 text-blue-600 hover:text-blue-800 font-medium"
            >
              Clear search
            </button>
          {/if}
        </span>
        <span>
          Page {currentPage} of {totalPages || 1}
        </span>
      </div>
    </div>

    {#if searchedAndSortedOrders.length === 0}
      <div class="bg-white rounded-lg shadow p-6 text-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <h3 class="mt-2 text-lg font-medium text-gray-900">No orders found</h3>
        <p class="mt-1 text-sm text-gray-500">
          {#if searchQuery}
            No orders match your search "{searchQuery}"
          {:else}
            You don't have any {status} orders at this time.
          {/if}
        </p>
      </div>
    {:else}
    {#each paginatedOrders as order (order.id)}
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <!-- Order header with dynamic background color -->
        <div class={`p-4 border-b border-gray-200 flex justify-between items-center 
          ${order.status === 'pending' ? 'bg-gray-50' : 
            order.status === 'preparing' ? 'bg-yellow-50' : 
            'bg-lime-50'}`}>
          <div>
            <h3 class="font-medium">Order #{order.id}</h3>
            <p class="text-sm text-gray-500">Customer: {order.name}</p>
            <p class="text-sm text-gray-500">Email: {order.email}</p>
          </div>
          <div class="text-sm text-gray-500">
            {formatDateTime(order.createdAt)}
          </div>
        </div>

        <!-- Order items -->
        <div class="p-4">
          <h4 class="font-medium mb-2">Items:</h4>
          <ul class="divide-y divide-gray-200">
            {#each order.items as item, index (`${order.id}-${index}-${item.name}`)}
              <li class="py-2 flex justify-between">
                <div class="flex-1">
                  <div class="flex justify-between items-start">
                    <div>
                      <span class="font-medium">{item.quantity}x</span> {item.name}
                      
                      {#if item.variants && item.variants.length > 0}
                        <div class="ml-6 mt-1 space-y-0.5">
                          {#each item.variants as variant}
                            <div class="text-xs text-gray-600 flex items-center gap-1">
                              <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                              </svg>
                              <span>{variant.name}</span>
                              {#if variant.priceAdjustment > 0}
                                <span class="text-green-600">(+RM{variant.priceAdjustment.toFixed(2)})</span>
                              {:else if variant.priceAdjustment < 0}
                                <span class="text-red-600">(-RM{Math.abs(variant.priceAdjustment).toFixed(2)})</span>
                              {/if}
                            </div>
                          {/each}
                        </div>
                      {/if}
                      
                      {#if item.customerNote}
                        <p class="text-xs text-gray-500 mt-1">Note: {item.customerNote}</p>
                      {/if}
                    </div>
                    <div class="text-right ml-4">RM{(item.price * item.quantity).toFixed(2)}</div>
                  </div>
                </div>
              </li>
            {/each}
          </ul>
        </div>

        <!-- Order total -->
        <div class="px-4 pb-4">
          <div class="flex justify-between items-center">
            <div class="font-medium">Total: RM{order.amount.toFixed(2)}</div>
            <a 
              href={order.billplzUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              class="text-blue-600 hover:text-blue-800 text-sm"
            >
              View Payment Receipt
            </a>
          </div>
        </div>

        <!-- Order actions -->
        <!-- Order actions section - Updated with larger buttons -->
        <div class="px-4 py-3 bg-gray-50 flex justify-between items-center">
          <div class="text-sm text-gray-500">
            Vendor: {order.vendorName}
          </div>
          
          <div class="flex space-x-3"> <!-- Increased space between buttons -->
            {#each statusTransitions[order.status] as nextStatus}
              <button
                on:click={() => changeStatus(order.id, nextStatus)}
                disabled={updatingOrderId === order.id}
                class="px-4 py-2 rounded-md text-base font-medium transition-colors flex items-center" 
                class:bg-blue-100={nextStatus === 'completed'}
                class:text-blue-800={nextStatus === 'completed'}
                class:bg-gray-100={nextStatus === 'preparing'}
                class:text-gray-800={nextStatus === 'preparing'}
                class:bg-lime-100={nextStatus === 'paid'}
                class:text-lime-800={nextStatus === 'paid'}
                class:opacity-50={updatingOrderId === order.id}
                class:hover:bg-blue-200={nextStatus === 'completed' && updatingOrderId !== order.id}
                class:hover:bg-gray-200={nextStatus === 'preparing' && updatingOrderId !== order.id}
                class:hover:bg-lime-200={nextStatus === 'paid' && updatingOrderId !== order.id}
              >
                {#if updatingOrderId === order.id}
                  <svg class="animate-spin -ml-1 mr-2 h-5 w-5 inline" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                {/if}
                {#if nextStatus === 'paid'}
                  Confirm Payment
                {:else if nextStatus === 'preparing'}
                  Mark as Preparing
                {:else if nextStatus === 'completed'}
                  Complete Order
                {/if}
              </button>
            {/each}
          </div>
        </div>
      </div>
    {/each}
    
    <!-- Pagination Controls -->
    {#if totalPages > 1}
      <div class="bg-white rounded-lg shadow p-4">
        <div class="flex justify-between items-center">
          <button
            on:click={() => currentPage = Math.max(1, currentPage - 1)}
            disabled={currentPage === 1}
            class="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 inline mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
            Previous
          </button>
          
          <div class="flex items-center space-x-2">
            {#if totalPages <= 7}
              {#each Array(totalPages) as _, i}
                <button
                  on:click={() => currentPage = i + 1}
                  class="w-10 h-10 rounded-lg text-sm font-medium transition-colors {currentPage === i + 1 ? 'bg-blue-600 text-white' : 'border border-gray-300 hover:bg-gray-50'}"
                >
                  {i + 1}
                </button>
              {/each}
            {:else}
              {#if currentPage > 3}
                <button on:click={() => currentPage = 1} class="w-10 h-10 rounded-lg text-sm font-medium border border-gray-300 hover:bg-gray-50">1</button>
                <span class="text-gray-500">...</span>
              {/if}
              
              {#each Array(totalPages) as _, i}
                {#if (i + 1 >= currentPage - 1 && i + 1 <= currentPage + 1) || i === 0 || i === totalPages - 1}
                  {#if (i === 0 && currentPage > 3) || (i === totalPages - 1 && currentPage < totalPages - 2)}
                    <!-- Skip first/last if already shown -->
                  {:else}
                    <button
                      on:click={() => currentPage = i + 1}
                      class="w-10 h-10 rounded-lg text-sm font-medium transition-colors {currentPage === i + 1 ? 'bg-blue-600 text-white' : 'border border-gray-300 hover:bg-gray-50'}"
                    >
                      {i + 1}
                    </button>
                  {/if}
                {/if}
              {/each}
              
              {#if currentPage < totalPages - 2}
                <span class="text-gray-500">...</span>
                <button on:click={() => currentPage = totalPages} class="w-10 h-10 rounded-lg text-sm font-medium border border-gray-300 hover:bg-gray-50">{totalPages}</button>
              {/if}
            {/if}
          </div>
          
          <button
            on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
            disabled={currentPage === totalPages}
            class="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Next
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 inline ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
        
        <!-- Items per page selector -->
        <div class="mt-3 flex items-center justify-center space-x-2 text-sm">
          <span class="text-gray-600">Items per page:</span>
          <select
            bind:value={itemsPerPage}
            on:change={() => currentPage = 1}
            class="px-3 py-1 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>
    {/if}
    {/if}
  {/if}
</div>

<style>
  @keyframes fade-in {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .animate-fade-in {
    animation: fade-in 0.3s ease-out;
  }
</style>