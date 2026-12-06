<!-- src/features/vendorDashboard/components/OrderCard.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  
  export let order: any;
  export let showTimer = false;
  export let isUrgent = false;
  export let onAccept: (() => void) | null = null;
  export let onComplete: (() => void) | null = null;
  export let onPickedUp: (() => void) | null = null;
  export let showCustomerName = false;
  
  // Live timer
  let waitTime = 0;
  let timerInterval: any;
  
  onMount(() => {
    if (showTimer && order.createdAt) {
      updateTimer();
      timerInterval = setInterval(updateTimer, 60000); // Update every minute
    }
  });
  
  onDestroy(() => {
    if (timerInterval) clearInterval(timerInterval);
  });
  
  function updateTimer() {
    const now = new Date().getTime();
    const orderTime = order.createdAt.toDate ? order.createdAt.toDate().getTime() : order.createdAt;
    waitTime = Math.floor((now - orderTime) / 60000); // minutes
  }
  
  // Color coding based on wait time - FIXED: Only affect timer, not entire card
  $: urgencyLevel = (waitTime > 15 || isUrgent) ? 'urgent' : waitTime > 10 ? 'warning' : 'normal';
  
  // Status-based styling
  $: isNewOrder = order.status === 'pending' || order.status === 'paid';
  $: isPreparing = order.status === 'preparing';
  $: isCompleted = order.status === 'completed';
  
  // Status display text and colors
  $: statusDisplay = (() => {
    switch (order.status) {
      case 'pending':
        return { text: 'Pending (Cash)', bg: 'bg-yellow-100', textColor: 'text-yellow-800', border: 'border-yellow-200' };
      case 'paid':
        return { text: 'Paid', bg: 'bg-purple-100', textColor: 'text-purple-800', border: 'border-purple-200' };
      case 'preparing':
        return { text: 'Preparing', bg: 'bg-blue-100', textColor: 'text-blue-800', border: 'border-blue-200' };
      case 'completed':
        return { text: 'Ready', bg: 'bg-lime-100', textColor: 'text-lime-800', border: 'border-lime-200' };
      default:
        return { text: order.status, bg: 'bg-gray-100', textColor: 'text-gray-800', border: 'border-gray-200' };
    }
  })();

  // FIXED: Simplified border logic - only based on status, not urgency
  $: cardBorderClass = (() => {
    if (isNewOrder) return 'border-blue-200';
    if (isPreparing) return 'border-purple-200';
    if (isCompleted) return 'border-emerald-200';
    return 'border-gray-200';
  })();

  // FIXED: Remove red background logic for urgent orders
  $: cardBackgroundClass = 'bg-white';
</script>

<div 
  class="rounded-2xl border-2 transition-all hover:shadow-md p-5 {cardBackgroundClass} {cardBorderClass}"
>
  <!-- Header: Order #, Status, and Time -->
  <div class="flex justify-between items-start mb-4">
    <div class="flex items-center gap-2">
      <span 
        class="text-xl font-semibold"
        class:text-blue-600={isNewOrder}
        class:text-purple-600={isPreparing}
        class:text-emerald-600={isCompleted}
      >
        #{order.orderNumber || order.id.slice(-6).toUpperCase()}
      </span>
      
      <!-- STATUS BADGE -->
      <span class="text-xs font-medium px-2.5 py-1 rounded-full border {statusDisplay.bg} {statusDisplay.textColor} {statusDisplay.border}">
        {statusDisplay.text}
      </span>
    </div>
    
    {#if showTimer}
      <div 
        class="text-xs font-medium px-3 py-1.5 rounded-full"
        class:bg-red-100={urgencyLevel === 'urgent'}
        class:text-red-700={urgencyLevel === 'urgent'}
        class:bg-orange-100={urgencyLevel === 'warning'}
        class:text-orange-700={urgencyLevel === 'warning'}
        class:bg-gray-100={urgencyLevel === 'normal'}
        class:text-gray-700={urgencyLevel === 'normal'}
      >
        {waitTime}m
      </div>
    {/if}
  </div>
  
  <!-- Customer Name (if applicable) -->
  {#if showCustomerName && (order.customerName || order.name)}
    <div class="text-sm mb-3 text-gray-600">
      {order.customerName || order.name}
    </div>
  {/if}
  
  <!-- Table Information -->
  {#if order.tableId || order.tableCode}
    <div class="mb-3 flex items-center gap-2">
      <span class="text-xs font-medium px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
        Table: {order.tableId || order.tableCode}
      </span>
      {#if order.tableCode && order.tableId && order.tableCode !== order.tableId}
        <span class="text-xs text-gray-500">({order.tableCode})</span>
      {/if}
    </div>
  {/if}
  
  <!-- Items List -->
  <div class="space-y-2.5 mb-4">
    {#each (order.items || []) as item}
      <div class="text-sm">
        <div class="flex items-start gap-2">
          <span class="font-semibold text-gray-900 min-w-[2rem]">{item.quantity}×</span> 
          <span class="flex-1 text-gray-700 font-medium">{item.name}</span>
        </div>
        
        {#if item.variants && item.variants.length > 0}
          <div class="text-xs text-gray-500 ml-8 mt-0.5">
            {item.variants.map((v: any) => v.name).join(', ')}
          </div>
        {/if}
        
        {#if item.customizations && item.customizations.length > 0}
          <div class="text-xs text-gray-500 ml-8 mt-0.5">
            {item.customizations.join(', ')}
          </div>
        {/if}
        
        {#if item.notes || item.note}
          <div class="text-xs text-amber-700 ml-8 bg-amber-50 px-3 py-1.5 rounded-lg mt-1.5 border border-amber-200">
            {item.notes || item.note}
          </div>
        {/if}
      </div>
    {/each}
  </div>
  
  <!-- Total -->
  <div class="text-base font-semibold mb-4 pt-3 border-t border-gray-100 text-gray-900">
    RM {(order.totalAmount || order.amount || 0).toFixed(2)}
  </div>
  
  <!-- Quick Actions -->
  <div class="flex gap-2">
    {#if (order.status === 'pending' || order.status === 'paid') && onAccept}
      <button
        on:click={onAccept}
        class="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-4 rounded-xl font-medium transition-colors text-sm shadow-sm"
      >
        Accept
      </button>
    {:else if order.status === 'preparing' && onComplete}
      <button
        on:click={onComplete}
        class="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-2.5 px-4 rounded-xl font-medium transition-colors text-sm shadow-sm"
      >
        Mark as Ready
      </button>
    {:else if order.status === 'completed'}
      {#if onPickedUp}
        <button
          on:click={onPickedUp}
          class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 rounded-xl font-medium transition-colors text-sm shadow-sm"
        >
          Mark as Picked Up
        </button>
      {:else}
        <div class="flex-1 bg-emerald-100 text-emerald-700 py-2.5 px-4 rounded-xl font-medium text-center text-sm">
          Ready for Pickup
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  @media (max-width: 640px) {
    /* Mobile optimizations */    
    button {
      min-height: 48px; /* Touch-friendly */
    }
  }
</style>