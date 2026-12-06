<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { authStore } from '$features/authentication/stores/authStore';
  import { 
    getLoyaltyBalance, 
    type LoyaltyPointsAccount
  } from '../services/loyaltyPointsService';
  import { 
    LoyaltyPointsConfigService,
    type LoyaltyPointsConfig 
  } from '$features/adminDashboard/services/loyaltyConfigService';
  import { get } from 'svelte/store';
  
  // Get userId from the URL
  let userId: string = $page.params.userId;
  
  let userPoints: number = 0;
  let loyaltyAccount: LoyaltyPointsAccount | null = null;
  let loyaltyConfig: LoyaltyPointsConfig | null = null;
  let expandedCard: number | null = null;
  let showLoyaltyPage: boolean = true;
  let isLoading: boolean = true;
  let isNavigating: boolean = false;
  let isBackToListLoading: boolean = false;

  // Reactive variables for current expanded tier
  $: currentExpandedTier = expandedCard !== null ? getTierByIndex(expandedCard) : null;
  $: bulletColor = currentExpandedTier ? 
    (currentExpandedTier.name === 'Bronze' ? 'bg-orange-600' : 
     currentExpandedTier.name === 'Silver' ? 'bg-gray-400' : 
     currentExpandedTier.name === 'Gold' ? 'bg-yellow-500' : 'bg-blue-600') : '';

  // Reset back to list loading when expandedCard changes
  $: if (expandedCard === null) {
    isBackToListLoading = false;
  }

  // Computed safe expanded card index for TypeScript
  $: safeExpandedCard = expandedCard !== null ? expandedCard : 0;

  // Load user's actual loyalty points and configuration
  onMount(async () => {
    try {
      const auth = get(authStore);
      if (!auth?.user?.uid) {
        console.error('User not authenticated');
        isLoading = false;
        return;
      }

      // Load both loyalty account and configuration
      const [account, config] = await Promise.all([
        getLoyaltyBalance(auth.user.uid),
        LoyaltyPointsConfigService.getConfig()
      ]);

      loyaltyAccount = account;
      loyaltyConfig = config;
      
      if (loyaltyAccount) {
        userPoints = loyaltyAccount.totalPoints;
      }
    } catch (error) {
      console.error('Error loading loyalty data:', error);
    } finally {
      isLoading = false;
    }
  });

  interface Tier {
    name: string;
    min: number;
    max: number;
    level: string;
    bg: string;
    border: string;
    icon: string;
    benefits: string[];
    perks: string[];
  }

  interface TierStatus {
    label: string;
    percent: number;
    status: "completed" | "current" | "locked";
  }

  // Get dynamic tiers from configuration
  $: tiers = loyaltyConfig ? LoyaltyPointsConfigService.getTierDefinitions(loyaltyConfig) : [];

  // Use reactive statement to safely calculate current tier
  $: currentTier = tiers.find(tier => userPoints >= tier.min && userPoints <= tier.max) || tiers[0];

  const getTierStatus = (tier: Tier, index: number): TierStatus => {
    // Add safety checks
    if (!tier || typeof tier.min === 'undefined' || typeof tier.max === 'undefined') {
      return { label: "Loading...", percent: 0, status: "locked" };
    }
    
    if (userPoints > tier.max) return { label: "✅ Completed", percent: 100, status: "completed" };
    if (userPoints >= tier.min && userPoints <= tier.max) {
      const nextTier = tiers[index + 1];
      if (!nextTier) {
        // This is the highest tier
        return { label: "Max tier reached", percent: 100, status: "current" };
      }
      const progress = ((userPoints - tier.min) / (nextTier.min - tier.min)) * 100;
      return { label: `${Math.round(progress)}% to next`, percent: progress, status: "current" };
    }
    return { label: `Need ${tier.min - userPoints} pts`, percent: 0, status: "locked" };
  };

  function closeModal(): void {
    expandedCard = null;
  }

  async function goBackToTierBenefits(): Promise<void> {
    isNavigating = true;
    try {
      await goto(`/user-dashboard/${userId}/profile/loyalty`);
    } finally {
      isNavigating = false;
    }
  }

  function handleKeyDown(event: KeyboardEvent, action: () => void): void {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  }

  // Helper function to safely get tier by index
  const getTierByIndex = (index: number | null): Tier | null => {
    if (index === null || index < 0 || index >= tiers.length) return null;
    return tiers[index];
  };

  // Helper function to get bullet color for a tier
  const getBulletColor = (tierName: string): string => {
    return tierName === 'Bronze' ? 'bg-orange-600' : 
           tierName === 'Silver' ? 'bg-gray-400' : 
           tierName === 'Gold' ? 'bg-yellow-500' : 'bg-blue-600';
  };

  // Simple check function for expanded card
  const isExpandedCardNotNull = (): boolean => {
    return expandedCard !== null;
  };
