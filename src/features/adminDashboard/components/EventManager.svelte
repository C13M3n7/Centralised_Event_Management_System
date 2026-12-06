<!-- src\features\adminDashboard\components\EventManager.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { createEventDispatcher } from 'svelte';
  import { browser } from '$app/environment';
  import { db } from '$lib/firebase';
  import { collection, onSnapshot, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
  import { toast } from 'svelte-sonner';
  import EventForm from './EventForm.svelte';
  import EventDetailView from './EventDetailView.svelte';
  // CHANGE: Use AppEvent from event.ts
  import type { AppEvent } from '$features/shared/types/event';


  export let events: AppEvent[] = [];
  const dispatch = createEventDispatcher();

  let filter: 'all' | 'ongoing' | 'upcoming' | 'past' = 'all';
  let showCreateModal = false;
  let selectedEvent: AppEvent | null = null;
  let isProcessing = false;
  let isLoading = true;

  // Store for completed events from pastEvents collection
  let completedEvents: AppEvent[] = [];
  let completedEventsLoading = false;

  // Reactive statement to trigger when filter changes
  $: {
    console.log('Filter changed to:', filter);
    console.log('Events array length:', events.length);
  }

  // Helper function to parse dates (handles both ISO strings and Firestore Timestamps)
  function parseEventDate(dateValue: any): Date | null {
    if (!dateValue) return null;
    
    // Check if it's a Firestore Timestamp
    if (typeof dateValue === 'object' && 'toDate' in dateValue) {
      return dateValue.toDate();
    }
    
    // Otherwise treat as string/Date
    try {
      return new Date(dateValue);
    } catch {
      return null;
    }
  }

  // Statistics
  $: totalEvents = events.length + completedEvents.length;
  $: ongoingEvents = events.filter(event => {
    const now = new Date();
    const start = parseEventDate(event.startDate);
    const end = parseEventDate(event.endDate);
    if (!start || !end) return false;
    return start <= now && end >= now;
  }).length;
  $: upcomingEvents = events.filter(event => {
    const now = new Date();
    const start = parseEventDate(event.startDate);
    if (!start) return false;
    return start > now;
  }).length;
  // Use completedEvents.length for completed count
  $: completedEventsCount = completedEvents.length;


  // Firestore listeners
  let unsubscribeEvents: (() => void) | null = null;
  let unsubscribePastEvents: (() => void) | null = null;

  function listenToEvents() {
    if (unsubscribeEvents) unsubscribeEvents();
    isLoading = true;
    unsubscribeEvents = onSnapshot(collection(db, 'events'), (snapshot) => {
      events = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppEvent));
      isLoading = false;
    }, (error) => {
      toast.error("Error loading events");
      isLoading = false;
    });
  }

  function listenToPastEvents() {
    if (unsubscribePastEvents) unsubscribePastEvents();
    completedEventsLoading = true;
    unsubscribePastEvents = onSnapshot(collection(db, 'pastEvents'), (snapshot) => {
      completedEvents = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppEvent));
      completedEventsLoading = false;
    }, (error) => {
      toast.error("Error loading completed events");
      completedEventsLoading = false;
    });
  }

  // Always listen to both events and pastEvents collections
  onMount(() => {
    if (!browser) {
      isLoading = false;
      completedEventsLoading = false;
      return;
    }
    listenToEvents();
    listenToPastEvents();
    return () => {
      if (unsubscribeEvents) unsubscribeEvents();
      if (unsubscribePastEvents) unsubscribePastEvents();
    };
  });


  // Reactive filtered events (use completedEvents for 'past', otherwise events)
  $: filteredEvents = (() => {
    const now = new Date();
    if (filter === 'past') {
      // Show all completed events from pastEvents
      return completedEvents.slice().sort((a, b) => {
        // Sort by endDate descending
        const aEnd = parseEventDate(a.endDate)?.getTime() || 0;
        const bEnd = parseEventDate(b.endDate)?.getTime() || 0;
        return bEnd - aEnd;
      });
    }
    if (filter === 'all') {
      // Show all events: merge current and completed, sort by endDate descending
      return [...events, ...completedEvents].slice().sort((a, b) => {
        const aEnd = parseEventDate(a.endDate)?.getTime() || 0;
        const bEnd = parseEventDate(b.endDate)?.getTime() || 0;
        return bEnd - aEnd;
      });
    }
    // Otherwise, filter from events collection
    return events.filter(event => {
      const startDate = parseEventDate(event.startDate);
      const endDate = parseEventDate(event.endDate);
      if (!startDate || !endDate) return false;
      switch (filter) {
        case 'ongoing':
          return startDate <= now && endDate >= now;
        case 'upcoming':
          return startDate > now;
        default:
          return true;
      }
    });
  })();

  async function handleEventCreated(e: CustomEvent<AppEvent>) {
    try {
      isProcessing = true;
      
      // Create a clean event object without undefined fields
      const eventData = Object.fromEntries(
        Object.entries(e.detail).filter(([_, v]) => v !== undefined && v !== null)
      ) as AppEvent;

      // Add to Firestore - use events collection
      await addDoc(collection(db, 'events'), eventData);
      
      showCreateModal = false;
      toast.success('Event created successfully');
    } catch (error) {
      toast.error('Failed to create event');
      console.error(error);
    } finally {
      isProcessing = false;
    }
  }
  
  async function handleEventUpdated(e: CustomEvent<AppEvent>) {
    try {
      isProcessing = true;
      const { id, ...updateData } = e.detail;
      
      if (id) {
        await updateDoc(doc(db, 'events', id), updateData);
        toast.success('Event updated successfully');
      }
    } catch (error) {
      toast.error('Failed to update event');
      console.error(error);
    } finally {
      isProcessing = false;
      selectedEvent = null;
    }
  }

  async function handleEventDeleted(e: CustomEvent<string>) {
    try {
      isProcessing = true;
      const eventId = e.detail;
      
      await deleteDoc(doc(db, 'events', eventId));
      toast.success('Event deleted successfully');
    } catch (error) {
      toast.error('Failed to delete event');
      console.error(error);
    } finally {
      isProcessing = false;
      selectedEvent = null;
    }
  }
