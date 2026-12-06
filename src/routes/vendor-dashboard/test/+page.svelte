<!-- Test Environment Dashboard - Uses Dummy Data Service -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { page } from '$app/stores';
  import type { Vendor } from '$features/shared/types/vendor';
  import type { OrderStatus } from '$features/fnb/types/order';
  import { dummyMenuService, type DummyOrderActivity, type DummyDashboardStats } from '$features/fnb/services/dummyMenuService';

  // Note: This test page uses dummy data instead of props
  // export let data; // Removed unused export to silence warning

  // Use dummy data service for consistent testing
  let vendorData = dummyMenuService.getVendorData();
  let eventData = dummyMenuService.getEventData();
  let dashboardStats: DummyDashboardStats;
  let recentActivities: DummyOrderActivity[] = [];
  
  let vendorId = vendorData.id;
  let currentEventId = eventData.id;
  let currentEventName = eventData.title;
  let availableEvents = [eventData];
  
  let ordersToday = 0;
  let pendingOrders = 0;
  let revenueToday = 0;
  let isLoading = false;
  let error: string | null = null;
  let today = new Date().toDateString();

  // Load dummy data on mount
  onMount(() => {
    console.log('🧪 TEST VENDOR DASHBOARD: Loading dummy data');
    
    // Get dashboard statistics from dummy service
    dashboardStats = dummyMenuService.getDashboardStats();
    ordersToday = dashboardStats.ordersToday;
    pendingOrders = dashboardStats.pendingOrders;
    revenueToday = dashboardStats.revenueToday;
    
    // Get recent activities from dummy service
    recentActivities = dummyMenuService.getRecentActivities();
    
    console.log('✅ TEST: Dummy vendor dashboard data loaded', {
      vendor: vendorData.businessName,
      event: currentEventName,
      menuItems: dashboardStats.totalMenuItems,
      orders: ordersToday
    });
  });

  // Notification state (disabled for test)
  let showNewOrderNotification = false;
  let newOrderPreview = null;

  // Helper function to construct test URLs (simplified for test environment)
  function getTestUrl(path: string, additionalParams: string = ''): string {
    const testPath = `/vendor-dashboard/test/${path}`;
    return additionalParams ? `${testPath}?${additionalParams}` : testPath;
  }

  // Check if a date is today
  function isToday(dateStr: string) {
    const date = new Date(dateStr);
    return date.toDateString() === today;
  }

  onMount(() => {
    console.log('🧪 TEST DASHBOARD LOADED - Simulating vendor dashboard with test data');
  });

  onDestroy(() => {
    // Cleanup if needed
  });
</script>

