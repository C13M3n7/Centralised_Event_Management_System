<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\FestivalSalesWidget.svelte -->
<script>
  import { onMount, onDestroy } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import { getFirestore, collection, getDocs, query, where } from 'firebase/firestore';
  
  Chart.register(...registerables);
  
  let chart;
  let canvas;
  let isLoading = true;
  let festivals = [];
  let selectedFestival = 'all';
  let vendorSalesData = [];
  let showFestivalDropdown = false;
  
  import { createEventDispatcher } from 'svelte';
  const dispatch = createEventDispatcher();
  
  // Reactive summary stats
  $: summaryStats = (() => {
    let displayData;
    
    if (selectedFestival === 'all') {
      displayData = vendorSalesData.filter(v => v.totalSales > 0);
    } else {
      displayData = vendorSalesData.filter(v => 
        v.festivals[selectedFestival] && v.festivals[selectedFestival].sales > 0
      ).map(v => ({
        ...v,
        totalSales: v.festivals[selectedFestival].sales,
        transactionCount: v.festivals[selectedFestival].transactions
      }));
    }
    
    displayData.sort((a, b) => b.totalSales - a.totalSales);
    
    return {
      totalVendors: displayData.length,
      totalRevenue: displayData.reduce((sum, v) => sum + v.totalSales, 0),
      totalTransactions: displayData.reduce((sum, v) => sum + v.transactionCount, 0),
      displayData: displayData
    };
  })();
  
  // Re-render chart when data or festival changes
  $: if (canvas && summaryStats.displayData.length > 0 && !isLoading) {
    console.log('[FestivalSalesWidget] Reactive: Canvas and data ready, rendering chart...');
    console.log('[FestivalSalesWidget] Canvas element:', !!canvas);
    console.log('[FestivalSalesWidget] Display data length:', summaryStats.displayData.length);
    setTimeout(() => renderChart(), 50);
  }
  
  async function fetchVendorSalesData() {
    console.log('[FestivalSalesWidget] Starting to fetch vendor sales data...');
    try {
      const db = getFirestore();
      
      // Fetch all festivals from both events and pastEvents
      const eventsCollection = collection(db, 'events');
      const pastEventsCollection = collection(db, 'pastEvents');
      const [eventsSnapshot, pastEventsSnapshot] = await Promise.all([
        getDocs(eventsCollection),
        getDocs(pastEventsCollection)
      ]);
      const festivalsData = [];
      function processFestivalDoc(doc) {
        const eventData = doc.data();
        if (eventData.category?.toLowerCase() === 'festival') {
          festivalsData.push({
            id: doc.id,
            title: eventData.title,
            startDate: eventData.startDate
          });
        }
      }
      eventsSnapshot.forEach(processFestivalDoc);
      pastEventsSnapshot.forEach(processFestivalDoc);
      
      if (festivalsData.length === 0) {
        isLoading = false;
        return;
      }
      
      console.log('[FestivalSalesWidget] Found festivals:', festivalsData.length);
      
      // Fetch all completed fnbpayment records
      const paymentsCollection = collection(db, 'fnbpayment');
      const paymentsQuery = query(paymentsCollection, where('status', '==', 'completed'));
      const paymentsSnapshot = await getDocs(paymentsQuery);
      
      console.log('[FestivalSalesWidget] Total fnbpayment records:', paymentsSnapshot.size);
      
      // Group payments by vendor and event
      const vendorMap = {};
      
      let processedCount = 0;
      let completedCount = 0;
      
      for (const doc of paymentsSnapshot.docs) {
        const payment = doc.data();
        const vendorId = payment.vendorId;
        const eventId = payment.eventId;
        const amount = payment.amount || payment.totalAmount || 0;
        
        processedCount++;
        
        if (!vendorId || !eventId) {
          console.log('[FestivalSalesWidget] Skipping payment - missing vendorId or eventId:', { vendorId, eventId });
          continue;
        }
        
        // Check if this payment is for a festival
        const festival = festivalsData.find(f => f.id === eventId);
        if (!festival) {
          console.log('[FestivalSalesWidget] Skipping payment - eventId not a festival:', eventId);
          continue;
        }
        
        completedCount++;
        
        // Initialize vendor in map if not exists
        if (!vendorMap[vendorId]) {
          vendorMap[vendorId] = {
            vendorId,
            businessName: payment.vendorName || '',
            totalSales: 0,
            transactionCount: 0,
            festivals: {}
          };
        }
        
        // Add to vendor's total
        vendorMap[vendorId].totalSales += amount;
        vendorMap[vendorId].transactionCount += 1;
        
        // Add to vendor's festival-specific data
        if (!vendorMap[vendorId].festivals[eventId]) {
          vendorMap[vendorId].festivals[eventId] = {
            sales: 0,
            transactions: 0
          };
        }
        
        vendorMap[vendorId].festivals[eventId].sales += amount;
        vendorMap[vendorId].festivals[eventId].transactions += 1;
      }
      
      console.log('[FestivalSalesWidget] Processed payments:', processedCount);
      console.log('[FestivalSalesWidget] Completed payments (matched to festivals):', completedCount);
      console.log('[FestivalSalesWidget] Unique vendors with sales:', Object.keys(vendorMap).length);
      
      // Update business names from subcollection if not already set
      for (const vendorId in vendorMap) {
        const vendor = vendorMap[vendorId];
        
        // Skip if we already have a name from the payment
        if (vendor.businessName) continue;
        
        // Find which festival(s) this vendor is in
        const festivalIds = Object.keys(vendor.festivals);
        
        for (const festivalId of festivalIds) {
          try {
            const vendorDoc = await getDocs(
              collection(db, `events/${festivalId}/vendors`)
            );
            
            const vendorData = vendorDoc.docs.find(doc => doc.id === vendorId);
            if (vendorData) {
              vendor.businessName = vendorData.data().businessName || 'Unknown Vendor';
              break;
            }
          } catch (error) {
            console.error(`[FestivalSalesWidget] Error fetching vendor ${vendorId} from festival ${festivalId}:`, error);
          }
        }
        
        if (!vendor.businessName) {
          vendor.businessName = `Vendor ${vendorId.substring(0, 8)}`;
        }
      }
      
      vendorSalesData = Object.values(vendorMap);
      
      console.log('[FestivalSalesWidget] Final vendor sales data:', vendorSalesData.length, 'vendors');
      
      // Filter festivals to only those with transactions
      const festivalsWithTransactions = festivalsData.filter(festival => {
        return vendorSalesData.some(vendor => 
          vendor.festivals[festival.id] && vendor.festivals[festival.id].sales > 0
        );
      });
      
      // Sort festivals alphabetically
      festivalsWithTransactions.sort((a, b) => a.title.localeCompare(b.title));
      
      festivals = festivalsWithTransactions;
      
      console.log('[FestivalSalesWidget] Festivals with transactions:', festivals.length);
      
      // Show all festivals if more than one, otherwise show the single festival
      if (festivals.length > 1) {
        selectedFestival = 'all';
      } else if (festivals.length === 1) {
        selectedFestival = festivals[0].id;
      }
      
      isLoading = false;
      
      console.log('[FestivalSalesWidget] Data loaded. Canvas element:', !!canvas);
      console.log('[FestivalSalesWidget] Summary stats display data:', summaryStats.displayData.length);
      
    } catch (error) {
      console.error('Error fetching vendor sales data:', error);
      isLoading = false;
    }
  }
  
  function handleFestivalChange(festivalId) {
    selectedFestival = festivalId;
    showFestivalDropdown = false;
  }
  
  function renderChart() {
    console.log('[FestivalSalesWidget] renderChart called');
    console.log('[FestivalSalesWidget] Canvas:', !!canvas);
    console.log('[FestivalSalesWidget] Display data length:', summaryStats.displayData.length);
    
    if (!canvas || summaryStats.displayData.length === 0) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    if (chart) {
      chart.destroy();
    }
    
    const displayData = summaryStats.displayData.slice(0, 5); // Show top 5 in widget
    const labels = displayData.map(vendor => {
      // Truncate long names for widget
      const name = vendor.businessName;
      return name.length > 15 ? name.substring(0, 12) + '...' : name;
    });
    
    const dataValues = displayData.map(vendor => vendor.totalSales);
    
    // Generate colors for each vendor
    const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#14B8A6', '#F97316', '#A855F7'];
    const backgroundColors = displayData.map((_, index) => colors[index % colors.length]);
    
    try {
      chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: 'Sales (MYR)',
            data: dataValues,
            backgroundColor: backgroundColors,
            borderWidth: 0
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false
            },
            tooltip: {
              callbacks: {
                label: (context) => {
                  const vendor = displayData[context.dataIndex];
                  return [
                    `Sales: RM ${vendor.totalSales.toLocaleString()}`,
                    `Transactions: ${vendor.transactionCount}`
                  ];
                }
              }
            }
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: {
                display: true,
                color: 'rgba(0, 0, 0, 0.05)'
              },
              ticks: {
                font: {
                  size: 8
                },
                callback: function(value) {
                  return 'RM ' + value.toLocaleString();
                }
              }
            },
            y: {
              grid: {
                display: false
              },
              ticks: {
                font: {
                  size: 8
                }
              }
            }
          }
        }
      });
    } catch (error) {
      console.error('Error creating chart:', error);
    }
  }
  
  function showFullChartModal() {
    dispatch('showFullChart');
  }
  
  function handleClickOutside(event) {
    if (!event.target.closest('.festival-dropdown') && !event.target.closest('.festival-selector')) {
      showFestivalDropdown = false;
    }
  }
  
  onMount(() => {
    fetchVendorSalesData();
    document.addEventListener('click', handleClickOutside);
    
    return () => {
      if (chart) {
        chart.destroy();
      }
      document.removeEventListener('click', handleClickOutside);
    };
  });
  
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }
</script>

