<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { onMount } from 'svelte';
  import AnimatedPageTitle from '$lib/components/AnimatedPageTitle.svelte';
  import type { AppEvent } from '$features/shared/types/event';

  // Use AppEvent for type consistency!
  let pastEvents: AppEvent[] = [];
  let searchQuery = '';
  let visibleEvents: AppEvent[] = [];
  let pageLoaded = false;
  let isBackButtonLoading = false;
  let loading = true;

  onMount(async () => {
    // Load past events client-side to avoid SSR issues
    try {
      const { getPastEvents } = await import('$features/events/services/eventService');
      pastEvents = await getPastEvents();
      visibleEvents = [...pastEvents];
      loading = false;
    } catch (error) {
      console.error('Error loading past events:', error);
      loading = false;
    }
    pageLoaded = true;
  });

  $: {
    visibleEvents = pastEvents.filter(event => {
      const matchesSearch = searchQuery === '' || 
        event.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (event.description && event.description.toLowerCase().includes(searchQuery.toLowerCase()));
      
      return matchesSearch;
    });
  }

  function formatDate(dateString: string): string {
    if (!dateString) return "Date not set";
    const dateObj = new Date(dateString);
    if (isNaN(dateObj.getTime())) return "Invalid date";
    const options: Intl.DateTimeFormatOptions = { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    };
    return dateObj.toLocaleDateString(undefined, options);
  }

  // Helper function to get event link (from Firebase 'link' field or social media)
  function getEventLink(event: any): string | null {
    // Debug: Log the entire event object to see what we're getting
    console.log(`Event data for "${event.title}":`, {
      hasLink: !!event.link,
      linkValue: event.link,
      hasSocialMedia: !!event.socialMedia,
      fullEvent: event
    });
    
    // First priority: use the 'link' field from Firebase
    if (event.link && event.link.trim() !== '') {
      console.log(`✅ Event "${event.title}" has link:`, event.link);
      return event.link;
    }
    
    // Fallback: check social media links
    if (event.socialMedia) {
      const links = [
        event.socialMedia.facebook,
        event.socialMedia.instagram,
        event.socialMedia.website,
        event.socialMedia.youtube,
        event.socialMedia.twitter,
        event.socialMedia.tiktok
      ];
      
      const foundLink = links.find(link => link && link.trim() !== '') || null;
      if (foundLink) {
        console.log(`✅ Event "${event.title}" has social link:`, foundLink);
        return foundLink;
      }
    }
    
    console.log(`❌ Event "${event.title}" has no link available`);
    return null;
  }

  let showPopup = false;
  let isMobile = false;
  let popupDismissed = false;

  const handleScroll = () => {
    if (popupDismissed) return;
    const scrollThreshold = isMobile 
      ? document.body.scrollHeight * 0.15
      : document.body.scrollHeight * 0.25;
    if (window.scrollY > scrollThreshold) {
      showPopup = true;
    }
  };

  onMount(() => {
    setTimeout(() => pageLoaded = true, 100);
    const checkMobile = () => {
      isMobile = window.innerWidth < 640;
    };

    checkMobile();
    window.addEventListener('scroll', handleScroll);
    window.addEventListener('resize', checkMobile);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', checkMobile);
    };
  });
</script>

<svelte:head>
  <title>City Services - Past Events Archive</title>
  <meta name="description" content="Browse our collection of past events and experiences" />
</svelte:head>

