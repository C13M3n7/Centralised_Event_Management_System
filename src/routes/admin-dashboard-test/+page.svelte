<!-- src\routes\admin-dashboard-test\+page.svelte -->
<script lang="ts">
  import { goto } from '$app/navigation';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
  import { addDoc, collection, db, serverTimestamp } from '$lib/firebase';
  import { getFirestore, getDocs, query, where } from 'firebase/firestore';
  import { onMount, onDestroy } from 'svelte';
  import VendorFormBuilder from '$features/adminDashboard/components/VendorFormBuilder.svelte';
  import { eventService } from '$features/events/services/eventService';
  import { vendorFormBuilderService } from '$features/adminDashboard/services/vendorFormService';
  import VendorManager from '$features/adminDashboard/components/VendorManager.svelte'

  console.group('[Admin Test Page] Initializing');
  let showLoading = false; // No loading needed for test environment
  let authError: string | null = null;
  let authChecked = true; // Always checked in test environment
  let showNotificationModal = false;
  
  // Dashboard analytics variables
  let totalUsers = 0;
  let activeEvents = 0;
  let registeredVendors = 0;
  let monthlyRevenue = '$0K';
  let dataLoading = true;
  
  // Notification form variables
  let notificationTitle = '';
  let notificationMessage = '';
  let targetDashboards: string[] = []; // Changed to array for multi-select
  let deliveryMethod = 'push_only'; // 'push_only', 'email_only', 'both'
  let announcementCategory = 'general'; // 'general', 'system', 'security', 'maintenance', 'promotion', 'urgent'
  let isUrgent = false;
  let isSending = false;
  let sendError = '';
  let sendSuccess = false;

  // Smart email detection based on category and keywords
  const emailTriggerCategories = ['system', 'security', 'maintenance', 'urgent'];
  const emailTriggerKeywords = [
    'maintenance', 'scheduled', 'downtime', 'update', 'security', 'important',
    'urgent', 'critical', 'emergency', 'suspended', 'terminated', 'expires',
    'deadline', 'payment', 'billing', 'account', 'policy', 'terms'
  ];

  // Smart delivery method suggestion (but don't auto-change)
  $: suggestedDelivery = getSuggestedDeliveryMethod(announcementCategory, notificationTitle, notificationMessage);

  // Dynamic placeholders based on category
  $: titlePlaceholder = getTitlePlaceholder(announcementCategory);
  $: messagePlaceholder = getMessagePlaceholder(announcementCategory);

  function getTitlePlaceholder(category: string): string {
    switch (category) {
      case 'system':
        return 'e.g., System Update v2.1 - Enhanced Performance';
      case 'maintenance':
        return 'e.g., Scheduled Maintenance - Service Unavailable';
      case 'security':
        return 'e.g., Security Alert - Password Reset Required';
      case 'urgent':
        return 'e.g., URGENT: Service Disruption Notice';
      case 'promotion':
        return 'e.g., Flash Sale - 50% Off All Event Tickets!';
      default:
        return 'e.g., New Event Categories Available';
    }
  }

  function getMessagePlaceholder(category: string): string {
    switch (category) {
      case 'system':
        return 'System has been updated with improved performance and new features. All services are running normally.';
      case 'maintenance':
        return 'Scheduled maintenance on [Date] from [Time] to [Time]. Services will be temporarily unavailable.';
      case 'security':
        return 'Please update your password for enhanced security. This is a precautionary measure.';
      case 'urgent':
        return 'We are experiencing technical difficulties. Our team is working to resolve this quickly.';
      case 'promotion':
        return 'Limited time offer! Get 50% off event tickets until [Date]. Use code SAVE50 at checkout.';
      default:
        return 'Check out the latest updates and new features available on our platform.';
    }
  }

  function getSuggestedDeliveryMethod(category: string, title: string, message: string): string {
    // Auto-suggest email for important categories
    if (emailTriggerCategories.includes(category)) {
      return 'both';
    }
    
    // Check for email trigger keywords
    const content = (title + ' ' + message).toLowerCase();
    const hasEmailKeywords = emailTriggerKeywords.some(keyword => content.includes(keyword));
    
    if (hasEmailKeywords) {
      return 'both';
    }
    
    return 'push_only';
  }

  // Helper function to toggle dashboard selection
  function toggleDashboard(dashboard: string) {
    if (targetDashboards.includes(dashboard)) {
      targetDashboards = targetDashboards.filter(d => d !== dashboard);
    } else {
      targetDashboards = [...targetDashboards, dashboard];
    }
  }

  const activities = [
    { type: 'User', caption: 'Added McDonalds to Harvest event', date: 'Yesterday' },
    { type: 'Admin', caption: 'Removed user JohnDoe from system', date: '2 days ago' },
    { type: 'System', caption: 'Updated analytics for Eras Tour', date: 'Today' }
  ];

  async function sendNotification() {
    if (!notificationTitle.trim() || !notificationMessage.trim()) {
      sendError = 'Please fill in both title and message';
      return;
    }

    if (targetDashboards.length === 0) {
      sendError = 'Please select at least one target dashboard';
      return;
    }

    isSending = true;
    sendError = '';
    sendSuccess = false;

    try {
      // Create notification document (mocked for test environment)
      const notificationData = {
        title: notificationTitle.trim(),
        message: notificationMessage.trim(),
        targetDashboards, // Now using array
        deliveryMethod,
        category: announcementCategory,
        isUrgent,
        createdAt: serverTimestamp(),
        createdBy: 'test-admin@example.com',
        type: 'announcement',
        read: false
      };

      // Simulate sending notification in test environment
      console.log('TEST: Would send notification:', notificationData);

      // Reset form
      notificationTitle = '';
      notificationMessage = '';
      targetDashboards = [];
      deliveryMethod = 'push_only';
      announcementCategory = 'general';
      isUrgent = false;
      sendSuccess = true;

      // Close modal after 2 seconds
      setTimeout(() => {
        showNotificationModal = false;
        sendSuccess = false;
      }, 2000);

    } catch (error) {
      console.error('Error sending notification:', error);
      sendError = 'Failed to send notification. Please try again.';
    } finally {
      isSending = false;
    }
  }

  function closeNotificationModal() {
    showNotificationModal = false;
    notificationTitle = '';
    notificationMessage = '';
    targetDashboards = [];
    deliveryMethod = 'push_only';
    announcementCategory = 'general';
    isUrgent = false;
    sendError = '';
    sendSuccess = false;
  }

  async function loadDashboardData() {
    try {
      // Mock data for test environment
      totalUsers = 1247;
      activeEvents = 15;
      registeredVendors = 42;
      monthlyRevenue = '$' + (45700).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'K';
      
      console.log('TEST: Dashboard data loaded (mocked)');
      
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      dataLoading = false;
    }
  }

  onMount(() => {
    loadDashboardData();
    console.log('TEST: Admin dashboard test environment loaded');
  });
