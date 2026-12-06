<script lang="ts">
  import RegisterEvent from '$features/authentication/components/RegisterEvent.svelte';
  import RegisterLoyalty from '$features/authentication/components/RegisterLoyalty.svelte';
  import RegisterVendor from '$features/authentication/components/RegisterVendor.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  
  let selectedType: 'event' | 'loyalty' | 'vendor' | null = null;
  let isBackLoading = false;
  let clickedType: 'event' | 'loyalty' | 'vendor' | null = null;
  
  // Track if we're on desktop for conditional rendering
  let isDesktop = false;
  
  // Shared component instances - only create ONE instance per type
  let registerEventComponent: any;
  let registerLoyaltyComponent: any;
  let registerVendorComponent: any;
  
  // Preserve OTP state across view switches
  let eventOtpSent = false;
  let loyaltyOtpSent = false;
  let vendorOtpSent = false;
  
  // Preserve email state across view switches
  let eventEmail = '';
  let loyaltyEmail = '';
  let vendorEmail = '';
  
  // Preserve countdown state across view switches
  let eventCountdown = 60;
  let loyaltyCountdown = 60;
  let vendorCountdown = 60;
  
  // Preserve error state across view switches
  let eventError = '';
  let loyaltyError = '';
  let vendorError = '';
  
  // Preserve loading state across view switches
  let eventIsLoading = false;
  let loyaltyIsLoading = false;
  let vendorIsLoading = false;
  
  // Reactively get redirect parameter
  $: redirectTo = $page.url.searchParams.get('redirect');
  $: eventId = $page.url.searchParams.get('eventId');
  
  // Set default selection only for desktop
  $: if (typeof window !== 'undefined' && isDesktop && selectedType === null) {
    selectedType = 'event';
  }
  
  // Debug logging when reactive values change
  $: if (typeof window !== 'undefined') {
    console.log('🔍 Register page reactive values updated:', {
      redirectTo,
      eventId,
      currentUrl: $page.url.href,
      searchParams: $page.url.searchParams.toString()
    });
  }
  
  // Auto-select type based on URL parameters
  $: {
    const urlType = $page.url.searchParams.get('type');
    console.log('🔍 Register page auto-select check:', {
      urlType,
      currentSelectedType: selectedType,
      shouldAutoSelect: urlType === 'vendor' && selectedType !== 'vendor'
    });
    
    if (urlType === 'vendor' && selectedType !== 'vendor') {
      console.log('🎯 Auto-selecting vendor type from URL parameter');
      selectedType = 'vendor';
    }
  }

  // Reset clickedType when selectedType becomes null (back button pressed)
  $: if (selectedType === null) {
    clickedType = null;
  }

  // Debug logging for state changes
  $: if (typeof window !== 'undefined') {
    console.log('🔍 Register state:', {
      selectedType,
      isDesktop,
      eventComponentExists: !!registerEventComponent,
      loyaltyComponentExists: !!registerLoyaltyComponent,
      vendorComponentExists: !!registerVendorComponent
    });
  }

  // Handle browser back button
  onMount(() => {
    // Check if desktop on mount
    const checkDesktop = () => {
      isDesktop = window.innerWidth >= 768; // md breakpoint
    };
    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    
    const handlePopState = (event: PopStateEvent) => {
      if (event.state?.selectedType) {
        selectedType = event.state.selectedType;
      } else {
        selectedType = null;
      }
    };

    if (browser) {
      window.addEventListener('popstate', handlePopState);
      
      // Push initial state
      if (!window.history.state?.selectedType) {
        window.history.replaceState({ selectedType: null }, '', window.location.href);
      }
    }

    return () => {
      if (browser) {
        window.removeEventListener('popstate', handlePopState);
        window.removeEventListener('resize', checkDesktop);
      }
    };
  });

  const goBack = async () => {
    isBackLoading = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Debug logging
      console.log('🔍 Register page goBack - redirectTo:', redirectTo);
      console.log('🔍 Current URL search params:', $page.url.searchParams.toString());
      
      // If there's a redirect parameter, go back to that page
      if (redirectTo) {
        console.log('🔍 Going back to redirectTo:', redirectTo);
        goto(redirectTo);
      } else {
        console.log('🔍 No redirectTo found, going to login');
        goto('/auth/login');
      }
    } finally {
      isBackLoading = false;
    }
  };

  const handleTypeSelect = async (type: 'event' | 'loyalty' | 'vendor') => {
    clickedType = type;
    await new Promise(resolve => setTimeout(resolve, 300));
    selectedType = type;
    clickedType = null;
    
    // Push state to history so browser back button works (only for mobile)
    if (browser && !isDesktop) {
      window.history.pushState({ selectedType: type }, '', window.location.href);
    }
  };
