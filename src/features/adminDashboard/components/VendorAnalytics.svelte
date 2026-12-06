<!-- src/features/adminDashboard/components/VendorAnalytics.svelte -->
<script>
  import { onMount, onDestroy } from 'svelte';
  import { getFirestore, collection, query, where, onSnapshot } from 'firebase/firestore';
  import SalesChart from '$features/vendorDashboard/components/SalesChart.svelte';
  import PieChart from '$features/vendorDashboard/components/PieChart.svelte';
  
  export let selectedVendor;
  export let eventData;
  export let onExportCSV;

  let salesData = [];
  let isLoading = true;
  let error = null;
  let unsubscribe = null;

  // Metrics
  let totalSales = 0;
  let averageSale = 0;
  let peakSale = 0;
  let ordersCount = 0;
  let completedOrdersCount = 0;
  let pendingOrdersCount = 0;

  // Item sales data for pie chart
  let itemSalesData = [];

  // Date range selector with event days
  let availableEventDays = [];
  let selectedStartDate = '';
  let selectedEndDate = '';
  let isCustomDateRange = false;
  let isSingleDayRange = false;

  // Calendar dropdown state
  let showStartDateCalendar = false;
  let showEndDateCalendar = false;
  let currentCalendarDate = new Date();

  // Chart configuration
  let isMultiDay = false;
  let isWeeklyView = false;

  // Store all payments for filtering
  let allPayments = [];

  // Timezone helper functions (same as vendor dashboard)
  function toMalaysiaTime(date) {
    return new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' }));
  }
  
  function isSameDayMalaysiaTime(date1, date2) {
    const malaysiaDate1 = toMalaysiaTime(date1);
    const malaysiaDate2 = toMalaysiaTime(date2);
    return malaysiaDate1.toDateString() === malaysiaDate2.toDateString();
  }
  
  function getMalaysiaDateString(date) {
    const malaysiaDate = toMalaysiaTime(date);
    const year = malaysiaDate.getFullYear();
    const month = String(malaysiaDate.getMonth() + 1).padStart(2, '0');
    const day = String(malaysiaDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
  function getMalaysiaHour(date) {
    return toMalaysiaTime(date).getHours();
  }

  // Generate all dates between start and end date
  function generateEventDays(startDate, endDate) {
    const days = [];
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    // Set both dates to start of day in Malaysia time to avoid timezone issues
    const startMalaysia = toMalaysiaTime(start);
    startMalaysia.setHours(0, 0, 0, 0);
    
    const endMalaysia = toMalaysiaTime(end);
    endMalaysia.setHours(0, 0, 0, 0);
    
    // Calculate number of days between start and end (inclusive)
    const timeDiff = endMalaysia.getTime() - startMalaysia.getTime();
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24)) + 1;
    
    for (let i = 0; i < daysDiff; i++) {
      const currentDate = new Date(startMalaysia);
      currentDate.setDate(startMalaysia.getDate() + i);
      const dateString = getMalaysiaDateString(currentDate);
      days.push(dateString);
    }
    
    return days;
  }

  // Calendar functions
  function generateCalendarDays(year, month) {
    const days = [];
    
    // First day of the month in Malaysia time
    const firstDay = new Date(year, month, 1);
    const firstDayMalaysia = toMalaysiaTime(firstDay);
    
    // Last day of the month in Malaysia time
    const lastDay = new Date(year, month + 1, 0);
    const lastDayMalaysia = toMalaysiaTime(lastDay);
    
    // Days from previous month to show
    const startDay = firstDayMalaysia.getDay();
    
    // Previous month last day in Malaysia time
    const prevMonthLastDay = new Date(year, month, 0);
    const prevMonthLastDayMalaysia = toMalaysiaTime(prevMonthLastDay);
    
    // Today's date for comparison
    const today = getMalaysiaDateString(new Date());
    
    // Add days from previous month
    for (let i = startDay - 1; i >= 0; i--) {
      const date = new Date(prevMonthLastDayMalaysia);
      date.setDate(prevMonthLastDayMalaysia.getDate() - i);
      const dateString = getMalaysiaDateString(date);
      
      const isEventDay = availableEventDays.includes(dateString);
      const normalizedSelectedStart = selectedStartDate ? normalizeDate(selectedStartDate) : '';
      const normalizedSelectedEnd = selectedEndDate ? normalizeDate(selectedEndDate) : '';
      const normalizedDateString = normalizeDate(dateString);
      
      const isSelected = normalizedDateString === normalizedSelectedStart || normalizedDateString === normalizedSelectedEnd;
      
      days.push({
        date: dateString,
        isEventDay,
        isSelected,
        isToday: dateString === today
      });
    }
    
    // Add days from current month
    for (let i = 1; i <= lastDayMalaysia.getDate(); i++) {
      const date = new Date(year, month, i);
      const dateString = getMalaysiaDateString(date);
      
      const isEventDay = availableEventDays.includes(dateString);
      const normalizedSelectedStart = selectedStartDate ? normalizeDate(selectedStartDate) : '';
      const normalizedSelectedEnd = selectedEndDate ? normalizeDate(selectedEndDate) : '';
      const normalizedDateString = normalizeDate(dateString);
      
      const isSelected = normalizedDateString === normalizedSelectedStart || normalizedDateString === normalizedSelectedEnd;
      
      days.push({
        date: dateString,
        isEventDay,
        isSelected,
        isToday: dateString === today
      });
    }
    
    // Add days from next month to complete the grid
    const totalCells = 42;
    const nextMonthDays = totalCells - days.length;
    
    for (let i = 1; i <= nextMonthDays; i++) {
      const date = new Date(year, month + 1, i);
      const dateString = getMalaysiaDateString(date);
      
      const isEventDay = availableEventDays.includes(dateString);
      const normalizedSelectedStart = selectedStartDate ? normalizeDate(selectedStartDate) : '';
      const normalizedSelectedEnd = selectedEndDate ? normalizeDate(selectedEndDate) : '';
      const normalizedDateString = normalizeDate(dateString);
      
      const isSelected = normalizedDateString === normalizedSelectedStart || normalizedDateString === normalizedSelectedEnd;
      
      days.push({
        date: dateString,
        isEventDay,
        isSelected,
        isToday: dateString === today
      });
    }
    
    return days;
  }

  function handleDateSelect(dateString, calendarType) {
    if (!availableEventDays.includes(dateString)) return;
    
    if (calendarType === 'start') {
      selectedStartDate = dateString;
      if (selectedEndDate && new Date(selectedEndDate) < new Date(selectedStartDate)) {
        selectedEndDate = '';
      }
      showStartDateCalendar = false;
    } else {
      selectedEndDate = dateString;
      if (selectedStartDate && new Date(selectedStartDate) > new Date(selectedEndDate)) {
        selectedStartDate = '';
      }
      showEndDateCalendar = false;
    }
    
    if (selectedStartDate && selectedEndDate) {
      isCustomDateRange = true;
      isSingleDayRange = selectedStartDate === selectedEndDate;
    }
    
    updateMetrics();
  }

  function navigateCalendar(direction) {
    const newDate = new Date(currentCalendarDate);
    if (direction === 'prev') {
      newDate.setMonth(newDate.getMonth() - 1);
    } else {
      newDate.setMonth(newDate.getMonth() + 1);
    }
    currentCalendarDate = newDate;
  }

  function goToToday() {
    currentCalendarDate = new Date();
  }

  function formatCalendarMonth(year, month) {
    const date = new Date(year, month);
    return date.toLocaleDateString([], { 
      year: 'numeric', 
      month: 'long' 
    });
  }

  function getDayName(dayIndex) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[dayIndex];
  }

  // Close calendar when clicking outside
  function handleClickOutside(event) {
    const target = event.target;
    if (!target.closest('.calendar-dropdown') && !target.closest('.date-input')) {
      showStartDateCalendar = false;
      showEndDateCalendar = false;
    }
  }

  // Helper function to normalize dates
  function normalizeDate(dateString) {
    const date = new Date(dateString);
    return getMalaysiaDateString(date);
  }

  // Process item sales data for pie chart
  function updateItemSalesData(completedPayments) {
    const itemMap = new Map();
    let totalItems = 0;

    completedPayments.forEach(payment => {
      if (payment.items && Array.isArray(payment.items)) {
        payment.items.forEach((item) => {
          const itemName = item.name || 'Unknown Item';
          const quantity = item.quantity || 1;
          
          if (itemMap.has(itemName)) {
            itemMap.set(itemName, itemMap.get(itemName) + quantity);
          } else {
            itemMap.set(itemName, quantity);
          }
          
          totalItems += quantity;
        });
      }
    });

    itemSalesData = Array.from(itemMap.entries()).map(([name, quantity]) => ({
      name,
      quantity,
      percentage: totalItems > 0 ? Math.round((quantity / totalItems) * 100) : 0
    }));

    itemSalesData.sort((a, b) => b.quantity - a.quantity);
  }

  // Process payment data for the selected vendor
  async function setupVendorAnalytics() {
    try {
      const db = getFirestore();
      const paymentsRef = collection(db, 'fnbpayment');
      
      // Query payments for this specific vendor and event
      const paymentsQuery = query(
        paymentsRef,
        where('vendorId', '==', selectedVendor.vendorId),
        where('eventId', '==', selectedVendor.eventId)
      );

      // Initialize event days and date range
      if (eventData?.firestoreData) {
        const eventDetails = eventData.firestoreData;
        availableEventDays = generateEventDays(eventDetails.startDate, eventDetails.endDate);
        selectedStartDate = eventDetails.startDate;
        selectedEndDate = eventDetails.endDate;
        isMultiDay = eventDetails.startDate !== eventDetails.endDate;
        isSingleDayRange = !isMultiDay;
        
        // Set calendar to show event month
        if (eventDetails.startDate) {
          const eventStartDate = new Date(eventDetails.startDate);
          currentCalendarDate = eventStartDate;
        }
      }

      // Set up real-time listener
      unsubscribe = onSnapshot(paymentsQuery, (snapshot) => {
        const payments = [];
        snapshot.forEach((doc) => {
          payments.push({
            id: doc.id,
            ...doc.data()
          });
        });

        allPayments = payments;
        updateMetrics();
        isLoading = false;
      });

      // Add click outside listener
      document.addEventListener('click', handleClickOutside);

    } catch (err) {
      console.error('Error setting up vendor analytics:', err);
      error = 'Failed to load vendor analytics data';
      isLoading = false;
    }
  }

  function updateMetrics() {
    let filteredPayments = allPayments;
    
    // Use custom date range if we're in custom range mode and have valid dates
    if (isCustomDateRange && selectedStartDate && selectedEndDate) {
      const normalizedStartDate = normalizeDate(selectedStartDate);
      const normalizedEndDate = normalizeDate(selectedEndDate);
      
      const startDate = new Date(normalizedStartDate);
      startDate.setHours(0, 0, 0, 0);
      
      const endDate = new Date(normalizedEndDate);
      endDate.setHours(23, 59, 59, 999);
      
      filteredPayments = allPayments.filter(payment => {
        try {
          const paymentDate = new Date(payment.createdAt);
          const malaysiaPaymentDate = toMalaysiaTime(paymentDate);
          return malaysiaPaymentDate >= startDate && malaysiaPaymentDate <= endDate;
        } catch (err) {
          console.error('Error filtering payment by date:', err);
          return false;
        }
      });
      
      isSingleDayRange = selectedStartDate === selectedEndDate;
    } else if (eventData?.firestoreData) {
      // Use event date range
      isSingleDayRange = !isMultiDay;
    }

    // Calculate metrics - only count orders with valid statuses (exclude cancelled, failed, etc.)
    const validStatuses = ['completed', 'pending', 'preparing', 'processing'];
    const validOrders = filteredPayments.filter(p => validStatuses.includes(p.status));
    
    ordersCount = validOrders.length;
    completedOrdersCount = filteredPayments.filter(p => p.status === 'completed').length;
    pendingOrdersCount = filteredPayments.filter(p => ['pending', 'preparing', 'processing'].includes(p.status)).length;
    
    const completedPayments = filteredPayments.filter(p => p.status === 'completed');
    totalSales = completedPayments.reduce((sum, payment) => sum + payment.amount, 0);
    averageSale = completedPayments.length > 0 ? totalSales / completedPayments.length : 0;
    peakSale = completedPayments.length > 0 ? Math.max(...completedPayments.map(p => p.amount)) : 0;

    // Generate sales data and item data
    updateChartData(completedPayments);
    updateItemSalesData(completedPayments);
  }

  function updateChartData(completedPayments) {
    const chartData = [];
    
    if (isCustomDateRange && selectedStartDate && selectedEndDate) {
      // Custom date range logic
      const start = new Date(selectedStartDate);
      const end = new Date(selectedEndDate);
      
      if (isSingleDayRange) {
        updateSingleDayChartData(completedPayments, start, chartData);
      } else {
        updateMultiDayChartData(completedPayments, start, end, chartData);
      }
    } else if (eventData?.firestoreData) {
      // Event-based logic
      const eventDetails = eventData.firestoreData;
      if (isMultiDay) {
        updateMultiDayChartData(completedPayments, new Date(eventDetails.startDate), new Date(eventDetails.endDate), chartData);
      } else {
        updateSingleDayChartData(completedPayments, new Date(eventDetails.startDate), chartData, eventDetails.startTime, eventDetails.endTime);
      }
    }
    
    salesData = chartData;
  }

  function updateMultiDayChartData(completedPayments, start, end, chartData) {
    function getMalaysiaDateKey(date) {
      return getMalaysiaDateString(date);
    }

    const startMalaysia = toMalaysiaTime(start);
    startMalaysia.setHours(0, 0, 0, 0);
    
    const endMalaysia = toMalaysiaTime(end);
    endMalaysia.setHours(0, 0, 0, 0);
    
    const timeDiff = endMalaysia.getTime() - startMalaysia.getTime();
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24)) + 1;
    
    const dailySales = {};
    for (let i = 0; i < daysDiff; i++) {
      const currentDate = new Date(startMalaysia);
      currentDate.setDate(startMalaysia.getDate() + i);
      const dateKey = getMalaysiaDateKey(currentDate);
      dailySales[dateKey] = 0;
    }

    completedPayments.forEach(payment => {
      try {
        const paymentDate = new Date(payment.createdAt);
        const paymentDateKey = getMalaysiaDateKey(paymentDate);
        
        if (dailySales.hasOwnProperty(paymentDateKey)) {
          dailySales[paymentDateKey] += payment.amount;
        }
      } catch (err) {
        console.error('Error processing payment date:', err, payment);
      }
    });

    for (let i = 0; i < daysDiff; i++) {
      const currentDate = new Date(startMalaysia);
      currentDate.setDate(startMalaysia.getDate() + i);
      const dateKey = getMalaysiaDateKey(currentDate);
      
      const chartDate = new Date(currentDate);
      chartDate.setHours(12, 0, 0, 0);
      
      chartData.push({
        date: chartDate.toISOString(),
        amount: dailySales[dateKey] || 0,
        displayDate: currentDate.toLocaleDateString('en-MY', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        })
      });
    }
  }

  function updateSingleDayChartData(completedPayments, eventDate, chartData, startTime = '00:00', endTime = '23:59') {
    const hoursDiff = 24;
    
    const hourlySales = {};
    for (let i = 0; i < hoursDiff; i++) {
      const hourTime = new Date(eventDate);
      hourTime.setHours(i, 0, 0, 0);
      hourlySales[hourTime.toISOString()] = 0;
    }

    completedPayments.forEach(payment => {
      try {
        const paymentDate = new Date(payment.createdAt);
        const isSameDay = isSameDayMalaysiaTime(paymentDate, eventDate);
        
        if (isSameDay) {
          const malaysiaHour = getMalaysiaHour(paymentDate);
          const hourTime = new Date(eventDate);
          hourTime.setHours(malaysiaHour, 0, 0, 0);
          
          const hourKey = hourTime.toISOString();
          if (hourlySales.hasOwnProperty(hourKey)) {
            hourlySales[hourKey] += payment.amount;
          }
        }
      } catch (err) {
        console.error('Error processing payment date:', err, payment);
      }
    });

    for (let i = 0; i < hoursDiff; i++) {
      const hourTime = new Date(eventDate);
      hourTime.setHours(i, 0, 0, 0);
      
      const hourKey = hourTime.toISOString();
      chartData.push({
        date: hourKey,
        amount: hourlySales[hourKey] || 0,
        displayTime: hourTime.toLocaleTimeString('en-MY', {
          timeZone: 'Asia/Kuala_Lumpur',
          hour: '2-digit',
          hour12: false
        }) + ':00'
      });
    }

    chartData.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  function formatDisplayDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString([], { 
      weekday: 'short', 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  }

  function handleDateRangeChange() {
    if (selectedStartDate && selectedEndDate) {
      const normalizedStartDate = normalizeDate(selectedStartDate);
      const normalizedEndDate = normalizeDate(selectedEndDate);
      
      const startDate = new Date(normalizedStartDate);
      const endDate = new Date(normalizedEndDate);
      
      if (endDate < startDate) {
        alert('End date cannot be before start date');
        if (eventData?.firestoreData) {
          selectedStartDate = eventData.firestoreData.startDate;
          selectedEndDate = eventData.firestoreData.endDate;
        }
        return;
      }

      const isUsingDefaultDates = eventData?.firestoreData && 
        normalizedStartDate === normalizeDate(eventData.firestoreData.startDate) && 
        normalizedEndDate === normalizeDate(eventData.firestoreData.endDate);
      
      isCustomDateRange = !isUsingDefaultDates;
      isSingleDayRange = normalizedStartDate === normalizedEndDate;
      
      updateMetrics();
    }
  }

  onMount(() => {
    setupVendorAnalytics();
  });

  onDestroy(() => {
    if (unsubscribe) {
      unsubscribe();
    }
    document.removeEventListener('click', handleClickOutside);
  });

  // Reactive statements
  $: if ((selectedStartDate || selectedEndDate) && allPayments.length > 0) {
    setTimeout(() => {
      handleDateRangeChange();
    }, 0);
  }

  $: calendarDays = generateCalendarDays(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth());
</script>

<div class="vendor-analytics">
  <!-- Vendor Header with Export Button -->
  <div class="bg-white rounded-lg shadow p-6 mb-6">
    <div class="flex items-center justify-between">
      <div class="flex items-center space-x-4">
        {#if selectedVendor.logoUrl}
          <img 
            src={selectedVendor.logoUrl} 
            alt={selectedVendor.businessName}
            class="w-16 h-16 rounded-full object-cover"
          />
        {:else}
          <div class="w-16 h-16 rounded-full bg-gray-200 flex items-center justify-center">
            <span class="text-gray-500 text-2xl">🏪</span>
          </div>
        {/if}
        <div>
          <h3 class="text-xl font-semibold text-gray-900">{selectedVendor.businessName}</h3>
          <p class="text-gray-600">{selectedVendor.description}</p>
          <div class="flex flex-wrap gap-2 mt-2">
            {#each selectedVendor.categories || [] as category}
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                {category.name}
              </span>
            {/each}
            {#each selectedVendor.features || [] as feature}
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                {feature}
              </span>
            {/each}
          </div>
        </div>
      </div>
      {#if onExportCSV}
        <button
          on:click={() => onExportCSV({
            salesData,
            totalSales,
            averageSale,
            peakSale,
            ordersCount,
            completedOrdersCount,
            pendingOrdersCount,
            isMultiDay
          })}
          class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 flex items-center space-x-2"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span>Export Detailed CSV</span>
        </button>
      {/if}
    </div>
  </div>

  {#if isLoading}
    <!-- Loading State -->
    <div class="flex justify-center items-center py-12">
      <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>
  {:else if error}
    <!-- Error State -->
    <div class="bg-red-50 border-l-4 border-red-400 p-4 mb-6">
      <div class="flex">
        <div class="flex-shrink-0">
          <svg class="h-5 w-5 text-red-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
          </svg>
        </div>
        <div class="ml-3">
          <p class="text-sm text-red-700">{error}</p>
        </div>
      </div>
    </div>
  {:else}
    <!-- Date Range Selector -->
    <div class="mb-6 bg-white rounded-lg shadow p-4">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Date Range Selector with Calendar Dropdowns -->
        <div class="lg:col-span-2">
          <label for="start-date-input" class="block text-sm font-medium text-gray-700 mb-2">
            Select Date Range:
          </label>
          <div class="grid grid-cols-2 gap-2 relative">
            <!-- Start Date Input with Calendar -->
            <div class="relative">
              <input
                id="start-date-input"
                type="text"
                class="date-input w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm cursor-pointer"
                bind:value={selectedStartDate}
                readonly
                on:click={() => {
                  showStartDateCalendar = true;
                  showEndDateCalendar = false;
                }}
                placeholder="Start date"
              />
              <div class="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>

              <!-- Start Date Calendar Dropdown -->
              {#if showStartDateCalendar}
                <div class="calendar-dropdown absolute top-full left-0 mt-1 z-50 bg-white rounded-lg shadow-lg border border-gray-200 p-4 w-80">
                  <div class="flex items-center justify-between mb-4">
                    <button
                      on:click={() => navigateCalendar('prev')}
                      class="p-1 rounded hover:bg-gray-100 transition-colors"
                      aria-label="Previous month"
                    >
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    
                    <span class="text-sm font-semibold">
                      {formatCalendarMonth(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth())}
                    </span>

                    <button
                      on:click={() => navigateCalendar('next')}
                      class="p-1 rounded hover:bg-gray-100 transition-colors"
                      aria-label="Next month"
                    >
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>

                  <!-- Day Headers -->
                  <div class="grid grid-cols-7 gap-1 mb-2">
                    {#each Array(7) as _, i}
                      <div class="text-center text-xs font-medium text-gray-500 py-1">
                        {getDayName(i)}
                      </div>
                    {/each}
                  </div>

                  <!-- Calendar Days -->
                  <div class="grid grid-cols-7 gap-1">
                    {#each calendarDays as day, index}
                      <button
                        class={`
                          w-8 h-8 text-xs rounded transition-colors
                          ${!day.isEventDay ? 'text-gray-300 cursor-not-allowed' : 
                            day.isSelected ? 'bg-blue-600 text-white' : 
                            day.isToday ? 'bg-blue-100 text-blue-800 font-semibold' : 
                            'text-gray-700 hover:bg-gray-100'}
                        `}
                        on:click={() => handleDateSelect(day.date, 'start')}
                        disabled={!day.isEventDay}
                      >
                        {new Date(day.date).getDate()}
                      </button>
                    {/each}
                  </div>

                  <!-- Today Button -->
                  <div class="mt-3 pt-3 border-t border-gray-200">
                    <button
                      on:click={goToToday}
                      class="w-full text-xs text-blue-600 hover:text-blue-800 font-medium py-1"
                    >
                      Go to Today
                    </button>
                  </div>
                </div>
              {/if}
            </div>

            <!-- End Date Input with Calendar -->
            <div class="relative">
              <input
                type="text"
                class="date-input w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm cursor-pointer"
                bind:value={selectedEndDate}
                readonly
                on:click={() => {
                  showEndDateCalendar = true;
                  showStartDateCalendar = false;
                }}
                placeholder="End date"
              />
              <div class="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>

              <!-- End Date Calendar Dropdown -->
              {#if showEndDateCalendar}
                <div class="calendar-dropdown absolute top-full right-0 mt-1 z-50 bg-white rounded-lg shadow-lg border border-gray-200 p-4 w-80">
                  <div class="flex items-center justify-between mb-4">
                    <button
                      on:click={() => navigateCalendar('prev')}
                      class="p-1 rounded hover:bg-gray-100 transition-colors"
                      aria-label="Previous month"
                    >
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    
                    <span class="text-sm font-semibold">
                      {formatCalendarMonth(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth())}
                    </span>

                    <button
                      on:click={() => navigateCalendar('next')}
                      class="p-1 rounded hover:bg-gray-100 transition-colors"
                      aria-label="Next month"
                    >
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>

                  <!-- Day Headers -->
                  <div class="grid grid-cols-7 gap-1 mb-2">
                    {#each Array(7) as _, i}
                      <div class="text-center text-xs font-medium text-gray-500 py-1">
                        {getDayName(i)}
                      </div>
                    {/each}
                  </div>

                  <!-- Calendar Days -->
                  <div class="grid grid-cols-7 gap-1">
                    {#each calendarDays as day, index}
                      <button
                        class={`
                          w-8 h-8 text-xs rounded transition-colors
                          ${!day.isEventDay ? 'text-gray-300 cursor-not-allowed' : 
                            day.isSelected ? 'bg-blue-600 text-white' : 
                            day.isToday ? 'bg-blue-100 text-blue-800 font-semibold' : 
                            'text-gray-700 hover:bg-gray-100'}
                        `}
                        on:click={() => handleDateSelect(day.date, 'end')}
                        disabled={!day.isEventDay}
                      >
                        {new Date(day.date).getDate()}
                      </button>
                    {/each}
                  </div>

                  <!-- Today Button -->
                  <div class="mt-3 pt-3 border-t border-gray-200">
                    <button
                      on:click={goToToday}
                      class="w-full text-xs text-blue-600 hover:text-blue-800 font-medium py-1"
                    >
                      Go to Today
                    </button>
                  </div>
                </div>
              {/if}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Current Selection Info -->
    {#if isCustomDateRange && selectedStartDate && selectedEndDate}
      <div class="mb-6 bg-blue-50 border-l-4 border-blue-400 p-4">
        <div class="flex items-center">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-blue-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-blue-700 font-medium">
              Custom Date Range {#if isSingleDayRange}(Single Day){:else}(Multiple Days){/if}
            </p>
            <p class="text-sm text-blue-600">
              {#if isSingleDayRange}
                Viewing data for: {formatDisplayDate(selectedStartDate)}
              {:else}
                Viewing data from: {formatDisplayDate(selectedStartDate)} to {formatDisplayDate(selectedEndDate)}
              {/if}
            </p>
          </div>
        </div>
      </div>
    {:else if eventData?.firestoreData}
      <div class="mb-6 bg-blue-50 border-l-4 border-blue-400 p-4">
        <div class="flex items-center">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-blue-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-blue-700 font-medium">
              {isMultiDay ? 'Multi-day Event' : 'Single-day Event'}
            </p>
            <p class="text-sm text-blue-600">
              {#if isMultiDay}
                Event Period: {eventData.firestoreData.startDate} to {eventData.firestoreData.endDate}
              {:else}
                Event Date: {eventData.firestoreData.startDate} from {eventData.firestoreData.startTime} to {eventData.firestoreData.endTime}
              {/if}
            </p>
          </div>
        </div>
      </div>
    {/if}

    <!-- Metrics Overview -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div class="bg-white rounded-lg shadow p-4">
        <p class="text-sm text-gray-500">Total Sales</p>
        <p class="text-2xl font-bold text-gray-900">RM{totalSales.toFixed(2)}</p>
      </div>
      <div class="bg-white rounded-lg shadow p-4">
        <p class="text-sm text-gray-500">Best Selling Item</p>
        <p class="text-lg font-bold text-gray-900 truncate" title="{itemSalesData.length > 0 ? itemSalesData[0].name : 'No items sold'}">
          {itemSalesData.length > 0 ? itemSalesData[0].name : 'No items sold'}
        </p>
        {#if itemSalesData.length > 0}
          <p class="text-xs text-gray-500 mt-1">{itemSalesData[0].quantity} sold</p>
        {/if}
      </div>
      <div class="bg-white rounded-lg shadow p-4">
        <p class="text-sm text-gray-500">Peak Sale</p>
        <p class="text-2xl font-bold text-gray-900">RM{peakSale.toFixed(2)}</p>
      </div>
      <div class="bg-white rounded-lg shadow p-4">
        <p class="text-sm text-gray-500">Total Orders</p>
        <p class="text-2xl font-bold text-gray-900">{ordersCount}</p>
      </div>
    </div>

    <!-- Sales Chart and Item Distribution -->
    <div class="grid grid-cols-1 {isSingleDayRange ? 'xl:grid-cols-2' : ''} gap-6 mb-6">
      {#key isSingleDayRange}
        <SalesChart 
          {salesData} 
          isMultiDay={!isSingleDayRange}
          title="Sales Performance - {selectedVendor.businessName}" 
        />
      {/key}
      
      {#if isSingleDayRange && itemSalesData.length > 0}
        {#key itemSalesData}
          <PieChart 
            itemData={itemSalesData}
            title="Items Sold Distribution (Today)" 
          />
        {/key}
      {/if}
    </div>

    <!-- Top 3 Item Rankings -->
    {#if itemSalesData.length > 0}
      <div class="bg-white rounded-lg shadow p-6 mb-6">
        <h3 class="text-lg font-semibold text-gray-900 mb-4">Top 3 Selling Items</h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          {#each itemSalesData.slice(0, 3) as item, index}
            <div class={`
              border rounded-lg p-4 transition-all duration-200 hover:shadow-md
              ${index === 0 ? 'border-yellow-300 bg-yellow-50' : 
                index === 1 ? 'border-gray-300 bg-gray-50' : 
                'border-orange-200 bg-orange-50'}
            `}>
              <!-- Rank Badge -->
              <div class="flex items-center justify-between mb-3">
                <span class={`
                  inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold
                  ${index === 0 ? 'bg-yellow-500 text-white' : 
                    index === 1 ? 'bg-gray-500 text-white' : 
                    'bg-orange-500 text-white'}
                `}>
                  {index + 1}
                </span>
                {#if index === 0}
                  <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                    🏆 Best Seller
                  </span>
                {/if}
              </div>
              
              <!-- Item Details -->
              <div class="space-y-2">
                <h4 class="font-semibold text-gray-900 truncate" title={item.name}>
                  {item.name}
                </h4>
                <div class="flex justify-between items-center">
                  <span class="text-2xl font-bold text-gray-900">{item.quantity}</span>
                  <span class="text-sm text-gray-500">sold</span>
                </div>
                <div class="pt-2">
                  <div class="flex justify-between text-sm text-gray-600 mb-1">
                    <span>Market Share</span>
                    <span>{item.percentage}%</span>
                  </div>
                  <div class="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      class={`
                        h-2 rounded-full
                        ${index === 0 ? 'bg-yellow-500' : 
                          index === 1 ? 'bg-gray-500' : 
                          'bg-orange-500'}
                      `}
                      style="width: {item.percentage}%"
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          {/each}
        </div>
        
      </div>
    {:else}
      <!-- No items sold message -->
      <div class="bg-white rounded-lg shadow p-6 mb-6">
        <div class="text-center py-8">
          <svg class="w-12 h-12 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2M4 13h2m8-8V4a1 1 0 00-1-1h-2a1 1 0 00-1 1v1M9 7h6" />
          </svg>
          <h3 class="text-lg font-medium text-gray-900 mb-2">No Items Sold Yet</h3>
          <p class="text-gray-500">
            Item rankings will appear here once customers start purchasing from this vendor.
          </p>
        </div>
      </div>
    {/if}

    <!-- Order Status Summary -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
      <div class="bg-white rounded-lg shadow p-4">
        <h3 class="font-medium text-gray-700 mb-2">Completed Orders</h3>
        <p class="text-2xl font-bold text-green-600">{completedOrdersCount}</p>
      </div>
      <div class="bg-white rounded-lg shadow p-4">
        <h3 class="font-medium text-gray-700 mb-2">Pending Orders</h3>
        <p class="text-2xl font-bold text-yellow-600">{pendingOrdersCount}</p>
      </div>
      <div class="bg-white rounded-lg shadow p-4">
        <h3 class="font-medium text-gray-700 mb-2">Completion Rate</h3>
        <p class="text-2xl font-bold text-blue-600">
          {ordersCount > 0 ? Math.round((completedOrdersCount / ordersCount) * 100) : 0}%
        </p>
      </div>
    </div>

    <!-- Event Information -->
    <div class="bg-gray-50 border-l-4 border-blue-400 p-4 rounded mb-6">
      <h4 class="font-medium text-blue-900 mb-2">Event Information</h4>
      <p class="text-blue-700 text-sm">
        <strong>Event:</strong> {eventData.name}<br>
        <strong>Period:</strong> {eventData.firestoreData.startDate} 
        {#if eventData.firestoreData.startDate !== eventData.firestoreData.endDate}
          to {eventData.firestoreData.endDate}
          <br><strong>Duration:</strong> {availableEventDays.length} {availableEventDays.length === 1 ? 'day' : 'days'}
        {:else}
          ({eventData.firestoreData.startTime} - {eventData.firestoreData.endTime})
        {/if}
      </p>
    </div>

    <!-- Vendor Contact Information -->
    <div class="bg-white rounded-lg shadow p-6">
      <h3 class="text-lg font-medium mb-4">Contact Information</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        {#if selectedVendor.contactEmail}
          <div>
            <p class="text-sm text-gray-500">Email</p>
            <p class="text-gray-900">{selectedVendor.contactEmail}</p>
          </div>
        {/if}
        {#if selectedVendor.contactPhone}
          <div>
            <p class="text-sm text-gray-500">Phone</p>
            <p class="text-gray-900">{selectedVendor.contactPhone}</p>
          </div>
        {/if}
        {#if selectedVendor.socialLinks?.website}
          <div>
            <p class="text-sm text-gray-500">Website</p>
            <a href={selectedVendor.socialLinks.website} target="_blank" class="text-blue-600 hover:underline break-all">
              {selectedVendor.socialLinks.website}
            </a>
          </div>
        {/if}
        {#if selectedVendor.socialLinks?.instagram}
          <div>
            <p class="text-sm text-gray-500">Instagram</p>
            <a href={selectedVendor.socialLinks.instagram} target="_blank" class="text-blue-600 hover:underline break-all">
              {selectedVendor.socialLinks.instagram}
            </a>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .vendor-analytics {
    min-height: 400px;
  }
</style>