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
    import type { AppEvent } from '$features/shared/types/event';
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';

    export let data: PageData;

    let event: AppEvent = data.event;
    let userIdFromUrl = '';
    import type { EventTab } from '$features/events/types/tab'; // or from EventTabs.svelte
    let activeTab: EventTab = 'about';
    let isBackButtonLoading = false;
    let isGetTicketsLoading = false;
    
    // Check for tab query parameter
    $: {
      const tabParam = $page.url.searchParams.get('tab');
      if (tabParam && ['about', 'program', 'speakers', 'vendors', 'map', 'tickets'].includes(tabParam)) {
        activeTab = tabParam as EventTab;
      }
    }
    
    $: {
      if ($page.url.pathname.startsWith('/user-dashboard/')) {
        const pathParts = $page.url.pathname.split('/');
        if (pathParts.length > 2) {
          userIdFromUrl = pathParts[2];
        }
      }
    }

    async function handleTicketAction() {
        if (isGetTicketsLoading) return;
        
        isGetTicketsLoading = true;
        try {
            await new Promise(resolve => setTimeout(resolve, 100));
            // Instead of just price, pass pricingTiers as a JSON string and include eventId for promo validation
            goto(`/user-dashboard/${userIdFromUrl}/ticket-payment?event=${encodeURIComponent(event.title)}&type=${event.eventType || 
            event.category}&tiers=${encodeURIComponent(JSON.stringify(event.pricingTiers))}&eventId=${event.id}`);
        } finally {
            setTimeout(() => {
                isGetTicketsLoading = false;
            }, 300);
        }
    }
</script>

<div class="bg-white min-h-screen">
    <div class="relative">
        <div class="absolute top-4 left-4 sm:left-6 lg:left-8 z-10">
            <button
                on:click={async () => {
                    isBackButtonLoading = true;
                    try {
                        await goto(`/user-dashboard/${userIdFromUrl}/events`);
                    } finally {
                        isBackButtonLoading = false;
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
        <EventHeader event={event} />
    </div>
    <div class="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto pb-8 lg:pb-32">
        <EventTabs bind:activeTab event={event} />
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
            {:else if activeTab === 'tickets' && (event.eventType === 'free' || event.eventType === 'paid')}
                <EventTier event={event} />
            {/if}
        </div>
    </div>
    <div class="fixed bottom-0 left-0 right-0 px-4 py-4 bg-gradient-to-t from-white via-white/95 to-transparent flex justify-center lg:py-6">
        <button
            on:click={handleTicketAction}
            disabled={isGetTicketsLoading}
            class="rounded-full px-6 py-4 lg:px-8 lg:py-5 text-base lg:text-lg font-semibold flex items-center gap-2 shadow-lg w-full max-w-[300px] lg:max-w-md justify-center transition-colors bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-70 disabled:cursor-not-allowed"
        >
            {#if isGetTicketsLoading}
                <svg class="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
            {:else}
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5z" stroke-width="2" />
                </svg>
                Get Tickets
            {/if}
        </button>
    </div>
</div>