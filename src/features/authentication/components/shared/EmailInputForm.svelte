<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  
  export let email = '';
  export let error = '';
  export let isInputValid = false;
  export let isLoading = false;
  
  const dispatch = createEventDispatcher();
  let isTouched = false;
  let isShaking = false;
  
  $: isInputValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  
  const handleSubmit = () => {
    isTouched = true;
    
    // Check format first before dispatching
    if (!isInputValid) {
      error = 'Please enter a valid email format (e.g., name@example.com)';
      triggerShake();
      return;
    }
    
    // Clear error and dispatch to parent
    error = '';
    dispatch('send');
  };
  
  const showError = (message: string) => {
    error = message;
    triggerShake();
  };
  
  const triggerShake = () => {
    isShaking = true;
    setTimeout(() => isShaking = false, 500);
  };
  
  const handleInput = (e: Event) => {
    // Store email as-is for display, normalization happens during submission
    email = (e.target as HTMLInputElement).value;
    error = ''; // Clear error when user types
    isTouched = false; // Reset touched state when typing
  };

  const handleKeyPress = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !isLoading) {
      handleSubmit();
    }
  };
</script>

<div class="w-full">
  <input
    type="email"
    value={email}
    on:input={handleInput}
    on:keypress={handleKeyPress}
    placeholder="your@email.com"
    class="w-full px-4 py-3 border rounded-lg mb-1
      {error ? 'border-red-500' : 'border-gray-300 focus:border-blue-500'}
      {isShaking ? 'animate-shake' : ''}"
    inputmode="email"
    autocomplete="email"
  />
  
  {#if error}
    <div class="text-red-500 mb-2 text-sm animate-fade-in">{error}</div>
  {/if}
  
  <button
    on:click={handleSubmit}
    disabled={isLoading}
    class="w-full bg-blue-600 text-white text-base py-3 rounded-lg mt-4
      disabled:opacity-50 disabled:cursor-not-allowed
      hover:bg-blue-700 active:bg-blue-800 transition-colors"
  >
    {#if isLoading}
      <span class="flex items-center justify-center gap-2">
        <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        Sending...
      </span>
    {:else}
      Get Verification Code
    {/if}
  </button>
</div>

<style>
  .animate-shake {
    animation: shake 0.5s cubic-bezier(.36,.07,.19,.97) both;
  }
  
  .animate-fade-in {
    animation: fadeIn 0.3s ease-out;
  }
  
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
    20%, 40%, 60%, 80% { transform: translateX(5px); }
  }
  
  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(-5px); }
    to { opacity: 1; transform: translateY(0); }
  }
</style>