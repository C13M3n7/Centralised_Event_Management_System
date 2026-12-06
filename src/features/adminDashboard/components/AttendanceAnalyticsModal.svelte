<!-- AttendanceAnalyticsModal.svelte -->
<script>
  import { onMount } from 'svelte';
  import { 
    getFirestore, 
    collection, 
    getDocs,
    query,
    where,
    orderBy 
  } from 'firebase/firestore';

  export let selectedEventId = null;
  export let events = [];
  export let onClose = () => {};

  let attendanceData = null;
  let completedTickets = [];
  let isLoading = true;
  let searchQuery = '';
  let statusFilter = 'all';
  let dateFilter = 'all';
  let currentPage = 1;
  const itemsPerPage = 10;

  $: selectedEvent = events.find(e => e.id === selectedEventId);
  $: filteredTickets = filterTickets(completedTickets, searchQuery, statusFilter, dateFilter);
  $: totalPages = Math.ceil(filteredTickets.length / itemsPerPage);
  $: paginatedTickets = filteredTickets.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  $: startIndex = filteredTickets.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0;
  $: endIndex = Math.min(currentPage * itemsPerPage, filteredTickets.length);

  async function fetchAttendanceDetails() {
    if (!selectedEventId) return;
    
    try {
      isLoading = true;
      const db = getFirestore();
      const paymentsRef = collection(db, 'payments');
      const paymentsSnapshot = await getDocs(paymentsRef);

      let ticketsPurchased = 0;
      let ticketsCompleted = 0;
      const completed = [];

      paymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        
        // Match by eventId or event name
        let isMatch = payment.eventId === selectedEventId;
        if (!isMatch && payment.event && selectedEvent) {
          isMatch = payment.event === selectedEvent.name || payment.event === selectedEvent.firestoreData?.title;
        }

        if (isMatch && (payment.status === 'paid' || payment.status === 'free' || payment.status === 'completed')) {
          const ticketQuantity = calculateTicketQuantity(payment);
          ticketsPurchased += ticketQuantity;
          
          if (payment.status === 'completed') {
            ticketsCompleted += ticketQuantity;
            completed.push({
              id: doc.id,
              ...payment,
              ticketQuantity
            });
          }
        }
      });

      // Sort completed tickets by most recent (use completedAt if available)
      completed.sort((a, b) => {
        const dateA = new Date(a.completedAt || a.qrGeneratedAt || a.createdAt);
        const dateB = new Date(b.completedAt || b.qrGeneratedAt || b.createdAt);
        return dateB - dateA;
      });

      attendanceData = {
        ticketsPurchased,
        ticketsCompleted,
        attendanceRate: ticketsPurchased > 0 ? Math.round((ticketsCompleted / ticketsPurchased) * 100) : 0
      };

      completedTickets = completed;
      isLoading = false;
    } catch (error) {
      console.error('Error fetching attendance details:', error);
      isLoading = false;
    }
  }

  function calculateTicketQuantity(payment) {
    let quantity = 0;
    if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
      quantity = payment.ticketDetails.reduce((sum, ticket) => sum + (ticket.quantity || 0), 0);
    }
    if (quantity === 0 && payment.quantity) {
      quantity = payment.quantity;
    }
    return quantity > 0 ? quantity : 1;
  }

  function filterTickets(tickets, search, status, date) {
    let filtered = [...tickets];

    // Search filter
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(ticket =>
        ticket.name?.toLowerCase().includes(searchLower) ||
        ticket.email?.toLowerCase().includes(searchLower) ||
        ticket.description?.toLowerCase().includes(searchLower)
      );
    }

    // Date filter
    if (date !== 'all') {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      
      filtered = filtered.filter(ticket => {
        const ticketDate = new Date(ticket.completedAt || ticket.qrGeneratedAt || ticket.createdAt);
        const ticketDay = new Date(ticketDate.getFullYear(), ticketDate.getMonth(), ticketDate.getDate());
        
        switch (date) {
          case 'today':
            return ticketDay.getTime() === today.getTime();
          case 'yesterday':
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            return ticketDay.getTime() === yesterday.getTime();
          case 'last7days':
            const week = new Date(today);
            week.setDate(week.getDate() - 7);
            return ticketDate >= week;
          case 'last30days':
            const month = new Date(today);
            month.setDate(month.getDate() - 30);
            return ticketDate >= month;
          default:
            return true;
        }
      });
    }

    return filtered;
  }

  function clearFilters() {
    searchQuery = '';
    statusFilter = 'all';
    dateFilter = 'all';
    currentPage = 1;
  }

  function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-MY', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount || 0);
  }

  onMount(() => {
    fetchAttendanceDetails();
  });

  $: if (selectedEventId) {
    fetchAttendanceDetails();
  }
