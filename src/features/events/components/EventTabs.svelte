<script lang="ts">
  import type { AppEvent } from '$features/shared/types/event';
  import { onMount } from 'svelte';
  import { vendorCoreService } from '$features/fnb/services/vendors/vendorCoreService';

  // Tab type for definition
  type EventTab =
    | 'about'
    | 'program'
    | 'speakers'
    | 'vendors'
    | 'map'
    | 'tickets';

  type Tab = {
    id: EventTab;
    label: string;
    icon: string;
  };

  export let event: AppEvent;
  export let activeTab: EventTab;

  let hasVendors = false;
  let loading = true;

  // Check if vendors exist from event data first, then fetch if needed
  $: {
    // First check if vendors are already in the event data
    if (event.vendors && Array.isArray(event.vendors) && event.vendors.length > 0) {
      hasVendors = true;
      loading = false;
      console.log('Vendors found in event data:', event.vendors.length);
    }
  }

  onMount(async () => {
    // Only fetch if not already found in event data
    if (!hasVendors && event.id) {
      try {
        const vendors = await vendorCoreService.getVendorsByEvent(event.id);
        hasVendors = vendors.length > 0;
        console.log('Vendors check:', { eventId: event.id, vendorCount: vendors.length, hasVendors });
      } catch (err) {
        console.error('Error checking vendors:', err);
        hasVendors = false;
      } finally {
        loading = false;
      }
    }
  });

  // Make getTabs reactive to hasVendors changes
  $: getTabs = () => {
    // Base tabs for all event types
    const baseTabs: Tab[] = [
      { 
        id: 'about',
        label: 'About',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M12 6v4"></path>
          <path d="M12 16v-4"></path>
        </svg>`
      }
    ];

    // Add program tab if schedule exists
    const hasProgram = event.schedule && event.schedule.length > 0;
    if (hasProgram) {
      baseTabs.push({
        id: 'program',
        label: event.category === 'festival' ? 'Programs' : 'Program',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
        </svg>`
      });
    }

    // Add speakers tab for conferences and festivals
    const hasSpeakers = (event.performers && event.performers.length > 0) || 
                        (event.speakers && event.speakers.length > 0);
    if ((event.category === 'conference' || event.category === 'festival') && hasSpeakers) {
      baseTabs.push({
        id: 'speakers',
        label: 'Speakers',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <path d="M23 21v-2a4 4 0 00-3-3.87"></path>
          <path d="M16 3.13a4 4 0 010 7.75"></path>
        </svg>`
      });
    }

    // Add vendors tab for festivals
    if (event.category === 'festival' && event.performers && event.performers.length > 0) {
      baseTabs.push({
        id: 'vendors',
        label: 'Vendors',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path>
        </svg>`
      });
    }

    // Add "Vendors" tab if event has vendors in Firestore (for any event type)
    if (hasVendors) {
      baseTabs.push({
        id: 'vendors',
        label: 'Vendors',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"></path>
          <polyline points="9 22 9 12 15 12 15 22"></polyline>
        </svg>`
      });
    }

    // Add map tab if layout or venue map exists, but **not for concerts**
    if (
      event.category !== 'concert' &&
      (event.layoutImageUrl || event.venueMapUrl)
    ) {
      baseTabs.push({
        id: 'map',
        label: 'Map',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"></path>
          <path d="M12 13a3 3 0 100-6 3 3 0 000 6z"></path>
        </svg>`
      });
    }

    // Add tickets tab for all paid events (any category with pricing tiers)
    if (event.eventType === 'paid' || (event.pricingTiers && event.pricingTiers.length > 0)) {
      baseTabs.push({ 
        id: 'tickets',
        label: 'Tickets',
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"></path>
              <path d="M13 5v2"></path>
              <path d="M13 17v2"></path>
              <path d="M13 11v2"></path>
            </svg>`
      });
    }

    return baseTabs;
  };

  // Reactive tabs that updates when hasVendors changes
  $: tabs = getTabs();

</script>

<div class="flex bg-white mx-4 mt-4 rounded-full shadow-sm p-2 overflow-x-auto" role="tablist">
  {#each tabs as tab (tab.id)}
    <button
      on:click={() => activeTab = tab.id}
      class="flex-1 py-2 px-3 text-sm font-medium rounded-full transition-colors duration-200 flex justify-center items-center gap-1.5 min-w-max"
      class:bg-gray-100={activeTab === tab.id}
      class:text-[#84cc16]={activeTab === tab.id}
      class:text-gray-600={activeTab !== tab.id}
      role="tab"
      aria-selected={activeTab === tab.id}
    >
      {@html tab.icon}
      <span>{tab.label}</span>
    </button>
  {/each}
</div>