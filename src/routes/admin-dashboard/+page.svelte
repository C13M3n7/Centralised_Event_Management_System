<!-- src\routes\admin-dashboard\+page.svelte -->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { user } from '$features/authentication/stores/user';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
  import CustomDropdown from '$lib/components/CustomDropdown.svelte';
  import { addDoc, collection, db, serverTimestamp } from '$lib/firebase';
  import { getFirestore, getDocs, query, where } from 'firebase/firestore';
  import { requestUserNotificationPermissionAndSaveToken } from '$lib/firebase';
  import { dashboardNotificationService } from '$features/shared/services/dashboardNotificationService';
  import { onMount, onDestroy } from 'svelte';
  import VendorFormBuilder from '$features/adminDashboard/components/VendorFormBuilder.svelte';
  import { eventService } from '$features/events/services/eventService';
  import { vendorFormBuilderService } from '$features/adminDashboard/services/vendorFormService';
  import VendorManager from '$features/adminDashboard/components/VendorManager.svelte'

  console.group('[Admin Page] Initializing');
  let showLoading = true;
  let authError: string | null = null;
  let authChecked = false;
  let showNotificationModal = false;
  
  // Dashboard analytics variables
  let totalUsers = 0;
  let activeEvents = 0;
  let registeredVendors = 0;
  let totalRevenue = 'RM 0';
  let dataLoading = true;
  
  // Loading states for quick action cards
  let loadingCards: Record<string, boolean> = {};
  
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
  let showTitleSuggestions = false;
  let showMessageSuggestions = false;
  let titleSuggestionSeed = 0;
  let messageSuggestionSeed = 0;

  // Smart Suggestions based on category
  $: smartSuggestions = getSmartSuggestions(announcementCategory, titleSuggestionSeed, messageSuggestionSeed);

  function getSmartSuggestions(category: string, titleSeed: number, messageSeed: number) {
    const suggestions: Record<string, { titles: string[]; messages: string[] }> = {
      general: {
        titles: [
          'New Event Categories Available',
          'Platform Update Notification',
          'Important Service Announcement',
          'Community Update',
          'New Features Released',
          'Exciting Platform Enhancements',
          'Latest Service Improvements',
          'Enhanced User Experience Update',
          'New Tools and Features Launched',
          'Platform Milestone Announcement',
          'Service Expansion Notice',
          'Innovation Update for Users'
        ],
        messages: [
          'We\'re excited to announce new features and improvements to enhance your experience on our platform.',
          'Check out the latest updates and new categories available for your events.',
          'Important changes have been made to improve your experience with our services.',
          'We\'ve added new functionality to make event management easier for you.',
          'Your feedback has helped us improve. See what\'s new on the platform today.',
          'Discover exciting enhancements designed to streamline your event planning process.',
          'Major improvements are now live! Explore new capabilities that make managing events effortless.',
          'We\'ve listened to your feedback and rolled out features you\'ll love.',
          'Important updates are available that will enhance how you interact with our platform.',
          'New tools have been added to help you create better event experiences.',
          'Our latest release brings powerful features to help you succeed.',
          'Explore fresh capabilities that make event organization more intuitive than ever.'
        ]
      },
      system: {
        titles: [
          'System Enhancement Update',
          'Performance Improvements Released',
          'New System Features Available',
          'Platform Optimization Complete',
          'Enhanced Security Features Added',
          'Infrastructure Upgrade Completed',
          'System Stability Improvements',
          'Backend Performance Boost',
          'Technical Enhancement Deployed',
          'Platform Architecture Update',
          'Database Optimization Complete',
          'System Efficiency Improvements'
        ],
        messages: [
          'We\'ve upgraded our systems to provide faster and more reliable service.',
          'New performance improvements have been implemented to enhance your experience.',
          'Our platform has been optimized for better speed and reliability.',
          'Enhanced security features are now active to protect your data and transactions.',
          'System updates have been deployed to improve overall functionality and user experience.',
          'Major infrastructure upgrades ensure faster loading times and smoother operations.',
          'Backend optimizations have significantly improved system responsiveness and stability.',
          'Our technical team has enhanced server performance for a better user experience.',
          'Database improvements mean faster queries and more efficient data handling.',
          'Platform architecture has been modernized to support future growth and features.',
          'System-wide optimizations reduce load times and increase reliability.',
          'Technical enhancements ensure robust performance even during peak usage times.'
        ]
      },
      maintenance: {
        titles: [
          'Scheduled Maintenance Notice',
          'System Maintenance Window',
          'Planned Downtime Alert',
          'Infrastructure Upgrade Schedule',
          'Service Maintenance Notification',
          'Routine System Maintenance',
          'Upcoming Service Maintenance',
          'Platform Maintenance Schedule',
          'Technical Maintenance Window',
          'Scheduled System Updates',
          'Preventive Maintenance Notice',
          'Service Upgrade Schedule'
        ],
        messages: [
          'We will be performing scheduled maintenance on [DATE] from [TIME] to [TIME]. Services may be temporarily unavailable.',
          'To improve our services, we\'re conducting system maintenance. Please plan accordingly for the scheduled downtime.',
          'Infrastructure upgrades are planned for [DATE]. Expect brief service interruptions during this period.',
          'Routine maintenance will be performed to ensure optimal system performance. We apologize for any inconvenience.',
          'Our team will be upgrading systems on [DATE]. All services will be temporarily unavailable during this window.',
          'Essential maintenance work is scheduled for [DATE] to enhance system reliability and performance.',
          'We\'re performing critical updates on [DATE] from [TIME] to [TIME]. Please save your work before this time.',
          'Platform improvements require brief downtime on [DATE]. We appreciate your patience during this upgrade.',
          'Scheduled maintenance on [DATE] will temporarily interrupt service. All data will be preserved and secure.',
          'System enhancements are planned for [DATE] evening. Expect a faster, more stable platform afterward.',
          'Preventive maintenance on [DATE] ensures continued reliability. Services will resume shortly after completion.',
          'Technical updates scheduled for [DATE] will improve overall system performance. Downtime will be minimal.'
        ]
      },
      security: {
        titles: [
          'Important Security Update',
          'Action Required: Security Enhancement',
          'Critical Security Notice',
          'Password Security Reminder',
          'Account Security Update',
          'Security Protocol Enhancement',
          'Two-Factor Authentication Recommended',
          'Account Protection Notice',
          'Security Patch Deployed',
          'Login Security Improvement',
          'Data Protection Update',
          'Authentication System Upgrade'
        ],
        messages: [
          'We\'ve implemented new security measures to protect your account. Please review your security settings.',
          'Important: Please update your password and enable two-factor authentication for enhanced security.',
          'A security update has been applied to your account. Please verify your account details.',
          'We\'ve detected unusual activity patterns. Please review your recent account activity and update your password.',
          'Enhanced security features are now available. We recommend enabling all available security options to protect your account.',
          'New security protocols are active. Please verify your account information to ensure continued access.',
          'We strongly recommend enabling two-factor authentication for maximum account protection.',
          'Enhanced encryption has been deployed to better protect your sensitive information.',
          'Important security patches have been applied. Please review and update your security preferences.',
          'Login security has been strengthened. Consider updating your password to meet new security standards.',
          'Advanced data protection features are now available. Enable them to safeguard your account.',
          'Authentication systems have been upgraded. Please ensure your contact information is current for security alerts.'
        ]
      },
      promotion: {
        titles: [
          'Limited Time Offer Available',
          'Special Promotion Alert',
          'Exclusive Deal for You',
          'Flash Sale Announcement',
          'Special Discount Available',
          'Seasonal Savings Event',
          'Premium Features Sale',
          'Early Bird Special Pricing',
          'Exclusive Member Discount',
          'Holiday Promotion Active',
          'VIP Pricing Available',
          'Bundle Deal Announcement'
        ],
        messages: [
          'Don\'t miss out! Get [X]% off on [PRODUCT/SERVICE] for a limited time only.',
          'Exclusive offer: Enjoy special pricing on premium features this week only!',
          'Flash sale now live! Save big on event bookings and vendor services.',
          'Limited time promotion: Upgrade your experience with our special discount offer.',
          'Special deal just for you: Take advantage of our promotional pricing before it expires!',
          'Seasonal savings are here! Enjoy up to [X]% off select services until [DATE].',
          'Premium features are now available at special introductory pricing. Upgrade today!',
          'Early bird pricing available for the next 48 hours. Lock in your savings now!',
          'Exclusive member-only discount: Save [X]% on all bookings made this week.',
          'Holiday special: Bundle multiple services and save up to [X]%. Offer ends [DATE].',
          'VIP pricing activated for select customers. Check your account for exclusive deals.',
          'Limited bundle offer: Book multiple events together and receive special pricing.'
        ]
      },
      urgent: {
        titles: [
          'URGENT: Immediate Action Required',
          'CRITICAL: Service Disruption Notice',
          'URGENT: Security Alert',
          'IMMEDIATE: System Issue Detected',
          'CRITICAL: Important Update Required',
          'URGENT: Account Verification Needed',
          'CRITICAL: Time-Sensitive Notice',
          'IMMEDIATE: Service Interruption',
          'URGENT: Payment Issue Alert',
          'CRITICAL: Compliance Update',
          'URGENT: System Recovery Notice',
          'IMMEDIATE: Emergency Maintenance'
        ],
        messages: [
          'URGENT: We have detected an issue that requires your immediate attention. Please [ACTION NEEDED].',
          'CRITICAL: Service disruption detected. Our team is working to resolve this immediately.',
          'URGENT: For your security, please take immediate action to [SPECIFIC ACTION].',
          'IMMEDIATE ACTION REQUIRED: Please update your account settings to maintain service access.',
          'CRITICAL ALERT: An important update is required. Please complete the following steps immediately: [STEPS].',
          'URGENT: Account verification needed within 24 hours to prevent service interruption. Verify now.',
          'CRITICAL: Time-sensitive action required. Please respond by [DATE] to avoid account suspension.',
          'IMMEDIATE: Unexpected service interruption. Our team is implementing emergency fixes. Updates to follow.',
          'URGENT: Payment processing issue detected. Please update your billing information immediately.',
          'CRITICAL: Important compliance update requires your immediate acknowledgment and action.',
          'URGENT: System recovery in progress. Please do not log out. Your data is safe and being preserved.',
          'IMMEDIATE: Emergency maintenance required. Service will be restored within [TIME]. Thank you for your patience.'
        ]
      }
    };

    // Shuffle arrays based on seed for variation and return only 5 items
    const shuffleArray = (array: string[], seed: number) => {
      const arr = [...array];
      let currentIndex = arr.length;
      let randomIndex;
      const random = (seed: number) => {
        const x = Math.sin(seed++) * 10000;
        return x - Math.floor(x);
      };
      
      while (currentIndex > 0) {
        randomIndex = Math.floor(random(seed++) * currentIndex);
        currentIndex--;
        [arr[currentIndex], arr[randomIndex]] = [arr[randomIndex], arr[currentIndex]];
      }
      // Return only first 5 items from shuffled array
      return arr.slice(0, 5);
    };

    const baseSuggestions = suggestions[category] || suggestions.general;
    return {
      titles: shuffleArray(baseSuggestions.titles, titleSeed),
      messages: shuffleArray(baseSuggestions.messages, messageSeed)
    };
  }

  function applySuggestion(type: 'title' | 'message', value: string) {
    if (type === 'title') {
      notificationTitle = value;
      showTitleSuggestions = false;
    } else {
      notificationMessage = value;
      showMessageSuggestions = false;
    }
  }

  function toggleTitleSuggestions() {
    showTitleSuggestions = !showTitleSuggestions;
    if (showTitleSuggestions) {
      showMessageSuggestions = false;
    }
  }

  function toggleMessageSuggestions() {
    showMessageSuggestions = !showMessageSuggestions;
    if (showMessageSuggestions) {
      showTitleSuggestions = false;
    }
  }

  function regenerateTitleSuggestions() {
    titleSuggestionSeed = Date.now();
  }

  function regenerateMessageSuggestions() {
    messageSuggestionSeed = Date.now();
  }

  // Dropdown options for CustomDropdown component
  const categoryOptions = [
    { value: 'general', label: '📢 General Announcement' },
    { value: 'system', label: '🔧 System Update' },
    { value: 'maintenance', label: '⚠️ Maintenance Notice' },
    { value: 'security', label: '🔒 Security Alert' },
    { value: 'promotion', label: '🎉 Promotion/Offer' },
    { value: 'urgent', label: '🚨 Urgent Alert' }
  ];

  const deliveryMethodOptions = [
    { value: 'push_only', label: 'Push Notification Only' },
    { value: 'email_only', label: 'Email Only' },
    { value: 'both', label: 'Both Push & Email' }
  ];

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
      // Create notification document
      const notificationData = {
        title: notificationTitle.trim(),
        message: notificationMessage.trim(),
        targetDashboards, // Now using array
        deliveryMethod,
        category: announcementCategory,
        isUrgent,
        createdAt: serverTimestamp(),
        createdBy: $user?.email || 'admin',
        type: 'announcement',
        read: false
      };

      // Add to notifications collection
      await addDoc(collection(db, 'admin_notifications'), notificationData);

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

  user.subscribe(($user) => {
    if ($user?.isAuthChecked) {
      authChecked = true;
      showLoading = $user.isLoading;
      if (!$user.isAdmin && !window.location.pathname.startsWith('/auth')) {
        goto('/auth/login?error=admin_required');
      } else if ($user.isAdmin && $user.currentUser?.uid) {
        // Start listening for admin dashboard notifications
        dashboardNotificationService.startListening($user.currentUser.uid, 'admin', 'admin-dashboard');
        
        // Request FCM permission and save token for admin notifications
        requestUserNotificationPermissionAndSaveToken($user.currentUser.uid)
          .then(() => {
            console.log('Admin FCM token saved successfully');
          })
          .catch((error) => {
            console.error('Failed to save admin FCM token:', error);
          });
      }
    }
  });

  onDestroy(() => {
    dashboardNotificationService.stopListening();
  });

  setTimeout(() => {
    if (!authChecked) showLoading = false;
  }, 3000);

