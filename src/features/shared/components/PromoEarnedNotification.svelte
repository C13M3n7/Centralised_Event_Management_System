<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { PromoEarnedNotification } from '$features/shared/services/userPromoService';

  export let notifications: PromoEarnedNotification[] = [];
  export let isVisible = false;
  let copiedIndex: number | null = null;
  import { fade, scale } from 'svelte/transition';
  
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && isVisible) handleClose();
  }

  const dispatch = createEventDispatcher<{
    close: void;
    viewPromos: void;
  }>();

  function handleClose() {
    isVisible = false;
    dispatch('close');
  }

  function handleViewPromos() {
    isVisible = false;
    dispatch('viewPromos');
  }

  function formatDiscount(notification: PromoEarnedNotification): string {
    if (notification.discountType === 'percentage') {
      return `${notification.discountValue}% OFF`;
    } else {
      return `RM${notification.discountValue.toFixed(2)} OFF`;
    }
  }

  async function copyCode(code: string, index: number) {
    try {
      await navigator.clipboard.writeText(code);
      copiedIndex = index;
      setTimeout(() => (copiedIndex = null), 1200);
    } catch (e) {
      // no-op
    }
  }
</script>

<svelte:window on:keydown={handleKeydown} />

{#if isVisible && notifications.length > 0}
  <!-- Backdrop -->
  <div class="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" transition:fade>
    <div class="bg-white text-blue-900 rounded-3xl shadow-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto mx-auto ring-1 ring-black/5" transition:scale={{ start: 0.9, duration: 180 }}>
      <!-- Header -->
      <div class="p-6 pb-3 rounded-t-3xl border-b border-gray-100">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center">
              <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clip-rule="evenodd" />
              </svg>
            </div>
            <div>
              <h3 class="text-xl text-black-900 font-extrabold leading-tight">🎉 Congratulations!</h3>
              <p class="text-black-600 text-sm sm:text-base">You've earned {notifications.length} new promo{notifications.length > 1 ? 's' : ''}!</p>
            </div>
          </div>
          <button 
            on:click={handleClose}
            class="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Close notification"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Content -->
      <div class="p-6 space-y-5">
        {#each notifications as notification, i}
          <div class="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-blue-200" transition:fade>
            <!-- Discount + Code row -->
            <div class="flex items-center justify-between gap-3 mb-3">
              <div class="text-blue-800 font-extrabold text-3xl sm:text-4xl tracking-tight">{formatDiscount(notification)}</div>
              <button
                class="shrink-0 bg-blue-600 text-white px-4 py-2 rounded-full text-sm font-semibold shadow hover:bg-blue-700 active:scale-[.98] transition"
                on:click={() => copyCode(notification.promoCode, i)}
                aria-label="Copy promo code"
              >{copiedIndex === i ? 'Copied!' : 'Copy'}</button>
            </div>

            <!-- Promo Code Badge -->
            <div class="flex justify-start mb-3">
              <div class="bg-blue-50 text-blue-700 px-4 py-2 rounded-full text-base font-bold shadow-sm border border-blue-200 select-text">
                {notification.promoCode}
              </div>
            </div>

            <!-- Description -->
            <p class="text-gray-800 text-base leading-relaxed mb-3">{notification.description}</p>

            <!-- Reason / Earned Banner -->
            <div class="bg-indigo-50 border border-indigo-200 rounded-xl p-3">
              <div class="flex items-center gap-2 text-indigo-800">
                <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8.433 7.418c.155-.103.346-.196.567-.267v1.698a2.305 2.305 0 01-.567-.267C8.07 8.34 8 8.114 8 8c0-.114.07-.34.433-.582zM11 12.849v-1.698c.22.071.412.164.567.267.364.243.433.468.433.582 0 .114-.07.34-.433.582a2.305 2.305 0 01-.567.267z" />
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-13a1 1 0 10-2 0v.092a4.535 4.535 0 00-1.676.662C6.602 6.234 6 7.009 6 8c0 .99.602 1.765 1.324 2.246.48.32 1.054.545 1.676.662v1.941c-.391-.127-.68-.317-.843-.504a1 1 0 10-1.51 1.31c.562.649 1.413 1.076 2.353 1.253V15a1 1 0 102 0v-.092a4.535 4.535 0 001.676-.662C13.398 13.766 14 12.991 14 12c0-.99-.602-1.765-1.324-2.246A4.535 4.535 0 0011 9.092V7.151c.391.127.68.317.843.504a1 1 0 101.511-1.31c-.563-.649-1.413-1.076-2.354-1.253V5z" clip-rule="evenodd" />
                </svg>
                <span class="text-sm sm:text-base font-medium">{notification.reason}</span>
              </div>
            </div>
          </div>
        {/each}
      </div>

      <!-- Footer -->
      <div class="p-6 bg-gray-50 rounded-b-3xl">
        <div class="flex flex-col sm:flex-row gap-3">
          <button
            on:click={handleViewPromos}
            aria-disabled="false"
            class="flex-1 bg-blue-600 text-white py-3 px-4 rounded-xl font-semibold shadow hover:bg-blue-700 active:scale-[.99] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
            </svg>
            <span>View My Promos</span>
          </button>
          <button
            on:click={handleClose}
            class="px-6 py-3 bg-white text-gray-800 hover:bg-gray-100 border border-gray-300 rounded-xl font-medium shadow-sm"
          >
            Close
          </button>
        </div>
        
        <p class="text-center text-gray-600 text-xs mt-3">
          Your promos have been automatically added to your profile
        </p>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Smooth entrance animation */
  div.fixed {
    animation: fadeIn 0.3s ease-out;
  }
  
  div.fixed > div {
    animation: slideUp 0.3s ease-out;
  }
  
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  
  @keyframes slideUp {
    from { 
      opacity: 0;
      transform: translateY(20px) scale(0.95);
    }
    to { 
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
</style>