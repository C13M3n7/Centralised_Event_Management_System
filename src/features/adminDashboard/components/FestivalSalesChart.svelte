<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\FestivalSalesChart.svelte -->
<script>
  import { onMount, onDestroy } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import { getFirestore, collection, getDocs, query, where } from 'firebase/firestore';
  
  Chart.register(...registerables);
  
  export let selectedFestivalId = null; // Optional: Filter by specific festival
  
  let chart;
  let canvas;
  let isLoading = true;
  let error = null;
  let vendorSalesData = [];
  let festivals = [];
  let selectedFestival = 'all';
  
  // UPDATED: Fetch festival events and vendor sales data from both events and pastEvents
  async function fetchVendorSalesData() {
    try {
      isLoading = true;
      error = null;
      const db = getFirestore();
      
      console.log('[FestivalSalesChart] Starting to fetch vendor sales data...');
      
      // UPDATED: Fetch all events that are festivals from both events and pastEvents collections
      const eventsCollection = collection(db, 'events');
      const pastEventsCollection = collection(db, 'pastEvents');
      const [eventsSnapshot, pastEventsSnapshot] = await Promise.all([
        getDocs(eventsCollection),
        getDocs(pastEventsCollection)
      ]);
      
      const festivalEvents = [];
      
      // Helper function to process festival documents
      function processFestivalDoc(doc, isPast = false) {
        const eventData = doc.data();
        const category = (eventData.category || '').toLowerCase();
        const title = (eventData.title || '').toLowerCase();
        
        // Check if this is a festival event
        if (category.includes('festival') || title.includes('festival')) {
          festivalEvents.push({
            id: doc.id,
            title: eventData.title || 'Untitled Festival',
            startDate: eventData.startDate,
            isPast: isPast,
            ...eventData
          });
        }
      }
      
      // Process both current and past events
      eventsSnapshot.forEach(doc => processFestivalDoc(doc, false));
      pastEventsSnapshot.forEach(doc => processFestivalDoc(doc, true));
      
      console.log('[FestivalSalesChart] Found festivals:', festivalEvents.length, `(${festivalEvents.filter(f => f.isPast).length} past, ${festivalEvents.filter(f => !f.isPast).length} current)`);
      
      if (festivalEvents.length === 0) {
        console.log('[FestivalSalesChart] No festival events found');
        festivals = [];
        isLoading = false;
        return;
      }
      
      festivals = festivalEvents;
      
      // If selectedFestivalId is provided, filter to that festival
      const festivalsToProcess = selectedFestivalId 
        ? festivalEvents.filter(f => f.id === selectedFestivalId)
        : festivalEvents;
      
      // Fetch all fnbpayment records
      const fnbPaymentsRef = collection(db, 'fnbpayment');
      const fnbPaymentsSnapshot = await getDocs(fnbPaymentsRef);
      
      console.log('[FestivalSalesChart] Total fnbpayment records:', fnbPaymentsSnapshot.size);
      
      // Process payments by vendor and festival
      const salesByVendorAndFestival = {};
      let processedPayments = 0;
      let completedPayments = 0;
      
      fnbPaymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        processedPayments++;
        
        // Only include completed payments
        if (payment.status !== 'completed') return;
        
        completedPayments++;
        const eventId = payment.eventId;
        const vendorId = payment.vendorId;
        
        // Check if this payment belongs to a festival event we're tracking
        const festivalEvent = festivalsToProcess.find(f => f.id === eventId);
        if (!festivalEvent) return;
        
        // Initialize vendor data if not exists
        if (!salesByVendorAndFestival[vendorId]) {
          salesByVendorAndFestival[vendorId] = {
            vendorId: vendorId,
            vendorName: payment.vendorName || 'Unknown Vendor',
            totalSales: 0,
            transactionCount: 0,
            festivals: {}
          };
        }
        
        // Initialize festival data for this vendor if not exists
        if (!salesByVendorAndFestival[vendorId].festivals[eventId]) {
          salesByVendorAndFestival[vendorId].festivals[eventId] = {
            festivalName: festivalEvent.title,
            sales: 0,
            transactions: 0
          };
        }
        
        // Add to totals
        const amount = payment.amount || 0;
        salesByVendorAndFestival[vendorId].totalSales += amount;
        salesByVendorAndFestival[vendorId].transactionCount += 1;
        salesByVendorAndFestival[vendorId].festivals[eventId].sales += amount;
        salesByVendorAndFestival[vendorId].festivals[eventId].transactions += 1;
      });
      
      console.log('[FestivalSalesChart] Processed payments:', processedPayments);
      console.log('[FestivalSalesChart] Completed payments:', completedPayments);
      console.log('[FestivalSalesChart] Unique vendors with sales:', Object.keys(salesByVendorAndFestival).length);
      
      // Convert to array and sort by total sales
      const vendorSalesArray = Object.values(salesByVendorAndFestival)
        .sort((a, b) => b.totalSales - a.totalSales);
      
      // Fetch vendor details (business names) from events/{eventId}/vendors collection
      for (const vendor of vendorSalesArray) {
        try {
          // Try to get vendor details from the first festival they participated in
          const festivalIds = Object.keys(vendor.festivals);
          
          for (const festivalId of festivalIds) {
            const vendorsRef = collection(db, 'events', festivalId, 'vendors');
            const vendorQuery = query(vendorsRef, where('vendorId', '==', vendor.vendorId));
            const vendorSnapshot = await getDocs(vendorQuery);
            
            if (!vendorSnapshot.empty) {
              const vendorData = vendorSnapshot.docs[0].data();
              vendor.vendorName = vendorData.businessName || vendor.vendorName;
              break; // Found the vendor details, no need to check other festivals
            }
          }
        } catch (err) {
          console.warn(`Could not fetch vendor details for ${vendor.vendorId}:`, err);
        }
      }
      
      vendorSalesData = vendorSalesArray;
      console.log('[FestivalSalesChart] Final vendor sales data:', vendorSalesData.length, 'vendors');
      
      // Filter festivals to only include those with transactions
      const festivalsWithTransactions = festivalEvents.filter(festival => {
        // Check if any vendor has sales for this festival
        return vendorSalesArray.some(vendor => 
          vendor.festivals && vendor.festivals[festival.id]
        );
      });
      
      // Sort festivals alphabetically by title
      festivalsWithTransactions.sort((a, b) => a.title.localeCompare(b.title));
      
      festivals = festivalsWithTransactions;
      console.log('[FestivalSalesChart] Festivals with transactions:', festivals.length);
      
      // Preselect the first festival alphabetically if there's only one, or 'all' if there are multiple
      if (festivals.length === 1) {
        selectedFestival = festivals[0].id;
      } else if (festivals.length > 1) {
        selectedFestival = 'all';
      }
      
      isLoading = false;
      
      // Chart will be rendered by the reactive statement when canvas is ready
      console.log('[FestivalSalesChart] Data loaded. Canvas element:', !!canvas);
      
    } catch (err) {
      console.error('Error fetching vendor sales data:', err);
      error = 'Failed to load vendor sales data';
      isLoading = false;
    }
  }
  
  // Render the chart
  function renderChart() {
    if (!canvas || vendorSalesData.length === 0) {
      console.log('[FestivalSalesChart] Cannot render chart. Canvas:', !!canvas, 'Data length:', vendorSalesData.length);
      return;
    }
    
    console.log('[FestivalSalesChart] renderChart called with', vendorSalesData.length, 'vendors');
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      console.error('[FestivalSalesChart] Could not get canvas context');
      return;
    }
    
    // Destroy existing chart
    if (chart) {
      chart.destroy();
    }
    
    // Use the filtered summaryStats data
    let displayData = summaryStats.displayData;
    let chartTitle = 'Vendor Sales by Festival';
    
    if (selectedFestival !== 'all') {
      const festival = festivals.find(f => f.id === selectedFestival);
      chartTitle = `Vendor Sales for ${festival?.title || 'Festival'}`;
      if (festival?.isPast) {
        chartTitle += ' (Past Event)';
      }
    }
    
    console.log('[FestivalSalesChart] Rendering chart with', displayData.length, 'filtered vendors');
    
    // Prepare chart data
    const labels = displayData.map(vendor => {
      // Truncate long vendor names
      const name = vendor.vendorName;
      return name.length > 25 ? name.substring(0, 25) + '...' : name;
    });
    
    // Get data values - now using totalSales from the already-filtered displayData
    const dataValues = displayData.map(vendor => vendor.totalSales);
    
    // Generate colors for each vendor (color-coded for both all festivals and specific festival)
    const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#14B8A6', '#F97316', '#A855F7'];
    const backgroundColors = displayData.map((_, index) => colors[index % colors.length]);
    
    chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: selectedFestival === 'all' ? 'Total Sales (RM)' : 'Sales (RM)',
          data: dataValues,
          backgroundColor: backgroundColors,
          borderColor: backgroundColors.map(color => color),
          borderWidth: 1,
          borderRadius: 4,
          barThickness: 40,
          maxBarThickness: 50
        }]
      },
      options: {
        indexAxis: 'y', // This makes it horizontal
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: true,
            text: chartTitle,
            font: {
              size: 16,
              weight: 'bold'
            },
            padding: {
              top: 10,
              bottom: 20
            }
          },
          legend: {
            display: false
          },
          tooltip: {
            callbacks: {
              label: function(context) {
                const vendor = displayData[context.dataIndex];
                const value = context.parsed.x;
                const formattedValue = formatCurrency(value);
                
                if (selectedFestival === 'all') {
                  // Show breakdown by festival
                  const lines = [`Total Sales: ${formattedValue}`, `Transactions: ${vendor.transactionCount}`];
                  
                  // Add festival breakdown - check if festivals object exists
                  if (vendor.festivals) {
                    const festivalBreakdown = Object.entries(vendor.festivals)
                      .sort((a, b) => b[1].sales - a[1].sales)
                      .slice(0, 3); // Show top 3 festivals
                    
                    lines.push('---');
                    festivalBreakdown.forEach(([festivalId, data]) => {
                      lines.push(`${data.festivalName}: ${formatCurrency(data.sales)}`);
                    });
                  }
                  
                  return lines;
                } else {
                  // Show details for selected festival
                  return [
                    `Sales: ${formattedValue}`,
                    `Transactions: ${vendor.transactionCount}`
                  ];
                }
              }
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Sales Amount (RM)',
              font: {
                size: 12,
                weight: 'bold'
              }
            },
            ticks: {
              callback: function(value) {
                return 'RM ' + value.toLocaleString();
              }
            },
            grid: {
              display: true
            }
          },
          y: {
            grid: {
              display: false
            },
            ticks: {
              font: {
                size: 11
              }
            }
          }
        }
      }
    });
    
    console.log('[FestivalSalesChart] Chart created successfully');
  }
  
  // Format currency
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }
  
  // Handle festival filter change
  function handleFestivalChange() {
    if (chart) {
      renderChart();
    }
  }
  
  // Calculate summary stats based on selected festival
  let summaryStats = {
    totalVendors: 0,
    totalRevenue: 0,
    totalTransactions: 0,
    displayData: []
  };
  
  // Reactive statement to update summary stats and render chart
  $: {
    if (vendorSalesData.length === 0) {
      summaryStats = { totalVendors: 0, totalRevenue: 0, totalTransactions: 0, displayData: [] };
    } else if (selectedFestival === 'all') {
      // Show compiled version for all festivals
      summaryStats = {
        totalVendors: vendorSalesData.length,
        totalRevenue: vendorSalesData.reduce((sum, vendor) => sum + vendor.totalSales, 0),
        totalTransactions: vendorSalesData.reduce((sum, vendor) => sum + vendor.transactionCount, 0),
        displayData: vendorSalesData
      };
    } else {
      // Filter to show only data for selected festival
      const filteredData = vendorSalesData
        .map(vendor => {
          const festivalData = vendor.festivals[selectedFestival];
          if (!festivalData) return null;
          
          return {
            ...vendor,
            totalSales: festivalData.sales,
            transactionCount: festivalData.transactions
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.totalSales - a.totalSales);
      
      summaryStats = {
        totalVendors: filteredData.length,
        totalRevenue: filteredData.reduce((sum, vendor) => sum + vendor.totalSales, 0),
        totalTransactions: filteredData.reduce((sum, vendor) => sum + vendor.transactionCount, 0),
        displayData: filteredData
      };
    }
    
    // Render chart when both canvas and data are ready
    if (canvas && vendorSalesData.length > 0 && !isLoading) {
      console.log('[FestivalSalesChart] Reactive: Canvas and data ready, rendering chart...');
      renderChart();
    }
  }
  
  onMount(() => {
    fetchVendorSalesData();
  });
  
  onDestroy(() => {
    if (chart) {
      chart.destroy();
    }
  });
</script>

<div class="festival-sales-chart bg-white rounded-lg shadow-lg p-6">
  <!-- Header -->
  <div class="mb-6">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h3 class="text-lg font-semibold text-gray-900">Festival Performance</h3>
        <p class="text-sm text-gray-600">Sales performance by vendor across festivals</p>
      </div>
      
      <!-- Festival Filter -->
      {#if festivals.length >= 1 && !selectedFestivalId}
        <div class="flex items-center space-x-2">
          <label for="festival-filter" class="text-sm font-medium text-gray-700 whitespace-nowrap">Festival:</label>
          <select
            id="festival-filter"
            bind:value={selectedFestival}
            on:change={handleFestivalChange}
            class="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            {#if festivals.length > 1}
              <option value="all">All Festivals</option>
            {/if}
            {#each festivals as festival}
              <option value={festival.id}>
                {festival.title}
                {#if festival.isPast}
                  (Past)
                {/if}
              </option>
            {/each}
          </select>
        </div>
      {/if}
    </div>
  </div>

  {#if isLoading}
    <!-- Loading State -->
    <div class="flex justify-center items-center py-12" style="height: 400px">
      <div class="text-center">
        <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
        <span class="text-gray-600">Loading vendor sales data...</span>
      </div>
    </div>
  {:else if error}
    <!-- Error State -->
    <div class="flex justify-center items-center py-12" style="height: 400px">
      <div class="text-center">
        <svg class="w-12 h-12 mx-auto text-red-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
        <p class="text-sm text-red-600 mb-4">{error}</p>
        <button
          on:click={fetchVendorSalesData}
          class="px-4 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
        >
          Retry
        </button>
      </div>
    </div>
  {:else if festivals.length === 0}
    <!-- No Festivals State -->
    <div class="flex justify-center items-center py-12" style="height: 400px">
      <div class="text-center">
        <svg class="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
        <p class="text-sm text-gray-500 mb-2">No festival events found</p>
        <p class="text-xs text-gray-400">Festival performance data will appear here once festival events are created</p>
      </div>
    </div>
  {:else if vendorSalesData.length === 0}
    <!-- No Transactions State -->
    <div class="flex justify-center items-center py-12" style="height: 400px">
      <div class="text-center">
        <svg class="w-12 h-12 mx-auto text-yellow-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p class="text-sm text-gray-700 mb-2 font-medium">
          {#if festivals.length === 1}
            No transactions yet for {festivals[0].title}
          {:else}
            No vendor transactions yet
          {/if}
        </p>
        <p class="text-xs text-gray-500 mb-4">
          {#if festivals.length === 1}
            This festival doesn't have any completed vendor transactions yet.
          {:else}
            These {festivals.length} festivals don't have any completed vendor transactions yet.
          {/if}
        </p>
        <div class="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-md mx-auto">
          <p class="text-xs text-blue-800">
            <strong>Note:</strong> Vendor sales will appear here once:
          </p>
          <ul class="text-xs text-blue-700 mt-2 space-y-1 text-left">
            <li>• Vendors are assigned to festivals</li>
            <li>• Customers make F&B purchases</li>
            <li>• Payments are marked as "completed"</li>
          </ul>
        </div>
      </div>
    </div>
  {:else}
    <!-- Chart -->
    <div class="chart-container" style="height: 400px; position: relative;">
      <canvas bind:this={canvas}></canvas>
    </div>
    
    <!-- Summary Stats -->
    <div class="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-gradient-to-br from-purple-50 to-blue-50 p-4 rounded-lg border border-purple-200">
        <div class="flex items-center space-x-3">
          <div class="p-2 bg-purple-100 rounded-lg">
            <svg class="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div>
            <p class="text-sm text-purple-800 font-medium">Total Vendors</p>
            <p class="text-2xl font-bold text-purple-900">{summaryStats.totalVendors}</p>
          </div>
        </div>
      </div>
      
      <div class="bg-gradient-to-br from-green-50 to-emerald-50 p-4 rounded-lg border border-green-200">
        <div class="flex items-center space-x-3">
          <div class="p-2 bg-green-100 rounded-lg">
            <svg class="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
            </svg>
          </div>
          <div>
            <p class="text-sm text-green-800 font-medium">Total Revenue</p>
            <p class="text-2xl font-bold text-green-900">
              {formatCurrency(summaryStats.totalRevenue)}
            </p>
          </div>
        </div>
      </div>
      
      <div class="bg-gradient-to-br from-blue-50 to-cyan-50 p-4 rounded-lg border border-blue-200">
        <div class="flex items-center space-x-3">
          <div class="p-2 bg-blue-100 rounded-lg">
            <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <p class="text-sm text-blue-800 font-medium">Transactions</p>
            <p class="text-2xl font-bold text-blue-900">
              {summaryStats.totalTransactions.toLocaleString()}
            </p>
          </div>
        </div>
      </div>
    </div>
    
    <!-- Top Performers Table -->
    <div class="mt-6">
      <h4 class="text-base font-semibold text-gray-900 mb-3">Top Performing Vendors</h4>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rank</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vendor</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Sales</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Transactions</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Avg per Transaction</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            {#each summaryStats.displayData.slice(0, 10) as vendor, index}
              <tr class="hover:bg-gray-50 transition-colors">
                <td class="px-4 py-3 whitespace-nowrap">
                  <span class="inline-flex items-center justify-center w-8 h-8 rounded-full {index < 3 ? 'bg-yellow-100 text-yellow-700 font-bold' : 'bg-gray-100 text-gray-700'}">
                    {index + 1}
                  </span>
                </td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <div class="text-sm font-medium text-gray-900">{vendor.vendorName}</div>
                  {#if selectedFestival === 'all'}
                    <div class="text-xs text-gray-500">{Object.keys(vendor.festivals).length} festival{Object.keys(vendor.festivals).length !== 1 ? 's' : ''}</div>
                  {:else}
                    <div class="text-xs text-gray-500">{festivals.find(f => f.id === selectedFestival)?.title || 'Festival'}</div>
                  {/if}
                </td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <div class="text-sm font-semibold text-green-600">{formatCurrency(vendor.totalSales)}</div>
                </td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <div class="text-sm text-gray-900">{vendor.transactionCount}</div>
                </td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <div class="text-sm text-gray-900">{formatCurrency(vendor.totalSales / vendor.transactionCount)}</div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</div>

<style>
  .festival-sales-chart {
    min-height: 600px;
  }
  
  .chart-container {
    position: relative;
  }
</style>