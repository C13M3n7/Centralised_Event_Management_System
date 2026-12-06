<script lang="ts">
  import type { AppEvent, Speaker, Performer } from '$features/shared/types/event';

  export let event: AppEvent;

  // Prefer event.speakers if present and non-empty, else fall back to event.performers
  $: speakers = Array.isArray(event.speakers) && event.speakers.length > 0
    ? event.speakers
    : (Array.isArray(event.performers) ? event.performers : []);

  // Helper function to get speaker image
  const getSpeakerImage = (speaker: Speaker | Performer) => {
    return speaker.imageUrl || speaker.photo || speaker.photoUrl;
  };
</script>

<div class="space-y-6 bg-white rounded-2xl p-6 shadow-sm">
  {#if speakers.length === 0}
    <div class="text-center py-8">
      <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
      </svg>
      <h3 class="mt-2 text-lg font-medium text-gray-900">No speakers announced yet</h3>
      <p class="mt-1 text-gray-500">Check back later for speaker information.</p>
    </div>
  {:else}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
      {#each speakers as speaker (speaker.name)}
        <div class="flex items-start space-x-4">
          {#if getSpeakerImage(speaker)}
            <img 
              src={getSpeakerImage(speaker)} 
              alt={speaker.name} 
              class="h-16 w-16 rounded-full object-cover"
            />
          {:else}
            <div class="h-16 w-16 rounded-full bg-gray-200 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
          {/if}
          
          <div>
            <h4 class="font-medium text-gray-900">{speaker.name}</h4>
            {#if speaker.role}
              <p class="text-sm text-gray-600">{speaker.role}</p>
            {/if}
            {#if speaker.bio}
              <p class="text-sm text-gray-600 mt-1">{speaker.bio}</p>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>