<!-- src/routes/vendor-dashboard/[vendorId]/+page.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { requestNotificationPermissionAndSaveToken } from '$lib/firebase';
  import { page } from '$app/stores';
  import { getFirestore, collection, query, where, onSnapshot, getDocs, doc, getDoc, addDoc, serverTimestamp } from 'firebase/firestore';
  import { showNotificationToast } from '$features/shared/stores/notificationToast';
  import { dashboardNotificationService } from '$features/shared/services/dashboardNotificationService';
  let newOrderSound: HTMLAudioElement | null = null;
  import type { Vendor } from '$features/shared/types/vendor';
  import type { OrderStatus } from '$features/fnb/types/order';
  import { selectedEventId, switchToEvent, initializeEventContext, getUrlWithEventParam } from '$lib/stores/vendorEventContext';

  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId?: string;
  };

  let vendorId = $page.params.vendorId;
  
  // Use centralized event context
  $: currentEventId = $selectedEventId;
  
  // Update event name when selected event changes
  $: if ($selectedEventId && availableEvents.length > 0) {
    const event = availableEvents.find(e => e.id === $selectedEventId);
    currentEventName = event?.title || 'Unknown Event';
  }
  let currentEventName = '';
  let availableEvents: Array<{id: string, title: string, hasMenu: boolean, itemCount: number}> = [];
  let loadingEvents = false;
  let ordersToday = 0;
  let pendingOrders = 0;
  let revenueToday = 0;
  let isLoading = true;
  let error: string | null = null;
  let unsubscribe: () => void;
  let resetTimeout: number;
  let today = new Date().toDateString();
  let previousOrders = new Map<string, OrderStatus>();

  // Recent activities tracking
  let recentActivities: {
    type: 'new_order' | 'status_change';
    orderId: string;
    status?: OrderStatus;
    previousStatus?: OrderStatus;
    timestamp: Date;
    customerName: string;
    amount: number;
    eventName?: string;
  }[] = [];

  // Slide-in notification state
  let showNewOrderNotification = false;
  let newOrderPreview: {
    orderId: string;
    customerName: string;
    items: number;
    total: number;
    timestamp: Date;
  } | null = null;

  // Loading states for buttons
  let loadingStates: Record<string, boolean> = {
    newOrders: false,
    earnings: false,
    menu: false,
    addItem: false,
    orders: false,
    events: false,
    promoCodes: false,
    ordersToday: false,
    pendingOrders: false,
    revenueToday: false
  };

  // Show notification when new order arrives
  function showOrderNotification(orderData: any) {
    newOrderPreview = {
      orderId: orderData.id,
      customerName: orderData.customerName || 'Customer',
      items: orderData.items?.length || 1,
      total: orderData.amount || 0,
      timestamp: new Date()
    };
    showNewOrderNotification = true;
    
    // Auto-hide after 8 seconds
    setTimeout(() => {
      showNewOrderNotification = false;
    }, 8000);
  }

  // Handle button loading states
  function handleButtonClick(buttonKey: string, url: string) {
    loadingStates[buttonKey] = true;
    
    // Navigate - loading state will persist until page actually changes
    window.location.href = url;
  }

  /**
   * Load all events that this vendor is approved for
   */
  const loadAvailableEvents = async () => {
    try {
      loadingEvents = true;
      
      // Get all approved vendor applications for this user
      const applicationsQuery = query(
        collection(getFirestore(), 'vendorApplications'),
        where('userId', '==', vendorId),
        where('status', '==', 'approved')
      );
      
      const applicationsSnapshot = await getDocs(applicationsQuery);
      const eventIds = applicationsSnapshot.docs.map(doc => doc.data().eventId);
      
      // Get event details and order counts
      const events = [];
      for (const eventId of eventIds) {
        try {
          // Get event details
          const eventDoc = await getDoc(doc(getFirestore(), 'events', eventId));
          if (eventDoc.exists()) {
            const eventData = eventDoc.data();
            
            // Count orders for this event
            const ordersQuery = query(
              collection(getFirestore(), 'fnbpayment'),
              where('vendorId', '==', vendorId),
              where('eventId', '==', eventId)
            );
            const ordersSnapshot = await getDocs(ordersQuery);
            
            events.push({
              id: eventId,
              title: eventData?.title || 'Unknown Event',
              hasMenu: true, // Assume vendors have menus for approved events
              itemCount: ordersSnapshot.size
            });
          }
        } catch (err) {
          console.warn('Error loading event details for', eventId, err);
        }
      }
      
      availableEvents = events;
      
      // Update current event name based on selected event
      const currentEvent = events.find(e => e.id === $selectedEventId);
      currentEventName = currentEvent?.title || 'Unknown Event';
      
      console.log('DEBUG: Available events loaded:', events);
    } catch (error) {
      console.error('Error loading available events:', error);
    } finally {
      loadingEvents = false;
    }
  };

  /**
   * Switch to a different event using centralized system
   */
  const switchEvent = async (newEventId: string) => {
    if (newEventId === $selectedEventId) return;
    
    // Use centralized event switching
    switchToEvent(newEventId as string, true);
    
    // Update local event name
    const event = availableEvents.find(e => e.id === newEventId);
    currentEventName = event?.title || 'Unknown Event';
    
    // Reset state and reload data for new event
    ordersToday = 0;
    pendingOrders = 0;
    revenueToday = 0;
    recentActivities = [];
    
    // The onSnapshot listener will automatically pick up the new eventId
    console.log('DEBUG: Switched to event:', $selectedEventId, currentEventName);
  };

  // Helper function to construct URLs with event parameter using centralized system
  function getUrlWithEvent(basePath: string, additionalParams: string = ''): string {
    const urlWithEvent = getUrlWithEventParam(basePath);
    return additionalParams ? `${urlWithEvent}&${additionalParams}` : urlWithEvent;
  }

  // Check if a date is today
  function isToday(dateStr: string) {
    const date = new Date(dateStr);
    return date.toDateString() === today;
  }

  // Get milliseconds until midnight
  function getMsUntilMidnight() {
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0, 0, 0
    );
    return midnight.getTime() - now.getTime();
  }

  // Reset counters at midnight
  function scheduleReset() {
    const msUntilMidnight = getMsUntilMidnight();
    resetTimeout = window.setTimeout(() => {
      today = new Date().toDateString();
      ordersToday = 0;
      revenueToday = 0;
      recentActivities = recentActivities.filter(activity => 
        isToday(activity.timestamp.toString())
      );
      scheduleReset(); // Schedule next reset
    }, msUntilMidnight);
  }

  onMount(async () => {
    // Ensure page starts at top for consistent header appearance
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    
    // Request FCM permission and save token for this vendor
    if (vendorId) {
      requestNotificationPermissionAndSaveToken(vendorId);
      // Start listening for vendor dashboard notifications
      dashboardNotificationService.startListening(vendorId, 'vendor', 'vendor-dashboard');
    }
    
    // Load available events first
    await loadAvailableEvents();
    
    // Initialize centralized event context
    initializeEventContext(vendorId, data.eventId || null, availableEvents);
    
    // Initialize audio for notifications
    try {
      newOrderSound = new Audio('/notification.mp3');
      newOrderSound.preload = 'auto';
      await newOrderSound.load();
    } catch (e) {
      console.error('Sound initialization failed:', e);
      newOrderSound = null;
    }

    scheduleReset();
  });

  // Set up reactive listener that responds to eventId changes
  $: if ($selectedEventId && vendorId) {
    console.log('DEBUG: Setting up listener for event:', $selectedEventId);
    setupOrderListener($selectedEventId, vendorId);
  } else {
    console.log('DEBUG: Waiting for eventId or vendorId:', { selectedEventId: $selectedEventId, vendorId });
  }

  function setupOrderListener(eventId: string, vId: string) {
    // Clean up existing listener
    if (unsubscribe) {
      unsubscribe();
    }

    try {
      const db = getFirestore();
      const paymentsRef = collection(db, 'fnbpayment');

      const ordersQuery = query(
        paymentsRef,
        where('vendorId', '==', vId),
        where('eventId', '==', eventId)
      );

      // Set up real-time listener with error handling
      unsubscribe = onSnapshot(ordersQuery, (snapshot) => {
        // Create a temporary map for this snapshot
        const currentOrders = new Map<string, { status: OrderStatus, name: string, amount: number }>();
        let todayCount = 0;
        let pendingCount = 0;
        let todayRevenue = 0;
        const todayStr = new Date().toDateString();

        // First pass: build current state
        snapshot.forEach((doc) => {
          const order = doc.data();
          const orderId = doc.id;
          currentOrders.set(orderId, {
            status: order.status,
            name: order.name || 'Customer',
            amount: order.amount || 0
          });
        });

        // Second pass: detect changes and update counts
        snapshot.forEach((doc) => {
          const order = doc.data();
          const orderId = doc.id;
          const orderDate = new Date(order.createdAt).toDateString();
          const currentStatus = order.status;

          // Check for status changes
          if (previousOrders.has(orderId)) {
            const previousStatus = previousOrders.get(orderId);
            if (previousStatus !== currentStatus) {
              recentActivities.unshift({
                type: 'status_change',
                orderId: orderId,
                status: currentStatus,
                previousStatus: previousStatus,
                timestamp: new Date(),
                customerName: order.name || 'Customer',
                amount: order.amount || 0,
                eventName: currentEventName
              });
              
              // Store notification in Firestore (top-level) only if not already present
              const dbClient = getFirestore();
              const notificationsRef = collection(dbClient, 'notifications');
              // Check for existing notification
              import('firebase/firestore').then(({ getDocs, query, where }) => {
                getDocs(query(notificationsRef, where('orderId', '==', orderId), where('type', '==', 'status_change'))).then((snapshot) => {
                  if (snapshot.empty) {
                    addDoc(notificationsRef, {
                      vendorId,
                      eventId: data.eventId,
                      orderId,
                      type: 'status_change',
                      message: `Order #${orderId} status changed: ${previousStatus} \u2192 ${currentStatus}`,
                      timestamp: serverTimestamp(),
                      read: false
                    });
                  }
                });
              });
            }
          } else {
            // New order detected
            recentActivities.unshift({
              type: 'new_order',
              orderId: orderId,
              status: currentStatus,
              timestamp: new Date(order.createdAt),
              customerName: order.name || 'Customer',
              amount: order.amount || 0,
              eventName: currentEventName
            });
            
            // Only show toast and write notification for new order if status is 'paid'
            if (currentStatus === 'paid') {
              // Play sound for new order
              if (newOrderSound) {
                try {
                  newOrderSound.currentTime = 0;
                  newOrderSound.play();
                } catch (e) {
                  console.error('Sound play failed:', e);
                }
              }
              
              // Store notification in Firestore (top-level) only if not already present
              const dbClient = getFirestore();
              const notificationsRef = collection(dbClient, 'notifications');
              console.log('🔔 Checking for existing notification for order:', orderId);
              
              import('firebase/firestore').then(({ getDocs, query, where }) => {
                getDocs(query(notificationsRef, where('orderId', '==', orderId), where('type', '==', 'new_order'))).then((snapshot) => {
                  console.log('🔔 Existing notification check result:', { orderId, exists: !snapshot.empty, count: snapshot.size });
                  
                  if (snapshot.empty) {
                    console.log('🔔 Creating new notification for order:', orderId);
                    const notificationData = {
                      vendorId,
                      eventId: data.eventId,
                      orderId,
                      type: 'new_order',
                      message: `New order #${orderId} from ${order.name || 'Customer'} (RM${(order.amount || 0).toFixed(2)})`,
                      timestamp: serverTimestamp(),
                      read: false,
                      clearedAt: null  // Explicitly set clearedAt to null
                    };
                    console.log('🔔 Notification data:', notificationData);
                    
                    addDoc(notificationsRef, notificationData).then((docRef) => {
                      console.log('✅ Notification created successfully:', docRef.id);
                    }).catch((error) => {
                      console.error('❌ Failed to create notification:', error);
                    });
                  } else {
                    console.log('🔕 Notification already exists for order:', orderId);
                  }
                }).catch((error) => {
                  console.error('❌ Failed to check existing notifications:', error);
                });
              }).catch((error) => {
                console.error('❌ Failed to import firebase/firestore:', error);
              });
            }
          }

          // Count today's orders
          if (orderDate === todayStr) {
            todayCount++;
            // Add to revenue if completed today
            if (currentStatus === 'completed') {
              todayRevenue += order.amount || 0;
            }

            // Count orders awaiting preparation (status 'paid')
            if (currentStatus === 'paid') {
              pendingCount++;
            }
          }
        });

        // Update previous orders for next snapshot
        previousOrders = new Map(
          Array.from(currentOrders).map(([id, { status }]) => [id, status])
        );

        // Update reactive variables
        ordersToday = todayCount;
        pendingOrders = pendingCount;
        revenueToday = todayRevenue;
        
        // Sort recentActivities by timestamp (most recent first) and filter for today
        recentActivities = recentActivities
          .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
          .filter(activity => isToday(activity.timestamp.toString()))
          .slice(0, 100);
        
        isLoading = false;
      }, (firestoreError) => {
        // Handle Firebase permission errors gracefully during logout
        console.log('🔄 Firestore listener error (likely due to auth state change):', firestoreError.code);
        
        // Don't show error UI for permission-denied during logout
        if (firestoreError.code === 'permission-denied') {
          console.log('🔄 Permission denied - user likely logging out, stopping listener gracefully');
          // Silently stop the listener and clear loading state
          isLoading = false;
          return;
        }
        
        // For other errors, show the error UI
        console.error('Firestore listener error:', firestoreError);
        error = 'Failed to load orders. Please try again later.';
        isLoading = false;
      });

      scheduleReset();
    } catch (err) {
      console.error('Error setting up listeners:', err);
      error = 'Failed to load orders data';
      isLoading = false;
    }
  }

  onDestroy(() => {
    if (unsubscribe) unsubscribe();
    if (resetTimeout) clearTimeout(resetTimeout);
    dashboardNotificationService.stopListening();
  });
