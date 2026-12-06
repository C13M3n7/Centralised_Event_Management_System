<script lang="ts">
  import { auth, logout, db } from '$lib/firebase';
  import ConfirmLogoutModal from './ConfirmLogoutModal.svelte';
  import LoadingSpinner from './LoadingSpinner.svelte';
  import GoogleTranslate from '$lib/components/GoogleTranslate.svelte';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { doc, getDoc, collectionGroup, query, where, getDocs } from 'firebase/firestore';
  import type { User } from 'firebase/auth';
  import { vendorLookupService } from '$features/vendor-auth/services/vendorLookupService';
  import { notificationService, type NotificationState } from '$features/shared/services/notificationService';
  import { selectedEventId, currentEvent } from '$lib/stores/vendorEventContext';

  
  // Type definitions
  type NavLink = {
    name: string;
    path: string;
    icon?: string;
    preload?: boolean;
  };

  let user: User | null = null;
  let isVendor = false;
  let isVendorApplicant = false;
  let isAdmin = false;
  let isEventUser = false;
  let isLoyaltyUser = false;
  let menuOpen = false;
  let showLogoutModal = false;
  let loggingOut = false;
  let showNotificationDropdown = false;
  let showNotificationHistory = false;
  let showLanguageDropdown = false;
  let switchingLanguage = false;
  let userIdFromUrl = '';
  let vendorId: string | null = null;
  let loadingNavigation = false;
  let loadingPath = '';
  let hasIncompleteProfile = false; // Track if user has incomplete loyalty profile

  // Scroll state for header background
  let scrolled = false;
  let headerMounted = false;
  
  onMount(() => {
    // Reset scroll position to ensure consistent header appearance
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    
    // Force header to start transparent
    scrolled = false;
    
    const handleScroll = () => {
      // Only allow scrolled state to change after component is fully mounted
      if (!headerMounted) return;
      
      const newScrolled = window.scrollY > 10;
      if (scrolled !== newScrolled) {
        scrolled = newScrolled;
      }
    };
    
    // Close mobile menu when resizing to desktop
    const handleResize = () => {
      if (window.innerWidth >= 1024 && menuOpen) { // lg breakpoint is 1024px
        closeMenu();
      }
    };
    
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    
    // Mark as mounted after a brief delay to ensure rendering is complete
    setTimeout(() => {
      headerMounted = true;
      handleScroll(); // Now check scroll position
    }, 100);
    
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  });

  // Subscribe to page store to get current URL
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    } else {
      userIdFromUrl = user ? user.uid : '';
    }
  }

  // Debug log for event context changes
  $: if (isVendor && $selectedEventId) {
    console.log('🔔 Header: Event context changed to:', $selectedEventId);
  }

  // Reactive statement to ensure header updates when page changes
  $: currentPath = $page.url.pathname;
  $: {
    // This will trigger reactivity when the path changes
    if (currentPath) {
      console.log('📍 Header: Path changed to:', currentPath);
      // Force re-evaluation of active paths
      links = links; // Trigger reactivity
    }
  }

  // Reactive function for active path detection
  $: isActivePathReactive = (linkPath: string) => {
    const current = currentPath.replace(/\/+$/, '') || '/';
    const normalizedLink = linkPath.replace(/\/+$/, '') || '/';
    
    // Exact match is always active
    if (current === normalizedLink) {
      return true;
    }
    
    // Special handling for dashboard root paths
    if (isDashboardRoot(linkPath)) {
      // Dashboard root should only be active when on exact path
      return current === normalizedLink;
    }
    
    // Special handling for vendor-applicant pages
    // /vendor-application should NOT be active when on /vendor-application/profile
    if (linkPath === '/vendor-application' && current.startsWith('/vendor-application/')) {
      return false;
    }
    
    // For sub-paths, check if current path starts with link path followed by '/'
    // This prevents partial matches
    return current.startsWith(normalizedLink + '/');
  };

  // Notification state using the new service
  let notificationState: NotificationState = {
    notifications: [],
    announcements: [],
    unreadCount: 0,
    loading: false,
    history: [],
    loadingHistory: false
  };
  let links: NavLink[] = [];
  let primaryLinks: NavLink[] = [];
  let overflowLinks: NavLink[] = [];
  let showMoreDropdown = false; // legacy dropdown (replaced by right drawer)
  let showAdminDrawer = false;

  // Helpers for active link detection
  function isDashboardRoot(path: string) {
    const segs = path.split('/').filter(Boolean);
    if (path === '/admin-dashboard') return true;
    if (segs[0] === 'vendor-dashboard' && segs.length === 2) return true; // /vendor-dashboard/:id
    if (segs[0] === 'user-dashboard' && segs.length === 2) return true; // /user-dashboard/:id
    return false;
  }

  function isActivePath(linkPath: string) {
    const current = $page.url.pathname.replace(/\/+$/, '') || '/';
    const normalizedLink = linkPath.replace(/\/+$/, '') || '/';
    
    // Exact match is always active
    if (current === normalizedLink) {
      return true;
    }
    
    // Special handling for dashboard root paths
    if (isDashboardRoot(linkPath)) {
      // Dashboard root should only be active when on exact path
      return current === normalizedLink;
    }
    
    // Special handling for vendor-applicant pages
    // /vendor-application should NOT be active when on /vendor-application/profile
    if (linkPath === '/vendor-application' && current.startsWith('/vendor-application/')) {
      return false;
    }
    
    // For sub-paths, check if current path starts with link path followed by '/'
    // This prevents partial matches
    return current.startsWith(normalizedLink + '/');
  }

  // Navigation links
  const getUserLinks = (userId: string): NavLink[] => [
    { name: 'About', path: `/user-dashboard/${userId}/about`, preload: true },
    { name: 'Events', path: `/user-dashboard/${userId}/events`, preload: true },
    { name: 'E-order', path: `/user-dashboard/${userId}/E-order`, preload: true },
    { name: 'Profile', path: `/user-dashboard/${userId}/profile`, preload: true }
  ];

  const adminLinks: NavLink[] = [
    { name: 'Overview', path: '/admin-dashboard', preload: false },
    { name: 'Event Management', path: '/admin-dashboard/events', preload: false },
    { name: 'User Management', path: '/admin-dashboard/users', preload: false },
    { name: 'Vendor Management', path: '/admin-dashboard/vendors', preload: false },
    { name: 'Message Management', path: '/admin-dashboard/feedback/management', preload: false },
    { name: 'Analytics', path: '/admin-dashboard/analytics', preload: false },
    { name: 'QR Scanner', path: '/admin-dashboard/qr-scanner', preload: false },
    { name: 'Announcements', path: '/admin-dashboard/announcements', preload: false },
    { name: 'Promo Codes', path: '/admin-dashboard/promocodes', preload: false },
    { name: 'Loyalty Points', path: '/admin-dashboard/loyalty', preload: false }
  ];

  const getVendorLinks = (vendorId: string) => [
    { name: 'Overview', path: `/vendor-dashboard/${vendorId}`, preload: false },
    { name: 'Applications', path: `/vendor-dashboard/${vendorId}/events`, preload: false },
    { name: 'Menu', path: `/vendor-dashboard/${vendorId}/menu`, preload: false },
    { name: 'Promo Codes', path: `/vendor-dashboard/${vendorId}/promocodes`, preload: false },
    { name: 'Orders', path: `/vendor-dashboard/${vendorId}/orders`, preload: false },
    { name: 'Earnings', path: `/vendor-dashboard/${vendorId}/earnings`, preload: false },
    { name: 'Profile', path: `/vendor-dashboard/${vendorId}/profile`, preload: false }
  ];

  async function fetchUserDocument(uid: string) {
    try {
      const docRef = doc(db, 'users', uid);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        return docSnap.data();
      }
      return null;
    } catch (error) {
      console.error('Error fetching user document:', error);
      return null;
    }
  }

  let notificationServiceUnsubscribe: (() => void) | null = null;

  onMount(() => {
    // Subscribe to notification service state
    notificationServiceUnsubscribe = notificationService.subscribe((state) => {
      console.log('📨 Header: Received state update:', {
        notificationCount: state.notifications.length,
        announcementCount: state.announcements.length,
        unreadCount: state.unreadCount,
        loading: state.loading,
        actualNotifications: state.notifications.map(n => ({ id: n.id, message: n.message?.substring(0, 50) + '...' }))
      });
      notificationState = state;
    });

    const unsubscribe = auth.onAuthStateChanged(async (u) => {
      user = u;
      vendorId = null;
      
      // Stop previous notification listeners
      notificationService.stop();
      
      if (u) {
        const token = await u.getIdTokenResult();
        isAdmin = !!token.claims.admin;

        // Check if user is a vendor using vendorLookupService
        try {
          const vendorInfo = await vendorLookupService.checkIfUserIsVendor(u.uid);
          isVendor = !!vendorInfo;
          vendorId = vendorInfo?.id || '';
          console.log('🔍 Header vendor check:', { isVendor, vendorId, vendorInfo });
        } catch (error) {
          console.error('Error checking vendor status in header:', error);
          isVendor = false;
          vendorId = '';
        }

        const userDoc = await fetchUserDocument(u.uid);
        isEventUser = userDoc?.type === 'EVENT_REGISTRATION';
        isLoyaltyUser = userDoc?.loyaltyMember === true;
        isVendorApplicant = userDoc?.role === 'vendor-applicant';
        
        // Check if loyalty user has incomplete profile
        hasIncompleteProfile = userDoc?.type === 'LOYALTY_PROGRAM' && userDoc?.profileComplete === false;

        if (isVendorApplicant) {
          // Vendor applicants get navigation options for profile and application
          links = [
            { name: 'Profile', path: '/vendor-application/profile', preload: true },
            { name: 'My Application', path: '/vendor-application', preload: true }
          ];
        } else if (hasIncompleteProfile) {
          // Users with incomplete loyalty profiles only get Profile link
          const userEmail = userDoc?.displayEmail || userDoc?.email || u.email || '';
          links = [
            { name: 'Profile', path: `/auth/register-loyalty?email=${encodeURIComponent(userEmail)}`, preload: true }
          ];
        } else if (isVendor && vendorId) {
          // vendorId is already set from the vendorLookupService result
          console.log('🔍 Header vendor check - using vendorId from lookup:', vendorId);
          links = getVendorLinks(vendorId);
          
          // Connect notification service to vendor event context
          notificationService.connectToEventContext(selectedEventId);
          
          // Start vendor notification listeners with current event context
          console.log('🔄 Header: Starting vendor notifications for:', { vendorId, selectedEventId: $selectedEventId });
          notificationService.startVendorNotifications(vendorId, $selectedEventId);
          notificationService.startAnnouncements('vendor-dashboard');
        } else if (isAdmin) {
          // Admin notifications are now dynamically loaded via announcements
          links = adminLinks;
          notificationService.startAnnouncements('admin-dashboard');
        } else {
          // User notifications are now dynamically loaded via announcements
          let userLinks = getUserLinks(u.uid);
          // Remove Profile link if user is not a loyalty member
          if (!isLoyaltyUser) {
            userLinks = userLinks.filter(link => link.name !== 'Profile');
          }
          links = userLinks;
          notificationService.startAnnouncements('user-dashboard');
        }
      } else {
        isVendor = false;
        isVendorApplicant = false;
        isAdmin = false;
        isEventUser = false;
        isLoyaltyUser = false;
        vendorId = '';
        hasIncompleteProfile = false;
        links = [
          { name: 'About', path: '/about', preload: true },
          { name: 'Events', path: '/events', preload: true },
          { name: 'E-order', path: '/E-order', preload: true }
        ];
        
        // Stop notification service when logged out
        notificationService.stop();
      }
    });
    
    return () => {
      unsubscribe();
      if (notificationServiceUnsubscribe) {
        notificationServiceUnsubscribe();
      }
      notificationService.stop();
    };
  });

  const toggleNotificationDropdown = () => {
    closeMoreDropdown();
    showNotificationDropdown = !showNotificationDropdown;
  };

  const handleLogout = async () => {
    showLogoutModal = true;
  };

  async function confirmLogout() {
    showLogoutModal = false;
    loggingOut = true;
    
    try {
      // If user is on vendor dashboard, redirect immediately to avoid permission errors
      const currentPath = $page.url.pathname;
      if (currentPath.includes('/vendor-dashboard/')) {
        console.log('🔄 Redirecting from vendor dashboard before logout to avoid permission errors');
        goto('/');
        // Small delay to ensure page navigation starts before auth state changes
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      
      await logout();
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      
      setTimeout(() => {
        loggingOut = false;
        menuOpen = false;
        goto('/');
      }, 800); // Reduced delay since we've already navigated if needed
    } catch (error) {
      loggingOut = false;
      console.error('Logout error:', error);
    }
  }

  const toggleMenu = () => {
    menuOpen = !menuOpen;
    closeNotificationDropdown();
    closeMoreDropdown();
    showLanguageDropdown = false;
    if (menuOpen) {
      showAdminDrawer = false;
      // Disable body scroll when menu opens
      document.body.style.overflow = 'hidden';
    } else {
      // Re-enable body scroll when menu closes
      document.body.style.overflow = '';
    }
  };

  const closeMenu = () => {
    menuOpen = false;
    closeNotificationDropdown();
    closeMoreDropdown();
    showAdminDrawer = false;
    showLanguageDropdown = false;
    // Re-enable body scroll when menu closes
    document.body.style.overflow = '';
  };

  const markAllAsRead = async () => {
    if (isVendor) {
      await notificationService.markAllNotificationsAsRead();
    }
    notificationService.markAllAnnouncementsAsRead();
  };

  const markAnnouncementAsRead = (announcementId: string) => {
    notificationService.markAnnouncementAsRead(announcementId);
  };

  const clearAllNotifications = async () => {
    if (isVendor) {
      await notificationService.clearAllNotifications();
    }
  };

  const clearAllAnnouncements = () => {
    notificationService.clearAllAnnouncements();
  };

  const toggleNotificationHistory = () => {
    showNotificationHistory = !showNotificationHistory;
    if (showNotificationHistory) {
      // Load history when opening
      notificationService.loadNotificationHistory(isVendor ? vendorId || undefined : undefined);
    }
  };

  const closeNotificationDropdown = () => {
    showNotificationDropdown = false;
    showNotificationHistory = false;
    showLanguageDropdown = false;
  };

  const toggleMoreDropdown = () => {
    // Open/close the right-side admin drawer instead of a dropdown
    showAdminDrawer = !showAdminDrawer;
    if (showAdminDrawer) {
      closeNotificationDropdown();
      menuOpen = false;
    }
  };

  const closeMoreDropdown = () => {
    showMoreDropdown = false;
  };

  const closeAdminDrawer = () => {
    showAdminDrawer = false;
  };

  // Split admin links into primary (inline) and overflow (More...)
  $: {
    if (isAdmin) {
      const primarySet = new Set([
        '/admin-dashboard',
        '/admin-dashboard/users',
        '/admin-dashboard/events',
        '/admin-dashboard/vendors'
      ]);
      primaryLinks = links.filter((l) => primarySet.has(l.path));
      overflowLinks = links.filter((l) => !primarySet.has(l.path));
    } else if (isVendor && vendorId) {
      // Split vendor links - show first 4 inline, rest in More dropdown
      const primarySet = new Set([
        `/vendor-dashboard/${vendorId}`,
        `/vendor-dashboard/${vendorId}/events`,
        `/vendor-dashboard/${vendorId}/menu`,
        `/vendor-dashboard/${vendorId}/promocodes`
      ]);
      primaryLinks = links.filter((l) => primarySet.has(l.path));
      overflowLinks = links.filter((l) => !primarySet.has(l.path));
    } else {
      primaryLinks = links;
      overflowLinks = [];
    }
  }

  const handleNavigation = (path: string) => {
    closeMenu();
    loadingNavigation = true;
    loadingPath = path;
    
    // Add a minimum delay to make loading visible
    setTimeout(() => {
      goto(path).finally(() => {
        setTimeout(() => {
          loadingNavigation = false;
          loadingPath = '';
        }, 200);
      });
    }, 100);
  };

  const handleNavLinkClick = async (path: string) => {
    loadingNavigation = true;
    loadingPath = path;
    
    // Add a minimum delay to make loading visible
    setTimeout(async () => {
      await goto(path);
      setTimeout(() => {
        loadingNavigation = false;
        loadingPath = '';
      }, 200);
    }, 150);
  };

  const changeLanguageMobile = (langCode: string) => {
    // Show loading overlay
    switchingLanguage = true;
    
    // Get proper domain for cookies
    const getCookieDomain = () => {
      const hostname = window.location.hostname;
      if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
        return hostname.replace(/^www\./, '');
      }
      return '';
    };
    
    const domain = getCookieDomain();
    
    // Clear existing translation cookies first
    document.cookie = `googtrans=; path=/; domain=${domain}; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    document.cookie = `googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    
    // Set new language cookie with proper domain handling
    const cookieValue = `/en/${langCode}`;
    if (domain) {
      document.cookie = `googtrans=${cookieValue}; path=/; domain=${domain}; max-age=31536000`;
    }
    document.cookie = `googtrans=${cookieValue}; path=/; max-age=31536000`;
    
    // Also set a backup cookie
    document.cookie = `preferred_lang=${langCode}; path=/; max-age=31536000`;
    if (domain) {
      document.cookie = `preferred_lang=${langCode}; path=/; domain=${domain}; max-age=31536000`;
    }
    
    // Small delay to show the loading indicator before reload
    setTimeout(() => {
      window.location.reload();
    }, 500);
  };
