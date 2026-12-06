<script lang="ts">
  import { authStore } from '$features/authentication/stores/authStore';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { Toaster } from 'svelte-sonner';

  onMount(() => {
    console.log('[ProfileLayout] Mounted - Initializing auth state');
    
    const unsubscribe = authStore.subscribe((store) => {
      console.log('[ProfileLayout] Auth store update:', store);

      // Only redirect if there's no user AND we're not loading
      if (!store.loading && !store.isAuthenticated) {
        console.log('[ProfileLayout] No authenticated user - redirecting to login');
        goto('/auth/login');
      }
    });

    return unsubscribe;
  });
</script>

<slot />

<Toaster position="top-center" richColors />