</script>

<svelte:head>
  <title>City Services - Vendor Dashboard</title>
</svelte:head>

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

<!-- Vendor Dashboard Overview with Logo Background -->
<div class="min-h-screen bg-gray-50">
  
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
                href={getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/orders`, 'filter=pending')}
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

  <!-- Hero Section with Vendor Logo Background -->
  <div class="relative h-80 overflow-hidden">
    <!-- Vendor Logo Background Image -->
    <div class="absolute inset-0">
      {#if data.vendorData.logoUrl}
        <!-- Use vendor logo as full background -->
        <div class="w-full h-full relative">
          <img 
            src={data.vendorData.logoUrl} 
            alt={data.vendorData.businessName}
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
    <div class="relative z-10 px-4 sm:px-6 lg:px-12 xl:px-16 pt-32 pb-16">
      <div class="flex items-center justify-between">
        <!-- Left: Greeting and Business Info -->
        <div class="flex items-center space-x-6">
          <!-- Bigger Logo -->
          <div class="w-20 h-20 rounded-2xl bg-white/20 backdrop-blur-md border-2 border-white/40 flex items-center justify-center shadow-xl">
            {#if data.vendorData.logoUrl}
              <img 
                src={data.vendorData.logoUrl} 
                alt={data.vendorData.businessName}
                class="w-full h-full object-cover rounded-2xl"
              />
            {:else}
              <svg class="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            {/if}
          </div>
          
          <!-- Bigger Greeting -->
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-white mb-2">
              Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}! 👋
            </h1>
            <p class="text-white/95 font-semibold text-xl sm:text-2xl">{data.vendorData.businessName}</p>
            <p class="text-white/80 text-base mt-1">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Current Event Section - Always Visible -->
  {#if availableEvents.length > 0}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 -mt-8 relative z-10">
      <div class="bg-white/95 backdrop-blur-sm rounded-2xl p-5 shadow-lg border border-gray-200/60">
        <!-- Current Event Info -->
        <div class="flex items-center justify-between mb-4">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-md">
              <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <p class="text-xs text-gray-500 font-medium">CURRENT EVENT</p>
              <h3 class="text-lg font-bold text-gray-900">{currentEventName || 'Loading...'}</h3>
            </div>
          </div>
          
          <!-- Quick Stats -->
          <div class="flex items-center space-x-4">
            <div class="text-right">
              <p class="text-xs text-gray-500">Today's Orders</p>
              <p class="text-lg font-bold text-blue-600">{ordersToday}</p>
            </div>
            <div class="text-right">
              <p class="text-xs text-gray-500">Revenue</p>
              <p class="text-lg font-bold text-green-600">RM{revenueToday.toFixed(2)}</p>
            </div>
          </div>
        </div>

        {#if availableEvents.length > 1}
          <!-- Event Switching Buttons for Multiple Events -->
          <div class="border-t border-gray-200 pt-4">
            <p class="text-sm text-gray-600 mb-3 font-medium">Your Events ({availableEvents.length}):</p>
            <div class="flex flex-wrap gap-2">
              {#each availableEvents as event}
                <button
                  on:click={() => switchEvent(event.id)}
                  class="px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 touch-manipulation
                    {event.id === currentEventId 
                      ? 'bg-blue-600 text-white shadow-md' 
                      : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300 hover:border-gray-400'}"
                >
                  <div class="flex items-center space-x-2">
                    <span>{event.title}</span>
                    {#if event.itemCount > 0}
                      <span class="{event.id === currentEventId ? 'bg-white/20' : 'bg-gray-100'} px-2 py-0.5 rounded-full text-xs">
                        {event.itemCount}
                      </span>
                    {/if}
                  </div>
                </button>
              {/each}
            </div>
          </div>
        {:else}
          <!-- Single Event Info -->
          <div class="border-t border-gray-200 pt-3">
            <p class="text-xs text-gray-500 text-center">
              You are participating in 1 event
            </p>
          </div>
        {/if}
      </div>
    </div>
  {:else if !loadingEvents}
    <!-- No Events Message -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 -mt-8 relative z-10">
      <div class="bg-yellow-50 backdrop-blur-sm rounded-2xl p-5 shadow-lg border border-yellow-200">
        <div class="flex items-center space-x-3">
          <svg class="w-8 h-8 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <div>
            <p class="font-medium text-gray-900">No Events Yet</p>
            <p class="text-sm text-gray-600">You haven't been approved for any events. Check the Applications page to apply.</p>
          </div>
        </div>
      </div>
    </div>
  {/if}

  <!-- Minimalistic Statistics - Moved Up -->
  {#if isLoading}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mt-6">
      <div class="text-center py-6">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-white mx-auto"></div>
      </div>
    </div>
  {:else if error}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 mt-6">
      <div class="bg-red-50/90 rounded-xl p-3 text-center">
        <p class="text-sm text-red-600">{error}</p>
      </div>
    </div>
  {:else}
    <!-- Clickable Minimalistic Statistics -->
    <div class="px-4 sm:px-6 lg:px-8 mt-6 relative z-10">
      <div class="max-w-7xl mx-auto">
        <div class="grid grid-cols-3 gap-4">
          <!-- Orders Today - Clickable with Light Blue -->
          <button 
            on:click={() => handleButtonClick('ordersToday', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/orders`))}
            disabled={loadingStates.ordersToday}
            class="bg-blue-50 hover:bg-blue-100 rounded-2xl p-6 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 group disabled:opacity-75 disabled:cursor-not-allowed border-2 border-blue-200"
          >
            <div class="text-center">
              <div class="text-4xl font-bold mb-2 text-blue-700">
                {#if loadingStates.ordersToday}
                  <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600 mx-auto"></div>
                {:else}
                  {ordersToday}
                {/if}
              </div>
              <div class="text-sm font-medium text-blue-600">Orders Today</div>
              {#if !loadingStates.ordersToday}
                <div class="text-xs mt-2 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  View All →
                </div>
              {/if}
            </div>
          </button>

          <!-- Pending Orders - Clickable with Light Purple and Urgent Badge -->
          <button 
            on:click={() => handleButtonClick('pendingOrders', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/orders`, 'filter=pending'))}
            disabled={loadingStates.pendingOrders}
            class="bg-purple-50 hover:bg-purple-100 rounded-2xl p-6 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 group relative disabled:opacity-75 disabled:cursor-not-allowed border-2 border-purple-200"
          >
            {#if pendingOrders > 0 && !loadingStates.pendingOrders}
              <div class="absolute -top-2 -right-2 bg-red-500 text-white rounded-full px-3 py-1 text-xs font-bold animate-bounce shadow-md">
                {pendingOrders}
              </div>
            {/if}
            <div class="text-center">
              <div class="text-4xl font-bold mb-2 text-purple-700">
                {#if loadingStates.pendingOrders}
                  <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-purple-600 mx-auto"></div>
                {:else}
                  {pendingOrders}
                {/if}
              </div>
              <div class="text-sm font-medium text-purple-600">Pending</div>
              {#if !loadingStates.pendingOrders}
                {#if pendingOrders > 0}
                  <div class="text-xs mt-2 text-red-600 font-semibold">Action Needed!</div>
                {:else}
                  <div class="text-xs mt-2 text-purple-500 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    All Clear ✨
                  </div>
                {/if}
              {/if}
            </div>
          </button>

          <!-- Revenue Today - Clickable with Light Green -->
          <button 
            on:click={() => handleButtonClick('revenueToday', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/earnings`))}
            disabled={loadingStates.revenueToday}
            class="bg-emerald-50 hover:bg-emerald-100 rounded-2xl p-6 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 group disabled:opacity-75 disabled:cursor-not-allowed border-2 border-emerald-200"
          >
            <div class="text-center">
              <div class="text-4xl font-bold mb-2 text-emerald-700">
                {#if loadingStates.revenueToday}
                  <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-emerald-600 mx-auto"></div>
                {:else}
                  RM{revenueToday.toFixed(0)}
                {/if}
              </div>
              <div class="text-sm font-medium text-emerald-600">Revenue</div>
              {#if !loadingStates.revenueToday}
                <div class="text-xs mt-2 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  View Details →
                </div>
              {/if}
            </div>
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Main Content Area -->
  <div class="px-4 sm:px-6 lg:px-8 mt-8 pb-32 relative z-10">
    <div class="max-w-7xl mx-auto">

      <!-- Quick Actions -->
      <div class="mb-8">
        <div class="flex items-center justify-between mb-6">
          <h2 class="text-2xl font-bold text-gray-900">Quick Actions</h2>
        </div>
        
        <!-- Primary Quick Actions (Main Row) - Colorful Gradients -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
          <!-- New Orders - Light Blue -->
          <button 
            on:click={() => handleButtonClick('newOrders', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/orders`, 'filter=preparing'))}
            disabled={loadingStates.newOrders}
            class="relative bg-blue-50 hover:bg-blue-100 rounded-2xl p-8 shadow-sm hover:shadow-md active:scale-98 transition-all duration-200 group touch-manipulation overflow-hidden disabled:opacity-75 disabled:cursor-not-allowed text-left w-full border-2 border-blue-200"
          >
            {#if pendingOrders > 0 && !loadingStates.newOrders}
              <div class="absolute top-4 right-4 bg-red-500 text-white rounded-full px-4 py-2 shadow-md animate-bounce">
                <span class="font-bold text-sm">{pendingOrders} URGENT</span>
              </div>
            {/if}
            
            {#if loadingStates.newOrders}
              <div class="flex items-center justify-center text-blue-700 py-4">
                <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600 mr-3"></div>
                <span class="text-xl font-medium">Loading...</span>
              </div>
            {:else}
              <div class="flex items-center text-blue-700">
                <div class="w-20 h-20 bg-blue-200/50 rounded-2xl flex items-center justify-center mr-5 group-hover:scale-110 transition-transform shadow-sm">
                  <svg class="w-10 h-10 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l-1 12H6L5 9z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-2xl font-bold mb-1">New Orders</h3>
                  <p class="text-blue-600">{pendingOrders > 0 ? `${pendingOrders} waiting for you!` : 'All orders handled'}</p>
                </div>
              </div>
            {/if}
          </button>

          <!-- Earnings - Light Orange -->
          <button 
            on:click={() => handleButtonClick('earnings', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/earnings`))}
            disabled={loadingStates.earnings}
            class="bg-orange-50 hover:bg-orange-100 rounded-2xl p-8 shadow-sm hover:shadow-md active:scale-98 transition-all duration-200 group touch-manipulation relative overflow-hidden disabled:opacity-75 disabled:cursor-not-allowed text-left w-full border-2 border-orange-200"
          >
            {#if loadingStates.earnings}
              <div class="flex items-center justify-center text-orange-700 py-4">
                <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-orange-600 mr-3"></div>
                <span class="text-xl font-medium">Loading...</span>
              </div>
            {:else}
              <div class="flex items-center text-orange-700 relative z-10">
                <div class="w-20 h-20 bg-orange-200/50 rounded-2xl flex items-center justify-center mr-5 group-hover:scale-110 transition-transform shadow-sm">
                  <svg class="w-10 h-10 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"/>
                  </svg>
                </div>
                <div class="flex-1">
                  <h3 class="text-2xl font-bold mb-1">Earnings</h3>
                  <p class="text-orange-600 text-lg font-semibold">RM{revenueToday.toFixed(2)}</p>
                </div>
              </div>
            {/if}
          </button>
        </div>

        <!-- Secondary Quick Actions Grid - Colorful Pills -->
        <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
          <!-- Menu - Light Blue -->
          <button 
            on:click={() => handleButtonClick('menu', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/menu`))}
            disabled={loadingStates.menu}
            class="bg-blue-50 hover:bg-blue-100 rounded-2xl p-5 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center group touch-manipulation disabled:opacity-75 disabled:cursor-not-allowed border-2 border-blue-200"
          >
            {#if loadingStates.menu}
              <div class="flex items-center justify-center h-16">
                <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-600"></div>
              </div>
            {:else}
              <div class="w-14 h-14 bg-blue-200/50 rounded-xl flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                <svg class="w-7 h-7 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
                </svg>
              </div>
              <p class="font-semibold text-blue-700 text-sm">Menu</p>
            {/if}
          </button>

          <!-- Add Item - Light Green -->
          <button 
            on:click={() => handleButtonClick('addItem', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/menu`))}
            disabled={loadingStates.addItem}
            class="bg-emerald-50 hover:bg-emerald-100 rounded-2xl p-5 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center group touch-manipulation disabled:opacity-75 disabled:cursor-not-allowed border-2 border-emerald-200"
          >
            {#if loadingStates.addItem}
              <div class="flex items-center justify-center h-16">
                <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-600"></div>
              </div>
            {:else}
              <div class="w-14 h-14 bg-emerald-200/50 rounded-xl flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                <svg class="w-7 h-7 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
                </svg>
              </div>
              <p class="font-semibold text-emerald-700 text-sm">Add Item</p>
            {/if}
          </button>

          <!-- Orders - Light Purple -->
          <button 
            on:click={() => handleButtonClick('orders', getUrlWithEvent(`/vendor-dashboard/${data.vendorData.id}/orders`))}
            disabled={loadingStates.orders}
            class="bg-purple-50 hover:bg-purple-100 rounded-2xl p-5 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center group touch-manipulation disabled:opacity-75 disabled:cursor-not-allowed border-2 border-purple-200"
          >
            {#if loadingStates.orders}
              <div class="flex items-center justify-center h-16">
                <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-purple-600"></div>
              </div>
            {:else}
              <div class="w-14 h-14 bg-purple-200/50 rounded-xl flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                <svg class="w-7 h-7 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l-1 12H6L5 9z"/>
                </svg>
              </div>
              <p class="font-semibold text-purple-700 text-sm">Orders</p>
            {/if}
          </button>

          <!-- Events - Light Indigo -->
          <button 
            on:click={() => handleButtonClick('events', `/vendor-dashboard/${data.vendorData.id}/events`)}
            disabled={loadingStates.events}
            class="bg-indigo-50 hover:bg-indigo-100 rounded-2xl p-5 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center group touch-manipulation disabled:opacity-75 disabled:cursor-not-allowed border-2 border-indigo-200"
          >
            {#if loadingStates.events}
              <div class="flex items-center justify-center h-16">
                <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-600"></div>
              </div>
            {:else}
              <div class="w-14 h-14 bg-indigo-200/50 rounded-xl flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                <svg class="w-7 h-7 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                </svg>
              </div>
              <p class="font-semibold text-indigo-700 text-sm">Events</p>
            {/if}
          </button>

          <!-- Promo Codes - Light Pink -->
          <button 
            on:click={() => handleButtonClick('promoCodes', `/vendor-dashboard/${data.vendorData.id}/promocodes`)}
            disabled={loadingStates.promoCodes}
            class="bg-pink-50 hover:bg-pink-100 rounded-2xl p-5 shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 text-center group touch-manipulation disabled:opacity-75 disabled:cursor-not-allowed border-2 border-pink-200"
          >
            {#if loadingStates.promoCodes}
              <div class="flex items-center justify-center h-16">
                <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-pink-600"></div>
              </div>
            {:else}
              <div class="w-14 h-14 bg-pink-200/50 rounded-xl flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                <svg class="w-10 h-10" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><g fill="none" stroke="rgb(219 39 119)" stroke-width="2">
                  <path d="M10.51 3.665a2 2 0 0 1 2.98 0l.7.782a2 2 0 0 0 1.601.663l1.05-.058a2 2 0 0 1 2.107 2.108l-.058 1.049a2 2 0 0 0 .663 1.6l.782.7a2 2 0 0 1 0 2.981l-.782.7a2 2 0 0 0-.663 1.601l.058 1.05a2 2 0 0 1-2.108 2.107l-1.049-.058a2 2 0 0 0-1.6.663l-.7.782a2 2 0 0 1-2.981 0l-.7-.782a2 2 0 0 0-1.601-.663l-1.05.058a2 2 0 0 1-2.107-2.108l.058-1.049a2 2 0 0 0-.663-1.6l-.782-.7a2 2 0 0 1 0-2.981l.782-.7a2 2 0 0 0 .663-1.601l-.058-1.05A2 2 0 0 1 7.16 5.053l1.049.058a2 2 0 0 0 1.6-.663l.7-.782Z"/>
                  <path stroke-linejoin="round" stroke-width="3" d="M9.5 9.5h.01v.01H9.5zm5 5h.01v.01h-.01z"/><path stroke-linecap="round" stroke-linejoin="round" d="m15 9l-6 6"/>
                </g></svg>
              </div>
              <p class="font-semibold text-pink-700 text-sm">Promos</p>
            {/if}
          </button>
        </div>
      </div>
    </div>
  </div>
</div>