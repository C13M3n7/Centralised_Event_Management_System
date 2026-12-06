<script lang="ts">
  import Header from '$features/shared/components/Header.svelte';
  import NotificationToast from '$features/shared/components/NotificationToast.svelte';
  import NavigationLoadingBar from '$features/shared/components/NavigationLoadingBar.svelte';
  import { notificationToasts, dismissToast, dismissAnnouncementToast, clearAllToasts, showNotificationToast, initializeDismissedAnnouncements, isAnnouncementDismissed } from '$features/shared/stores/notificationToast';
  import { offlineStore } from '$features/shared/stores/offlineStore';
  import '../app.css';
  import { page } from '$app/stores';
  import { derived, get } from 'svelte/store';
  import { authStore } from '$features/authentication/stores/authStore';
  import { getSession } from '$lib/auth';
  import { onMount, onDestroy } from 'svelte';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
  import { auth, db } from '$lib/firebase';
  import { collection, query, where, orderBy, onSnapshot, limit, doc, getDoc } from 'firebase/firestore';
  import { goto } from '$app/navigation';
  import { browser } from '$app/environment';

  // Expose clear function globally for debugging
  if (typeof window !== 'undefined') {
    (window as any).clearAllToasts = clearAllToasts;
    // Expose auth store for testing purposes
    (window as any).$authStore = authStore;
    // Helper function to check current auth state
    (window as any).checkAuthState = () => {
      let currentState;
      authStore.subscribe(state => {
        currentState = state;
      })();
      console.log('Current Auth State:', currentState);
      return currentState;
    };
    // Helper function to reset auth state (for testing and recovery)
    (window as any).resetAuthState = () => {
      authStore.reset();
      console.log('Auth state reset to initial values');
      return 'Auth state reset successfully';
    };
    
    // Helper function to simulate role detection failures (for testing)
    (window as any).simulateRoleDetectionFailure = () => {
      showNotificationToast('Role detection failure simulation activated', '🔧', 'network_warning', 6000);
      console.log('Role detection failure simulation activated');
      console.log('This simulation affects the next login attempt');
      
      // Set a flag in localStorage to simulate role detection failure
      localStorage.setItem('simulateRoleFailure', 'true');
      
      // Auto-clear after 60 seconds
      setTimeout(() => {
        localStorage.removeItem('simulateRoleFailure');
        showNotificationToast('Role detection simulation cleared', '✅', 'network_success', 4000);
        console.log('Role detection simulation cleared');
      }, 60000);
      
      return 'Role detection failure simulation activated. Sign out and sign in again to test.';
    };
    
    // Helper function to simulate unknown roles (for testing)
    (window as any).simulateUnknownRole = (roleType = 'superuser') => {
      // Update the current user's role in auth store to unknown role
      const currentAuth = get(authStore);
      if (currentAuth.user) {
        const updatedUser = {
          ...currentAuth.user,
          role: roleType
        };
        
        authStore.set({
          ...currentAuth,
          user: updatedUser
        });
        
        showNotificationToast(`Role changed to unknown: "${roleType}"`, '🔧', 'network_warning', 8000);
        console.log(`🧪 Unknown role simulation: Role set to "${roleType}"`);
        console.log('🔍 Check how the app handles this unknown role');
        
        return `Unknown role "${roleType}" simulation activated. Check app behavior now.`;
      } else {
        console.error('No authenticated user found. Please sign in first.');
        return 'Error: No authenticated user found.';
      }
    };
    
    // Simple cross-tab notification (no loops)
    // Add debounce for cross-tab notifications
    let lastNotificationTime = 0;
    
    window.addEventListener('storage', (e) => {
      if (e.key === 'auth') {
        try {
          if (e.newValue) {
            const now = Date.now();
            // Prevent duplicate notifications within 2 seconds
            if (now - lastNotificationTime < 2000) {
              return;
            }
            
            const newAuth = JSON.parse(e.newValue);
            
            // Determine appropriate message based on auth state
            let message: string, icon: string, type: import('$features/shared/stores/notificationToast').ToastType;
            
            if (newAuth.error?.type === 'TOKEN_EXPIRED') {
              message = 'Your session has expired. Please sign in again.';
              icon = '⏰';
              type = 'network_warning';
            } else if (newAuth.isAuthenticated && newAuth.user?.email) {
              message = `Account updated: ${newAuth.user.email}`;
              icon = '🔄';
              type = 'status_change';
            } else if (!newAuth.isAuthenticated && newAuth.user === null) {
              message = 'You have been signed out';
              icon = '👋';
              type = 'status_change';
            } else {
              // Fallback for unclear states - don't show confusing messages
              return; // Skip notification for unclear states
            }
            
            lastNotificationTime = now;
            showNotificationToast(message, icon, type, 3000);
          }
        } catch (error) {
          // Ignore parsing errors
        }
      }
    });

    // Suppress harmless CORS errors from OAuth popups
    const originalConsoleError = console.error;
    console.error = (...args) => {
      const message = args[0]?.toString() || '';
      // Filter out known harmless CORS popup errors
      if (message.includes('Cross-Origin-Opener-Policy') && 
          message.includes('window.close')) {
        // These are expected from Google OAuth - suppress them
        return;
      }
      // Log all other errors normally
      originalConsoleError.apply(console, args);
    };
  }

  // Removed old Notification component import to prevent duplicate notifications
  // Paths where header should be hidden
  const noHeaderPaths = [
    '/cart',
    '/payment/confirmation',
    '/payment',
    '/fnb-payment',
    '/events/[eventId]/fnb-menu',
    '/events/[eventId]/fnb-menu/[vendorId]',
    // Note: /auth/register-loyalty should SHOW header for logout access
    // Add user-dashboard specific paths where header should be hidden
    '/user-dashboard/[userId]/cart',
    '/user-dashboard/[userId]/fnb-payment',
    '/user-dashboard/[userId]/payment',
    '/user-dashboard/[userId]/ticket-payment',
    '/user-dashboard/[userId]/events/[eventId]/fnb-menu'
  ];
  
  // More precise matching function
  const showHeader = derived(page, ($page) => {
    const path = $page.url.pathname;
    // Hide global header on homepage to avoid duplicate with sticky page header
    if (path === '/') return false;
    
    // First check exact matches in noHeaderPaths
    for (const noHeaderPath of noHeaderPaths) {
      let processedPath = noHeaderPath.replace('[userId]', $page.params.userId || '');
      processedPath = processedPath.replace('[eventId]', $page.params.eventId || '');
      if (path.startsWith(processedPath)) {
        return false;
      }
    }
    
    // Special cases - check for any fnb-related routes
    if (path.includes('/fnb-menu') || path.includes('/ticket-payment') || path.includes('/fnb-payment')) {
      return false;
    }
    
    // Always show header for these user-dashboard routes (but respect fnb-menu hiding)
    const showHeaderPaths = [
      '/user-dashboard/[userId]',
      '/user-dashboard/[userId]/about',
      '/user-dashboard/[userId]/profile',
      '/user-dashboard/[userId]/support',
      '/user-dashboard/[userId]/events',
      '/user-dashboard/[userId]/E-order',
      '/user-dashboard/[userId]/loyalty'
    ];
    
    // Check if it's a specific event page (but not fnb-menu)
    for (const showPath of showHeaderPaths) {
      const processedPath = showPath.replace('[userId]', $page.params.userId || '');
      if (path.startsWith(processedPath) && !path.includes('/fnb-menu') && !path.includes('/fnb-payment')) {
        return true;
      }
    }
    
    // Default to showing header
    return true;
  });

  // Global offline detection - runs immediately when component loads
  let offlineHandlersInitialized = false;
  let handleOnline: (() => void) | null = null;
  let handleOffline: (() => void) | null = null;
  let lastNotificationTime = 0;
  const NOTIFICATION_DEBOUNCE_MS = 1000; // Prevent duplicate notifications within 1 second

  // Debug: Log offline store changes
  $: console.log('🔍 Offline store state:', $offlineStore);

  $: if (browser && !offlineHandlersInitialized) {
    handleOnline = () => {
      const now = Date.now();
      console.log('🌐 Online event detected');
      // Only show notification if we were actually offline before AND enough time has passed
      if (!$offlineStore.isOnline && (now - lastNotificationTime) > NOTIFICATION_DEBOUNCE_MS) {
        offlineStore.setOnline();
        
        // Enhanced online notification - more prominent visual indicator
        showNotificationToast('🟢 CONNECTION RESTORED! You are back online and can continue using all features.', '✅', 'network_success', 8000);
        
        lastNotificationTime = now;
      } else if (!$offlineStore.isOnline) {
        // Update state but no notification (debounced)
        offlineStore.setOnline();
      }
    };
    
    handleOffline = () => {
      const now = Date.now();
      console.log('📴 Offline event detected');
      // Only show notification if we were actually online before AND enough time has passed
      if ($offlineStore.isOnline && (now - lastNotificationTime) > NOTIFICATION_DEBOUNCE_MS) {
        offlineStore.setOffline();
        
        // Enhanced offline notification - more prominent visual indicator with longer duration
        showNotificationToast('⚠️ CONNECTION LOST! You are now offline. Some features may not work properly until connection is restored.', '⚠️', 'network_warning', 12000);
        
        lastNotificationTime = now;
      } else if ($offlineStore.isOnline) {
        // Update state but no notification (debounced)
        offlineStore.setOffline();
      }
    };

    // Add event listeners
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Set initial state with debugging
    const currentOnlineStatus = navigator.onLine;
    console.log('🔧 Initial setup - navigator.onLine:', currentOnlineStatus);
    console.log('🔧 Initial setup - current offline store:', $offlineStore);
    
    if (currentOnlineStatus) {
      offlineStore.setOnline();
      console.log('🟢 Set initial state to ONLINE');
    } else {
      offlineStore.setOffline();
      console.log('🔴 Set initial state to OFFLINE');
    }

    offlineHandlersInitialized = true;

    // Fallback: Check online status periodically in case events don't fire
    const intervalId = setInterval(() => {
      const currentOnlineStatus = navigator.onLine;
      if (currentOnlineStatus !== $offlineStore.isOnline) {
        console.log('🔄 Periodic check detected status change:', currentOnlineStatus ? 'online' : 'offline');
        if (currentOnlineStatus) {
          handleOnline!();
        } else {
          handleOffline!();
        }
      }
    }, 5000); // Check every 5 seconds

    // Store interval ID for cleanup
    (window as any).__offlineCheckInterval = intervalId;
  }

  onDestroy(() => {
    // Cleanup offline event listeners
    if (browser && handleOnline && handleOffline) {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    }
    
    // Clear interval if it exists
    if (browser && (window as any).__offlineCheckInterval) {
      clearInterval((window as any).__offlineCheckInterval);
    }
  });

  onMount(() => {
    // Mark app as ready - removes the global loading screen
    if (browser) {
      document.body.classList.add('app-ready');
    }
    
    // Clear dark mode from localStorage since we removed the toggle
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('theme');
      document.documentElement.classList.remove('dark');
    }
    
    // Initialize dismissed announcements from localStorage
    initializeDismissedAnnouncements();

    // Handle online recovery events for cart sync
    const handleOnlineRecovery = () => {
      console.log('🔄 App back online - syncing data...');
      // Any additional recovery logic can be added here
    };

    window.addEventListener('app:online-recovered', handleOnlineRecovery);
    
    const initializeAuth = async () => {
      try {
        authStore.set({
          user: null,
          isAuthenticated: false,
          loading: true,
          error: null
        });
        
        const session = await getSession();
        authStore.set({
          user: session?.user || null,
          isAuthenticated: !!session?.user,
          loading: false,
          error: null
        });
      } catch (error) {
        console.error('🚨 Auth initialization failed:', error);
        // Force loading to false to prevent infinite loading state
        authStore.set({
          user: null,
          isAuthenticated: false,
          loading: false,
          error: {
            type: 'AUTH_INIT_ERROR',
            message: 'Authentication initialization failed. Please try signing in manually.',
            originalError: error
          }
        });
      }
    };

    initializeAuth();

    // Listen for new admin announcements for current user's dashboard
    let unsubscribeAnnouncements: (() => void) | null = null;

    const unsubscribeAuth = auth.onAuthStateChanged(async (user) => {
      // Clean up previous listener
      if (unsubscribeAnnouncements) {
        unsubscribeAnnouncements();
        unsubscribeAnnouncements = null;
      }

      if (user) {
        // Check if user has incomplete loyalty profile and redirect if needed
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          
          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            const currentPath = window.location.pathname;
            
            console.log('🔍 Layout auth check:', { 
              role: userData.role, 
              type: userData.type,
              profileComplete: userData.profileComplete,
              currentPath
            });
            
            // CRITICAL: If loyalty user with incomplete profile, restrict navigation
            if (userData.type === 'LOYALTY_PROGRAM' && userData.profileComplete === false) {
              const allowedPaths = ['/auth/register-loyalty', '/auth/login', '/auth/logout'];
              const isAllowedPath = allowedPaths.some(path => currentPath.includes(path));
              
              console.log('🔍 Incomplete loyalty profile check:', { 
                currentPath, 
                isAllowedPath,
                allowedPaths 
              });
              
              if (!isAllowedPath) {
                console.log('🔄 Redirecting incomplete loyalty profile to complete registration');
                const userEmail = userData.displayEmail || userData.email;
                await goto(`/auth/register-loyalty?email=${encodeURIComponent(userEmail)}`);
                return;
              }
            }
            
            // If user is vendor-applicant and not already on vendor-application page, redirect
            if (userData.role === 'vendor-applicant' && !currentPath.includes('/vendor-application')) {
              // Allow access to auth pages and vendor-application page only
              const allowedPaths = ['/auth/', '/vendor-application', '/vendor-profile-setup'];
              const isAllowedPath = allowedPaths.some(path => currentPath.includes(path));
              
              console.log('🔍 Vendor-applicant redirect check:', { 
                currentPath, 
                isAllowedPath, 
                allowedPaths 
              });
              
              if (!isAllowedPath) {
                console.log('🔄 Redirecting vendor-applicant to /vendor-application');
                await goto('/vendor-application');
                return;
              }
            }
          }
        } catch (error) {
          console.error('Error checking user role for redirect:', error);
        }

        const token = await user.getIdTokenResult();
        const isVendor = !!token.claims.vendor;
        const isAdmin = !!token.claims.admin;
        
        // Determine current dashboard type based on URL and user type
        let currentDashboard = 'user-dashboard'; // default
        const pathname = window.location.pathname;
        
        if (pathname.includes('/admin-dashboard')) {
          currentDashboard = 'admin-dashboard';
        } else if (pathname.includes('/vendor-dashboard')) {
          currentDashboard = 'vendor-dashboard';
        } else if (pathname.includes('/user-dashboard')) {
          currentDashboard = 'user-dashboard';
        }

        // Listen for announcements targeting the current user type and dashboard
        const announcementsQuery = query(
          collection(db, 'admin_notifications'),
          where('type', '==', 'announcement'),
          where('targetDashboards', 'array-contains', currentDashboard),
          orderBy('createdAt', 'desc'),
          limit(10)
        );

        // Track which announcements we've already shown in this session
        const shownInSession = new Set<string>();

        unsubscribeAnnouncements = onSnapshot(announcementsQuery, (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            // Only show notifications for newly added documents, not for initial load or modifications
            if (change.type === 'added') {
              const announcementData = change.doc.data();
              const announcementId = change.doc.id;

              // Skip if already shown in this session
              if (shownInSession.has(announcementId)) {
                return;
              }

              // Check if this announcement was already dismissed
              if (isAnnouncementDismissed(announcementId)) {
                return;
              }

              // Check if announcement is recent (within last 24 hours)
              const createdAt = announcementData.createdAt?.toDate();
              const now = new Date();
              const hoursDiff = (now.getTime() - createdAt?.getTime()) / (1000 * 60 * 60);
              
              if (hoursDiff > 24) {
                return; // Don't show announcements older than 24 hours as toasts
              }

              // Only show if this is truly a new announcement (created within last 5 minutes)
              // This prevents showing old announcements on page load/refresh
              if (hoursDiff > 0.083) { // 5 minutes = 0.083 hours
                return;
              }

              // Don't show push notification if announcement is email_only
              if (announcementData.deliveryMethod === 'email_only') {
                return; // Skip showing toast for email-only announcements
              }

              // Mark as shown in this session
              shownInSession.add(announcementId);

              // Show announcement toast
              const icon = announcementData.isUrgent ? '🚨' : '📢';
              const message = `${announcementData.title}: ${announcementData.message}`;

              showNotificationToast(
                message,
                icon,
                'admin_announcement',
                undefined, // no auto-dismiss duration
                announcementId,
                true // persistent - requires manual dismissal
              );
            }
          });
        }, (error) => {
          // Handle permission errors gracefully
          if (error.code === 'permission-denied') {
            // Silently clean up listener - no logging needed
            if (unsubscribeAnnouncements) {
              unsubscribeAnnouncements();
              unsubscribeAnnouncements = null;
            }
          } else {
            console.error('Announcement listener error:', error);
          }
        });
        
        // Update auth store with authenticated user
        authStore.set({
          user: {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || '',
            photoURL: user.photoURL || ''
          },
          isAuthenticated: true,
          loading: false,
          error: null
        });
      } else {
        // User is signed out - update auth store
        authStore.set({
          user: null,
          isAuthenticated: false,
          loading: false,
          error: null
        });
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeAnnouncements) {
        unsubscribeAnnouncements();
      }
      window.removeEventListener('app:online-recovered', handleOnlineRecovery);
    };
  });
