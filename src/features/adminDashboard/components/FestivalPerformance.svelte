<!-- C:\Users\User\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\features\adminDashboard\components\FestivalPerformance.svelte -->
<script>
  // Add Firestore imports
  import { getFirestore, collection, getDocs } from 'firebase/firestore';
  import { onMount, onDestroy } from 'svelte';

  export let totalFestivalMetrics = {
    totalRevenue: 0,
    totalVendors: 0,
    averageRevenuePerFestival: 0,
    totalFestivals: 0
  };
  
  // Expected revenue multiplier state
  export let expectedRevenueMultipliers = {};
  let editingMultiplier = null;
  let tempMultiplierValue = '';
  
  // Selected festival state
  let selectedFestivalId = '';
  let showFullConfiguration = false;
  let showEventDropdown = false;

  // Format currency
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }

  // Get selected festival
  $: selectedFestival = festivalPerformance.find(festival => festival.eventId === selectedFestivalId) || 
                        (festivalPerformance.length > 0 ? festivalPerformance[0] : null);

  // Set default selected festival when data loads
  $: if (festivalPerformance.length > 0 && !selectedFestivalId) {
    selectedFestivalId = festivalPerformance[0].eventId;
  }

  // Calculate expected revenue based on expected attendees and multiplier
  function calculateExpectedRevenue(festival) {
    const multiplier = expectedRevenueMultipliers[festival.eventId] || 25; // Default RM25 per attendee
    const expectedAttendees = festival.expectedAttendees || 0;
    return expectedAttendees * multiplier;
  }

  // Calculate performance percentage
  function calculatePerformancePercentage(festival) {
    const expectedRevenue = calculateExpectedRevenue(festival);
    const actualRevenue = festival.revenue || 0;
    
    if (expectedRevenue === 0) return actualRevenue > 0 ? 100 : 0;
    
    return ((actualRevenue - expectedRevenue) / expectedRevenue) * 100;
  }

  // Get performance status with embedded colors
  function getFestivalPerformanceStatus(festival) {
    const performancePercentage = calculatePerformancePercentage(festival);
    
    if (performancePercentage >= 0) {
      return {
        level: 'Above Target',
        color: '#10B981', // Green
      };
    } else if (performancePercentage >= -33) {
      return {
        level: 'Near Target',
        color: '#F59E0B', // Yellow
      };
    } else {
      return {
        level: 'Below Target',
        color: '#EF4444', // Red
      };
    }
  }

  // Start editing multiplier
  function startEditingMultiplier(festival) {
    editingMultiplier = festival.eventId;
    tempMultiplierValue = (expectedRevenueMultipliers[festival.eventId] || 25).toString();
  }

  // Save multiplier
  function saveMultiplier(festival) {
    const multiplier = parseFloat(tempMultiplierValue);
    if (!isNaN(multiplier) && multiplier > 0) {
      expectedRevenueMultipliers[festival.eventId] = multiplier;
      // Dispatch event to notify parent of multiplier change
      dispatch('multiplierChanged', {
        eventId: festival.eventId,
        multiplier: multiplier
      });
    }
    editingMultiplier = null;
    tempMultiplierValue = '';
  }

  // Cancel editing multiplier
  function cancelEditingMultiplier() {
    editingMultiplier = null;
    tempMultiplierValue = '';
  }

  // Calculate gauge rotation angle (0-180 degrees for semi-circle)
  function calculateGaugeRotation(festival) {
    const performancePercentage = calculatePerformancePercentage(festival);
    
    let rotation;
    if (performancePercentage <= -33) {
      const clampedPercentage = Math.max(performancePercentage, -100);
      rotation = ((clampedPercentage + 100) / 67) * 60;
    } else if (performancePercentage < 0) {
      rotation = 60 + ((performancePercentage + 33) / 33) * 30;
    } else {
      const clampedPercentage = Math.min(performancePercentage, 100);
      rotation = 90 + (clampedPercentage / 100) * 90;
    }
    
    return Math.min(180, Math.max(0, rotation));
  }

  // Select festival function
  function selectFestival(festival) {
    selectedFestivalId = festival.eventId;
    showEventDropdown = false;
  }

  // Close dropdown when clicking outside
  function handleClickOutside(event) {
    if (!event.target.closest('.event-dropdown') && !event.target.closest('.event-selector')) {
      showEventDropdown = false;
    }
  }

  // Create dispatcher for events
  import { createEventDispatcher } from 'svelte';
  const dispatch = createEventDispatcher();

  let festivalPerformance = [];

  // UPDATED: Fetch festival performance data from both events and pastEvents collections
  async function fetchAllFestivalPerformance() {
    try {
      const db = getFirestore();
      const eventsSnapshot = await getDocs(collection(db, 'events'));
      const pastEventsSnapshot = await getDocs(collection(db, 'pastEvents'));
      const allEvents = [];
      
      // Helper function to process festival documents
      function processFestivalDoc(doc, isPast = false) {
        const data = doc.data();
        const category = (data.category || '').toLowerCase();
        const title = (data.title || '').toLowerCase();
        
        // Check if this is a festival event
        if (category.includes('festival') || title.includes('festival')) {
          allEvents.push({
            eventId: doc.id,
            eventName: data.title || 'Untitled Festival',
            date: data.startDate || '',
            expectedAttendees: data.expectedAttendees || 0,
            revenue: data.revenue || 0,
            vendorCount: data.vendorCount || 0,
            isPast: isPast,
            // Add other relevant fields
            description: data.description || '',
            location: data.locationName || '',
            category: data.category || ''
          });
        }
      }
      
      // Process both current and past events
      eventsSnapshot.forEach(doc => processFestivalDoc(doc, false));
      pastEventsSnapshot.forEach(doc => processFestivalDoc(doc, true));
      
      // Sort by date descending (most recent first)
      allEvents.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      festivalPerformance = allEvents;
      
      console.log(`[FestivalPerformance] Loaded ${allEvents.length} festivals (${allEvents.filter(e => e.isPast).length} past, ${allEvents.filter(e => !e.isPast).length} current)`);
    } catch (error) {
      console.error('Error fetching festival performance data:', error);
      festivalPerformance = [];
    }
  }

  onMount(() => {
    fetchAllFestivalPerformance();
    document.addEventListener('click', handleClickOutside);
    
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  });
</script>

