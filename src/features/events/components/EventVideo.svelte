<!-- src/features/events/components/EventVideo.svelte -->
<script lang="ts">
  export let videoUrl: string;
  
  // Extract YouTube video ID from various URL formats
  const getYouTubeId = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  $: videoId = getYouTubeId(videoUrl);
</script>

{#if videoId}
  <div class="mt-6">
    <div class="flex items-center gap-3 mb-3">
      <div class="bg-gray-100 p-2 rounded-lg">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      </div>
      <h3 class="text-lg font-semibold text-gray-900">Event Video</h3>
    </div>
    
    <!-- YouTube Embed Container -->
    <div class="w-full bg-black rounded-xl overflow-hidden shadow-sm" style="aspect-ratio: 16/9; min-height: 350px;">
      <iframe 
      src={`https://www.youtube.com/embed/${videoId}?modestbranding=1&rel=0`}
      class="w-full h-full min-h-[350px]"
      frameborder="0"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowfullscreen
      loading="lazy"
      title="Event video"
      ></iframe>
    </div>
    <!-- Optional: Link to YouTube -->
    <div class="mt-2 text-right">
      <a 
        href={videoUrl} 
        target="_blank" 
        rel="noopener noreferrer"
        class="inline-flex items-center text-sm text-gray-500 hover:text-gray-700"
      >
        Watch on YouTube
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
        </svg>
      </a>
    </div>
  </div>
{:else}
  <div class="mt-6 text-center py-8 bg-gray-50 rounded-xl">
    <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
    <h3 class="mt-3 text-gray-700 font-medium">No video available</h3>
  </div>
{/if}