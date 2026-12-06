<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\TicketSalesWidget.svelte -->
<script>
  import { onMount, onDestroy } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import { getFirestore, collection, getDocs } from 'firebase/firestore';
  
  Chart.register(...registerables);
  
  export let ticketSalesYears = [];
  export let selectedTicketSalesYear = null;
  let chart;
  let canvas;
  let isLoading = true;
  let error = null;
  let eventsData = [];
  let selectedEvent = null;
  let showEventDropdown = false;
  let showFullChart = false;
    // Year selection handler for parent
    function handleYearChange(event) {
      const newYear = parseInt(event.target.value);
      dispatch('yearChange', newYear);
    }
  
  import { createEventDispatcher } from 'svelte';
  const dispatch = createEventDispatcher();
  
  async function fetchEventsData() {
    try {
      const db = getFirestore();
      
      const eventsCollection = collection(db, 'events');
      const pastEventsCollection = collection(db, 'pastEvents');
      const [eventsSnapshot, pastEventsSnapshot] = await Promise.all([
        getDocs(eventsCollection),
        getDocs(pastEventsCollection)
      ]);
      const concerts = [];
      function processConcertDoc(doc) {
        const eventData = doc.data();
        if (eventData.category?.toLowerCase() === 'concert') {
          concerts.push({
            id: doc.id,
            title: eventData.title,
            startDate: eventData.startDate,
            ...eventData
          });
        }
      }
      eventsSnapshot.forEach(processConcertDoc);
      pastEventsSnapshot.forEach(processConcertDoc);
      
      if (concerts.length === 0) {
        isLoading = false;
        return;
      }
      
      concerts.sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
      
      const paymentsCollection = collection(db, 'payments');
      const paymentsSnapshot = await getDocs(paymentsCollection);
      
      const eventsWithSales = [];
      
      for (const concert of concerts) {
        const salesData = [];
        const dailySales = {};
        
        paymentsSnapshot.forEach((doc) => {
          const payment = doc.data();
          if ((payment.status === 'paid' || payment.status === 'completed') && 
              payment.event === concert.title) {
            
            const paymentDate = new Date(payment.createdAt);
            const dateKey = paymentDate.toISOString().split('T')[0];
            
            let ticketQuantity = 1;
            if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
              ticketQuantity = payment.ticketDetails.reduce((sum, ticket) => sum + (ticket.quantity || 1), 0);
            }
            
            if (!dailySales[dateKey]) {
              dailySales[dateKey] = {
                tickets: 0,
                sales: 0,
                timestamp: new Date(dateKey).getTime()
              };
            }
            
            dailySales[dateKey].tickets += ticketQuantity;
            dailySales[dateKey].sales += payment.amount || 0;
          }
        });
        
        Object.keys(dailySales).forEach(date => {
          salesData.push({
            date: date,
            tickets: dailySales[date].tickets,
            sales: dailySales[date].sales,
            timestamp: dailySales[date].timestamp
          });
        });
        
        salesData.sort((a, b) => a.timestamp - b.timestamp);
        
        const totalTickets = salesData.reduce((sum, day) => sum + day.tickets, 0);
        const totalSales = salesData.reduce((sum, day) => sum + day.sales, 0);
        
        eventsWithSales.push({
          event: concert,
          salesData: salesData,
          totalTickets: totalTickets,
          totalSales: totalSales,
          hasSales: salesData.length > 0
        });
      }
      
      eventsData = eventsWithSales;
      selectedEvent = eventsWithSales.find(event => event.hasSales) || eventsWithSales[0];
      
      isLoading = false;
      
      setTimeout(() => {
        if (canvas && selectedEvent && selectedEvent.salesData.length > 0) {
          renderChart();
        }
      }, 100);
      
    } catch (err) {
      console.error('Error fetching events data:', err);
      error = 'Failed to load ticket sales data';
      isLoading = false;
    }
  }
  
  function selectEvent(event) {
    selectedEvent = event;
    showEventDropdown = false;
    
    setTimeout(() => {
      if (canvas && selectedEvent.salesData.length > 0) {
        renderChart();
      }
    }, 50);
  }
  
  function renderChart() {
    if (!canvas || !selectedEvent || selectedEvent.salesData.length === 0) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    if (chart) {
      chart.destroy();
    }
    
    const salesData = selectedEvent.salesData;
    const displayData = salesData.slice(-7);
    
    try {
      chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: displayData.map(day => {
            const date = new Date(day.timestamp);
            return date.toLocaleDateString('en-MY', { 
              month: 'short', 
              day: 'numeric' 
            });
          }),
          datasets: [{
            label: 'Tickets Sold',
            data: displayData.map(day => day.tickets),
            borderColor: '#3B82F6',
            backgroundColor: 'rgba(59, 130, 246, 0.1)',
            borderWidth: 2,
            tension: 0.4,
            fill: true,
            pointBackgroundColor: '#3B82F6',
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1,
            pointRadius: 2,
            pointHoverRadius: 3
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false
            },
            tooltip: {
              mode: 'index',
              intersect: false,
              callbacks: {
                label: (context) => {
                  return `Tickets: ${context.parsed.y}`;
                }
              }
            },
            title: {
              display: false
            }
          },
          scales: {
            x: {
              grid: {
                display: false
              },
              ticks: {
                maxRotation: 0,
                autoSkip: true,
                maxTicksLimit: 7,
                font: {
                  size: 8
                }
              }
            },
            y: {
              beginAtZero: true,
              grid: {
                color: 'rgba(0, 0, 0, 0.05)'
              },
              ticks: {
                precision: 0,
                maxTicksLimit: 4,
                font: {
                  size: 8
                }
              }
            }
          },
          interaction: {
            intersect: false,
            mode: 'index'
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
    if (!event.target.closest('.event-dropdown') && !event.target.closest('.event-selector')) {
      showEventDropdown = false;
    }
  }
  
  onMount(() => {
    fetchEventsData();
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
  
  function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('en-MY', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }
</script>

<div class="ticket-sales-widget bg-white rounded-lg shadow-lg p-4 h-full">
  <!-- Compact Header -->
  <div class="flex items-center justify-between mb-2">
    <div>
      <h3 class="text-base font-semibold text-gray-900">Ticket Sales</h3>
    </div>
    <!-- Year Dropdown (if provided by parent) -->
    {#if ticketSalesYears.length > 0}
      <div class="flex items-center space-x-2">
        <label for="year-selector" class="text-xs text-gray-700">Year:</label>
        <select
          value={selectedTicketSalesYear}
          on:change={handleYearChange}
          class="px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {#each ticketSalesYears as year}
            <option value={year}>{year}</option>
          {/each}
        </select>
      </div>
    {/if}
    <!-- Compact Event Selector -->
    <div class="relative event-selector">
      <button
        on:click={() => showEventDropdown = !showEventDropdown}
        class="flex items-center space-x-1 text-xs text-gray-600 hover:text-gray-800 px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-50 transition-colors"
      >
        <span class="max-w-[80px] truncate text-xs">
          {selectedEvent ? selectedEvent.event.title : 'Select Event'}
        </span>
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {#if showEventDropdown && eventsData.length > 0}
        <div class="event-dropdown absolute top-full right-0 mt-1 z-10 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[160px] max-h-40 overflow-y-auto">
          {#each eventsData as event}
            <button
              on:click={() => selectEvent(event)}
              class="w-full text-left px-2 py-1 text-xs hover:bg-gray-50 transition-colors flex items-center justify-between {selectedEvent?.event.id === event.event.id ? 'bg-blue-50 text-blue-700' : 'text-gray-700'}"
            >
              <span class="truncate flex-1 mr-2 text-xs">{event.event.title}</span>
              {#if event.hasSales}
                <span class="text-xs text-green-600 font-medium">{event.totalTickets}</span>
              {:else}
                <span class="text-xs text-gray-400">No sales</span>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  {#if isLoading}
    <div class="flex justify-center items-center" style="height: 120px;">
      <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
    </div>
  {:else if error}
    <div class="flex justify-center items-center text-center" style="height: 120px;">
      <div>
        <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
        <p class="mt-1 text-xs text-gray-500">{error}</p>
      </div>
    </div>
  {:else if !selectedEvent || !selectedEvent.hasSales}
    <div class="flex justify-center items-center text-center" style="height: 120px;">
      <div>
        <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <p class="mt-1 text-xs text-gray-500">No ticket sales data</p>
      </div>
    </div>
  {:else}
    <!-- Very Compact Content -->
    <div class="flex flex-col">
      <!-- Compact Event Info -->
      <div class="mb-1 text-center">
        <p class="text-xs font-medium text-gray-900 truncate" title={selectedEvent.event.title}>
          {selectedEvent.event.title}
        </p>
        {#if selectedEvent.event.startDate}
          <p class="text-xs text-gray-500">
            {formatDate(selectedEvent.event.startDate)}
          </p>
        {/if}
      </div>
      
      <!-- Very Compact Mini Stats -->
      <div class="grid grid-cols-2 gap-1 mb-2">
        <div class="text-center p-1 bg-blue-50 rounded">
          <p class="text-base font-bold text-blue-600">{selectedEvent.totalTickets}</p>
          <p class="text-xs text-blue-800">Tickets</p>
        </div>
        <div class="text-center p-1 bg-green-50 rounded">
          <p class="text-base font-bold text-green-600">{formatCurrency(selectedEvent.totalSales)}</p>
          <p class="text-xs text-green-800">Revenue</p>
        </div>
      </div>
      
      <!-- Small Chart -->
      <div style="height: 80px;">
        <canvas bind:this={canvas}></canvas>
      </div>
      
      <!-- Compact Timeline Info -->
      <div class="text-center mt-1">
        <p class="text-xs text-gray-500">
          Last {selectedEvent.salesData.length} days
        </p>
      </div>
    </div>
  {/if}
  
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