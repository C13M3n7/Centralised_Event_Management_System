<script lang="ts">
  import { user } from '$features/authentication/stores/user';
  import { onMount } from 'svelte';

  console.group('[Test Layout] Initializing admin-dashboard-test');
  
  onMount(() => {
    console.log('[Test Layout] Setting up mock admin user for testing');
    
    // Set mock admin state without authentication checks
    // currentUser is set to null since we're bypassing Firebase authentication
    user.set({
      isAdmin: true,
      isLoading: false,
      isAuthChecked: true,
      isAuthenticated: true,
      email: "test-admin@example.com",
      currentUser: null // No Firebase user in test environment
    });

    console.log('[Test Layout] Mock admin authentication set - no login required');
    console.groupEnd();
  });
</script>

<!-- Test Admin Dashboard Layout - NO AUTHENTICATION REQUIRED -->
<div class="admin-dashboard-test">
  <div class="test-banner bg-yellow-100 border-b-2 border-yellow-400 p-2 text-center">
    <p class="text-yellow-800 font-semibold">
      🧪 TEST MODE: Admin Dashboard (No Authentication Required)
    </p>
  </div>
  <slot />
</div>

<style>
  .test-banner {
    position: sticky;
    top: 0;
    z-index: 1000;
    pointer-events: none;
  }
</style>