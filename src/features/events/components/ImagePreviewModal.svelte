<script lang="ts">
  export let imageUrl: string;
  export let altText: string = 'Preview';
  export let onClose: () => void;

  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      onClose();
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      onClose();
    }
  }

  function handleBackdropKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && e.target === e.currentTarget) {
      onClose();
    }
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<!-- Modal Backdrop -->
<div 
  class="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
  on:click={handleBackdropClick}
  on:keydown={handleBackdropKeydown}
  role="dialog"
  aria-modal="true"
  aria-label="Image preview"
  tabindex="-1"
>
  <!-- Close Button -->
  <button
    on:click={onClose}
    class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm flex items-center justify-center transition-colors z-10"
    aria-label="Close preview"
  >
    <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
    </svg>
  </button>

  <!-- Image Container -->
  <div class="max-w-7xl max-h-full overflow-auto">
    <img 
      src={imageUrl} 
      alt={altText}
      class="w-full h-auto object-contain rounded-lg"
      loading="eager"
    />
  </div>
</div>
