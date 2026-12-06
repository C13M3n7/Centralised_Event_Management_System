<!-- src/features/adminDashboard/components/ConcertAnalytics.svelte -->
<script>
  import { onMount } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import { colors } from '$features/shared/utils/chartStyles';
  
  export let payments;
  export let eventData;
  export let onExportCSV;

  let ticketChart;
  let ticketCanvas;
  
  // Search and filter state
  let searchQuery = '';
  let statusFilter = 'all';
  let dateFilter = 'all';
  
  // Pagination state
  let currentPage = 1;
  const pageSize = 20; // Number of items per page
  
  // Calculate metrics
  const totalRevenue = payments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
  const totalTickets = payments.reduce((sum, payment) => {
    if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
      return sum + payment.ticketDetails.reduce((ticketSum, ticket) => ticketSum + (ticket.quantity || 1), 0);
    }
    return sum + 1;
  }, 0);
  
  // Process ticket category data for pie chart - COUNTING TICKETS, NOT REVENUE
  const ticketCategories = {};
  payments.forEach(payment => {
    if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
      payment.ticketDetails.forEach(ticket => {
        const category = ticket.name || 'Unknown Category';
        const quantity = ticket.quantity || 1;
        
        if (!ticketCategories[category]) {
          ticketCategories[category] = { 
            quantity: 0, 
            revenue: 0,
            // Store price for average calculation if needed
            price: parseFloat(ticket.price?.replace('RM ', '') || payment.amount || 0)
          };
        }
        ticketCategories[category].quantity += quantity;
        ticketCategories[category].revenue += (parseFloat(ticket.price?.replace('RM ', '') || payment.amount || 0) * quantity);
      });
    } else {
      const category = 'General Admission';
      if (!ticketCategories[category]) {
        ticketCategories[category] = { 
          quantity: 0, 
          revenue: 0,
          price: payment.amount || 0
        };
      }
      ticketCategories[category].quantity += 1;
      ticketCategories[category].revenue += payment.amount || 0;
    }
  });

  // Sort payments by most recent first
  const sortedPayments = [...payments].sort((a, b) => {
    const dateA = new Date(a.createdAt);
    const dateB = new Date(b.createdAt);
    return dateB - dateA;
  });

  // Filter and search payments
  $: filteredPayments = sortedPayments.filter(payment => {
    // Search filter
    const matchesSearch = searchQuery === '' || 
      (payment.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       payment.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       getTicketSummary(payment).toLowerCase().includes(searchQuery.toLowerCase()));
    
    // Status filter
    const matchesStatus = statusFilter === 'all' || payment.status === statusFilter;
    
    // Date filter
    let matchesDate = true;
    if (dateFilter !== 'all') {
      const paymentDate = new Date(payment.createdAt);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const lastWeek = new Date(today);
      lastWeek.setDate(lastWeek.getDate() - 7);
      const lastMonth = new Date(today);
      lastMonth.setMonth(lastMonth.getMonth() - 1);
      
      switch (dateFilter) {
        case 'today':
          matchesDate = paymentDate.toDateString() === today.toDateString();
          break;
        case 'yesterday':
          matchesDate = paymentDate.toDateString() === yesterday.toDateString();
          break;
        case 'last7days':
          matchesDate = paymentDate >= lastWeek;
          break;
        case 'last30days':
          matchesDate = paymentDate >= lastMonth;
          break;
      }
    }
    
    return matchesSearch && matchesStatus && matchesDate;
  });

  // Pagination calculations
  $: totalPages = Math.ceil(filteredPayments.length / pageSize);
  $: displayedPayments = filteredPayments.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );
  $: startIndex = (currentPage - 1) * pageSize + 1;
  $: endIndex = Math.min(currentPage * pageSize, filteredPayments.length);
  $: totalFilteredItems = filteredPayments.length;

  // Get unique statuses for filter dropdown
  $: uniqueStatuses = [...new Set(sortedPayments.map(payment => payment.status || 'paid'))];

  // Format date for display
  function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-MY', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Format currency
  function formatCurrency(amount) {
    return `RM${amount.toFixed(2)}`;
  }

  // Get ticket details summary
  function getTicketSummary(payment) {
    if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
      return payment.ticketDetails.map(ticket => 
        `${ticket.quantity}x ${ticket.name} (${ticket.price})`
      ).join(', ');
    }
    return '1x General Admission';
  }

  // Pagination functions
  function goToPage(page) {
    currentPage = page;
  }

  function nextPage() {
    if (currentPage < totalPages) {
      currentPage++;
    }
  }

  function previousPage() {
    if (currentPage > 1) {
      currentPage--;
    }
  }

  // Clear all filters and reset pagination
  function clearFilters() {
    searchQuery = '';
    statusFilter = 'all';
    dateFilter = 'all';
    currentPage = 1;
  }

  // Reset pagination when filters change
  $: {
    if (filteredPayments.length > 0) {
      // If current page would be empty after filtering, go to last page
      if (currentPage > totalPages && totalPages > 0) {
        currentPage = totalPages;
      }
    } else {
      currentPage = 1;
    }
  }

  onMount(() => {
    Chart.register(...registerables);
    renderTicketChart();
    
    return () => {
      if (ticketChart) ticketChart.destroy();
    };
  });

  function renderTicketChart() {
    if (!ticketCanvas) return;
    
    const categories = Object.keys(ticketCategories);
    // Use quantity (number of tickets) instead of revenue for the chart data
    const ticketCountData = categories.map(category => ticketCategories[category].quantity);

    if (ticketChart) ticketChart.destroy();

    ticketChart = new Chart(ticketCanvas, {
      type: 'pie',
      data: {
        labels: categories,
        datasets: [{
          label: 'Tickets Sold',
          data: ticketCountData,
          backgroundColor: [
            colors.primary,
            colors.secondary,
            '#FF6B6B',
            '#4ECDC4',
            '#45B7D1',
            '#96CEB4',
            '#FFEAA7'
          ],
          borderColor: '#ffffff',
          borderWidth: 2,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: 'right'
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                const category = categories[context.dataIndex];
                const quantity = ticketCategories[category].quantity;
                const percentage = ((quantity / totalTickets) * 100).toFixed(1);
                const revenue = ticketCategories[category].revenue;
                return `${category}: ${quantity} tickets (${percentage}%) - RM${revenue.toFixed(2)}`;
              }
            }
          },
          title: {
            display: true,
            text: 'Tickets Sold by Category'
          }
        }
      }
    });
  }
