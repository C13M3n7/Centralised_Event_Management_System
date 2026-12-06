<script lang="ts">
    import EventHeader from '$features/events/components/EventHeader.svelte';
    import EventTabs from '$features/events/components/EventTabs.svelte';
    import EventAbout from '$features/events/components/EventAbout.svelte';
    import EventProgram from '$features/events/components/EventProgram.svelte';
    import EventSpeakers from '$features/events/components/EventSpeakers.svelte';
    import EventVendors from '$features/events/components/EventVendors.svelte';
    import EventVenue from '$features/events/components/EventVenue.svelte';
    import EventTier from '$features/events/components/EventTier.svelte';
    import type { PageData } from './$types';
    import type { AppEvent } from '$features/shared/types/event'; // Use new event type!
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { onDestroy } from 'svelte';
    import type { EventTab } from '$features/events/types/tab'; // or from EventTabs.svelte
    let activeTab: EventTab = 'about';
    let isBackButtonLoading = false;
    let isGetTicketsLoading = false;

    export let data: PageData;

    let event: AppEvent = data.event; // Consistent event type
    
    // Check for tab query parameter
    $: {
      const tabParam = $page.url.searchParams.get('tab');
      if (tabParam && ['about', 'program', 'speakers', 'vendors', 'map', 'tickets'].includes(tabParam)) {
        activeTab = tabParam as EventTab;
      }
    }
    let showRedirectModal = false;
    let userIdFromUrl = '';
    let pageStoreValue: any;
    let isCreateAccountLoading = false;
    let isLoginLoading = false;
    let isCancelLoading = false;

    // Subscribe to page store for auth status
    const unsubscribe = page.subscribe(value => {
        pageStoreValue = value;
        if (pageStoreValue.url.pathname.startsWith('/user-dashboard/')) {
            const pathParts = pageStoreValue.url.pathname.split('/');
            if (pathParts.length > 2) {
                userIdFromUrl = pathParts[2];
            }
        }
    });

    onDestroy(() => {
        unsubscribe();
    });

    // Check for auth redirect flag
    $: if ($page.url.searchParams.get('fromAuth') === 'true') {
        // Show welcome message (you can implement a toast here)
        console.log("Welcome back! Ready to get your tickets?");
    }

    const handleTicketAction = async () => {
        if ((event as any).soldOut || isGetTicketsLoading) return;
        
        isGetTicketsLoading = true;
        try {
            await new Promise(resolve => setTimeout(resolve, 100));
            
            if (!userIdFromUrl) {
                showRedirectModal = true;
            } else if (event.eventType === 'free' || event.price === 0) {
                goto(`/register?eventId=${event.id}`);
            } else {
                const price = event.price ? event.price.toString() : '0';
                const cleanPrice = price.replace(/\D/g, '');
                goto(`/ticket-payment?event=${encodeURIComponent(event.title)}&type=${event.category}&price=${cleanPrice}`);
            }
        } finally {
            setTimeout(() => {
                isGetTicketsLoading = false;
            }, 300);
        }
    };

    async function proceedToRegister() {
        isCreateAccountLoading = true;
        try {
            const redirectParams = new URLSearchParams();
            redirectParams.set('redirect', `/events/${event.id}`);
            redirectParams.set('eventId', event.id);
            goto(`/auth/register?${redirectParams.toString()}`, { replaceState: true });
        } finally {
            isCreateAccountLoading = false;
        }
    }

    async function proceedToLogin() {
        isLoginLoading = true;
        try {
            const redirectParams = new URLSearchParams();
            redirectParams.set('redirect', `/events/${event.id}`);
            redirectParams.set('eventId', event.id);
            goto(`/auth/login?${redirectParams.toString()}`, { replaceState: true });
        } finally {
            isLoginLoading = false;
        }
    }

    async function handleCancelModal() {
        isCancelLoading = true;
        try {
            await new Promise(resolve => setTimeout(resolve, 100));
            showRedirectModal = false;
        } finally {
            isCancelLoading = false;
        }
    }

    const BOTTOM_PADDING = '88px';
</script>

<svelte:head>
    <title>City Services - {event.title}</title>
    <meta name="description" content={event.description} />
</svelte:head>