<div class="festival-sales-widget bg-white rounded-lg shadow-lg p-4 h-full">
  <!-- Compact Header -->
  <div class="flex items-center justify-between mb-2">
    <div>
      <h3 class="text-base font-semibold text-gray-900">Festival Performance</h3>
    </div>
    
    <!-- Compact Festival Selector -->
    <div class="relative festival-selector">
      <button
        on:click={() => showFestivalDropdown = !showFestivalDropdown}
        class="flex items-center space-x-1 text-xs text-gray-600 hover:text-gray-800 px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-50 transition-colors"
        disabled={isLoading || festivals.length === 0}
      >
        <span class="max-w-[80px] truncate text-xs">
          {#if selectedFestival === 'all'}
            All Festivals
          {:else}
            {festivals.find(f => f.id === selectedFestival)?.title || 'Select'}
          {/if}
        </span>
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      
      {#if showFestivalDropdown && festivals.length > 0}
        <div class="festival-dropdown absolute top-full right-0 mt-1 z-10 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[160px] max-h-40 overflow-y-auto">
          <button
            on:click={() => handleFestivalChange('all')}
            class="w-full text-left px-2 py-1 text-xs hover:bg-gray-50 transition-colors flex items-center justify-between {selectedFestival === 'all' ? 'bg-blue-50 text-blue-700' : 'text-gray-700'}"
          >
            <span class="truncate flex-1 mr-2 text-xs">All Festivals</span>
          </button>
          {#each festivals as festival}
            <button
              on:click={() => handleFestivalChange(festival.id)}
              class="w-full text-left px-2 py-1 text-xs hover:bg-gray-50 transition-colors flex items-center justify-between {selectedFestival === festival.id ? 'bg-blue-50 text-blue-700' : 'text-gray-700'}"
            >
              <span class="truncate flex-1 mr-2 text-xs">{festival.title}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <!-- Content Area with Fixed Height -->
  <div style="height: 200px;" class="relative">
    {#if isLoading}
      <div class="flex justify-center items-center h-full">
        <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
      </div>
    {:else if festivals.length === 0}
      <div class="flex justify-center items-center text-center h-full">
        <div>
          <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <p class="mt-1 text-xs text-gray-500">No festivals with transactions</p>
        </div>
      </div>
    {:else if summaryStats.displayData.length === 0}
      <div class="flex justify-center items-center text-center h-full">
        <div>
          <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <p class="mt-1 text-xs text-gray-500">No sales data for this festival</p>
        </div>
      </div>
    {:else}
      <!-- Very Compact Content -->
      <div class="flex flex-col h-full">
        <!-- Compact Festival Info -->
        <div class="mb-1 text-center">
          <p class="text-xs font-medium text-gray-900 truncate">
            {#if selectedFestival === 'all'}
              All Festivals Combined
            {:else}
              {festivals.find(f => f.id === selectedFestival)?.title || ''}
            {/if}
          </p>
        </div>
        
        <!-- Very Compact Mini Stats -->
        <div class="grid grid-cols-3 gap-1 mb-2">
          <div class="text-center p-1 bg-blue-50 rounded">
            <p class="text-base font-bold text-blue-600">{summaryStats.totalVendors}</p>
            <p class="text-xs text-blue-800">Vendors</p>
          </div>
          <div class="text-center p-1 bg-green-50 rounded">
            <p class="text-base font-bold text-green-600">{formatCurrency(summaryStats.totalRevenue)}</p>
            <p class="text-xs text-green-800">Revenue</p>
          </div>
          <div class="text-center p-1 bg-purple-50 rounded">
            <p class="text-base font-bold text-purple-600">{summaryStats.totalTransactions}</p>
            <p class="text-xs text-purple-800">Orders</p>
          </div>
        </div>
        
        <!-- Small Chart -->
        <div style="height: 100px;">
          <canvas bind:this={canvas}></canvas>
        </div>
        
        <!-- Compact Info -->
        <div class="text-center mt-1">
          <p class="text-xs text-gray-500">
            Top {Math.min(5, summaryStats.displayData.length)} Vendors
          </p>
        </div>
      </div>
    {/if}
  </div>
  
  <!-- Compact Show More Button -->
  <div class="mt-2 pt-2 border-t border-gray-200">
    <button
      on:click={showFullChartModal}
      class="w-full text-xs text-blue-600 hover:text-blue-800 font-medium py-1 rounded hover:bg-blue-50 transition-colors flex items-center justify-center space-x-1"
    >
      <span>Full Analytics</span>
      <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
      </svg>
    </button>
  </div>
</div>
