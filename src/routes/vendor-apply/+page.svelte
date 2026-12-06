<!-- src/routes/vendor-apply/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { auth } from '$lib/firebase';
  import { toast } from 'svelte-sonner';
  
  let eventId = '';
  
  onMount(() => {
    // Get event ID from URL parameters
    eventId = $page.url.searchParams.get('event') || '';
    
    // Always redirect to homepage with the event parameter
    // The homepage will handle opening the vendor registration modal
    if (eventId) {
      console.log('🔄 Redirecting to homepage with event ID:', eventId);
      goto(`/?event=${eventId}&action=vendor-apply`);
    } else {
      console.log('🔄 No event ID provided, redirecting to homepage');
      toast.error('No event specified for vendor application');
      goto('/');
    }
  });
</script>

<svelte:head>
  <title>City Services - Redirecting to Vendor Application</title>
</svelte:head>

<div class="min-h-screen flex items-center justify-center bg-gray-50">
  <div class="text-center">
    <div class="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-[#024a72] mx-auto mb-4"></div>
    <p class="text-lg font-medium text-gray-700">Setting up vendor application...</p>
  </div>
</div>