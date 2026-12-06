<!-- src\features\profile\components\OrderCard.svelte -->
<script lang="ts">
    export let order: {
      id: string;
      vendor: {
        name: string;
        image?: string;
      };
      date: string;
      status: 'completed' | 'preparing' | 'delivered' | 'cancelled';
      amount: number;
      items: number;
      canReview: boolean;
    };
  
    const statusColors = {
      completed: 'bg-emerald-100 text-emerald-800',
      preparing: 'bg-blue-100 text-blue-800',
      delivered: 'bg-purple-100 text-purple-800',
      cancelled: 'bg-red-100 text-red-800'
    };
  
    const statusLabels = {
      completed: 'Completed',
      preparing: 'Preparing',
      delivered: 'Delivered',
      cancelled: 'Cancelled'
    };
  </script>
  
  <div class="bg-white rounded-xl shadow-sm overflow-hidden transition-all hover:shadow-md">
    <div class="p-4 border-b border-gray-100 flex items-center gap-4">
      {#if order.vendor.image}
        <img src={order.vendor.image} alt={order.vendor.name} class="w-12 h-12 rounded-full object-cover" />
      {:else}
        <div class="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
          <svg class="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
      {/if}
      
      <div class="flex-1">
        <h3 class="font-medium text-gray-900">{order.vendor.name}</h3>
        <p class="text-sm text-gray-500">Order #{order.id}</p>
      </div>
      
      <span class={`text-xs px-2 py-1 rounded-full ${statusColors[order.status]}`}>
        {statusLabels[order.status]}
      </span>
    </div>
    
    <div class="p-4 flex justify-between items-center">
      <div>
        <p class="text-sm text-gray-500">{order.date}</p>
        <p class="text-sm text-gray-500">{order.items} {order.items === 1 ? 'item' : 'items'}</p>
      </div>
      
      <div class="text-right">
        <p class="font-semibold text-gray-900">RM{order.amount.toFixed(2)}</p>
        <a 
          href={`/profile/orders/fnb/${order.id}`} 
          class="text-sm text-emerald-600 hover:text-emerald-700 transition-colors"
        >
          View details
        </a>
      </div>
    </div>
    
    {#if order.canReview}
      <div class="border-t border-gray-100 p-4 bg-gray-50">
        <button 
          class="w-full border border-gray-300 text-gray-900 py-2 rounded-lg font-medium hover:bg-gray-50 transition-colors"
          on:click={() => console.log('Review order', order.id)}
        >
          Rate & Review
        </button>
      </div>
    {/if}
  </div>