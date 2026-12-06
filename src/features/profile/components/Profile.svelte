<script lang="ts">
  import { goto, afterNavigate, invalidate } from '$app/navigation';
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { authStore } from '$features/authentication/stores/authStore';
  import { doc, getDoc, collection, query, where, getDocs, updateDoc } from 'firebase/firestore';
  import { db, auth, logout } from '$lib/firebase';
  import { page } from '$app/stores';
  import { 
    getLoyaltyBalance,
    getClosestExpiringPoints,
    getDaysUntilExpiry,
    type LoyaltyPointsAccount
  } from '../services/loyaltyPointsService';
  import { 
    LoyaltyPointsConfigService,
    type LoyaltyPointsConfig 
  } from '$features/adminDashboard/services/loyaltyConfigService';
  import { profileUpdateStore } from '$lib/stores/profileUpdateStore';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';

  type ProfileUser = {
    uid: string;
    email?: string | null;
    photoURL?: string;
    firstName?: string;
    lastName?: string;
    birthDate?: string;
    points?: number;
    tier?: string;
    loyaltyMember?: boolean;
  };

  type FnbOrder = {
    id: string;
    amount?: number;
    billplzId?: string;
    billplzUrl?: string;
    createdAt: string;
    description?: string;
    email?: string;
    eventId: string;
    items?: { name: string; price?: number; quantity: number }[];
    name?: string;
    status?: string;
    userId: string;
    vendorId: string;
    vendorName: string;
    paymentMethod?: string;
    paymentReference?: string;
  };

  type TicketOrder = {
    id: string;
    amount?: number;
    billplzId?: string;
    billplzUrl?: string;
    createdAt: string;
    description?: string;
    email?: string;
    event: string;
    name?: string;
    status?: string;
    ticketDetails?: { name: string; price: string; quantity: number }[];
    userId: string;
  };

  let user: ProfileUser | null = null;
  let fnbOrders: FnbOrder[] = [];
  let ticketOrders: TicketOrder[] = [];
  let loading = true;
  let error: string | null = null;
  let userIdFromUrl = '';
  let loyaltyAccount: LoyaltyPointsAccount | null = null;
  let expiringPoints = 0;
  let expiryDate: Date | null = null;
  let daysUntilExpiry = -1;
  let isNavigating = false;
  let isBoostPointsLoading = false;
  let isPromocodesLoading = false;
  let isSettingsLoading = false;
  let isSupportLoading = false;
  let isTicketsLoading = false;
  let isFnbLoading = false;
  let isBrowseEventsLoading = false;
  let isOrderNowLoading = false;
  
  // Track when we're on the profile page to trigger reload
  let lastPathname = '';
  let isInitialLoad = true;
  
  // Subscribe to page store to get current URL
  $: {
    // Extract userId from URL if path starts with /user-dashboard/
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    }
  }
  
  // Reactive statement to watch for profile updates from the store
  $: {
    const update = $profileUpdateStore;
    console.log('[Profile] Reactive check for store update:', update, 'user exists:', !!user);
    
    if (update && user) {
      console.log('[Profile] Applying update from reactive store check:', update);
      user = {
        ...user,
        firstName: update.firstName || user.firstName,
        lastName: update.lastName || user.lastName,
        email: update.email || user.email,
        photoURL: update.photoURL || user.photoURL
      };
      console.log('[Profile] User updated from reactive store:', user);
      
      // Clear the store after applying
      setTimeout(() => profileUpdateStore.clear(), 100);
    }
  }
  
  // Reactive statement to check for updates whenever the URL changes
  $: {
    const currentPath = $page.url.pathname;
    console.log('[Profile] Reactive check - current path:', currentPath);
    
    // Only check if we're on the profile page (not settings)
    if (currentPath.endsWith('/profile') && !currentPath.includes('/settings')) {
      const profileUpdatedStr = sessionStorage.getItem('profileUpdated');
      if (profileUpdatedStr && user) {
        console.log('[Profile] Found updated profile in reactive statement');
        sessionStorage.removeItem('profileUpdated');
        
        try {
          const updatedData = JSON.parse(profileUpdatedStr);
          console.log('[Profile] Applying reactive update:', updatedData);
          
          user = {
            ...user,
            firstName: updatedData.firstName || user.firstName,
            lastName: updatedData.lastName || user.lastName,
            email: updatedData.email || user.email,
            photoURL: updatedData.photoURL || user.photoURL
          };
          console.log('[Profile] User updated reactively:', user);
        } catch (err) {
          console.error('[Profile] Failed to parse updated profile:', err);
        }
      }
    }
  }
  
  // Reactive statement to reload data when returning to profile page
  $: if ($page.url.pathname.endsWith('/profile') && lastPathname !== $page.url.pathname) {
    console.log('[Profile] Pathname changed to:', $page.url.pathname, 'from:', lastPathname);
    lastPathname = $page.url.pathname;
    
    // Skip reload on initial mount (onMount will handle it)
    if (!isInitialLoad) {
      console.log('[Profile] Reloading profile data due to navigation');
      
      // Check for updated data immediately
      const profileUpdatedStr = sessionStorage.getItem('profileUpdated');
      if (profileUpdatedStr) {
        console.log('[Profile] Found updated profile in reactive statement');
        sessionStorage.removeItem('profileUpdated');
        
        try {
          const updatedData = JSON.parse(profileUpdatedStr);
          console.log('[Profile] Applying reactive update:', updatedData);
          
          if (user) {
            user = {
              ...user,
              firstName: updatedData.firstName || user.firstName,
              lastName: updatedData.lastName || user.lastName,
              email: updatedData.email || user.email,
              photoURL: updatedData.photoURL || user.photoURL
            };
            console.log('[Profile] User updated reactively:', user);
          }
        } catch (err) {
          console.error('[Profile] Failed to parse updated profile data:', err);
        }
      } else {
        loadProfileData();
      }
    }
  }

  // Function to load profile data (extracted for reuse)
  async function loadProfileData() {
    const store = $authStore;
    
    if (!store.isAuthenticated || !store.user?.uid) {
      await goto('/auth/login');
      return;
    }

    // Check both sessionStorage and the profile update store
    const profileUpdatedStr = sessionStorage.getItem('profileUpdated');
    const storeUpdate = $profileUpdateStore;
    
    let updatedData: any = null;
    
    if (profileUpdatedStr) {
      console.log('[Profile] Found updated profile data in sessionStorage');
      sessionStorage.removeItem('profileUpdated');
      
      try {
        updatedData = JSON.parse(profileUpdatedStr);
        console.log('[Profile] Parsed updated data:', updatedData);
      } catch (err) {
        console.error('[Profile] Failed to parse updated profile data:', err);
      }
    } else if (storeUpdate) {
      console.log('[Profile] Found updated profile data in store');
      updatedData = storeUpdate;
      profileUpdateStore.clear();
    }

    try {
      loading = true;
      const userDoc = await getDoc(doc(db, 'users', store.user.uid));
      
      if (!userDoc.exists()) {
        throw new Error('User document not found');
      }

      const userData = userDoc.data();
      
      user = {
        uid: store.user.uid,
        email: store.user.email ?? userData.email,
        ...userData
      };
      
      // Apply updated data if we have it (override Firestore data)
      if (updatedData) {
        console.log('[Profile] Applying updated data over Firestore data');
        user = {
          ...user,
          firstName: updatedData.firstName || user.firstName,
          lastName: updatedData.lastName || user.lastName,
          email: updatedData.email || user.email,
          photoURL: updatedData.photoURL || user.photoURL
        };
        console.log('[Profile] Final user data after applying updates:', user);
      }

      // Extract userId from URL
      const url = window.location.href;
      const userIdMatch = url.match(/user-dashboard\/([a-zA-Z0-9]+)\/profile/);
      const urlUserId = userIdMatch ? userIdMatch[1] : null;

      if (!urlUserId) {
        throw new Error('Could not extract user ID from URL');
      }

      // Fetch F&B orders from Firestore
      const fnbOrdersQuery = query(
        collection(db, 'fnbpayment'),
        where('userId', '==', urlUserId)
      );
      const fnbOrdersSnapshot = await getDocs(fnbOrdersQuery);
      fnbOrders = fnbOrdersSnapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        } as FnbOrder))
        .sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        })
        .slice(0, 3);

      // Fetch Ticket orders from Firestore
      const ticketOrdersQuery = query(
        collection(db, 'payments'),
        where('userId', '==', urlUserId)
      );
      const ticketOrdersSnapshot = await getDocs(ticketOrdersQuery);
      ticketOrders = ticketOrdersSnapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        } as TicketOrder))
        .sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        })
        .slice(0, 3);

      // Fetch loyalty points if user is a loyalty member
      if (userData.loyaltyMember) {
        loyaltyAccount = await getLoyaltyBalance(urlUserId);
        const closestExpiringPointsData = await getClosestExpiringPoints(urlUserId);
        expiringPoints = closestExpiringPointsData?.expiringPoints || 0;
        expiryDate = closestExpiringPointsData?.expiryDate || null;
        daysUntilExpiry = closestExpiringPointsData?.daysUntilExpiry || -1;
        loyaltyConfig = await LoyaltyPointsConfigService.getConfig();
      }
      
      // Force Svelte to detect changes by reassigning objects
      user = { ...user };
      fnbOrders = [...fnbOrders];
      ticketOrders = [...ticketOrders];
      
      console.log('[Profile] Data loaded successfully:', { user, fnbOrders: fnbOrders.length, ticketOrders: ticketOrders.length });
    } catch (err) {
      console.error('Error loading profile:', err);
      error = err instanceof Error ? err.message : 'Failed to load profile';
      await logout();
      await goto('/auth/login');
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    console.log('[Profile] Component mounted');
    lastPathname = $page.url.pathname;
    
    let pollInterval: ReturnType<typeof setInterval> | null = null;
  
    const unsubscribe = authStore.subscribe(async (store) => {
      console.log('[Profile] Auth store update:', store);
      
      // Check for sessionStorage updates before loading from Firestore
      const profileUpdatedStr = sessionStorage.getItem('profileUpdated');
      if (profileUpdatedStr && !isInitialLoad) {
        console.log('[Profile] Found updated profile in authStore subscription');
        sessionStorage.removeItem('profileUpdated');
        
        try {
          const updatedData = JSON.parse(profileUpdatedStr);
          console.log('[Profile] Will apply updates after loading:', updatedData);
          
          await loadProfileData();
          
          if (user) {
            user = {
              ...user,
              firstName: updatedData.firstName || user.firstName,
              lastName: updatedData.lastName || user.lastName,
              email: updatedData.email || user.email,
              photoURL: updatedData.photoURL || user.photoURL
            };
            console.log('[Profile] Applied updates in authStore subscription:', user);
          }
        } catch (err) {
          console.error('[Profile] Failed to apply updates:', err);
          await loadProfileData();
        }
      } else {
        await loadProfileData();
      }
      
      isInitialLoad = false;
    });
    
    // Poll for profile updates every 200ms
    console.log('[Profile] Starting polling for updates');
    pollInterval = setInterval(() => {
      const update = get(profileUpdateStore);
      if (update) {
        console.log('[Profile] Polling detected update:', update, 'user exists:', !!user);
        if (user) {
          user = {
            ...user,
            firstName: update.firstName || user.firstName,
            lastName: update.lastName || user.lastName,
            email: update.email || user.email,
            photoURL: update.photoURL || user.photoURL
          };
          console.log('[Profile] User updated via polling:', user);
          profileUpdateStore.clear();
        }
      }
    }, 200);
  
    return () => {
      console.log('[Profile] Component unmounting, clearing interval');
      unsubscribe();
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  });

  // Reload profile data after navigation (e.g., coming back from settings)
  afterNavigate(() => {
    console.log('[Profile] afterNavigate triggered, pathname:', $page.url.pathname);
    
    // Always check sessionStorage first on navigation
    const profileUpdatedStr = sessionStorage.getItem('profileUpdated');
    if (profileUpdatedStr) {
      console.log('[Profile] Found updated profile in afterNavigate');
      sessionStorage.removeItem('profileUpdated');
      
      try {
        const updatedData = JSON.parse(profileUpdatedStr);
        console.log('[Profile] Parsed updated data in afterNavigate:', updatedData);
        
        // Reload data first to ensure we have the user object
        loadProfileData().then(() => {
          console.log('[Profile] Data loaded, now applying sessionStorage updates');
          if (user) {
            user = {
              ...user,
              firstName: updatedData.firstName || user.firstName,
              lastName: updatedData.lastName || user.lastName,
              email: updatedData.email || user.email,
              photoURL: updatedData.photoURL || user.photoURL
            };
            console.log('[Profile] User updated in afterNavigate:', user);
          }
        });
        return;
      } catch (err) {
        console.error('[Profile] Failed to parse updated profile data:', err);
      }
    }
    
    console.log('[Profile] No sessionStorage update found, loading profile data normally');
    loadProfileData();
  });

  // Loyalty configuration for dynamic tier calculation
  let loyaltyConfig: LoyaltyPointsConfig | null = null;

  // Function to determine tier based on points and configuration
  function getTierInfo(points: number) {
    if (!loyaltyConfig) {
      // Fallback to hardcoded values if config not loaded
      if (points >= 10000) return { tier: "Platinum", nextTier: null, pointsToNextTier: 0 };
      if (points >= 5000) return { tier: "Gold", nextTier: "Platinum", pointsToNextTier: 10000 - points };
      if (points >= 1000) return { tier: "Silver", nextTier: "Gold", pointsToNextTier: 5000 - points };
      return { tier: "Bronze", nextTier: "Silver", pointsToNextTier: 1000 - points };
    }

    const currentTier = LoyaltyPointsConfigService.getUserTier(points, loyaltyConfig);
    const nextTier = LoyaltyPointsConfigService.getNextTier(currentTier, loyaltyConfig);
    const pointsToNextTier = LoyaltyPointsConfigService.getPointsToNextTier(currentTier, points, loyaltyConfig);

    return {
      tier: LoyaltyPointsConfigService.getTierDisplayName(currentTier),
      nextTier,
      pointsToNextTier
    };
  }

  function getNextTier(currentTier: string): string {
    return loyaltyConfig 
      ? LoyaltyPointsConfigService.getNextTier(currentTier, loyaltyConfig)
      : 'Silver'; // fallback
  }

  function getPointsNeeded(tier: string): number {
    if (!loyaltyConfig) {
      // Fallback values
      switch (tier?.toLowerCase()) {
        case 'bronze': return 1000;
        case 'silver': return 5000;
        case 'gold': return 10000;
        case 'platinum': return 0;
        default: return 1000;
      }
    }
    
    switch (tier?.toLowerCase()) {
      case 'bronze': return loyaltyConfig.silverThreshold;
      case 'silver': return loyaltyConfig.goldThreshold;
      case 'gold': return loyaltyConfig.platinumThreshold;
      case 'platinum': return 0;
      default: return loyaltyConfig.silverThreshold;
    }
  }

  function getTierDisplayName(tier: string): string {
    return LoyaltyPointsConfigService.getTierDisplayName(tier);
  }

  function getPointsToNextTier(currentTier: string, currentPoints: number): number {
    return loyaltyConfig 
      ? LoyaltyPointsConfigService.getPointsToNextTier(currentTier, currentPoints, loyaltyConfig)
      : Math.max(0, 1000 - currentPoints); // fallback
  }

  function formatExpiryDate(date: Date): string {
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${day}/${month}`;
  }

  // Add these helper functions for order display
  function getOrderDisplayId(order: FnbOrder): string {
    return order.id.slice(0, 8).toUpperCase(); // Use first 8 characters of Firestore ID
  }

  function getOrderType(order: FnbOrder): string {
    if (order.paymentMethod === 'cash') return 'Cash Order';
    if (order.paymentMethod === 'Spay') return 'Spay Order';
    if (order.paymentMethod === 'BillPlz') return 'Card Order';
    return 'Order';
  }

  // Navigation helper - keeping for backward compatibility but not used
  // async function navigate(path: string) {
  //   try {
  //     isNavigating = true;
  //     await goto(path);
  //   } finally {
  //     isNavigating = false;
  //   }
  // }

  // Status mapping functions
  function getTicketStatusDisplay(status?: string): string {
    const statusMap: { [key: string]: string } = {
      'paid': 'Paid',
      'completed': 'Completed',
      'pending': 'Upcoming',
      'cancelled': 'Cancelled',
      'used': 'Used',
      'upcoming': 'Upcoming'
    };
    if (!status) return 'Unknown';
    return statusMap[status] || status.charAt(0).toUpperCase() + status.slice(1);
  }

  function getTicketStatusClass(status?: string): string {
    const statusClassMap: { [key: string]: string } = {
      'paid': 'bg-yellow-100 text-yellow-800',
      'pending': 'bg-blue-100 text-blue-800',
      'upcoming': 'bg-blue-100 text-blue-800',
      'completed': 'bg-lime-100 text-lime-800',
      'cancelled': 'bg-red-100 text-red-800',
      'used': 'bg-gray-100 text-gray-800'
    };
    if (!status) return 'bg-gray-100 text-gray-800';
    return statusClassMap[status] || 'bg-gray-100 text-gray-800';
  }

  function getFnbStatusDisplay(status?: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': 'Preparing',
      'completed': 'Completed',
      'cancelled': 'Cancelled',
      'preparing': 'Preparing',
      'ready': 'Ready for Pickup',
      'served': 'Served'
    };
    if (!status) return 'Unknown';
    return statusMap[status] || status.charAt(0).toUpperCase() + status.slice(1);
  }

  function getFnbStatusClass(status?: string): string {
    const statusClassMap: { [key: string]: string } = {
      'pending': 'bg-yellow-100 text-yellow-800',
      'preparing': 'bg-yellow-100 text-yellow-800',
      'completed': 'bg-lime-100 text-lime-800',
      'cancelled': 'bg-red-100 text-red-800',
      'ready': 'bg-blue-100 text-blue-800',
      'served': 'bg-lime-100 text-lime-800'
    };
    if (!status) return 'bg-gray-100 text-gray-800';
    return statusClassMap[status] || 'bg-gray-100 text-gray-800';
  }

  // Use actual tier from loyalty account, fallback to calculated tier
  $: currentPoints = loyaltyAccount?.totalPoints || 0;
  $: actualTier = loyaltyAccount?.tier;
  $: tierInfo = getTierInfo(currentPoints);
  $: currentTierName = actualTier ? getTierDisplayName(actualTier) : tierInfo.tier;
  $: nextTier = actualTier && loyaltyConfig ? getNextTier(actualTier) : tierInfo.nextTier;
  $: pointsNeeded = actualTier && loyaltyConfig ? getPointsToNextTier(actualTier, currentPoints) : tierInfo.pointsToNextTier;
  
  // Calculate progress to next tier
  $: progress = pointsNeeded > 0 && currentPoints > 0
    ? Math.min((currentPoints / (currentPoints + pointsNeeded)) * 100, 100)
    : 0;

  // Add this helper function to generate paths with userId
  function getDashboardPath(path: string): string {
    return `/user-dashboard/${user?.uid || ''}${path}`;
  }

  // Function to get F&B menu URL - removed hardcoded eventId
  function getFnbMenuUrl(): string {
    // We'll need to determine the appropriate event ID dynamically
    // For now, redirect to events list where user can choose an event
    return `/user-dashboard/${userIdFromUrl}/events`;
  }
</script>

{#if loading}
  <div class="min-h-screen bg-gray-50 flex items-center justify-center pt-20">
    <LoadingSpinner size="lg" />
  </div>
{:else if error}
  <div class="min-h-screen bg-gray-50 flex items-center justify-center">
    <div class="text-center">
      <p class="text-red-500">{error}</p>
      <button 
        on:click={async () => {
          try {
            isNavigating = true;
            await goto('/');
          } finally {
            isNavigating = false;
          }
        }}
        disabled={isNavigating}
        class="mt-4 text-blue-600 disabled:opacity-50"
      >
        {#if isNavigating}
          <svg class="animate-spin h-4 w-4 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span class="ml-1">Loading...</span>
        {:else}
          Go to Home
        {/if}
      </button>
    </div>
  </div>
{:else if user}
  <div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
    <!-- Header with Back Button -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex items-center relative">
        <button 
          on:click={async () => {
            try {
              isNavigating = true;
              await goto(getDashboardPath(''));
            } finally {
              isNavigating = false;
            }
          }}
          disabled={isNavigating}
          class="inline-flex items-center justify-center bg-neutral-100 hover:bg-lime-500 hover:text-white transition-all duration-300 w-10 h-10 disabled:opacity-50 disabled:cursor-not-allowed group flex-shrink-0 p-2 -ml-2 rounded-full"
          aria-label="Go back to home"
        >
          {#if isNavigating}
            <svg class="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        <h1 class="text-3xl md:text-4xl font-black text-neutral-900 absolute left-1/2 transform -translate-x-1/2">Profile</h1>
        <div></div>
      </div>
    </div>

    <!-- Profile Header -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mb-6">
      <div class="flex items-center space-x-4">
        <div class="relative">
          <img 
            src={user.photoURL || 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/defaults%2Fprofile%2Fdefault-profile-picture.jpg?alt=media&token=c277470b-db11-4282-9ae1-32b72cd49e33'} 
            alt={`Profile photo of ${user.firstName || 'user'}`}
            class="w-20 h-20 rounded-full object-cover border border-gray-200"
            on:error={(e) => {
              const img = e.target as HTMLImageElement | null;
              if (img) {
                img.src = 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/defaults%2Fprofile%2Fdefault-profile-picture.jpg?alt=media&token=c277470b-db11-4282-9ae1-32b72cd49e33';
              }
            }}
          />
        </div>
        <div>
          <h1 class="text-xl font-bold text-gray-900">
            {user.firstName} {user.lastName}
          </h1>
          <p class="text-gray-500 text-sm">{user.email}</p>
          {#if user.birthDate}
            <p class="text-gray-500 text-xs mt-1">
              Born {new Date(user.birthDate).toLocaleDateString()}
            </p>
          {/if}
        </div>
      </div>
    </div>

    <!-- Loyalty Tier Widget -->
    {#if user?.loyaltyMember || loyaltyAccount}
      <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mb-6">
      <div class="bg-white rounded-xl p-6 shadow-sm">
        <div class="flex justify-between items-center mb-4">
          <h2 class="font-semibold text-gray-900">Loyalty Status</h2>
          <span class="text-xs font-medium {currentTierName === 'Bronze' ? 'bg-amber-100 text-amber-800' : 
                                            currentTierName === 'Silver' ? 'bg-gray-100 text-gray-800' : 
                                            'bg-yellow-100 text-yellow-800'} px-2 py-1 rounded-full">
            {currentTierName} Tier
          </span>
        </div>
        
        <div class="mb-3">
          <div class="flex justify-between text-xs text-gray-500 mb-1">
            <span>{currentPoints} pts</span>
            <span>{pointsNeeded.toLocaleString()} pts for {nextTier}</span>
          </div>
          <div class="w-full bg-gray-100 rounded-full h-2">
            <div 
              class="{currentTierName === 'Bronze' ? 'bg-amber-500' : 
                      currentTierName === 'Silver' ? 'bg-gray-500' : 
                      'bg-yellow-500'} h-2 rounded-full" 
              style="width: {progress}%"
            ></div>
          </div>
        </div>
        
        <!-- Points Expiry Warning -->
        {#if expiringPoints > 0 && daysUntilExpiry >= 0}
          <div class="mb-3 p-2 bg-amber-50 border border-amber-200 rounded-lg">
            <div class="flex items-center text-amber-800">
              <svg class="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
              <span class="text-xs font-medium">
                {#if daysUntilExpiry === 0}
                  {expiringPoints} pts expire today
                {:else if daysUntilExpiry === 1}
                  {expiringPoints} pts expire tomorrow
                {:else if expiryDate}
                  {expiringPoints} pts expire {formatExpiryDate(expiryDate)}
                {:else}
                  {expiringPoints} pts expire in {daysUntilExpiry}d
                {/if}
              </span>
            </div>
          </div>
        {/if}
        
        <div class="flex flex-col gap-3">
          <button 
            on:click={async () => {
              try {
                isBoostPointsLoading = true;
                await goto(getDashboardPath('/profile/loyalty'));
              } finally {
                isBoostPointsLoading = false;
              }
            }}
            disabled={isBoostPointsLoading}
            class="w-full py-3 bg-gray-900 text-white rounded-lg font-medium text-sm hover:bg-gray-800 transition-colors disabled:opacity-50 flex items-center justify-center"
          >
            {#if isBoostPointsLoading}
              <svg class="animate-spin h-4 w-4 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Loading...
            {:else}
              Boost Your Points
            {/if}
          </button>
          <button 
            on:click={async () => {
              try {
                isPromocodesLoading = true;
                await goto(getDashboardPath('/profile/promocodes'));
              } finally {
                isPromocodesLoading = false;
              }
            }}
            disabled={isPromocodesLoading}
            class="w-full py-3 bg-white text-gray-900 border border-gray-300 rounded-lg font-medium text-sm hover:bg-gray-50 transition-colors disabled:opacity-50 flex items-center justify-center"
          >
            {#if isPromocodesLoading}
              <svg class="animate-spin h-4 w-4 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Loading...
            {:else}
              View Promocodes
            {/if}
          </button>
        </div>
      </div>
      </div>
    {/if}
  
    <!-- Quick Actions -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mb-6">
    <div class="grid grid-cols-2 gap-3">
      <button 
        on:click={async () => {
          try {
            isSettingsLoading = true;
            await goto(getDashboardPath('/profile/settings'));
          } finally {
            isSettingsLoading = false;
          }
        }}
        disabled={isSettingsLoading}
        class="bg-white p-4 rounded-xl shadow-sm hover:bg-gray-50 transition-colors flex flex-col items-center disabled:opacity-50"
      >
        <div class="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center mb-2">
          {#if isSettingsLoading}
            <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          {/if}
        </div>
        <span class="text-sm font-medium text-gray-700">Settings</span>
      </button>
      
      <button 
        on:click={async () => {
          try {
            isSupportLoading = true;
            await goto(getDashboardPath('/support/contact'));
          } finally {
            isSupportLoading = false;
          }
        }}
        disabled={isSupportLoading}
        class="bg-white p-4 rounded-xl shadow-sm hover:bg-gray-50 transition-colors flex flex-col items-center disabled:opacity-50"
      >
        <div class="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center mb-2">
          {#if isSupportLoading}
            <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
          {/if}
        </div>
        <span class="text-sm font-medium text-gray-700">Support</span>
      </button>
    </div>
    </div>

    <!-- My Tickets Section -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mb-6">
    <div class="bg-white rounded-xl p-6 shadow-sm">
      <div class="flex justify-between items-center mb-4">
        <h2 class="font-semibold text-gray-900">My Tickets</h2>
        <button 
          on:click={async () => {
            try {
              isTicketsLoading = true;
              await goto(getDashboardPath('/profile/orders/tickets'));
            } finally {
              isTicketsLoading = false;
            }
          }}
          disabled={isTicketsLoading}
          class="text-sm text-lime-500 font-medium disabled:opacity-50 flex items-center gap-1"
        >
          {#if isTicketsLoading}
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          <span>View All</span>
        </button>
      </div>
      
      {#if ticketOrders.length === 0}
        <div class="text-center py-6">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
          </svg>
          <p class="text-gray-500 mt-2">No ticket purchases yet</p>
          <button 
            on:click={async () => {
              try {
                isBrowseEventsLoading = true;
                await goto(getDashboardPath('/events'));
              } finally {
                isBrowseEventsLoading = false;
              }
            }}
            disabled={isBrowseEventsLoading}
            class="mt-4 text-sm text-lime-500 font-medium disabled:opacity-50"
          >
            Browse Events
          </button>
        </div>
      {:else}
        {#each ticketOrders as order}
          <div class="border-b border-gray-100 py-4 last:border-b-0">
            <div class="flex justify-between items-center mb-2">
              <div>
                <p class="text-sm font-medium text-gray-900">{order.event}</p>
                <p class="text-xs text-gray-500">
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'Unknown date'} • Order #{order.billplzId ? order.billplzId.slice(0, 8) : 'N/A'}
                </p>
              </div>
              <span class="text-xs font-medium px-2 py-1 rounded-full 
                {(order.status || 'unknown') === 'completed' ? 'bg-lime-100 text-lime-800' : 
                 (order.status || 'unknown') === 'pending' ? 'bg-yellow-100 text-yellow-800' : 
                 'bg-red-100 text-red-800'}">
                {(order.status || 'Unknown').charAt(0).toUpperCase() + (order.status || 'Unknown').slice(1)}
              </span>
            </div>
            <div class="text-sm text-gray-700">
              {#if order.ticketDetails && Array.isArray(order.ticketDetails)}
                {#each order.ticketDetails as ticket}
                  <p>{ticket.quantity}x {ticket.name} - {ticket.price}</p>
                {/each}
              {/if}
            </div>
            <p class="text-sm font-medium text-gray-900 mt-2">
              Total: RM {order.amount ? order.amount.toFixed(2) : '0.00'}
            </p>
            {#if order.billplzUrl}
              <a 
                href={order.billplzUrl} 
                target="_blank" 
                class="text-xs text-blue-600 hover:underline mt-2 inline-block"
              >
                View Receipt
              </a>
            {/if}
          </div>
        {/each}
      {/if}
    </div>
    </div>

    <!-- F&B Orders Section -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mb-8">
    <div class="bg-white rounded-xl p-6 shadow-sm">
      <div class="flex justify-between items-center mb-4">
        <h2 class="font-semibold text-gray-900">F&B Orders</h2>
        <button 
          on:click={async () => {
            try {
              isFnbLoading = true;
              await goto(getDashboardPath('/profile/orders/fnb'));
            } finally {
              isFnbLoading = false;
            }
          }}
          disabled={isFnbLoading}
          class="text-sm text-lime-500 font-medium disabled:opacity-50 flex items-center gap-1"
        >
          {#if isFnbLoading}
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          <span>View All</span>
        </button>
      </div>
      
      {#if fnbOrders.length === 0}
        <div class="text-center py-6">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          <p class="text-gray-500 mt-2">No recent orders</p>
          <button 
            on:click={async () => {
              try {
                isOrderNowLoading = true;
                await goto(getFnbMenuUrl());
              } finally {
                isOrderNowLoading = false;
              }
            }}
            disabled={isOrderNowLoading}
            class="mt-4 text-sm text-lime-500 font-medium disabled:opacity-50"
          >
            Order Now
          </button>
        </div>
      {:else}
        {#each fnbOrders as order}
          <div class="border-b border-gray-100 py-4 last:border-b-0">
            <div class="flex justify-between items-center mb-2">
              <div>
                <p class="text-sm font-medium text-gray-900">
                  {getOrderType(order)} 
                  #{order.id}
                </p>
                <p class="text-xs text-gray-500">
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'Unknown date'} • {order.vendorName || 'Unknown vendor'}
                </p>
              </div>
              <span class="text-xs font-medium px-2 py-1 rounded-full 
                {(order.status || 'unknown') === 'completed' ? 'bg-lime-100 text-lime-800' : 
                (order.status || 'unknown') === 'pending' ? 'bg-yellow-100 text-yellow-800' : 
                'bg-red-100 text-red-800'}">
                {(order.status || 'Unknown').charAt(0).toUpperCase() + (order.status || 'Unknown').slice(1)}
              </span>
            </div>
            <div class="text-sm text-gray-700">
              {#each order.items || [] as item}
                <p>{item.quantity || 0}x {item.name || 'Unknown Item'} - RM{(item.price || 0).toFixed(2)}</p>
              {/each}
            </div>
            <p class="text-sm font-medium text-gray-900 mt-2">
              Total: RM{(order.amount || 0).toFixed(2)}
            </p>
            {#if order.paymentMethod !== 'cash' && order.billplzUrl}
              <a 
                href={order.billplzUrl} 
                target="_blank" 
                class="text-xs text-blue-600 hover:underline mt-2 inline-block"
              >
                View Receipt
              </a>
            {:else if order.paymentMethod === 'cash'}
              <p class="text-xs text-gray-500 mt-2">
                Paid with cash • {order.paymentReference || 'N/A'}
              </p>
            {:else if order.paymentMethod === 'Spay'}
              <p class="text-xs text-gray-500 mt-2">
                Paid with Spay
              </p>
            {/if}
          </div>
        {/each}
      {/if}
    </div>
    </div>
  </div>
{/if}

