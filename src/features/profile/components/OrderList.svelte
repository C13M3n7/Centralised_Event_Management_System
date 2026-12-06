<!-- List of F&B Orders -->
<!-- src/features/profile/components/OrderList.svelte  -->
<script lang="ts">
    import type { Order } from '$features/profile/types/order';
    
    export let orders: Order[];
    export let type: 'fnb' | 'tickets';
    export let emptyMessage: string = 'No orders found';
</script>

<div class="divide-y divide-gray-100">
    {#each orders as order}
        <a 
            href={`/profile/orders/${type}/${order.id}`} 
            class="block px-6 py-4 hover:bg-gray-50 active:bg-gray-100 transition-colors"
        >
            <div class="flex items-start justify-between">
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium text-gray-900 truncate">
                        {order.vendor.name}
                    </p>
                    <p class="text-xs text-gray-500 mt-1">
                        {new Date(order.date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric'
                        })}
                    </p>
                      
                </div>
                
                <div class="ml-4 flex-shrink-0 flex flex-col items-end">
                    <p class="text-sm font-medium text-gray-900">
                        RM{order.total.toFixed(2)}
                    </p>
                    <span class={`mt-1 text-xs px-2 py-0.5 rounded-full 
                        ${order.status === 'completed' ? 'bg-green-100 text-green-800' : 
                          order.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                          'bg-blue-100 text-blue-800'}`}>
                        {order.status}
                    </span>
                </div>
            </div>
        </a>
    {:else}
        <div class="px-6 py-12 text-center">
            <svg class="mx-auto h-12 w-12 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <h3 class="mt-2 text-sm font-medium text-gray-900">{emptyMessage}</h3>
        </div>
    {/each}
</div>