</script>

<div 
  class="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center p-4"
  on:click={onClose}
  role="button"
  tabindex="0"
  on:keydown={(e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }}
  aria-label="Close modal"
>
  <div 
    class="bg-white rounded-xl shadow-2xl w-full max-w-6xl max-h-[95vh] overflow-hidden flex flex-col"
    on:click|stopPropagation
    role="none"
  >
    <!-- Modal Header -->
    <div class="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-green-50">
      <div class="flex items-center space-x-4">
        <div class="p-2 bg-blue-100 rounded-lg">
          <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </div>
        <div>
          <h3 class="text-2xl font-bold text-gray-900">Attendance Analytics</h3>
          <p class="text-gray-600">{selectedEvent?.name || 'Event Details'}</p>
        </div>
      </div>
      <button
        on:click={onClose}
        class="p-2 rounded-lg hover:bg-gray-100 transition-colors"
        aria-label="Close"
      >
        <svg class="w-6 h-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Modal Content -->
    <div class="flex-1 overflow-y-auto p-6">
      {#if isLoading}
        <div class="flex items-center justify-center h-64">
          <div class="text-center">
            <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p class="text-gray-600">Loading attendance data...</p>
          </div>
        </div>
      {:else if attendanceData}
        <!-- Summary Stats -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div class="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-6">
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm font-medium text-blue-600">Tickets Purchased</p>
                <p class="text-3xl font-bold text-blue-900 mt-2">{attendanceData.ticketsPurchased}</p>
              </div>
              <div class="p-3 bg-blue-200 rounded-lg">
                <svg class="w-8 h-8 text-blue-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                </svg>
              </div>
            </div>
          </div>

          <div class="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-6">
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm font-medium text-green-600">Tickets Attended</p>
                <p class="text-3xl font-bold text-green-900 mt-2">{attendanceData.ticketsCompleted}</p>
              </div>
              <div class="p-3 bg-green-200 rounded-lg">
                <svg class="w-8 h-8 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
          </div>

          <div class="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-6">
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm font-medium text-purple-600">Attendance Rate</p>
                <p class="text-3xl font-bold text-purple-900 mt-2">{attendanceData.attendanceRate}%</p>
              </div>
              <div class="p-3 bg-purple-200 rounded-lg">
                <svg class="w-8 h-8 text-purple-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        <!-- Bar Chart Comparison -->
        <div class="bg-white rounded-lg border border-gray-200 p-6 mb-8">
          <h4 class="text-lg font-semibold text-gray-900 mb-4">Ticket Comparison</h4>
          <div class="space-y-6">
            <!-- Purchased Bar -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-medium text-gray-700">Tickets Purchased</span>
                <span class="text-sm font-bold text-blue-600">{attendanceData.ticketsPurchased}</span>
              </div>
              <div class="w-full bg-gray-200 rounded-full h-8">
                <div 
                  class="bg-blue-500 h-8 rounded-full transition-all duration-500 flex items-center justify-end pr-3"
                  style="width: 100%"
                >
                  <span class="text-xs font-semibold text-white">100%</span>
                </div>
              </div>
            </div>

            <!-- Attended Bar -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-medium text-gray-700">Tickets Attended</span>
                <span class="text-sm font-bold text-green-600">{attendanceData.ticketsCompleted}</span>
              </div>
              <div class="w-full bg-gray-200 rounded-full h-8">
                <div 
                  class="bg-green-500 h-8 rounded-full transition-all duration-500 flex items-center justify-end pr-3"
                  style="width: {attendanceData.attendanceRate}%"
                >
                  <span class="text-xs font-semibold text-white">{attendanceData.attendanceRate}%</span>
                </div>
              </div>
            </div>

            <!-- No-Shows Bar -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-medium text-gray-700">No-Shows</span>
                <span class="text-sm font-bold text-red-600">{attendanceData.ticketsPurchased - attendanceData.ticketsCompleted}</span>
              </div>
              <div class="w-full bg-gray-200 rounded-full h-8">
                <div 
                  class="bg-red-400 h-8 rounded-full transition-all duration-500 flex items-center justify-end pr-3"
                  style="width: {100 - attendanceData.attendanceRate}%"
                >
                  <span class="text-xs font-semibold text-white">{100 - attendanceData.attendanceRate}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Completed Tickets History -->
        <div class="bg-white rounded-lg border border-gray-200 p-6">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between mb-4">
            <div class="mb-4 lg:mb-0">
              <h4 class="text-lg font-semibold text-gray-900">Completed Tickets History</h4>
              <p class="text-sm text-gray-500">
                Showing {startIndex} to {endIndex} of {filteredTickets.length} completed tickets
                {#if searchQuery || dateFilter !== 'all'}
                  <span class="text-blue-600">(filtered)</span>
                {/if}
              </p>
            </div>
            <span class="text-sm text-gray-500">Sorted by most recent</span>
          </div>

          <!-- Search and Filter Bar -->
          <div class="bg-gray-50 rounded-lg p-4 mb-6">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Search Input -->
              <div>
                <label for="search" class="block text-sm font-medium text-gray-700 mb-1">Search</label>
                <div class="relative">
                  <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <input
                    id="search"
                    type="text"
                    bind:value={searchQuery}
                    placeholder="Search by name, email..."
                    class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  />
                </div>
              </div>

              <!-- Date Filter -->
              <div>
                <label for="date-filter" class="block text-sm font-medium text-gray-700 mb-1">Date Range</label>
                <select
                  id="date-filter"
                  bind:value={dateFilter}
                  class="block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="last7days">Last 7 Days</option>
                  <option value="last30days">Last 30 Days</option>
                </select>
              </div>
            </div>

            <!-- Clear Filters Button -->
            {#if searchQuery || dateFilter !== 'all'}
              <div class="mt-3 flex justify-end">
                <button
                  on:click={clearFilters}
                  class="inline-flex items-center px-3 py-1.5 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  Clear Filters
                </button>
              </div>
            {/if}
          </div>

          <!-- Tickets Table -->
          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer</th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tickets</th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Completed Date</th>
                </tr>
              </thead>
              <tbody class="bg-white divide-y divide-gray-200">
                {#if paginatedTickets.length === 0}
                  <tr>
                    <td colspan="5" class="px-6 py-12 text-center">
                      <div class="flex flex-col items-center">
                        <svg class="w-12 h-12 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <p class="text-gray-500">No completed tickets found</p>
                      </div>
                    </td>
                  </tr>
                {:else}
                  {#each paginatedTickets as ticket}
                    <tr class="hover:bg-gray-50">
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm font-medium text-gray-900">{ticket.name || 'N/A'}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm text-gray-500">{ticket.email || 'N/A'}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm text-gray-900">{ticket.ticketQuantity}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm font-semibold text-gray-900">{formatCurrency(ticket.amount)}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm text-gray-500">{formatDate(ticket.completedAt || ticket.qrGeneratedAt || ticket.createdAt)}</div>
                      </td>
                    </tr>
                  {/each}
                {/if}
              </tbody>
            </table>
          </div>

          <!-- Pagination -->
          {#if totalPages > 1}
            <div class="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-3 sm:px-6 mt-4">
              <div class="flex flex-1 justify-between sm:hidden">
                <button
                  on:click={() => currentPage = Math.max(1, currentPage - 1)}
                  disabled={currentPage === 1}
                  class="relative inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
                  disabled={currentPage === totalPages}
                  class="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
              <div class="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                <div>
                  <p class="text-sm text-gray-700">
                    Page <span class="font-medium">{currentPage}</span> of <span class="font-medium">{totalPages}</span>
                  </p>
                </div>
                <div>
                  <nav class="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                    <button
                      on:click={() => currentPage = Math.max(1, currentPage - 1)}
                      disabled={currentPage === 1}
                      class="relative inline-flex items-center rounded-l-md px-2 py-2 text-gray-400 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span class="sr-only">Previous</span>
                      <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z" clip-rule="evenodd" />
                      </svg>
                    </button>
                    {#each Array(totalPages) as _, i}
                      <button
                        on:click={() => currentPage = i + 1}
                        class="relative inline-flex items-center px-4 py-2 text-sm font-semibold {currentPage === i + 1 ? 'z-10 bg-blue-600 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600' : 'text-gray-900 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 focus:z-20 focus:outline-offset-0'}"
                      >
                        {i + 1}
                      </button>
                    {/each}
                    <button
                      on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
                      disabled={currentPage === totalPages}
                      class="relative inline-flex items-center rounded-r-md px-2 py-2 text-gray-400 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span class="sr-only">Next</span>
                      <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clip-rule="evenodd" />
                      </svg>
                    </button>
                  </nav>
                </div>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>