</script>

<svelte:head>
  <title>Loyalty Tiers</title>
</svelte:head>

{#if showLoyaltyPage}
  {#if isLoading}
    <!-- Loading State -->
    <div class="min-h-screen flex flex-col bg-gray-50">
      <div class="container mx-auto pt-4 px-4">
        <div class="flex items-center gap-4">
          <button 
            on:click={goBackToTierBenefits}
            disabled={isNavigating}
            class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-200 hover:bg-gray-300 transition disabled:opacity-50"
            aria-label="Back to Loyalty Program"
          >
            {#if isNavigating}
              <svg class="animate-spin h-5 w-5 text-gray-800" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <span class="text-xl text-gray-800">&lt;</span>
            {/if}
          </button>
        </div>
      </div>
      <div class="flex-1 flex items-center justify-center">
        <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    </div>
  {:else if expandedCard !== null && currentExpandedTier}
    <!-- Full Page Modal View - Responsive Layout -->
    <div class="flex flex-col flex-1 bg-gray-50 overflow-y-auto">
      <!-- Header -->
      <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6 bg-white">
        <div class="flex items-center justify-center relative">
          <button 
            on:click={() => {
              isBackToListLoading = true;
              expandedCard = null;
            }}
            disabled={isBackToListLoading}
            class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed absolute left-0"
            aria-label="Back to Tier Benefits"
          >
            {#if isBackToListLoading}
              <svg class="animate-spin w-6 h-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            {/if}
          </button>
          <h1 class="text-3xl md:text-4xl font-black text-neutral-900">Tier Details</h1>
        </div>
      </div>
     
      <!-- Content -->
      <div class="flex-1 px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
        <!-- Mobile: Single tier with navigation -->
        <div class="md:hidden flex items-center justify-center min-h-full">
          <div class="w-full max-w-2xl bg-white rounded-2xl shadow-md overflow-hidden">
            <div class={`p-6 text-white ${currentExpandedTier.bg}`}>
              <div class="flex items-start gap-3 mb-3">
                <div class="text-4xl opacity-90">{currentExpandedTier.icon}</div>
                <div class="flex-1">
                  <h2 class="text-2xl font-bold">{currentExpandedTier.name}</h2>
                  <p class="text-base opacity-90">{currentExpandedTier.level}</p>
                </div>
              </div>
              <p class="text-sm font-medium mb-2 bg-white/20 px-2 py-1 rounded inline-block">{getTierStatus(currentExpandedTier, safeExpandedCard).label}</p>
              {#if getTierStatus(currentExpandedTier, safeExpandedCard).percent > 0 && getTierStatus(currentExpandedTier, safeExpandedCard).percent < 100}
                <div class="mt-2 bg-white/20 h-2 rounded-full w-full overflow-hidden">
                  <div class="bg-white h-2 rounded-full transition-all duration-300" style="width: {getTierStatus(currentExpandedTier, safeExpandedCard).percent}%"></div>
                </div>
              {/if}
            </div>
            
            <div class="p-6 space-y-6">
              <div>
                <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3 flex items-center gap-1">
                  <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
                  </svg>
                  Key Benefits
                </h3>
                <ul class="space-y-2.5">
                  {#each currentExpandedTier.benefits as benefit}
                    <li class="text-base flex items-start text-gray-700">
                      <span class={`inline-block w-1.5 h-1.5 rounded-full ${bulletColor} mt-1.5 mr-2 flex-shrink-0`}></span> 
                      <span class="flex-1">{benefit}</span>
                    </li>
                  {/each}
                </ul>
              </div>
              
              <div>
                <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3 flex items-center gap-1">
                  <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                  </svg>
                  Exclusive Perks
                </h3>
                <ul class="space-y-2.5">
                  {#each currentExpandedTier.perks as perk}
                    <li class="text-base flex items-start text-gray-700">
                      <span class={`inline-block w-1.5 h-1.5 rounded-full ${bulletColor} mt-1.5 mr-2 flex-shrink-0`}></span> 
                      <span class="flex-1">{perk}</span>
                    </li>
                  {/each}
                </ul>
              </div>

              <!-- Navigation Buttons (Mobile Only) -->
              <div class="flex gap-3 pt-4">
                {#if safeExpandedCard > 0}
                  <button
                    on:click={() => expandedCard = safeExpandedCard - 1}
                    class="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                    </svg>
                    Previous Tier
                  </button>
                {/if}
                
                {#if safeExpandedCard < tiers.length - 1}
                  <button
                    on:click={() => expandedCard = safeExpandedCard + 1}
                    class="flex-1 py-3 px-4 bg-gray-900 hover:bg-gray-800 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    Next Tier
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                {/if}
              </div>
            </div>
          </div>
        </div>

        <!-- Desktop/Tablet: All tiers side-by-side -->
        <div class="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {#each tiers as tier, i}
            <div class="flex flex-col bg-white rounded-2xl shadow-md hover:shadow-lg transition-shadow overflow-hidden">
              <!-- Tier Header Card -->
              <div class={`p-5 text-white ${tier.bg}`}>
                <div class="flex items-start gap-3 mb-3">
                  <div class="text-4xl opacity-90">{tier.icon}</div>
                  <div class="flex-1">
                    <h2 class="text-xl font-bold">{tier.name}</h2>
                    <p class="text-sm opacity-90">{tier.level}</p>
                  </div>
                </div>
                <p class="text-xs font-medium mb-2 bg-white/20 px-2 py-1 rounded inline-block">{getTierStatus(tier, i).label}</p>
                {#if getTierStatus(tier, i).percent > 0 && getTierStatus(tier, i).percent < 100}
                  <div class="mt-2 bg-white/20 h-2 rounded-full w-full overflow-hidden">
                    <div class="bg-white h-2 rounded-full transition-all duration-300" style="width: {getTierStatus(tier, i).percent}%"></div>
                  </div>
                {/if}
              </div>
              
              <!-- Tier Content -->
              <div class="p-5 space-y-5 flex-1">
                <div>
                  <h3 class="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3 flex items-center gap-1">
                    <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path fill-rule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
                    </svg>
                    Key Benefits
                  </h3>
                  <ul class="space-y-2.5">
                    {#each tier.benefits as benefit}
                      <li class="text-sm flex items-start text-gray-700">
                        <span class={`inline-block w-1.5 h-1.5 rounded-full ${getBulletColor(tier.name)} mt-1.5 mr-2 flex-shrink-0`}></span> 
                        <span class="flex-1">{benefit}</span>
                      </li>
                    {/each}
                  </ul>
                </div>
                
                <div>
                  <h3 class="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3 flex items-center gap-1">
                    <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                    </svg>
                    Exclusive Perks
                  </h3>
                  <ul class="space-y-2.5">
                    {#each tier.perks as perk}
                      <li class="text-sm flex items-start text-gray-700">
                        <span class={`inline-block w-1.5 h-1.5 rounded-full ${getBulletColor(tier.name)} mt-1.5 mr-2 flex-shrink-0`}></span> 
                        <span class="flex-1">{perk}</span>
                      </li>
                    {/each}
                  </ul>
                </div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <!-- Compact Main View - No vertical scroll -->
    <div class="flex flex-col flex-1 overflow-hidden">
      <!-- Header -->
      <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
        <div class="flex items-center justify-center relative">
          <button 
            on:click={goBackToTierBenefits}
            disabled={isNavigating}
            class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed absolute left-0"
            aria-label="Back to Tier Benefits"
          >
            {#if isNavigating}
              <svg class="animate-spin w-6 h-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            {/if}
          </button>
          <h1 class="text-3xl md:text-4xl font-black text-neutral-900">Tier Benefits</h1>
        </div>
      </div>
      
      <!-- Main Content -->
      <div class="flex-1 flex flex-col overflow-hidden">
        <!-- Status Badge -->
        <div class="w-full max-w-4xl mx-auto text-center mb-3 px-4">
          <div class="inline-flex items-center bg-white rounded-full px-5 py-2 shadow-md">
            <div class={`w-3 h-3 rounded-full mr-2 ${currentTier?.border || 'border-gray-400'}`}></div>
            <span class="font-medium text-gray-700">{currentTier?.name || 'Loading'} Tier</span>
            <span class="mx-2 text-gray-400">•</span>
            <span class="text-gray-600">{userPoints} points</span>
          </div>
        </div>

        <!-- Cards Container - Adjusted height -->
        <div class="flex-1 w-full overflow-x-auto scrollbar-hide px-4 sm:px-6 lg:px-12 xl:px-16 pb-2">
          <div class="flex h-[70vh] gap-4 md:gap-6"> <!-- Fixed height -->
            {#each tiers as tier, i (tier.name)}
              <div
                role="button"
                aria-label="View {tier.name} Tier details"
                on:click={() => expandedCard = i}
                on:keydown={(e) => handleKeyDown(e, () => expandedCard = i)}
                tabindex="0"
                class={`shrink-0 w-[calc(100vw-2rem)] sm:w-[calc(100vw-3rem)] md:w-[500px] lg:w-[550px] xl:w-[600px] h-full rounded-3xl overflow-hidden ${tier.bg} ${
                  currentTier?.name === tier.name ? 'border-t-4 ' + tier.border + ' shadow-lg' : 'opacity-90 hover:opacity-100'
                } transition-all duration-300 relative`}
              >
                <!-- Card Content -->
                <div class="h-full flex flex-col p-6 md:p-8">
                  <!-- Right-aligned icon and current badge -->
                  <div class="absolute top-6 right-6 flex flex-col items-end gap-2">
                    <div class="text-4xl md:text-5xl opacity-70 text-white">
                      {tier.icon}
                    </div>
                    {#if currentTier?.name === tier.name}
                      <span class="text-sm bg-white/30 px-3 py-1.5 rounded-full backdrop-blur-sm text-white">CURRENT</span>
                    {/if}
                  </div>
                  
                  <!-- Main Content -->
                  <div class="flex flex-col justify-center h-full text-white space-y-4 md:space-y-6">
                    <div>
                      <h2 class="text-2xl md:text-3xl font-bold">{tier.name}</h2>
                      <p class="text-base md:text-lg opacity-90">{tier.level}</p>
                    </div>
                    
                    <p class="text-base md:text-lg font-medium">{tier.min} - {tier.max === Infinity ? '∞' : tier.max} pts</p>
                    
                    <!-- Progress Bar -->
                    <div>
                      <div class="flex justify-between text-sm mb-2">
                        <span>{getTierStatus(tier, i).label}</span>
                        {#if getTierStatus(tier, i).status === "current"}
                          <span>{Math.round(getTierStatus(tier, i).percent)}%</span>
                        {/if}
                      </div>
                      <div class="bg-white/30 h-3 rounded-full w-full">
                        <div class="bg-white h-3 rounded-full" style="width: {getTierStatus(tier, i).percent}%"></div>
                      </div>
                    </div>
                  </div>
                  
                  <!-- Interactive Cue - Bottom of card -->
                  <div class="absolute bottom-4 left-0 right-0 text-center">
                    <p class="text-sm opacity-80 text-white">Swipe to view all tiers</p>
                    <div class="w-10 h-1.5 bg-white/50 rounded-full mx-auto mt-1"></div>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>
  {/if}
{:else}
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <div class="text-center">
      <h1 class="text-2xl font-bold mb-4">Previous Page Content</h1>
      <button on:click={() => showLoyaltyPage = true} class="px-4 py-2 bg-blue-500 text-white rounded-md">
        Go back to Loyalty Program
      </button>
    </div>
  </div>
{/if}