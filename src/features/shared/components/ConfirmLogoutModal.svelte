<script lang="ts">
  import { createEventDispatcher, onMount, onDestroy } from 'svelte';
  export let open = false;
  export let message = 'Are you sure?';
  const dispatch = createEventDispatcher();

  let previousOverflow: string;

  // Lock scroll when modal is open
  $: {
    if (open) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = previousOverflow || '';
    }
  }

  onDestroy(() => {
    document.body.style.overflow = previousOverflow || '';
  });

  function confirm() {
    dispatch('confirm');
  }
  function cancel() {
    dispatch('cancel');
  }
</script>

{#if open}
  <div class="modal-overlay">
    <div class="modal-content">
      <div class="mb-6 text-lg text-gray-800">{message}</div>
      <div class="flex justify-center gap-4">
        <button class="px-6 py-2 rounded bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium" on:click={cancel}>Cancel</button>
        <button class="px-6 py-2 rounded bg-red-600 hover:bg-red-700 text-white font-medium" on:click={confirm}>Yes, log out</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0,0,0,0.4);
    width: 100vw;
    height: 100vh;
    overscroll-behavior: contain;
    /* Prevent pointer events to background */
    pointer-events: auto;
  }
  .modal-content {
    background: white;
    border-radius: 0.75rem;
    box-shadow: 0 10px 25px rgba(0,0,0,0.15);
    padding: 2rem;
    max-width: 90vw;
    width: 100%;
    max-width: 400px;
    text-align: center;
    animation: fadeIn 0.2s;
  }
  @media (max-width: 640px) {
    .modal-content {
      max-width: 95vw;
      padding: 1.25rem;
    }
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
</style>
