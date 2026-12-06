<!-- src/features/vendorDashboard/components/EventSwitcher.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { getFirestore, collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
  import { selectedEventId, switchToEvent } from '$lib/stores/vendorEventContext';
  
  export let vendorId: string;
  export let showLabel = true;
  export let size: 'sm' | 'md' | 'lg' = 'md';
  
  let availableEvents: Array<{id: string, title: string, hasMenu: boolean, itemCount: number}> = [];
  let loadingEvents = false;
  let currentEventName = '';
  
  // Update event name when selected event changes
  $: if ($selectedEventId && availableEvents.length > 0) {
    const event = availableEvents.find(e => e.id === $selectedEventId);
    currentEventName = event?.title || 'Unknown Event';
  }
  
  /**
   * Load all events that this vendor is approved for
   */
  const loadAvailableEvents = async () => {
    try {
      loadingEvents = true;
      
      // Get all approved vendor applications for this user
      const applicationsQuery = query(
        collection(getFirestore(), 'vendorApplications'),
        where('userId', '==', vendorId),
        where('status', '==', 'approved')
      );
      
      const applicationsSnapshot = await getDocs(applicationsQuery);
      const eventIds = applicationsSnapshot.docs.map(doc => doc.data().eventId);
      
      // Get event details and order counts
      const events = [];
      for (const eventId of eventIds) {
        try {
          // Get event details
          const eventDoc = await getDoc(doc(getFirestore(), 'events', eventId));
          if (eventDoc.exists()) {
            const eventData = eventDoc.data();
            
            // Count orders for this event
            const ordersQuery = query(
              collection(getFirestore(), 'fnbpayment'),
              where('vendorId', '==', vendorId),
              where('eventId', '==', eventId)
            );
            const ordersSnapshot = await getDocs(ordersQuery);
            
            events.push({
              id: eventId,
              title: (eventData?.title || 'Unknown Event').replace(/[\r\n]+/g, ' '),
              hasMenu: true,
              itemCount: ordersSnapshot.size
            });
          }
        } catch (err) {
          console.warn('Error loading event details for', eventId, err);
        }
      }
      
      availableEvents = events;
      
      // Update current event name based on selected event
      const currentEvent = events.find(e => e.id === $selectedEventId);
      currentEventName = currentEvent?.title || 'Unknown Event';
      
      console.log('DEBUG EventSwitcher: Available events loaded:', events);
    } catch (error) {
      console.error('Error loading available events:', error);
    } finally {
      loadingEvents = false;
    }
  };
  
  /**
   * Switch to a different event using centralized system
   */
  const handleSwitchEvent = async (newEventId: string) => {
    if (newEventId === $selectedEventId) return;
    
    // Use centralized event switching
    switchToEvent(newEventId, true);
    
    // Update local event name
    const event = availableEvents.find(e => e.id === newEventId);
    currentEventName = event?.title || 'Unknown Event';
    
    console.log('DEBUG EventSwitcher: Switched to event:', $selectedEventId, currentEventName);
  };
  
  onMount(() => {
    loadAvailableEvents();
  });
  
  // Size classes
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-5 py-3 text-lg'
  };
</script>

{#if availableEvents.length > 1}
  <div class="flex items-center gap-3">
    {#if showLabel}
      <label for="event-switcher" class="text-sm font-medium text-gray-700 whitespace-nowrap">
        Current Event:
      </label>
    {/if}
    
    <div class="relative flex-1 min-w-0">
      {#if loadingEvents}
        <div class="flex items-center gap-2 text-gray-500">
          <div class="animate-spin rounded-full h-4 w-4 border-2 border-gray-300 border-t-gray-600"></div>
          <span class="text-sm">Loading events...</span>
        </div>
      {:else}
        <select
          id="event-switcher"
          bind:value={$selectedEventId}
          on:change={(e) => handleSwitchEvent(e.currentTarget.value)}
          class={`w-full ${sizeClasses[size]} bg-white border-2 border-gray-200 rounded-xl shadow-sm hover:border-blue-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all whitespace-nowrap overflow-hidden text-ellipsis appearance-none cursor-pointer font-medium text-gray-800 pr-10 bg-[url('data:image/svg+xml;charset=UTF-8,%3csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"%3e%3cpolyline points="6 9 12 15 18 9"%3e%3c/polyline%3e%3c/svg%3e')] bg-[length:18px] bg-[right_0.75rem_center] bg-no-repeat`}
        >
          {#each availableEvents as event}
            <option value={event.id} class="py-2 px-3">
              {event.title} {event.itemCount > 0 ? `(${event.itemCount} orders)` : ''}
            </option>
          {/each}
        </select>
      {/if}
    </div>
  </div>
{:else if availableEvents.length === 1}
  <!-- Single event - just show the name -->
  {#if showLabel}
    <div class="flex items-center gap-2 text-base text-gray-700 whitespace-nowrap">
      <span class="font-semibold">Event:</span>
      <span class="truncate font-medium">{currentEventName}</span>
    </div>
  {/if}
{:else if !loadingEvents}
  <!-- No events found -->
  <div class="text-sm text-gray-500">
    No active events found
  </div>
{/if}