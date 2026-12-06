<script lang="ts">
  import { goto } from '$app/navigation';
  import { user } from '$features/authentication/stores/user';
  import { initAuthListener, verifyAdmin } from '$features/authentication/stores/user';
  import { auth } from '$lib/firebase';
  import { onMount } from 'svelte';

  console.group('[Layout Guard] Initializing');
  let authInitialized = false;
  let unsubscribeAuth: () => void;

  onMount(() => {
    console.log('[Layout Guard] Starting auth check');
    
    // Add admin-dashboard class to body for styling purposes
    document.body.classList.add('admin-dashboard');
    
    unsubscribeAuth = initAuthListener();

    (async () => {
      try {
        // Wait for Firebase to initialize
        await new Promise((resolve) => {
          const unsubscribe = auth.onAuthStateChanged((user) => {
            if (user !== undefined) {
              unsubscribe();
              resolve(null);
            }
          });
        });

        const currentUser = auth.currentUser;
        console.log('[Layout Guard] Current user:', currentUser?.email || 'null');

        if (!currentUser) {
          console.log('[Layout Guard] No user, redirecting to login');
          if (!window.location.pathname.startsWith('/auth')) {
            goto('/auth/login?error=admin_required');
          }
          return;
        }

        // Skip admin verification if we're already on an auth page
        if (window.location.pathname.startsWith('/auth')) {
          return;
        }

        console.log('[Layout Guard] Verifying admin status...');
        const isAdmin = await verifyAdmin();
        console.log('[Layout Guard] Admin verification result:', isAdmin);

        user.set({
          isAdmin,
          isLoading: false,
          isAuthChecked: true,
          isAuthenticated: true,
          currentUser
        });

        if (!isAdmin) {
          console.log('[Layout Guard] Not admin, redirecting');
          goto('/auth/login?error=admin_required');
        }

        authInitialized = true;
      } catch (error) {
        console.error('[Layout Guard] Error:', error);
        user.set({
          isAdmin: false,
          isLoading: false,
          isAuthChecked: true,
          isAuthenticated: false,
          currentUser: null
        });
        
        if (!window.location.pathname.startsWith('/auth')) {
          goto('/auth/login?error=admin_check_failed');
        }
      }
    })();

    return () => {
      console.log('[Layout Guard] Cleaning up auth listener');
      if (unsubscribeAuth) unsubscribeAuth();
      // Remove admin-dashboard class on unmount
      document.body.classList.remove('admin-dashboard');
    };
  });
</script>

<slot />