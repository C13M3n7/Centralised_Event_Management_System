<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\EventsOverview.svelte -->
<script>
  import AttendanceChart from './AttendanceChart.svelte';
  import AttendanceAnalyticsModal from './AttendanceAnalyticsModal.svelte';

  export let dashboardStats = {
    totalEvents: 0,
    upcomingEvents: 0,
    paidEvents: 0,
    freeEvents: 0,
    completedEvents: 0
  };

  export let events = [];

  let activeTab = 'overview'; // 'overview' or 'attendance'
  let selectedEventId = null;
  let showEventDropdown = false;
  let showFullAnalytics = false;

  // Get events with attendance data for dropdown
  let eventsWithData = [];

  // Select event function
  function selectEvent(eventId) {
    selectedEventId = eventId;
    showEventDropdown = false;
  }

  // Close dropdown when clicking outside
  function handleClickOutside(event) {
    if (!event.target.closest('.event-dropdown') && !event.target.closest('.event-selector')) {
      showEventDropdown = false;
    }
  }

  // Add event listener for clicks
  import { onMount, onDestroy } from 'svelte';
  
  onMount(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener('click', handleClickOutside);
    }
  });

  onDestroy(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('click', handleClickOutside);
    }
  });
</script>

<div class="bg-white rounded-lg shadow-lg p-4 h-full flex flex-col">
  <div class="flex items-center justify-between mb-2">
    <h3 class="text-base font-semibold text-gray-900">Events Overview</h3>
    
    {#if activeTab === 'attendance' && events.length > 0}
      <div class="relative">
        <button
          on:click={() => showEventDropdown = !showEventDropdown}
          class="event-selector flex items-center gap-1 px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 transition-colors"
        >
          <span class="max-w-[80px] truncate text-xs">
            {selectedEventId ? (events.find(e => e.id === selectedEventId)?.name || 'Select Event') : 'Select Event'}
          </span>
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        
        <!-- Dropdown Menu -->
        {#if showEventDropdown}
          <div class="event-dropdown absolute top-full right-0 mt-1 z-10 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[160px] max-h-40 overflow-y-auto">
            {#each events as event}
              <button
                on:click={() => selectEvent(event.id)}
                class="w-full text-left px-2 py-1 text-xs hover:bg-gray-50 transition-colors {selectedEventId === event.id ? 'bg-blue-50 text-blue-700' : 'text-gray-700'}"
              >
                <span class="truncate text-xs">{event.name}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>

  <!-- Tab Navigation -->
  <div class="flex mb-2 bg-gray-100 rounded-lg p-0.5">
    <button
      class="flex-1 px-2 py-1 text-xs font-medium rounded transition-colors {activeTab === 'overview' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}"
      on:click={() => activeTab = 'overview'}
    >
      Overview
    </button>
    <button
      class="flex-1 px-2 py-1 text-xs font-medium rounded transition-colors {activeTab === 'attendance' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}"
      on:click={() => activeTab = 'attendance'}
    >
      Attendance
    </button>
  </div>

  <!-- Tab Content -->
  <div class="flex-1 min-h-0">
    {#if activeTab === 'overview'}
      <div class="h-full flex flex-col">
        <div class="grid grid-cols-2 gap-1 mb-2">
          <div class="text-center p-1 bg-blue-50 rounded">
            <p class="text-base font-bold text-blue-600">{dashboardStats.totalEvents}</p>
            <p class="text-xs text-blue-800">Total Events</p>
          </div>
          <div class="text-center p-1 bg-green-50 rounded">
            <p class="text-base font-bold text-green-600">{dashboardStats.upcomingEvents}</p>
            <p class="text-xs text-green-800">Upcoming</p>
          </div>
        </div>
        
        <div class="space-y-2 flex-1 flex flex-col justify-center">
          <div class="flex justify-between text-xs">
            <span class="text-gray-600">Paid Events</span>
            <span class="font-medium text-gray-900">{dashboardStats.paidEvents}</span>
          </div>
          <div class="flex justify-between text-xs">
            <span class="text-gray-600">Free Events</span>
            <span class="font-medium text-gray-900">{dashboardStats.freeEvents}</span>
          </div>
          <div class="flex justify-between text-xs">
            <span class="text-gray-600">Completed Events</span>
            <span class="font-medium text-gray-900">{dashboardStats.completedEvents}</span>
          </div>
        </div>
      </div>
    {:else if activeTab === 'attendance'}
      <div class="h-full flex flex-col">
        <div class="flex-1">
          <AttendanceChart {events} bind:selectedEventId />
        </div>
        
        <!-- View Detailed Analytics Button -->
        <div class="mt-2 pt-2 border-t border-gray-200">
          <button
            on:click={() => showFullAnalytics = true}
            disabled={!selectedEventId}
            class="w-full text-xs text-blue-600 hover:text-blue-800 font-medium py-1 rounded hover:bg-blue-50 transition-colors flex items-center justify-center space-x-1 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Full Analytics</span>
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>

<!-- Attendance Analytics Modal -->
{#if showFullAnalytics && selectedEventId}
  <AttendanceAnalyticsModal 
    {selectedEventId} 
    {events}
    onClose={() => showFullAnalytics = false}
  />
{/if}

<style>
  .event-dropdown {
    scrollbar-width: thin;
    scrollbar-color: #cbd5e0 #f1f5f9;
  }

  .event-dropdown::-webkit-scrollbar {
    width: 6px;
  }

  .event-dropdown::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 10px;
  }

  .event-dropdown::-webkit-scrollbar-thumb {
    background: #cbd5e0;
    border-radius: 10px;
  }

  .event-dropdown::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
</style>