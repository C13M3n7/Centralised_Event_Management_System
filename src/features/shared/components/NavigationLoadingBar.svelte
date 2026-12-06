<script lang="ts">
  import { navigating } from '$app/stores';
  import { onMount } from 'svelte';

  let isLoading = false;

  // Subscribe to navigation state
  $: {
    if ($navigating) {
      isLoading = true;
    } else {
      // Add small delay before hiding
      setTimeout(() => {
        isLoading = false;
      }, 300);
    }
  }

  onMount(() => {
    return () => {
      isLoading = false;
    };
  });
</script>

{#if isLoading}
  <div class="loading-indicator">
    <div class="spinner"></div>
    <span class="loading-text">Loading</span>
  </div>
{/if}

<style>
  .loading-indicator {
    position: fixed;
    bottom: 24px;
    right: 24px;
    display: flex;
    align-items: center;
    gap: 10px;
    background: white;
    padding: 12px 18px;
    border-radius: 50px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    border: 1px solid rgba(0, 0, 0, 0.1);
    z-index: 9999;
    animation: slideInUp 0.3s ease-out;
  }

  .spinner {
    width: 18px;
    height: 18px;
    border: 2px solid rgba(0, 0, 0, 0.1);
    border-top-color: #000000;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .loading-text {
    font-size: 14px;
    font-weight: 500;
    color: #000000;
    white-space: nowrap;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes slideInUp {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* Mobile adjustments */
  @media (max-width: 768px) {
    .loading-indicator {
      bottom: 16px;
      right: 16px;
      padding: 10px 14px;
      gap: 8px;
    }
    
    .spinner {
      width: 16px;
      height: 16px;
    }
    
    .loading-text {
      font-size: 13px;
    }
  }
</style>