</script>

<nav 
  class="fixed top-0 inset-x-0 z-50 transition-all duration-500 {scrolled ? 'backdrop-blur-md bg-neutral-900/80 border-b border-lime-500/20' : 'backdrop-blur-sm bg-neutral-900/60'}"
>
  <div class="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
    <!-- Logo -->
    {#if hasIncompleteProfile}
      <!-- Logo stays on same page for incomplete profiles -->
      <a
        href={(() => {
          // Stay on the register-loyalty page
          const userEmail = user?.email || '';
          return `/auth/register-loyalty?email=${encodeURIComponent(userEmail)}`;
        })()}
        class="flex items-center gap-3 z-20 group min-w-fit"
      >
        <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" alt="Logo" class="h-12 w-12 sm:h-14 sm:w-14 rounded-full shadow-sm flex-shrink-0" on:error={(e) => (e.currentTarget as HTMLImageElement).style.display = 'none'} />
        <span class="font-bold tracking-wide text-base sm:text-lg transition-colors duration-500 text-white whitespace-nowrap notranslate">City Services</span>
      </a>
    {:else}
      <a
        href={(() => {
          if (!user) return '/';
          if (isAdmin) return '/admin-dashboard';
          if (isVendor && vendorId) return `/vendor-dashboard/${vendorId}`;
          if (isVendorApplicant) return '/vendor-application';
          if (isLoyaltyUser && userIdFromUrl) {
            return `/user-dashboard/${userIdFromUrl}`;
          }
          // Event user or fallback
          return `/user-dashboard/${userIdFromUrl || user.uid}`;
        })()}
        class="flex items-center gap-3 z-20 group min-w-fit"
      >
        <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" alt="Logo" class="h-12 w-12 sm:h-14 sm:w-14 rounded-full shadow-sm flex-shrink-0" on:error={(e) => (e.currentTarget as HTMLImageElement).style.display = 'none'} />
        <span class="font-bold tracking-wide text-base sm:text-lg transition-colors duration-500 text-white whitespace-nowrap notranslate">City Services</span>
      </a>
    {/if}

  <!-- Desktop Nav - centered with absolute positioning -->
  <div class="hidden lg:flex absolute left-1/2 -translate-x-1/2 items-center gap-4 xl:gap-6 max-w-[calc(100%-450px)]">
      
      {#each ((isAdmin || isVendor) ? primaryLinks : links).filter(link => link && link.name && link.path) as link}
        {#key link.path}
          <button
            on:click={() => handleNavLinkClick(link.path)}
            disabled={loadingNavigation}
            class="text-neutral-200 hover:text-lime-400 relative transition-all duration-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 px-1 md:px-2 py-1 text-sm lg:text-base whitespace-nowrap"
          >
            {#if loadingNavigation && loadingPath === link.path}
              <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {/if}
            <span translate="yes">{link.name}</span>
            <span class="absolute left-0 -bottom-1 h-0.5 bg-lime-400 transition-all duration-500 {isActivePathReactive(link.path) ? 'w-full' : 'w-0'}"></span>
          </button>
        {/key}
      {/each}

      {#if (isAdmin || isVendor) && overflowLinks.length > 0}
        <div class="relative">
          <button
            on:click={toggleMoreDropdown}
            class="text-neutral-200 hover:text-lime-400 relative transition-all duration-500 flex items-center gap-2 px-2 py-1"
            aria-haspopup="dialog"
            aria-expanded={showAdminDrawer}
          >
            <span>More</span>
            <!-- Chevron pointing right; rotates when open to indicate drawer state -->
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 transition-transform duration-200 {showAdminDrawer ? 'rotate-180' : ''}" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd" />
            </svg>
            <span class="absolute left-0 -bottom-1 h-0.5 bg-lime-400 transition-all duration-500 {overflowLinks.some(l => isActivePathReactive(l.path)) ? 'w-full' : 'w-0'}"></span>
          </button>
        </div>
      {/if}
      
      <!-- Vendor Apply Link (regular style, not CTA) -->
      {#if !user}
        <button
          on:click={async () => {
            if ($page.url.pathname === '/') {
              // Scroll to vendor section if on homepage
              const vendorSection = document.querySelector('#vendor-section');
              if (vendorSection) {
                vendorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            } else {
              // Navigate to homepage first
              await goto('/');
              // Wait for page to load and DOM to render
              setTimeout(() => {
                const vendorSection = document.querySelector('#vendor-section');
                if (vendorSection) {
                  vendorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }, 300);
            }
          }}
          class="text-neutral-200 hover:text-lime-400 relative transition-all duration-500 flex items-center gap-2 px-2 py-1"
        >
          <span>Become a Vendor</span>
          <span class="absolute left-0 -bottom-1 h-0.5 bg-lime-400 transition-all duration-500 w-0 hover:w-full"></span>
        </button>
        
        <!-- Login Link (regular style) -->
        <button
          on:click={() => handleNavLinkClick('/auth/login')}
          disabled={loadingNavigation}
          class="text-neutral-200 hover:text-lime-400 relative transition-all duration-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 px-2 py-1"
        >
          {#if loadingNavigation && loadingPath === '/auth/login'}
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          <span>Login</span>
          <span class="absolute left-0 -bottom-1 h-0.5 bg-lime-400 transition-all duration-500 {$page.url.pathname === '/auth/login' || $page.url.pathname === '/login' ? 'w-full' : 'w-0'}"></span>
        </button>
        
        <!-- Language Switcher - after Login -->
        <GoogleTranslate />
      {/if}
    </div>

    <!-- Right side actions -->
    <div class="hidden lg:flex items-center gap-3 z-10 flex-shrink-0">
      {#if !user}
        <!-- Login/Signup Users Section -->
      {/if}

      {#if user}
        <!-- Notifications -->
        <div class="relative">
          <button 
            on:click={toggleNotificationDropdown}
            class="p-1.5 md:p-2 rounded-full hover:bg-neutral-800/50 relative transition-all duration-300 text-neutral-200"
            aria-label="Notifications"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {#if notificationState.unreadCount > 0}
              <span class="absolute -top-1 -right-1 bg-lime-500 text-white text-xs rounded-full h-4 w-4 md:h-5 md:w-5 flex items-center justify-center text-[10px] md:text-xs">
                {notificationState.unreadCount}
              </span>
            {/if}
          </button>
          
          {#if showNotificationDropdown}
            <div class="absolute top-12 right-0 bg-white rounded-xl shadow-lg w-96 z-50 border border-gray-100">
              <!-- Header with Tabs -->
              <div class="border-b border-gray-200 p-4 pb-0">
                <div class="flex justify-between items-center mb-3">
                  <div>
                    <h3 class="font-medium text-black">
                      {isAdmin ? 'Admin' : isVendor ? 'Vendor' : 'User'} Notifications
                    </h3>
                    {#if isVendor && $currentEvent}
                      <p class="text-xs text-gray-500 mt-1">
                        🎯 Event: {$currentEvent.title}
                      </p>
                    {/if}
                  </div>
                  <button 
                    on:click={closeNotificationDropdown}
                    class="text-gray-400 hover:text-gray-600 p-1"
                    aria-label="Close notifications"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
                
                <!-- Tab Navigation -->
                <div class="flex space-x-1 mb-3">
                  <button 
                    on:click={() => showNotificationHistory = false}
                    class="px-3 py-2 text-sm font-medium rounded-lg transition-colors {!showNotificationHistory ? 'bg-lime-100 text-lime-700' : 'text-gray-500 hover:text-gray-700'}"
                  >
                    Current ({notificationState.unreadCount})
                  </button>
                  <button 
                    on:click={toggleNotificationHistory}
                    class="px-3 py-2 text-sm font-medium rounded-lg transition-colors {showNotificationHistory ? 'bg-lime-100 text-lime-700' : 'text-gray-500 hover:text-gray-700'}"
                  >
                    History ({notificationState.history.length})
                  </button>
                </div>
              </div>

              <!-- Tab Content -->
              <div class="p-4">
                {#if !showNotificationHistory}
                  <!-- Current Notifications -->
                  <div class="flex justify-between gap-2 mb-3">
                    <button on:click={markAllAsRead} class="text-xs bg-gray-100 hover:bg-gray-200 px-3 py-1 rounded-full transition-colors duration-300">
                      Mark All Read
                    </button>
                    <button on:click={() => { clearAllNotifications(); clearAllAnnouncements(); }} class="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded-full transition-colors duration-300">
                      Clear All
                    </button>
                  </div>

                  <!-- Content Area for Current Tab -->
                  <div class="max-h-72 overflow-y-auto space-y-2">
                    <!-- Announcements Section -->
                    {#if notificationState.announcements.length > 0}
                      <div class="mb-4">
                        <div class="flex justify-between items-center mb-2">
                          <h4 class="font-medium text-sm text-gray-700">
                            📢 Announcements 
                            {#if notificationState.announcements.filter(a => a.unread).length > 0}
                              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-lime-100 text-lime-800 ml-2">
                                {notificationState.announcements.filter(a => a.unread).length} unread
                              </span>
                            {/if}
                          </h4>
                          <button on:click={clearAllAnnouncements} class="text-xs text-red-500 hover:text-red-700">Clear</button>
                        </div>
                        {#each notificationState.announcements as announcement}
                          <div 
                            class="text-sm p-3 rounded-lg transition-all duration-200 hover:bg-gray-50 cursor-pointer mb-2 {announcement.unread ? 'bg-blue-50 border-l-4 border-blue-500' : 'bg-gray-50 border-l-4 border-gray-300 opacity-70'}"
                            on:click={() => markAnnouncementAsRead(announcement.id)}
                            on:keydown={(e) => e.key === 'Enter' && markAnnouncementAsRead(announcement.id)}
                            role="button"
                            tabindex="0"
                            aria-label="Mark announcement as read"
                          >
                            <div class="flex items-start gap-2">
                              <span class="text-base">{announcement.isUrgent ? '🚨' : '📢'}</span>
                              <div class="flex-1">
                                <div class="flex items-center gap-2">
                                  <p class="text-gray-800 font-medium flex-1">
                                    {announcement.isUrgent ? 'URGENT: ' : ''}{announcement.title || 'Announcement'}
                                  </p>
                                  {#if announcement.unread}
                                    <span class="w-2 h-2 bg-blue-500 rounded-full flex-shrink-0" aria-label="Unread"></span>
                                  {:else}
                                    <span class="text-xs text-gray-500 flex-shrink-0">✓</span>
                                  {/if}
                                </div>
                                <p class="text-gray-700 text-xs leading-relaxed {!announcement.unread ? 'text-gray-500' : ''}">{announcement.message}</p>
                                <span class="text-xs text-gray-400 mt-1 block">{announcement.time}</span>
                              </div>
                            </div>
                          </div>
                        {/each}
                        
                        <!-- All announcements read message -->
                        {#if notificationState.announcements.length > 0 && notificationState.announcements.filter(a => a.unread).length === 0}
                          <div class="text-xs text-center text-green-600 bg-green-50 p-2 rounded-lg mt-2">
                            ✅ All announcements read
                          </div>
                        {/if}
                      </div>
                    {/if}
                    
                    <!-- Regular Notifications Section -->
                    {#if isVendor && notificationState.notifications.length > 0}
                      <div class="mb-4">
                        <div class="flex justify-between items-center mb-2">
                          <h4 class="font-medium text-sm text-gray-700">🔔 Order Notifications</h4>
                          <button on:click={clearAllNotifications} class="text-xs text-red-500 hover:text-red-700">Clear</button>
                        </div>
                        {#each notificationState.notifications as notification}
                          <div class="text-sm p-3 rounded-lg transition-all duration-200 hover:bg-gray-50 {notification.unread ? 'bg-yellow-50 border-l-2 border-yellow-400' : 'border-l-2 border-transparent'} mb-2">
                            <div class="flex items-start gap-2">
                              <span class="text-base">🛍️</span>
                              <div class="flex-1">
                                <p class="text-gray-800 text-xs leading-relaxed">{notification.message}</p>
                                <span class="text-xs text-gray-400 mt-1 block">{notification.time}</span>
                              </div>
                            </div>
                          </div>
                        {/each}
                      </div>
                    {/if}
                    
                    {#if notificationState.notifications.length === 0 && notificationState.announcements.length === 0}
                      <div class="text-sm p-4 text-gray-500 text-center">
                        <div class="mb-2">🔕</div>
                        <p>No current notifications</p>
                      </div>
                    {/if}
                  </div>
                {:else}
                  <!-- History Tab Content -->
                  <div class="flex justify-between gap-2 mb-3">
                    <p class="text-xs text-gray-600">Previously cleared notifications</p>
                    <button 
                      on:click={() => notificationService.clearHistory()} 
                      class="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded-full transition-colors duration-300"
                    >
                      Clear History
                    </button>
                  </div>

                  <!-- History Content -->
                  <div class="max-h-72 overflow-y-auto space-y-2">
                    {#if notificationState.loadingHistory}
                      <div class="text-center py-8">
                        <div class="inline-block w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                        <p class="text-sm text-gray-500">Loading history...</p>
                      </div>
                    {:else if notificationState.history.length > 0}
                      {#each notificationState.history as historyItem}
                        <div class="text-sm p-3 rounded-lg bg-gray-50 border border-gray-200 mb-2 opacity-75">
                          <div class="flex items-start gap-2">
                            <span class="text-base">
                              {historyItem.type === 'admin_announcement' 
                                ? (historyItem.isUrgent ? '🚨' : '📢')
                                : '🛍️'}
                            </span>
                            <div class="flex-1">
                              <div class="flex justify-between items-start">
                                <p class="text-gray-700 text-xs leading-relaxed">{historyItem.message}</p>
                                <span class="text-xs text-red-400 ml-2">Cleared</span>
                              </div>
                              <div class="flex justify-between text-xs text-gray-400 mt-1">
                                <span>Received: {historyItem.time}</span>
                                {#if historyItem.clearedAt}
                                  <span>Cleared: {historyItem.clearedAt.toLocaleDateString()}</span>
                                {/if}
                              </div>
                            </div>
                          </div>
                        </div>
                      {/each}
                    {:else}
                      <div class="text-sm p-8 text-gray-500 text-center">
                        <div class="mb-2">📜</div>
                        <p>No notification history</p>
                      </div>
                    {/if}
                  </div>
                {/if}
              </div>
            </div>
          {/if}
        </div>

        <!-- Language Switcher - after notifications, before logout -->
        <GoogleTranslate />

        <button 
          on:click={handleLogout} 
          class="text-neutral-200 hover:text-lime-400 relative group transition-all duration-500 text-sm lg:text-base whitespace-nowrap"
        >
          Logout
          <span class="absolute left-0 -bottom-1 w-0 h-0.5 bg-lime-400 transition-all duration-500 group-hover:w-full"></span>
        </button>
        <ConfirmLogoutModal open={showLogoutModal} message="Are you sure you want to log out?" on:confirm={confirmLogout} on:cancel={() => showLogoutModal = false} />
        {#if loggingOut}
          <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
            <LoadingSpinner size="lg" />
            <div class="mt-6 text-lg font-medium text-gray-700 animate-pulse">Logging out...</div>
          </div>
        {/if}
      {/if}
      
      <!-- Buy Tickets CTA Button - standalone at far right -->
      {#if !user}
        <a href="/events" class="px-4 md:px-8 py-2 md:py-4 bg-lime-500 hover:bg-lime-600 text-neutral-900 text-sm md:text-base font-bold transition-all duration-300 shadow-lg hover:shadow-xl uppercase tracking-wider rounded-full whitespace-nowrap">
          Buy Tickets
        </a>
      {/if}
    </div>

    <!-- Mobile/Tablet Menu Button - Visible up to lg breakpoint -->
    <button
      class="lg:hidden z-50 relative focus:outline-none p-2 rounded-md hover:bg-neutral-800/50 transition-colors duration-300 group"
      on:click={toggleMenu}
      aria-label="Toggle menu"
      aria-expanded={menuOpen}
    >
      <div class="w-6 flex flex-col gap-1.5 items-center">
        <div class={`w-6 h-0.5 bg-white rounded-full transition-all duration-500 ease-out transform ${menuOpen ? 'rotate-45 translate-y-2' : 'group-hover:w-5'}`}></div>
        <div class={`w-6 h-0.5 bg-white rounded-full transition-all duration-500 ease-out ${menuOpen ? 'opacity-0' : 'opacity-100 group-hover:w-4'}`}></div>
        <div class={`w-6 h-0.5 bg-white rounded-full transition-all duration-500 ease-out transform ${menuOpen ? '-rotate-45 -translate-y-2' : 'group-hover:w-5'}`}></div>
      </div>
    </button>
  </div>
</nav>

<!-- Mobile Menu Overlay -->
{#if menuOpen}
  <!-- Menu content -->
  <div class="fixed z-30 bg-white shadow-xl
              lg:top-16 lg:right-4 lg:w-80 lg:rounded-xl lg:border lg:border-gray-200
              inset-0 mt-20 lg:mt-0 pt-6 lg:pt-4 pb-8 lg:pb-4 px-6 lg:px-4 lg:max-h-[calc(100vh-5rem)]
              flex flex-col">
    <div class="flex-1 overflow-y-auto">
      <!-- Menu Header -->
      <div class="mb-4 pb-4 border-b border-gray-200">
        <h2 class="text-2xl font-black text-gray-900 tracking-tight">Menu</h2>
      </div>
      
      <div class="grid gap-1">
        {#each links.filter(link => link && link.name && link.path) as link}
          <button 
            on:click={() => handleNavigation(link.path)}
            disabled={loadingNavigation}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed group {isActivePathReactive(link.path) ? 'bg-lime-50 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}"
          >
            <div class="flex items-center gap-3 relative">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 {isActivePathReactive(link.path) ? 'opacity-100 translate-x-0' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="transition-transform duration-300 group-hover:translate-x-1">{link.name}</span>
              {#if loadingNavigation && loadingPath === link.path}
                <svg class="animate-spin h-5 w-5 text-gray-600 ml-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {/if}
            </div>
          </button>
        {/each}
        
        <!-- Divider before Quick Links -->
        <div class="my-4 border-t-2 border-gray-200"></div>
        
        <!-- Quick Links Section -->
        <div class="mb-3">
          <h3 class="text-sm font-bold text-gray-500 uppercase tracking-wider px-4 mb-2">Quick Links</h3>
        </div>
        
        <!-- Buy Tickets -->
        {#if !user}
          <a 
            href="/events"
            on:click={closeMenu}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg transition-all duration-300 group text-gray-700 hover:bg-gray-50 flex items-center gap-3"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
            </svg>
            <span class="transition-transform duration-300 group-hover:translate-x-1">Buy Tickets</span>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-lime-500 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
            </svg>
          </a>
        {/if}
        
        <!-- Contact Us -->
        <button
          on:click={() => {
            closeMenu();
            if ($page.url.pathname === '/') {
              const contactSection = document.querySelector('#contact');
              if (contactSection) {
                contactSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            } else {
              goto('/#contact');
            }
          }}
          class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg transition-all duration-300 group text-gray-700 hover:bg-gray-50 flex items-center gap-3"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
          </svg>
          <span class="transition-transform duration-300 group-hover:translate-x-1">Contact Us</span>
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-lime-500 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </button>

        {#if user}
          <!-- Divider before User Actions -->
          <div class="my-4 border-t-2 border-gray-200"></div>
          
          <!-- Notifications Section -->
          <button 
            on:click={toggleNotificationDropdown}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg flex items-center justify-between transition-all duration-300 group {showNotificationDropdown ? 'bg-lime-50 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}"
          >
            <span class="flex items-center gap-3">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 {showNotificationDropdown ? 'opacity-100 translate-x-0' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="{showNotificationDropdown ? 'border-b-2 border-gray-800 pb-0.5' : ''}">Notifications</span>
              {#if notificationState.unreadCount > 0}
                <span class="bg-red-500 text-white text-xs rounded-full h-5 w-5 inline-flex items-center justify-center">{notificationState.unreadCount}</span>
              {/if}
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 transition-transform duration-300" class:rotate-180={showNotificationDropdown} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
            
            {#if showNotificationDropdown}
              <div class="mt-4 pl-2 space-y-3">
                <!-- Tab Navigation -->
                <div class="flex space-x-1 mb-3">
                  <button 
                    on:click={() => showNotificationHistory = false}
                    class="px-3 py-2 text-sm font-medium rounded-lg transition-colors {!showNotificationHistory ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:text-gray-700'}"
                  >
                    Current ({notificationState.unreadCount})
                  </button>
                  <button 
                    on:click={toggleNotificationHistory}
                    class="px-3 py-2 text-sm font-medium rounded-lg transition-colors {showNotificationHistory ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:text-gray-700'}"
                  >
                    History ({notificationState.history.length})
                  </button>
                </div>

                {#if !showNotificationHistory}
                  <!-- Current Notifications for Mobile -->
                  <div class="flex justify-between gap-2 mb-3">
                    <button on:click={markAllAsRead} class="text-xs bg-gray-100 hover:bg-gray-200 px-3 py-1 rounded-full transition-colors duration-300">
                      Mark All Read
                    </button>
                    <button on:click={() => { clearAllNotifications(); clearAllAnnouncements(); }} class="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded-full transition-colors duration-300">
                      Clear All
                    </button>
                  </div>

                  <!-- Announcements Section -->
                  {#each notificationState.announcements as announcement}
                    <div class="text-sm p-3 rounded-lg transition-all duration-200 hover:bg-gray-100 bg-blue-50 border-l-2 border-blue-500">
                      <div class="flex items-start gap-2">
                        <span class="text-base">{announcement.isUrgent ? '🚨' : '📢'}</span>
                        <div class="flex-1">
                          <p class="text-gray-800 font-medium">
                            {announcement.isUrgent ? 'URGENT: ' : ''}Announcement
                          </p>
                          <p class="text-gray-700 text-xs leading-relaxed">{announcement.message}</p>
                          <span class="text-xs text-gray-400 mt-1 block">{announcement.time}</span>
                        </div>
                      </div>
                    </div>
                  {/each}
                  
                  <!-- Regular Notifications Section -->
                  {#each notificationState.notifications as notification}
                    <div class="text-sm p-3 rounded-lg transition-all duration-200 hover:bg-gray-100 {notification.unread ? 'bg-yellow-50 border-l-2 border-yellow-400' : ''}">
                      <div class="flex items-start gap-2">
                        <span class="text-base">🛍️</span>
                        <div class="flex-1">
                          <p class="text-gray-800 text-xs leading-relaxed">{notification.message}</p>
                          <span class="text-xs text-gray-400 mt-1 block">{notification.time}</span>
                        </div>
                      </div>
                    </div>
                  {/each}
                  
                  {#if notificationState.notifications.length === 0 && notificationState.announcements.length === 0}
                    <div class="text-sm p-4 text-gray-500 text-center">
                      <div class="mb-2">🔕</div>
                      <p>No notifications</p>
                    </div>
                  {/if}
                {:else}
                  <!-- History for Mobile -->
                  <div class="flex justify-between gap-2 mb-3">
                    <p class="text-xs text-gray-600">Previously cleared notifications</p>
                    <button 
                      on:click={() => notificationService.clearHistory()} 
                      class="text-xs bg-red-100 hover:bg-red-200 text-red-700 px-3 py-1 rounded-full transition-colors duration-300"
                    >
                      Clear History
                    </button>
                  </div>

                  {#if notificationState.loadingHistory}
                    <div class="text-center py-8">
                      <div class="inline-block w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                      <p class="text-sm text-gray-500">Loading history...</p>
                    </div>
                  {:else if notificationState.history.length > 0}
                    {#each notificationState.history as historyItem}
                      <div class="text-sm p-3 rounded-lg bg-gray-50 border border-gray-200 mb-2 opacity-75">
                        <div class="flex items-start gap-2">
                          <span class="text-base">
                            {historyItem.type === 'admin_announcement' 
                              ? (historyItem.isUrgent ? '🚨' : '📢')
                              : '🛍️'}
                          </span>
                          <div class="flex-1">
                            <div class="flex justify-between items-start">
                              <p class="text-gray-700 text-xs leading-relaxed">{historyItem.message}</p>
                              <span class="text-xs text-red-400 ml-2">Cleared</span>
                            </div>
                            <div class="flex justify-between text-xs text-gray-400 mt-1">
                              <span>Received: {historyItem.time}</span>
                              {#if historyItem.clearedAt}
                                <span>Cleared: {historyItem.clearedAt.toLocaleDateString()}</span>
                              {/if}
                            </div>
                          </div>
                        </div>
                      </div>
                    {/each}
                  {:else}
                    <div class="text-sm p-8 text-gray-500 text-center">
                      <div class="mb-2">📜</div>
                      <p>No notification history</p>
                    </div>
                  {/if}
                {/if}
              </div>
            {/if}
          
          <!-- Language Switcher -->
          <button
            on:click={() => {
              showLanguageDropdown = !showLanguageDropdown;
              if (showLanguageDropdown) {
                showNotificationDropdown = false;
              }
            }}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg flex items-center justify-between transition-all duration-300 group {showLanguageDropdown ? 'bg-lime-50 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}"
          >
            <span class="flex items-center gap-3">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 {showLanguageDropdown ? 'opacity-100 translate-x-0' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="{showLanguageDropdown ? 'border-b-2 border-gray-800 pb-0.5' : ''}">Language</span>
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 transition-transform duration-300" class:rotate-180={showLanguageDropdown} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {#if showLanguageDropdown}
            <div class="mt-4 pl-2 space-y-2">
              <button
                on:click={() => changeLanguageMobile('en')}
                class="w-full text-left text-lg font-semibold px-4 py-3 rounded-lg transition-all duration-200 hover:bg-gray-100 text-gray-700"
              >
                🇬🇧 English
              </button>
              <button
                on:click={() => changeLanguageMobile('ms')}
                class="w-full text-left text-lg font-semibold px-4 py-3 rounded-lg transition-all duration-200 hover:bg-gray-100 text-gray-700"
              >
                🇲🇾 Malay
              </button>
              <button
                on:click={() => changeLanguageMobile('zh-CN')}
                class="w-full text-left text-lg font-semibold px-4 py-3 rounded-lg transition-all duration-200 hover:bg-gray-100 text-gray-700"
              >
                🇨🇳 Chinese
              </button>
            </div>
          {/if}
          
          <button 
            on:click={handleLogout} 
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg transition-all duration-300 group text-red-600 hover:bg-red-50 mt-2"
          >
            <div class="flex items-center gap-3">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-red-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="transition-transform duration-300 group-hover:translate-x-1">Logout</span>
            </div>
          </button>
          <ConfirmLogoutModal open={showLogoutModal} message="Are you sure you want to log out?" on:confirm={confirmLogout} on:cancel={() => showLogoutModal = false} />
          {#if loggingOut}
            <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
              <LoadingSpinner size="lg" />
              <div class="mt-6 text-lg font-medium text-gray-700 animate-pulse">Logging out...</div>
            </div>
          {/if}
        {:else}
          <!-- Divider before non-logged-in Quick Links -->
          <div class="my-4 border-t-2 border-gray-200"></div>
          
          <!-- Language Switcher for non-logged in users -->
          <button
            on:click={() => {
              showLanguageDropdown = !showLanguageDropdown;
            }}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg flex items-center justify-between transition-all duration-300 group {showLanguageDropdown ? 'bg-lime-50 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}"
          >
            <span class="flex items-center gap-3">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 {showLanguageDropdown ? 'opacity-100 translate-x-0' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="{showLanguageDropdown ? 'border-b-2 border-gray-800 pb-0.5' : ''}">Language</span>
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 transition-transform duration-300" class:rotate-180={showLanguageDropdown} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {#if showLanguageDropdown}
            <div class="mt-4 pl-2 space-y-2">
              <button
                on:click={() => changeLanguageMobile('en')}
                class="w-full text-left text-lg font-semibold px-4 py-3 rounded-lg transition-all duration-200 hover:bg-gray-100 text-gray-700"
              >
                🇬🇧 English
              </button>
              <button
                on:click={() => changeLanguageMobile('ms')}
                class="w-full text-left text-lg font-semibold px-4 py-3 rounded-lg transition-all duration-200 hover:bg-gray-100 text-gray-700"
              >
                🇲🇾 Malay
              </button>
              <button
                on:click={() => changeLanguageMobile('zh-CN')}
                class="w-full text-left text-lg font-semibold px-4 py-3 rounded-lg transition-all duration-200 hover:bg-gray-100 text-gray-700"
              >
                🇨🇳 Chinese
              </button>
            </div>
          {/if}
          
          <!-- Become a Vendor (mobile) -->
          <button
            on:click={async () => {
              closeMenu();
              if ($page.url.pathname === '/') {
                // Scroll to vendor section if on homepage
                const vendorSection = document.querySelector('#vendor-section');
                if (vendorSection) {
                  vendorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              } else {
                // Navigate to homepage first
                await goto('/');
                // Wait for page to load and DOM to render
                setTimeout(() => {
                  const vendorSection = document.querySelector('#vendor-section');
                  if (vendorSection) {
                    vendorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }, 300);
              }
            }}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg transition-all duration-300 group text-gray-700 hover:bg-gray-50"
          >
            <div class="flex items-center gap-3">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="transition-transform duration-300 group-hover:translate-x-1">Become a Vendor</span>
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-lime-500 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
          </button>
          
          <button 
            on:click={() => handleNavigation('/auth/login')}
            disabled={loadingNavigation}
            class="w-full text-left font-extrabold text-xl px-4 py-4 rounded-lg transition-all duration-300 group disabled:opacity-50 disabled:cursor-not-allowed mt-2 {$page.url.pathname === '/auth/login' || $page.url.pathname === '/login' ? 'bg-lime-50 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}"
          >
            <div class="flex items-center gap-3">
              <!-- Arrow indicator -->
              <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-lime-500 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 {$page.url.pathname === '/auth/login' || $page.url.pathname === '/login' ? 'opacity-100 translate-x-0' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
              </svg>
              <span class="transition-transform duration-300 group-hover:translate-x-1">Login</span>
              {#if loadingNavigation && loadingPath === '/auth/login'}
                <svg class="animate-spin h-5 w-5 text-gray-600 ml-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {/if}
            </div>
          </button>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Language Switching Loading Overlay -->
{#if switchingLanguage}
  <div class="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/95 backdrop-blur-sm">
    <div class="bg-white rounded-2xl shadow-2xl p-8 flex flex-col items-center gap-4 max-w-sm mx-4">
      <!-- Animated Globe Icon -->
      <div class="relative">
        <svg class="w-16 h-16 text-lime-500 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
        </svg>
        <div class="absolute inset-0 flex items-center justify-center">
          <div class="w-20 h-20 border-4 border-lime-500/30 border-t-lime-500 rounded-full animate-spin"></div>
        </div>
      </div>
      
      <!-- Loading Text -->
      <div class="text-center">
        <h3 class="text-xl font-bold text-gray-900 mb-2">Switching Language</h3>
        <p class="text-sm text-gray-600">Please wait...</p>
      </div>
      
      <!-- Progress Bar -->
      <div class="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
        <div class="h-full bg-gradient-to-r from-lime-400 to-lime-600 rounded-full animate-progress"></div>
      </div>
    </div>
  </div>
{/if}

<!-- More Links Drawer (Admin & Vendor) -->
{#if showAdminDrawer}
  <!-- Backdrop (visible on all breakpoints) -->
  <button
    type="button"
    class="fixed inset-0 bg-black/30 z-40"
    on:click={closeAdminDrawer}
    on:keydown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') closeAdminDrawer(); }}
    aria-label="Close panel"
  ></button>

  <!-- Drawer Panel -->
  <aside class="fixed right-0 top-0 h-full w-80 bg-white shadow-2xl z-50 transform transition-transform duration-300 translate-x-0 flex flex-col">
    <div class="px-4 py-4 border-b border-gray-200 flex items-center justify-between">
      <h3 class="text-base font-semibold text-gray-900">{isAdmin ? 'Admin Shortcuts' : 'More Options'}</h3>
      <button class="p-2 rounded-md hover:bg-gray-100" on:click={closeAdminDrawer} aria-label="Close panel">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
    <div class="flex-1 overflow-y-auto p-3">
      <div class="grid gap-1">
        {#each overflowLinks.filter(link => link && link.name && link.path) as ol}
          <button
            on:click={() => { handleNavLinkClick(ol.path); closeAdminDrawer(); }}
            class="w-full text-left px-4 py-3 rounded-lg transition-colors text-sm {isActivePathReactive(ol.path) ? 'bg-gray-100 font-semibold text-gray-900' : 'hover:bg-gray-50 text-gray-700'}"
          >
            <span>{ol.name}</span>
          </button>
        {/each}
      </div>
    </div>
  </aside>
{/if}

<style>
  :global(body) {
    padding-top: 88px;
  }
  
  /* Progress bar animation */
  @keyframes progress {
    0% {
      width: 0%;
    }
    100% {
      width: 100%;
    }
  }
  
  :global(.animate-progress) {
    animation: progress 2s ease-in-out infinite;
  }
</style>