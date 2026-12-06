<script lang="ts">
  import { onMount } from 'svelte';
  import { collection, query, where, getDocs } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { getStores } from '$app/stores';
  import { goto } from '$app/navigation';
  const { page } = getStores();
  
  type FnbOrder = {
    id: string;
    amount?: number;
    billplzId?: string;
    billplzUrl?: string;
    createdAt: string;
    description?: string;
    email?: string;
    eventId: string;
    items?: { customerNote?: string; name: string; price?: number; quantity: number }[];
    name?: string;
    status?: string;
    userId: string;
    vendorId: string;
    vendorName: string;
    paymentMethod?: string;
    paymentReference?: string;
  };

  let orders: FnbOrder[] = [];
  let filteredOrders: FnbOrder[] = [];
  let loading = true;
  let error: string | null = null;
  let userId = '';
  let searchQuery = '';
  let selectedStatusFilter = 'All';
  
  // Separate variables for sort order and time range
  let selectedSortOrder: 'Newest' | 'Oldest' = 'Newest';
  let selectedTimeRange: 'All' | '1' | '2' | '3' = 'All';
  let pendingSortOrder: 'Newest' | 'Oldest' = 'Newest';
  let pendingTimeRange: 'All' | '1' | '2' | '3' = 'All';
  
  let showDateFilterPopup = false;
  let isNavigating = false;
  let isReloading = false;
  
  // Pagination
  let currentPage = 1;
  let itemsPerPage = 5;
  let totalPages = 0;
  let paginatedOrders: FnbOrder[] = [];

  // Debug: Log initial state
  console.log('[MyOrders] Initializing component');
  console.log('[MyOrders] Initial page store:', $page);

  // Get userId from URL
  $: {
    console.log('[MyOrders] URL changed:', $page.url.pathname);
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userId = pathParts[2];
        console.log('[MyOrders] Extracted userId from URL:', userId);
      }
    }
  }

  onMount(async () => {
    console.log('[MyOrders] Component mounted, userId:', userId);
    try {
      if (!userId) {
        console.warn('[MyOrders] No userId available - skipping fetch');
        return;
      }
      
      console.log('[MyOrders] Starting orders fetch for user:', userId);
      const fnbOrdersQuery = query(
        collection(db, 'fnbpayment'),
        where('userId', '==', userId)
      );
      
      console.log('[MyOrders] Firestore query created:', fnbOrdersQuery);
      const fnbOrdersSnapshot = await getDocs(fnbOrdersQuery);
      
      const rawOrders = fnbOrdersSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as FnbOrder));
      
      console.log('[MyOrders] Raw orders data:', rawOrders);
      orders = rawOrders;
      console.log('[MyOrders] Orders after assignment:', orders);
      
    } catch (err) {
      console.error('[MyOrders] Error loading orders:', err);
      error = err instanceof Error ? err.message : 'Failed to load orders';
    } finally {
      loading = false;
      console.log('[MyOrders] Loading complete. Orders count:', orders.length);
    }
  });

  function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getCutoffDate(months: number): Date {
    const date = new Date();
    date.setMonth(date.getMonth() - months);
    return date;
  }

  // Get display ID for order - now uses Firestore document ID
  function getOrderDisplayId(order: FnbOrder): string {
    return order.id; // Show full Firestore ID
  }

  // Get order type display text
  function getOrderType(order: FnbOrder): string {
    if (order.paymentMethod === 'cash') return 'Cash Order';
    if (order.paymentMethod === 'Spay') return 'Spay Order';
    if (order.paymentMethod === 'BillPlz') return 'Card Order';
    return 'Order';
  }