async function calculateTotalRevenue() {
  try {
    const db = getFirestore();
    
    // UPDATED: Fetch all events from both events and pastEvents collections
    const eventsCollection = collection(db, 'events');
    const pastEventsCollection = collection(db, 'pastEvents');
    const [eventsSnapshot, pastEventsSnapshot] = await Promise.all([
      getDocs(eventsCollection),
      getDocs(pastEventsCollection)
    ]);
    
    const eventsData: Array<{ id: string; title: string; category: string }> = [];
    
    // Process current events
    eventsSnapshot.forEach((doc) => {
      const eventData = doc.data();
      eventsData.push({
        id: doc.id,
        title: eventData.title,
        category: eventData.category?.toLowerCase() || ''
      });
    });
    
    // UPDATED: Process past events
    pastEventsSnapshot.forEach((doc) => {
      const eventData = doc.data();
      eventsData.push({
        id: doc.id,
        title: eventData.title,
        category: eventData.category?.toLowerCase() || ''
      });
    });
    
    // Helper functions to check event types
    const isConcertEvent = (event: { category: string }) => event.category.includes('concert');
    const isFestivalEvent = (event: { category: string }) => event.category.includes('festival');
    
    // Fetch ticket payments (from payments collection)
    const paymentsRef = collection(db, 'payments');
    const paymentsSnapshot = await getDocs(paymentsRef);
    
    let revenueTotal = 0;
    
    // Only count payments from concert events
    paymentsSnapshot.forEach((doc) => {
      const payment = doc.data();
      if (payment.status === 'paid' || payment.status === 'completed') {
        let matchingConcertEvent = null;
        
        // First try to find by eventId if it exists
        if (payment.eventId) {
          matchingConcertEvent = eventsData.find(event => 
            event.id === payment.eventId && isConcertEvent(event)
          );
        }
        
        // If not found by eventId, try to match by event name
        if (!matchingConcertEvent && payment.event) {
          matchingConcertEvent = eventsData.find(event => 
            event.title === payment.event && isConcertEvent(event)
          );
        }
        
        // Only add if it matches a concert event
        if (matchingConcertEvent) {
          revenueTotal += payment.amount || 0;
        }
      }
    });
    
    // Fetch F&B payments (from fnbpayment collection)
    const fnbPaymentsRef = collection(db, 'fnbpayment');
    const fnbPaymentsSnapshot = await getDocs(fnbPaymentsRef);
    
    // Count F&B payments from festival events
    fnbPaymentsSnapshot.forEach((doc) => {
      const payment = doc.data();
      if (payment.status === 'completed') {
        const eventId = payment.eventId;
        
        // Check if payment belongs to a festival event
        const matchingFestivalEvent = eventsData.find(event => 
          event.id === eventId && isFestivalEvent(event)
        );
        
        if (matchingFestivalEvent) {
          revenueTotal += payment.amount || 0;
        }
      }
    });
    
    // Count F&B payments from concert events
    fnbPaymentsSnapshot.forEach((doc) => {
      const payment = doc.data();
      if (payment.status === 'completed') {
        const eventId = payment.eventId;
        
        // Check if payment belongs to a concert event
        const matchingConcertEvent = eventsData.find(event => 
          event.id === eventId && isConcertEvent(event)
        );
        
        if (matchingConcertEvent) {
          revenueTotal += payment.amount || 0;
        }
      }
    });
    
    // Format the revenue
    if (revenueTotal >= 1000000) {
      totalRevenue = 'RM ' + (revenueTotal / 1000000).toFixed(1) + 'M';
    } else if (revenueTotal >= 1000) {
      totalRevenue = 'RM ' + (revenueTotal / 1000).toFixed(1) + 'K';
    } else {
      totalRevenue = 'RM ' + revenueTotal.toFixed(0);
    }
  } catch (error) {
    console.error('Error calculating total revenue:', error);
    totalRevenue = 'RM 0';
  }
}

