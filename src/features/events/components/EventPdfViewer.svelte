<script lang="ts">
  import type { AppEvent } from '$features/shared/types/event';

  export let event: AppEvent;
  let showPdf = false;
  let isLoading = false;
  let error = false;

  // Only use eventBriefUrl (string)
  const hasPdf = !!event.eventBriefUrl;
  const pdfTitle = "Event Brief";
  const pdfUrl = event.eventBriefUrl || "";
  const pdfDescription = ""; // You can add a description field in AppEvent if needed

  const togglePdf = () => {
    if (!showPdf && hasPdf) {
      isLoading = true;
      error = false;
    }
    showPdf = !showPdf;
  };
</script>

<div class="bg-white rounded-2xl p-5 my-4 shadow-sm border border-gray-100">
  <!-- Header section -->
  <div class="flex items-center justify-between mb-2">
    <h2 class="text-xl font-semibold text-gray-900">
      Event Document
    </h2>
    {#if hasPdf}
      <button 
        on:click={togglePdf}
        class="text-green-600 hover:text-green-700 text-sm font-medium flex items-center gap-1 transition-colors"
        disabled={isLoading}
      >
        {#if isLoading}
          Loading...
        {:else if showPdf}
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="18 15 12 9 6 15" />
          </svg>
          Hide
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="6 9 12 15 18 9" />
          </svg>
          View
        {/if}
      </button>
    {/if}
  </div>

  {#if hasPdf}
    {#if showPdf}
      <div class="rounded-xl relative min-h-[450px]">
        {#if isLoading}
          <div class="absolute inset-0 flex items-center justify-center">
            <div class="animate-pulse text-gray-500 flex flex-col items-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              Loading document...
            </div>
          </div>
        {/if}
        <iframe 
          src={`${pdfUrl}#view=fitH`}  
          class="w-full h-[450px] border-0"
          title={pdfTitle}
          on:load={() => isLoading = false}  
          on:error={() => {
            isLoading = false;
            error = true;
          }}
          loading="lazy"
        ></iframe>
        {#if error}
          <div class="absolute inset-0 bg-white flex flex-col items-center justify-center p-4 text-center">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <p class="font-medium text-gray-900">Failed to load document</p>
            <p class="text-sm text-gray-500 mt-1">The document could not be loaded.</p>
            <a 
              href={pdfUrl} 
              target="_blank" 
              rel="noopener"
              class="mt-3 text-sm text-blue-600 hover:text-blue-800 flex items-center"
            >
              Try opening in new tab
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </a>
          </div>
        {/if}
      </div>
      {#if pdfDescription}
        <div class="mt-2 text-sm text-gray-600">
          {pdfDescription}
        </div>
      {/if}
    {:else}
      <!-- PDF Thumbnail Preview -->
      <button type="button" class="flex items-center p-3 bg-gray-50 rounded-xl border border-gray-200 hover:bg-gray-100 transition-colors cursor-pointer w-full text-left" on:click={togglePdf} aria-label="View Event PDF">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="text-gray-500 mr-3 flex-shrink-0">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        <div class="min-w-0">
          <p class="text-sm font-medium text-gray-900 truncate">
            {pdfTitle}
          </p>
          {#if pdfDescription}
            <p class="text-xs text-gray-500 truncate">
              {pdfDescription}
            </p>
          {/if}
        </div>
      </button>
    {/if}
  {:else}
    <div class="flex items-center rounded-xl">
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="text-gray-400 mr-3">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>
      <div>
        <p class="text-sm font-medium text-gray-900">No documents available</p>
        <p class="text-xs text-gray-500">This event doesn't have any PDF attachments</p>
      </div>
    </div>
  {/if}
</div>