<div class="min-h-screen bg-gray-50">
  <!-- Header -->
  {#if showPopup && !popupDismissed}
    <button
      type="button"
      class="fixed bottom-10 left-1/2 transform -translate-x-1/2 bg-white shadow-lg rounded-full flex items-center border border-gray-200 z-30
             max-w-[calc(100vw-2rem)] sm:max-w-none
             text-sm sm:text-base
             px-4 py-2 sm:px-4 sm:py-2
             animate-pulse-once gap-2"
      in:fly={{ y: 20, duration: 300 }}
      out:fade={{ duration: 200 }}
      aria-label="Looking for upcoming events? Popup"
      tabindex="0"
      on:click|stopPropagation
      on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPopup = false; popupDismissed = true; } }}
      style="cursor: pointer;"
    >
      <span class="whitespace-nowrap">
        Looking for upcoming events?
      </span>
      
      <a 
        href="/events" 
        class="bg-lime-500 hover:bg-lime-600 text-white rounded-full p-2 transition-colors flex-shrink-0"
        aria-label="View upcoming events"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </a>
      
      <span 
        role="button"
        tabindex="0"
        on:click|stopPropagation={() => {
          showPopup = false;
          popupDismissed = true;
        }}
        on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { showPopup = false; popupDismissed = true; } }}
        class="text-gray-400 hover:text-gray-600 flex-shrink-0 ml-1 cursor-pointer outline-none"
        aria-label="Close prompt"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </span>
    </button>
  {/if}
    
  <header class="bg-white border-b border-gray-200 top-0 z-20">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6 mt-20">
      <div class="flex items-center">
        <button
          on:click={() => {
            isBackButtonLoading = true;
            if (history.length > 1) {
              history.back();
              setTimeout(() => { isBackButtonLoading = false; }, 300);
            } else {
              window.location.href = '/events';
            }
          }}
          disabled={isBackButtonLoading}
          aria-label="Back"
          class="inline-flex items-center justify-center bg-neutral-100 hover:bg-lime-500 hover:text-white transition-all duration-300 w-10 h-10 disabled:opacity-50 disabled:cursor-not-allowed group flex-shrink-0 p-2 -ml-2 rounded-full"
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
          <AnimatedPageTitle title="ARCHIVES" subtitle="Browse our collection of past events" />
        </div>
      </div>
    </div>
  </header>

  <!-- Search Section -->
  <div class="bg-white border-b border-gray-200 top-16 z-10">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-4">
      <div class="relative">
        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          type="text"
          bind:value={searchQuery}
          placeholder="Search past events..."
          class="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-lime-500 focus:border-lime-500"
        />
      </div>
    </div>
  </div>

  <!-- Main Content -->
  <main class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    {#if loading}
      <!-- Loading state -->
      <div class="flex justify-center items-center py-12">
        <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-lime-500"></div>
      </div>
    {:else}
      <!-- Results count -->
      <p class="text-sm text-gray-500 mb-6">
        {visibleEvents.length} {visibleEvents.length === 1 ? 'event' : 'events'} found
      </p>
      
      {#if visibleEvents.length > 0}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {#each visibleEvents as event, i (event.id)}
          {@const eventLink = getEventLink(event)}
          <a 
            href={eventLink || "#"} 
            target={eventLink ? "_blank" : undefined}
            rel={eventLink ? "noopener noreferrer" : undefined}
            class="group block bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300 border border-gray-200 {eventLink ? '' : 'cursor-default'}"
            in:fly={{ y: 20, duration: 400, delay: i * 50 }}
            out:fade
          >
            <!-- Image with overlay -->
            <div class="relative aspect-[4/3] overflow-hidden">
              <img 
                src={event.imageUrl} 
                alt={event.title}
                class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" 
              />
              <div class="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
              
              <!-- Badges -->
              <div class="absolute top-3 right-3 flex flex-col items-end space-y-2">
                <span class="bg-gray-800/90 text-white px-2.5 py-0.5 rounded-full text-xs font-medium">
                  Past Event
                </span>
              </div>
              
              {#if event.endDate}
                <span class="absolute bottom-3 left-3 bg-black/80 text-white px-2.5 py-0.5 rounded-full text-xs font-medium">
                  {formatDate(event.endDate)}
                </span>
              {/if}
              
              {#if event.expectedAttendees}
                <div class="absolute bottom-4 right-4 bg-black/80 text-white px-3 py-1 rounded-full text-xs font-medium flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                  {event.expectedAttendees}
                </div>
              {/if}
            </div>
            
            <!-- Content -->
            <div class="p-5">
              <h3 class="text-lg font-semibold text-gray-900 mb-1.5 group-hover:text-lime-500 transition-colors line-clamp-1">
                {event.title}
              </h3>
              
              {#if event.shortDescription || event.description}
                <p class="text-gray-600 text-sm mb-4 line-clamp-2">
                  {event.shortDescription || event.description}
                </p>
              {/if}
              
              {#if eventLink}
                <div class="flex items-center text-lime-500 text-sm font-medium">
                  View Recap
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                </div>
              {:else}
                <div class="flex items-center text-gray-400 text-sm font-medium">
                  No link available
                </div>
              {/if}
            </div>
          </a>
        {/each}
      </div>
    {:else}
      <!-- Empty state -->
      <div class="bg-white rounded-xl shadow-sm p-8 text-center border border-gray-200">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 class="text-lg font-medium text-gray-900 mb-2">
          {searchQuery 
            ? `No events match "${searchQuery}"` 
            : 'No past events available'}
        </h3>
        <button 
          on:click={() => { searchQuery = ''; }}
          class="mt-4 inline-flex items-center px-4 py-2 border border-gray-300 rounded-full text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-lime-500"
        >
          Clear search
        </button>
      </div>
    {/if}
    {/if}
  </main>
</div>

<style>
  .line-clamp-1 {
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
    line-clamp: 1;
  }
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    line-clamp: 2;
  }
</style>