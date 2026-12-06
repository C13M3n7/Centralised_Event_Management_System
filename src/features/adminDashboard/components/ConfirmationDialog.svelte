<!-- src/features/adminDashboard/components/ConfirmationDialog.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  
  export let isOpen = false;
  export let title = 'Confirm Action';
  export let message = 'Are you sure you want to proceed?';
  export let confirmText = 'DELETE';
  export let confirmButtonText = 'Delete';
  export let cancelButtonText = 'Cancel';
  export let variant: 'danger' | 'warning' | 'info' = 'danger';
  export let requireTyping = true;
  
  const dispatch = createEventDispatcher();
  
  let typedText = '';
  let isConfirming = false;
  
  $: canConfirm = !requireTyping || typedText.trim().toUpperCase() === confirmText.toUpperCase();
  
  function handleConfirm() {
    if (!canConfirm) return;
    
    isConfirming = true;
    dispatch('confirm');
  }
  
  function handleCancel() {
    dispatch('cancel');
    reset();
  }
  
  function reset() {
    typedText = '';
    isConfirming = false;
  }
  
  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      handleCancel();
    } else if (event.key === 'Enter' && canConfirm) {
      handleConfirm();
    }
  }
  
  $: if (isOpen) {
    reset();
  }
</script>

{#if isOpen}
  <!-- Backdrop -->
  <div 
    class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4"
    on:click={handleCancel}
    on:keydown={handleKeydown}
    role="dialog"
    aria-modal="true"
    tabindex="0"
  >
    <!-- Dialog -->
    <div 
      class="bg-white rounded-lg shadow-xl max-w-md w-full p-6"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      on:click|stopPropagation
      on:keydown={handleKeydown}
    >
      <!-- Icon -->
      <div class="flex items-center justify-center w-12 h-12 mx-auto mb-4">
        {#if variant === 'danger'}
          <div class="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full">
            <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
        {:else if variant === 'warning'}
          <div class="flex items-center justify-center w-12 h-12 bg-yellow-100 rounded-full">
            <svg class="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
        {:else}
          <div class="flex items-center justify-center w-12 h-12 bg-blue-100 rounded-full">
            <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        {/if}
      </div>
      
      <!-- Title -->
      <h3 class="text-lg font-semibold text-gray-900 text-center mb-2">
        {title}
      </h3>
      
      <!-- Message -->
      <div class="text-sm text-gray-600 text-center mb-6">
        {@html message}
      </div>
      
      <!-- Typing Confirmation -->
      {#if requireTyping}
        <div class="mb-6">
          <label for="confirm-input" class="block text-sm font-medium text-gray-700 mb-2">
            Type <span class="font-mono bg-gray-100 px-1 py-0.5 rounded text-red-600">{confirmText}</span> to confirm:
          </label>
          <input
            id="confirm-input"
            type="text"
            bind:value={typedText}
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
            placeholder="Type {confirmText}"
            autocomplete="off"
            spellcheck="false"
          />
        </div>
      {/if}
      
      <!-- Buttons -->
      <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
        <button
          type="button"
          class="w-full sm:w-auto px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors"
          on:click={handleCancel}
          disabled={isConfirming}
        >
          {cancelButtonText}
        </button>
        
        <button
          type="button"
          class="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          class:bg-red-600={variant === 'danger'}
          class:hover:bg-red-700={variant === 'danger' && canConfirm && !isConfirming}
          class:focus:ring-red-500={variant === 'danger'}
          class:bg-yellow-600={variant === 'warning'}
          class:hover:bg-yellow-700={variant === 'warning' && canConfirm && !isConfirming}
          class:focus:ring-yellow-500={variant === 'warning'}
          class:bg-blue-600={variant === 'info'}
          class:hover:bg-blue-700={variant === 'info' && canConfirm && !isConfirming}
          class:focus:ring-blue-500={variant === 'info'}
          on:click={handleConfirm}
          disabled={!canConfirm || isConfirming}
        >
          {#if isConfirming}
            <svg class="w-4 h-4 mr-2 animate-spin inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Processing...
          {:else}
            {confirmButtonText}
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}