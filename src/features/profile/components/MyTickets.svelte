src\features\profile\components\MyTickets.svelte:
<script lang="ts">
  import { onMount } from 'svelte';
  import { collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { generateQRCode } from '$features/shared/services/qrService'; 
  import { uploadTicketQRToStorage } from '$lib/utils';
  
  type TicketOrder = {
    id: string;
    amount: number;
    billplzId: string;
    billplzUrl: string;
    createdAt: string;
    description: string;
    email: string;
    event: string;
    name: string;
    status: string;
    ticketDetails: { name: string; price: string; quantity: number }[];
    userId: string;
    eventId?: string;
    qrCodeUrl?: string;
  };

  let orders: TicketOrder[] = [];
  let displayedOrders: TicketOrder[] = [];
  let loading = true;
  let error: string | null = null;
  let userId = '';
  let searchQuery = '';
  let selectedStatusFilter = 'All';
  
  let selectedSortOrder: 'Newest' | 'Oldest' = 'Newest';
  let selectedTimeRange: 'All' | '1' | '2' | '3' = 'All';
  let pendingSortOrder: 'Newest' | 'Oldest' = 'Newest';
  let pendingTimeRange: 'All' | '1' | '2' | '3' = 'All';
  
  let showDateFilterPopup = false;
  let isNavigating = false;
  let isReloading = false;
  let isBackNavigating = false;
  
  let currentPage = 1;
  let itemsPerPage = 5;
  let totalPages = 1;
  let paginatedOrders: TicketOrder[] = [];
  
  let currentQRCode: string | null = null;
  let generatingQR = false;
  let qrError: string | null = null;

  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userId = pathParts[2];
      }
    }
  }

  onMount(async () => {
    try {
      if (!userId) return;
      
      const ticketOrdersQuery = query(
        collection(db, 'payments'),
        where('userId', '==', userId)
      );
      
      const ticketOrdersSnapshot = await getDocs(ticketOrdersQuery);
      orders = ticketOrdersSnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          amount: data.amount || 0,
          billplzId: data.billplzId || '',
          billplzUrl: data.billplzUrl || '',
          createdAt: data.createdAt || '',
          description: data.description || '',
          email: data.email || '',
          event: data.event || '',
          name: data.name || '',
          status: data.status || '',
          ticketDetails: data.ticketDetails || [],
          userId: data.userId || '',
          eventId: data.eventId,
          qrCodeUrl: data.qrCodeUrl
        } as TicketOrder;
      });
      
      displayedOrders = [...orders];
      
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load tickets';
    } finally {
      loading = false;
    }
  });

  async function handleGenerateQR(order: TicketOrder) {
    try {
      generatingQR = true;
      qrError = null;
      const ticketData = {
        paymentId: order.id,
        userId: order.userId,
        eventName: order.event,
        status: order.status,
        amount: order.amount,
        billplzId: order.billplzId,
        billplzUrl: order.billplzUrl,
        email: order.email,
        name: order.name,
        description: order.description,
        createdAt: order.createdAt,
        purchaseDate: order.createdAt
      };
      currentQRCode = await generateQRCode(ticketData);
      const qrCodeUrl = await uploadTicketQRToStorage(currentQRCode, order.id);
      const paymentRef = doc(db, 'payments', order.id);
      await updateDoc(paymentRef, {
        qrCodeUrl: qrCodeUrl,
        status: 'completed',
        qrGeneratedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      order.status = 'completed';
      order.qrCodeUrl = qrCodeUrl;
    } catch (err) {
      console.error('Failed to generate QR:', err);
      qrError = err instanceof Error ? err.message : 'Failed to generate QR code';
    } finally {
      generatingQR = false;
    }
  }

  function formatDate(dateStr: string): string {
    if (!dateStr) return 'Invalid date';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Invalid date';
    }
  }

  function getCutoffDate(months: number): Date {
    const date = new Date();
    date.setMonth(date.getMonth() - months);
    return date;
  }

  function updatePagination() {
    totalPages = Math.ceil(displayedOrders.length / itemsPerPage);
    if (currentPage > totalPages) currentPage = totalPages || 1;
    
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    paginatedOrders = displayedOrders.slice(startIndex, endIndex);
  }
  
  function goToPage(page: number) {
    if (page >= 1 && page <= totalPages) {
      currentPage = page;
      updatePagination();
    }
  }

  function applyDateFilter() {
    selectedSortOrder = pendingSortOrder;
    selectedTimeRange = pendingTimeRange;
    showDateFilterPopup = false;
  }

  function resetFilters() {
    selectedStatusFilter = 'All';
    selectedSortOrder = 'Newest';
    selectedTimeRange = 'All';
    pendingSortOrder = selectedSortOrder;
    pendingTimeRange = selectedTimeRange;
    searchQuery = '';
  }

  $: {
    if (orders.length >= 0) {
      let filteredOrders = [...orders];
      
      if (selectedStatusFilter === 'Paid') {
        filteredOrders = filteredOrders.filter(order => order.status === 'paid');
      } 
      else if (selectedStatusFilter === 'Completed') {
        filteredOrders = filteredOrders.filter(order => order.status === 'completed');
      }
      
      if (selectedTimeRange === '1') {
        const cutoff = getCutoffDate(1);
        filteredOrders = filteredOrders.filter(order => {
          if (!order.createdAt) return false;
          return new Date(order.createdAt) >= cutoff;
        });
      } 
      else if (selectedTimeRange === '2') {
        const cutoff = getCutoffDate(2);
        filteredOrders = filteredOrders.filter(order => {
          if (!order.createdAt) return false;
          return new Date(order.createdAt) >= cutoff;
        });
      } 
      else if (selectedTimeRange === '3') {
        const cutoff = getCutoffDate(3);
        filteredOrders = filteredOrders.filter(order => {
          if (!order.createdAt) return false;
          return new Date(order.createdAt) >= cutoff;
        });
      }
      
      if (selectedSortOrder === 'Newest') {
        filteredOrders.sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        });
      } 
      else if (selectedSortOrder === 'Oldest') {
        filteredOrders.sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateA - dateB;
        });
      }
      
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        filteredOrders = filteredOrders.filter(order => 
          (order.event?.toLowerCase() || '').includes(query) ||
          (order.billplzId?.toLowerCase() || '').includes(query) ||
          (order.name?.toLowerCase() || '').includes(query)
        );
      }
      
      displayedOrders = filteredOrders;
      updatePagination();
    }
  }
  
  $: if (displayedOrders) {
    totalPages = Math.ceil(displayedOrders.length / itemsPerPage);
    if (currentPage > totalPages) currentPage = totalPages || 1;
    
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    paginatedOrders = displayedOrders.slice(startIndex, endIndex);
  }
