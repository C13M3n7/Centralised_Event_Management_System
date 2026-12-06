<script lang="ts">
  import { goto } from '$app/navigation';
  import { pendingOrders, type PendingOrder } from '$features/fnb/stores/pendingOrdersStore';
  import { slide } from 'svelte/transition';
  import { onMount, onDestroy } from 'svelte';
  import { db } from '$lib/firebase';
  import { doc, getDoc } from 'firebase/firestore';
  
  $: orders = $pendingOrders;
  $: hasOrders = orders.length > 0;

  let verificationInterval: ReturnType<typeof setInterval> | null = null;

  // Verify if orders still exist in Firestore
  async function verifyOrdersExist() {
    const currentOrders = $pendingOrders;
    if (currentOrders.length === 0) return;

    console.log('[PendingOrderNotification] Verifying', currentOrders.length, 'orders...');

    for (const order of currentOrders) {
      try {
        const docRef = doc(db, 'fnbpayment', order.paymentId);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
          console.log('[PendingOrderNotification] Order no longer exists, removing:', order.paymentId);
          pendingOrders.removeOrder(order.paymentId);
        } else {
          // Check if status has changed from pending
          const data = docSnap.data();
          if (data.status && data.status !== 'pending') {
            console.log('[PendingOrderNotification] Order status changed to', data.status, ', removing:', order.paymentId);
            pendingOrders.removeOrder(order.paymentId);
          }
        }
      } catch (error) {
        console.error('[PendingOrderNotification] Error verifying order:', order.paymentId, error);
      }
    }
  }

  onMount(() => {
    // Verify immediately on mount
    verifyOrdersExist();

    // Set up periodic verification every 10 seconds
    verificationInterval = setInterval(() => {
      verifyOrdersExist();
    }, 10000); // Check every 10 seconds

    console.log('[PendingOrderNotification] Started order verification');
  });

  onDestroy(() => {
    if (verificationInterval) {
      clearInterval(verificationInterval);
      console.log('[PendingOrderNotification] Stopped order verification');
    }
  });

  function handleClick(order: PendingOrder) {
    // Build confirmation URL based on whether it's a user dashboard order
    const baseUrl = order.userId 
  ? `/fnb-payment/confirmation`
  : `/fnb-payment/confirmation`;
    
    const params = new URLSearchParams();
    params.set('payment_id', order.paymentId);
    params.set('method', order.method);
    if (order.tableCode) params.set('tableCode', order.tableCode);
    if (order.tableId) params.set('tableId', order.tableId);
    if (order.eventId) params.set('eventId', order.eventId);
    if (order.vendorId) params.set('vendorId', order.vendorId);
    
    goto(`${baseUrl}?${params.toString()}`);
  }

  function formatTime(timeString: string): string {
    try {
      const date = new Date(timeString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      
      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return date.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }
</script>

{#if hasOrders}
  <div 
    class="fixed bottom-4 right-4 w-80 max-w-[calc(100vw-2rem)] z-40"
    transition:slide={{ duration: 300 }}
  >
    {#each orders as order (order.paymentId)}
      <button
        on:click={() => handleClick(order)}
        class="w-full mb-2 bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-lg shadow-lg p-3 active:scale-[0.98] transition-transform hover:shadow-xl"
        transition:slide={{ duration: 200 }}
      >
        <div class="flex items-start gap-2">
          <!-- Pulsing Cash Icon -->
          <div class="flex-shrink-0">
            <div class="relative">
              <div class="absolute inset-0 bg-white/30 rounded-full animate-ping"></div>
              <div class="relative w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
          </div>

          <!-- Order Info -->
          <div class="flex-1 text-left min-w-0">
            <div class="flex items-center justify-between mb-0.5">
              <p class="font-bold text-xs">Pending Cash Payment</p>
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
              </svg>
            </div>
            <p class="text-xs text-white/90 mb-0.5 truncate">{order.vendorName}</p>
            <div class="flex items-center justify-between">
              <p class="text-sm font-semibold">RM{order.totalAmount.toFixed(2)}</p>
              <p class="text-xs text-white/80">{formatTime(order.orderTime)}</p>
            </div>
          </div>
        </div>
      </button>
    {/each}
  </div>
{/if}

<style>
  @keyframes ping {
    75%, 100% {
      transform: scale(2);
      opacity: 0;
    }
  }
  
  .animate-ping {
    animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
  }
</style>