<style>
  /* iOS-style touch feedback */
  .touch-manipulation {
    touch-action: manipulation;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
</style>

<!-- Vendor Dashboard Overview with Logo Background -->
<div class="min-h-screen bg-gray-50">

  <!-- Hero Section with Vendor Logo Background -->
  <div class="relative h-80 overflow-hidden">
    <!-- Vendor Logo Background Image -->
    <div class="absolute inset-0">
      {#if vendorData.logoUrl}
        <!-- Use vendor logo as full background -->
        <div class="w-full h-full relative">
          <img 
            src={vendorData.logoUrl} 
            alt={vendorData.businessName}
            class="w-full h-full object-cover scale-110"
          />
          <!-- Light overlay for text readability -->
          <div class="absolute inset-0 bg-gradient-to-br from-black/40 via-black/30 to-black/50"></div>
        </div>
      {:else}
        <!-- Fallback gradient background -->
        <div class="w-full h-full bg-gradient-to-br from-[#10b982] via-[#0ea372] to-[#024a72]"></div>
      {/if}
      
      <!-- Subtle pattern overlay for premium texture -->
      <div class="absolute inset-0" style="background-image: radial-gradient(circle at 1px 1px, rgba(255,255,255,0.1) 1px, transparent 0); background-size: 20px 20px;"></div>
    </div>
    
    <!-- Header Content - Moved Down -->
    <div class="relative z-10 px-4 sm:px-6 lg:px-8 pt-32 pb-16">
      <div class="max-w-7xl mx-auto">
        <div class="flex items-center justify-between">
          <!-- Left: Greeting and Business Info -->
          <div class="flex items-center space-x-4">
            <!-- Compact Logo -->
            <div class="w-14 h-14 rounded-xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-lg">
              {#if vendorData.logoUrl}
                <img 
                  src={vendorData.logoUrl} 
                  alt={vendorData.businessName}
                  class="w-full h-full object-cover rounded-xl"
                />
              {:else}
                <svg class="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              {/if}
            </div>
            
            <!-- Moved Down Greeting -->
            <div>
              <h1 class="text-xl font-bold text-white mb-1">
                Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}! 👋
              </h1>
              <p class="text-white/90 font-semibold text-lg">{vendorData.businessName}</p>
              <p class="text-white/70 text-sm">
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} • Test Mode
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Event Switcher Section (Simplified for Test) -->
  <div class="px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
    <div class="max-w-7xl mx-auto">
      <div class="bg-white/95 backdrop-blur-sm rounded-2xl p-3 shadow-lg border border-gray-200/60">
        <p class="text-sm text-gray-600 text-center">
          Viewing dashboard for: <span class="font-medium text-gray-900">{currentEventName}</span>
          <span class="ml-2 px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full">Test Environment</span>
        </p>
      </div>
    </div>
  </div>

  <!-- Minimalistic Statistics -->
  <div class="px-4 sm:px-6 lg:px-8 mt-6">
    <div class="max-w-7xl mx-auto">
      <div class="bg-white/90 backdrop-blur-sm rounded-2xl p-6 shadow-lg">
        <div class="grid grid-cols-3 gap-6">
          <!-- Orders Today - Clickable -->
          <a href={getTestUrl('orders')} class="text-center group cursor-pointer hover:bg-gray-50 p-3 rounded-xl transition-all duration-200 border border-transparent hover:border-gray-200">
            <div class="text-3xl font-bold text-gray-900 mb-1 group-hover:text-[#10b982] transition-colors duration-200">{ordersToday}</div>
            <div class="text-sm text-gray-600 group-hover:text-gray-800 transition-colors duration-200">Orders Today</div>
            <div class="text-xs text-gray-400 group-hover:text-[#10b982] mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">View All →</div>
          </a>

          <!-- Pending Orders - Clickable with Urgent Messaging -->
          <a href={getTestUrl('orders', 'filter=pending')} class="text-center relative group cursor-pointer hover:bg-red-50 p-3 rounded-xl transition-all duration-200 border border-transparent hover:border-red-200">
            {#if pendingOrders > 0}
              <!-- More prominent notification badge -->
              <div class="absolute -top-3 -right-3 min-w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center text-xs font-bold animate-pulse shadow-lg border-2 border-white">
                {pendingOrders}
              </div>
              <!-- Additional pulsing ring for extra visibility -->
              <div class="absolute -top-3 -right-3 w-6 h-6 bg-red-500 rounded-full animate-ping opacity-75"></div>
            {/if}
            <div class="text-3xl font-bold {pendingOrders > 0 ? 'text-red-600' : 'text-gray-900'} mb-1 group-hover:text-red-700 transition-colors duration-200">{pendingOrders}</div>
            <div class="text-sm text-gray-600 group-hover:text-red-700 transition-colors duration-200">Pending Orders</div>
            {#if pendingOrders > 0}
              <div class="text-xs text-red-500 font-medium mt-1">🔥 Urgent! Customers waiting</div>
              <div class="text-xs text-red-400 group-hover:text-red-600 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">Let's Go! 🚀</div>
            {:else}
              <div class="text-xs text-gray-400 group-hover:text-red-500 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">All caught up! ✨</div>
            {/if}
          </a>

          <!-- Revenue Today - Clickable -->
          <a href={getTestUrl('earnings')} class="text-center group cursor-pointer hover:bg-green-50 p-3 rounded-xl transition-all duration-200 border border-transparent hover:border-green-200">
            <div class="text-3xl font-bold text-green-600 mb-1 group-hover:text-green-700 transition-colors duration-200">RM{revenueToday.toFixed(0)}</div>
            <div class="text-sm text-gray-600 group-hover:text-green-700 transition-colors duration-200">Revenue Today</div>
            <div class="text-xs text-gray-400 group-hover:text-green-600 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">View Details →</div>
          </a>
        </div>
      </div>
    </div>
  </div>

  <!-- Main Content Area -->
  <div class="px-4 sm:px-6 lg:px-8 mt-8 relative z-10">
    <div class="max-w-7xl mx-auto">

      <!-- Quick Actions -->
      <div class="mb-8">
        <div class="flex items-center justify-between mb-6">
          <h2 class="text-xl font-bold text-[#024a72]">Quick Actions</h2>
          <div class="text-sm text-gray-500 bg-white border border-gray-200 px-3 py-1 rounded-full">
            <svg class="w-4 h-4 inline mr-1 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
            </svg>
            Test Essential
          </div>
        </div>
        
        <!-- Primary Quick Actions (Main Row) -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <!-- Mark Orders Ready - Most Critical Action -->
          <a 
            href={getTestUrl('orders', 'filter=preparing')}
            class="relative bg-gradient-to-r from-[#10b982] to-[#0ea372] rounded-2xl p-6 shadow-lg hover:shadow-xl active:scale-95 transition-all duration-200 group touch-manipulation overflow-hidden"
          >
            {#if pendingOrders > 0}
              <!-- Enhanced prominent notification badge -->
              <div class="absolute top-3 right-3 bg-yellow-400 text-red-900 rounded-full px-4 py-2 backdrop-blur-sm shadow-lg border-2 border-white">
                <span class="font-bold text-sm">{pendingOrders} TEST!</span>
              </div>
              <!-- Pulsing alert ring -->
              <div class="absolute top-3 right-3 w-16 h-8 bg-yellow-400 rounded-full animate-ping opacity-40"></div>
            {/if}
            <div class="flex items-center justify-between text-white">
              <div class="flex items-center">
                <div class="w-16 h-16 bg-white/25 backdrop-blur-sm rounded-2xl flex items-center justify-center mr-4 group-hover:scale-110 transition-transform shadow-lg border border-white/30">
                  <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l-1 12H6L5 9z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-xl font-bold mb-1">Test Orders</h3>
                  <p class="text-white/90 text-sm">{pendingOrders > 0 ? 'Test orders waiting!' : 'All test orders handled'}</p>
                </div>
              </div>
            </div>
          </a>

          <!-- View Earnings -->
          <a 
            href={getTestUrl('earnings')}
            class="bg-gradient-to-r from-yellow-500 to-orange-500 rounded-2xl p-6 shadow-lg hover:shadow-xl active:scale-95 transition-all duration-200 group touch-manipulation relative overflow-hidden"
          >
            <div class="flex items-center text-white relative z-10">
              <div class="w-16 h-16 bg-white/25 backdrop-blur-sm rounded-2xl flex items-center justify-center mr-4 group-hover:scale-110 transition-transform shadow-lg border border-white/30">
                <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"/>
                </svg>
              </div>
              <div class="flex-1">
                <h3 class="text-xl font-bold mb-1">Test Earnings</h3>
                <p class="text-white/90 text-sm">Today: RM{revenueToday.toFixed(2)}</p>
              </div>
            </div>
            
            <!-- Decorative gradient overlay -->
            <div class="absolute inset-0 bg-gradient-to-r from-transparent to-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
          </a>
        </div>

        <!-- Secondary Quick Actions Grid -->
        <div class="grid grid-cols-2 md:grid-cols-5 gap-3 mt-5">
          <!-- Menu Management -->
          <a 
            href={getTestUrl('menu')}
            class="bg-white rounded-2xl p-3 md:p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-blue-300 group touch-manipulation"
            title="Menu Management"
          >
            <div class="w-10 h-10 md:w-12 md:h-12 bg-blue-100 rounded-xl flex items-center justify-center mx-auto mb-2 md:mb-3 group-hover:bg-blue-200 transition-all duration-200 group-hover:scale-110">
              <svg class="w-5 h-5 md:w-6 md:h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
              </svg>
            </div>
            <p class="font-semibold text-[#024a72] text-xs md:text-sm hidden sm:block">Menu</p>
            <p class="text-xs text-gray-500 mt-1 hidden lg:block">Manage items</p>
          </a>

          <!-- Add New Item -->
          <a 
            href={getTestUrl('menu')}
            class="bg-white rounded-2xl p-3 md:p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-green-300 group touch-manipulation"
            title="Add New Menu Item"
          >
            <div class="w-10 h-10 md:w-12 md:h-12 bg-green-100 rounded-xl flex items-center justify-center mx-auto mb-2 md:mb-3 group-hover:bg-green-200 transition-all duration-200 group-hover:scale-110">
              <svg class="w-5 h-5 md:w-6 md:h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
              </svg>
            </div>
            <p class="font-semibold text-[#024a72] text-xs md:text-sm hidden sm:block">Add Item</p>
            <p class="text-xs text-gray-500 mt-1 hidden lg:block">New menu item</p>
          </a>

          <!-- All Orders -->
          <a 
            href={getTestUrl('orders')}
            class="bg-white rounded-2xl p-3 md:p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-purple-300 group touch-manipulation"
            title="View All Orders"
          >
            <div class="w-10 h-10 md:w-12 md:h-12 bg-purple-100 rounded-xl flex items-center justify-center mx-auto mb-2 md:mb-3 group-hover:bg-purple-200 transition-all duration-200 group-hover:scale-110">
              <svg class="w-5 h-5 md:w-6 md:h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l-1 12H6L5 9z"/>
              </svg>
            </div>
            <p class="font-semibold text-[#024a72] text-xs md:text-sm hidden sm:block">Orders</p>
            <p class="text-xs text-gray-500 mt-1 hidden lg:block">View all</p>
          </a>

          <!-- Apply for Events -->
          <a 
            href={getTestUrl('events')}
            class="bg-white rounded-2xl p-3 md:p-4 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center border border-gray-200/60 hover:border-indigo-300 group touch-manipulation"
            title="Apply for Events"
          >
            <div class="w-10 h-10 md:w-12 md:h-12 bg-indigo-100 rounded-xl flex items-center justify-center mx-auto mb-2 md:mb-3 group-hover:bg-indigo-200 transition-all duration-200 group-hover:scale-110">
              <svg class="w-5 h-5 md:w-6 md:h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
            </div>
            <p class="font-semibold text-[#024a72] text-xs md:text-sm hidden sm:block">Events</p>
            <p class="text-xs text-gray-500 mt-1 hidden lg:block">Apply now</p>
          </a>
        </div>
      </div>

      <!-- Recent Activity Section -->
      <div class="bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden">
        <div class="p-6">
          <h2 class="text-xl font-bold text-[#024a72] mb-4">Recent Test Orders</h2>
          {#if recentActivities.length === 0}
            <div class="text-center py-8">
              <div class="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <svg class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l-1 12H6L5 9z"/>
                </svg>
              </div>
              <p class="text-gray-500">No test orders yet</p>
              <p class="text-sm text-gray-400 mt-1">Test orders will appear here</p>
            </div>
          {:else}
            <div class="space-y-3">
              {#each recentActivities.slice(0, 5) as activity}
                <div class="flex items-center p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                  <div class="flex-shrink-0 mr-3">
                    {#if activity.type === 'new_order'}
                      <div class="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                        <svg class="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                        </svg>
                      </div>
                    {:else}
                      <div class="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                        <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/>
                        </svg>
                      </div>
                    {/if}
                  </div>
                  <div class="flex-1">
                    <p class="text-sm font-medium text-gray-900">
                      {#if activity.type === 'new_order'}
                        Test order from {activity.customerName}
                      {:else}
                        Test order #{activity.orderId} updated
                      {/if}
                    </p>
                    <p class="text-xs text-gray-500">
                      RM{activity.amount.toFixed(2)} • {activity.timestamp.toLocaleTimeString()}
                      {#if activity.eventName}
                        <span class="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                          {activity.eventName}
                        </span>
                      {/if}
                    </p>
                  </div>
                  <div class="text-xs text-gray-400">
                    {activity.timestamp.toLocaleDateString()}
                  </div>
                </div>
              {/each}
            </div>
            <div class="mt-4 text-center">
              <a 
                href={getTestUrl('orders')}
                class="text-sm text-[#10b982] hover:text-[#0d9768] font-medium"
              >
                View all test orders →
              </a>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
</div>