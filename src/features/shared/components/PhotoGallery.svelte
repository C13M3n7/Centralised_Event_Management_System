<script lang="ts">
  import { fly, fade } from 'svelte/transition';
  
  export let images: Array<{url: string; caption?: string; alt?: string}> = [];
  export let columns: number = 3; // Grid columns
  
  let isLightboxOpen = false;
  let currentImageIndex = 0;
  
  function openLightbox(index: number) {
    currentImageIndex = index;
    isLightboxOpen = true;
    document.body.style.overflow = 'hidden';
  }
  
  function closeLightbox() {
    isLightboxOpen = false;
    document.body.style.overflow = 'unset';
  }
  
  function nextImage() {
    currentImageIndex = (currentImageIndex + 1) % images.length;
  }
  
  function previousImage() {
    currentImageIndex = (currentImageIndex - 1 + images.length) % images.length;
  }
  
  function handleKeydown(e: KeyboardEvent) {
    if (!isLightboxOpen) return;
    
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowRight') nextImage();
    else if (e.key === 'ArrowLeft') previousImage();
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<!-- Gallery Grid -->
<div class="grid grid-cols-2 md:grid-cols-{columns} gap-4">
  {#each images as image, i}
    <button
      on:click={() => openLightbox(i)}
      class="relative overflow-hidden rounded-lg aspect-square group cursor-pointer focus:outline-none focus:ring-2 focus:ring-lime-500 focus:ring-offset-2"
    >
      <img
        src={image.url}
        alt={image.alt || `Gallery image ${i + 1}`}
        class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
        loading="lazy"
      />
      <div class="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-300 flex items-center justify-center">
        <svg class="w-12 h-12 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
        </svg>
      </div>
      {#if image.caption}
        <div class="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <p class="text-white text-sm font-medium">{image.caption}</p>
        </div>
      {/if}
    </button>
  {/each}
</div>

<!-- Lightbox Modal -->
{#if isLightboxOpen}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4"
    transition:fade={{ duration: 200 }}
    on:click={closeLightbox}
    on:keydown={(e) => e.key === 'Escape' && closeLightbox()}
    role="dialog"
    aria-modal="true"
    aria-label="Image lightbox"
    tabindex="-1"
  >
    <!-- Close button -->
    <button
      on:click={closeLightbox}
      class="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all"
      aria-label="Close lightbox"
    >
      <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>
    
    <!-- Previous button -->
    {#if images.length > 1}
      <button
        on:click|stopPropagation={previousImage}
        class="absolute left-4 z-10 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all"
        aria-label="Previous image"
      >
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
    {/if}
    
    <!-- Image container -->
    <div 
      class="max-w-7xl max-h-full flex flex-col items-center justify-center"
      on:click|stopPropagation
      on:keydown={(e) => e.key === 'Enter' && e.stopPropagation()}
      role="presentation"
      transition:fly={{ y: 50, duration: 300 }}
    >
      <img
        src={images[currentImageIndex].url}
        alt={images[currentImageIndex].alt || `Gallery image ${currentImageIndex + 1}`}
        class="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl"
      />
      {#if images[currentImageIndex].caption}
        <p class="mt-4 text-white text-center text-lg">{images[currentImageIndex].caption}</p>
      {/if}
      {#if images.length > 1}
        <p class="mt-2 text-white/60 text-sm">{currentImageIndex + 1} / {images.length}</p>
      {/if}
    </div>
    
    <!-- Next button -->
    {#if images.length > 1}
      <button
        on:click|stopPropagation={nextImage}
        class="absolute right-4 z-10 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all"
        aria-label="Next image"
      >
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    {/if}
  </div>
{/if}

<style>
  :global(body.lightbox-open) {
    overflow: hidden;
  }
</style>
