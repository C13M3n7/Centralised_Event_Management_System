<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import EventCard from '$features/events/components/EventCard - Copy.svelte';
  import AnimatedPageTitle from '$lib/components/AnimatedPageTitle.svelte';
  import { getAllEvents } from '$features/events/services/eventService';
  import type { AppEvent, EventCategory } from '$features/shared/types/event';

  let events: AppEvent[] = [];
  let allEvents: AppEvent[] = [];
  let searchTerm = "";
  let showFilters = false;
  let minPrice = 0;
  let maxPrice = 1000;
  let startDate = "";
  let endDate = "";
  let userIdFromUrl = '';
  let categories: EventCategory[] = ['festival', 'conference', 'concert'];
  let isBackButtonLoading = false;
  let isLoadingEvents = true;
  let isFilteringEvents = false;
  let isFilterButtonLoading = false;
  let isApplyFiltersLoading = false;
  let isResetFiltersLoading = false;
  let loadingEventId: string | null = null;

  let selectedCategories: Record<string, boolean> = {
    festival: false,
    conference: false,
    concert: false,
    sports: false,
    art: false
  };

  function formatDate(dateString: string) {
    if (!dateString) return "";
    const dateObj = new Date(dateString);
    if (isNaN(dateObj.getTime())) return "";
    return dateObj.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function eventToDashboardCardProps(event: AppEvent) {
    // Add null checks to prevent undefined access
    const locationName = event?.locationName ?? event?.location ?? "";
    const description = event?.shortDescription ?? event?.description ?? "";
    
    return {
      id: event?.id ?? "",
      title: event?.title ?? "Untitled Event",
      date: formatDate(event?.startDate ?? ""),
      locationName,
      image: event?.imageUrl ?? "",
      description,
      category: event?.category ?? "festival",
      price: event?.price ?? 0,
      isFree: event?.eventType === 'free' || (event?.price ?? 0) === 0
    };
  }

  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    }
  }

  const applyFilters = () => {
    isFilteringEvents = true;
    // Add a small delay to show loading state for better UX
    setTimeout(() => {
      events = allEvents.filter(event => {
        if (!event) return false;
        
        const matchesSearch = event.title?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false;
        const price = typeof event.price === 'number' ? event.price : 0;
        const matchesPrice = price >= minPrice && price <= maxPrice;

        let matchesDate = true;
        if (startDate && event.startDate) {
          const eventDate = new Date(event.startDate);
          const filterStartDate = new Date(startDate);
          matchesDate = eventDate >= filterStartDate;
        }
        if (endDate && matchesDate && event.startDate) {
          const eventDate = new Date(event.startDate);
          const filterEndDate = new Date(endDate);
          matchesDate = eventDate <= filterEndDate;
        }

        const anyCategoriesSelected = Object.values(selectedCategories).some(val => val);
        const matchesCategory = !anyCategoriesSelected || selectedCategories[event.category ?? 'festival'];
        return matchesSearch && matchesPrice && matchesDate && matchesCategory;
      });
      isFilteringEvents = false;
    }, 200);
  };

  const toggleCategory = (category: EventCategory) => {
    selectedCategories[category] = !selectedCategories[category];
    applyFilters();
  };

  const resetFilters = async () => {
    isResetFiltersLoading = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 300));
      minPrice = 0;
      maxPrice = 1000;
      startDate = "";
      endDate = "";
      Object.keys(selectedCategories).forEach(key => {
        selectedCategories[key] = false;
      });
      applyFilters();
    } finally {
      isResetFiltersLoading = false;
    }
  };

  async function handleFilterButtonClick() {
    if (isFilterButtonLoading) return;
    
    try {
      isFilterButtonLoading = true;
      await new Promise(resolve => setTimeout(resolve, 200));
      
      showFilters = !showFilters;
      if (showFilters) {
        document.body.classList.add('filter-panel-open');
      } else {
        document.body.classList.remove('filter-panel-open');
      }
    } finally {
      isFilterButtonLoading = false;
    }
  }

  async function handleApplyFilters() {
    isApplyFiltersLoading = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 300));
      applyFilters();
      showFilters = false;
      document.body.classList.remove('filter-panel-open');
    } finally {
      isApplyFiltersLoading = false;
    }
  }

  onMount(async () => {
    try {
      isLoadingEvents = true;
      const fetchedEvents = await getAllEvents();
      console.log('Total events fetched from DB:', fetchedEvents?.length ?? 0);
      
      // Filter out past events - only show active (live) and upcoming events
      const now = new Date();
      now.setHours(0, 0, 0, 0); // Reset to start of day for fair comparison
      console.log('Current date for filtering:', now);
      
      const activeAndUpcomingEvents = (fetchedEvents || []).filter(event => {
        if (!event?.endDate) return false;
        
        const eventEndDate = new Date(event.endDate);
        eventEndDate.setHours(23, 59, 59, 999); // Set to end of day
        const isActive = eventEndDate >= now;
        console.log(`Event: ${event.title}, End Date: ${event.endDate}, Parsed: ${eventEndDate}, Is Active/Upcoming: ${isActive}`);
        return isActive; // Include events that end today or in the future
      });
      
      console.log('Filtered events (active/upcoming):', activeAndUpcomingEvents.length);
      allEvents = activeAndUpcomingEvents;
      events = [...allEvents];
    } catch (error) {
      console.error("Error fetching events:", error);
      events = [];
      allEvents = [];
    } finally {
      isLoadingEvents = false;
    }
  });

  // Add reactive statement for search filtering
  $: {
    if (searchTerm !== undefined && !isLoadingEvents) {
      applyFilters();
    }
  }
