<!-- Test Environment Event Manager - Uses Dummy Data Instead of Firebase -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { createEventDispatcher } from 'svelte';
  import { toast } from 'svelte-sonner';
  import EventForm from '$features/adminDashboard/components/EventForm.svelte';
  import EventDetailView from '$features/adminDashboard/components/EventDetailView.svelte';
  import type { AppEvent } from '$features/shared/types/event';
  import { dummyEventService } from '$features/adminDashboard/services/dummyEventService';

  export let events: AppEvent[] = [];
  const dispatch = createEventDispatcher();

  let filter: 'all' | 'ongoing' | 'upcoming' | 'past' = 'all';
  let showCreateModal = false;
  let selectedEvent: AppEvent | null = null;
  let isProcessing = false;
  let unsubscribe: (() => void) | null = null;

  // Statistics - calculated from dummy data
  $: stats = dummyEventService.getEventStats();
  $: totalEvents = stats.totalEvents;
  $: ongoingEvents = stats.ongoingEvents;
  $: upcomingEvents = stats.upcomingEvents;
  $: pastEvents = stats.pastEvents;

  onMount(() => {
    console.log('🧪 TEST EVENT MANAGER: Loading dummy events data');
    
    // Subscribe to dummy event changes (simulates Firestore onSnapshot)
    unsubscribe = dummyEventService.onEventsChange((updatedEvents) => {
      events = updatedEvents;
      console.log(`🧪 TEST: Loaded ${events.length} dummy events`);
    });
  });

  onDestroy(() => {
    if (unsubscribe) {
      unsubscribe();
    }
  });

  function filteredEvents() {
    const now = new Date();
    return events.filter(event => {
      const start = new Date(event.startDate);
      const end = new Date(event.endDate);
      
      switch (filter) {
        case 'ongoing':
          return start <= now && end >= now;
        case 'upcoming':
          return start > now;
        case 'past':
          return end < now;
        case 'all':
        default:
          return true;
      }
    });
  }

  function getEventStatus(event: AppEvent): 'ongoing' | 'upcoming' | 'past' {
    const now = new Date();
    const start = new Date(event.startDate);
    const end = new Date(event.endDate);
    
    if (start <= now && end >= now) return 'ongoing';
    if (start > now) return 'upcoming';
    return 'past';
  }

  async function handleEventCreated(e: CustomEvent<AppEvent>) {
    try {
      isProcessing = true;
      console.log('🧪 TEST: Creating dummy event:', e.detail.title);
      
      // Use dummy service instead of Firestore
      const newEvent = await dummyEventService.withDelay(() => {
        return dummyEventService.addEvent(e.detail);
      }, 300); // Simulate network delay

      showCreateModal = false;
      toast.success(`Test event "${newEvent.title}" created successfully`);
      console.log('✅ TEST: Dummy event created:', newEvent.id);
    } catch (error) {
      toast.error('Failed to create test event');
      console.error('❌ TEST: Event creation failed:', error);
    } finally {
      isProcessing = false;
    }
  }
  
  async function handleEventUpdated(e: CustomEvent<AppEvent>) {
    try {
      isProcessing = true;
      const { id, ...updateData } = e.detail;
      console.log('🧪 TEST: Updating dummy event:', id);
      
      // Use dummy service instead of Firestore
      const updatedEvent = await dummyEventService.withDelay(() => {
        return dummyEventService.updateEvent(id, updateData);
      }, 300);

      if (updatedEvent) {
        selectedEvent = null;
        toast.success(`Test event "${updatedEvent.title}" updated successfully`);
        console.log('✅ TEST: Dummy event updated:', id);
      } else {
        throw new Error('Event not found');
      }
    } catch (error) {
      toast.error('Failed to update test event');
      console.error('❌ TEST: Event update failed:', error);
    } finally {
      isProcessing = false;
    }
  }

  async function handleEventDeleted(e: CustomEvent<string>) {
    try {
      isProcessing = true;
      const eventId = e.detail;
      console.log('🧪 TEST: Deleting dummy event:', eventId);
      
      // Use dummy service instead of Firestore
      const success = await dummyEventService.withDelay(() => {
        return dummyEventService.deleteEvent(eventId);
      }, 300);

      if (success) {
        selectedEvent = null;
        toast.success('Test event deleted successfully');
        console.log('✅ TEST: Dummy event deleted:', eventId);
      } else {
        throw new Error('Event not found');
      }
    } catch (error) {
      toast.error('Failed to delete test event');
      console.error('❌ TEST: Event deletion failed:', error);
    } finally {
      isProcessing = false;
    }
  }

  function handleEventSelected(event: AppEvent) {
    selectedEvent = event;
    console.log('🧪 TEST: Selected event for details:', event.title);
  }

  function handleFilterChange(newFilter: typeof filter) {
    filter = newFilter;
    console.log('🧪 TEST: Changed filter to:', newFilter);
  }
</script>

