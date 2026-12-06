<svelte:head>
  <title>City Services - Support</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  // Simple index for support - redirects to contact page if present
  onMount(() => {
    // Prefer contact page if available
    goto('/support/contact', { replaceState: true });
  });
</script>

<div class="min-h-screen flex items-center justify-center p-8">
  <p class="text-center text-gray-700">Redirecting to support contact page...</p>
</div>
