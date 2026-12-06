<script lang="ts">
  import type { AppEvent } from '$features/shared/types/event';
  import ImagePreviewModal from './ImagePreviewModal.svelte';

  export let event: AppEvent;

  let showVenueMapPreview = false;
  let showLayoutPreview = false;

  // Debug log
  $: console.log('Venue Data:', {
    venueMap: event.venueMapUrl,
    layout: event.layoutImageUrl,
    hasMap: event.venueMapUrl || event.layoutImageUrl
  });
</script>

<section class="space-y-6 bg-white rounded-2xl p-6 shadow-sm">
  <!-- Venue Map -->
  {#if event.venueMapUrl}
    <div>
      <h3 class="text-sm uppercase text-gray-500 font-medium mb-3">Venue Map</h3>
      <button
        class="rounded-2xl overflow-hidden shadow-sm cursor-pointer hover:shadow-md transition-shadow w-full"
        on:click={() => showVenueMapPreview = true}
        aria-label="Click to view full size venue map"
      >
        <img 
          src={event.venueMapUrl} 
          alt="Venue Map" 
          class="w-full h-auto object-contain" 
          loading="lazy"
          on:error={() => console.error('Failed to load venue map image')}
        />
      </button>
      <p class="text-xs text-gray-500 text-center mt-2">Click image to view full size</p>
    </div>
  {/if}

  <!-- Seating Layout -->
  {#if event.layoutImageUrl}
    <div>
      <h3 class="text-sm uppercase text-gray-500 font-medium mb-3">Seating Layout</h3>
      <button
        class="rounded-2xl overflow-hidden shadow-sm cursor-pointer hover:shadow-md transition-shadow w-full"
        on:click={() => showLayoutPreview = true}
        aria-label="Click to view full size seating layout"
      >
        <img 
          src={event.layoutImageUrl} 
          alt="Seating Layout" 
          class="w-full h-auto object-contain" 
          loading="lazy"
          on:error={() => console.error('Failed to load seating layout image')}
        />
      </button>
      <p class="text-xs text-gray-500 text-center mt-2">Click image to view full size</p>
    </div>
  {/if}

  <!-- No maps available -->
  {#if !event.venueMapUrl && !event.layoutImageUrl}
    <div class="bg-gray-50 rounded-2xl p-6 text-center">
      <svg class="w-12 h-12 mx-auto text-gray-400 mb-3" viewBox="0 0 24 24" fill="none">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" 
              stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M12 13a3 3 0 100-6 3 3 0 000 6z" 
              stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <h3 class="text-gray-700 font-medium mb-1">No Maps Available</h3>
      <p class="text-sm text-gray-500">Venue and layout maps will be added soon.</p>
    </div>
  {/if}
</section>

{#if showVenueMapPreview}
  <ImagePreviewModal 
    imageUrl={event.venueMapUrl || ''}
    altText="Venue Map"
    onClose={() => showVenueMapPreview = false}
  />
{/if}

{#if showLayoutPreview}
  <ImagePreviewModal 
    imageUrl={event.layoutImageUrl || ''}
    altText="Seating Layout"
    onClose={() => showLayoutPreview = false}
  />
{/if}