<div class="Event-Manager">
  <!-- Test Environment Notice -->
  <div class="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
    <div class="flex items-center gap-2">
      <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <span class="text-blue-800 font-medium">Test Mode: Using Dummy Events Data</span>
    </div>
    <p class="text-blue-700 text-sm mt-1">
      This is a test environment with {totalEvents} dummy events. All operations are simulated and won't affect production data.
    </p>
  </div>

  <div class="mb-8">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <button
        class="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
        on:click={() => showCreateModal = true}
        data-testid="create-event-button"
        disabled={isProcessing}>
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
      on:click={() => handleFilterChange('all')} 
      aria-label="Click to show all events"
      data-testid="total-events-card"
      disabled={isProcessing}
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
      on:click={() => handleFilterChange('ongoing')} 
      aria-label="Click to filter and view live events"
      data-testid="ongoing-events-card"
      disabled={isProcessing}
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
      on:click={() => handleFilterChange('upcoming')} 
      aria-label="Click to filter and view upcoming events"
      data-testid="upcoming-events-card"
      disabled={isProcessing}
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
      on:click={() => handleFilterChange('past')} 
      aria-label="Click to filter and view completed events"
      data-testid="past-events-card concert-events-card"
      disabled={isProcessing}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-gray-700 transition-colors">Completed</p>
          <p class="text-3xl font-bold text-gray-900 group-hover:text-gray-800 transition-colors">{pastEvents}</p>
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
        {filteredEvents().length} {filteredEvents().length === 1 ? 'event' : 'events'}
      </span>
    </div>
  </div>

  {#if filteredEvents().length === 0}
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
    <!-- Event Grid WITHOUT Descriptions BUT WITH Status Badges -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {#each filteredEvents() as event (event.id)}
        {@const status = getEventStatus(event)}
        <div 
          class="bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md transition-all duration-200 cursor-pointer"
          role="button"
          tabindex="0"
          on:click={() => handleEventSelected(event)}
          on:keydown={(e) => e.key === 'Enter' && handleEventSelected(event)}
        >
          <!-- Event Image -->
          <div class="aspect-video bg-gradient-to-br from-gray-100 to-gray-200 rounded-t-xl flex items-center justify-center">
            {#if event.imageUrl}
              <img src={event.imageUrl} alt={event.title} class="w-full h-full object-cover rounded-t-xl" />
            {:else}
              <svg class="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            {/if}
          </div>

          <!-- Event Content -->
          <div class="p-6">
            <!-- Status Badge -->
            <div class="mb-3">
              {#if status === 'ongoing'}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 border border-green-200">
                  <div class="w-1.5 h-1.5 bg-green-500 rounded-full mr-1.5 animate-pulse"></div>
                  Live Now
                </span>
              {:else if status === 'upcoming'}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800 border border-orange-200">
                  <div class="w-1.5 h-1.5 bg-orange-500 rounded-full mr-1.5"></div>
                  Upcoming
                </span>
              {:else}
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200">
                  <div class="w-1.5 h-1.5 bg-gray-500 rounded-full mr-1.5"></div>
                  Completed
                </span>
              {/if}
            </div>

            <div class="flex items-start justify-between mb-2">
              <h3 class="font-semibold text-gray-900 text-lg leading-tight">{event.title}</h3>
              <span class="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full ml-2 whitespace-nowrap">
                {event.category}
              </span>
            </div>

            <div class="space-y-2 text-sm">
              <!-- Date Range -->
              <div class="flex items-center text-gray-500">
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                {new Date(event.startDate).toLocaleDateString()} - {new Date(event.endDate).toLocaleDateString()}
              </div>

              <!-- Location -->
              <div class="flex items-center text-gray-500">
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {event.location}
              </div>

              <!-- Attendee Count Only (Progress Bar Removed) -->
              <div class="flex items-center text-gray-500">
                <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                {event.expectedAttendees || 0} expected attendees
              </div>
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}

  <!-- Create Event Modal -->
  {#if showCreateModal}
    <div class="fixed inset-0 bg-white z-50 overflow-y-auto">
      <div class="min-h-full">
        <!-- Header with close button -->
        <div class="bg-white border-b border-gray-200 px-6 py-4 sm:px-8 relative">
          <!-- Close button - positioned at top right -->
          <button
            type="button"
            class="absolute top-4 right-4 sm:right-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 p-2 transition-colors"
            on:click={() => showCreateModal = false}
            aria-label="Close create event modal"
          >
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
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
              on:eventCreated={handleEventCreated} 
              on:cancel={() => showCreateModal = false}
              disabled={isProcessing}
            />
          </div>
        </div>
      </div>
    </div>
  {/if}

  <!-- Event Detail Modal -->
  {#if selectedEvent}
    <div class="fixed inset-0 bg-white z-50 overflow-y-auto">
      <EventDetailView 
        event={selectedEvent} 
        on:eventUpdated={handleEventUpdated}
        on:eventDeleted={handleEventDeleted}
        on:close={() => selectedEvent = null}
        fullScreen={true}
      />
    </div>
  {/if}
</div>

