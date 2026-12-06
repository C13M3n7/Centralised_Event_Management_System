<script lang="ts">
  // Import the AppEvent type for TypeScript type checking
  import type { AppEvent } from '$features/shared/types/event';
  import EventVideo from './EventVideo.svelte';

  // Expose the event prop which contains all event details
  export let event: AppEvent;

  let isOpeningMaps = false;

  /**
   * Helper function to generate an Apple Maps link based on the event location.
   * Supports string location or object with address.
   */
  const getMapLink = () => {
    if (typeof event.location === 'string' && event.location) {
      return `https://maps.apple.com/?q=${encodeURIComponent(event.location)}`;
    }
    if (event.locationName) {
      return `https://maps.apple.com/?q=${encodeURIComponent(event.locationName)}`;
    }
    return null;
  };

  const mapLink = getMapLink();

  async function handleOpenMaps() {
    if (!mapLink || isOpeningMaps) return;
    
    try {
      isOpeningMaps = true;
      await new Promise(resolve => setTimeout(resolve, 200));
      window.open(mapLink, '_blank', 'noopener,noreferrer');
    } finally {
      setTimeout(() => {
        isOpeningMaps = false;
      }, 500);
    }
  }
</script>

<div class="space-y-6 bg-white rounded-2xal p-6 shadow-sm">
  <!-- Description Section -->
  <div class="pb-4 border-b border-gray-100">
    <h2 class="text-xl font-semibold text-black-900 mb-4">About the Event</h2>
    <p class="text-gray-700 leading-relaxed whitespace-pre-line">{event.description}</p>
  </div>

  <!-- Date & Location Section -->
  <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pb-4 border-b border-gray-100">
    <!-- Date & Time -->
    <div class="space-y-2">
      <div class="flex items-center gap-3">
        <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <h3 class="text-base font-medium text-gray-900">Date & Time</h3>
      </div>
      <div class="pl-8">
        <p class="text-gray-800 font-medium">
          {new Date(event.startDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
        </p>
        <p class="text-gray-600 text-sm">
          {event.startTime} - {event.endTime}
        </p>
        {#if event.startDate !== event.endDate}
          <p class="text-gray-500 text-xs mt-1">
            Through {new Date(event.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </p>
        {/if}
      </div>
    </div>
    
    <!-- Location -->
    <div class="space-y-3">
      <div class="flex items-center gap-3">
        <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <h3 class="text-base font-medium text-gray-900">Location</h3>
      </div>
      <div class="pl-8 space-y-2">
        <p class="text-gray-800 font-medium">
          {event.locationName || event.location}
        </p>
        {#if mapLink}
          <button 
            on:click={handleOpenMaps}
            disabled={isOpeningMaps}
            class="mt-3 w-full flex items-center justify-center gap-2 py-2 px-4 bg-white border border-gray-300 rounded-full text-sm font-medium text-gray-800 hover:bg-gray-50 active:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {#if isOpeningMaps}
              <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
              </svg>
            {/if}
            <span>Open in Maps</span>
          </button>
        {:else}
          <div class="mt-3 text-center text-gray-400 text-sm">
            No map available
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Event Type Specific Content: Only for concerts -->
  {#if event.category === 'concert'}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pb-4 border-b border-gray-100">
      <!-- Age Restriction -->
      <div class="space-y-2">
        <div class="flex items-center gap-3">
          <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h3 class="text-base font-medium text-gray-900">Age Restriction</h3>
        </div>
        <p class="pl-8 text-gray-800">{event.ageRestriction || 'All ages'}</p>
      </div>
      <!-- Genre -->
      <div class="space-y-2">
        <div class="flex items-center gap-3">
          <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
          </svg>
          <h3 class="text-base font-medium text-gray-900">Genre</h3>
        </div>
        <p class="pl-8 text-gray-800">{event.genres?.join(', ') || 'Various'}</p>
      </div>
    </div>
  {/if}

  <!-- Organizer -->
  {#if event.organizer}
    <div class="pb-4 border-b border-gray-100 space-y-2">
      <div class="flex items-center gap-3">
        <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
        <h3 class="text-base font-medium text-gray-900">Organizer</h3>
      </div>
      <p class="pl-8 text-gray-800">{event.organizer}</p>
    </div>
  {/if}

  <!-- Social Media -->
  {#if event.socialMedia}
    <div class="space-y-3">
      <h3 class="text-base font-medium text-gray-900">Connect With Us</h3>
      <div class="flex gap-4">
        {#if event.socialMedia.website}
          <a href={event.socialMedia.website} target="_blank" rel="noopener noreferrer" class="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors" aria-label="Website">
            <!-- ...svg... -->
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
            </svg>
          </a>
        {/if}
        {#if event.socialMedia.facebook}
          <a href={event.socialMedia.facebook} target="_blank" rel="noopener noreferrer" class="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors" aria-label="Facebook">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-blue-600" fill="currentColor" viewBox="0 0 24 24">
              <path d="M22.675 0h-21.35c-.732 0-1.325.593-1.325 1.325v21.351c0 .731.593 1.324 1.325 1.324h11.495v-9.294h-3.128v-3.622h3.128v-2.671c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12v9.293h6.116c.73 0 1.323-.593 1.323-1.325v-21.35c0-.732-.593-1.325-1.325-1.325z"/>
            </svg>
          </a>
        {/if}
        {#if event.socialMedia.instagram}
          <a href={event.socialMedia.instagram} target="_blank" rel="noopener noreferrer" class="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors" aria-label="Instagram">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-pink-600" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
            </svg>
          </a>
        {/if}
        {#if event.socialMedia.twitter}
          <a href={event.socialMedia.twitter} target="_blank" rel="noopener noreferrer" class="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors" aria-label="Twitter">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-blue-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/>
            </svg>
          </a>
        {/if}
        {#if event.socialMedia.youtube}
          <a href={event.socialMedia.youtube} target="_blank" rel="noopener noreferrer" class="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors" aria-label="YouTube">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-red-600" fill="currentColor" viewBox="0 0 24 24">
              <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/>
            </svg>
          </a>
        {/if}
        {#if event.socialMedia.tiktok}
          <a href={event.socialMedia.tiktok} target="_blank" rel="noopener noreferrer" class="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors" aria-label="TikTok">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-black" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
            </svg>
          </a>
        {/if}
      </div>
    </div>
  {/if}

  <!-- Video Section -->
  {#if event.videoUrl}
    <EventVideo videoUrl={event.videoUrl} />
  {/if}
</div>