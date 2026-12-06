<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { authStore } from '$features/authentication/stores/authStore';
  import { 
    getLoyaltyBalance,
    getClosestExpiringPoints,
    getDaysUntilExpiry,
    type LoyaltyPointsAccount
  } from '$features/profile/services/loyaltyPointsService';
  import { 
    LoyaltyPointsConfigService,
    type LoyaltyPointsConfig 
  } from '$features/adminDashboard/services/loyaltyConfigService';
  import { get } from 'svelte/store';
  import LoyaltyPointsHistory from '$features/profile/components/LoyaltyPoints.svelte';

  // Get userId from URL
  const userId = $page.params.userId;
  
  // Dynamic user data
  let loyaltyAccount: LoyaltyPointsAccount | null = null;
  let loyaltyConfig: LoyaltyPointsConfig | null = null;
  let isLoading = true;
  let error: string | null = null;
  let expiringPoints = 0;
  let expiryDate: Date | null = null;
  let daysUntilExpiry = -1;
  let isNavigating = false;
  let isRewardsLoading = false;

  // Helper functions for tier management using dynamic configuration
  function getTierDisplayName(tier: string): string {
    return LoyaltyPointsConfigService.getTierDisplayName(tier);
  }

  function getNextTier(currentTier: string): string {
    return loyaltyConfig 
      ? LoyaltyPointsConfigService.getNextTier(currentTier, loyaltyConfig)
      : 'Silver'; // fallback
  }

  function getPointsToNextTier(currentTier: string, currentPoints: number): number {
    return loyaltyConfig 
      ? LoyaltyPointsConfigService.getPointsToNextTier(currentTier, currentPoints, loyaltyConfig)
      : Math.max(0, 1000 - currentPoints); // fallback
  }

  // Reactive user data based on loyalty account - use actual tier from database
  $: user = loyaltyAccount ? {
    name: "User", // You might want to get this from user profile
    points: loyaltyAccount.totalPoints, // Use total points for display
    tier: getTierDisplayName(loyaltyAccount.tier),
    nextTier: getNextTier(loyaltyAccount.tier),
    pointsToNextTier: getPointsToNextTier(loyaltyAccount.tier, loyaltyAccount.totalPoints)
  } : {
    name: "User",
    points: 0,
    tier: "Bronze",
    nextTier: "Silver",
    pointsToNextTier: 1000 // Updated to match new thresholds
  };

  // Load loyalty data and configuration on mount
  onMount(async () => {
    try {
      const auth = get(authStore);
      if (!auth?.user?.uid) {
        error = 'User not authenticated';
        isLoading = false;
        return;
      }

      // Load loyalty account, configuration, and closest expiring points
      const [account, config, expiring] = await Promise.all([
        getLoyaltyBalance(auth.user.uid),
        LoyaltyPointsConfigService.getConfig(),
        getClosestExpiringPoints(auth.user.uid)
      ]);

      loyaltyAccount = account;
      loyaltyConfig = config;
      expiringPoints = expiring.expiringPoints;
      expiryDate = expiring.expiryDate;
      daysUntilExpiry = expiring.daysUntilExpiry;
      isLoading = false;
    } catch (err) {
      console.error('Error loading loyalty data:', err);
      error = err instanceof Error ? err.message : 'Failed to load loyalty data';
      isLoading = false;
    }
  });

  // Navigation functions
  const goBack = async () => {
    isNavigating = true;
    await goto(`/user-dashboard/${userId}/profile`);
    isNavigating = false;
  };
  function goToRewards() {
    isRewardsLoading = true;
    goto(`/user-dashboard/${$page.params.userId}/profile/loyalty/rewards`);
  }

  function formatExpiryDate(date: Date): string {
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${day}/${month}`;
  }
</script>

<svelte:head>
  <title>City Services - Loyalty Rewards</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="flex items-center justify-center relative">
      <button 
        on:click={goBack}
        disabled={isNavigating}
        class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed absolute left-0"
        aria-label="Back to Profile"
      >
        {#if isNavigating}
          <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-3xl md:text-4xl font-black text-neutral-900">My Rewards Journey</h1>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16">

    <!-- Tier Card -->
    {#if isLoading}
      <div class="bg-gray-100 rounded-xl p-6 mb-6 animate-pulse">
        <div class="flex items-center mb-6">
          <div class="w-16 h-16 bg-gray-300 rounded-full"></div>
          <div class="ml-5">
            <div class="h-6 bg-gray-300 rounded w-32 mb-2"></div>
            <div class="h-4 bg-gray-300 rounded w-48"></div>
          </div>
        </div>
      </div>
    {:else if error}
      <div class="bg-red-50 border border-red-200 rounded-xl p-6 mb-6">
        <p class="text-red-600">Error loading tier information: {error}</p>
      </div>
    {:else}
    <div 
      class="{user.tier === 'Bronze' ? 'bg-gradient-to-br from-amber-50 to-orange-100 border-amber-200' : 
             user.tier === 'Silver' ? 'bg-gradient-to-br from-gray-50 to-gray-100 border-gray-200' : 
             'bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200'} 
             border rounded-xl shadow-sm p-6 mb-6 relative overflow-hidden cursor-pointer hover:shadow-md transition-shadow duration-200"
      on:click={goToRewards}
      on:keydown={e => e.key === 'Enter' && goToRewards()}
      role="button"
      tabindex="0"
      aria-label="View {user.tier} Tier rewards and benefits"
    >
      <!-- Decorative elements -->
      <div class="absolute top-0 right-0 w-32 h-32 {user.tier === 'Bronze' ? 'bg-amber-200' : 
                                                   user.tier === 'Silver' ? 'bg-gray-200' : 
                                                   'bg-yellow-200'} rounded-full opacity-10 -mr-10 -mt-10"></div>
      <div class="absolute bottom-0 left-0 w-24 h-24 {user.tier === 'Bronze' ? 'bg-amber-300' : 
                                                      user.tier === 'Silver' ? 'bg-gray-300' : 
                                                      'bg-yellow-300'} rounded-full opacity-10 -ml-8 -mb-8"></div>

      <div class="relative z-10">
        <div class="flex items-center mb-6">
          <div class="w-16 h-16 {user.tier === 'Bronze' ? 'bg-amber-100 border-amber-300 text-amber-700' : 
                                 user.tier === 'Silver' ? 'bg-gray-100 border-gray-300 text-gray-700' : 
                                 'bg-yellow-100 border-yellow-300 text-yellow-700'} 
                                 rounded-full flex items-center justify-center font-bold text-3xl border-2 shadow-inner">
            {user.tier.charAt(0)}
          </div>
          <div class="ml-5">
            <h2 class="text-xl font-bold text-gray-900">{user.tier} Tier</h2>
            {#if loyaltyAccount}
              <p class="text-lg text-gray-900 font-bold">{loyaltyAccount.availablePoints.toLocaleString()} points available</p>
              <p class="text-sm text-gray-600">{user.points.toLocaleString()} lifetime earned • {(loyaltyAccount.totalPoints - loyaltyAccount.availablePoints).toLocaleString()} redeemed</p>
              
              <!-- Points Expiry Warning -->
              {#if expiringPoints > 0 && daysUntilExpiry >= 0}
                <div class="mt-2 flex items-center text-amber-600">
                  <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span class="text-sm">
                    {#if daysUntilExpiry === 0}
                      {expiringPoints} points expire today!
                    {:else if daysUntilExpiry === 1}
                      {expiringPoints} points expire tomorrow
                    {:else if expiryDate}
                      {expiringPoints} points expire on {formatExpiryDate(expiryDate)}
                    {:else}
                      {expiringPoints} points expire in {daysUntilExpiry} days
                    {/if}
                  </span>
                </div>
              {/if}
            {:else}
              <p class="text-lg text-gray-700 font-medium">{user.points.toLocaleString()} lifetime points earned</p>
            {/if}
          </div>
        </div>

        <!-- Progress to Next Tier (only show if not at max tier) -->
        {#if user.nextTier !== user.tier && user.pointsToNextTier > 0}
          <div class="mb-6">
            <h3 class="text-lg font-medium text-gray-900 mb-2">Progress to {user.nextTier}</h3>
            <p class="text-base text-gray-700/90 mb-3 font-medium">Get {user.pointsToNextTier.toLocaleString()} more points to unlock the next tier!</p>
            <div class="w-full bg-gray-200/50 rounded-full h-3 mb-1">
              <div 
                class="{user.tier === 'Bronze' ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 
                        user.tier === 'Silver' ? 'bg-gradient-to-r from-gray-400 to-gray-500' : 
                        'bg-gradient-to-r from-yellow-400 to-yellow-500'} h-3 rounded-full shadow-inner" 
                style={`width: ${user.points > 0 ? (user.points / (user.points + user.pointsToNextTier)) * 100 : 0}%`}
              ></div>
            </div>
            <p class="text-right text-sm font-medium text-gray-700/80">
              {user.points > 0 ? Math.round((user.points / (user.points + user.pointsToNextTier)) * 100) : 0}% complete
            </p>
          </div>
        {:else}
          <div class="mb-4 text-center py-2 px-4 bg-yellow-50/50 rounded-lg border border-yellow-200/50">
            <div class="flex items-center justify-center gap-2">
              <svg class="w-5 h-5 text-yellow-600" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
              <span class="text-sm font-semibold text-gray-900">🎉 You've Reached the Top!</span>
            </div>
            <p class="text-xs text-gray-600 mt-1">Congratulations! You're at the highest tier with maximum benefits.</p>
          </div>
        {/if}

        <button 
          on:click|stopPropagation={goToRewards} 
          disabled={isRewardsLoading}
          class="w-full text-gray-600 hover:text-gray-800 bg-white/60 hover:bg-white/90 border border-gray-300 rounded-lg px-4 py-2 text-sm font-medium hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-1 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {#if isRewardsLoading}
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          <span>Learn More About Tier Benefits →</span>
        </button>
      </div>
    </div>
    {/if}

    <!-- Points History Section -->
    <div class="bg-white rounded-xl mb-6 shadow-sm overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-200 bg-gray-50">
        <h3 class="text-xl font-semibold text-gray-900">Points Activity</h3>
      </div>
      <div class="divide-y divide-gray-100 [&_.transaction-item]:flex [&_.transaction-item]:justify-between [&_.transaction-item]:items-center [&_.transaction-item]:py-4 [&_.transaction-item]:px-6 [&_.transaction-info]:flex-1 [&_.points-value]:text-lg [&_.points-value]:font-semibold [&_.points-value]:text-green-600">
        <LoyaltyPointsHistory />
      </div>
    </div>
  </div>
</div>