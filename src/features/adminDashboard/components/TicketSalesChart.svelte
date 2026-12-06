<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\TicketSalesChart.svelte -->
<script>
  import { onMount, onDestroy } from 'svelte';
  import { Chart, registerables } from 'chart.js';
  import { getFirestore, collection, getDocs } from 'firebase/firestore';
  
  // Import and register the date adapter
  import 'chartjs-adapter-date-fns';
  
  // Import annotation plugin
  import annotationPlugin from 'chartjs-plugin-annotation';
  
  Chart.register(...registerables, annotationPlugin);
  

  export let height = '400px';
  export let ticketSalesYears = [];
  export let selectedTicketSalesYear = null;
  
  let chart;
  let canvas;
  let yAxisCanvas;
  let chartContainer;
  let scrollContainer;
  let isLoading = true;
  let error = null;
  let ticketSalesData = {
    events: [],
    eventPeriods: [],
    eventStartArrows: [],
    yearDays: []
  };
  
  // Chart configuration
  let chartType = 'line';
  
  // CHANGED: Use array for multiple selected events instead of single string
  let selectedEvents = ['all']; // Start with 'all' selected
  
  // NEW: Time normalization settings
  let normalizeTime = false;
  let timeScale = 'days'; // days, weeks, months, years
  let maxTimeBeforeEvent = 365; // days
  
  // NEW: Time scale options
  const timeScaleOptions = [
    { value: 'days', label: 'Days Before Event', max: 365 },
    { value: 'weeks', label: 'Weeks Before Event', max: 52 },
    { value: 'months', label: 'Months Before Event', max: 12 },
    { value: 'years', label: 'Years Before Event', max: 2 }
  ];

  // NEW: Toggle for dots and hover dialog
  let showDataPoints = false;

  // NEW: Year selection and fixed timeline
  let availableYears = [];
  let selectedYear = selectedTicketSalesYear ?? new Date().getFullYear(); // Use prop if provided
  let chartWidth = '300%'; // Fixed width for one year of daily data
  
  // NEW: Y-axis dimensions for sticky rendering
  let yAxisWidth = 80; // Fixed width for y-axis
  let chartArea = { left: 0, right: 0, top: 0, bottom: 0 };
  let titleCanvas;
  let titleHeight = 50; // Fixed height for title area
  
  // NEW: Store all events data for cross-year normalization
  let allEventsData = [];
  
  // NEW: Generate all days for the selected year
  function generateYearDays(year) {
    const days = [];
    const startDate = new Date(year, 0, 1); // January 1st
    const endDate = new Date(year, 11, 31); // December 31st
    
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      days.push({
        date: currentDate.toISOString().split('T')[0],
        timestamp: currentDate.getTime(),
        dayOfYear: Math.floor((currentDate - startDate) / (1000 * 60 * 60 * 24)) + 1
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return days;
  }

  // Fetch all concert events and their ticket sales
  async function fetchTicketSalesData() {
    // Use selectedTicketSalesYear from prop if provided
    if (selectedTicketSalesYear && selectedYear !== selectedTicketSalesYear) {
      selectedYear = selectedTicketSalesYear;
    }
    try {
      console.log('Fetching ticket sales data for year:', selectedYear);
      isLoading = true;
      error = null;
      const db = getFirestore();
      

      // Fetch concert events from both 'events' and 'pastEvents' collections
      const eventsCollection = collection(db, 'events');
      const pastEventsCollection = collection(db, 'pastEvents');
      const [eventsSnapshot, pastEventsSnapshot] = await Promise.all([
        getDocs(eventsCollection),
        getDocs(pastEventsCollection)
      ]);

      const concerts = [];
      const yearsSet = new Set();
      function processConcertDoc(doc) {
        const eventData = doc.data();
        if (eventData.category?.toLowerCase() === 'concert') {
          const eventWithId = {
            id: doc.id,
            title: eventData.title,
            startDate: eventData.startDate,
            endDate: eventData.endDate,
            startTime: eventData.startTime,
            endTime: eventData.endTime,
            locationName: eventData.locationName,
            ...eventData
          };
          concerts.push(eventWithId);
          // Extract year from start date for year selection
          if (eventData.startDate) {
            const year = new Date(eventData.startDate).getFullYear();
            yearsSet.add(year);
          }
        }
      }
      eventsSnapshot.forEach(processConcertDoc);
      pastEventsSnapshot.forEach(processConcertDoc);

      console.log('Found concerts (all):', concerts.length);
      console.log('Available years:', Array.from(yearsSet));
      
      // NEW: Populate available years
      availableYears = ticketSalesYears && ticketSalesYears.length > 0
        ? [...ticketSalesYears].sort((a, b) => b - a)
        : Array.from(yearsSet).sort((a, b) => b - a);
      if (availableYears.length === 0) {
        availableYears.push(new Date().getFullYear());
      }
      // Use selectedTicketSalesYear if provided, else fallback
      if (selectedTicketSalesYear && availableYears.includes(selectedTicketSalesYear)) {
        selectedYear = selectedTicketSalesYear;
      } else if (!selectedYear || !availableYears.includes(selectedYear)) {
        selectedYear = availableYears[0];
      }
      
      console.log('Selected year:', selectedYear);
      
      // Fetch all payments
      const paymentsCollection = collection(db, 'payments');
      const paymentsSnapshot = await getDocs(paymentsCollection);
      
      // Process payments data - For normalized view, we need ALL data across years
      const salesByEvent = {};
      let paymentCount = 0;
      
      paymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        paymentCount++;
        
        // Only include paid and completed payments for concerts
        if ((payment.status === 'paid' || payment.status === 'completed') && payment.event) {
          const eventName = payment.event;
          const paymentDate = new Date(payment.createdAt);
          const paymentYear = paymentDate.getFullYear();
          
          // NEW: For non-normalized view, only process payments from selected year
          // For normalized view, we need all payments regardless of year
          if (!normalizeTime && paymentYear !== selectedYear) return;
          
          const dateKey = paymentDate.toISOString().split('T')[0]; // YYYY-MM-DD
          
          // Initialize event data if not exists
          if (!salesByEvent[eventName]) {
            salesByEvent[eventName] = {
              totalSales: 0,
              totalTickets: 0,
              dailySales: {},
              eventData: concerts.find(concert => concert.title === eventName) || null,
              firstPurchaseDate: null,
              lastPurchaseDate: null
            };
          }
          
          // Calculate ticket quantity
          let ticketQuantity = 1;
          if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
            ticketQuantity = payment.ticketDetails.reduce((sum, ticket) => sum + (ticket.quantity || 1), 0);
          }
          
          // Update event totals
          salesByEvent[eventName].totalSales += payment.amount || 0;
          salesByEvent[eventName].totalTickets += ticketQuantity;
          
          // Update first and last purchase dates
          if (!salesByEvent[eventName].firstPurchaseDate || paymentDate < salesByEvent[eventName].firstPurchaseDate) {
            salesByEvent[eventName].firstPurchaseDate = new Date(paymentDate);
          }
          if (!salesByEvent[eventName].lastPurchaseDate || paymentDate > salesByEvent[eventName].lastPurchaseDate) {
            salesByEvent[eventName].lastPurchaseDate = new Date(paymentDate);
          }
          
          // Update daily sales for this event
          if (!salesByEvent[eventName].dailySales[dateKey]) {
            salesByEvent[eventName].dailySales[dateKey] = {
              date: dateKey,
              sales: 0,
              tickets: 0,
              timestamp: new Date(dateKey).getTime(),
              year: paymentYear
            };
          }
          
          salesByEvent[eventName].dailySales[dateKey].sales += payment.amount || 0;
          salesByEvent[eventName].dailySales[dateKey].tickets += ticketQuantity;
        }
      });
      
      console.log('Processed payments:', paymentCount);
      console.log('Sales by event:', Object.keys(salesByEvent).length);
      
      // Prepare chart data
      const chartData = [];
      const eventPeriods = [];
      const eventStartArrows = [];

      // Always include all concerts with sales in the selected year, and all upcoming concerts (even if their start date is in the future)
      const now = new Date();
      const concertsForYear = concerts.filter(concert => {
        const eventYear = concert.startDate ? new Date(concert.startDate).getFullYear() : null;
        const isUpcoming = concert.startDate && new Date(concert.startDate) > now;
        return normalizeTime || eventYear === selectedYear || isUpcoming;
      });

      concertsForYear.forEach(concertEvent => {
        const eventName = concertEvent.title;
        const eventData = salesByEvent[eventName] || {
          totalSales: 0,
          totalTickets: 0,
          dailySales: {},
          eventData: concertEvent,
          firstPurchaseDate: null,
          lastPurchaseDate: null
        };

        // If there are sales, generate days from first to last purchase; otherwise, show empty data
        let days = [];
        if (eventData.firstPurchaseDate && eventData.lastPurchaseDate) {
          const minDate = new Date(eventData.firstPurchaseDate);
          minDate.setHours(0, 0, 0, 0);
          const maxDate = new Date(eventData.lastPurchaseDate);
          maxDate.setHours(0, 0, 0, 0);
          let currentDate = new Date(minDate);
          while (currentDate <= maxDate) {
            const date = currentDate.toISOString().split('T')[0];
            days.push({
              date,
              timestamp: currentDate.getTime()
            });
            currentDate.setDate(currentDate.getDate() + 1);
          }
        }

        const eventChartData = days.map(day => {
          const dailyData = eventData.dailySales[day.date];
          return {
            x: day.timestamp, // Use timestamp for x-axis
            y: dailyData ? dailyData.tickets : 0,
            sales: dailyData ? dailyData.sales : 0,
            date: day.date,
            hasSales: !!dailyData,
            originalTimestamp: day.timestamp,
            year: dailyData ? dailyData.year : new Date(day.timestamp).getFullYear()
          };
        });

        const eventColor = getEventColor(eventName);

        chartData.push({
          eventName,
          eventData: concertEvent,
          color: eventColor,
          data: eventChartData,
          totalTickets: eventData.totalTickets,
          totalSales: eventData.totalSales,
          startDate: concertEvent.startDate ? new Date(concertEvent.startDate).getTime() : null,
          firstPurchaseDate: eventData.firstPurchaseDate,
          lastPurchaseDate: eventData.lastPurchaseDate,
          year: concertEvent.startDate ? new Date(concertEvent.startDate).getFullYear() : null
        });

        // Add event period for highlighting (without borders) - only for non-normalized view
        if (concertEvent.startDate && !normalizeTime) {
          const startTimestamp = new Date(concertEvent.startDate).getTime();
          const eventYear = new Date(concertEvent.startDate).getFullYear();
          // Only show events that occur in the selected year
          if (eventYear === selectedYear) {
            let endTimestamp;
            if (concertEvent.endDate && concertEvent.endDate !== concertEvent.startDate) {
              endTimestamp = new Date(concertEvent.endDate).getTime();
            } else {
              // One-day event - extend by 23 hours to make it visible as a box
              endTimestamp = startTimestamp + (23 * 60 * 60 * 1000);
            }
            eventPeriods.push({
              eventName,
              start: startTimestamp,
              end: endTimestamp,
              color: eventColor + '40', // Reduced opacity for subtle background
              isOneDay: !concertEvent.endDate || concertEvent.endDate === concertEvent.startDate,
              year: eventYear
            });
          }
        }
      });
      
      console.log('Chart data events:', chartData.length);
      console.log('Event periods:', eventPeriods.length);
      
      // Calculate arrow positions - NEW: Stack based on date proximity (only for non-normalized view)
      const arrowPositions = !normalizeTime ? calculateArrowPositions(eventPeriods) : [];
      
      // Add arrow indicators for event starts with calculated positions (only for non-normalized view)
      if (!normalizeTime) {
        eventPeriods.forEach((period, index) => {
          const position = arrowPositions.find(pos => pos.eventName === period.eventName);
          if (position) {
            eventStartArrows.push({
              eventName: period.eventName,
              timestamp: period.start,
              color: period.color.replace('40', ''), // Remove opacity for arrow color
              yValue: position.yValue,
              stackLevel: position.stackLevel,
              year: period.year
            });
          }
        });
      }
      
      // NEW: Store all events data for cross-year normalization
      if (normalizeTime) {
        allEventsData = chartData;
      }
      
      ticketSalesData = {
        events: chartData,
        eventPeriods,
        eventStartArrows,
        yearDays: normalizeTime ? [] : generateYearDays(selectedYear) // Only generate year days for non-normalized view
      };
      
      console.log('Final ticket sales data:', ticketSalesData);
      
      isLoading = false;
      
      // IMPORTANT FIX: Render chart after a brief delay to ensure DOM is updated
      setTimeout(() => {
        if (canvas) {
          console.log('Rendering chart...');
          renderChart();
        } else {
          console.error('Canvas element not found');
        }
      }, 100);
      
    } catch (err) {
      console.error('Error fetching ticket sales data:', err);
      error = 'Failed to load ticket sales data';
      isLoading = false;
    }
  }
  
  // NEW: Calculate arrow positions based on date proximity - stack when events are 1-4 days apart
  function calculateArrowPositions(eventPeriods) {
    const positions = [];
    
    // Filter events by selected year
    const filteredPeriods = eventPeriods.filter(period => period.year === selectedYear);
    
    // Sort events by start date
    const sortedEvents = [...filteredPeriods].sort((a, b) => a.start - b.start);
    
    // Group events by proximity (within 4 days)
    const groups = [];
    let currentGroup = [];
    
    sortedEvents.forEach((event, index) => {
      if (currentGroup.length === 0) {
        currentGroup.push(event);
      } else {
        const lastEvent = currentGroup[currentGroup.length - 1];
        const daysBetween = (event.start - lastEvent.start) / (1000 * 60 * 60 * 24);
        
        if (daysBetween <= 4) {
          // Events are close together (1-4 days apart), add to current group
          currentGroup.push(event);
        } else {
          // Events are far apart, start new group
          groups.push([...currentGroup]);
          currentGroup = [event];
        }
      }
    });
    
    // Add the last group
    if (currentGroup.length > 0) {
      groups.push(currentGroup);
    }
    
    // Calculate positions for each group
    groups.forEach(group => {
      if (group.length === 1) {
        // Single event in group - place at top
        positions.push({
          eventName: group[0].eventName,
          yValue: 90, // Top position
          stackLevel: 0
        });
      } else {
        // Multiple events in group - stack them from top to bottom
        group.forEach((event, index) => {
          positions.push({
            eventName: event.eventName,
            yValue: 90 - (index * 25), // Stack with 25px spacing from top
            stackLevel: index
          });
        });
      }
    });
    
    return positions;
  }
  
  function getEventColor(eventName) {
    const colorMap = {
      'G-DRAGON 2025 WORLD TOUR [Übermensch]': '#3B82F6',
      'Coldplay: Music of the Spheres World Tour': '#EF4444',
      'Ed Sheeran: Mathematics Tour': '#10B981',
      'Taylor Swift: The Eras Tour': '#8B5CF6',
      'Blackpink: Born Pink World Tour': '#F59E0B'
    };
    
    return colorMap[eventName] || generateColorFromString(eventName);
  }
  
  function generateColorFromString(str) {
    const colors = ['#06B6D4', '#84CC16', '#F97316', '#EC4899', '#6366F1'];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }

  // NEW: Calculate normalized time data - now works across all years
  function getNormalizedData(events) {
    return events.map(event => {
      if (!event.startDate) {
        console.log('Event missing start date:', event.eventName);
        return event; // Skip events without start dates
      }
      
      console.log(`Normalizing event: ${event.eventName}, Start Date: ${new Date(event.startDate).toLocaleDateString()}`);
      
      const normalizedData = event.data.map(dataPoint => {
        const daysBeforeEvent = (event.startDate - dataPoint.originalTimestamp) / (1000 * 60 * 60 * 24);
        
        // Convert to selected time scale
        let normalizedX;
        switch (timeScale) {
          case 'weeks':
            normalizedX = daysBeforeEvent / 7;
            break;
          case 'months':
            normalizedX = daysBeforeEvent / 30;
            break;
          case 'years':
            normalizedX = daysBeforeEvent / 365;
            break;
          default: // days
            normalizedX = daysBeforeEvent;
        }
        
        // Only include data points within the selected time range
        if (normalizedX >= 0 && normalizedX <= maxTimeBeforeEvent) {
          return {
            ...dataPoint,
            x: normalizedX,
            daysBeforeEvent: daysBeforeEvent,
            // NEW: Preserve original year for tooltip display
            originalYear: dataPoint.year
          };
        }
        return null;
      }).filter(Boolean); // Remove null values
      
      console.log(`Normalized ${event.eventName}: ${normalizedData.length} data points`);
      
      return {
        ...event,
        data: normalizedData
      };
    });
  }

  // NEW: Get time scale label
  function getTimeScaleLabel() {
    const option = timeScaleOptions.find(opt => opt.value === timeScale);
    return option ? option.label : 'Days Before Event';
  }

  // NEW: Update max time when time scale changes
  function updateTimeScale(newScale) {
    timeScale = newScale;
    const option = timeScaleOptions.find(opt => opt.value === newScale);
    if (option) {
      maxTimeBeforeEvent = option.max;
    }
    if (chart && normalizeTime) {
      renderChart();
    }
  }

  // NEW: Toggle normalization - now fetches all data when enabling normalization
  function toggleNormalization() {
    normalizeTime = !normalizeTime;
    
    if (normalizeTime) {
      // When enabling normalization, we need to fetch ALL data across all years
      console.log('Enabling normalization - fetching all years data');
      fetchTicketSalesData();
    } else {
      // When disabling normalization, fetch only selected year data
      console.log('Disabling normalization - fetching selected year data');
      fetchTicketSalesData();
    }
  }

  // NEW: Toggle data points and hover dialog
  function toggleDataPoints() {
    showDataPoints = !showDataPoints;
    if (chart) {
      renderChart();
    }
  }

  // NEW: Handle year selection change - disable year selection in normalized view
  function handleYearChange(event) {
    if (normalizeTime) {
      console.log('Year selection disabled in normalized view');
      return;
    }
    
    selectedYear = parseInt(event.target.value);
    console.log('Year changed to:', selectedYear);
    // Refetch data for the selected year
    fetchTicketSalesData();
  }
  
  // NEW: Render Y-axis on separate canvas
  function renderYAxis() {
    if (!yAxisCanvas || !chart || !chart.scales || !chart.scales.y) {
      console.log('Y-axis rendering skipped - missing dependencies');
      return;
    }
    
    const yScale = chart.scales.y;
    const ctx = yAxisCanvas.getContext('2d');
    if (!ctx) return;
    
    // Get chart area dimensions
    chartArea = chart.chartArea;
    
    // Set canvas dimensions
    yAxisCanvas.width = yAxisWidth;
    yAxisCanvas.height = yAxisCanvas.offsetHeight;
    
    // Clear canvas
    ctx.clearRect(0, 0, yAxisCanvas.width, yAxisCanvas.height);
    
    // Fill background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, yAxisCanvas.width, yAxisCanvas.height);
    
    // Draw y-axis
    ctx.save();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    
    // Draw vertical line
    ctx.beginPath();
    ctx.moveTo(yAxisCanvas.width - 0.5, chartArea.top);
    ctx.lineTo(yAxisCanvas.width - 0.5, chartArea.bottom);
    ctx.stroke();
    
    // Draw ticks and labels
    const ticks = yScale.ticks;
    ctx.fillStyle = '#6b7280';
    ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    
    ticks.forEach(tick => {
      const y = yScale.getPixelForValue(tick.value);
      
      // Draw tick line
      ctx.beginPath();
      ctx.moveTo(yAxisCanvas.width - 6, y);
      ctx.lineTo(yAxisCanvas.width, y);
      ctx.stroke();
      
      // Draw label
      ctx.fillText(tick.label, yAxisCanvas.width - 10, y);
    });
    
    // Draw y-axis title
    ctx.save();
    ctx.translate(15, (chartArea.top + chartArea.bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#374151';
    ctx.textAlign = 'center';
    ctx.fillText('Tickets Sold', 0, 0);
    ctx.restore();
    
    ctx.restore();
  }
  
  // NEW: Render title on separate canvas
  function renderTitle() {
    if (!titleCanvas || !chart) {
      console.log('Title rendering skipped - missing dependencies');
      return;
    }
    
    const ctx = titleCanvas.getContext('2d');
    if (!ctx) return;
    
    // Set canvas dimensions
    titleCanvas.width = titleCanvas.offsetWidth;
    titleCanvas.height = titleHeight;
    
    // Clear canvas
    ctx.clearRect(0, 0, titleCanvas.width, titleCanvas.height);
    
    // Fill background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, titleCanvas.width, titleCanvas.height);
    
    // Draw title
    ctx.save();
    ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getChartTitle(), titleCanvas.width / 2, titleHeight / 2);
    ctx.restore();
  }
  
  function renderChart() {
    if (!canvas) {
      console.error('Canvas element not found for chart rendering');
      return;
    }
    
    if (!ticketSalesData.events || ticketSalesData.events.length === 0) {
      console.log('No events data to render chart');
      return;
    }
    
    console.log('Starting chart render with', ticketSalesData.events.length, 'events');
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      console.error('Could not get canvas context');
      return;
    }
    
    // Destroy existing chart
    if (chart) {
      console.log('Destroying existing chart');
      chart.destroy();
    }
    
    // CHANGED: Filter events based on multiple selections
    const displayEvents = selectedEvents.includes('all') 
      ? ticketSalesData.events 
      : ticketSalesData.events.filter(event => selectedEvents.includes(event.eventName));
    
    if (displayEvents.length === 0) {
      console.log('No events to display after filtering');
      return;
    }

    console.log('Displaying events:', displayEvents.length);

    // NEW: Apply time normalization if enabled
    const finalDisplayEvents = normalizeTime ? getNormalizedData(displayEvents) : displayEvents;
    
    const datasets = finalDisplayEvents.map(event => ({
      label: event.eventName,
      data: event.data,
      borderColor: event.color,
      backgroundColor: event.color + '20',
      borderWidth: 3,
      fill: chartType === 'area',
      tension: 0.1,
      // UPDATED: Conditionally show/hide data points based on toggle
      pointRadius: showDataPoints ? 4 : 0,
      pointBackgroundColor: showDataPoints ? event.color : 'transparent',
      pointBorderColor: showDataPoints ? '#ffffff' : 'transparent',
      pointBorderWidth: showDataPoints ? 2 : 0,
      pointHoverRadius: showDataPoints ? 6 : 0
    }));
    
    // Create event period annotations (without borders)
    const annotations = {};
    
    // Only show event periods and arrows when not normalized
    if (!normalizeTime) {
      // Add event period boxes (background highlights)
      ticketSalesData.eventPeriods.forEach((period, index) => {
        // CHANGED: Show period if event is selected or if showing all
        if (selectedEvents.includes('all') || selectedEvents.includes(period.eventName)) {
          annotations[`eventPeriod${index}`] = {
            type: 'box',
            xMin: period.start,
            xMax: period.end,
            backgroundColor: period.color,
            borderColor: 'transparent', // Remove border
            borderWidth: 0, // No border
            label: {
              display: false // Hide labels on boxes
            }
          };
        }
      });
      
      // Add arrow indicators for event starts - UPDATED: Full height lines with labels at top
      ticketSalesData.eventStartArrows.forEach((arrow, index) => {
        // CHANGED: Show arrow if event is selected or if showing all
        if (selectedEvents.includes('all') || selectedEvents.includes(arrow.eventName)) {
          annotations[`eventStartArrow${index}`] = {
            type: 'line',
            xMin: arrow.timestamp,
            xMax: arrow.timestamp,
            yMin: 0,
            yMax: '100%', // Full height from bottom to top
            borderColor: arrow.color,
            borderWidth: 2,
            borderDash: [5, 5],
            label: {
              display: true,
              content: `➤ ${arrow.eventName}`,
              position: 'end', // Labels at top
              backgroundColor: arrow.color,
              color: 'white',
              font: {
                size: 10,
                weight: 'bold'
              },
              padding: 6,
              borderRadius: 4,
              yAdjust: 10 + (arrow.stackLevel * 25) // Stack labels vertically
            }
          };
        }
      });
    } else {
      // NEW: Add vertical line at event start (time = 0) for normalized view - UPDATED: Full height with label at top
      annotations['eventStartLine'] = {
        type: 'line',
        xMin: 0,
        xMax: 0,
        yMin: 0,
        yMax: '100%', // Full height from bottom to top
        borderColor: '#6B7280',
        borderWidth: 2,
        borderDash: [5, 5],
        label: {
          display: true,
          content: 'Event Start',
          position: 'end', // Labels at top
          backgroundColor: '#6B7280',
          color: 'white',
          font: {
            size: 10,
            weight: 'bold'
          },
          padding: 4,
          borderRadius: 3,
          yAdjust: 10 // Position label near the top
        }
      };
    }
    
    try {
      console.log('Creating new Chart instance');
      chart = new Chart(ctx, {
        type: 'line',
        data: {
          datasets: datasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          // NEW: Add layout padding - reserve space for sticky y-axis
          layout: {
            padding: {
              left: normalizeTime ? 0 : yAxisWidth,
              right: 20,
              top: normalizeTime ? 10 : titleHeight + 10,
              bottom: 10
            }
          },
          interaction: {
            mode: 'index',
            intersect: false,
            // UPDATED: Conditionally enable/disable hover interactions
            ...(showDataPoints ? {} : { mode: 'nearest', intersect: true })
          },
          // NEW: Animation callback to update y-axis after render
          animation: {
            onComplete: function() {
              console.log('Chart animation complete');
              if (!normalizeTime) {
                renderYAxis();
                renderTitle();
              }
            }
          },
          plugins: {
            title: {
              display: normalizeTime, // Only show built-in title in normalized view
              text: getChartTitle(),
              font: {
                size: 16,
                weight: 'bold'
              }
            },
            tooltip: {
              // UPDATED: Conditionally enable/disable tooltips
              enabled: showDataPoints,
              callbacks: {
                title: (context) => {
                  if (normalizeTime) {
                    const timeValue = context[0].parsed.x;
                    const dataPoint = finalDisplayEvents[context.datasetIndex].data[context.dataIndex];
                    // NEW: Include original year in tooltip for normalized view
                    const yearInfo = dataPoint.originalYear ? ` (${dataPoint.originalYear})` : '';
                    return `${Math.abs(timeValue).toFixed(1)} ${timeScale.slice(0, -1)}${Math.abs(timeValue) === 1 ? '' : timeScale === 'days' ? '' : 's'} ${timeValue >= 0 ? 'before' : 'after'} event${yearInfo}`;
                  } else {
                    const timestamp = context[0].parsed.x;
                    return new Date(timestamp).toLocaleDateString('en-MY', {
                      weekday: 'short',
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    });
                  }
                },
                label: (context) => {
                  const event = finalDisplayEvents[context.datasetIndex];
                  const dataPoint = event.data[context.dataIndex];
                  // NEW: Include event year in label for normalized view
                  const yearInfo = normalizeTime && event.year ? ` (${event.year})` : '';
                  return [
                    `${event.eventName}${yearInfo}`,
                    `Tickets: ${dataPoint.y}`,
                    `Revenue: RM${dataPoint.sales.toLocaleString()}`
                  ];
                }
              }
            },
            legend: {
              display: false, // Hide default Chart.js legend since we have custom one
            },
            annotation: {
              annotations: annotations
            }
          },
          scales: {
            x: {
              type: normalizeTime ? 'linear' : 'time',
              time: normalizeTime ? undefined : {
                unit: 'day',
                tooltipFormat: 'MMM dd, yyyy',
                displayFormats: {
                  day: 'MMM dd'
                }
              },
              title: {
                display: true,
                text: normalizeTime ? getTimeScaleLabel() : `Daily Timeline - ${selectedYear}`
              },
              grid: {
                color: 'rgba(0, 0, 0, 0.1)',
                drawOnChartArea: true
              },
              reverse: normalizeTime, // Show negative time going left to right
              ...(normalizeTime && {
                min: -maxTimeBeforeEvent * 0.1, // Add 10% padding
                max: maxTimeBeforeEvent
              }),
              // NEW: Set fixed range for the selected year when not normalized
              ...(!normalizeTime && ticketSalesData.yearDays && ticketSalesData.yearDays.length > 0 && {
                min: ticketSalesData.yearDays[0].timestamp,
                max: ticketSalesData.yearDays[ticketSalesData.yearDays.length - 1].timestamp
              })
            },
            y: {
              beginAtZero: true,
              // Hide y-axis on main chart when not normalized (we draw it separately)
              display: normalizeTime,
              title: {
                display: false // Hide title, we draw it on sticky axis
              },
              grid: {
                color: 'rgba(0, 0, 0, 0.1)',
                drawOnChartArea: true,
                drawTicks: false
              },
              ticks: {
                display: normalizeTime, // Only show ticks in normalized view
                autoSkip: true,
                maxTicksLimit: 10
              }
            }
          }
        }
      });
      
      console.log('Chart created successfully');
      
      // Render sticky y-axis after chart is drawn (only for non-normalized view)
      if (!normalizeTime) {
        setTimeout(() => {
          renderYAxis();
          renderTitle();
        }, 100);
      }
    } catch (error) {
      console.error('Error creating chart:', error);
    }
  }

  // NEW: Get dynamic chart title
  function getChartTitle() {
    if (normalizeTime) {
      const eventCount = selectedEvents.includes('all') ? ticketSalesData.events.length : selectedEvents.length;
      const yearRange = availableYears.length > 1 ? 
        ` (${Math.min(...availableYears)}-${Math.max(...availableYears)})` : 
        ` (${availableYears[0]})`;
      return `Ticket Sales Progression - ${eventCount} Event${eventCount > 1 ? 's' : ''}${yearRange} (Aligned by Start Date)`;
    } else {
      const baseTitle = selectedEvents.includes('all') 
        ? 'Daily Ticket Sales Trend - All Events' 
        : `Daily Ticket Sales Trend - ${selectedEvents.length} Event${selectedEvents.length > 1 ? 's' : ''} Selected`;
      
      return `${baseTitle} (${selectedYear})`;
    }
  }
  
  function handleEventFilter(event) {
    // CHANGED: Handle multiple event selection
    const eventName = event.detail || 'all';
    
    if (eventName === 'all') {
      selectedEvents = ['all'];
    } else {
      // Remove 'all' if individual events are selected
      selectedEvents = selectedEvents.filter(e => e !== 'all');
      
      // Toggle the selected event
      if (selectedEvents.includes(eventName)) {
        selectedEvents = selectedEvents.filter(e => e !== eventName);
        // If no events selected, show all
        if (selectedEvents.length === 0) {
          selectedEvents = ['all'];
        }
      } else {
        selectedEvents.push(eventName);
      }
    }
    
    if (chart) {
      renderChart();
    }
  }
  
  onMount(() => {
    console.log('TicketSalesChart component mounted');
    fetchTicketSalesData();
    
    // Add event listener for filter changes
    window.addEventListener('ticketSalesFilter', handleEventFilter);
    
    return () => {
      console.log('TicketSalesChart component unmounting');
      if (chart) {
        chart.destroy();
      }
      window.removeEventListener('ticketSalesFilter', handleEventFilter);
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
  
  // NEW: Format date range for display
  function formatDateRange(startDate, endDate) {
    if (!startDate || !endDate) return 'N/A';
    return `${formatDate(startDate)} - ${formatDate(endDate)}`;
  }
  
  // CHANGED: Function to handle legend item click (toggle multiple events)
  function toggleEvent(eventName) {
    if (eventName === 'all') {
      selectedEvents = ['all'];
    } else {
      // Remove 'all' if individual events are selected
      selectedEvents = selectedEvents.filter(e => e !== 'all');
      
      // Toggle the selected event
      if (selectedEvents.includes(eventName)) {
        selectedEvents = selectedEvents.filter(e => e !== eventName);
        // If no events selected, show all
        if (selectedEvents.length === 0) {
          selectedEvents = ['all'];
        }
      } else {
        selectedEvents.push(eventName);
      }
    }
    
    if (chart) {
      renderChart();
    }
  }
  
  // NEW: Function to check if an event is selected
  function isEventSelected(eventName) {
    return selectedEvents.includes('all') || selectedEvents.includes(eventName);
  }
  
  // NEW: Function to get selection badge text
  function getSelectionBadgeText() {
    if (selectedEvents.includes('all')) {
      return 'All Events Selected';
    } else if (selectedEvents.length === 1) {
      return '1 Event Selected';
    } else {
      return `${selectedEvents.length} Events Selected`;
    }
  }
</script>

<div class="ticket-sales-chart bg-white rounded-lg shadow-lg p-6">
  <!-- Header -->
  <div class="mb-6">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
       
        <p class="text-sm text-gray-600">Daily ticket sales trends with concert event periods</p>
      </div>
      
      <!-- NEW: Year Selection Dropdown - hidden in normalized view -->
      {#if availableYears.length > 0 && !normalizeTime}
        <div class="flex items-center space-x-2">
          <label for="year-selector" class="text-sm font-medium text-gray-700 whitespace-nowrap">View Year:</label>
          <select
            value={selectedYear}
            on:change={handleYearChange}
            class="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            {#each availableYears as year}
              <option value={year}>{year}</option>
            {/each}
          </select>
        </div>
      {/if}
      
      <!-- Chart Controls -->
      <div class="flex flex-wrap gap-3 items-center">
        <!-- Data Points Toggle -->
        <button
          on:click={toggleDataPoints}
          class="flex items-center space-x-2 px-3 py-2 rounded-lg transition-all duration-200 {showDataPoints
            ? 'bg-blue-100 text-blue-700 border-2 border-blue-300'
            : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-2 border-transparent'}"
          title="{showDataPoints ? 'Hide data points and tooltips' : 'Show data points and tooltips'}"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {#if showDataPoints}
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            {:else}
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            {/if}
          </svg>
          <span class="text-sm font-medium whitespace-nowrap">
            {showDataPoints ? 'Data Points On' : 'Data Points Off'}
          </span>
        </button>

        <!-- Normalization Toggle -->
        <button
          on:click={toggleNormalization}
          class="flex items-center space-x-2 px-3 py-2 rounded-lg transition-all duration-200 {normalizeTime
            ? 'bg-purple-100 text-purple-700 border-2 border-purple-300'
            : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-2 border-transparent'}"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
          <span class="text-sm font-medium whitespace-nowrap">
            {normalizeTime ? 'Normalized View' : 'Normalize Time'}
          </span>
        </button>

        <!-- Time Scale Selector -->
        {#if normalizeTime}
          <select
            bind:value={timeScale}
            on:change={() => updateTimeScale(timeScale)}
            class="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            {#each timeScaleOptions as option}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>

          <!-- Time Range Info -->
          <div class="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
            Viewing: {maxTimeBeforeEvent} {timeScale} before event
          </div>
        {/if}
      </div>
    </div>
    
    <!-- Selection Status Badge -->
    {#if !selectedEvents.includes('all')}
      <div class="mt-2 inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
        <svg class="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
        {getSelectionBadgeText()}
      </div>
    {/if}

    <!-- Data Points Help Text -->
    {#if showDataPoints}
      <div class="mt-2 text-xs text-blue-600 bg-blue-50 px-3 py-2 rounded-lg">
        <strong>Data Points Enabled:</strong> Hover over the chart to see detailed ticket sales information for each day.
      </div>
    {:else}
      <div class="mt-2 text-xs text-gray-600 bg-gray-50 px-3 py-2 rounded-lg">
        <strong>Data Points Disabled:</strong> Clean view without interactive elements. Enable data points to see detailed information.
      </div>
    {/if}

    <!-- Normalization Help Text -->
    {#if normalizeTime}
      <div class="mt-2 text-xs text-purple-600 bg-purple-50 px-3 py-2 rounded-lg">
        <strong>Cross-Year Normalized View:</strong> Events from all years ({availableYears.join(', ')}) are aligned by their start dates (time = 0). 
        This allows comparison of ticket sales progression across different years and events.
      </div>
    {:else}
      <div class="mt-2 text-xs text-orange-600 bg-orange-50 px-3 py-2 rounded-lg">
        <strong>One-Year Daily View with Sticky Y-Axis:</strong> Chart shows complete daily data for {selectedYear}. 
        Use horizontal scrolling to navigate through the entire year. The Y-axis remains fixed on the left.
      </div>
    {/if}
  </div>

  {#if isLoading}
    <!-- Loading State -->
    <div class="flex justify-center items-center py-12" style="height: {height}">
      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      <span class="ml-2 text-gray-600">
        {#if normalizeTime}
          Loading cross-year ticket sales data...
        {:else}
          Loading {selectedYear} ticket sales data...
        {/if}
      </span>
    </div>
  {:else if error}
    <!-- Error State -->
    <div class="flex justify-center items-center py-12" style="height: {height}">
      <div class="text-center">
        <svg class="w-12 h-12 mx-auto text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
        <p class="mt-2 text-sm text-red-600">{error}</p>
        <button
          on:click={fetchTicketSalesData}
          class="mt-2 px-4 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
        >
          Retry
        </button>
      </div>
    </div>
  {:else if ticketSalesData.events.length === 0}
    <!-- No Data State -->
    <div class="flex justify-center items-center py-12" style="height: {height}">
      <div class="text-center">
        <svg class="w-12 h-12 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
        <p class="mt-2 text-sm text-gray-500">
          {#if normalizeTime}
            No ticket sales data available across all years
          {:else}
            No ticket sales data available for {selectedYear}
          {/if}
        </p>
        <p class="text-xs text-gray-400">Ticket sales will appear here once concerts have ticket purchases</p>
        <button
          on:click={fetchTicketSalesData}
          class="mt-2 px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          Refresh Data
        </button>
      </div>
    </div>
  {:else}
    <!-- Custom Colored Lines Legend -->
    <div class="mb-6 p-4 bg-gray-50 rounded-lg">
      <div class="flex flex-wrap gap-4 justify-center">
        {#each ticketSalesData.events as event}
          <button
            on:click={() => toggleEvent(event.eventName)}
            class="flex items-center space-x-2 px-3 py-2 rounded-lg transition-all duration-200 legend-btn"
            class:legend-btn--selected={isEventSelected(event.eventName)}
            class:legend-btn--deselected={!isEventSelected(event.eventName)}
            aria-pressed={isEventSelected(event.eventName)}
          >
            <div class="w-4 h-1 rounded-full" style="background-color: {event.color}; opacity: {isEventSelected(event.eventName) ? 1 : 0.4}"></div>
            <span class="text-sm font-medium whitespace-nowrap" class:text-gray-700={isEventSelected(event.eventName)} class:text-gray-400={!isEventSelected(event.eventName)}>
              {event.eventName}
              {#if normalizeTime && event.year}
                <span class="text-xs ml-1" class:text-gray-500={isEventSelected(event.eventName)} class:text-gray-300={!isEventSelected(event.eventName)}>
                  ({event.year})
                </span>
              {/if}
            </span>
            {#if isEventSelected(event.eventName)}
              <svg class="w-4 h-4 text-green-500 opacity-100" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
              </svg>
            {:else}
              <svg class="w-4 h-4 text-gray-300 opacity-60" fill="currentColor" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="8" />
              </svg>
            {/if}
          </button>
        {/each}
        
        <!-- Show All Events Button -->
        <button
          on:click={() => toggleEvent('all')}
          class="flex items-center space-x-2 px-3 py-2 rounded-lg transition-all duration-200 legend-btn {selectedEvents.includes('all') 
            ? 'legend-btn--selected legend-btn--all' 
            : 'legend-btn--deselected'}"
          aria-pressed={selectedEvents.includes('all')}
        >
          <div class="w-4 h-1 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 opacity-{selectedEvents.includes('all') ? '100' : '40'}"></div>
          <span class="text-sm font-medium whitespace-nowrap {selectedEvents.includes('all') ? 'text-blue-700' : 'text-gray-400'}">
            Show All Events
          </span>
          {#if selectedEvents.includes('all')}
            <svg class="w-4 h-4 text-green-500 opacity-100" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
            </svg>
          {:else}
            <svg class="w-4 h-4 text-gray-300 opacity-60" fill="currentColor" viewBox="0 0 20 20">
              <circle cx="10" cy="10" r="8" />
            </svg>
          {/if}
        </button>
      </div>
      
      <!-- Summary Stats -->
      <div class="mt-3 flex flex-wrap gap-4 justify-center text-xs text-gray-500">
        {#each ticketSalesData.events as event}
          {#if isEventSelected(event.eventName)}
            <div class="flex items-center space-x-1 bg-white px-2 py-1 rounded border">
              <span class="font-medium">{event.totalTickets.toLocaleString()} tickets</span>
              <span>•</span>
              <span>{formatCurrency(event.totalSales)}</span>
              {#if normalizeTime && event.startDate}
                <span>•</span>
                <span class="text-purple-600">
                  {formatDate(new Date(event.startDate))} ({event.year})
                </span>
              {:else if event.firstPurchaseDate && event.lastPurchaseDate}
                <span>•</span>
                <span class="text-blue-600" title="Sales Period">
                  {formatDateRange(event.firstPurchaseDate, event.lastPurchaseDate)}
                </span>
              {/if}
            </div>
          {/if}
        {/each}
      </div>
    </div>

    <!-- NEW: Chart Container with Sticky Y-Axis and Title -->
    <div class="chart-wrapper" style="height: calc({height} + {titleHeight}px);">
      <!-- Sticky Title Canvas (only shown when not normalized) -->
      {#if !normalizeTime}
        <canvas 
          bind:this={titleCanvas} 
          class="title-canvas"
          style="height: {titleHeight}px; width: 100%;"
        ></canvas>
      {/if}
      
      <!-- Container for Y-axis and scrollable content -->
      <div class="chart-content-wrapper" style="height: {height}; margin-top: {normalizeTime ? '0' : titleHeight + 'px'};">
        <!-- Sticky Y-Axis Canvas (only shown when not normalized) -->
        {#if !normalizeTime}
          <canvas 
            bind:this={yAxisCanvas} 
            class="y-axis-canvas"
            style="width: {yAxisWidth}px; height: {height};"
          ></canvas>
        {/if}
        
        <!-- Scrollable Chart Container -->
        <div 
          class="chart-scroll-container" 
          bind:this={scrollContainer}
          style="height: {height}; margin-left: {normalizeTime ? '0' : yAxisWidth + 'px'};"
        >
          <div 
            class="chart-inner" 
            style="height: {height}; width: {normalizeTime ? '100%' : chartWidth}; min-width: {normalizeTime ? '100%' : 'auto'};"
          >
            <canvas bind:this={canvas}></canvas>
          </div>
        </div>
      </div>
    </div>

    <!-- Event Period Legend (only shown in non-normalized view) -->
    {#if ticketSalesData.eventPeriods.length > 0 && !normalizeTime}
      <div class="mt-4 p-4 bg-gray-50 rounded-lg">
        <h4 class="text-sm font-medium text-gray-900 mb-2">Concert Event Periods - {selectedYear}</h4>
        <div class="flex flex-wrap gap-3">
          {#each ticketSalesData.eventPeriods as period}
            {#if isEventSelected(period.eventName)}
              <div class="flex items-center space-x-2">
                <div class="w-3 h-3 rounded" style="background-color: {period.color}"></div>
                <span class="text-xs text-gray-600 font-medium">
                  {period.eventName}
                  {#if period.isOneDay}
                    <span class="text-gray-400 ml-1">(One Day)</span>
                  {/if}
                </span>
                <span class="text-xs text-gray-500">
                  ({formatDate(new Date(period.start))} 
                  {#if !period.isOneDay && period.start !== period.end} 
                    - {formatDate(new Date(period.end))}
                  {/if})
                </span>
              </div>
            {/if}
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .ticket-sales-chart {
    min-height: 500px;
  }
  
  /* NEW: Chart wrapper with sticky y-axis positioning */
  .chart-wrapper {
    position: relative;
    background: white;
  }
  
  /* NEW: Sticky Title Canvas */
  .title-canvas {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    z-index: 11;
    background: white;
    border-bottom: 1px solid #e5e7eb;
    pointer-events: none;
  }
  
  /* NEW: Sticky Y-Axis Canvas */
  .y-axis-canvas {
    position: absolute;
    left: 0;
    z-index: 10;
    background: white;
    border-right: 1px solid #e5e7eb;
    pointer-events: none;
  }
  
  /* Chart scroll container */
  .chart-scroll-container {
    overflow-x: auto;
    overflow-y: hidden;
    position: relative;
  }
  
  .chart-inner {
    position: relative;
  }
  
  /* Custom scrollbar styling for better UX */
  .chart-scroll-container::-webkit-scrollbar {
    height: 12px;
  }
  
  .chart-scroll-container::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 6px;
  }
  
  .chart-scroll-container::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 6px;
    border: 2px solid #f1f5f9;
  }
  
  .chart-scroll-container::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
  /* Legend button styles for clear selection/deselection */
  .legend-btn {
    border: 2px solid transparent;
    background: #f3f4f6;
    color: #6b7280;
    opacity: 1;
    transition: all 0.2s;
    box-shadow: none;
  }
  .legend-btn--selected {
    background: #e0f2fe;
    border-color: #38bdf8;
    color: #0ea5e9;
    box-shadow: 0 1px 4px 0 rgba(56,189,248,0.08);
    opacity: 1;
  }
  .legend-btn--deselected {
    background: #f3f4f6;
    border-color: #e5e7eb;
    color: #9ca3af;
    opacity: 0.6;
  }
  .legend-btn--all {
    background: #dbeafe;
    border-color: #2563eb;
    color: #2563eb;
    font-weight: 600;
  }
</style>