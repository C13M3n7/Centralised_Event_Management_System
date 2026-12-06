<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\ConcertPerformance.svelte -->
<script>
  export let concertPerformance = [];
  export let concertFnbPerformance = [];
  export let totalConcertMetrics = {
    totalTicketsSold: 0,
    totalRevenue: 0,
    averageAttendanceRate: 0,
    soldOutEvents: 0,
    totalConcerts: 0
  };

  // Tab state
  let activeTab = 'tickets';

  // Format currency
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }

  // Format percentage
  function formatPercentage(value) {
    return `${Math.round(value)}%`;
  }

  // Get progress bar color based on attendance rate
  function getProgressColor(attendanceRate) {
    if (attendanceRate >= 90) return 'bg-green-600';
    if (attendanceRate >= 70) return 'bg-blue-600';
    if (attendanceRate >= 50) return 'bg-yellow-600';
    return 'bg-red-600';
  }

  // Get status badge color
  function getStatusBadge(concert) {
    if (concert.isSoldOut) return { color: 'bg-red-100 text-red-800', text: 'Sold Out' };
    if (concert.attendanceRate >= 80) return { color: 'bg-green-100 text-green-800', text: 'High Demand' };
    if (concert.attendanceRate >= 50) return { color: 'bg-blue-100 text-blue-800', text: 'Good Sales' };
    return { color: 'bg-yellow-100 text-yellow-800', text: 'Low Sales' };
  }

  // Get F&B performance badge
  function getFnbBadge(fnbData) {
    const avgPerVendor = fnbData.avgRevenuePerVendor || 0;
    if (avgPerVendor >= 1000) return { color: 'bg-green-100 text-green-800', text: 'High Revenue' };
    if (avgPerVendor >= 500) return { color: 'bg-blue-100 text-blue-800', text: 'Good Revenue' };
    if (avgPerVendor >= 200) return { color: 'bg-yellow-100 text-yellow-800', text: 'Moderate Revenue' };
    return { color: 'bg-red-100 text-red-800', text: 'Low Revenue' };
  }

  // Calculate total F&B metrics
  $: totalFnbMetrics = {
    totalFnbRevenue: concertFnbPerformance.reduce((sum, concert) => sum + concert.fnbRevenue, 0),
    totalVendors: concertFnbPerformance.reduce((sum, concert) => sum + concert.vendorCount, 0),
    averageRevenuePerConcert: concertFnbPerformance.length > 0 
      ? concertFnbPerformance.reduce((sum, concert) => sum + concert.fnbRevenue, 0) / concertFnbPerformance.length 
      : 0,
    totalFnbConcerts: concertFnbPerformance.length
  };
</script>