async function loadDashboardData() {
  try {
    const db = getFirestore();
    
    // Fetch total users
    const usersSnapshot = await getDocs(collection(db, 'users'));
    totalUsers = usersSnapshot.size;
    
// UPDATED: Fetch active events from both current and past events
const eventsCollection = collection(db, 'events');
const pastEventsCollection = collection(db, 'pastEvents');
const [eventsSnapshot, pastEventsSnapshot] = await Promise.all([
  getDocs(eventsCollection),
  getDocs(pastEventsCollection)
]);

// Define interface for event data with optional properties
interface EventData {
  id: string;
  startDate?: any; // Make optional with ?
  endDate?: any;   // Make optional with ?
  title?: string;
  category?: string;
  [key: string]: any; // Allow other properties
}

const allEvents: EventData[] = [];

// Process current events
eventsSnapshot.forEach((doc) => {
  const eventData = doc.data();
  allEvents.push({
    ...eventData,
    id: doc.id,
    startDate: eventData.startDate || null,
    endDate: eventData.endDate || null
  } as EventData);
});

// Process past events
pastEventsSnapshot.forEach((doc) => {
  const eventData = doc.data();
  allEvents.push({
    ...eventData,
    id: doc.id,
    startDate: eventData.startDate || null,
    endDate: eventData.endDate || null
  } as EventData);
});

   // Count active events (events that are currently ongoing)
const now = new Date();
activeEvents = allEvents.filter(event => {
  // Skip events without dates
  if (!event.startDate || !event.endDate) return false;
  
  // Handle Firestore Timestamp objects
  const startDate = event.startDate.toDate ? event.startDate.toDate() : new Date(event.startDate);
  const endDate = event.endDate.toDate ? event.endDate.toDate() : new Date(event.endDate);
  
  return startDate <= now && endDate >= now;
}).length;
    
    // Fetch registered vendors
    const vendorStats = await vendorFormBuilderService.getVendorApplicationStats();
    registeredVendors = vendorStats.totalApplications;
    
    // Calculate actual total revenue from payments (now includes pastEvents)
    await calculateTotalRevenue();
    
  } catch (error) {
    console.error('Error loading dashboard data:', error);
  } finally {
    dataLoading = false;
  }
}

  onMount(() => {
    // Ensure page starts at top for consistent header appearance
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    
    loadDashboardData();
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
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-10 pt-28">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">Admin Dashboard</h1>
    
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
      
      <!-- Total Revenue -->
      <div class="text-center">
        <h2 class="text-lg font-semibold text-gray-600 mb-2">Total Revenue</h2>
        {#if dataLoading}
          <div class="w-8 h-8 border-2 border-gray-300 border-t-green-600 rounded-full animate-spin mx-auto mb-2"></div>
        {:else}
          <p class="text-4xl font-bold text-gray-900">{totalRevenue}</p>
        {/if}
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-12">
      <!-- User Management Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/users" on:click={() => loadingCards['users'] = true} aria-label="User Management" class="w-18 h-18 bg-gradient-to-br from-blue-50 to-blue-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-blue-100 group-hover:to-blue-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-blue-600 group-hover:text-blue-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/users" 
          on:click={() => loadingCards['users'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="User Management"
        >
          {#if loadingCards['users']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-blue-500 transition-colors duration-300">Users</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{totalUsers} total</p>
          <p class="text-xs text-blue-500 font-medium group-hover:text-blue-600">Manage Users</p>
        </a>
      </div>

      <!-- Events Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/events" on:click={() => loadingCards['events'] = true} aria-label="Event Management" class="w-18 h-18 bg-gradient-to-br from-orange-50 to-orange-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-orange-100 group-hover:to-orange-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-orange-600 group-hover:text-orange-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/events" 
          on:click={() => loadingCards['events'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="Event Management"
        >
          {#if loadingCards['events']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-orange-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-orange-500 transition-colors duration-300">Events</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{activeEvents} active</p>
          <p class="text-xs text-orange-500 font-medium group-hover:text-orange-600">Create Event</p>
        </a>
      </div>

      <!-- Vendors Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/vendors?tab=registration" on:click={() => loadingCards['vendors'] = true} aria-label="Vendor Registration" class="w-18 h-18 bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-emerald-100 group-hover:to-emerald-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-emerald-600 group-hover:text-emerald-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/vendors?tab=registration" 
          on:click={() => loadingCards['vendors'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="Vendor Registration"
        >
          {#if loadingCards['vendors']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-emerald-500 transition-colors duration-300">Vendors</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{registeredVendors} total</p>
          <p class="text-xs text-emerald-500 font-medium group-hover:text-emerald-600">Create Form</p>
        </a>
      </div>

      <!-- Analytics Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/analytics" on:click={() => loadingCards['analytics'] = true} aria-label="Analytics" class="w-18 h-18 bg-gradient-to-br from-violet-100 to-violet-200 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-violet-200 group-hover:to-violet-300 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-violet-700 group-hover:text-violet-800 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/analytics"
          on:click={() => loadingCards['analytics'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="Analytics"
        >
          {#if loadingCards['analytics']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-violet-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-violet-500 transition-colors duration-300">Analytics</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">{totalRevenue} total</p>
          <p class="text-xs text-violet-500 font-medium group-hover:text-violet-600">View Revenue</p>
        </a>
      </div>

      <!-- Messages Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/feedback/management" on:click={() => loadingCards['messages'] = true} aria-label="Message Management" class="w-18 h-18 bg-gradient-to-br from-[#fce4f3] to-[#fde6f6] rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-pink-100 group-hover:to-pink-200 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-pink-600 group-hover:text-pink-700 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/feedback/management"
          on:click={() => loadingCards['messages'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-pink-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="Message Management"
        >
          {#if loadingCards['messages']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-pink-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-pink-500 transition-colors duration-300">Messages</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Contact & support</p>
          <p class="text-xs text-pink-500 font-medium group-hover:text-pink-600">View Messages</p>
        </a>
      </div>

      <!-- QR Scanner Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/qr-scanner" on:click={() => loadingCards['qr'] = true} aria-label="QR Scanner" class="w-18 h-18 bg-gradient-to-br from-indigo-100 to-indigo-200 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-indigo-200 group-hover:to-indigo-300 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-indigo-700 group-hover:text-indigo-800 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7V5a2 2 0 012-2h2m0 0V1m0 2h2m8-2v2h2a2 2 0 012 2v2M3 17v2a2 2 0 002 2h2m0 0v2m0-2h2m8 2v-2h2a2 2 0 002-2v-2M9 9h1v1H9V9zm4 0h1v1h-1V9zm-4 4h1v1H9v-1zm4 0h1v1h-1v-1z" />
          </svg>          
        </a>
        <a
          href="/admin-dashboard/qr-scanner"
          on:click={() => loadingCards['qr'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="QR Scanner"
        >
          {#if loadingCards['qr']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-indigo-500 transition-colors duration-300">QR Scanner</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Quick scan</p>
          <p class="text-xs text-indigo-500 font-medium group-hover:text-indigo-600">Open Scanner</p>
        </a>
      </div>

      <!-- Send Announcement Card -->
      <div class="relative flex flex-col items-center group">
        <button type="button" on:click={() => showNotificationModal = true} aria-label="Send Announcement" class="w-18 h-18 bg-gradient-to-br from-purple-100 to-purple-200 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-purple-200 group-hover:to-purple-300 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2">
          <svg class="w-8 h-8 text-purple-700 group-hover:text-purple-800 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
          </svg>
        </button>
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
        <a href="/admin-dashboard/announcements" on:click={() => loadingCards['history'] = true} aria-label="View Announcement History" class="w-18 h-18 bg-gradient-to-br from-cyan-100 to-cyan-200 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-cyan-200 group-hover:to-cyan-300 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-cyan-700 group-hover:text-cyan-800 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/announcements"
          on:click={() => loadingCards['history'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="View Announcement History"
        >
          {#if loadingCards['history']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-cyan-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-cyan-500 transition-colors duration-300">History</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Past alerts</p>
          <p class="text-xs text-cyan-500 font-medium group-hover:text-cyan-600">View All</p>
        </a>
      </div>

      <!-- Promo Codes Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/promocodes" on:click={() => loadingCards['promo'] = true} aria-label="Promo Codes Management" class="w-18 h-18 bg-gradient-to-br from-yellow-100 to-yellow-200 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-yellow-200 group-hover:to-yellow-300 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-yellow-700 group-hover:text-yellow-800 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/promocodes"
          on:click={() => loadingCards['promo'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="Promo Codes Management"
        >
          {#if loadingCards['promo']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-yellow-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-yellow-500 transition-colors duration-300">Promo Codes</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Discount codes</p>
          <p class="text-xs text-yellow-500 font-medium group-hover:text-yellow-600">Manage Codes</p>
        </a>
      </div>

      <!-- Loyalty Program Card -->
      <div class="relative flex flex-col items-center group">
        <a href="/admin-dashboard/loyalty" on:click={() => loadingCards['loyalty'] = true} aria-label="Loyalty Program Management" class="w-18 h-18 bg-gradient-to-br from-amber-100 to-amber-200 rounded-3xl flex items-center justify-center shadow-sm mb-2 relative z-10 group-hover:scale-105 group-hover:-translate-y-3 group-hover:shadow-lg group-hover:from-amber-200 group-hover:to-amber-300 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)]">
          <svg class="w-8 h-8 text-amber-700 group-hover:text-amber-800 group-hover:scale-110 transition-all duration-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </a>
        <a 
          href="/admin-dashboard/loyalty"
          on:click={() => loadingCards['loyalty'] = true}
          class="bg-white rounded-3xl shadow-sm border-0 p-6 pt-12 -mt-10 w-full h-38 flex flex-col justify-center text-center hover:shadow-xl hover:scale-[1.05] hover:-translate-y-2 transition-all duration-400 ease-[cubic-bezier(0.34,1.56,0.64,1)] focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 relative overflow-hidden"
          aria-label="Loyalty Program Management"
        >
          {#if loadingCards['loyalty']}
            <div class="absolute inset-0 flex items-center justify-center z-20">
              <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-amber-600"></div>
            </div>
          {/if}
          <h3 class="text-sm font-semibold text-gray-800 mb-1 group-hover:text-amber-500 transition-colors duration-300">Loyalty</h3>
          <p class="text-xs text-gray-400 mb-2 group-hover:text-gray-500 transition-colors duration-300">Rewards program</p>
          <p class="text-xs text-amber-500 font-medium group-hover:text-amber-600">Manage Points</p>
        </a>
      </div>
    </div>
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
          <h3 class="text-xl font-semibold text-gray-900">Send Announcement</h3>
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
              <h4 class="text-lg font-semibold text-green-900 mb-2">Announcement Sent Successfully!</h4>
              <p class="text-green-700">Your announcement has been delivered to the selected dashboards.</p>
            </div>
          {:else}
            <form on:submit|preventDefault={sendNotification} class="space-y-6">
              <!-- Title Input -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <label for="notificationTitle" class="block text-sm font-medium text-gray-900">
                    Announcement Title
                  </label>
                  <button
                    type="button"
                    on:click={toggleTitleSuggestions}
                    class="text-xs bg-purple-100 text-purple-700 px-3 py-1 rounded-md hover:bg-purple-200 transition-colors flex items-center gap-1"
                    disabled={isSending}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    {showTitleSuggestions ? 'Hide' : 'Show'} Suggestions
                  </button>
                </div>
                <input
                  id="notificationTitle"
                  type="text"
                  bind:value={notificationTitle}
                  placeholder={titlePlaceholder}
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors"
                  disabled={isSending}
                  required
                />
                
                <!-- Title Suggestions -->
                {#if showTitleSuggestions}
                  <div class="mt-3 p-4 bg-gradient-to-br from-purple-50 to-pink-50 border border-purple-200 rounded-lg space-y-2">
                    <div class="flex items-center justify-between mb-2">
                      <span class="text-xs font-semibold text-purple-800">💡 Smart Title Suggestions</span>
                      <button
                        type="button"
                        on:click={regenerateTitleSuggestions}
                        class="text-xs text-purple-600 hover:text-purple-800 underline"
                      >
                        Refresh
                      </button>
                    </div>
                    <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                      {#each smartSuggestions.titles as title, idx}
                        <button
                          type="button"
                          on:click={() => applySuggestion('title', title)}
                          class="w-full text-left px-3 py-2 bg-white hover:bg-purple-100 border border-purple-200 hover:border-purple-300 rounded-md text-sm text-gray-800 transition-colors flex items-center gap-2 group"
                        >
                          <span class="inline-flex items-center justify-center w-5 h-5 text-xs font-medium text-purple-600 bg-purple-100 rounded-full flex-shrink-0">
                            {idx + 1}
                          </span>
                          <span class="flex-1">{title}</span>
                          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                          </svg>
                        </button>
                      {/each}
                    </div>
                    <p class="text-xs text-purple-600 mt-2">Click any suggestion to use it</p>
                  </div>
                {/if}
              </div>

              <!-- Message Input -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <label for="notificationMessage" class="block text-sm font-medium text-gray-900">
                    Message Content
                  </label>
                  <button
                    type="button"
                    on:click={toggleMessageSuggestions}
                    class="text-xs bg-pink-100 text-pink-700 px-3 py-1 rounded-md hover:bg-pink-200 transition-colors flex items-center gap-1"
                    disabled={isSending}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    {showMessageSuggestions ? 'Hide' : 'Show'} Templates
                  </button>
                </div>
                <textarea
                  id="notificationMessage"
                  bind:value={notificationMessage}
                  placeholder={messagePlaceholder}
                  rows="4"
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 resize-none transition-colors"
                  disabled={isSending}
                  required
                ></textarea>
                
                <!-- Message Suggestions -->
                {#if showMessageSuggestions}
                  <div class="mt-3 p-4 bg-gradient-to-br from-pink-50 to-purple-50 border border-pink-200 rounded-lg space-y-2">
                    <div class="flex items-center justify-between mb-2">
                      <span class="text-xs font-semibold text-pink-800">💬 Smart Message Templates</span>
                      <button
                        type="button"
                        on:click={regenerateMessageSuggestions}
                        class="text-xs text-pink-600 hover:text-pink-800 underline"
                      >
                        Refresh
                      </button>
                    </div>
                    <div class="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                      {#each smartSuggestions.messages as message, idx}
                        <button
                          type="button"
                          on:click={() => applySuggestion('message', message)}
                          class="w-full text-left px-3 py-2.5 bg-white hover:bg-pink-100 border border-pink-200 hover:border-pink-300 rounded-md text-sm text-gray-700 transition-colors flex items-start gap-2 group"
                        >
                          <span class="inline-flex items-center justify-center w-5 h-5 text-xs font-medium text-pink-600 bg-pink-100 rounded-full flex-shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span class="flex-1 leading-relaxed">{message}</span>
                          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-pink-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                          </svg>
                        </button>
                      {/each}
                    </div>
                    <p class="text-xs text-pink-600 mt-2">Click any template to use it</p>
                  </div>
                {/if}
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
                  <CustomDropdown
                    label="Category"
                    bind:value={announcementCategory}
                    options={categoryOptions}
                    disabled={isSending}
                    placeholder="Select category"
                  />
                </div>

                <!-- Delivery Method -->
                <div class="relative">
                  <CustomDropdown
                    label="Delivery Method"
                    bind:value={deliveryMethod}
                    options={deliveryMethodOptions}
                    disabled={isSending}
                    placeholder="Select delivery method"
                  />
                  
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
                Send Announcement
              {/if}
            </button>
          </div>
        {/if}
      </div>
    </div>
  {/if}
{/if}

<style>
  /* Custom scrollbar styles for suggestion lists */
  .custom-scrollbar::-webkit-scrollbar {
    width: 6px;
  }

  .custom-scrollbar::-webkit-scrollbar-track {
    background: rgba(139, 92, 246, 0.1);
    border-radius: 3px;
  }

  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: linear-gradient(to bottom, #a855f7, #ec4899);
    border-radius: 3px;
  }

  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: linear-gradient(to bottom, #9333ea, #db2777);
  }
</style>