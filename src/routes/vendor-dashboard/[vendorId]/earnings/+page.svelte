<!-- src/routes/vendor-dashboard/[vendorId]/earnings/+page.svelte -->
<script lang="ts">
  import SalesChart from '$features/vendorDashboard/components/SalesChart.svelte';
  import PieChart from '$features/vendorDashboard/components/PieChart.svelte';
  import MetricCard from '$features/vendorDashboard/components/MetricCard.svelte';
  import EventSwitcher from '$features/vendorDashboard/components/EventSwitcher.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import { getFirestore, collection, query, where, onSnapshot, doc, getDoc, getDocs } from 'firebase/firestore';
  import type { Vendor } from '$features/shared/types/vendor';
  import { selectedEventId, currentEvent, initializeEventContext } from '$lib/stores/vendorEventContext';
  
  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
  };

  const { vendorData, isAdmin, eventId: initialEventId } = data;
  const vendorId = vendorData.id;
  const businessName = vendorData.businessName || 'Your Business Name';
  
  // Current active event for earnings management - now uses store
  let currentEventName = '';
  let loadingCurrentEvent = false;
  
  // Reactive statement to track selected event from store
  $: currentEventId = $selectedEventId;
  $: {
    if ($currentEvent) {
      currentEventName = $currentEvent.title;
      console.log('DEBUG Earnings: Current event name updated:', currentEventName);
    }
  }
  
  // Track if event details have been loaded to prevent duplicate calls
  let eventDetailsLoaded = false;
  let lastLoadedEventId: string | null = null;
  
  // Reactive statement to reload data when event changes
  $: {
    if (currentEventId && currentEventId !== lastLoadedEventId) {
      console.log('DEBUG Earnings: Event changed, loading details:', currentEventId);
      lastLoadedEventId = currentEventId;
      loadCurrentEventDetails().then(() => {
        if (allPayments.length > 0) {
          processPaymentData(allPayments);
        }
      });
    }
  }
  
  let salesData: { date: string; amount: number }[] = [];
  let isLoading = true;
  let error: string | null = null;
  let unsubscribe: () => void;
  
  // Metrics
  let totalSales = 0;
  let averageSale = 0;
  let peakSales = 0;
  let ordersCount = 0;
  let completedOrdersCount = 0;
  let pendingOrdersCount = 0;
  
  let allPayments: any[] = [];
  
  // Item sales data for pie chart
  let itemSalesData: { name: string; quantity: number; percentage: number }[] = [];
  
  // Selected event data for UI display
  let selectedEventData: any = null;
  
  // Date range selector using event days
  let availableEventDays: string[] = []; // Array of dates in YYYY-MM-DD format
  let selectedStartDate: string = '';
  let selectedEndDate: string = '';
  let isCustomDateRange = false;
  let isSingleDayRange = false;
  
  // Calendar dropdown state
  let showStartDateCalendar = false;
  let showEndDateCalendar = false;
  let currentCalendarDate = new Date();
  
  // Chart view toggle
  let currentChartView: 'bar' | 'pie' = 'bar';
  
  // Timezone helper functions
  function toMalaysiaTime(date: Date): Date {
    return new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kuala_Lumpur' }));
  }
  
  function isSameDayMalaysiaTime(date1: Date, date2: Date): boolean {
    const malaysiaDate1 = toMalaysiaTime(date1);
    const malaysiaDate2 = toMalaysiaTime(date2);
    return malaysiaDate1.toDateString() === malaysiaDate2.toDateString();
  }
  
  function getMalaysiaDateString(date: Date): string {
    const malaysiaDate = toMalaysiaTime(date);
    const year = malaysiaDate.getFullYear();
    const month = String(malaysiaDate.getMonth() + 1).padStart(2, '0');
    const day = String(malaysiaDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
  function getMalaysiaHour(date: Date): number {
    return toMalaysiaTime(date).getHours();
  }

  /**
   * Load current event details
   */
  const loadCurrentEventDetails = async () => {
    const eventId = currentEventId || $selectedEventId;
    if (!eventId) {
      console.log('DEBUG Earnings: No event ID available');
      return;
    }
    
    try {
      loadingCurrentEvent = true;
      console.log('DEBUG Earnings: Loading event details for:', eventId);
      
      const db = getFirestore();
      const eventDoc = await getDoc(doc(db, 'events', eventId));
      if (eventDoc.exists()) {
        const eventData = eventDoc.data();
        currentEventName = eventData.title || 'Unknown Event';
        console.log('DEBUG Earnings: Event data loaded:', eventData.title);
        
        // Set up event date range
        if (eventData.startDate && eventData.endDate) {
          // Handle both Firestore Timestamp and string dates
          let startDate: Date;
          let endDate: Date;
          let startDateString: string;
          let endDateString: string;
          
          if (typeof eventData.startDate.toDate === 'function') {
            // Firestore Timestamp
            startDate = eventData.startDate.toDate();
            endDate = eventData.endDate.toDate();
            startDateString = getMalaysiaDateString(startDate);
            endDateString = getMalaysiaDateString(endDate);
          } else {
            // String dates
            startDate = new Date(eventData.startDate);
            endDate = new Date(eventData.endDate);
            startDateString = eventData.startDate;
            endDateString = eventData.endDate;
          }
          
          // Store selected event data for UI
          selectedEventData = {
            eventId: eventId,
            eventName: eventData.title || 'Unknown Event',
            startDate: startDateString,
            endDate: endDateString,
            startTime: eventData.startTime || '00:00',
            endTime: eventData.endTime || '23:59',
            isMultiDay: startDateString !== endDateString
          };
          
          // Generate array of event dates
          availableEventDays = generateEventDays(startDateString, endDateString);
          
          // Set default date range to full event if not in custom mode
          if (!isCustomDateRange) {
            selectedStartDate = availableEventDays[0] || '';
            selectedEndDate = availableEventDays[availableEventDays.length - 1] || '';
            isSingleDayRange = availableEventDays.length === 1;
          }
          
          // Set calendar to show the event month
          currentCalendarDate = startDate;
          
          console.log('DEBUG Earnings: Current event details loaded:', { 
            eventId, 
            currentEventName,
            availableEventDays: availableEventDays.length,
            selectedStartDate,
            selectedEndDate,
            selectedEventData
          });
          
          eventDetailsLoaded = true;
          
          // Trigger metrics update if we have payment data
          if (allPayments.length > 0) {
            updateMetrics();
          }
        } else {
          console.log('DEBUG Earnings: Event has no date range');
        }
      } else {
        console.error('DEBUG Earnings: Event document not found for eventId:', eventId);
        console.log('DEBUG Earnings: This event may have been deleted or the vendor no longer has access');
        // Clear the invalid event selection
        currentEventName = '';
        selectedEventData = null;
        availableEventDays = [];
      }
    } catch (error) {
      console.error('Error loading current event details:', error);
    } finally {
      loadingCurrentEvent = false;
    }
  };

  // Fetch event details from Firestore
  async function fetchEventDetails(eventId: string) {
    try {
      const db = getFirestore();
      const eventDoc = await getDoc(doc(db, 'events', eventId));
      if (eventDoc.exists()) {
        return eventDoc.data();
      }
      return null;
    } catch (err) {
      console.error('Error fetching event details:', err);
      return null;
    }
  }

  // Helper function to normalize dates to YYYY-MM-DD format
  function normalizeDate(dateString: string): string {
    const date = new Date(dateString);
    return getMalaysiaDateString(date);
  }

  // Generate all dates between start and end date
  function generateEventDays(startDate: string, endDate: string): string[] {
    const days: string[] = [];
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
    
    console.log('Generating event days:', {
      startDate,
      endDate,
      startMalaysia: startMalaysia.toISOString(),
      endMalaysia: endMalaysia.toISOString(),
      daysDiff
    });
    
    for (let i = 0; i < daysDiff; i++) {
      const currentDate = new Date(startMalaysia);
      currentDate.setDate(startMalaysia.getDate() + i);
      const dateString = getMalaysiaDateString(currentDate);
      days.push(dateString);
    }
    
    console.log('Generated event days:', days);
    return days;
  }

  // Calendar functions (FIXED VERSION)
  function generateCalendarDays(year: number, month: number): { date: string; isEventDay: boolean; isSelected: boolean; isToday: boolean }[] {
    const days: { date: string; isEventDay: boolean; isSelected: boolean; isToday: boolean }[] = [];
    
    // First day of the month in Malaysia time
    const firstDay = new Date(year, month, 1);
    const firstDayMalaysia = toMalaysiaTime(firstDay);
    
    // Last day of the month in Malaysia time
    const lastDay = new Date(year, month + 1, 0);
    const lastDayMalaysia = toMalaysiaTime(lastDay);
    
    // Days from previous month to show
    const startDay = firstDayMalaysia.getDay(); // 0 = Sunday, 1 = Monday, etc.
    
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
      
      // Only include if it's within the event days
      const isEventDay = availableEventDays.includes(dateString);
      
      // Check if this date is selected (FIXED: Use normalized comparison)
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
      
      // Only include if it's within the event days
      const isEventDay = availableEventDays.includes(dateString);
      
      // Check if this date is selected (FIXED: Use normalized comparison)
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
    
    // Add days from next month to complete the grid (6 rows)
    const totalCells = 42; // 6 rows * 7 days
    const nextMonthDays = totalCells - days.length;
    
    for (let i = 1; i <= nextMonthDays; i++) {
      const date = new Date(year, month + 1, i);
      const dateString = getMalaysiaDateString(date);
      
      // Only include if it's within the event days
      const isEventDay = availableEventDays.includes(dateString);
      
      // Check if this date is selected (FIXED: Use normalized comparison)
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

  function handleDateSelect(dateString: string, calendarType: 'start' | 'end') {
    if (!availableEventDays.includes(dateString)) return;
    
    if (calendarType === 'start') {
      selectedStartDate = dateString;
      // If end date is before start date, clear end date
      if (selectedEndDate && new Date(selectedEndDate) < new Date(selectedStartDate)) {
        selectedEndDate = '';
      }
      showStartDateCalendar = false;
    } else {
      selectedEndDate = dateString;
      // If start date is after end date, clear start date
      if (selectedStartDate && new Date(selectedStartDate) > new Date(selectedEndDate)) {
        selectedStartDate = '';
      }
      showEndDateCalendar = false;
    }
    
    // If both dates are selected, enable custom range
    if (selectedStartDate && selectedEndDate) {
      isCustomDateRange = true;
      isSingleDayRange = selectedStartDate === selectedEndDate;
    }
    
    updateMetrics();
  }

  function navigateCalendar(direction: 'prev' | 'next') {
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

  function formatCalendarMonth(year: number, month: number): string {
    const date = new Date(year, month);
    return date.toLocaleDateString([], { 
      year: 'numeric', 
      month: 'long' 
    });
  }

  function getDayName(dayIndex: number): string {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[dayIndex];
  }

  // Close calendar when clicking outside
  function handleClickOutside(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.calendar-dropdown') && !target.closest('.date-input')) {
      showStartDateCalendar = false;
      showEndDateCalendar = false;
    }
  }

  // Process item sales data for pie chart
  function updateItemSalesData(completedPayments: any[]) {
    console.log('Updating item sales data with', completedPayments.length, 'payments');
    
    const itemMap = new Map();
    let totalItems = 0;

    // Aggregate item quantities from completed payments
    completedPayments.forEach(payment => {
      if (payment.items && Array.isArray(payment.items)) {
        payment.items.forEach((item: any) => {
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

    // Convert to array and calculate percentages
    itemSalesData = Array.from(itemMap.entries()).map(([name, quantity]) => ({
      name,
      quantity,
      percentage: totalItems > 0 ? Math.round((quantity / totalItems) * 100) : 0
    }));

    // Sort by quantity descending
    itemSalesData.sort((a, b) => b.quantity - a.quantity);

    console.log('Item sales data updated:', itemSalesData);
  }

  // Process payment data and update metrics
  async function processPaymentData(payments: any[]) {
    // Filter for this vendor
    const vendorPayments = payments.filter(payment => payment.vendorId === vendorId);

    // Store all payments for later reprocessing
    allPayments = vendorPayments;

    // If we have a current event selected, also load event details for date range functionality
    if (currentEventId) {
      try {
        const db = getFirestore();
        const eventDoc = await getDoc(doc(db, 'events', currentEventId));
        if (eventDoc.exists()) {
          const eventData = eventDoc.data();
          selectedEventData = {
            eventId: currentEventId,
            eventName: eventData.title || 'Unknown Event',
            startDate: eventData.startDate,
            endDate: eventData.endDate,
            startTime: eventData.startTime,
            endTime: eventData.endTime,
            isMultiDay: eventData.startDate !== eventData.endDate
          };
          
          // Generate available days for the current event
          if (eventData.startDate && eventData.endDate) {
            availableEventDays = generateEventDays(eventData.startDate, eventData.endDate);
            
            // Set default date range to the entire event if not in custom mode
            if (!isCustomDateRange) {
              selectedStartDate = eventData.startDate;
              selectedEndDate = eventData.endDate;
            }
            
            // Set calendar to show the event month
            const eventStartDate = new Date(eventData.startDate);
            currentCalendarDate = eventStartDate;
          }
        }
      } catch (error) {
        console.error('Error loading current event details:', error);
      }
    }
    
    // Update metrics
    updateMetrics();
  }

  function updateMetrics() {
    console.log('Updating metrics...', { selectedStartDate, selectedEndDate, isCustomDateRange, currentEventId });
    
    let filteredPayments = allPayments;
    
    // Filter by current event first
    if (currentEventId) {
      filteredPayments = allPayments.filter(payment => payment.eventId === currentEventId);
    }
    
    // Use custom date range if we're in custom range mode and have valid dates
    if (isCustomDateRange && selectedStartDate && selectedEndDate) {
      console.log('Using custom date range:', selectedStartDate, 'to', selectedEndDate);
      
      // Use normalized dates for filtering to ensure consistency
      const normalizedStartDate = normalizeDate(selectedStartDate);
      const normalizedEndDate = normalizeDate(selectedEndDate);
      
      // Create start and end dates in Malaysia time for proper comparison
      const startDate = new Date(normalizedStartDate);
      startDate.setHours(0, 0, 0, 0); // Start of day Malaysia time
      
      const endDate = new Date(normalizedEndDate);
      endDate.setHours(23, 59, 59, 999); // End of day Malaysia time
      
      console.log('Filtering dates (Malaysia time):', {
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        startMalaysia: toMalaysiaTime(startDate).toString(),
        endMalaysia: toMalaysiaTime(endDate).toString()
      });
      
      filteredPayments = filteredPayments.filter(payment => {
        try {
          const paymentDate = new Date(payment.createdAt);
          const malaysiaPaymentDate = toMalaysiaTime(paymentDate);
          
          // Compare Malaysia time payment date with Malaysia time range
          const isInRange = malaysiaPaymentDate >= startDate && malaysiaPaymentDate <= endDate;
          
          if (isInRange) {
            console.log('Payment included:', {
              billplzId: payment.billplzId,
              utc: payment.createdAt,
              malaysiaTime: malaysiaPaymentDate.toString(),
              amount: payment.amount
            });
          }
          
          return isInRange;
        } catch (err) {
          console.error('Error filtering payment by date:', err);
          return false;
        }
      });
      
      console.log('Single day range:', isSingleDayRange, 'Filtered payments:', filteredPayments.length);
    } else if (selectedEventData) {
      isSingleDayRange = !selectedEventData?.isMultiDay;
    } else {
      isSingleDayRange = false;
    }

    // Calculate metrics
    ordersCount = filteredPayments.length;
    // Accept both 'completed' and 'paid' as valid completed statuses
    completedOrdersCount = filteredPayments.filter(p => p.status === 'completed' || p.status === 'paid').length;
    pendingOrdersCount = filteredPayments.filter(p => p.status === 'pending').length;
    
    // Calculate sales from completed/paid orders only
    const completedPayments = filteredPayments.filter(p => p.status === 'completed' || p.status === 'paid');
    totalSales = completedPayments.reduce((sum, payment) => sum + payment.amount, 0);
    averageSale = completedPayments.length > 0 ? totalSales / completedPayments.length : 0;
    peakSales = completedPayments.length > 0 ? Math.max(...completedPayments.map(p => p.amount)) : 0;

    console.log('Metrics calculated:', { 
      totalSales, 
      ordersCount, 
      completedOrdersCount,
      filteredPaymentsCount: filteredPayments.length,
      completedPaymentsCount: completedPayments.length,
      currentEventId
    });

    // Generate sales data for chart and item data for pie chart
    updateChartData(completedPayments);
    updateItemSalesData(completedPayments);
  }

  function updateChartData(completedPayments: any[]) {
    console.log('Updating chart data with', completedPayments.length, 'completed payments');
    
    const chartData: { date: string; amount: number }[] = [];
    
    if (isCustomDateRange && selectedStartDate && selectedEndDate) {
      // Custom date range logic
      const start = new Date(selectedStartDate);
      const end = new Date(selectedEndDate);
      
      if (isSingleDayRange) {
        // Single day: group by hour (00:00 to 23:59)
        updateSingleDayChartData(completedPayments, start, chartData);
      } else {
        // Multi-day: group by day
        updateMultiDayChartData(completedPayments, start, end, chartData);
      }
    } else if (selectedEventData) {
      // Event-based logic
      const { startDate, endDate, startTime, endTime, isMultiDay } = selectedEventData;
      
      if (isMultiDay) {
        updateMultiDayChartData(completedPayments, new Date(startDate), new Date(endDate), chartData);
      } else {
        updateSingleDayChartData(completedPayments, new Date(startDate), chartData, startTime, endTime);
      }
    } else {
      // If no event selected and no custom range, show all data grouped by day
      if (completedPayments.length > 0) {
        // Find the date range of all payments using Malaysia time
        const allDates = completedPayments.map(p => getMalaysiaDateString(new Date(p.createdAt)));
        const uniqueDates = [...new Set(allDates)].sort();
        
        if (uniqueDates.length === 1) {
          // Single day
          updateSingleDayChartData(completedPayments, new Date(uniqueDates[0]), chartData);
        } else {
          // Multiple days
          const startDate = new Date(Math.min(...uniqueDates.map(d => new Date(d).getTime())));
          const endDate = new Date(Math.max(...uniqueDates.map(d => new Date(d).getTime())));
          updateMultiDayChartData(completedPayments, startDate, endDate, chartData);
        }
      }
    }
    
    salesData = chartData;
    console.log('Chart data updated:', chartData.length, 'data points');
  }

  function updateMultiDayChartData(completedPayments: any[], start: Date, end: Date, chartData: { date: string; amount: number }[]) {
    // Helper function to get Malaysia date string (YYYY-MM-DD)
    function getMalaysiaDateKey(date: Date): string {
      return getMalaysiaDateString(date);
    }

    // Calculate number of days between start and end (inclusive)
    const timeDiff = end.getTime() - start.getTime();
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24)) + 1;
    
    // Initialize daily sales using Malaysia date strings
    const dailySales: { [date: string]: number } = {};
    for (let i = 0; i < daysDiff; i++) {
      const currentDate = new Date(start);
      currentDate.setDate(start.getDate() + i);
      const dateKey = getMalaysiaDateKey(currentDate);
      dailySales[dateKey] = 0;
    }

    // Aggregate sales by date (using Malaysia timezone)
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

    // Convert to chart data format
    for (let i = 0; i < daysDiff; i++) {
      const currentDate = new Date(start);
      currentDate.setDate(start.getDate() + i);
      const dateKey = getMalaysiaDateKey(currentDate);
      
      // Create date at noon Malaysia time for consistent display
      const chartDate = new Date(currentDate);
      chartDate.setHours(12, 0, 0, 0); // Set to noon for consistent daily display
      
      chartData.push({
        date: chartDate.toISOString(),
        amount: dailySales[dateKey] || 0
      });
    }
  }

  function updateSingleDayChartData(
    completedPayments: any[], 
    eventDate: Date, 
    chartData: { date: string; amount: number }[],
    startTime: string = '00:00',
    endTime: string = '23:59'
  ) {
    console.log('Processing single day chart data for:', getMalaysiaDateString(eventDate));
    
    // Parse start and end times
    const [startHour, startMinute] = startTime.split(':').map(Number);
    const [endHour, endMinute] = endTime.split(':').map(Number);
    
    const startDateTime = new Date(eventDate);
    startDateTime.setHours(startHour, startMinute, 0, 0);
    
    const endDateTime = new Date(eventDate);
    endDateTime.setHours(endHour, endMinute, 0, 0);
    
    // Calculate number of hours in the full day (00:00 to 23:59)
    const hoursDiff = 24;
    
    // Initialize hourly sales for all 24 hours
    const hourlySales: { [hour: string]: number } = {};
    for (let i = 0; i < hoursDiff; i++) {
      const hourTime = new Date(startDateTime);
      hourTime.setHours(i, 0, 0, 0);
      hourlySales[hourTime.toISOString()] = 0;
    }

    // Aggregate sales by hour using Malaysia time
    completedPayments.forEach(payment => {
      try {
        const paymentDate = new Date(payment.createdAt);
        
        // Check if payment is on the same day using Malaysia time
        const isSameDay = isSameDayMalaysiaTime(paymentDate, eventDate);
        
        if (isSameDay) {
          // Get the hour in Malaysia time
          const malaysiaHour = getMalaysiaHour(paymentDate);
          
          // Find the hour slot
          const hourTime = new Date(eventDate);
          hourTime.setHours(malaysiaHour, 0, 0, 0);
          
          const hourKey = hourTime.toISOString();
          if (hourlySales.hasOwnProperty(hourKey)) {
            hourlySales[hourKey] += payment.amount;
          } else {
            // Create hour slot if it doesn't exist
            hourlySales[hourKey] = payment.amount;
          }
        }
      } catch (err) {
        console.error('Error processing payment date:', err, payment);
      }
    });

    // Convert to chart data format - ensure all 24 hours are included
    for (let i = 0; i < hoursDiff; i++) {
      const hourTime = new Date(eventDate);
      hourTime.setHours(i, 0, 0, 0);
      
      const hourKey = hourTime.toISOString();
      chartData.push({
        date: hourKey,
        amount: hourlySales[hourKey] || 0
      });
    }

    // Sort by time to ensure chronological order
    chartData.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  // Format date for display
  function formatDisplayDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString([], { 
      weekday: 'short', 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  }

  onMount(async () => {
    try {
      const db = getFirestore();
      
      // Get available events for context initialization
      const applicationsQuery = query(
        collection(db, 'vendorApplications'),
        where('userId', '==', vendorId),
        where('status', '==', 'approved')
      );
      
      const applicationsSnapshot = await getDocs(applicationsQuery);
      const eventIds = applicationsSnapshot.docs.map(doc => doc.data().eventId);
      console.log('DEBUG Earnings: Found vendor applications:', applicationsSnapshot.docs.length, 'Event IDs:', eventIds);
      
      const events = [];
      for (const eventId of eventIds) {
        try {
          const eventDoc = await getDoc(doc(db, 'events', eventId));
          if (eventDoc.exists()) {
            events.push({
              id: eventId,
              title: eventDoc.data().title || 'Unknown Event'
            });
          }
        } catch (err) {
          console.warn('Error loading event for context:', eventId, err);
        }
      }
      
      // Initialize event context
      console.log('DEBUG Earnings: Initializing event context with events:', events.length, 'initialEventId:', initialEventId);
      // Only use initialEventId if it exists in the events list
      const validInitialEventId = events.some(e => e.id === initialEventId) ? initialEventId : null;
      if (initialEventId && !validInitialEventId) {
        console.warn('DEBUG Earnings: initialEventId', initialEventId, 'not found in vendor events, will use first available event');
      }
      initializeEventContext(vendorId, validInitialEventId, events);
      
      // Wait a tick for the store to update
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Load initial event details - use $selectedEventId to get the store value
      const initialEvent = $selectedEventId;
      console.log('DEBUG Earnings: Initial event from store:', initialEvent);
      console.log('DEBUG Earnings: Store state:', { selectedEventId: $selectedEventId, currentEvent: $currentEvent });
      
      if (initialEvent) {
        lastLoadedEventId = initialEvent;
        await loadCurrentEventDetails();
      } else {
        console.log('DEBUG Earnings: No initial event selected - events available:', events);
        // If no event selected but we have events, the store should have set one
        if (events.length > 0) {
          console.warn('DEBUG Earnings: Events exist but none selected. Check initializeEventContext.');
        }
      }
      
      const paymentsRef = collection(db, 'fnbpayment');

      // Query all payments (we'll filter by vendorId in processPaymentData)
      const paymentsQuery = query(paymentsRef);

      // Set up real-time listener
      unsubscribe = onSnapshot(paymentsQuery, async (snapshot) => {
        const payments: any[] = [];
        snapshot.forEach((doc) => {
          payments.push({
            id: doc.id,
            ...doc.data()
          });
        });

        await processPaymentData(payments);
        isLoading = false;
      });

      // Add click outside listener
      document.addEventListener('click', handleClickOutside);
    } catch (err) {
      console.error('Error fetching payment data:', err);
      error = 'Failed to load earnings data';
      isLoading = false;
    }
  });

  onDestroy(() => {
    if (unsubscribe) unsubscribe();
    document.removeEventListener('click', handleClickOutside);
  });

  // Reactive statement for date range changes
  $: if ((selectedStartDate || selectedEndDate) && allPayments.length > 0) {
    console.log('Date range reactive update:', selectedStartDate, selectedEndDate);
    // Use a small timeout to ensure the values are properly set
    setTimeout(() => {
      handleDateRangeChange();
    }, 0);
  }

  // Reactive statement for event changes
  $: if (currentEventId && allPayments.length > 0 && !isCustomDateRange) {
    console.log('Event reactive update:', currentEventId);
    // Use a small timeout to ensure the values are properly set
    setTimeout(() => {
      updateMetrics();
    }, 0);
  }

  function handleDateRangeChange() {
    console.log('Date range changed:', selectedStartDate, 'to', selectedEndDate);
    
    // Only proceed if BOTH dates are selected
    if (selectedStartDate && selectedEndDate) {
      // Normalize dates to YYYY-MM-DD format for comparison
      const normalizedStartDate = normalizeDate(selectedStartDate);
      const normalizedEndDate = normalizeDate(selectedEndDate);
      
      // Validate that end date is not before start date
      const startDate = new Date(normalizedStartDate);
      const endDate = new Date(normalizedEndDate);
      
      if (endDate < startDate) {
        alert('End date cannot be before start date');
        // Reset to valid values
        if (selectedEventData) {
          selectedStartDate = selectedEventData.startDate;
          selectedEndDate = selectedEventData.endDate;
        }
        return;
      }

      // Check if we're using custom dates (not the default event dates)
      const isUsingDefaultDates = selectedEventData && 
        normalizedStartDate === normalizeDate(selectedEventData.startDate) && 
        normalizedEndDate === normalizeDate(selectedEventData.endDate);
      
      isCustomDateRange = !isUsingDefaultDates;
      
      // Check if it's a single day range using normalized dates
      isSingleDayRange = normalizedStartDate === normalizedEndDate;
      
      console.log('Normalized dates:', normalizedStartDate, normalizedEndDate);
      console.log('Custom range mode:', isCustomDateRange, 'Single day:', isSingleDayRange);
      updateMetrics();
    }
  }

  // Get current calendar days for display
  $: calendarDays = generateCalendarDays(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth());
  
  // Debug reactive values
  $: console.log('DEBUG Earnings Reactive:', { 
    currentEventId, 
    currentEventName, 
    availableEventDays: availableEventDays.length,
    selectedStartDate,
    selectedEndDate,
    isLoading,
    eventDetailsLoaded
  });
</script>

<svelte:head>
  <title>City Services - Earnings</title>
</svelte:head>

<main class="min-h-screen bg-gray-50 pt-20">
  <!-- Header -->
  <div class="bg-white border-b border-gray-100">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
    <!-- Left: Title -->
    <div class="md:w-1/3">
      <h1 class="text-2xl font-bold whitespace-nowrap">Sales & Earnings for {businessName}</h1>
    </div>
    
    <!-- Center: Event Switcher -->
    {#if currentEventId && currentEventName}
      <div class="md:w-1/3 flex justify-center">
        <div class="bg-gray-100 rounded-lg pl-3 pr-20 py-1">
          <EventSwitcher {vendorId} size="md" />
        </div>
      </div>
    {:else}
      <div class="md:w-1/3 flex justify-center">
        <div class="text-sm text-gray-500">
          {#if isLoading}
            Loading events...
          {:else if currentEventId && !currentEventName}
            Event not found
          {:else}
            No events available
          {/if}
        </div>
      </div>
    {/if}
    
    <!-- Right: Date Range Selector -->
    <div class="md:w-1/3 flex justify-end">
      <div class="bg-white rounded-lg shadow p-4 w-full max-w-md relative">
        <label for="start-date-input" class="block text-sm font-medium text-gray-700 mb-2">
          Quick Date Range:
        </label>
        <div class="grid grid-cols-2 gap-2">
          <!-- Start Date Input -->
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
            {#if showStartDateCalendar && currentEventId}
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

          <!-- End Date Input -->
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
            {#if showEndDateCalendar && currentEventId}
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
        {#if !currentEventId}
          <p class="text-xs text-gray-500 mt-1">Select an event first</p>
        {/if}
      </div>
    </div>
  </div>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    {#if error}
    <div class="bg-red-50 border-l-4 border-red-400 p-4 mb-4">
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
  {/if}
  
  {#if isLoading}
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {#each { length: 4 } as _}
        <div class="bg-white rounded-lg shadow p-4 h-32 animate-pulse"></div>
      {/each}
    </div>
    <div class="bg-white rounded-lg shadow p-4 h-96 animate-pulse"></div>
  {:else}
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
    {:else if currentEventId && selectedEventData}
      <div class="mb-6 bg-blue-50 border-l-4 border-blue-400 p-4">
        <div class="flex items-center">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-blue-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-blue-700 font-medium">
              {selectedEventData.isMultiDay ? 'Multi-day Event' : 'Single-day Event'}
            </p>
            <p class="text-sm text-blue-600">
              {#if selectedEventData.isMultiDay}
                Event Period: {selectedEventData.startDate} to {selectedEventData.endDate}
              {:else}
                Event Date: {selectedEventData.startDate} from {selectedEventData.startTime} to {selectedEventData.endTime}
              {/if}
            </p>
          </div>
        </div>
      </div>
    {:else if !loadingCurrentEvent && !currentEventId}
      <div class="mb-6 bg-yellow-50 border-l-4 border-yellow-400 p-4">
        <div class="flex">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-yellow-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-yellow-700">
              Please select an event from the overview page to view your earnings data.
            </p>
          </div>
        </div>
      </div>
    {:else if currentEventId && totalSales === 0 && !isLoading}
      <!-- No earnings available for this event -->
      <div class="mb-6 bg-blue-50 border-l-4 border-blue-400 p-6 rounded-lg">
        <div class="text-center">
          <svg class="w-12 h-12 mx-auto text-blue-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h3 class="text-lg font-medium text-gray-900 mb-2">No Earnings Yet</h3>
          <p class="text-gray-600 mb-4">
            You haven't received any payments for <span class="font-semibold">{currentEventName}</span> yet.
          </p>
          <p class="text-sm text-gray-500">
            Earnings data will appear here once customers start purchasing from your menu for this event.
          </p>
        </div>
      </div>
    {/if}

    {#if (currentEventId && selectedEventData) || (isCustomDateRange && selectedStartDate && selectedEndDate)}
      <!-- Main Content Area with Metrics and Charts -->
      <div class="space-y-6">
        <!-- Metrics and Chart Row -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Metrics Cards - Left Side -->
          <div class="lg:col-span-1 space-y-3">
            <div class="grid grid-cols-2 gap-3">
              <!-- Total Sales -->
              <div class="bg-white rounded-lg shadow p-3">
                <p class="text-xs text-gray-500 mb-1">Total Sales</p>
                <p class="text-base font-bold text-gray-900">RM{totalSales.toFixed(2)}</p>
                <div class="text-lg mt-1">💰</div>
              </div>
              
              <!-- Best Seller -->
              <div class="bg-white rounded-lg shadow p-3">
                <p class="text-xs text-gray-500 mb-1">Best Seller</p>
                <p class="text-xs font-bold text-gray-900 truncate" title="{itemSalesData.length > 0 ? itemSalesData[0].name : 'No items'}">
                  {itemSalesData.length > 0 ? itemSalesData[0].name : 'No items'}
                </p>
                <p class="text-xs text-gray-600 mt-1">
                  {#if itemSalesData.length > 0}
                    {itemSalesData[0].quantity} sold
                  {:else}
                    0 sold
                  {/if}
                </p>
                <div class="text-lg mt-1">🏆</div>
              </div>
              
              <!-- Peak Sale -->
              <div class="bg-white rounded-lg shadow p-3">
                <p class="text-xs text-gray-500 mb-1">Peak Sale</p>
                <p class="text-base font-bold text-gray-900">RM{peakSales.toFixed(2)}</p>
                <div class="text-lg mt-1">🚀</div>
              </div>
              
              <!-- Total Orders -->
              <div class="bg-white rounded-lg shadow p-3">
                <p class="text-xs text-gray-500 mb-1">Total Orders</p>
                <p class="text-base font-bold text-gray-900">{ordersCount}</p>
                <div class="text-lg mt-1">🛒</div>
              </div>
            </div>
            
            <!-- Order Status Summary -->
            <div class="bg-white rounded-lg shadow p-3">
              <h3 class="font-medium text-gray-700 text-xs mb-2">Order Summary</h3>
              <div class="space-y-2">
                <div class="flex justify-between items-center">
                  <span class="text-xs text-gray-600">Completed</span>
                  <span class="text-sm font-bold text-lime-600">{completedOrdersCount}</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="text-xs text-gray-600">Pending</span>
                  <span class="text-sm font-bold text-yellow-600">{pendingOrdersCount}</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="text-xs text-gray-600">Completion</span>
                  <span class="text-sm font-bold text-blue-600">
                    {ordersCount > 0 ? Math.round((completedOrdersCount / ordersCount) * 100) : 0}%
                  </span>
                </div>
              </div>
            </div>

            <!-- Top Selling Items -->
            {#if itemSalesData.length > 0}
              <div class="bg-white rounded-lg shadow p-3">
                <h3 class="font-medium text-gray-700 text-xs mb-2">Top Selling Items</h3>
                <div class="space-y-2 max-h-40 overflow-y-auto">
                  {#each itemSalesData.slice(0, 3) as item, index}
                    <div class="flex items-center justify-between text-xs p-2 rounded hover:bg-gray-50">
                      <div class="flex items-center space-x-2 flex-1 min-w-0">
                        <!-- Rank Badge with Color Coding -->
                        <span class={`
                          inline-flex items-center justify-center w-5 h-5 rounded-full text-xs font-bold flex-shrink-0
                          ${index === 0 ? 'bg-yellow-500 text-white' : 
                            index === 1 ? 'bg-gray-500 text-white' : 
                            'bg-orange-500 text-white'}
                        `}>
                          {index + 1}
                        </span>
                        <span class="truncate flex-1" title={item.name}>{item.name}</span>
                      </div>
                      <span class="font-semibold text-gray-900 whitespace-nowrap ml-2">{item.quantity} sold</span>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </div>
          
          <!-- Chart Area - Right Side -->
          <div class="lg:col-span-2">
            <!-- Chart View Toggle - Only show when pie chart is available -->
            {#if isSingleDayRange && itemSalesData.length > 0}
              <div class="bg-white rounded-lg shadow p-4 mb-4">
                <div class="flex justify-between items-center">
                  <h3 class="font-medium text-lg">
                    {currentChartView === 'bar' ? 'Sales Performance' : 'Items Sold Distribution'}
                  </h3>
                  <div class="flex items-center gap-2">
                    <span class="text-sm text-gray-600 mr-2">View:</span>
                    <div class="flex bg-gray-100 rounded-lg p-1">
                      <button
                        class={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                          currentChartView === 'bar' 
                            ? 'bg-blue-600 text-white shadow' 
                            : 'text-gray-600 hover:text-gray-800'
                        }`}
                        on:click={() => currentChartView = 'bar'}
                      >
                        Sales Chart
                      </button>
                      <button
                        class={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                          currentChartView === 'pie' 
                            ? 'bg-blue-600 text-white shadow' 
                            : 'text-gray-600 hover:text-gray-800'
                        }`}
                        on:click={() => currentChartView = 'pie'}
                      >
                        Item Distribution
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            {:else}
              <!-- Simple header when no toggle is needed -->
              <div class="bg-white rounded-lg shadow p-4 mb-4">
                <h3 class="font-medium text-lg">Sales Performance</h3>
                {#if isSingleDayRange && itemSalesData.length === 0}
                  <p class="text-sm text-gray-500 mt-1">Item distribution will be available when item sales data is present</p>
                {:else if !isSingleDayRange}
                  <p class="text-sm text-gray-500 mt-1">Item distribution is only available for single-day views</p>
                {/if}
              </div>
            {/if}

            <!-- Chart Display -->
            <div class="bg-white rounded-lg shadow p-7.5">
              {#if currentChartView === 'bar' || !(isSingleDayRange && itemSalesData.length > 0)}
                {#key isSingleDayRange}
                  <SalesChart 
                    {salesData} 
                    isMultiDay={!isSingleDayRange}
                    
                  />
                {/key}
              {:else if currentChartView === 'pie' && isSingleDayRange && itemSalesData.length > 0}
                {#key itemSalesData}
                  <PieChart 
                    itemData={itemSalesData}
                    title="Items Sold Distribution" 
                  />
                {/key}
              {/if}
            </div>
          </div>
        </div>
      </div>
    {:else}
      <!-- No events message is already shown above -->
    {/if}
  {/if}
  </div>
</main>