<div class="bg-white rounded-lg shadow-lg p-4 h-full">
  <!-- Header -->
  <div class="mb-2">
    <h3 class="text-base font-semibold text-gray-900">Concert Performance</h3>
  </div>
  
  <!-- Tab Navigation -->
  <div class="flex mb-2 bg-gray-100 rounded-lg p-0.5">
    <button 
      class="flex-1 px-2 py-1 text-xs font-medium rounded transition-colors {activeTab === 'tickets' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}"
      on:click={() => activeTab = 'tickets'}
    >
      Tickets
    </button>
    <button 
      class="flex-1 px-2 py-1 text-xs font-medium rounded transition-colors {activeTab === 'fnb' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}"
      on:click={() => activeTab = 'fnb'}
    >
      F&B
    </button>
  </div>

  {#if activeTab === 'tickets'}
    <!-- Ticket Performance Tab -->
    <!-- Compact Stats -->
    <div class="grid grid-cols-2 gap-1 mb-2">
      <div class="text-center p-1 bg-blue-50 rounded">
        <p class="text-base font-bold text-blue-600">{totalConcertMetrics.totalTicketsSold}</p>
        <p class="text-xs text-blue-800">Tickets Sold</p>
      </div>
      <div class="text-center p-1 bg-green-50 rounded">
        <p class="text-base font-bold text-green-600">{formatCurrency(totalConcertMetrics.totalRevenue)}</p>
        <p class="text-xs text-green-800">Ticket Revenue</p>
      </div>
    </div>

    <!-- Additional Mini Metrics -->
    <div class="grid grid-cols-2 gap-1 mb-2 text-xs">
      <div class="text-center p-1 bg-gray-50 rounded">
        <p class="font-semibold text-gray-900">{totalConcertMetrics.totalConcerts}</p>
        <p class="text-gray-600">Concerts</p>
      </div>
      <div class="text-center p-1 bg-gray-50 rounded">
        <p class="font-semibold text-gray-900">{totalConcertMetrics.soldOutEvents}</p>
        <p class="text-gray-600">Sold Out</p>
      </div>
    </div>
    
    <!-- Concert List -->
    <div class="space-y-2 max-h-40 overflow-y-auto">
      {#each concertPerformance as concert}
        <div class="border border-gray-200 rounded p-2 hover:shadow-sm transition-shadow bg-gray-50">
          <div class="flex justify-between items-start mb-1">
            <div class="flex-1">
              <h4 class="font-medium text-gray-900 text-xs truncate" title={concert.eventName}>{concert.eventName}</h4>
            </div>
          </div>
          
          <!-- Mini Progress Bar -->
          <div class="mb-1">
            <div class="flex justify-between text-xs text-gray-600 mb-0.5">
              <span class="text-xs">{concert.ticketsSold}{#if concert.maxAttendees > 0}/{concert.maxAttendees}{/if}</span>
              <span class="text-xs">{formatPercentage(concert.attendanceRate)}</span>
            </div>
            <div class="w-full bg-gray-200 rounded-full h-1.5">
              <div 
                class="h-1.5 rounded-full transition-all duration-500 {getProgressColor(concert.attendanceRate)}" 
                style="width: {concert.progressPercentage}%"
              ></div>
            </div>
          </div>
          
          <!-- Mini Revenue Display -->
          <div class="flex justify-between text-xs text-gray-600">
            <span class="text-xs">{formatCurrency(concert.revenue)}</span>
            {#if !concert.isSoldOut && concert.maxAttendees > 0}
              <span class="text-xs">{concert.remainingTickets} left</span>
            {:else if concert.isSoldOut}
              <span class="text-red-600 font-medium text-xs">Sold Out</span>
            {/if}
          </div>
        </div>
      {:else}
        <div class="text-center py-4 text-gray-500">
          <div class="flex justify-center items-center text-center" style="height: 80px;">
            <div>
              <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
              </svg>
              <p class="mt-1 text-xs text-gray-500">No ticket data</p>
            </div>
          </div>
        </div>
      {/each}
    </div>

  {:else if activeTab === 'fnb'}
    <!-- F&B Performance Tab -->
    <!-- F&B Stats -->
    <div class="grid grid-cols-2 gap-1 mb-2">
      <div class="text-center p-1 bg-purple-50 rounded">
        <p class="text-base font-bold text-purple-600">{totalFnbMetrics.totalVendors}</p>
        <p class="text-xs text-purple-800">F&B Vendors</p>
      </div>
      <div class="text-center p-1 bg-green-50 rounded">
        <p class="text-base font-bold text-green-600">{formatCurrency(totalFnbMetrics.totalFnbRevenue)}</p>
        <p class="text-xs text-green-800">F&B Revenue</p>
      </div>
    </div>

    <!-- Additional F&B Mini Metrics -->
    <div class="grid grid-cols-2 gap-1 mb-2 text-xs">
      <div class="text-center p-1 bg-gray-50 rounded">
        <p class="font-semibold text-gray-900">{totalFnbMetrics.totalFnbConcerts}</p>
        <p class="text-gray-600">Concerts w/ F&B</p>
      </div>
      <div class="text-center p-1 bg-gray-50 rounded">
        <p class="font-semibold text-gray-900">{formatCurrency(totalFnbMetrics.averageRevenuePerConcert)}</p>
        <p class="text-gray-600">Avg per Concert</p>
      </div>
    </div>
    
    <!-- F&B Concert List -->
    <div class="space-y-2 max-h-40 overflow-y-auto">
      {#each concertFnbPerformance as fnbData}
        <div class="border border-gray-200 rounded p-2 hover:shadow-sm transition-shadow bg-gray-50">
          <div class="flex justify-between items-start mb-1">
            <div class="flex-1">
              <h4 class="font-medium text-gray-900 text-xs truncate" title={fnbData.eventName}>{fnbData.eventName}</h4>
            </div>
          </div>
          
          <!-- F&B Metrics -->
          <div class="mb-1">
            <!-- Emphasized Total Revenue -->
            <div class="flex justify-between items-center mb-1">
              <span class="text-sm font-semibold text-gray-900">Total Revenue</span>
              <span class="text-sm font-bold text-green-600">{formatCurrency(fnbData.fnbRevenue)}</span>
            </div>
            <!-- Supporting Metrics -->
            <div class="flex justify-between text-xs text-gray-600">
              <span class="text-xs">{fnbData.vendorCount} vendors</span>
              <span class="text-xs">{formatCurrency(fnbData.avgRevenuePerVendor)}/vendor</span>
            </div>
          </div>
        </div>
      {:else}
        <div class="text-center py-4 text-gray-500">
          <div class="flex justify-center items-center text-center" style="height: 80px;">
            <div>
              <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              <p class="mt-1 text-xs text-gray-500">No F&B data</p>
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>