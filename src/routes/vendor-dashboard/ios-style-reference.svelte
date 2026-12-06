<!-- iOS-Style Vendor Dashboard Quick Actions - Complete Design Reference -->

<!-- Enhanced iOS-Style Slide-in New Order Notification -->
{#if showNewOrderNotification && newOrderPreview}
  <div class="fixed top-6 right-6 z-50 transform transition-all duration-700 ease-out {showNewOrderNotification ? 'translate-x-0 opacity-100 scale-100' : 'translate-x-full opacity-0 scale-95'}">
    <div class="bg-white/95 backdrop-blur-xl border border-[#10b982]/20 rounded-2xl shadow-2xl p-5 min-w-80 max-w-sm animate-bounce-gentle">
      <div class="flex items-start">
        <div class="flex-shrink-0">
          <div class="w-12 h-12 bg-[#10b982]/10 rounded-2xl flex items-center justify-center border border-[#10b982]/20">
            <svg class="w-6 h-6 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l-1 12H6L5 9z"/>
            </svg>
          </div>
        </div>
        <div class="ml-3 flex-1">
          <div class="flex items-center justify-between">
            <p class="text-sm font-medium text-[#024a72]">New Order!</p>
            <button 
              on:click={() => showNewOrderNotification = false}
              class="text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Close notification"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
          <p class="text-xs text-gray-500 mb-2">#{newOrderPreview.orderId}</p>
          <div class="text-sm text-gray-700">
            <p class="font-medium">{newOrderPreview.customerName}</p>
            <p class="text-xs text-gray-500">{newOrderPreview.items} item{newOrderPreview.items > 1 ? 's' : ''} • RM{newOrderPreview.total.toFixed(2)}</p>
          </div>
          <div class="mt-4 flex gap-2">
            <a 
              href={`/vendor-dashboard/${data.vendorData.id}/orders?filter=pending`}
              class="text-sm bg-[#10b982] text-white px-4 py-2 rounded-xl hover:bg-[#0d9768] active:scale-95 transition-all duration-200 flex-1 text-center font-medium shadow-sm"
              on:click={() => showNewOrderNotification = false}
            >
              View Order
            </a>
            <button 
              class="text-sm border border-gray-200 text-gray-600 px-4 py-2 rounded-xl hover:bg-gray-50 active:scale-95 transition-all duration-200 font-medium"
              on:click={() => showNewOrderNotification = false}
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- iOS-Style Essential Quick Actions -->
<div class="grid grid-cols-2 md:grid-cols-4 gap-3">
  <!-- Mark Ready - Most Critical (Primary Action) -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/orders?filter=preparing`}
    class="bg-white border border-[#10b982]/20 rounded-2xl p-5 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center group touch-manipulation"
  >
    <div class="w-14 h-14 bg-[#10b982]/10 rounded-2xl flex items-center justify-center mx-auto mb-3 group-hover:bg-[#10b982]/20 transition-all duration-200">
      <svg class="w-7 h-7 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-sm">Mark Ready</p>
    <p class="text-xs text-gray-500 mt-1">Update orders</p>
  </a>

  <!-- Add Item -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/menu/add`}
    class="bg-white border border-gray-200/60 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-[#10b982]/20 active:scale-95 transition-all duration-200 text-center group touch-manipulation"
  >
    <div class="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-3 group-hover:bg-[#10b982]/10 transition-all duration-200">
      <svg class="w-7 h-7 text-gray-500 group-hover:text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-sm">Add Item</p>
    <p class="text-xs text-gray-500 mt-1">New menu item</p>
  </a>

  <!-- View Earnings -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/earnings`}
    class="bg-white border border-gray-200/60 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-[#10b982]/20 active:scale-95 transition-all duration-200 text-center group touch-manipulation"
  >
    <div class="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-3 group-hover:bg-[#10b982]/10 transition-all duration-200">
      <svg class="w-7 h-7 text-gray-500 group-hover:text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-sm">Earnings</p>
    <p class="text-xs text-gray-500 mt-1">Revenue stats</p>
  </a>

  <!-- Apply Events -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/events`}
    class="bg-white border border-gray-200/60 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-[#10b982]/20 active:scale-95 transition-all duration-200 text-center group touch-manipulation"
  >
    <div class="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-3 group-hover:bg-[#10b982]/10 transition-all duration-200">
      <svg class="w-7 h-7 text-gray-500 group-hover:text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-sm">Apply Events</p>
    <p class="text-xs text-gray-500 mt-1">New opportunities</p>
  </a>
</div>

<!-- iOS-Style Secondary Actions -->
<div class="grid grid-cols-2 md:grid-cols-3 gap-3 mt-5">
  <!-- Menu Control -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/menu`}
    class="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-[#10b982]/20 group touch-manipulation"
  >
    <div class="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-2 group-hover:bg-[#10b982]/10 transition-all duration-200">
      <svg class="w-5 h-5 text-gray-500 group-hover:text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-xs">Menu</p>
  </a>

  <!-- Stock Management -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/inventory`}
    class="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-[#10b982]/20 group touch-manipulation"
  >
    <div class="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-2 group-hover:bg-[#10b982]/10 transition-all duration-200">
      <svg class="w-5 h-5 text-gray-500 group-hover:text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-xs">Stock</p>
  </a>

  <!-- Analytics -->
  <a 
    href={`/vendor-dashboard/${data.vendorData.id}/analytics`}
    class="bg-white rounded-2xl p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-[#10b982]/20 group touch-manipulation"
  >
    <div class="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-2 group-hover:bg-[#10b982]/10 transition-all duration-200">
      <svg class="w-5 h-5 text-gray-500 group-hover:text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
      </svg>
    </div>
    <p class="font-semibold text-[#024a72] text-xs">Analytics</p>
  </a>
</div>

<style>
  @keyframes bounce-gentle {
    0%, 20%, 50%, 80%, 100% {
      transform: translateY(0);
    }
    40% {
      transform: translateY(-4px);
    }
    60% {
      transform: translateY(-2px);
    }
  }
  
  .animate-bounce-gentle {
    animation: bounce-gentle 0.8s ease-out;
  }
  
  /* iOS-style touch feedback */
  .touch-manipulation {
    touch-action: manipulation;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
</style>