</script>

<div class="Event-Manager">
  <div class="mb-8">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <button
        class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
        on:click={() => showCreateModal = true}
        data-testid="create-event-button">
        <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Create Event
      </button>
    </div>
  </div>

  <!-- Event Statistics Dashboard -->
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-8">
    <!-- Total Events -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-6 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer w-full text-left"
      class:border-blue-500={filter === 'all'}
      class:bg-blue-50={filter === 'all'}
      class:border-gray-200={filter !== 'all'}
      on:click={() => filter = 'all'} 
      aria-label="Click to show all events"
      data-testid="total-events-card"
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-blue-600 transition-colors">Total Events</p>
          <p class="text-3xl font-bold text-gray-900 group-hover:text-blue-700 transition-colors">{totalEvents}</p>
          <p class="text-xs text-gray-500 mt-1">Click to filter</p>
        </div>
        <div class="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center group-hover:bg-blue-100 transition-colors">
          <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </div>
      </div>
      {#if filter === 'all'}
        <div class="absolute -top-1 -right-1 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Live Events -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-6 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer w-full text-left"
      class:border-green-500={filter === 'ongoing'}
      class:bg-green-50={filter === 'ongoing'}
      class:border-gray-200={filter !== 'ongoing'}
      on:click={() => {
        console.log('Live Events button clicked');
        filter = 'ongoing';
        console.log('Filter set to:', filter);
      }} 
      aria-label="Click to filter and view live events"
      data-testid="ongoing-events-card"
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-green-600 transition-colors">Live Events</p>
          <p class="text-3xl font-bold text-gray-900 group-hover:text-green-700 transition-colors">{ongoingEvents}</p>
          <p class="text-xs text-gray-500 mt-1">Click to filter</p>
        </div>
        <div class="w-12 h-12 bg-green-50 rounded-xl flex items-center justify-center group-hover:bg-green-100 transition-colors">
          <div class="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
        </div>
      </div>
      {#if filter === 'ongoing'}
        <div class="absolute -top-1 -right-1 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Upcoming Events -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-6 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer w-full text-left"
      class:border-orange-500={filter === 'upcoming'}
      class:bg-orange-50={filter === 'upcoming'}
      class:border-gray-200={filter !== 'upcoming'}
      on:click={() => {
        console.log('Upcoming Events button clicked');
        filter = 'upcoming';
        console.log('Filter set to:', filter);
      }} 
      aria-label="Click to filter and view upcoming events"
      data-testid="upcoming-events-card"
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-orange-600 transition-colors">Upcoming</p>
          <p class="text-3xl font-bold text-gray-900 group-hover:text-orange-700 transition-colors">{upcomingEvents}</p>
          <p class="text-xs text-gray-500 mt-1">Click to filter</p>
        </div>
        <div class="w-12 h-12 bg-orange-50 rounded-xl flex items-center justify-center group-hover:bg-orange-100 transition-colors">
          <svg class="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
      </div>
      {#if filter === 'upcoming'}
        <div class="absolute -top-1 -right-1 w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Completed Events -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-6 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer w-full text-left"
      class:border-gray-500={filter === 'past'}
      class:bg-gray-50={filter === 'past'}
      class:border-gray-200={filter !== 'past'}
      on:click={() => {
        console.log('Completed Events button clicked');
        filter = 'past';
        console.log('Filter set to:', filter);
      }} 
      aria-label="Click to filter and view completed events"
      data-testid="past-events-card"
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-gray-700 transition-colors">Completed</p>
          <p class="text-3xl font-bold text-gray-900 group-hover:text-gray-800 transition-colors">{completedEventsCount}</p>
          <p class="text-xs text-gray-500 mt-1">Click to filter</p>
        </div>
        <div class="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center group-hover:bg-gray-100 transition-colors">
          <svg class="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      </div>
      {#if filter === 'past'}
        <div class="absolute -top-1 -right-1 w-6 h-6 bg-gray-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>
  </div>

  <!-- Filter Display -->
  <div class="mb-6">
    <div class="flex items-center gap-3">
      <h2 class="text-lg font-semibold text-gray-900">
        {#if filter === 'all'}All Events
        {:else if filter === 'ongoing'}Live Events  
        {:else if filter === 'upcoming'}Upcoming Events
        {:else if filter === 'past'}Completed Events
        {/if}
      </h2>
      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
        {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}
      </span>
    </div>
  </div>

  {#if isLoading}
    <div class="bg-white rounded-xl shadow-sm p-8 text-center border border-gray-100">
      <div class="flex flex-col items-center">
        <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p class="mt-4 text-sm text-gray-600">Loading events...</p>
      </div>
    </div>
  {:else if filteredEvents.length === 0}
    <div class="bg-white rounded-xl shadow-sm p-8 text-center border border-gray-100">
      <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
      <h3 class="mt-2 text-lg font-medium text-gray-900">No {filter === 'all' ? '' : filter} events found</h3>
      <p class="mt-1 text-sm text-gray-500">
        {#if filter === 'all'}
          Get started by creating your first event.
        {:else}
          Try switching to a different filter or create a new event.
        {/if}
      </p>
    </div>
  {:else}
    <div class="grid gap-6 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
      {#each filteredEvents as event (event.id)}
        {@const now = new Date()}
        {@const start = parseEventDate(event.startDate)}
        {@const end = parseEventDate(event.endDate)}
        <div 
          class="bg-white overflow-hidden shadow-sm rounded-xl border border-gray-100 hover:shadow-lg hover:scale-[1.02] transition-all duration-200 cursor-pointer group"
          on:click={() => selectedEvent = event}
          role="button"
          tabindex="0"
          on:keydown={(e) => e.key === 'Enter' && (selectedEvent = event)}
        >
          {#if event.imageUrl}
            <div class="h-48 bg-gray-200 overflow-hidden">
              <img src={event.imageUrl} alt={event.title} class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
            </div>
          {/if}
          <div class="px-6 py-5">
            <div class="flex items-start justify-between gap-3">
              <h3 class="text-lg leading-6 font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">{event.title}</h3>
              <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                {event.category}
              </span>
            </div>
            
            <!-- Status Badge -->
            <div class="mt-3 flex gap-2">
              {#if start && end && start <= now && end >= now}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                  <div class="w-1.5 h-1.5 bg-green-400 rounded-full mr-1.5"></div>
                  Live Now
                </span>
              {:else if start && start > now}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                  <div class="w-1.5 h-1.5 bg-orange-400 rounded-full mr-1.5"></div>
                  Upcoming
                </span>
              {:else}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                  <div class="w-1.5 h-1.5 bg-gray-400 rounded-full mr-1.5"></div>
                  Completed
                </span>
              {/if}
              
              <!-- Paid/Free Indicator -->
              {#if event.eventType === 'paid'}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 border border-purple-200">
                  💳 Paid
                </span>
              {:else}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-200">
                  🆓 Free
                </span>
              {/if}
            </div>
            
            <div class="mt-4 space-y-2">
              <div class="flex items-center text-sm text-gray-600">
                <svg class="flex-shrink-0 mr-2 h-4 w-4 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd" />
                </svg>
                {#if start && end}
                  {start.toLocaleDateString()} - {end.toLocaleDateString()}
                {:else}
                  Date TBD
                {/if}
              </div>
              <div class="flex items-center text-sm text-gray-600">
                <svg class="flex-shrink-0 mr-2 h-4 w-4 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M9 12a1 1 0 01-.117-1.993L9 10h2a1 1 0 01.117 1.993L11 12H9z" />
                  <path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd" />
                </svg>
                {event.expectedAttendees ? `${event.expectedAttendees} Expected` : 'Attendees: TBD'}
              </div>
            </div>
            
            {#if event.eventBriefUrl}
              <div class="mt-4">
                <button 
                  class="inline-flex items-center text-blue-600 hover:text-blue-800 text-sm font-medium"
                  on:click|stopPropagation={() => window.open(event.eventBriefUrl, '_blank')}
                >
                  <svg class="h-4 w-4 mr-1.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fill-rule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm2 10a1 1 0 10-2 0v3a1 1 0 102 0v-3zm2-3a1 1 0 011 1v5a1 1 0 11-2 0v-5a1 1 0 011-1zm4-1a1 1 0 10-2 0v7a1 1 0 102 0V8z" clip-rule="evenodd" />
                  </svg>
                  Event Brief
                </button>
              </div>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}

  {#if showCreateModal}
    <div class="fixed inset-0 bg-white z-50 overflow-y-auto">
      <div class="min-h-full">
        <!-- Header with close button -->
        <div class="bg-white border-b border-gray-200 px-6 py-4 sm:px-8 relative">
          <!-- Close button - positioned at top right with improved contrast -->
          <button
            type="button"
            class="absolute top-4 right-4 sm:right-6 rounded-lg bg-red-500 hover:bg-red-600 text-white shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 p-2.5 transition-all transform hover:scale-105"
            on:click={() => showCreateModal = false}
            aria-label="Close create event modal"
            title="Close"
          >
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          
          <!-- Header content -->
          <div class="pr-12">
            <h1 class="text-2xl font-bold text-gray-900">Create New Event</h1>
            <p class="mt-1 text-sm text-gray-600">Fill in the details to create a new event</p>
          </div>
        </div>
        
        <!-- Form content -->
        <div class="px-6 py-8 sm:px-8">
          <div class="max-w-4xl mx-auto">
            <EventForm 
              on:save={handleEventCreated} 
              on:cancel={() => showCreateModal = false}
              disabled={isProcessing}
            />
          </div>
        </div>
      </div>
    </div>
  {/if}

    {#if selectedEvent}
      <div class="fixed inset-0 bg-white z-50 overflow-y-auto">
        <EventDetailView 
          event={selectedEvent} 
          on:updated={handleEventUpdated}
          on:deleted={handleEventDeleted}
          on:close={() => selectedEvent = null}
          fullScreen={true}
        />
      </div>
    {/if}
  </div>