</script>

{#if $authStore.loading}
  <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
    <LoadingSpinner size="lg" />
  </div>
{/if}

<!-- Navigation Loading Bar - shows during page transitions -->
<NavigationLoadingBar />

{#if $showHeader}
  <header class="header-container">
    <Header />
  </header>
{/if}



<!-- Global Offline Banner - shows below header on all pages -->
{#if $offlineStore.showOfflineBanner}
  <div class="w-full bg-yellow-500 px-4 py-2 relative z-40" style="display: block !important;">
    <div class="flex items-center justify-between max-w-7xl mx-auto">
      <div class="flex items-center text-white">
        <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
        </svg>
        <span class="text-sm font-medium">You are now offline. Some features may not work properly.</span>
      </div>
      <button 
        on:click={() => {
          console.log('🚫 Banner dismiss clicked');
          offlineStore.hideBanner();
        }}
        class="text-white hover:text-gray-200 focus:outline-none"
        aria-label="Dismiss offline warning"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
        </svg>
      </button>
    </div>
  </div>
{:else}
  <!-- Debug: Banner should show when offline -->
  <div style="display: none;">
    <!-- Banner hidden: showOfflineBanner = {$offlineStore.showOfflineBanner}, isOnline = {$offlineStore.isOnline} -->
  </div>
{/if}

<main>
  <slot />
</main>

{#each $notificationToasts as toast, index (toast.id)}
  <NotificationToast
    {...{
      message: toast.message,
      icon: toast.icon,
      type: toast.type,
      duration: toast.duration,
      index: index,
      onClose: () => {
        if (toast.type === 'admin_announcement') {
          dismissAnnouncementToast(toast.id);
        } else {
          dismissToast(toast.id);
        }
      }
    }}
  />
{/each}

<!-- Removed old Notification component to prevent duplicates -->

<style>
  .header-container {
    /* Ensures header doesn't leave residual space */
    height: auto;
    overflow: hidden;
  }
  
  :global(body) {
    margin: 0;
    padding: 0;
  }
</style>