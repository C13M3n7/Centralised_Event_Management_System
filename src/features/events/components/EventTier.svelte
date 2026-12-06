<script lang="ts">
  // Import the AppEvent type so we can type-check the `event` prop
  import type { AppEvent, PricingTier } from '$features/shared/types/event';
  import ImagePreviewModal from './ImagePreviewModal.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  // `event` is passed in as a prop and contains details like pricingTiers and layoutImageUrl/venueMapUrl
  export let event: AppEvent;
  export let onTierClick: ((tier: any) => void) | undefined = undefined;
  
  let showImagePreview = false;
  let userIdFromUrl = '';
  let loadingTierId: string | null = null;
  
  // Check if we're in user dashboard context
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    }
  }
  
  async function handleTierClick(tier: any) {
    const tierId = tier.label || tier.name || 'tier';
    loadingTierId = tierId;
    
    try {
      if (onTierClick) {
        // If parent provides a handler (for showing modal in public route)
        onTierClick(tier);
      } else if (userIdFromUrl) {
        // User dashboard - navigate to ticket payment
        await goto(`/user-dashboard/${userIdFromUrl}/ticket-payment?event=${encodeURIComponent(event.title)}&type=${event.eventType || event.category}&tiers=${encodeURIComponent(JSON.stringify(event.pricingTiers))}&eventId=${event.id}`);
      }
    } finally {
      setTimeout(() => {
        loadingTierId = null;
      }, 300);
    }
  }
</script>

<div class="space-y-6 bg-white rounded-2xl p-6 shadow-sm">
  <!-- =========================== -->
  <!-- Ticket Tiers Section -->
  <!-- =========================== -->
  <div>
    <h2 class="text-xl font-semibold text-gray-900 mb-3">Ticket Tiers</h2>
    {#if event.pricingTiers && event.pricingTiers.length}
      <div class="grid grid-cols-1 gap-4">
        {#each event.pricingTiers as tier}
          {@const tierId = tier.label || (tier as any).name || 'tier'}
          <button
            on:click={() => handleTierClick(tier)}
            disabled={loadingTierId !== null}
            class="bg-[#84cc16] border-2 border-[#84cc16] rounded-xl p-4 hover:bg-lime-600 hover:border-lime-600 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer text-left w-full group shadow-md disabled:opacity-50 disabled:cursor-not-allowed text-white"
          >
            <div class="flex justify-between items-center">
              <div>
                <!-- Tier name -->
                <h3 class="font-semibold text-gray-900 text-lg group-hover:text-emerald-600 transition-colors">
                  {tier.label || (tier as any).name || 'Tier'}
                </h3>
              </div>
              <div class="flex items-center gap-2">
                {#if loadingTierId === tierId}
                  <svg class="animate-spin h-6 w-6 text-emerald-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                {:else}
                  <span class="font-bold text-gray-900 text-lg">
                    RM{typeof tier.price === 'number' ? tier.price : tier.price}
                  </span>
                {/if}
              </div>
            </div>
          </button>
        {/each}
      </div>
    {:else}
      <p class="text-gray-500">No ticket information available yet.</p>
    {/if}
  </div>

  <!-- =========================== -->
  <!-- Seating Layout Section -->
  <!-- =========================== -->
  {#if event.layoutImageUrl || event.venueMapUrl}
    <div>
      <h2 class="text-xl font-semibold text-gray-900 mb-3">Seating Layout</h2>
      <!-- Show layoutImageUrl if present, else venueMapUrl -->
      <button
        class="w-full rounded-lg border border-gray-200 overflow-hidden cursor-pointer hover:shadow-md transition-shadow"
        on:click={() => showImagePreview = true}
        aria-label="Click to view full size"
      >
        <img 
          src={event.layoutImageUrl || event.venueMapUrl}       
          alt="Seating layout"           
          class="w-full"  
        />
      </button>
      <p class="text-xs text-gray-500 text-center mt-2">Click image to view full size</p>
    </div>
  {/if}
</div>

{#if showImagePreview}
  <ImagePreviewModal 
    imageUrl={event.layoutImageUrl || event.venueMapUrl || ''}
    altText="Seating Layout"
    onClose={() => showImagePreview = false}
  />
{/if}