function applyFilters() {
  console.log('[MyOrders] Applying filters...');
  console.log('[MyOrders] Current orders:', orders);
  console.log('[MyOrders] Current filters - status:', selectedStatusFilter, 'sort:', selectedSortOrder, 'timeRange:', selectedTimeRange, 'search:', searchQuery);
  
  // Return empty array if no orders
  if (!orders || orders.length === 0) {
    console.log('[MyOrders] No orders available');
    return [];
  }

    let filteredOrders = [...orders];
    
    // Status Filter
    if (selectedStatusFilter !== 'All') {
      filteredOrders = filteredOrders.filter(order => order.status === selectedStatusFilter);
      console.log(`[MyOrders] After status filter (${selectedStatusFilter}):`, filteredOrders);
    }
    
    // Time Range Filter
    if (selectedTimeRange === '1') {
      const cutoff = getCutoffDate(1);
      filteredOrders = filteredOrders.filter(order => new Date(order.createdAt) >= cutoff);
      console.log('[MyOrders] After 1 month filter:', filteredOrders);
    } 
    else if (selectedTimeRange === '2') {
      const cutoff = getCutoffDate(2);
      filteredOrders = filteredOrders.filter(order => new Date(order.createdAt) >= cutoff);
      console.log('[MyOrders] After 2 month filter:', filteredOrders);
    } 
    else if (selectedTimeRange === '3') {
      const cutoff = getCutoffDate(3);
      filteredOrders = filteredOrders.filter(order => new Date(order.createdAt) >= cutoff);
      console.log('[MyOrders] After 3 month filter:', filteredOrders);
    }
    
    // Sort Order (applied after time range filter)
    if (selectedSortOrder === 'Newest') {
      filteredOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      console.log('[MyOrders] After sort (Newest first):', filteredOrders);
    } 
    else if (selectedSortOrder === 'Oldest') {
      filteredOrders.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      console.log('[MyOrders] After sort (Oldest first):', filteredOrders);
    }
      
    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filteredOrders = filteredOrders.filter(order =>
        order.vendorName.toLowerCase().includes(query) ||
        // Search by Firestore document ID
        order.id.toLowerCase().includes(query) ||
        // Search by payment reference for cash orders
        (order.paymentMethod === 'cash' && order.paymentReference?.toLowerCase().includes(query)) ||
        // Search by Billplz ID as fallback
        (order.billplzId && order.billplzId.toLowerCase().includes(query)) ||
        (order.eventId && order.eventId.toLowerCase().includes(query))
      );
      console.log('[MyOrders] After search filter:', filteredOrders);
    }
    
    console.log('[MyOrders] Final filtered orders:', filteredOrders);
    return filteredOrders;
  }

  function updatePagination() {
    totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    paginatedOrders = filteredOrders.slice(startIndex, endIndex);
  }

  function goToPage(page: number) {
    if (page >= 1 && page <= totalPages) {
      currentPage = page;
      updatePagination();
      // Scroll to top of orders list
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function applyDateFilter() {
    console.log('[MyOrders] Applying filters - Sort:', pendingSortOrder, 'TimeRange:', pendingTimeRange);
    selectedSortOrder = pendingSortOrder;
    selectedTimeRange = pendingTimeRange;
    showDateFilterPopup = false;
  }

  function resetFilters() {
    console.log('[MyOrders] Resetting all filters');
    selectedStatusFilter = 'All';
    selectedSortOrder = 'Newest';
    selectedTimeRange = 'All';
    pendingSortOrder = selectedSortOrder;
    pendingTimeRange = selectedTimeRange;
    searchQuery = '';
    currentPage = 1;
  }
  
  function viewReceipt(order: FnbOrder) {
    goto(`/user-dashboard/${userId}/profile/orders/fnb/${order.id}/receipt`);
  }

  // Get filtered orders - watch all filter variables
  $: if (!loading && orders.length > 0) {
    console.log('[MyOrders] Reactive block triggered');
    console.log('[MyOrders] Filters:', { selectedStatusFilter, selectedSortOrder, selectedTimeRange, searchQuery });
    filteredOrders = applyFilters();
    console.log('[MyOrders] Computed filteredOrders:', filteredOrders);
    currentPage = 1; // Reset to first page when filters change
    updatePagination();
  }
  
  // Watch filter changes specifically
  $: selectedStatusFilter, selectedSortOrder, selectedTimeRange, searchQuery, (() => {
    if (!loading && orders.length > 0) {
      console.log('[MyOrders] Filter changed, reapplying...');
      filteredOrders = applyFilters();
      currentPage = 1;
      updatePagination();
    }
  })();
</script>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header with back button -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="flex items-center justify-center relative mb-6">
      <button
        on:click={async () => {
          try {
            isNavigating = true;
            await goto(`/user-dashboard/${userId}/profile`);
          } finally {
            isNavigating = false;
          }
        }}
        disabled={isNavigating}
        class="absolute left-0 p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Back to Profile"
      >
        {#if isNavigating}
          <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-3xl md:text-4xl font-black text-neutral-900">My Orders</h1>
    </div>
  </div>

  {#if loading}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">
      <div class="flex justify-center items-center h-64">
        <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
      <p class="text-center text-gray-500">Loading orders...</p>
    </div>
  {:else if error}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">
      <div class="text-center">
        <p class="text-red-500 mb-4">Error: {error}</p>
        <button 
          on:click={() => {
            isReloading = true;
            window.location.reload();
          }}
          disabled={isReloading}
          class="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
        >
          {#if isReloading}
            <svg class="animate-spin h-5 w-5 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span class="ml-2">Reloading...</span>
          {:else}
            Try Again
          {/if}
        </button>
      </div>
    </div>
  {:else}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">
      <!-- Search and Filter Section -->
      <div class="mb-6 space-y-4">
        <!-- Search Bar -->
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input 
            type="text" 
            bind:value={searchQuery}
            placeholder="Search by vendor, order ID, or event" 
            class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>

        <!-- Filter Row -->
        <div class="flex flex-col sm:flex-row gap-3">
          <!-- Status Filter -->
          <div class="flex-1">
            <div class="inline-flex rounded-md shadow-sm w-full" role="group">
              <button
                on:click={() => selectedStatusFilter = 'All'}
                class={`px-3 py-2 text-xs sm:text-sm font-medium rounded-l-lg border focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'All' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                All
              </button>
              <button
                on:click={() => selectedStatusFilter = 'pending'}
                class={`px-3 py-2 text-xs sm:text-sm font-medium border-t border-b border-r focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'pending' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                Pending
              </button>
              <button
                on:click={() => selectedStatusFilter = 'paid'}
                class={`px-3 py-2 text-xs sm:text-sm font-medium border-t border-b focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'paid' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                Paid
              </button>
              <button
                on:click={() => selectedStatusFilter = 'preparing'}
                class={`px-3 py-2 text-xs sm:text-sm font-medium border-t border-b border-r focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'preparing' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                Preparing
              </button>
              <button
                on:click={() => selectedStatusFilter = 'completed'}
                class={`px-3 py-2 text-xs sm:text-sm font-medium rounded-r-lg border focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'completed' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                Completed
              </button>
            </div>
          </div>

          <!-- Date Filter Button -->
          <button 
            on:click={() => showDateFilterPopup = true}
            class="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg bg-white shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-green-500"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            <span class="text-sm font-medium text-gray-700">Date</span>
          </button>
        </div>
      </div>

      <!-- Date Filter Popup -->
      {#if showDateFilterPopup}
        <div 
          class="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4" 
          on:click|self={() => showDateFilterPopup = false}
          on:keydown={(e) => { if (e.key === 'Escape') showDateFilterPopup = false; }}
          role="dialog"
          tabindex="0"
          aria-modal="true"
          aria-labelledby="date-filter-title"
        >
          <div class="bg-white p-6 rounded-xl shadow-xl w-full max-w-md">
            <div class="flex justify-between items-center mb-4">
              <h3 id="date-filter-title" class="text-xl font-semibold text-gray-800">Filter by Date</h3>
              <button 
                class="text-gray-500 hover:text-gray-700 p-1 rounded-full hover:bg-gray-100 transition"
                on:click={() => showDateFilterPopup = false}
                aria-label="Close date filter"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div class="space-y-5">
              <div>
                <h4 class="font-medium text-gray-700 mb-3">Sort Order</h4>
                <div class="grid grid-cols-2 gap-3">
                  <button 
                    class={`p-3 border rounded-lg transition ${pendingSortOrder === 'Newest' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                    on:click={() => pendingSortOrder = 'Newest'}
                    aria-label="Sort by newest first"
                  >
                    Newest First
                  </button>
                  <button 
                    class={`p-3 border rounded-lg transition ${pendingSortOrder === 'Oldest' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                    on:click={() => pendingSortOrder = 'Oldest'}
                    aria-label="Sort by oldest first"
                  >
                    Oldest First
                  </button>
                </div>
              </div>

              <div>
                <h4 class="font-medium text-gray-700 mb-3">Time Range</h4>
                <div class="grid grid-cols-4 gap-3">
                  <button 
                    class={`p-3 border rounded-lg transition ${pendingTimeRange === 'All' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                    on:click={() => pendingTimeRange = 'All'}
                    aria-label="Show all time"
                  >
                    All
                  </button>
                  <button 
                    class={`p-3 border rounded-lg transition ${pendingTimeRange === '1' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                    on:click={() => pendingTimeRange = '1'}
                    aria-label="Filter by last month"
                  >
                    Last Month
                  </button>
                  <button 
                    class={`p-3 border rounded-lg transition ${pendingTimeRange === '2' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                    on:click={() => pendingTimeRange = '2'}
                    aria-label="Filter by last 2 months"
                  >
                    Last 2 Months
                  </button>
                  <button 
                    class={`p-3 border rounded-lg transition ${pendingTimeRange === '3' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                    on:click={() => pendingTimeRange = '3'}
                    aria-label="Filter by last 3 months"
                  >
                    Last 3 Months
                  </button>
                </div>
              </div>
            </div>

            <div class="flex justify-end gap-3 mt-6">
              <button 
                class="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 transition"
                on:click={() => showDateFilterPopup = false}
                aria-label="Cancel date filter"
              >
                Cancel
              </button>
              <button 
                class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 transition"
                on:click={applyDateFilter}
                aria-label="Apply date filter"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      {/if}

      <!-- Orders List -->
      {#if filteredOrders.length > 0}
        <div class="space-y-4">
          {#each paginatedOrders as order (order.id)}
            <div class="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100">
              <div class="p-4 border-b border-gray-100">
                <div class="flex justify-between items-center">
                  <div>
                    <p class="text-sm font-medium text-gray-900">
                      {getOrderType(order)} 
                      #{order.id}
                    </p>
                    <p class="text-xs text-gray-500">
                      {formatDate(order.createdAt)} • {order.vendorName}
                    </p>
                  </div>
                  <span class={`text-xs font-medium px-2 py-1 rounded-full 
                    ${order.status === 'completed' ? 'bg-green-100 text-green-800' : 
                     order.status === 'preparing' ? 'bg-blue-100 text-blue-800' : 
                     order.status === 'paid' ? 'bg-purple-100 text-purple-800' : 
                     order.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 
                     'bg-red-100 text-red-800'}`}>
                    {order.status ? (order.status.charAt(0).toUpperCase() + order.status.slice(1)) : 'Unknown'}
                  </span>
                </div>
              </div>

              <div class="p-4">
                <div class="text-sm text-gray-700 mb-3">
                  {#if order.items && Array.isArray(order.items)}
                    {#each order.items as item, i (i)}
                      <p class="py-1">{item.quantity}x {item.name} - RM{item.price ? item.price.toFixed(2) : '0.00'}</p>
                    {/each}
                  {/if}
                </div>
                
                <p class="text-sm font-medium text-gray-900 mt-2">
                  Total: RM{order.amount ? order.amount.toFixed(2) : '0.00'}
                </p>

                <div class="flex items-center justify-between mt-3">
                  <div class="text-xs text-gray-500">
                    {#if order.paymentMethod === 'cash'}
                      Paid with cash • {order.paymentReference}
                    {:else if order.billplzUrl}
                      <a 
                        href={order.billplzUrl} 
                        target="_blank" 
                        class="text-blue-600 hover:underline"
                      >
                        View Payment Receipt
                      </a>
                    {:else if order.paymentMethod === 'Spay'}
                      Paid with Spay
                    {/if}
                  </div>
                  
                  <button
                    on:click={() => viewReceipt(order)}
                    class="text-xs bg-green-600 text-white px-3 py-1 rounded-full hover:bg-green-700 transition-colors"
                  >
                    View Receipt
                  </button>
                </div>
              </div>
            </div>
          {/each}
        </div>
        
        <!-- Pagination -->
        {#if totalPages > 1}
          <div class="flex justify-center items-center gap-2 mt-6 pb-6">
            <button
              on:click={() => goToPage(currentPage - 1)}
              disabled={currentPage === 1}
              class="px-3 py-1 rounded-md border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            
            {#each Array(totalPages).fill(0).map((_, i) => i + 1) as pageNum}
              {#if pageNum === 1 || pageNum === totalPages || (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)}
                <button
                  on:click={() => goToPage(pageNum)}
                  class="px-3 py-1 rounded-md text-sm font-medium {currentPage === pageNum ? 'bg-green-600 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}"
                >
                  {pageNum}
                </button>
              {:else if pageNum === currentPage - 2 || pageNum === currentPage + 2}
                <span class="px-2 text-gray-500">...</span>
              {/if}
            {/each}
            
            <button
              on:click={() => goToPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              class="px-3 py-1 rounded-md border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        {/if}
      {:else}
        <div class="bg-white rounded-xl shadow-sm p-8 text-center border border-gray-100">
          <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <h3 class="mt-4 text-lg font-medium text-gray-900">No orders found</h3>
          <p class="mt-2 text-gray-500">Try adjusting your filters or search query</p>
          <button 
            on:click={resetFilters}
            class="mt-6 inline-block rounded-lg bg-green-600 px-4 py-2 text-white font-medium hover:bg-green-700"
          >
            Reset Filters
          </button>
        </div>
      {/if}
    </div>
  {/if}
</div>