</script>

<svelte:head>
  <title>City Services - Register</title>
</svelte:head>

<style>
  /* Hide component but keep in DOM */
  .hide-component {
    display: none !important;
  }
  
  /* Registration component containers - always render, position with fixed/absolute */
  .reg-component-wrapper {
    /* Mobile: full screen overlay */
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 10;
    background: white;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem;
    padding-top: 5rem; /* Add padding for header */
    overflow-y: auto;
  }
  
  @media (min-width: 768px) {
    .reg-component-wrapper {
      /* Desktop: positioned in right half of split screen */
      left: 50%;
      padding: 0 3rem;
      padding-top: 0; /* Remove top padding on desktop */
    }
  }
</style>

<!-- Registration Components - ALWAYS rendered, positioned via CSS -->
<div class="reg-component-wrapper" class:hide-component={selectedType !== 'event'}>
  <div class="w-full max-w-[500px]">
    <RegisterEvent 
      bind:this={registerEventComponent}
      bind:otpSent={eventOtpSent}
      bind:email={eventEmail}
      bind:countdown={eventCountdown}
      bind:error={eventError}
      bind:isLoading={eventIsLoading}
      {redirectTo} 
      {eventId}
      setSelectedType={() => selectedType = null}
    />
  </div>
</div>

<div class="reg-component-wrapper" class:hide-component={selectedType !== 'loyalty'}>
  <div class="w-full max-w-[500px]">
    <RegisterLoyalty
      bind:this={registerLoyaltyComponent}
      bind:otpSent={loyaltyOtpSent}
      bind:email={loyaltyEmail}
      bind:countdown={loyaltyCountdown}
      bind:error={loyaltyError}
      bind:isLoading={loyaltyIsLoading}
      {redirectTo} 
      {eventId}
      setSelectedType={() => selectedType = null}
    />
  </div>
</div>

<div class="reg-component-wrapper" class:hide-component={selectedType !== 'vendor'}>
  <div class="w-full max-w-[500px]">
    <RegisterVendor
      bind:this={registerVendorComponent}
      bind:otpSent={vendorOtpSent}
      bind:email={vendorEmail}
      bind:countdown={vendorCountdown}
      bind:error={vendorError}
      bind:isLoading={vendorIsLoading}
      {redirectTo}
      {eventId}
      setSelectedType={() => selectedType = null}
    />
  </div>
</div>

