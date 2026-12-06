<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { auth } from '$lib/firebase';
  import Header from '$features/shared/components/Header.svelte';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
  import { derived } from 'svelte/store';

  let user: any = null;
  let loading = true;
  let authChecked = false;
  let userId = '';

  // Get userId from URL params
  $: userId = $page.params.userId || '';

  // Define routes where header should be hidden
  const noHeaderPaths = [
    'fnb-payment',
    'fnb-menu'
  ];

  // Check if current route should hide header
  const showHeader = derived(page, ($page) => {
    const path = $page.url.pathname;
    
    // Check if any of the no-header paths are in the current path
    for (const noHeaderPath of noHeaderPaths) {
      if (path.includes(noHeaderPath)) {
        return false;
      }
    }
    
    return true;
  });

  onMount(() => {
    const unsubscribe = auth.onAuthStateChanged((u) => {
      user = u;
      authChecked = true;
      
      if (!u) {
        // Not logged in, redirect to login
        goto('/auth/login');
        return;
      }

      // Check if the logged-in user matches the URL userId
      if (u.uid !== userId) {
        // User doesn't match URL, redirect to their own dashboard
        goto(`/user-dashboard/${u.uid}`);
        return;
      }

      loading = false;
    });

    return unsubscribe;
  });

  // Show loading while checking auth
  $: if (authChecked && !user) {
    loading = true;
  }
</script>

{#if loading}
  <div class="flex items-center justify-center h-screen">
    <LoadingSpinner size="lg" />
  </div>
{:else}
  <!-- Conditionally render Header Component -->
  {#if $showHeader}
    <Header />
  {/if}
  
  <!-- Main Content -->
  <main class="min-h-screen">
    <slot />
  </main>
{/if}