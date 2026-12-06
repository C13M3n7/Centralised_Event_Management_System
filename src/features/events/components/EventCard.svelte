<!-- src/features/events/components/EventCard.svelte -->
<script lang="ts">
  // Import a reusable image component that likely handles fallback images
  import ImageWithFallback from '$lib/components/ImageWithFallback.svelte';
  import { goto } from '$app/navigation';
  
  // Define and export the event prop with TypeScript typing
  export let event: {
    id: string;           // Unique identifier for the event
    title: string;        // Event title/name
    date: string;         // Event date (formatted as string)
    locationName: string | { name: string };  // Location can be string or object with name
    image: string;        // URL of the event image
    description?: string;  // Optional description
    category?: string;     // Optional event category
    price?: number | string; // Optional price (can be number or formatted string)
    isFree?: boolean;      // Optional flag for free events
  };

  let isLoading = false;

  async function handleCardClick() {
    if (isLoading) return;
    
    try {
      isLoading = true;
      await goto(`/events/${event.id}`);
    } catch (error) {
      console.error('Navigation error:', error);
    } finally {
      isLoading = false;
    }
  }
</script>

<!-- 
  The entire card is wrapped in a button for click handling with loading state
  Uses 'group' class to enable child hover effects
-->
<button 
  on:click={handleCardClick}
  disabled={isLoading}
  class="group block w-full text-left disabled:cursor-not-allowed disabled:opacity-75"
>
  <div class="relative overflow-hidden transition-all duration-300 h-full">
    
    <!-- Loading Overlay -->
    {#if isLoading}
      <div class="absolute inset-0 bg-black bg-opacity-80 z-20 flex items-center justify-center">
        <div class="flex flex-col items-center space-y-3">
          <svg class="animate-spin h-8 w-8 text-lime-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span class="text-sm text-white font-medium">Loading event...</span>
        </div>
      </div>
    {/if}
    
    <!-- Full Image Container - Sharp edges -->
    <div class="relative aspect-[3/5] overflow-hidden bg-gray-900">
      <ImageWithFallback
        src={event.image} 
        alt={event.title}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
      />
      <!-- 
        Gradient overlay that appears on hover:
        - Positioned absolutely over the image
        - Black to transparent gradient from bottom to top
        - Initially invisible (opacity-0), appears on hover
      -->
      <div class="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
    </div>
    
    <!-- Content area with padding -->
    <div class="p-5">
      <!-- 
        Event title:
        - Medium font weight
        - Two-line truncation using line-clamp
        - Bottom margin for spacing
      -->
      <h3 class="font-medium text-lg text-gray-800 mb-2 line-clamp-2 group-hover:text-lime-500 group-hover:font-bold transition-colors duration-200 ease-out">{event.title}</h3>
      
      <!-- Date information row with icon -->
      <div class="flex items-center text-sm text-gray-500 mb-2">
        <!-- Calendar icon -->
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span>{event.date}</span>
      </div>
      
      <!-- Location information row with icon -->
      <div class="flex items-center text-sm text-gray-500">
        <!-- Location pin icon -->
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <!-- 
          Location text:
          - Handles both string and object location types
          - Truncates if too long
        -->
        <span class="truncate">{typeof event.locationName === 'string' ? event.locationName : event.locationName.name}</span>
      </div>
    </div>
    
    <div class="px-5 pb-4">
    </div>
  </div>
</button>