</script>

<div class="concert-analytics">
  <!-- Header with Export Button -->
  <div class="bg-white rounded-lg shadow p-6 mb-6">
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-xl font-semibold text-gray-900">Concert Ticket Analytics</h3>
        <p class="text-gray-600">Ticket sales data for {eventData.name}</p>
      </div>
      <div class="flex items-center space-x-4">
        <div class="text-right">
          <p class="text-sm text-gray-500">Total Payments: {payments.length}</p>
          <p class="text-sm text-gray-500">Total Tickets: {totalTickets}</p>
        </div>
        {#if onExportCSV}
          <button
            on:click={onExportCSV}
            class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 flex items-center space-x-2"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Export CSV</span>
          </button>
        {/if}
      </div>
    </div>
  </div>

  <!-- Key Metrics -->
  <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
    <div class="bg-white rounded-lg shadow p-4">
      <p class="text-sm text-gray-500">Total Revenue</p>
      <p class="text-2xl font-bold text-gray-900">{formatCurrency(totalRevenue)}</p>
    </div>
    <div class="bg-white rounded-lg shadow p-4">
      <p class="text-sm text-gray-500">Total Tickets Sold</p>
      <p class="text-2xl font-bold text-gray-900">{totalTickets}</p>
    </div>
    <div class="bg-white rounded-lg shadow p-4">
      <p class="text-sm text-gray-500">Ticket Categories</p>
      <p class="text-2xl font-bold text-gray-900">{Object.keys(ticketCategories).length}</p>
    </div>
  </div>

  <!-- Charts -->
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
    <!-- Tickets Sold Distribution Chart -->
    <div class="bg-white rounded-lg shadow p-6">
      <h4 class="text-lg font-medium mb-4">Tickets Sold by Category</h4>
      <div class="h-80">
        <canvas bind:this={ticketCanvas}></canvas>
      </div>
    </div>

    <!-- Quick Stats -->
    <div class="bg-white rounded-lg shadow p-6">
      <h4 class="text-lg font-medium mb-4">Sales Summary</h4>
      <div class="space-y-4">
        <div class="flex justify-between items-center py-2 border-b border-gray-200">
          <span class="text-sm font-medium text-gray-600">Total Transactions</span>
          <span class="text-sm text-gray-900">{payments.length}</span>
        </div>
        <div class="flex justify-between items-center py-2 border-b border-gray-200">
          <span class="text-sm font-medium text-gray-600">Total Revenue</span>
          <span class="text-sm text-gray-900">{formatCurrency(totalRevenue)}</span>
        </div>
        <div class="flex justify-between items-center py-2 border-b border-gray-200">
          <span class="text-sm font-medium text-gray-600">Total Tickets</span>
          <span class="text-sm text-gray-900">{totalTickets}</span>
        </div>
        <div class="flex justify-between items-center py-2 border-b border-gray-200">
          <span class="text-sm font-medium text-gray-600">Categories</span>
          <span class="text-sm text-gray-900">{Object.keys(ticketCategories).length}</span>
        </div>
        <!-- Add average tickets per transaction -->
        <div class="flex justify-between items-center py-2 border-b border-gray-200">
          <span class="text-sm font-medium text-gray-600">Avg. Tickets/Transaction</span>
          <span class="text-sm text-gray-900">{(totalTickets / payments.length).toFixed(1)}</span>
        </div>
        <div class="flex justify-between items-center py-2">
          <span class="text-sm font-medium text-gray-600">Payment Method</span>
          <span class="text-sm text-gray-900">Billplz</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Ticket Purchase History -->
  <div class="bg-white rounded-lg shadow p-6">
    <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between mb-4">
      <div class="mb-4 lg:mb-0">
        <h4 class="text-lg font-medium">Ticket Purchase History</h4>
        <p class="text-sm text-gray-500">
          Showing {startIndex} to {endIndex} of {totalFilteredItems} payments
          {#if searchQuery || statusFilter !== 'all' || dateFilter !== 'all'}
            <span class="text-blue-600">(filtered)</span>
          {/if}
        </p>
      </div>
      <span class="text-sm text-gray-500">Sorted by most recent</span>
    </div>

    <!-- Search and Filter Bar -->
    <div class="bg-gray-50 rounded-lg p-4 mb-6">
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        <!-- Search Input -->
        <div class="md:col-span-2">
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
              placeholder="Search by name, email, or tickets..."
              class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>
        </div>

        <!-- Status Filter -->
        <div>
          <label for="status-filter" class="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            id="status-filter"
            bind:value={statusFilter}
            class="block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            <option value="all">All Statuses</option>
            {#each uniqueStatuses as status}
              <option value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>
            {/each}
          </select>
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
      {#if searchQuery || statusFilter !== 'all' || dateFilter !== 'all'}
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
    
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Customer
            </th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Email
            </th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Tickets
            </th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Amount
            </th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Purchase Date
            </th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Status
            </th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          {#each displayedPayments as payment}
            <tr class="hover:bg-gray-50">
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm font-medium text-gray-900">
                  {payment.name || 'N/A'}
                </div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-500">
                  {payment.email || 'N/A'}
                </div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-500">
                  {getTicketSummary(payment)}
                </div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm font-medium text-gray-900">
                  {formatCurrency(payment.amount || 0)}
                </div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-500">
                  {formatDate(payment.createdAt)}
                </div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium 
                  {payment.status === 'paid' ? 'bg-green-100 text-green-800' : 
                   payment.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 
                   payment.status === 'failed' ? 'bg-red-100 text-red-800' : 
                   'bg-gray-100 text-gray-800'} capitalize">
                  {payment.status || 'paid'}
                </span>
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="6" class="px-6 py-8 text-center">
                <div class="text-center py-8">
                  <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h3 class="mt-2 text-sm font-medium text-gray-900">
                    {#if searchQuery || statusFilter !== 'all' || dateFilter !== 'all'}
                      No matching payments found
                    {:else}
                      No purchase history
                    {/if}
                  </h3>
                  <p class="mt-1 text-sm text-gray-500">
                    {#if searchQuery || statusFilter !== 'all' || dateFilter !== 'all'}
                      Try adjusting your search or filters
                    {:else}
                      No ticket purchases have been made for this concert yet.
                    {/if}
                  </p>
                  {#if searchQuery || statusFilter !== 'all' || dateFilter !== 'all'}
                    <button
                      on:click={clearFilters}
                      class="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      Clear Filters
                    </button>
                  {/if}
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    
    <!-- Pagination Controls -->
    {#if totalPages > 1}
      <div class="flex items-center justify-between mt-6 px-4 py-3 bg-white border-t border-gray-200 sm:px-6">
        <!-- Mobile pagination info -->
        <div class="flex justify-between flex-1 sm:hidden">
          <button
            on:click={previousPage}
            disabled={currentPage === 1}
            class="relative inline-flex items-center px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <button
            on:click={nextPage}
            disabled={currentPage === totalPages}
            class="relative inline-flex items-center px-4 py-2 ml-3 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
        
        <!-- Desktop pagination -->
        <div class="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
          <div>
            <p class="text-sm text-gray-700">
              Showing <span class="font-medium">{startIndex}</span> to <span class="font-medium">{endIndex}</span> of{' '}
              <span class="font-medium">{totalFilteredItems}</span> results
            </p>
          </div>
          <div>
            <nav class="inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
              <!-- Previous button -->
              <button
                on:click={previousPage}
                disabled={currentPage === 1}
                class="relative inline-flex items-center px-2 py-2 text-gray-400 rounded-l-md border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span class="sr-only">Previous</span>
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <!-- Page numbers -->
              {#each Array.from({ length: totalPages }, (_, i) => i + 1) as page}
                {#if (
                  page === 1 || 
                  page === totalPages || 
                  (page >= currentPage - 1 && page <= currentPage + 1) ||
                  (currentPage <= 3 && page <= 5) ||
                  (currentPage >= totalPages - 2 && page >= totalPages - 4)
                )}
                  <button
                    on:click={() => goToPage(page)}
                    class="relative inline-flex items-center px-4 py-2 border text-sm font-medium {currentPage === page 
                      ? 'z-10 bg-blue-600 border-blue-600 text-white' 
                      : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'}"
                  >
                    {page}
                  </button>
                {:else if (
                  (page === currentPage - 2 && currentPage > 3) || 
                  (page === currentPage + 2 && currentPage < totalPages - 2)
                )}
                  <span class="relative inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-700">
                    ...
                  </span>
                {/if}
              {/each}

              <!-- Next button -->
              <button
                on:click={nextPage}
                disabled={currentPage === totalPages}
                class="relative inline-flex items-center px-2 py-2 text-gray-400 rounded-r-md border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span class="sr-only">Next</span>
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </nav>
          </div>
        </div>
      </div>
    {/if}
  </div>
</div>