<div class="bg-white rounded-lg shadow-lg p-4 h-full">
  <!-- Compact Header -->
  <div class="flex items-center justify-between mb-2">
    <div>
      <h3 class="text-base font-semibold text-gray-900">Festival Performance</h3>
    </div>
    
    <!-- Compact Event Selector -->
    {#if festivalPerformance.length > 0}
      <div class="relative event-selector">
        <button
          on:click={() => showEventDropdown = !showEventDropdown}
          class="flex items-center space-x-1 text-xs text-gray-600 hover:text-gray-800 px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-50 transition-colors"
        >
          <span class="max-w-[80px] truncate text-xs">
            {selectedFestival ? selectedFestival.eventName : 'Select Festival'}
          </span>
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        
        <!-- Dropdown Menu -->
        {#if showEventDropdown && festivalPerformance.length > 0}
          <div class="event-dropdown absolute top-full right-0 mt-1 z-10 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[160px] max-h-40 overflow-y-auto">
            {#each festivalPerformance as festival}
              <button
                on:click={() => selectFestival(festival)}
                class="w-full text-left px-2 py-1 text-xs hover:bg-gray-50 transition-colors flex items-center justify-between {selectedFestival?.eventId === festival.eventId ? 'bg-purple-50 text-purple-700' : 'text-gray-700'}"
              >
                <span class="truncate flex-1 mr-2 text-xs">{festival.eventName}</span>
                {#if festival.isPast}
                  <span class="text-xs text-gray-400 bg-gray-100 px-1 rounded" title="Past Event">Past</span>
                {:else}
                  <span class="text-xs text-green-600 font-medium">{formatCurrency(festival.revenue)}</span>
                {/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
  
  <!-- Compact Content -->
  <div class="flex flex-col">
    <!-- Mini Stats -->
    <div class="grid grid-cols-2 gap-1 mb-2">
      <div class="text-center p-1 bg-purple-50 rounded">
        <p class="text-base font-bold text-purple-600">{totalFestivalMetrics.totalVendors}</p>
        <p class="text-xs text-purple-800">Vendors</p>
      </div>
      <div class="text-center p-1 bg-green-50 rounded">
        <p class="text-base font-bold text-green-600">{formatCurrency(totalFestivalMetrics.totalRevenue)}</p>
        <p class="text-xs text-green-800">Revenue</p>
      </div>
    </div>
    
    <!-- Selected Festival Gauge -->
    {#if selectedFestival}
      <div class="border border-gray-200 rounded-lg p-2 mb-2 bg-gradient-to-br from-purple-50 to-blue-50">
        <!-- Compact Event Info -->
        <div class="mb-1 text-center">
          <p class="text-xs font-medium text-gray-900 truncate" title={selectedFestival.eventName}>
            {selectedFestival.eventName}
          </p>
          {#if selectedFestival.date}
            <p class="text-xs text-gray-500">
              {selectedFestival.date}
              {#if selectedFestival.isPast}
                <span class="text-gray-400 ml-1">(Past)</span>
              {/if}
            </p>
          {/if}
        </div>
        
        <!-- Small Gauge -->
        <div class="flex items-center justify-center mb-1">
          <div class="relative" style="width: 100px; height: 50px;">
            <svg width="100" height="50" viewBox="0 0 100 50" class="absolute inset-0">
              <!-- Semi-circle gauge background -->
              <path d="M10,40 A40,40 0 0,1 30,15" fill="none" stroke="#EF4444" stroke-width="8" />
              <path d="M30,15 A40,40 0 0,1 70,15" fill="none" stroke="#F59E0B" stroke-width="8" />
              <path d="M70,15 A40,40 0 0,1 90,40" fill="none" stroke="#10B981" stroke-width="8" />
              
              <!-- Gauge Needle -->
              <line
                x1="50" y1="40" x2="50" y2="15"
                stroke="#1F2937" stroke-width="2" stroke-linecap="round"
                transform="rotate({calculateGaugeRotation(selectedFestival) - 90} 50 40)"
                class="transition-all duration-500"
              />
              
              <!-- Center Circle -->
              <circle cx="50" cy="40" r="3" fill="#1F2937" />
            </svg>
          </div>
        </div>
        
        <!-- Performance Details -->
        <div class="text-center mb-1">
          <span class="inline-flex items-center px-1 py-0.5 rounded-full text-xs font-medium text-white" style="background-color: {getFestivalPerformanceStatus(selectedFestival).color}">
            {getFestivalPerformanceStatus(selectedFestival).level}
          </span>
          <p class="text-sm font-bold mt-0.5" style="color: {getFestivalPerformanceStatus(selectedFestival).color}">
            {Math.round(calculatePerformancePercentage(selectedFestival))}%
          </p>
        </div>
        
        <!-- Revenue Comparison -->
        <div class="grid grid-cols-2 gap-1 text-xs">
          <div class="text-center p-0.5 bg-white rounded">
            <span class="text-gray-600 block text-xs">Actual</span>
            <span class="font-semibold text-purple-700 text-xs">{formatCurrency(selectedFestival.revenue)}</span>
          </div>
          <div class="text-center p-0.5 bg-white rounded">
            <span class="text-gray-600 block text-xs">Expected</span>
            <span class="font-semibold text-gray-700 text-xs">{formatCurrency(calculateExpectedRevenue(selectedFestival))}</span>
          </div>
        </div>
      </div>
    {:else}
      <!-- No Data State -->
      <div class="flex justify-center items-center text-center" style="height: 120px;">
        <div>
          <svg class="w-6 h-6 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          <p class="mt-1 text-xs text-gray-500">No festival data</p>
        </div>
      </div>
    {/if}
  </div>

  <!-- Compact Show More Button -->
  <div class="mt-2 pt-2 border-t border-gray-200">
    <button
      on:click={() => showFullConfiguration = true}
      class="w-full text-xs text-purple-600 hover:text-purple-800 font-medium py-1 rounded hover:bg-purple-50 transition-colors flex items-center justify-center space-x-1"
    >
      <span>View Detailed Analytics</span>
      <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
      </svg>
    </button>
  </div>
</div>

<!-- Enhanced Full Configuration Modal -->
{#if showFullConfiguration}
  <div 
    class="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center p-4"
    on:click={() => showFullConfiguration = false}
    role="button"
    tabindex="0"
    on:keydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        showFullConfiguration = false;
        }
    }}
    aria-label="Close modal"
    >
    <div 
        class="bg-white rounded-xl shadow-2xl w-full max-w-6xl max-h-[95vh] overflow-hidden"
        on:click|stopPropagation
        role="none"
    >
        <!-- Modal Header -->
        <div class="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-purple-50 to-blue-50">
        <div class="flex items-center space-x-4">
            <div class="p-2 bg-purple-100 rounded-lg">
            <svg class="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            </div>
            <div>
            <h3 class="text-2xl font-bold text-gray-900">Festival Performance Analytics</h3>
            <p class="text-gray-600">Detailed insights and performance metrics</p>
            </div>
        </div>
        
        <button 
            on:click={() => showFullConfiguration = false}
            class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            type="button"
            aria-label="Close modal"
            title="Close"
        >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
        </button>
        </div>
        
        <!-- Scrollable Modal Content -->
        <div class="overflow-y-auto max-h-[calc(95vh-80px)]">
        {#if selectedFestival}
            <div class="p-6 space-y-6">
            <!-- Event Selection and Multiplier Section -->
            <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <!-- Event Selector -->
                <div class="mb-6">
                <label for="festival-event-selector" class="block text-sm font-medium text-gray-700 mb-3">Select Festival Event</label>
                {#if festivalPerformance.length > 0}
                    <div class="relative event-selector max-w-md">
                    <button
                        on:click={() => showEventDropdown = !showEventDropdown}
                        on:keydown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            showEventDropdown = !showEventDropdown;
                        } else if (e.key === 'Escape' && showEventDropdown) {
                            e.preventDefault();
                            showEventDropdown = false;
                        }
                        }}
                        class="flex items-center justify-between w-full text-left px-4 py-3 text-base text-gray-700 hover:text-gray-900 border border-gray-300 bg-white hover:bg-gray-50 transition-colors shadow-sm rounded-lg"
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={showEventDropdown}
                        aria-label="Select festival event"
                    >
                        <span class="truncate font-medium">
                        {selectedFestival ? selectedFestival.eventName : 'Select Festival'}
                        </span>
                        <svg class="w-5 h-5 text-gray-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                        </svg>
                    </button>
                    
                    <!-- Dropdown Menu -->
                    {#if showEventDropdown && festivalPerformance.length > 0}
                        <div 
                        class="event-dropdown absolute top-full left-0 right-0 mt-1 z-20 bg-white rounded-lg shadow-xl border border-gray-200 py-2 max-h-60 overflow-y-auto"
                        role="listbox"
                        aria-label="Festival events"
                        >
                        <div class="px-4 py-2 border-b border-gray-100">
                            <p class="text-sm font-medium text-gray-700">Select Festival Event</p>
                        </div>
                        {#each festivalPerformance as festival}
                            <button
                            on:click={() => selectFestival(festival)}
                            on:keydown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                selectFestival(festival);
                                }
                            }}
                            class="w-full text-left px-4 py-3 text-sm hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 last:border-b-0 {selectedFestival?.eventId === festival.eventId ? 'bg-purple-50 text-purple-700 border-purple-100' : 'text-gray-700'}"
                            type="button"
                            role="option"
                            aria-selected={selectedFestival?.eventId === festival.eventId}
                            >
                            <div class="flex-1 min-w-0">
                                <p class="font-medium truncate">{festival.eventName}</p>
                                <p class="text-xs text-gray-500 mt-1">
                                  {festival.date}
                                  {#if festival.isPast}
                                    <span class="text-gray-400 ml-1">(Past Event)</span>
                                  {/if}
                                </p>
                            </div>
                            <div class="flex items-center space-x-2 ml-4 flex-shrink-0">
                                <span class="text-sm font-bold text-green-600">{formatCurrency(festival.revenue)}</span>
                                <span class="text-xs px-2 py-1 rounded-full {getFestivalPerformanceStatus(festival).color === '#10B981' ? 'bg-green-100 text-green-800' : getFestivalPerformanceStatus(festival).color === '#F59E0B' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}">
                                {getFestivalPerformanceStatus(festival).level}
                                </span>
                            </div>
                            </button>
                        {/each}
                        </div>
                    {/if}
                    </div>
                {/if}
                </div>

                <!-- Event Title and Multiplier Section -->
                <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
                <div class="flex-1">
                    <h4 class="text-xl font-bold text-gray-900">{selectedFestival.eventName}</h4>
                    <p class="text-gray-600">
                      {selectedFestival.date}
                      {#if selectedFestival.isPast}
                        <span class="text-gray-400 ml-2">(Past Event)</span>
                      {/if}
                    </p>
                </div>
                
                <!-- Multiplier Editor -->
                <div class="flex-shrink-0">
                    {#if editingMultiplier === selectedFestival.eventId}
                    <div class="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-blue-50 p-4 rounded-lg border border-blue-200">
                        <label for="multiplier-input" class="text-sm font-medium text-gray-700 whitespace-nowrap">Expected Revenue per Attendee:</label>
                        <div class="flex items-center gap-2">
                        <span class="text-gray-600 font-medium">RM</span>
                        <input
                            id="multiplier-input"
                            type="number"
                            bind:value={tempMultiplierValue}
                            class="w-20 px-3 py-2 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="25"
                            min="1"
                            step="1"
                            aria-label="Expected revenue per attendee amount"
                        />
                        <div class="flex gap-2">
                            <button
                            on:click={() => saveMultiplier(selectedFestival)}
                            on:keydown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                saveMultiplier(selectedFestival);
                                }
                            }}
                            class="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium whitespace-nowrap"
                            type="button"
                            >
                            Save
                            </button>
                            <button
                            on:click={cancelEditingMultiplier}
                            on:keydown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                cancelEditingMultiplier();
                                }
                            }}
                            class="px-4 py-2 text-sm bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors font-medium whitespace-nowrap"
                            type="button"
                            >
                            Cancel
                            </button>
                        </div>
                        </div>
                    </div>
                    {:else}
                    <div class="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                        <div class="flex items-center gap-2">
                        <span class="text-sm font-medium text-gray-700">Expected Revenue per Attendee:</span>
                        <span class="text-lg font-bold text-blue-600">RM{expectedRevenueMultipliers[selectedFestival.eventId] || 25}</span>
                        </div>
                        <button
                        on:click={() => startEditingMultiplier(selectedFestival)}
                        on:keydown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startEditingMultiplier(selectedFestival);
                            }
                        }}
                        class="px-4 py-2 text-sm bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors font-medium flex items-center gap-2 whitespace-nowrap"
                        title="Adjust expected revenue calculation"
                        type="button"
                        aria-label="Adjust expected revenue multiplier"
                        >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        <span>Adjust Multiplier</span>
                        </button>
                    </div>
                    {/if}
                </div>
                </div>
            </div>

            <!-- Performance Overview -->
            <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                <div class="flex flex-col xl:flex-row items-center justify-between gap-8">
                <!-- Gauge Visualization -->
                <div class="flex-1 max-w-lg">
                    <div class="flex items-center justify-center mb-6">
                    <div class="relative" style="width: 300px; height: 180px;">
                        <svg width="300" height="180" viewBox="0 0 300 180" class="absolute inset-0" aria-label="Performance gauge showing {Math.round(calculatePerformancePercentage(selectedFestival))}%">
                        <!-- Semi-circle gauge background -->
                        <path d="M30,150 A120,120 0 0,1 90,40" fill="none" stroke="#EF4444" stroke-width="20" />
                        <path d="M90,40 A120,120 0 0,1 210,40" fill="none" stroke="#F59E0B" stroke-width="20" />
                        <path d="M210,40 A120,120 0 0,1 270,150" fill="none" stroke="#10B981" stroke-width="20" />
                        
                        <!-- Gauge Needle -->
                        <line
                            x1="150" y1="150" x2="150" y2="40"
                            stroke="#1F2937" stroke-width="4" stroke-linecap="round"
                            transform="rotate({calculateGaugeRotation(selectedFestival) - 90} 150 150)"
                            class="transition-all duration-500"
                        />
                        
                        <!-- Center Circle -->
                        <circle cx="150" cy="150" r="8" fill="#1F2937" />
                        </svg>
                    </div>
                    </div>
                </div>

                <!-- Performance Summary -->
                <div class="flex-1 max-w-lg">
                    <div class="text-center mb-6">
                    <div class="inline-flex items-center px-6 py-3 rounded-full text-xl font-medium text-white mb-4 shadow-lg" style="background-color: {getFestivalPerformanceStatus(selectedFestival).color}">
                        {getFestivalPerformanceStatus(selectedFestival).level}
                    </div>
                    <p class="text-5xl font-bold mb-3" style="color: {getFestivalPerformanceStatus(selectedFestival).color}">
                        {Math.round(calculatePerformancePercentage(selectedFestival))}%
                    </p>
                    <p class="text-gray-600 text-lg">
                        {#if getFestivalPerformanceStatus(selectedFestival).level === 'Above Target'}
                        Meeting or exceeding expectations
                        {:else if getFestivalPerformanceStatus(selectedFestival).level === 'Near Target'}
                        Slightly below expectations
                        {:else}
                        Needs improvement
                        {/if}
                    </p>
                    </div>

                    <!-- Revenue Comparison -->
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="text-center p-4 bg-green-50 rounded-lg border border-green-200 shadow-sm">
                        <span class="text-green-600 block text-sm mb-2 font-medium">Actual Revenue</span>
                        <span class="text-2xl font-bold text-green-700">{formatCurrency(selectedFestival.revenue)}</span>
                    </div>
                    <div class="text-center p-4 bg-blue-50 rounded-lg border border-blue-200 shadow-sm">
                        <span class="text-blue-600 block text-sm mb-2 font-medium">Expected Revenue</span>
                        <span class="text-2xl font-bold text-blue-700">{formatCurrency(calculateExpectedRevenue(selectedFestival))}</span>
                    </div>
                    </div>
                </div>
                </div>
            </div>

            <!-- Detailed Metrics Grid -->
            <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div class="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div class="flex items-center space-x-3">
                    <div class="p-2 bg-purple-100 rounded-lg">
                    <svg class="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    </div>
                    <div>
                    <p class="text-sm font-medium text-gray-600">Vendors</p>
                    <p class="text-2xl font-bold text-purple-700">{selectedFestival.vendorCount}</p>
                    </div>
                </div>
                </div>

                <div class="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div class="flex items-center space-x-3">
                    <div class="p-2 bg-blue-100 rounded-lg">
                    <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    </div>
                    <div>
                    <p class="text-sm font-medium text-gray-600">Expected Attendees</p>
                    <p class="text-2xl font-bold text-blue-700">{selectedFestival.expectedAttendees.toLocaleString()}</p>
                    </div>
                </div>
                </div>

                <div class="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div class="flex items-center space-x-3">
                    <div class="p-2 bg-green-100 rounded-lg">
                    <svg class="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                    </svg>
                    </div>
                    <div>
                    <p class="text-sm font-medium text-gray-600">Revenue per Attendee</p>
                    <p class="text-2xl font-bold text-green-700">
                        {selectedFestival.expectedAttendees > 0 ? formatCurrency(selectedFestival.revenue / selectedFestival.expectedAttendees) : formatCurrency(0)}
                    </p>
                    </div>
                </div>
                </div>

                <div class="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                <div class="flex items-center space-x-3">
                    <div class="p-2 bg-orange-100 rounded-lg">
                    <svg class="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    </div>
                    <div>
                    <p class="text-sm font-medium text-gray-600">Performance vs Target</p>
                    <p class="text-2xl font-bold" style="color: {getFestivalPerformanceStatus(selectedFestival).color}">
                        {Math.round(calculatePerformancePercentage(selectedFestival))}%
                    </p>
                    </div>
                </div>
                </div>
            </div>

            <!-- Performance Explanation with Extra Bottom Space -->
            <div class="bg-blue-50 border border-blue-200 rounded-xl p-6 lg:p-8 mb-8 lg:mb-12">
                <h5 class="text-lg lg:text-xl font-semibold text-blue-900 mb-4 lg:mb-6">Understanding Performance Metrics</h5>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 text-sm lg:text-base text-blue-800">
                <div class="space-y-4">
                    <p class="font-medium text-base lg:text-lg">How performance is calculated:</p>
                    <ul class="list-disc list-inside space-y-3 lg:space-y-4">
                    <li class="pl-2"><strong>Expected Revenue</strong> = Expected Attendees × Revenue Multiplier</li>
                    <li class="pl-2"><strong>Performance %</strong> = (Actual Revenue - Expected Revenue) ÷ Expected Revenue × 100</li>
                    <li class="pl-2"><strong>Positive %</strong> means exceeding expectations</li>
                    <li class="pl-2"><strong>Negative %</strong> means below expectations</li>
                    </ul>
                </div>
                <div class="space-y-4">
                    <p class="font-medium text-base lg:text-lg">Performance Levels:</p>
                    <ul class="space-y-4 lg:space-y-5">
                    <li class="flex items-start space-x-3">
                        <div class="w-4 h-4 rounded-full bg-green-500 flex-shrink-0 mt-1"></div>
                        <span><strong class="text-green-700">Above Target (0% or more):</strong> Meeting or exceeding expectations</span>
                    </li>
                    <li class="flex items-start space-x-3">
                        <div class="w-4 h-4 rounded-full bg-yellow-500 flex-shrink-0 mt-1"></div>
                        <span><strong class="text-yellow-700">Near Target (-33% to -1%):</strong> Slightly below expectations</span>
                    </li>
                    <li class="flex items-start space-x-3">
                        <div class="w-4 h-4 rounded-full bg-red-500 flex-shrink-0 mt-1"></div>
                        <span><strong class="text-red-700">Below Target (-34% or less):</strong> Needs improvement</span>
                    </li>
                    </ul>
                </div>
                </div>
            </div>

            <!-- Extra Bottom Padding for Small Screens -->
            <div class="h-8 sm:h-12 lg:h-16 xl:h-20"></div>
            </div>
        {:else}
            <!-- No Festival Selected -->
            <div class="flex flex-col items-center justify-center py-12 text-center">
            <svg class="w-16 h-16 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <h4 class="text-lg font-medium text-gray-900 mb-2">No Festival Selected</h4>
            <p class="text-gray-600 max-w-md">Please select a festival from the dropdown menu to view detailed analytics and performance metrics.</p>
            </div>
        {/if}
        </div>
    </div>
    </div>
{/if}