<!-- MOBILE VIEW: Original flow with account type selection first -->
<div class="md:hidden">
  <!-- Account Type Selection (shown when no type is selected) -->
  <div class:hide-component={selectedType !== null}>
    <div class="min-h-screen flex bg-gray-50 pt-16">
      <!-- Right Side - Registration Type Selection -->
      <div class="w-full flex items-center justify-center p-6 sm:p-8">
        <div class="w-full max-w-2xl mx-auto">
          <!-- Back Button -->
          <div class="mb-6">
            <button 
              on:click={(e) => {
                console.log('🔍 Back button clicked!', { event: e, redirectTo, isBackLoading });
                goBack();
              }}
              disabled={isBackLoading}
              class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-200 hover:bg-gray-300 transition disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Go back to login"
            >
              {#if isBackLoading}
                <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              {/if}
            </button>
          </div>
          
          <div class="mb-8">
            <h2 class="text-2xl font-bold text-gray-900 mb-2 text-center">Choose Account Type</h2>
          </div>
        
          <div class="bg-white rounded-2xl shadow-lg border border-gray-100 p-8">
            <div class="grid grid-cols-1 gap-4">
              <button 
                on:click={() => handleTypeSelect('event')}
                disabled={clickedType !== null}
                class="p-6 border rounded-lg bg-white transition-all text-left relative flex items-center gap-4
                  {clickedType === 'event' 
                    ? 'border-indigo-500 bg-indigo-50 shadow-md ring-2 ring-indigo-200' 
                    : selectedType === 'event' 
                    ? 'border-indigo-500 shadow-md ring-2 ring-indigo-200' 
                    : 'border-gray-200 hover:border-indigo-500 hover:shadow-md'}
                  active:bg-indigo-50 active:border-indigo-500 active:shadow-inner active:ring-1 active:ring-indigo-200
                  disabled:cursor-not-allowed"
              >
                {#if clickedType === 'event'}
                  <div class="absolute inset-0 flex items-center justify-center bg-white/70 rounded-lg">
                    <svg class="animate-spin h-8 w-8 text-indigo-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  </div>
                {/if}
                <div class="w-16 h-16 bg-indigo-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-8 h-8 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-xl font-semibold text-gray-800 mb-1">Customer</h3>
                  <p class="text-sm text-gray-600">Basic event access</p>
                </div>
              </button>

              <button 
                on:click={() => handleTypeSelect('loyalty')}
                disabled={clickedType !== null}
                class="p-6 border rounded-lg bg-white transition-all text-left relative flex items-center gap-4
                  {clickedType === 'loyalty' 
                    ? 'border-purple-500 bg-purple-50 shadow-md ring-2 ring-purple-200' 
                    : selectedType === 'loyalty' 
                    ? 'border-indigo-500 shadow-md ring-2 ring-indigo-200' 
                    : 'border-gray-200 hover:border-indigo-500 hover:shadow-md'}
                  active:bg-indigo-50 active:border-indigo-500 active:shadow-inner active:ring-1 active:ring-indigo-200
                  disabled:cursor-not-allowed"
              >
                {#if clickedType === 'loyalty'}
                  <div class="absolute inset-0 flex items-center justify-center bg-purple-50/80 rounded-lg">
                    <svg class="animate-spin h-8 w-8 text-purple-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  </div>
                {/if}
                <div class="w-16 h-16 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-xl font-semibold text-gray-800 mb-1">Loyalty Member</h3>
                  <p class="text-sm text-gray-600">Rewards & benefits</p>
                </div>
              </button>

              <button 
                on:click={() => handleTypeSelect('vendor')}
                disabled={clickedType !== null}
                class="p-6 border rounded-lg bg-white transition-all text-left relative flex items-center gap-4
                  {clickedType === 'vendor' 
                    ? 'border-[#10b982] bg-[#10b982]/10 shadow-md ring-2 ring-[#10b982]/20' 
                    : selectedType === 'vendor' 
                    ? 'border-[#10b982] shadow-md ring-2 ring-[#10b982]/20' 
                    : 'border-gray-200 hover:border-[#10b982] hover:shadow-md'}
                  active:bg-[#10b982]/5 active:border-[#10b982] active:shadow-inner active:ring-1 active:ring-[#10b982]/20
                  disabled:cursor-not-allowed"
              >
                {#if clickedType === 'vendor'}
                  <div class="absolute inset-0 flex items-center justify-center bg-[#10b982]/10 rounded-lg">
                    <svg class="animate-spin h-8 w-8 text-[#10b982]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  </div>
                {/if}
                <div class="w-16 h-16 bg-[#10b982]/10 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-8 h-8 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-xl font-semibold text-gray-800 mb-1">Vendor</h3>
                  <p class="text-sm text-gray-600">Sell at events</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- DESKTOP VIEW: Two-column layout like login page -->
<div class="hidden md:block">
  <div class="fixed inset-0 overflow-hidden flex items-center justify-center bg-white md:bg-gradient-to-r md:from-lime-400 md:via-lime-600 md:to-lime-800 md:from-0% md:via-25% md:to-50% md:bg-[length:200%_100%]">
    <div class="absolute inset-0" style="background: linear-gradient(to right, #a3e635 0%, #a3e635 25%, #65a30d 50%, white 50%, white 100%);"></div>
    <div class="w-full h-full flex flex-row relative z-10">
      
      <!-- Left Side - Choose Account Type with cards -->
      <div class="w-1/2 flex flex-col items-center justify-center text-center px-12 bg-gradient-to-br from-lime-400 to-lime-800 relative">
        <div class="w-full max-w-md">
          <!-- Back Button -->
          <div class="flex justify-start mb-8">
            <button 
              on:click={goBack}
              disabled={isBackLoading}
              class="w-12 h-12 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 transition disabled:opacity-50 disabled:cursor-not-allowed backdrop-blur-sm border border-white/30"
              aria-label="Go back to login"
            >
              {#if isBackLoading}
                <svg class="animate-spin h-6 w-6 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              {/if}
            </button>
          </div>
          
          <h1 class="text-white leading-tight mb-12">
            <div class="text-5xl font-normal mb-4">Choose</div>
            <div class="text-6xl font-bold">Account Type</div>
          </h1>
        </div>
        
        <!-- Account Type Cards -->
        <div class="w-full max-w-md space-y-4">
          <!-- Customer Option -->
          <button
            on:click={() => handleTypeSelect('event')}
            disabled={clickedType !== null && clickedType !== 'event'}
            class="w-full p-5 rounded-2xl border-2 transition-all text-left flex items-center gap-4 group
              {selectedType === 'event' 
                ? 'border-white shadow-lg' 
                : 'border-white/50 hover:border-white'}
              {clickedType === 'event' ? 'opacity-50 cursor-wait' : ''}
              disabled:cursor-not-allowed disabled:opacity-40"
          >
            <div class="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors
              {selectedType === 'event' ? 'bg-white/20' : 'bg-white/10 group-hover:bg-white/20'}">
              <svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
              </svg>
            </div>
            <div class="flex-1">
              <h3 class="font-semibold text-white text-lg">Customer</h3>
              <p class="text-sm text-white/80">Basic event access</p>
            </div>
            {#if selectedType === 'event'}
              <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                <svg class="w-4 h-4 text-lime-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/>
                </svg>
              </div>
            {/if}
          </button>

          <!-- Loyalty Member Option -->
          <button
            on:click={() => handleTypeSelect('loyalty')}
            disabled={clickedType !== null && clickedType !== 'loyalty'}
            class="w-full p-5 rounded-2xl border-2 transition-all text-left flex items-center gap-4 group
              {selectedType === 'loyalty' 
                ? 'border-white shadow-lg' 
                : 'border-white/50 hover:border-white'}
              {clickedType === 'loyalty' ? 'opacity-50 cursor-wait' : ''}
              disabled:cursor-not-allowed disabled:opacity-40"
          >
            <div class="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors
              {selectedType === 'loyalty' ? 'bg-white/20' : 'bg-white/10 group-hover:bg-white/20'}">
              <svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>
              </svg>
            </div>
            <div class="flex-1">
              <h3 class="font-semibold text-white text-lg">Loyalty Member</h3>
              <p class="text-sm text-white/80">Rewards & benefits</p>
            </div>
            {#if selectedType === 'loyalty'}
              <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                <svg class="w-4 h-4 text-lime-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/>
                </svg>
              </div>
            {/if}
          </button>

          <!-- Vendor Option -->
          <button
            on:click={() => handleTypeSelect('vendor')}
            disabled={clickedType !== null && clickedType !== 'vendor'}
            class="w-full p-5 rounded-2xl border-2 transition-all text-left flex items-center gap-4 group
              {selectedType === 'vendor' 
                ? 'border-white shadow-lg' 
                : 'border-white/50 hover:border-white'}
              {clickedType === 'vendor' ? 'opacity-50 cursor-wait' : ''}
              disabled:cursor-not-allowed disabled:opacity-40"
          >
            <div class="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors
              {selectedType === 'vendor' ? 'bg-white/20' : 'bg-white/10 group-hover:bg-white/20'}">
              <svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
              </svg>
            </div>
            <div class="flex-1">
              <h3 class="font-semibold text-white text-lg">Vendor</h3>
              <p class="text-sm text-white/80">Sell at events</p>
            </div>
            {#if selectedType === 'vendor'}
              <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                <svg class="w-4 h-4 text-lime-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/>
                </svg>
              </div>
            {/if}
          </button>
        </div>
      </div>
      
      <!-- Right Side - Registration Form -->
      <div class="w-1/2 bg-white flex items-center justify-center overflow-y-auto px-12">
        <div class="w-full max-w-[500px]">
          {#if !selectedType}
            <!-- Welcome state - no type selected yet -->
            <div class="flex flex-col items-center justify-center text-center py-12">
              <div class="mb-8">
                <div class="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <svg class="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"></path>
                  </svg>
                </div>
                <h2 class="text-3xl font-bold text-gray-900 mb-3">Create Account</h2>
                <p class="text-gray-600">Select an account type to begin</p>
              </div>
              <div class="bg-gray-50 rounded-xl p-6 max-w-sm">
                <p class="text-gray-600 text-sm">
                  Choose from Customer, Loyalty Member, or Vendor account on the left to start your registration.
                </p>
              </div>
            </div>
          {:else}
            <!-- DESKTOP: Registration components rendered at root with fixed positioning -->
            <div class="w-full max-w-[500px]">
              <!-- Placeholder - actual components are fixed positioned at root level -->
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
</div>