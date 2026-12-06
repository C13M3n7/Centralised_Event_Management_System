<script lang="ts">
  import type { AppEvent } from '$features/shared/types/event';

  export let event: AppEvent;

  // Formats a date range string based on start and end dates
  const formatDateRange = (start: string, end: string) => {
    const startDate = new Date(start);
    const endDate = new Date(end);

    if (start === end) {
      return startDate.toLocaleDateString('en-US', { 
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      });
    }
    if (startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear()) {
      return `${startDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} - ${endDate.toLocaleDateString('en-US', { day: 'numeric', year: 'numeric' })}`;
    }
    return `${startDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} - ${endDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`;
  };

  // Extracts location name whether location is a string or not
  const getLocationName = (location: string | undefined) => {
    return location || event.locationName || 'Location not specified';
  };

  const socialMediaIcons = {
    instagram: '📷',
    facebook: '📘',
    twitter: '🐦',
    youtube: '📺',
    tiktok: '🎵',
    website: '🌐'
  };
</script>

<div class="relative mt-18">
  <div class="h-64 sm:h-72 lg:h-80 w-full bg-gray-200 overflow-hidden">
    {#if event.imageUrl}
      <img 
        src={event.imageUrl} 
        alt={event.title} 
        class="w-full h-full object-cover"
      />
    {:else}
      <div class="w-full h-full bg-gray-300 flex items-center justify-center">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 lg:h-16 lg:w-16 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </div>
    {/if}
    <div class="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
  </div>
  
  <div class="absolute bottom-0 left-0 right-0 px-4 sm:px-6 lg:px-8 pb-6 lg:pb-8">
    <div class="flex items-center mb-2 lg:mb-3">
      <span class="inline-flex items-center px-2.5 py-0.5 lg:px-3 lg:py-1 rounded-full text-xs lg:text-sm font-medium bg-[#84cc16] text-white">
        {event.category}
      </span>
      {#if event.eventType === 'free' || event.price === 0}
        <span class="ml-2 inline-flex items-center px-2.5 py-0.5 lg:px-3 lg:py-1 rounded-full text-xs lg:text-sm font-medium bg-white text-gray-800">
          Free
        </span>
      {/if}
    </div>
    <h1 class="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mb-1 lg:mb-2">{event.title}</h1>
    <div class="flex items-center text-white/90 text-sm lg:text-base">
      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 lg:h-5 lg:w-5 mr-1 lg:mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
      <span>{formatDateRange(event.startDate, event.endDate)}</span>
    </div>
    <div class="flex items-center text-white/90 text-sm lg:text-base mt-1">
      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 lg:h-5 lg:w-5 mr-1 lg:mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
      <span>{getLocationName(event.locationName)}</span>
    </div>
  </div>
</div>