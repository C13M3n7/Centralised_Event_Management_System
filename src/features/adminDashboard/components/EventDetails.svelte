<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\EventDetails.svelte -->
<script>
  import { createEventDispatcher } from 'svelte';
  
  const dispatch = createEventDispatcher();
  
  export let events = [];

  // Format currency
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }

  // Format date
  function formatDate(dateString) {
    if (!dateString || dateString === 'TBD - TBD') return 'Date TBD';
    return dateString;
  }

  // Get event type badge color
  function getEventTypeColor(eventType) {
    switch (eventType) {
      case 'paid': return 'bg-green-100 text-green-800';
      case 'free': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  // Get category badge color
  function getCategoryColor(category) {
    const categoryLower = category?.toLowerCase() || '';
    if (categoryLower.includes('concert')) return 'bg-purple-100 text-purple-800';
    if (categoryLower.includes('festival')) return 'bg-orange-100 text-orange-800';
    if (categoryLower.includes('sports')) return 'bg-red-100 text-red-800';
    if (categoryLower.includes('conference')) return 'bg-indigo-100 text-indigo-800';
    return 'bg-gray-100 text-gray-800';
  }

  // Handle event details button click
  function handleEventDetailsClick(event) {
    dispatch('eventDetailsClick', event);
  }
</script>

<div class="bg-white rounded-lg shadow-lg p-4 h-full">
  <!-- Compact Header -->
  <div class="mb-4">
    <h3 class="text-base font-semibold text-gray-900">Event Details</h3>
    <p class="text-xs text-gray-600">{events.length} total events</p>
  </div>
  
  <!-- Event List - Increased height and spacing -->
  <div class="space-y-3 max-h-64 overflow-y-auto">
    {#each events as event}
      <div class="border border-gray-200 rounded-lg p-3 hover:shadow-md transition-shadow bg-gray-50">
        <div class="flex justify-between items-start mb-2">
          <div class="flex-1 min-w-0">
            <h4 class="font-medium text-gray-900 text-sm truncate" title={event.name}>
              {event.name}
            </h4>
            <p class="text-sm text-gray-500 mt-1">
              {formatDate(event.date)}
            </p>
          </div>
        </div>
        
        <!-- Event Metadata -->
        <div class="flex items-center justify-between mt-2">
          <div class="flex items-center space-x-2">
            <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium {getEventTypeColor(event.firestoreData.eventType)}">
              {event.firestoreData.eventType || 'unknown'}
            </span>
            {#if event.firestoreData.category}
              <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium {getCategoryColor(event.firestoreData.category)}">
                {event.firestoreData.category}
              </span>
            {/if}
          </div>
        </div>
        
        <!-- Location -->
        {#if event.firestoreData.locationName}
          <div class="flex items-center mt-2 text-sm text-gray-500">
            <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span class="truncate">{event.firestoreData.locationName}</span>
          </div>
        {/if}
        
        <!-- Event Details Button -->
        <div class="mt-3">
          <button
            on:click={() => handleEventDetailsClick(event)}
            class="w-full inline-flex items-center justify-center px-3 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
          >
            <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            View Details
          </button>
        </div>
      </div>
    {:else}
      <div class="text-center py-8 text-gray-500">
        <div class="flex justify-center items-center text-center" style="height: 120px;">
          <div>
            <svg class="w-8 h-8 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p class="mt-2 text-sm text-gray-500">No events available</p>
          </div>
        </div>
      </div>
    {/each}
  </div>
</div>