</script>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-14">
  {#if loading}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <!-- Header -->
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
      <h1 class="text-3xl md:text-4xl font-black text-neutral-900">My Tickets</h1>
    </div>

    <div class="flex justify-center items-center h-64">
        <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-500"></div>
      </div>
    </div>
  {:else if error}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex items-center justify-center relative mb-6">
        <button
          on:click={async () => {
            try {
              isBackNavigating = true;
              await goto(`/user-dashboard/${userId}/profile`);
            } finally {
              isBackNavigating = false;
            }
          }}
          disabled={isBackNavigating}
          class="absolute left-0 p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Back to Profile"
        >
          {#if isBackNavigating}
            <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 718-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        <h1 class="text-3xl md:text-4xl font-black text-neutral-900">My Tickets</h1>
      </div>
      <div class="text-center">
        <p class="text-red-500 mb-4">{error}</p>
        <button 
          on:click={() => {
            isReloading = true;
            window.location.reload();
          }}
          disabled={isReloading}
          class="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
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
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex items-center justify-center relative mb-6">
        <button
          on:click={async () => {
            try {
              isBackNavigating = true;
              await goto(`/user-dashboard/${userId}/profile`);
            } finally {
              isBackNavigating = false;
            }
          }}
          disabled={isBackNavigating}
          class="absolute left-0 p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Back to Profile"
        >
          {#if isBackNavigating}
            <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 718-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        <h1 class="text-3xl md:text-4xl font-black text-neutral-900">My Tickets</h1>
      </div>
      {#if currentQRCode}
        <div 
          class="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4" 
          on:click|self={() => currentQRCode = null}
          on:keydown={(e) => { if (e.key === 'Escape') currentQRCode = null; }}
          role="dialog"
          tabindex="0"
          aria-modal="true"
          aria-labelledby="qr-code-title"
        >
          <div class="bg-white p-6 rounded-xl shadow-xl w-full max-w-md">
            <div class="flex justify-between items-center mb-4">
              <h3 id="qr-code-title" class="text-xl font-semibold text-gray-800">Your Ticket QR Code</h3>
              <button 
                class="text-gray-500 hover:text-gray-700 p-1 rounded-full hover:bg-gray-100 transition"
                on:click={() => currentQRCode = null}
                aria-label="Close QR code"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div class="text-center">
              <img 
                src={currentQRCode} 
                alt="Ticket QR Code" 
                class="mx-auto w-64 h-64 border-4 border-green-500 rounded-lg"
              />
              <p class="mt-4 text-sm text-gray-600">Show this QR code at the event entrance for scanning</p>
              <p class="mt-2 text-xs text-gray-500">This QR code will expire in 5 minutes</p>
            </div>

            <div class="flex justify-center mt-6">
              <button 
                class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 transition"
                on:click={() => currentQRCode = null}
                aria-label="Close QR code"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      {/if}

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
            placeholder="Search by event, order ID, or name" 
            class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>

        <!-- Filter Row -->
        <div class="flex flex-col sm:flex-row gap-3">
          <!-- Status Filter -->
          <div class="flex-1">
            <div class="inline-flex rounded-md shadow-sm w-full" role="group">
              <button
                on:click={() => { selectedStatusFilter = 'All'; }}
                class={`px-4 py-2 text-sm font-medium rounded-l-lg border focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'All' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                All
              </button>
              <button
                on:click={() => { selectedStatusFilter = 'Paid'; }}
                class={`px-4 py-2 text-sm font-medium border-t border-b focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'Paid' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
              >
                Paid
              </button>
              <button
                on:click={() => { selectedStatusFilter = 'Completed'; }}
                class={`px-4 py-2 text-sm font-medium rounded-r-lg border focus:z-10 focus:outline-none focus:ring-2 focus:ring-green-500 ${selectedStatusFilter === 'Completed' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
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
      {#if paginatedOrders.length > 0}
        <div class="space-y-4">
          {#each paginatedOrders as order (order.id)}
            <div class="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100">
              <div class="p-4 border-b border-gray-100">
                <div class="flex items-center justify-between">
                  <div>
                    <h3 class="font-medium text-gray-900">{order.event || 'Unnamed Event'}</h3>
                    <p class="text-sm text-gray-500">Order #{order.billplzId ? order.billplzId.slice(0, 8) : 'N/A'}</p>
                  </div>
                  <span class={`px-2.5 py-0.5 text-xs font-medium rounded-full ${
                    order.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                    order.status === 'completed' ? 'bg-green-100 text-green-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {order.status ? (order.status.charAt(0).toUpperCase() + order.status.slice(1)) : 'Unknown'}
                  </span>
                </div>
              </div>

              <div class="p-4">
                <div class="flex justify-between items-start mb-3">
                  <div>
                    <p class="text-sm text-gray-500">{formatDate(order.createdAt)}</p>
                    <p class="text-sm text-gray-500">{order.name || 'No name'}</p>
                  </div>
                  <div class="text-right">
                    <p class="font-medium text-gray-900">RM {order.amount?.toFixed(2) || '0.00'}</p>
                  </div>
                </div>

                <div class="mb-3">
                  {#each order.ticketDetails || [] as ticket}
                    <div class="text-sm text-gray-700 py-1 border-b border-gray-100 last:border-b-0">
                      <p>{ticket.quantity}x {ticket.name} - {ticket.price}</p>
                    </div>
                  {/each}
                </div>

                <div class="flex gap-3">
                  <button
                    on:click={() => goto(`/user-dashboard/${userId}/profile/orders/tickets/${order.id}/receipt`)}
                    class="flex-1 py-2 border border-gray-300 rounded-lg text-sm font-medium text-center text-gray-700 hover:bg-gray-50"
                  >
                    View Receipt
                  </button>
                  
                  {#if order.status === 'pending'}
                    <button
                      on:click={() => handleGenerateQR(order)}
                      disabled={generatingQR}
                      class="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {generatingQR ? 'Generating...' : 'Generate QR'}
                    </button>
                  {/if}
                </div>

                {#if qrError && generatingQR}
                  <div class="mt-3 p-2 bg-red-50 border border-red-200 rounded-lg">
                    <p class="text-sm text-red-600">{qrError}</p>
                  </div>
                {/if}

                <!-- View Ticket button -->
                <button 
                  on:click={async () => {
                    try {
                      isNavigating = true;
                      await goto(`/user-dashboard/${userId}/profile/tickets/${order.id}`);
                    } finally {
                      isNavigating = false;
                    }
                  }}
                  disabled={isNavigating}
                  class="block w-full py-2 border border-gray-300 rounded-lg text-sm font-medium text-center text-gray-700 hover:bg-gray-50 mt-2 disabled:opacity-50"
                >
                  {#if isNavigating}
                    <svg class="animate-spin h-4 w-4 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span class="ml-1">Loading...</span>
                  {:else}
                    View Ticket
                  {/if}
                </button>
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
                  class="px-3 py-1 rounded-md text-sm font-medium {currentPage === pageNum ? 'bg-blue-600 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}"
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
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
          </svg>
          <h3 class="mt-4 text-lg font-medium text-gray-900">No tickets found</h3>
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


