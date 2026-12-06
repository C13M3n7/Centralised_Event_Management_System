<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\Analytics.svelte -->
<script>
  // -----------------------------------------------
  // IMPORTS
  // -----------------------------------------------
  import { onMount } from 'svelte';
  import Chart from './Chart.svelte';
  import VendorAnalytics from './VendorAnalytics.svelte';
  import ConcertAnalytics from './ConcertAnalytics.svelte';
  import TicketSalesChart from './TicketSalesChart.svelte';
  import TicketSalesWidget from './TicketSalesWidget.svelte';
  
  // Import the new individual components
  import EventsOverview from './EventsOverview.svelte';
  import RevenueAnalytics from './RevenueAnalytics.svelte';
  import FestivalPerformance from './FestivalPerformance.svelte';
  import ConcertPerformance from './ConcertPerformance.svelte';
  import EventDetails from './EventDetails.svelte';
  import FestivalSalesChart from './FestivalSalesChart.svelte';
  import FestivalSalesWidget from './FestivalSalesWidget.svelte';
  
  import { totalRevenueStore } from '../stores/revenueStore';
  
  import { 
    getFirestore, 
    collection, 
    getDocs, 
    doc, 
    getDoc,
    query,
    where 
  } from 'firebase/firestore';

  // -----------------------------------------------
  // STATE & VARIABLES
  // -----------------------------------------------
  let showPopup = false;
  let selectedEvent = null;
  let isClient = false;
  let events = [];
  let isLoading = true;
  let error = null;
  let ticketSalesData = [];
  let isTicketSalesLoading = false;
  let ticketSalesYears = [];
  let selectedTicketSalesYear = null;
  
  // Vendor analytics state
  let eventVendors = [];
  let selectedVendor = null;
  let isVendorsLoading = false;
  
  // Concert analytics state
  let concertPayments = [];
  let isConcertDataLoading = false;

  // New analytics state
  let dashboardStats = {
    totalEvents: 0,
    totalRevenue: 0,
    totalAttendees: 0,
    activeVendors: 0,
    paidEvents: 0,
    freeEvents: 0,
    upcomingEvents: 0,
    completedEvents: 0
  };

  let revenueData = [];
  let festivalPerformance = [];
  let concertPerformance = [];
  let concertFnbPerformance = [];
  let revenueChartData = [];
  
  // NEW: Expected revenue multiplier state
  let expectedRevenueMultipliers = {};

  // NEW: Full chart modal state
  let showFullChart = false;
  let showFullFestivalSales = false;

  // -----------------------------------------------
  // FUNCTIONS
  // -----------------------------------------------
  
  // Handle multiplier changes from FestivalPerformance component
  function handleMultiplierChanged(event) {
    const { eventId, multiplier } = event.detail;
    expectedRevenueMultipliers[eventId] = multiplier;
  }

  // NEW: Function to handle event details button click from the widget
  function handleEventDetailsClick(event) {
    showDetails(event.detail);
  }

  async function fetchEvents() {
    try {
      const db = getFirestore();
      // Fetch both events and pastEvents collections
      const eventsCollection = collection(db, 'events');
      const pastEventsCollection = collection(db, 'pastEvents');
      const [eventSnapshot, pastEventSnapshot] = await Promise.all([
        getDocs(eventsCollection),
        getDocs(pastEventsCollection)
      ]);

      const eventsData = [];
      let totalRevenue = 0;
      let totalAttendees = 0;
      let paidEvents = 0;
      let freeEvents = 0;
      let upcomingEvents = 0;
      let completedEvents = 0;

      // Helper to process a doc (from either collection)
      function processEventDoc(doc, isPast = false) {
        const eventData = doc.data();
        const eventRevenue = calculateEstimatedRevenue(eventData);
        const attendees = eventData.expectedAttendees || 0;
        const startDate = eventData.startDate ? new Date(eventData.startDate) : null;
        const endDate = eventData.endDate ? new Date(eventData.endDate) : null;
        const today = new Date();

        eventsData.push({
          id: doc.id,
          name: eventData.title || 'Untitled Event',
          type: eventData.category || 'event',
          date: `${eventData.startDate || 'TBD'} - ${eventData.endDate || 'TBD'}`,
          details: eventData.description || eventData.shortDescription || 'No description available.',
          adminData: { 
            "Total Attendees": attendees, 
            "Total Revenue": eventRevenue 
          },
          firestoreData: eventData,
          isPast
        });

        // Update dashboard stats
        totalRevenue += eventRevenue;
        totalAttendees += attendees;

        if (eventData.eventType === 'paid') {
          paidEvents++;
        } else {
          freeEvents++;
        }

        // Check if event is upcoming or completed
        // For pastEvents, always count as completed
        if (isPast) {
          completedEvents++;
        } else if (endDate && endDate < today) {
          completedEvents++;
        } else if (startDate && startDate > today) {
          upcomingEvents++;
        }
      }

      eventSnapshot.forEach(doc => processEventDoc(doc, false));
      pastEventSnapshot.forEach(doc => processEventDoc(doc, true));

      events = eventsData;

      // Update dashboard statistics
      dashboardStats = {
        totalEvents: eventsData.length,
        totalRevenue,
        totalAttendees,
        activeVendors: await fetchTotalVendors(),
        paidEvents,
        freeEvents,
        upcomingEvents,
        completedEvents
      };

      // Generate analytics data
      await generateRevenueData(eventsData);
      await generateFestivalPerformanceData(eventsData);
      await generateConcertPerformanceData(eventsData);
      await generateConcertFnbPerformanceData(eventsData);

      isLoading = false;
    } catch (err) {
      console.error('Error fetching events:', err);
      error = 'Failed to load events data';
      isLoading = false;
    }
  }

  // UPDATED: Generate actual revenue data from payments and fnbpayment collections - include only 'completed' status for F&B
  async function generateRevenueData(eventsData) {
    try {
      const db = getFirestore();
      // Fetch all concert payments
      const paymentsRef = collection(db, 'payments');
      const paymentsSnapshot = await getDocs(paymentsRef);
      // Fetch all F&B payments
      const fnbPaymentsRef = collection(db, 'fnbpayment');
      const fnbPaymentsSnapshot = await getDocs(fnbPaymentsRef);

      // --- Ticket Sales Analytics: Only years with concert sales ---
      const concertEventNames = eventsData.filter(e => e.type?.toLowerCase() === 'concert').map(e => e.name);
      const yearSalesMap = new Map();
      paymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if ((payment.status === 'paid' || payment.status === 'completed') && payment.createdAt && payment.event && concertEventNames.includes(payment.event)) {
          const year = new Date(payment.createdAt).getFullYear();
          yearSalesMap.set(year, (yearSalesMap.get(year) || 0) + (payment.amount || 0));
        }
      });
      // Only include years with total concert sales > 0
      ticketSalesYears = Array.from(yearSalesMap.entries())
        .filter(([year, total]) => total > 0)
        .map(([year]) => year)
        .sort();
      // Default to most recent year if not set
      if (!selectedTicketSalesYear && ticketSalesYears.length > 0) {
        selectedTicketSalesYear = ticketSalesYears[ticketSalesYears.length - 1];
      }

      // Calculate revenue by event type
      const revenueByType = {
        concerts: 0,
        festivals: 0,
        other: 0
      };

      // Process concert ticket payments - use payment date for grouping
      const concertTicketRevenue = {};
      paymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if ((payment.status === 'paid' || payment.status === 'completed') && payment.createdAt) {
          let matchingConcertEvent = null;
          if (payment.eventId) {
            matchingConcertEvent = eventsData.find(event => event.id === payment.eventId && isConcertEvent(event));
          }
          if (!matchingConcertEvent && payment.event) {
            matchingConcertEvent = eventsData.find(event => (event.name === payment.event || event.firestoreData.title === payment.event) && isConcertEvent(event));
          }
          if (matchingConcertEvent) {
            const eventId = matchingConcertEvent.id;
            const paymentYear = new Date(payment.createdAt).getFullYear();
            if (!concertTicketRevenue[eventId]) concertTicketRevenue[eventId] = {};
            concertTicketRevenue[eventId][paymentYear] = (concertTicketRevenue[eventId][paymentYear] || 0) + (payment.amount || 0);
          }
        }
      });
      // Sum up concert ticket revenues (all years)
      revenueByType.concerts = Object.values(concertTicketRevenue).reduce((sum, yearMap) => sum + Object.values(yearMap).reduce((s, v) => s + v, 0), 0);

      // Process F&B payments (festivals) - use payment date for grouping
      const festivalRevenue = {};
      fnbPaymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if (payment.status === 'completed' && payment.createdAt) {
          const eventId = payment.eventId;
          const paymentYear = new Date(payment.createdAt).getFullYear();
          const matchingFestivalEvent = eventsData.find(event => event.id === eventId && isFestivalEvent(event));
          if (matchingFestivalEvent) {
            if (!festivalRevenue[eventId]) festivalRevenue[eventId] = {};
            festivalRevenue[eventId][paymentYear] = (festivalRevenue[eventId][paymentYear] || 0) + (payment.amount || 0);
          }
        }
      });
      // Sum up all festival revenues (all years)
      revenueByType.festivals = Object.values(festivalRevenue).reduce((sum, yearMap) => sum + Object.values(yearMap).reduce((s, v) => s + v, 0), 0);

      // Add F&B revenue from concert events to concert revenue (by payment year)
      const concertFnbRevenue = {};
      fnbPaymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if (payment.status === 'completed' && payment.createdAt) {
          const eventId = payment.eventId;
          const paymentYear = new Date(payment.createdAt).getFullYear();
          const matchingConcertEvent = eventsData.find(event => event.id === eventId && isConcertEvent(event));
          if (matchingConcertEvent) {
            if (!concertFnbRevenue[eventId]) concertFnbRevenue[eventId] = {};
            concertFnbRevenue[eventId][paymentYear] = (concertFnbRevenue[eventId][paymentYear] || 0) + (payment.amount || 0);
          }
        }
      });
      // Add F&B revenue from concert events to concert revenue (all years)
      revenueByType.concerts += Object.values(concertFnbRevenue).reduce((sum, yearMap) => sum + Object.values(yearMap).reduce((s, v) => s + v, 0), 0);

      // Calculate total actual revenue
      const totalActualRevenue = revenueByType.concerts + revenueByType.festivals + revenueByType.other;

      // Update dashboard stats with actual revenue
      dashboardStats.totalRevenue = totalActualRevenue;

      // Update the shared revenue store
      totalRevenueStore.set(totalActualRevenue);

      // Generate pie chart data - only include concerts and festivals, exclude other events
      revenueChartData = [
        {
          type: 'Concerts',
          revenue: revenueByType.concerts,
          percentage: totalActualRevenue > 0 ? (revenueByType.concerts / totalActualRevenue) * 100 : 0,
          color: '#3B82F6',
          icon: '🎵'
        },
        {
          type: 'Festivals',
          revenue: revenueByType.festivals,
          percentage: totalActualRevenue > 0 ? (revenueByType.festivals / totalActualRevenue) * 100 : 0,
          color: '#10B981',
          icon: '🎪'
        }
      ].filter(item => item.revenue > 0); // Only show items with actual revenue

    } catch (err) {
      console.error('Error generating revenue data:', err);
      revenueChartData = [];
    }
  }

  // UPDATED: Generate festival performance data from fnbpayment collection - include ONLY 'completed' status and fetch from both events and pastEvents
  async function generateFestivalPerformanceData(eventsData) {
    try {
      const db = getFirestore();
      const fnbPaymentsRef = collection(db, 'fnbpayment');
      const fnbPaymentsSnapshot = await getDocs(fnbPaymentsRef);
      
      // Calculate revenue by festival event
      const festivalRevenue = {};
      const festivalVendorCounts = {};
      
      // UPDATED: Process F&B payments - include ONLY 'completed' status
      fnbPaymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if (payment.status === 'completed') {
          const eventId = payment.eventId;
          const vendorId = payment.vendorId;
          
          // Initialize festival data if not exists
          if (!festivalRevenue[eventId]) {
            festivalRevenue[eventId] = 0;
            festivalVendorCounts[eventId] = new Set();
          }
          
          // Add revenue
          festivalRevenue[eventId] += payment.amount || 0;
          
          // Count unique vendors
          if (vendorId) {
            festivalVendorCounts[eventId].add(vendorId);
          }
        }
      });

      // Create festival performance data
      festivalPerformance = [];
      
      for (const eventId in festivalRevenue) {
        // Find matching event in events collection (both current and past events)
        const matchingEvent = eventsData.find(event => 
          event.id === eventId && isFestivalEvent(event)
        );
        
        // Skip if no matching festival event found
        if (!matchingEvent) continue;
        
        const revenue = festivalRevenue[eventId];
        const vendorCount = festivalVendorCounts[eventId]?.size || 0;
        const expectedAttendees = matchingEvent.firestoreData.expectedAttendees || 0;
        
        festivalPerformance.push({
          eventName: matchingEvent.name,
          eventId: eventId,
          revenue: revenue,
          vendorCount: vendorCount,
          expectedAttendees: expectedAttendees,
          date: matchingEvent.date,
          isPast: matchingEvent.isPast || false
        });
      }
      
      // Sort by highest revenue first
      festivalPerformance.sort((a, b) => b.revenue - a.revenue);

    } catch (err) {
      console.error('Error generating festival performance data:', err);
      festivalPerformance = [];
    }
  }

  // UPDATED: Generate concert performance data ONLY for concert events that have ticket sales - include both 'paid' and 'completed' statuses
  async function generateConcertPerformanceData(eventsData) {
    try {
      const db = getFirestore();
      const paymentsRef = collection(db, 'payments');
      const paymentsSnapshot = await getDocs(paymentsRef);
      
      // Count payments by event name from payments collection
      const paymentRevenue = {};
      const actualTicketCounts = {};
      
      // UPDATED: Include both 'paid' and 'completed' statuses
      paymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if (payment.event && (payment.status === 'paid' || payment.status === 'completed')) {
          const eventName = payment.event;
          
          // Calculate actual ticket count from ticketDetails
          let ticketCount = 1;
          if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
            ticketCount = payment.ticketDetails.reduce((sum, ticket) => sum + (ticket.quantity || 1), 0);
          }
          
          // Count actual tickets sold
          actualTicketCounts[eventName] = (actualTicketCounts[eventName] || 0) + ticketCount;
          
          // Calculate total revenue
          paymentRevenue[eventName] = (paymentRevenue[eventName] || 0) + (payment.amount || 0);
        }
      });

      // Get all unique event names that have payments
      const eventsWithPayments = [...new Set(Object.keys(paymentRevenue))];
      
      // Create concert performance data ONLY for CONCERT events that have ticket sales
      concertPerformance = [];
      
      for (const eventName of eventsWithPayments) {
        // Find matching event in events collection (both current and past events)
        const matchingEvent = eventsData.find(event => 
          (event.name === eventName || event.firestoreData.title === eventName) && 
          isConcertEvent(event) // ONLY include concert events
        );
        
        // Skip if no matching concert event found
        if (!matchingEvent) continue;
        
        const maxAttendees = matchingEvent.firestoreData.expectedAttendees || 0;
        const eventId = matchingEvent.id;
        const ticketsSold = actualTicketCounts[eventName] || 0;
        const revenue = paymentRevenue[eventName] || 0;
        
        const attendanceRate = maxAttendees > 0 ? (ticketsSold / maxAttendees) * 100 : 0;
        const remainingTickets = Math.max(0, maxAttendees - ticketsSold);
        
        concertPerformance.push({
          eventName,
          maxAttendees,
          ticketsSold,
          revenue,
          attendanceRate,
          remainingTickets,
          isSoldOut: ticketsSold >= maxAttendees && maxAttendees > 0,
          progressPercentage: Math.min(100, attendanceRate),
          eventId: eventId,
          eventType: 'concert',
          isPast: matchingEvent.isPast || false
        });
      }
      
      // Sort by highest attendance rate first
      concertPerformance.sort((a, b) => b.attendanceRate - a.attendanceRate);

    } catch (err) {
      console.error('Error generating concert performance data:', err);
      concertPerformance = [];
    }
  }

  // UPDATED: Generate concert F&B performance data ONLY for concert events that have F&B sales
  async function generateConcertFnbPerformanceData(eventsData) {
    try {
      const db = getFirestore();
      const fnbPaymentsRef = collection(db, 'fnbpayment');
      const fnbPaymentsSnapshot = await getDocs(fnbPaymentsRef);
      
      // Calculate F&B revenue by concert event
      const concertFnbRevenue = {};
      const concertVendorCounts = {};
      
      // Process F&B payments - include ONLY 'completed' status for concert events
      fnbPaymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        if (payment.status === 'completed') {
          const eventId = payment.eventId;
          const vendorId = payment.vendorId;
          
          // Check if this payment belongs to a concert event
          const matchingEvent = eventsData.find(event => 
            event.id === eventId && isConcertEvent(event)
          );
          
          if (matchingEvent) {
            // Initialize concert F&B data if not exists
            if (!concertFnbRevenue[eventId]) {
              concertFnbRevenue[eventId] = 0;
              concertVendorCounts[eventId] = new Set();
            }
            
            // Add F&B revenue
            concertFnbRevenue[eventId] += payment.amount || 0;
            
            // Count unique vendors
            if (vendorId) {
              concertVendorCounts[eventId].add(vendorId);
            }
          }
        }
      });

      // Create concert F&B performance data
      concertFnbPerformance = [];
      
      for (const eventId in concertFnbRevenue) {
        // Find matching event in events collection (both current and past events)
        const matchingEvent = eventsData.find(event => 
          event.id === eventId && isConcertEvent(event)
        );
        
        // Skip if no matching concert event found
        if (!matchingEvent) continue;
        
        const revenue = concertFnbRevenue[eventId];
        const vendorCount = concertVendorCounts[eventId]?.size || 0;
        const expectedAttendees = matchingEvent.firestoreData.expectedAttendees || 0;
        
        concertFnbPerformance.push({
          eventName: matchingEvent.name,
          eventId: eventId,
          fnbRevenue: revenue,
          vendorCount: vendorCount,
          expectedAttendees: expectedAttendees,
          date: matchingEvent.date,
          avgRevenuePerVendor: vendorCount > 0 ? revenue / vendorCount : 0,
          avgRevenuePerAttendee: expectedAttendees > 0 ? revenue / expectedAttendees : 0,
          isPast: matchingEvent.isPast || false
        });
      }
      
      // Sort by highest F&B revenue first
      concertFnbPerformance.sort((a, b) => b.fnbRevenue - a.fnbRevenue);

    } catch (err) {
      console.error('Error generating concert F&B performance data:', err);
      concertFnbPerformance = [];
    }
  }

  async function fetchTotalVendors() {
    try {
      const db = getFirestore();
      let totalVendors = 0;
      
      // Count vendors across all events
      for (const event of events) {
        const vendorsRef = collection(db, 'events', event.id, 'vendors');
        const vendorsSnapshot = await getDocs(vendorsRef);
        totalVendors += vendorsSnapshot.size;
      }
      
      return totalVendors;
    } catch (err) {
      console.error('Error counting vendors:', err);
      return 0;
    }
  }

  // Calculate total festival metrics
  $: totalFestivalMetrics = {
    totalRevenue: festivalPerformance.reduce((sum, festival) => sum + festival.revenue, 0),
    totalVendors: festivalPerformance.reduce((sum, festival) => sum + festival.vendorCount, 0),
    averageRevenuePerFestival: festivalPerformance.length > 0 
      ? festivalPerformance.reduce((sum, festival) => sum + festival.revenue, 0) / festivalPerformance.length 
      : 0,
    totalFestivals: festivalPerformance.length
  };

  // Fetch vendors for a specific event
  async function fetchEventVendors(eventId) {
    try {
      isVendorsLoading = true;
      const db = getFirestore();
      
      // Get vendors from the event subcollection
      const vendorsRef = collection(db, 'events', eventId, 'vendors');
      const vendorsSnapshot = await getDocs(vendorsRef);
      
      const vendorsData = [];
      
      // For each vendor in the event, fetch their full profile data from users collection
      for (const vendorDoc of vendorsSnapshot.docs) {
        const vendorData = vendorDoc.data();
        const vendorId = vendorData.vendorId || vendorDoc.id;
        
        // Fetch complete vendor profile from users collection to get logoUrl and other data
        try {
          const userRef = doc(db, 'users', vendorId);
          const userSnap = await getDoc(userRef);
          
          if (userSnap.exists()) {
            const userData = userSnap.data();
            
            vendorsData.push({
              id: vendorDoc.id,
              vendorId: vendorId,
              businessName: userData.businessName || vendorData.businessName || 'Unknown Business',
              description: userData.description || vendorData.description || 'No description available',
              categories: userData.categories || vendorData.categories || [],
              features: userData.features || vendorData.features || [],
              contactEmail: userData.email || vendorData.contactEmail || vendorData.email || '',
              contactPhone: userData.phone || vendorData.contactPhone || vendorData.phone || '',
              logoUrl: userData.logoUrl || vendorData.logoUrl || '', // Prioritize user data for logo
              status: vendorData.status || 'active',
              socialLinks: userData.socialLinks || vendorData.socialLinks || {},
              eventId: eventId
            });
          } else {
            // Fallback to event vendor data if user not found
            vendorsData.push({
              id: vendorDoc.id,
              vendorId: vendorId,
              businessName: vendorData.businessName || 'Unknown Business',
              description: vendorData.description || 'No description available',
              categories: vendorData.categories || [],
              features: vendorData.features || [],
              contactEmail: vendorData.contactEmail || vendorData.email || '',
              contactPhone: vendorData.contactPhone || vendorData.phone || '',
              logoUrl: vendorData.logoUrl || '',
              status: vendorData.status || 'active',
              socialLinks: vendorData.socialLinks || {},
              eventId: eventId
            });
          }
        } catch (userError) {
          console.error(`Error fetching user data for vendor ${vendorId}:`, userError);
          // Fallback to event vendor data
          vendorsData.push({
            id: vendorDoc.id,
            vendorId: vendorId,
            businessName: vendorData.businessName || 'Unknown Business',
            description: vendorData.description || 'No description available',
            categories: vendorData.categories || [],
            features: vendorData.features || [],
            contactEmail: vendorData.contactEmail || vendorData.email || '',
            contactPhone: vendorData.contactPhone || vendorData.phone || '',
            logoUrl: vendorData.logoUrl || '',
            status: vendorData.status || 'active',
            socialLinks: vendorData.socialLinks || {},
            eventId: eventId
          });
        }
      }
      
      eventVendors = vendorsData;
      isVendorsLoading = false;
    } catch (err) {
      console.error('Error fetching event vendors:', err);
      eventVendors = [];
      isVendorsLoading = false;
    }
  }

  // UPDATED: Fetch concert payments for a specific event - include both 'paid' and 'completed' statuses
  async function fetchConcertPayments(eventName) {
    try {
      isConcertDataLoading = true;
      const db = getFirestore();
      const paymentsRef = collection(db, 'payments');
      
      // UPDATE: Include both 'paid' and 'completed' statuses in the query
      const paymentsQuery = query(
        paymentsRef,
        where('event', '==', eventName),
        where('status', 'in', ['paid', 'completed'])
      );

      const paymentsSnapshot = await getDocs(paymentsQuery);
      
      const paymentsData = [];
      paymentsSnapshot.forEach((doc) => {
        const paymentData = doc.data();
        paymentsData.push({
          id: doc.id,
          ...paymentData
        });
      });
      
      concertPayments = paymentsData;
      isConcertDataLoading = false;
    } catch (err) {
      console.error('Error fetching concert payments:', err);
      concertPayments = [];
      isConcertDataLoading = false;
    }
  }

  function calculateEstimatedRevenue(eventData) {
    if (eventData.eventType === 'free') {
      return 0;
    }
    
    if (eventData.pricingTiers && Array.isArray(eventData.pricingTiers)) {
      const totalTiers = eventData.pricingTiers.length;
      const attendeesPerTier = Math.floor((eventData.expectedAttendees || 0) / totalTiers);
      
      return eventData.pricingTiers.reduce((total, tier) => {
        return total + ((tier.price || 0) * attendeesPerTier);
      }, 0);
    }
    
    return (eventData.expectedAttendees || 0) * 50;
  }

  // Check if event is a festival or concert (should show vendor analytics)
  function isVendorEvent(event) {
    const category = event.firestoreData.category?.toLowerCase() || '';
    const eventType = event.type?.toLowerCase() || '';
    
    return category.includes('festival') || 
           category.includes('concert') ||
           eventType.includes('festival') || 
           eventType.includes('concert');
  }

  // Check if event is a concert specifically
  function isConcertEvent(event) {
    const category = event.firestoreData.category?.toLowerCase() || '';
    const eventType = event.type?.toLowerCase() || '';
    
    return category.includes('concert') || eventType.includes('concert');
  }

  // Check if event is a festival
  function isFestivalEvent(event) {
    const category = event.firestoreData.category?.toLowerCase() || '';
    const eventType = event.type?.toLowerCase() || '';
    
    return category.includes('festival') || eventType.includes('festival');
  }

  // Check if event is a conference
  function isConferenceEvent(event) {
    const category = event.firestoreData.category?.toLowerCase() || '';
    const eventType = event.type?.toLowerCase() || '';
    
    return category.includes('conference') || eventType.includes('conference');
  }

  async function showDetails(event) {
    selectedEvent = event;
    selectedVendor = null;
    concertPayments = [];
    
    if (isVendorEvent(event)) {
      await fetchEventVendors(event.id);
    } else {
      eventVendors = [];
    }
    
    // Check if this event has concert payments (only for concerts)
    if (isConcertEvent(event)) {
      await fetchConcertPayments(event.name);
    }
    
    showPopup = true;
  }

  function closePopup() {
    showPopup = false;
    selectedEvent = null;
    selectedVendor = null;
    eventVendors = [];
    concertPayments = [];
  }

  function handleVendorSelection(vendor) {
    selectedVendor = vendor;
  }

  function backToVendorList() {
    selectedVendor = null;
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

  // Format percentage
  function formatPercentage(value) {
    return `${Math.round(value)}%`;
  }

  // Calculate total concert metrics - ONLY FOR CONCERT EVENTS
  $: totalConcertMetrics = {
    totalTicketsSold: concertPerformance.reduce((sum, concert) => sum + concert.ticketsSold, 0),
    totalRevenue: concertPerformance.reduce((sum, concert) => sum + concert.revenue, 0),
    averageAttendanceRate: concertPerformance.length > 0 
      ? concertPerformance.reduce((sum, concert) => sum + concert.attendanceRate, 0) / concertPerformance.length 
      : 0,
    soldOutEvents: concertPerformance.filter(concert => concert.isSoldOut).length,
    totalConcerts: concertPerformance.length
  };

  // Export functions
  function exportEventCSV() {
    if (!selectedEvent) return;
    
    const admin = selectedEvent.adminData;
    let csv = "Metric,Value\n";

    for (const [label, value] of Object.entries(admin)) {
      csv += `${label},${value}\n`;
    }

    downloadCSV(csv, `${selectedEvent?.name?.replace(/\s+/g, "_") || "event"}_analytics.csv`);
  }

  function exportVendorCSV(vendorData = null) {
    if (!selectedVendor) return;
    
    const salesDataToUse = vendorData?.salesData || [];
    const totalSalesToUse = vendorData?.totalSales || 0;
    const averageSaleToUse = vendorData?.averageSale || 0;
    const peakSaleToUse = vendorData?.peakSale || 0;
    const ordersCountToUse = vendorData?.ordersCount || 0;
    const completedOrdersCountToUse = vendorData?.completedOrdersCount || 0;
    const pendingOrdersCountToUse = vendorData?.pendingOrdersCount || 0;
    const isMultiDayToUse = vendorData?.isMultiDay || false;

    const escapeCSV = (value) => {
      if (value === null || value === undefined) return '';
      const stringValue = String(value);
      if (stringValue.includes('"') || stringValue.includes(',') || stringValue.includes('\n')) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };

    let csv = [];
    
    csv.push("SEP=,");
    csv.push("");
    csv.push("VENDOR ANALYTICS REPORT");
    csv.push(`Generated on:,${escapeCSV(new Date().toLocaleString('en-MY'))}`);
    csv.push("");
    
    // Vendor Basic Information
    csv.push("VENDOR BASIC INFORMATION");
    csv.push(`Business Name,${escapeCSV(selectedVendor.businessName)}`);
    csv.push(`Description,${escapeCSV(selectedVendor.description || 'N/A')}`);
    csv.push(`Categories,${escapeCSV(selectedVendor.categories?.map(cat => cat.name).join('; ') || 'No categories')}`);
    csv.push(`Contact Email,${escapeCSV(selectedVendor.contactEmail || 'N/A')}`);
    csv.push(`Contact Phone,${escapeCSV(selectedVendor.contactPhone || 'N/A')}`);
    csv.push(`Event,${escapeCSV(selectedEvent?.name || 'N/A')}`);
    csv.push("");
    
    // Sales Metrics
    csv.push("SALES METRICS SUMMARY");
    csv.push(`Total Sales (RM),${totalSalesToUse.toFixed(2)}`);
    csv.push(`Average Sale Amount (RM),${averageSaleToUse.toFixed(2)}`);
    csv.push(`Peak Sale Amount (RM),${peakSaleToUse.toFixed(2)}`);
    csv.push(`Total Orders,${ordersCountToUse}`);
    csv.push(`Completed Orders,${completedOrdersCountToUse}`);
    csv.push(`Pending Orders,${pendingOrdersCountToUse}`);
    csv.push(`Completion Rate,${(ordersCountToUse > 0 ? Math.round((completedOrdersCountToUse / ordersCountToUse) * 100) : 0)}%`);
    
    downloadCSV(csv.join('\n'), `${selectedVendor.businessName.replace(/\s+/g, "_")}_analytics.csv`);
  }

  function exportConcertCSV() {
    if (!selectedEvent || concertPayments.length === 0) return;

    const escapeCSV = (value) => {
      if (value === null || value === undefined) return '';
      const stringValue = String(value);
      if (stringValue.includes('"') || stringValue.includes(',') || stringValue.includes('\n')) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };

    let csv = [];
    
    csv.push("SEP=,");
    csv.push("");
    csv.push("Concert Ticket Sales Analytics");
    csv.push("");
    csv.push(`Event Name,${escapeCSV(selectedEvent.name)}`);
    csv.push(`Event Date,${escapeCSV(selectedEvent.date)}`);
    csv.push(`Total Revenue,${concertPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0).toFixed(2)}`);
    csv.push(`Total Tickets Sold,${concertPayments.reduce((sum, payment) => {
      if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
        return sum + payment.ticketDetails.reduce((ticketSum, ticket) => ticketSum + (ticket.quantity || 1), 0);
      }
      return sum + 1;
    }, 0)}`);
    csv.push(`Total Transactions,${concertPayments.length}`);
    csv.push("");
    
    // Individual transactions
    csv.push("Individual Transactions");
    csv.push("Customer Name,Email,Ticket Details,Amount,Purchase Date,Status");
    concertPayments.forEach(payment => {
      const ticketSummary = payment.ticketDetails && Array.isArray(payment.ticketDetails) 
        ? payment.ticketDetails.map(ticket => `${ticket.quantity}x ${ticket.name}`).join('; ')
        : '1x General Admission';
      
      const purchaseDate = new Date(payment.createdAt);
      const readableDate = purchaseDate.toLocaleDateString('en-MY', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      
      csv.push(`${escapeCSV(payment.name || 'N/A')},${escapeCSV(payment.email || 'N/A')},${escapeCSV(ticketSummary)},${(payment.amount || 0).toFixed(2)},${escapeCSV(readableDate)},${payment.status || 'paid'}`);
    });
    
    downloadCSV(csv.join('\n'), `${selectedEvent.name.replace(/\s+/g, "_")}_ticket_sales.csv`);
  }

  function downloadCSV(csvContent, fileName) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
  }

  onMount(() => {
    isClient = true;
    fetchEvents();
  });
</script>

<!-- =============================================== -->
<!-- MAIN DASHBOARD LAYOUT -->
<!-- =============================================== -->
<div class="bg-gray-50">
  <!-- ===== MAIN CONTENT ===== -->
  <main class="w-full py-8">
    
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
            <button 
              on:click={fetchEvents}
              class="mt-2 text-sm text-red-600 hover:text-red-500 underline"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    {:else if events.length === 0}
      <!-- No Events State -->
      <div class="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6">
        <div class="flex">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-yellow-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-yellow-700">
              No events found. Events will appear here once they are created in the system.
            </p>
          </div>
        </div>
      </div>
    {:else}
      <!-- ===== UPDATED: TOP ROW - Three Cards Side by Side ===== -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8 w-full">
        <!-- Revenue Analytics Card -->
        <div>
          <RevenueAnalytics 
            {revenueChartData}
            totalRevenue={dashboardStats.totalRevenue}
          />
        </div>
        
        <!-- Events Overview Card -->
        <div>
          <EventsOverview {dashboardStats} {events} />
        </div>
        
        <!-- Ticket Sales Widget Card -->
        <div>
          <TicketSalesWidget on:showFullChart={() => showFullChart = true} />
        </div>
        
        <!-- Festival Vendor Sales Card -->
        <div>
          <FestivalSalesWidget on:showFullChart={() => showFullFestivalSales = true} />
        </div>
        
        <!-- Concert Performance + Event Details Row -->
        <div class="lg:col-span-2">
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
            <!-- Concert Performance Card -->
            <div>
              <ConcertPerformance 
                {concertPerformance}
                {concertFnbPerformance}
                {totalConcertMetrics}
              />
            </div>
            
            <!-- UPDATED: Event Details Widget -->
            <div>
              <EventDetails 
                {events}
                {dashboardStats}
                on:eventDetailsClick={handleEventDetailsClick}
              />
            </div>
          </div>
        </div>
      </div>
    {/if}
  </main>

  <!-- Event Details Modal (Popup) -->
  {#if showPopup && selectedEvent}
    <div
    class="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center p-4"
    on:click={closePopup}
    tabindex="-1"
    aria-hidden="true"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      tabindex="0"
      class="bg-white rounded-lg shadow-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto focus:outline-none"
      on:click|stopPropagation
      on:keydown={(e) => e.key === 'Escape' && closePopup()}
    >
      <!-- Sticky Header -->
      <div class="sticky top-0 bg-white z-10 border-b border-gray-200 p-6">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-4">
            {#if selectedVendor}
              <button
                on:click={backToVendorList}
                class="flex items-center text-blue-600 hover:text-blue-800 transition-colors"
              >
                <svg class="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                Back to Event Details
              </button>
            {/if}
            <h2 id="modal-title" class="text-2xl font-light">
              {#if selectedVendor}
                {selectedVendor.businessName} - Analytics
              {:else}
                {selectedEvent.name}
              {/if}
            </h2>
          </div>
          <button 
            on:click={closePopup}
            class="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Close modal"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Scrollable Content -->
      <div class="p-6">
        {#if selectedVendor}
          <!-- Vendor Analytics View -->
          <VendorAnalytics 
            {selectedVendor}
            eventData={selectedEvent}
            onExportCSV={exportVendorCSV}
          />
        {:else}
          <!-- Event Details View -->

          <!-- Concert Ticket Sales Analytics -->
          {#if isConcertEvent(selectedEvent) && concertPayments.length > 0}
            <div class="mb-6">
              <ConcertAnalytics 
                payments={concertPayments}
                eventData={selectedEvent}
                onExportCSV={exportConcertCSV}
              />
            </div>
          {:else if isConcertEvent(selectedEvent) && !isConcertDataLoading}
            <!-- No concert payments found -->
            <div class="mb-6 bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded">
              <div class="flex">
                <div class="flex-shrink-0">
                  <svg class="h-5 w-5 text-yellow-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                  </svg>
                </div>
                <div class="ml-3">
                  <h3 class="text-sm font-medium text-yellow-800">
                    No Ticket Sales Data Available
                  </h3>
                  <div class="mt-2 text-sm text-yellow-700">
                    <p>This concert doesn't have any ticket sales records yet.</p>
                    <p class="mt-1">This could mean:</p>
                    <ul class="list-disc list-inside mt-1 space-y-1">
                      <li>The concert hasn't started yet</li>
                      <li>No tickets have been sold for this event</li>
                      <li>Payment records are not yet available</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          {/if}

          <!-- Vendor Selection for Festival/Concert Events -->
          {#if eventVendors.length > 0}
            <div class="mb-6 bg-blue-50 border-l-4 border-blue-400 p-4 rounded">
              <h3 class="text-lg font-medium text-blue-900 mb-3">Vendor Analytics</h3>
              <p class="text-blue-700 mb-4">
                This {selectedEvent.type.toLowerCase()} has {eventVendors.length} vendors. Select a vendor to view their analytics:
              </p>
              
              {#if isVendorsLoading}
                <div class="flex justify-center py-4">
                  <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                </div>
              {:else}
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {#each eventVendors as vendor}
                    <button
                      on:click={() => handleVendorSelection(vendor)}
                      class="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow text-left"
                    >
                      <div class="flex items-center space-x-3">
                        {#if vendor.logoUrl}
                          <img 
                            src={vendor.logoUrl} 
                            alt={vendor.businessName}
                            class="w-12 h-12 rounded-full object-cover"
                          />
                        {:else}
                          <div class="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
                            <span class="text-gray-500 text-sm">📊</span>
                          </div>
                        {/if}
                        <div class="flex-1">
                          <h4 class="font-medium text-gray-900">{vendor.businessName}</h4>
                          <p class="text-sm text-gray-500">
                            {vendor.categories?.map(cat => cat.name).join(', ') || 'No categories'}
                          </p>
                        </div>
                      </div>
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
          {:else if isVendorEvent(selectedEvent) && !isVendorsLoading}
            <!-- No vendors found for festival/concert -->
            <div class="mb-6 bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded">
              <div class="flex">
                <div class="flex-shrink-0">
                  <svg class="h-5 w-5 text-yellow-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                  </svg>
                </div>
                <div class="ml-3">
                  <h3 class="text-sm font-medium text-yellow-800">
                    No Vendor Data Available
                  </h3>
                  <div class="mt-2 text-sm text-yellow-700">
                    <p>This {selectedEvent.type.toLowerCase()} doesn't have any vendor records yet.</p>
                  </div>
                </div>
              </div>
            </div>
          {/if}

          <!-- Regular Event Analytics (for non-vendor events or when no vendors) -->
          <div class="space-y-6">
            {#if isClient && eventVendors.length === 0 && !isVendorEvent(selectedEvent) && !isConferenceEvent(selectedEvent)}
              <div class="bg-gray-50 p-4 rounded-lg">
                <Chart event={selectedEvent} chartType="line" />
              </div>
              <div class="bg-gray-50 p-4 rounded-lg">
                <Chart event={selectedEvent} chartType="bar" />
              </div>
            {:else if isClient && eventVendors.length === 0 && isVendorEvent(selectedEvent) && !isConcertEvent(selectedEvent)}
              <!-- No charts for festival events without vendors -->
              <div class="bg-gray-50 p-6 rounded-lg text-center">
                <p class="text-gray-500">No analytics data available for this {selectedEvent.type.toLowerCase()} yet.</p>
                <p class="text-sm text-gray-400 mt-2">
                  Analytics will appear here once vendors are assigned and sales data becomes available.
                </p>
              </div>
            {:else if isClient && isConferenceEvent(selectedEvent)}
              <!-- Fallback for conference events without analytics data -->
              <div class="bg-gray-50 p-6 rounded-lg text-center">
                <p class="text-gray-500">No analytics data available for this conference yet.</p>
                <p class="text-sm text-gray-400 mt-2">
                  Analytics will appear here once attendee registrations and event data become available.
                </p>
              </div>
            {/if}
          </div>

          <!-- Event Info & Metrics -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <!-- Event Details -->
            <div class="bg-gray-50 p-4 rounded-lg">
              <h3 class="text-lg font-medium mb-2">Event Details</h3>
              <p class="text-gray-600"><span class="font-medium">Type:</span> {selectedEvent.type}</p>
              <p class="text-gray-600"><span class="font-medium">Date:</span> {selectedEvent.date}</p>
              <p class="text-gray-600"><span class="font-medium">Details:</span> {selectedEvent.details}</p>
              <p class="text-gray-600"><span class="font-medium">Location:</span> {selectedEvent.firestoreData.locationName || 'Not specified'}</p>
              <p class="text-gray-600"><span class="font-medium">Event Type:</span> {selectedEvent.firestoreData.eventType || 'Not specified'}</p>
            </div>

            <!-- Metrics -->
            <div class="bg-gray-50 p-4 rounded-lg">
              <h3 class="text-lg font-medium mb-2">Event Information</h3>
              <p class="text-gray-600"><span class="font-medium">Attendees:</span> {selectedEvent.adminData["Total Attendees"].toLocaleString()}</p>
              <p class="text-gray-600"><span class="font-medium">Revenue:</span> RM{selectedEvent.adminData["Total Revenue"].toLocaleString()}</p>
              <p class="text-gray-600"><span class="font-medium">Category:</span> {selectedEvent.firestoreData.category || 'Not specified'}</p>
              {#if eventVendors.length > 0}
                <p class="text-gray-600"><span class="font-medium">Total Vendors:</span> {eventVendors.length}</p>
              {:else if isVendorEvent(selectedEvent)}
                <p class="text-gray-600"><span class="font-medium">Vendors:</span> <span class="text-yellow-600">No vendors assigned</span></p>
              {/if}
              {#if isConcertEvent(selectedEvent) && concertPayments.length > 0}
                <p class="text-gray-600"><span class="font-medium">Ticket Sales:</span> {concertPayments.length}</p>
                <p class="text-gray-600"><span class="font-medium">Ticket Revenue:</span> RM{concertPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0).toLocaleString()}</p>
              {/if}
            </div>
          </div>

          <!-- Action Buttons - Context Aware -->
          <div class="px-6 py-3 flex justify-end space-x-3 mt-6">
            {#if selectedVendor}
              <!-- Export for individual vendor analytics -->
              <button 
                on:click={exportVendorCSV}
                class="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
              >
                Export Vendor CSV
              </button>
            {:else if !isVendorEvent(selectedEvent)}
              <!-- Export for regular events (non-vendor events) -->
              <button 
                on:click={exportEventCSV}
                class="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
              >
                Export CSV
              </button>
            {/if}
            <button 
              on:click={closePopup}
              class="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300 transition focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
            >
              Close
            </button>
          </div>
        {/if}
      </div>
    </div>
  </div>
  {/if}

  <!-- NEW: Full Ticket Sales Chart Modal -->
  {#if showFullChart}
    <!-- Full Chart Modal -->
   <div 
      class="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center p-4"
      on:click={() => showFullChart = false}
      role="button"
      tabindex="0"
      on:keydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          showFullChart = false;
        }
      }}
      aria-label="Close modal"
    >
      <div 
        class="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] overflow-hidden"
        on:click|stopPropagation
        role="none"
      >
        <!-- Modal Header -->
        <div class="flex items-center justify-between p-6 border-b border-gray-200">
          <h3 class="text-xl font-semibold text-gray-900">Ticket Sales Analytics</h3>
          <button 
            on:click={() => showFullChart = false}
            class="text-gray-400 hover:text-gray-600 transition-colors"
            type="button"
            aria-label="Close modal"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <!-- Scrollable Modal Content -->
        <div class="overflow-y-auto max-h-[calc(90vh-80px)]">
          <div class="p-6">

            <TicketSalesChart height="600px" {ticketSalesYears} {selectedTicketSalesYear} />
          </div>
        </div>
      </div>
    </div>
  {/if}

  <!-- Festival Performance Full Chart Modal -->
  {#if showFullFestivalSales}
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-lg shadow-2xl w-full max-w-7xl">
        <!-- Modal Header -->
        <div class="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 class="text-xl font-bold text-gray-900">Festival Performance Analytics</h2>
          <button
            on:click={() => showFullFestivalSales = false}
            class="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Close modal"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <!-- Scrollable Modal Content -->
        <div class="overflow-y-auto max-h-[calc(90vh-80px)]">
          <div class="p-6">
            <FestivalSalesChart />
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>