</script>

{#if showLoading}
  <div class="flex flex-col items-center justify-center h-screen gap-6 px-4">
    <LoadingSpinner size="lg" />
    <div class="text-center space-y-1">
      <p class="text-lg font-medium text-gray-800">Loading Dashboard</p>
      <p class="text-sm text-gray-500">Initializing admin interface</p>
    </div>
  </div>
{:else if authError}
  <div class="max-w-md mx-auto my-8 p-6 bg-white rounded-xl shadow-sm border border-red-100">
    <div class="flex items-start gap-3">
      <svg class="w-6 h-6 text-red-500 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <div>
        <h2 class="text-lg font-semibold text-gray-800">Authentication Error</h2>
        <p class="mt-1 text-gray-600">{authError}</p>
        <button 
          on:click={() => goto('/auth/login')}
          class="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors duration-150"
        >
          Return to Login
        </button>
      </div>
    </div>
  </div>
{:else}
  <div class="px-6 py-10 sm:px-6 lg:px-10 max-w-7xl mx-auto pt-28">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">Admin Dashboard (Test Environment)</h1>
    
    <!-- Analytics Overview Section -->
    <div class="grid grid-cols-2 py-4 md:grid-cols-4 gap-8 mb-12">
      <!-- Total Users -->
      <div class="text-center">
        <h2 class="text-lg font-semibold text-gray-600 mb-2">Total Users</h2>
        {#if dataLoading}
          <div class="w-8 h-8 border-2 border-gray-300 border-t-blue-600 rounded-full animate-spin mx-auto mb-2"></div>
        {:else}
          <p class="text-4xl font-bold text-gray-900">{totalUsers.toLocaleString()}</p>
        {/if}
      </div>
      <!-- Active Events -->
      <div class="text-center">
        <h2 class="text-lg font-semibold text-gray-600 mb-2">Active Events</h2>
        {#if dataLoading}
          <div class="w-8 h-8 border-2 border-gray-300 border-t-orange-600 rounded-full animate-spin mx-auto mb-2"></div>
        {:else}
          <p class="text-4xl font-bold text-gray-900">{activeEvents}</p>
        {/if}
      </div>
      
      <!-- Registered Vendors -->
      <div class="text-center">
        <h2 class="text-lg font-semibold text-gray-600 mb-2">Registered Vendors</h2>
        {#if dataLoading}
          <div class="w-8 h-8 border-2 border-gray-300 border-t-red-600 rounded-full animate-spin mx-auto mb-2"></div>
        {:else}
          <p class="text-4xl font-bold text-gray-900">{registeredVendors}</p>
        {/if}
      </div>
      
      <!-- Monthly Revenue -->
      <div class="text-center">
        <h2 class="text-lg font-semibold text-gray-600 mb-2">Monthly Revenue</h2>
        {#if dataLoading}
          <div class="w-8 h-8 border-2 border-gray-300 border-t-green-600 rounded-full animate-spin mx-auto mb-2"></div>
        {:else}
          <p class="text-4xl font-bold text-gray-900">{monthlyRevenue}</p>
        {/if}
      </div>
    </div>

    <!-- Quick Actions Title -->
    <div class="mb-6">
      <h2 class="text-2xl font-bold text-gray-900">Quick Actions</h2>
      <div class="mt-2 h-1 w-20 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full"></div>
    </div>
    
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-12">
      <!-- User Management Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-blue-50 to-blue-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-blue-100 group-hover:to-blue-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-blue-600 group-hover:text-blue-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/users" 
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2"
          aria-label="User Management"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-blue-500 transition-colors duration-300">Users</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{totalUsers} total</p>
          <p class="text-xs text-blue-500 font-medium group-hover:text-blue-600">Manage Users</p>
        </a>
      </div>

      <!-- Events Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-orange-50 to-orange-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-orange-100 group-hover:to-orange-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-orange-600 group-hover:text-orange-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/events" 
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2"
          aria-label="Event Management"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-orange-500 transition-colors duration-300">Events</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{activeEvents} active</p>
          <p class="text-xs text-orange-500 font-medium group-hover:text-orange-600">Create Event</p>
        </a>
      </div>

      <!-- Vendors Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-emerald-100 group-hover:to-emerald-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-emerald-600 group-hover:text-emerald-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/vendors?tab=registration" 
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
          aria-label="Vendor Registration"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-emerald-500 transition-colors duration-300">Vendors</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{registeredVendors} total</p>
          <p class="text-xs text-emerald-500 font-medium group-hover:text-emerald-600">Create Form</p>
        </a>
      </div>

      <!-- Analytics Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-violet-50 to-violet-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-violet-100 group-hover:to-violet-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-violet-600 group-hover:text-violet-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/analytics"
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2"
          aria-label="Analytics"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-violet-500 transition-colors duration-300">Analytics</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{monthlyRevenue} revenue</p>
          <p class="text-xs text-violet-500 font-medium group-hover:text-violet-600">View Revenue</p>
        </a>
      </div>

      <!-- QR Scanner Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-indigo-100 group-hover:to-indigo-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-indigo-600 group-hover:text-indigo-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7V5a2 2 0 012-2h2m0 0V1m0 2h2m8-2v2h2a2 2 0 012 2v2M3 17v2a2 2 0 002 2h2m0 0v2m0-2h2m8 2v-2h2a2 2 0 002-2v-2M9 9h1v1H9V9zm4 0h1v1h-1V9zm-4 4h1v1H9v-1zm4 0h1v1h-1v-1z" />
          </svg>          
        </div>
        <a
          href="/admin-dashboard-test/qr-scanner"
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2"
          aria-label="QR Scanner"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-indigo-500 transition-colors duration-300">QR Scanner</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Quick scan</p>
          <p class="text-xs text-indigo-500 font-medium group-hover:text-indigo-600">Open Scanner</p>
        </a>
      </div>

      <!-- Send Announcement Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-purple-50 to-purple-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-purple-100 group-hover:to-purple-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-purple-600 group-hover:text-purple-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
          </svg>
        </div>
        <button
          type="button"
          on:click={() => showNotificationModal = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2"
          aria-label="Send Announcement"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-purple-500 transition-colors duration-300">Send Announcements</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Notify users</p>
          <p class="text-xs text-purple-500 font-medium group-hover:text-purple-600">Send Now</p>
        </button>
      </div>

      <!-- Announcement History Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-cyan-50 to-cyan-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-cyan-100 group-hover:to-cyan-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-cyan-600 group-hover:text-cyan-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/announcements"
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-offset-2"
          aria-label="View Announcement History"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-cyan-500 transition-colors duration-300">History</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Past alerts</p>
          <p class="text-xs text-cyan-500 font-medium group-hover:text-cyan-600">View All</p>
        </a>
      </div>

      <!-- Promo Codes Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-yellow-50 to-yellow-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-yellow-100 group-hover:to-yellow-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-yellow-600 group-hover:text-yellow-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/promocodes"
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2"
          aria-label="Promo Codes Management"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-yellow-500 transition-colors duration-300">Promo Codes</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Discount codes</p>
          <p class="text-xs text-yellow-500 font-medium group-hover:text-yellow-600">Manage Codes</p>
        </a>
      </div>

      <!-- Loyalty Program Card -->
      <div class="relative flex flex-col items-center group">
        <div class="w-18 h-18 bg-gradient-to-br from-amber-50 to-amber-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-amber-100 group-hover:to-amber-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-amber-600 group-hover:text-amber-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <a 
          href="/admin-dashboard-test/loyalty"
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
          aria-label="Loyalty Program Management"
        >
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-amber-500 transition-colors duration-300">Loyalty</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Rewards program</p>
          <p class="text-xs text-amber-500 font-medium group-hover:text-amber-600">Manage Points</p>
        </a>
      </div>
    </div>

    <!-- Recent Activities Section -->
    <section class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-200">
        <h2 class="text-xl font-semibold text-gray-900">Recent Activities</h2>
      </div>
      <div class="divide-y divide-gray-200">
        {#each activities as activity}
          <div class="p-6 hover:bg-gray-50 transition-colors">
            <div class="flex items-start gap-4">
              {#if activity.type === 'User'}
                <div class="p-2.5 rounded-lg bg-blue-50 text-blue-600">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
              {:else if activity.type === 'Admin'}
                <div class="p-2.5 rounded-lg bg-purple-50 text-purple-600">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              {:else}
                <div class="p-2.5 rounded-lg bg-gray-50 text-gray-600">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
              {/if}
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-3">
                  <h3 class="font-medium text-gray-900 truncate">{activity.type}</h3>
                  <span class="text-sm text-gray-500 whitespace-nowrap">{activity.date}</span>
                </div>
                <p class="mt-1 text-gray-600">{activity.caption}</p>
              </div>
            </div>
          </div>
        {/each}
      </div>
    </section>
  </div>

  <!-- Notification Modal -->
  {#if showNotificationModal}
    <div
      class="fixed inset-0 bg-white backdrop-blur-sm flex justify-center items-center z-50 p-4"
      role="button"
      tabindex="0"
      aria-label="Close notification modal overlay"
      on:click|self={closeNotificationModal}
      on:keydown|self={(e) => {
        if (e.key === 'Escape') {
          closeNotificationModal();
        }
      }}
    >
      <div class="bg-white/95 backdrop-blur-md border border-gray-200 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <!-- Modal Header -->
        <div class="flex justify-between items-center p-6 border-b border-gray-200 bg-gray-50/50">
          <h3 class="text-xl font-semibold text-gray-900">Send Announcement (Test Mode)</h3>
          <button 
            class="text-gray-400 hover:text-gray-600 p-2 hover:bg-gray-100 rounded-lg transition-colors"
            on:click={closeNotificationModal}
            aria-label="Close notification modal"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Modal Content -->
        <div class="p-6">
          {#if sendSuccess}
            <div class="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
              <div class="flex justify-center mb-4">
                <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                  <svg class="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                  </svg>
                </div>
              </div>
              <h4 class="text-lg font-semibold text-green-900 mb-2">Test Announcement Created!</h4>
              <p class="text-green-700">Your test announcement would be delivered in production environment.</p>
            </div>
          {:else}
            <form on:submit|preventDefault={sendNotification} class="space-y-6">
              <!-- Title Input -->
              <div>
                <label for="notificationTitle" class="block text-sm font-medium text-gray-900 mb-2">
                  Announcement Title
                </label>
                <input
                  id="notificationTitle"
                  type="text"
                  bind:value={notificationTitle}
                  placeholder={titlePlaceholder}
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
                  disabled={isSending}
                  required
                />
              </div>

              <!-- Message Input -->
              <div>
                <label for="notificationMessage" class="block text-sm font-medium text-gray-900 mb-2">
                  Message Content
                </label>
                <textarea
                  id="notificationMessage"
                  bind:value={notificationMessage}
                  placeholder={messagePlaceholder}
                  rows="4"
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 resize-none transition-colors"
                  disabled={isSending}
                  required
                ></textarea>
              </div>

              <!-- Target Dashboards -->
              <div>
                <label for="targetDashboardUser" class="block text-sm font-medium text-gray-900 mb-3">
                  Target Dashboards
                </label>
                <div class="grid grid-cols-1 gap-3">
                  <label class="relative flex items-center p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      id="targetDashboardUser"
                      type="checkbox"
                      checked={targetDashboards.includes('user-dashboard')}
                      on:change={() => toggleDashboard('user-dashboard')}
                      class="mr-3 text-green-600 focus:ring-green-500 rounded"
                      disabled={isSending}
                    />
                    <div class="flex-1">
                      <div class="font-medium text-gray-900">User Dashboard</div>
                      <div class="text-sm text-gray-600">Send to customer-facing interfaces</div>
                    </div>
                  </label>
                  
                  <label class="relative flex items-center p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={targetDashboards.includes('vendor-dashboard')}
                      on:change={() => toggleDashboard('vendor-dashboard')}
                      class="mr-3 text-green-600 focus:ring-green-500 rounded"
                      disabled={isSending}
                    />
                    <div class="flex-1">
                      <div class="font-medium text-gray-900">Vendor Dashboard</div>
                      <div class="text-sm text-gray-600">Send to business partners and vendors</div>
                    </div>
                  </label>
                  
                  <label class="relative flex items-center p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={targetDashboards.includes('admin-dashboard')}
                      on:change={() => toggleDashboard('admin-dashboard')}
                      class="mr-3 text-green-600 focus:ring-green-500 rounded"
                      disabled={isSending}
                    />
                    <div class="flex-1">
                      <div class="font-medium text-gray-900">Admin Dashboard</div>
                      <div class="text-sm text-gray-600">Send to internal admin users</div>
                    </div>
                  </label>
                </div>
                
                {#if targetDashboards.length > 0}
                  <div class="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                    <div class="text-sm text-blue-800">
                      <strong>Selected:</strong> {targetDashboards.join(', ')}
                    </div>
                  </div>
                {/if}
              </div>

              <!-- Category and Settings Row -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Announcement Category -->
                <div class="relative">
                  <label for="announcementCategory" class="block text-sm font-medium text-gray-900 mb-2">
                    Category
                  </label>
                  <select
                    id="announcementCategory"
                    bind:value={announcementCategory}
                    class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors appearance-none bg-white relative z-10"
                    disabled={isSending}
                  >
                    <option value="general">📢 General Announcement</option>
                    <option value="system">🔧 System Update</option>
                    <option value="maintenance">⚠️ Maintenance Notice</option>
                    <option value="security">🔒 Security Alert</option>
                    <option value="promotion">🎉 Promotion/Offer</option>
                    <option value="urgent">🚨 Urgent Alert</option>
                  </select>
                </div>

                <!-- Delivery Method -->
                <div class="relative">
                  <label for="deliveryMethod" class="block text-sm font-medium text-gray-900 mb-2">
                    Delivery Method
                  </label>
                  <select
                    id="deliveryMethod"
                    bind:value={deliveryMethod}
                    class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors appearance-none bg-white relative z-10"
                    disabled={isSending}
                  >
                    <option value="push_only">Push Notification Only</option>
                    <option value="email_only">Email Only</option>
                    <option value="both">Both Push & Email</option>
                  </select>
                  
                  {#if suggestedDelivery !== deliveryMethod && suggestedDelivery !== 'push_only'}
                    <button
                      type="button"
                      on:click={() => deliveryMethod = suggestedDelivery}
                      class="mt-2 text-sm text-blue-600 hover:text-blue-800 underline"
                      disabled={isSending}
                    >
                      Use suggested: {suggestedDelivery === 'both' ? 'Both Push & Email' : 'Email Only'}
                    </button>
                  {/if}
                  
                  <div class="mt-2 text-sm text-gray-600">
                    {#if deliveryMethod === 'push_only'}
                      <div class="flex items-center gap-2">
                        <span>✨</span>
                        <span>Users will see instant dashboard notifications</span>
                      </div>
                    {:else if deliveryMethod === 'email_only'}
                      <div class="flex items-center gap-2">
                        <span>📧</span>
                        <span>Users will receive an email notification</span>
                      </div>
                    {:else}
                      <div class="flex items-center gap-2">
                        <span>🚀</span>
                        <span>Users will get both instant and email notifications</span>
                      </div>
                    {/if}
                  </div>
                </div>
              </div>

              <!-- Urgent Checkbox -->
              <div class="flex items-center p-4 bg-amber-50 rounded-lg border border-amber-200">
                <input
                  id="isUrgent"
                  type="checkbox"
                  bind:checked={isUrgent}
                  class="h-4 w-4 text-amber-600 border-amber-300 rounded focus:ring-amber-500"
                  disabled={isSending}
                />
                <label for="isUrgent" class="ml-3 text-sm font-medium text-amber-900">
                  Mark as urgent announcement
                </label>
              </div>

              {#if sendError}
                <div class="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div class="flex items-center gap-2">
                    <svg class="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p class="text-red-700 font-medium">{sendError}</p>
                  </div>
                </div>
              {/if}
            </form>
          {/if}
        </div>

        <!-- Modal Footer -->
        {#if !sendSuccess}
          <div class="flex gap-3 p-6 border-t border-gray-200 bg-gray-50/50">
            <button
              type="button"
              on:click={closeNotificationModal}
              class="flex-1 px-4 py-3 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors font-medium"
              disabled={isSending}
            >
              Cancel
            </button>
            <button
              type="submit"
              on:click={sendNotification}
              class="flex-1 px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 transition-colors disabled:bg-green-400 disabled:cursor-not-allowed font-medium"
              disabled={isSending}
            >
              {#if isSending}
                <span class="flex items-center justify-center">
                  <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="m4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Sending...
                </span>
              {:else}
                Send Test Announcement
              {/if}
            </button>
          </div>
        {/if}
      </div>
    </div>
  {/if}
{/if}