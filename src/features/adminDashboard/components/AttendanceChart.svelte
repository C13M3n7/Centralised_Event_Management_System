<!-- AttendanceChart.svelte -->
<script>
  import { onMount } from 'svelte';
  import { 
    getFirestore, 
    collection, 
    getDocs,
    query,
    where 
  } from 'firebase/firestore';

  export let events = [];
  export let selectedEventId = null;
  
  let attendanceData = [];
  let isLoading = true;

  async function fetchAttendanceData() {
    try {
      const db = getFirestore();
      const paymentsRef = collection(db, 'payments');
      const paymentsSnapshot = await getDocs(paymentsRef);

      // Map to store attendance by event
      const eventAttendanceMap = new Map();

      // Initialize map with all events
      events.forEach(event => {
        eventAttendanceMap.set(event.id, {
          eventName: event.name,
          eventId: event.id,
          ticketsPurchased: 0,
          ticketsCompleted: 0
        });
      });

      // Process payments
      paymentsSnapshot.forEach((doc) => {
        const payment = doc.data();
        
        // Find matching event by eventId or event name
        let eventId = payment.eventId;
        if (!eventId && payment.event) {
          const matchingEvent = events.find(e => 
            e.name === payment.event || e.firestoreData?.title === payment.event
          );
          if (matchingEvent) {
            eventId = matchingEvent.id;
          }
        }

        if (eventId && eventAttendanceMap.has(eventId)) {
          const eventData = eventAttendanceMap.get(eventId);
          
          // Count tickets purchased (paid, free, or completed status)
          if (payment.status === 'paid' || payment.status === 'free' || payment.status === 'completed') {
            const ticketQuantity = calculateTicketQuantity(payment);
            eventData.ticketsPurchased += ticketQuantity;
            
            // Count tickets completed (only completed status)
            if (payment.status === 'completed') {
              eventData.ticketsCompleted += ticketQuantity;
            }
          }
        }
      });

      // Convert map to array and filter out events with no tickets
      attendanceData = Array.from(eventAttendanceMap.values())
        .filter(data => data.ticketsPurchased > 0)
        .sort((a, b) => b.ticketsPurchased - a.ticketsPurchased);

      // Set default selected event to first one with data
      if (attendanceData.length > 0 && !selectedEventId) {
        selectedEventId = attendanceData[0].eventId;
      }

      isLoading = false;
    } catch (error) {
      console.error('Error fetching attendance data:', error);
      isLoading = false;
    }
  }

  function calculateTicketQuantity(payment) {
    let quantity = 0;
    
    // Check ticketDetails array
    if (payment.ticketDetails && Array.isArray(payment.ticketDetails)) {
      quantity = payment.ticketDetails.reduce((sum, ticket) => 
        sum + (ticket.quantity || 0), 0
      );
    }
    
    // Fallback to quantity field if ticketDetails doesn't exist or is empty
    if (quantity === 0 && payment.quantity) {
      quantity = payment.quantity;
    }
    
    // Default to 1 if no quantity information found
    return quantity > 0 ? quantity : 1;
  }

  function getAttendanceRate(data) {
    if (data.ticketsPurchased === 0) return 0;
    return Math.round((data.ticketsCompleted / data.ticketsPurchased) * 100);
  }

  function getProgressColor(rate) {
    if (rate >= 90) return 'bg-green-600';
    if (rate >= 70) return 'bg-blue-600';
    if (rate >= 50) return 'bg-yellow-600';
    return 'bg-red-600';
  }

  function getStatusBadge(rate) {
    if (rate >= 90) return { color: 'bg-green-100 text-green-800', text: 'Excellent' };
    if (rate >= 70) return { color: 'bg-blue-100 text-blue-800', text: 'Good' };
    if (rate >= 50) return { color: 'bg-yellow-100 text-yellow-800', text: 'Moderate' };
    return { color: 'bg-red-100 text-red-800', text: 'Low' };
  }

  onMount(() => {
    fetchAttendanceData();
  });

  // Reactive statement to refresh data when events change
  $: if (events && events.length > 0) {
    fetchAttendanceData();
  }

  // Get currently selected event data
  $: selectedEventData = attendanceData.find(d => d.eventId === selectedEventId);
  $: attendanceRate = selectedEventData ? getAttendanceRate(selectedEventData) : 0;
  $: statusBadge = getStatusBadge(attendanceRate);
</script>

<div class="h-full flex flex-col">
  {#if isLoading}
    <div class="flex-1 flex items-center justify-center">
      <div class="text-center">
        <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto mb-1"></div>
        <p class="text-xs text-gray-600">Loading...</p>
      </div>
    </div>
  {:else if attendanceData.length === 0}
    <div class="flex-1 flex items-center justify-center">
      <div class="text-center text-gray-500">
        <svg class="w-8 h-8 mx-auto mb-1 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <p class="text-xs">No ticket data</p>
      </div>
    </div>
  {:else if selectedEventData}
    <!-- Compact Stats -->
    <div class="grid grid-cols-2 gap-1 mb-2">
      <div class="text-center p-1 bg-blue-50 rounded">
        <p class="text-base font-bold text-blue-600">{selectedEventData.ticketsPurchased}</p>
        <p class="text-xs text-blue-800">Purchased</p>
      </div>
      <div class="text-center p-1 bg-green-50 rounded">
        <p class="text-base font-bold text-green-600">{selectedEventData.ticketsCompleted}</p>
        <p class="text-xs text-green-800">Attended</p>
      </div>
    </div>

    <!-- Attendance Rate -->
    <div class="mb-2">
      <div class="flex items-center justify-between mb-1">
        <span class="text-xs text-gray-600">Attendance Rate</span>
      </div>
      <div class="relative">
        <div class="w-full bg-gray-200 rounded-full h-4">
          <div 
            class="{getProgressColor(attendanceRate)} h-4 rounded-full transition-all duration-500 ease-out flex items-center justify-center"
            style="width: {attendanceRate}%"
          >
            <span class="text-xs font-semibold text-white">{attendanceRate}%</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Compact Breakdown -->
    <div class="space-y-1.5">
      <div class="flex justify-between text-xs">
        <span class="text-gray-600">Show Rate</span>
        <span class="font-semibold text-gray-900">{attendanceRate}%</span>
      </div>
      <div class="flex justify-between text-xs">
        <span class="text-gray-600">No-Shows</span>
        <span class="font-semibold text-red-600">{selectedEventData.ticketsPurchased - selectedEventData.ticketsCompleted}</span>
      </div>
    </div>
  {/if}
</div>

<style>
  /* Removed dropdown styles as dropdown is now in parent component */
</style>