</script>

<svelte:head>
  <title>City Services - Events</title>
  <style>
    .category-scroll {
      -ms-overflow-style: none;
      scrollbar-width: none;
    }
    .category-scroll::-webkit-scrollbar {
      display: none;
    }
    @keyframes slideUp {
      from { transform: translateY(100%); }
      to { transform: translateY(0); }
    }
    .animate-slide-up {
      animation: slideUp 0.3s ease-out forwards;
    }
    body.filter-panel-open {
      overflow: hidden;
    }
  </style>
</svelte:head>

<div class="p-8 bg-gray-50 min-h-screen">
  <div class="container mx-auto">
    <!-- Header Section with Tomorrowland-inspired design -->
    <div class="mb-8 mt-20">
      <div class="flex items-center gap-6">
        <button
          on:click={async () => {
            isBackButtonLoading = true;
            try {
              await goto(`/user-dashboard/${userIdFromUrl}`);
            } finally {
              isBackButtonLoading = false;
            }
          }}
          disabled={isBackButtonLoading}
          class="inline-flex items-center justify-center bg-neutral-100 hover:bg-lime-500 hover:text-white transition-all duration-300 w-10 h-10 disabled:opacity-50 disabled:cursor-not-allowed group flex-shrink-0 p-2 -ml-2 rounded-full"
          aria-label="Go back to dashboard"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin w-6 h-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-700 group-hover:text-inherit transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        
        <div class="flex-1">
          <AnimatedPageTitle title="EVENTS" subtitle="Discover Upcoming Events" />
        </div>
      </div>
    </div>

    
    <!-- Search and Filter Section -->
    <div class="mb-10">
      <div class="mb-4 relative">
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <input
            type="text"
            bind:value={searchTerm}
            placeholder="Search events by name..."
            class="w-full pl-11 pr-16 py-4 text-base rounded-2xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all shadow-sm"
          />
          <button 
            on:click={handleFilterButtonClick}
            disabled={isFilterButtonLoading}
            class="absolute right-3 top-1/2 transform -translate-y-1/2 p-2.5 rounded-xl bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Toggle filters"
          >
            {#if isFilterButtonLoading}
              <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
            {/if}
          </button>
        </div>
      </div>

      <!-- Category Filters - DemoFestival inspired tabs -->
      <div class="border-b-2 border-neutral-200 mb-8">
        <nav class="flex gap-1 overflow-x-auto category-scroll pb-2 justify-center" aria-label="Event categories">
          {#each categories as category}
            <button 
              class="px-6 py-3 whitespace-nowrap font-bold text-base uppercase tracking-wider transition-all duration-200 relative {selectedCategories[category] ? 'text-neutral-900' : 'text-neutral-400 hover:text-neutral-700'}"
              on:click={() => toggleCategory(category)}
              aria-pressed={selectedCategories[category]}
            >
              {category.charAt(0).toUpperCase() + category.slice(1)}
              {#if selectedCategories[category]}
                <span class="absolute bottom-0 left-0 right-0 h-0.5 bg-lime-500 transition-all duration-300"></span>
              {/if}
            </button>
          {/each}
        </nav>
      </div>
    </div>
    <!-- Event Cards -->
    <div class="mb-6 flex items-center justify-between">
      <p class="text-sm font-medium text-gray-600">
        <span class="text-2xl font-bold text-gray-900">{events.length}</span> {events.length === 1 ? 'event' : 'events'} found
      </p>
    </div>
    
    {#if isLoadingEvents || isFilteringEvents}
      <!-- Loading State -->
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {#each Array(6) as _, i}
          <div class="bg-white rounded-xl shadow-md overflow-hidden animate-pulse">
            <div class="h-48 bg-gray-300"></div>
            <div class="p-6">
              <div class="h-4 bg-gray-300 rounded mb-3"></div>
              <div class="h-3 bg-gray-300 rounded mb-2 w-3/4"></div>
              <div class="h-3 bg-gray-300 rounded mb-4 w-1/2"></div>
              <div class="flex justify-between items-center">
                <div class="h-4 bg-gray-300 rounded w-16"></div>
                <div class="h-8 bg-gray-300 rounded w-20"></div>
              </div>
            </div>
          </div>
        {/each}
      </div>
    {:else if events.length > 0}
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {#each events as event (event.id)}
          <EventCard 
            event={eventToDashboardCardProps(event)} 
            userId={userIdFromUrl} 
            on:click={async () => {
              loadingEventId = event.id;
              sessionStorage.setItem('eventDetailsSource', 'user-dashboard-event-listings');
              try {
                await goto(`/user-dashboard/${userIdFromUrl}/events/${event.id}`);
              } finally {
                loadingEventId = '';
              }
            }} 
          />
        {/each}
      </div>
    {:else}
      <div class="bg-white rounded-xl shadow p-8 text-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p class="text-xl text-gray-600 mb-2">No events found</p>
        <p class="text-gray-500">Try adjusting your search or filters</p>
      </div>
    {/if}
  </div>
</div>

{#if showFilters}
  <div class="fixed inset-0 z-50">
      <div 
        class="fixed inset-0 bg-black bg-opacity-50 transition-opacity duration-300"
        role="button"
        tabindex="0"
        aria-label="Close filter panel"
        on:click={() => {
          showFilters = false;
          document.body.classList.remove('filter-panel-open');
        }}
        on:keydown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            showFilters = false;
            document.body.classList.remove('filter-panel-open');
          }
        }}
      ></div>
      <div class="fixed bottom-0 left-0 right-0 bg-white p-6 rounded-t-3xl shadow-xl transform animate-slide-up max-h-[90vh] overflow-y-auto">
        <div class="flex justify-between items-center mb-6">
          <h3 class="text-lg font-medium text-gray-800">Filters</h3>
          <button 
            on:click={() => {
              showFilters = false;
              document.body.classList.remove('filter-panel-open');
            }}
            class="text-gray-500 hover:text-gray-700"
            aria-label="Close filter panel"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="space-y-6">
          <!-- Price Range -->
          <div>
            <h4 class="text-sm font-medium text-gray-500 mb-3">Price Range</h4>
            <div class="flex space-x-4">
              <div class="flex-1">
                <input 
                  type="number" 
                  bind:value={minPrice} 
                  min="0"
                  placeholder="Min"
                  class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-200 bg-white"
                />
              </div>
              <div class="flex-1">
                <input 
                  type="number" 
                  bind:value={maxPrice}
                  min="0"
                  placeholder="Max"
                  class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-200 bg-white"
                />
              </div>
            </div>
          </div>
          <!-- Date Range -->
          <div>
            <h4 class="text-sm font-medium text-gray-500 mb-3">Date Range</h4>
            <div class="flex space-x-4">
              <div class="flex-1">
                <input 
                  type="date" 
                  bind:value={startDate}
                  class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-200 bg-white"
                />
              </div>
              <div class="flex-1">
                <input 
                  type="date" 
                  bind:value={endDate}
                  class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-200 bg-white"
                />
              </div>
            </div>
          </div>
          <!-- Filter Actions -->
          <div class="flex flex-col space-y-3 pt-4">
            <button 
              on:click={handleApplyFilters}
              disabled={isApplyFiltersLoading || isResetFiltersLoading}
              class="w-full bg-gray-800 text-white font-medium px-4 py-3 rounded-full hover:bg-black transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if isApplyFiltersLoading}
                <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {/if}
              <span>Apply Filters</span>
            </button>
            <button 
              on:click={resetFilters}
              disabled={isApplyFiltersLoading || isResetFiltersLoading}
              class="w-full bg-gray-100 text-gray-800 px-4 py-3 rounded-full hover:bg-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if isResetFiltersLoading}
                <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {/if}
              <span>Reset All</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  {/if}