<div class="bg-white min-h-screen">
    <!-- Header with back button overlay -->
    <div class="relative w-full">
        <!-- Back Button -->
        <div class="absolute top-4 left-4 sm:left-6 lg:left-8 z-10">
            <button
                on:click={async () => {
                    isBackButtonLoading = true;
                    try {
                        await goto('/events');
                    } finally {
                        setTimeout(() => { isBackButtonLoading = false; }, 100);
                    }
                }}
                disabled={isBackButtonLoading}
                aria-label="Back"
                class="w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-white shadow-md hover:shadow-lg transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {#if isBackButtonLoading}
                    <svg class="animate-spin h-5 w-5 lg:h-6 lg:w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                {:else}
                    <svg class="h-5 w-5 lg:h-6 lg:w-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                    </svg>
                {/if}
            </button>
        </div>
        
        <!-- Header with image and basic info -->
        <EventHeader event={event} />
    </div>

    <!-- Main content area - aligned with back button -->
    <div class="w-full pb-8 lg:pb-32 px-4 sm:px-6 lg:px-8">
        <!-- Tabs navigation -->
        <EventTabs bind:activeTab event={event} />

        <!-- Tab content -->
        <div class="py-3 lg:py-6">
            {#if activeTab === 'about'}
                <EventAbout event={event} />
            {:else if activeTab === 'program'}
                <EventProgram event={event} />
            {:else if activeTab === 'speakers' && (event.category === 'conference' || event.category === 'festival')}
                <EventSpeakers event={event} />
            {:else if activeTab === 'vendors'}
                <EventVendors event={event} />
            {:else if activeTab === 'map'}
                <EventVenue event={event} />
            {:else if activeTab === 'tickets'}
                <EventTier event={event} onTierClick={() => showRedirectModal = true} />
            {/if}
        </div>
    </div>

    <!-- Fixed CTA for all events -->
    <div class="fixed bottom-0 left-0 right-0 px-4 py-4 bg-gradient-to-t from-white via-white/95 to-transparent flex justify-center lg:py-6">
        <button
            on:click={handleTicketAction}
            class={`rounded-full px-6 py-4 lg:px-8 lg:py-5 text-base lg:text-lg font-semibold flex items-center gap-2 shadow-lg w-full max-w-[300px] lg:max-w-md justify-center transition-colors
                ${(event as any).soldOut
                    ? 'bg-gray-400 cursor-not-allowed text-white' 
                    : event.eventType === 'free' || event.price === 0
                        ? 'bg-[rgb(2,74,114)] hover:bg-[rgb(1,54,83)] text-white' 
                        : 'bg-[#84cc16] hover:bg-lime-600 text-white border-2 border-[#84cc16]'}`}
            disabled={(event as any).soldOut || isGetTicketsLoading}
        >
            {#if isGetTicketsLoading}
                <svg class="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
            {:else if (event as any).soldOut}
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M18.364 5.636l-12.728 12.728M5.636 5.636l12.728 12.728" stroke-width="2" />
                </svg>
                Sold Out
            {:else if event.eventType === 'free' || event.price === 0}
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" stroke-width="2" />
                </svg>
                Register Now
            {:else}
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5z" stroke-width="2" />
                </svg>
                Get Tickets
            {/if}
        </button>
    </div>
</div>

<!-- Auth Modal -->
{#if showRedirectModal}
    <div class="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
        <div class="bg-white rounded-xl max-w-sm lg:max-w-md w-full p-6 lg:p-8 animate-fade-in">
            <div class="text-center">
                <svg class="w-12 h-12 lg:w-16 lg:h-16 mx-auto text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <h3 class="mt-4 text-lg lg:text-xl font-medium text-gray-900">Account Required</h3>
                <p class="mt-2 text-sm lg:text-base text-gray-500">
                    You need to register or login to purchase tickets for this event.
                </p>
                <div class="mt-6 flex flex-col space-y-3">
                    <button 
                        on:click={proceedToRegister}
                        disabled={isCreateAccountLoading || isLoginLoading || isCancelLoading}
                        class="w-full bg-emerald-600 text-white py-2.5 rounded-lg font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        {#if isCreateAccountLoading}
                            <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        {/if}
                        <span>Create Account</span>
                    </button>
                    <button 
                        on:click={proceedToLogin}
                        disabled={isCreateAccountLoading || isLoginLoading || isCancelLoading}
                        class="w-full bg-white text-emerald-600 py-2.5 rounded-lg font-medium border border-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        {#if isLoginLoading}
                            <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        {/if}
                        <span>Login Instead</span>
                    </button>
                    <button 
                        on:click={handleCancelModal}
                        disabled={isCreateAccountLoading || isLoginLoading || isCancelLoading}
                        class="w-full bg-white text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        {#if isCancelLoading}
                            <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        {/if}
                        <span>Cancel</span>
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

<style>
    .animate-fade-in {
        animation: fadeIn 0.2s ease-out forwards;
    }
    @keyframes fadeIn {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
    }
</style>