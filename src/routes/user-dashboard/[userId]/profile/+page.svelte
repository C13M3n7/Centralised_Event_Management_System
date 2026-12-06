<!-- View Profile -->
 <!-- src/routes/profile/+page.svelte -->
<script lang="ts">
    import Profile from '$features/profile/components/Profile.svelte';
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { profileUpdateStore } from '$lib/stores/profileUpdateStore';
    import { get } from 'svelte/store';
    
    let key = 0; // Key to force Profile component to re-render
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    
    onMount(() => {
      console.log('[ProfilePage] Mounted, starting to poll for updates');
      
      // Poll the store every 100ms
      pollInterval = setInterval(() => {
        const update = get(profileUpdateStore);
        if (update) {
          console.log('[ProfilePage] Detected update via polling:', update);
          console.log('[ProfilePage] Incrementing key from', key, 'to', key + 1);
          key = key + 1;
          profileUpdateStore.clear();
        }
      }, 100);
    });
    
    onDestroy(() => {
      console.log('[ProfilePage] Unmounting, stopping poll');
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    });
  </script>
  
  {#key key}
    <Profile />
  {/key}