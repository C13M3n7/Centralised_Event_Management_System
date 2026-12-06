<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  // Props
  export let loading = false;
  export let disabled = false;
  export let size: 'sm' | 'md' | 'lg' = 'md';
  export let variant: 'default' | 'primary' | 'danger' = 'default';
  export let ariaLabel: string;

  const dispatch = createEventDispatcher();

  function handleClick(event: MouseEvent) {
    if (!disabled && !loading) {
      dispatch('click', event);
    }
  }

  // Size styles
  const sizeClasses = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8',
    lg: 'w-10 h-10'
  };

  const iconSizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6'
  };

  // Variant styles
  const variantClasses = {
    default: 'hover:bg-gray-100 active:bg-gray-200 text-gray-600',
    primary: 'hover:bg-blue-100 active:bg-blue-200 text-blue-600',
    danger: 'hover:bg-red-100 active:bg-red-200 text-red-600'
  };

  $: classes = [
    'inline-flex items-center justify-center rounded-full transition-colors',
    sizeClasses[size],
    variantClasses[variant],
    (disabled || loading) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
  ].join(' ');

  $: iconSize = iconSizeClasses[size];
</script>

<button
  type="button"
  class={classes}
  disabled={disabled || loading}
  on:click={handleClick}
  aria-label={ariaLabel}
  {...$$restProps}
>
  {#if loading}
    <!-- Loading Spinner -->
    <svg 
      class="animate-spin {iconSize}" 
      xmlns="http://www.w3.org/2000/svg" 
      fill="none" 
      viewBox="0 0 24 24"
    >
      <circle 
        class="opacity-25" 
        cx="12" 
        cy="12" 
        r="10" 
        stroke="currentColor" 
        stroke-width="4"
      ></circle>
      <path 
        class="opacity-75" 
        fill="currentColor" 
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      ></path>
    </svg>
  {:else}
    <slot />
  {/if}
</button>

<style>
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
  .animate-spin {
    animation: spin 1s linear infinite;
  }
</style>
