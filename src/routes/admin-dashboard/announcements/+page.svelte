<script lang="ts">
  import { onMount } from 'svelte';
  import { collection, query, orderBy, limit, getDocs, doc, updateDoc, addDoc, serverTimestamp } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { user } from '$features/authentication/stores/user';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
  import { goto } from '$app/navigation';
  import type { DocumentData } from 'firebase/firestore';

  let announcements: (DocumentData & { id: string; createdAt?: Date })[] = [];
  let filteredAnnouncements: (DocumentData & { id: string; createdAt?: Date })[] = [];
  let loading = true;
  let error = '';

  // Filter states
  let dateFilter = '';
  let typeFilter = '';
  let dashboardFilter = '';
  let searchText = '';
  let showFilters = false; // Controls filter panel visibility

  // Notification Modal States
  let showNotificationModal = false;
  let notificationTitle = '';
  let notificationMessage = '';
  let targetDashboards: string[] = [];
  let announcementCategory = 'general';
  let deliveryMethod = 'push_only';
  let isUrgent = false;
  let isSending = false;
  let sendSuccess = false;
  let sendError = '';
  let showSmartSuggestions = false;
  let showTitleSuggestions = false;
  let showMessageSuggestions = false;
  let titleSuggestionSeed = 0;
  let messageSuggestionSeed = 0;

  // Smart Suggestions based on category
  $: smartSuggestions = getSmartSuggestions(announcementCategory, titleSuggestionSeed, messageSuggestionSeed);
  
  // Context-aware suggestions based on user's current input
  $: contextualTitleSuggestions = getContextualTitleSuggestions(notificationMessage, announcementCategory, titleSuggestionSeed);
  $: contextualMessageSuggestions = getContextualMessageSuggestions(notificationTitle, announcementCategory, messageSuggestionSeed);

  function getSmartSuggestions(category: string, titleSeed: number, messageSeed: number) {
    const suggestions: Record<string, { titles: string[]; messages: string[] }> = {
      general: {
        titles: [
          'New Event Categories Available',
          'Platform Update Notification',
          'Important Service Announcement',
          'Community Update',
          'New Features Released'
        ],
        messages: [
          'We\'re excited to announce new features and improvements to enhance your experience on our platform.',
          'Check out the latest updates and new categories available for your events.',
          'Important changes have been made to improve your experience with our services.',
          'We\'ve added new functionality to make event management easier for you.',
          'Your feedback has helped us improve. See what\'s new on the platform today.'
        ]
      },
      system: {
        titles: [
          'System Enhancement Update',
          'Performance Improvements Released',
          'New System Features Available',
          'Platform Optimization Complete',
          'Enhanced Security Features Added'
        ],
        messages: [
          'We\'ve upgraded our systems to provide faster and more reliable service.',
          'New performance improvements have been implemented to enhance your experience.',
          'Our platform has been optimized for better speed and reliability.',
          'Enhanced security features are now active to protect your data and transactions.',
          'System updates have been deployed to improve overall functionality and user experience.'
        ]
      },
      maintenance: {
        titles: [
          'Scheduled Maintenance Notice',
          'System Maintenance Window',
          'Planned Downtime Alert',
          'Infrastructure Upgrade Schedule',
          'Service Maintenance Notification'
        ],
        messages: [
          'We will be performing scheduled maintenance on [DATE] from [TIME] to [TIME]. Services may be temporarily unavailable.',
          'To improve our services, we\'re conducting system maintenance. Please plan accordingly for the scheduled downtime.',
          'Infrastructure upgrades are planned for [DATE]. Expect brief service interruptions during this period.',
          'Routine maintenance will be performed to ensure optimal system performance. We apologize for any inconvenience.',
          'Our team will be upgrading systems on [DATE]. All services will be temporarily unavailable during this window.'
        ]
      },
      security: {
        titles: [
          'Important Security Update',
          'Action Required: Security Enhancement',
          'Critical Security Notice',
          'Password Security Reminder',
          'Account Security Update'
        ],
        messages: [
          'We\'ve implemented new security measures to protect your account. Please review your security settings.',
          'Important: Please update your password and enable two-factor authentication for enhanced security.',
          'A security update has been applied to your account. Please verify your account details.',
          'We\'ve detected unusual activity patterns. Please review your recent account activity and update your password.',
          'Enhanced security features are now available. We recommend enabling all available security options to protect your account.'
        ]
      },
      promotion: {
        titles: [
          'Limited Time Offer Available',
          'Special Promotion Alert',
          'Exclusive Deal for You',
          'Flash Sale Announcement',
          'Special Discount Available'
        ],
        messages: [
          'Don\'t miss out! Get [X]% off on [PRODUCT/SERVICE] for a limited time only.',
          'Exclusive offer: Enjoy special pricing on premium features this week only!',
          'Flash sale now live! Save big on event bookings and vendor services.',
          'Limited time promotion: Upgrade your experience with our special discount offer.',
          'Special deal just for you: Take advantage of our promotional pricing before it expires!'
        ]
      },
      urgent: {
        titles: [
          'URGENT: Immediate Action Required',
          'CRITICAL: Service Disruption Notice',
          'URGENT: Security Alert',
          'IMMEDIATE: System Issue Detected',
          'CRITICAL: Important Update Required'
        ],
        messages: [
          'URGENT: We have detected an issue that requires your immediate attention. Please [ACTION NEEDED].',
          'CRITICAL: Service disruption detected. Our team is working to resolve this immediately.',
          'URGENT: For your security, please take immediate action to [SPECIFIC ACTION].',
          'IMMEDIATE ACTION REQUIRED: Please update your account settings to maintain service access.',
          'CRITICAL ALERT: An important update is required. Please complete the following steps immediately: [STEPS].'
        ]
      }
    };

    // Shuffle arrays based on seed for variation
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
      return arr;
    };

    const baseSuggestions = suggestions[category] || suggestions.general;
    return {
      titles: shuffleArray(baseSuggestions.titles, titleSeed),
      messages: shuffleArray(baseSuggestions.messages, messageSeed)
    };
  }

  // Get contextual title suggestions based on message content
  function getContextualTitleSuggestions(messageContent: string, category: string, seed: number) {
    if (!messageContent || messageContent.length < 10) {
      return getSmartSuggestions(category, seed, 0).titles;
    }

    const message = messageContent.toLowerCase();
    let contextTitles: string[] = [];

    // Analyze message content and suggest appropriate titles
    if (message.includes('maintenance') || message.includes('downtime') || message.includes('scheduled')) {
      contextTitles = [
        'Scheduled System Maintenance',
        'Planned Service Downtime',
        'Maintenance Window Notification',
        'System Upgrade Schedule',
        'Temporary Service Interruption'
      ];
    } else if (message.includes('security') || message.includes('password') || message.includes('account')) {
      contextTitles = [
        'Important Security Update',
        'Account Security Notice',
        'Security Enhancement Alert',
        'Action Required: Security Update',
        'Critical Security Notification'
      ];
    } else if (message.includes('feature') || message.includes('update') || message.includes('improve')) {
      contextTitles = [
        'New Features Available',
        'Platform Enhancement Update',
        'System Improvements Released',
        'Latest Updates Available',
        'New Functionality Added'
      ];
    } else if (message.includes('sale') || message.includes('discount') || message.includes('offer') || message.includes('%')) {
      contextTitles = [
        'Special Offer Available',
        'Limited Time Discount',
        'Exclusive Sale Event',
        'Flash Sale Alert',
        'Special Promotion Active'
      ];
    } else if (message.includes('urgent') || message.includes('immediate') || message.includes('critical')) {
      contextTitles = [
        'URGENT: Immediate Attention Required',
        'CRITICAL: Action Needed',
        'URGENT: Important Notice',
        'IMMEDIATE: System Alert',
        'CRITICAL: Time-Sensitive Update'
      ];
    } else {
      return getSmartSuggestions(category, seed, 0).titles;
    }

    const shuffleArray = (array: string[], seed: number) => {
      const arr = [...array];
      let currentIndex = arr.length;
      const random = (s: number) => {
        const x = Math.sin(s++) * 10000;
        return x - Math.floor(x);
      };
      while (currentIndex > 0) {
        const randomIndex = Math.floor(random(seed++) * currentIndex);
        currentIndex--;
        [arr[currentIndex], arr[randomIndex]] = [arr[randomIndex], arr[currentIndex]];
      }
      return arr;
    };

    return shuffleArray(contextTitles, seed);
  }

  // Get contextual message suggestions based on title
  function getContextualMessageSuggestions(titleContent: string, category: string, seed: number) {
    if (!titleContent || titleContent.length < 5) {
      return getSmartSuggestions(category, 0, seed).messages;
    }

    const title = titleContent.toLowerCase();
    let contextMessages: string[] = [];

    // Analyze title and suggest appropriate messages
    if (title.includes('maintenance') || title.includes('downtime') || title.includes('scheduled')) {
      contextMessages = [
        'We will be performing scheduled maintenance to improve our services. During this time, some features may be temporarily unavailable. We appreciate your patience.',
        'Our team is conducting routine system maintenance to ensure optimal performance. Service will be briefly interrupted during the maintenance window.',
        'To enhance your experience, we\'re upgrading our infrastructure. Please plan accordingly for the scheduled maintenance period.',
        'System maintenance is scheduled for [DATE] from [TIME] to [TIME]. All services will be restored shortly after completion.',
        'We\'re making important system improvements. Thank you for your understanding during this maintenance period.'
      ];
    } else if (title.includes('security') || title.includes('password') || title.includes('account')) {
      contextMessages = [
        'We\'ve implemented enhanced security measures to protect your account. Please review your security settings and update your password if needed.',
        'For your safety, we recommend enabling two-factor authentication and reviewing your recent account activity.',
        'Important security updates have been applied to your account. Please verify your account details to ensure continued access.',
        'We take your security seriously. Please take a moment to update your security preferences and ensure your account is fully protected.',
        'New security features are now available. We strongly recommend activating them to keep your account safe.'
      ];
    } else if (title.includes('feature') || title.includes('update') || title.includes('improve') || title.includes('new')) {
      contextMessages = [
        'We\'re excited to announce new features and improvements designed to enhance your experience on our platform.',
        'Check out the latest updates! We\'ve added new functionality to make event management easier and more efficient.',
        'Your feedback has helped us improve. Discover what\'s new and how these features can benefit you.',
        'We\'ve been working hard to bring you exciting new features. Explore the latest updates and see what\'s possible.',
        'Important improvements have been made to enhance your experience. Take a moment to discover the new features available to you.'
      ];
    } else if (title.includes('sale') || title.includes('discount') || title.includes('offer') || title.includes('promotion')) {
      contextMessages = [
        'Don\'t miss out on this limited-time offer! Get special pricing on event tickets and vendor services before this deal expires.',
        'Exclusive promotion now live! Save big with our special discount. Use code at checkout to claim your savings.',
        'Flash sale alert! For a limited time only, enjoy amazing discounts on all event bookings. Act fast before it\'s too late!',
        'Special offer just for you! Take advantage of our promotional pricing and save on your next event experience.',
        'Limited time only: Enjoy exclusive discounts and special offers. Don\'t wait - this promotion won\'t last long!'
      ];
    } else if (title.includes('urgent') || title.includes('immediate') || title.includes('critical')) {
      contextMessages = [
        'URGENT: This requires your immediate attention. Please take action as soon as possible to avoid service interruption.',
        'CRITICAL: We have detected an issue that needs immediate resolution. Please follow the instructions provided.',
        'IMMEDIATE ACTION REQUIRED: To maintain service continuity, please complete the following steps right away.',
        'URGENT NOTICE: This is a time-sensitive matter. Please address this immediately to ensure uninterrupted service.',
        'CRITICAL ALERT: Your prompt attention is needed. Please review this notification and take the necessary action.'
      ];
    } else {
      return getSmartSuggestions(category, 0, seed).messages;
    }

    const shuffleArray = (array: string[], seed: number) => {
      const arr = [...array];
      let currentIndex = arr.length;
      const random = (s: number) => {
        const x = Math.sin(s++) * 10000;
        return x - Math.floor(x);
      };
      while (currentIndex > 0) {
        const randomIndex = Math.floor(random(seed++) * currentIndex);
        currentIndex--;
        [arr[currentIndex], arr[randomIndex]] = [arr[randomIndex], arr[currentIndex]];
      }
      return arr;
    };

    return shuffleArray(contextMessages, seed);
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

  // Dynamic placeholders
  $: titlePlaceholder = announcementCategory === 'urgent' ? 'URGENT: Enter critical announcement...' : 
                      announcementCategory === 'maintenance' ? 'System maintenance scheduled for...' :
                      announcementCategory === 'security' ? 'Security update required...' :
                      announcementCategory === 'promotion' ? 'Limited time offer available...' :
                      announcementCategory === 'system' ? 'System enhancement update...' :
                      'e.g., New Event Categories Available';

  $: messagePlaceholder = announcementCategory === 'urgent' ? 'Describe the urgent situation and required actions...' :
                         announcementCategory === 'maintenance' ? 'Explain maintenance details and expected downtime...' :
                         announcementCategory === 'security' ? 'Describe the security update and user actions needed...' :
                         announcementCategory === 'promotion' ? 'Detail the promotional offer and how users can benefit...' :
                         announcementCategory === 'system' ? 'Explain the system improvements and new features...' :
                         'Check out the latest updates and new features available on our platform.';

  $: suggestedDelivery = announcementCategory === 'urgent' ? 'both' : 
                        announcementCategory === 'maintenance' ? 'email_only' : 
                        'push_only';

  function openNotificationModal() {
    showNotificationModal = true;
    resetModalState();
  }

  function closeNotificationModal() {
    showNotificationModal = false;
    resetModalState();
  }

  function resetModalState() {
    notificationTitle = '';
    notificationMessage = '';
    targetDashboards = [];
    announcementCategory = 'general';
    deliveryMethod = 'push_only';
    isUrgent = false;
    isSending = false;
    sendSuccess = false;
    sendError = '';
  }

  function toggleDashboard(dashboard: string) {
    if (targetDashboards.includes(dashboard)) {
      targetDashboards = targetDashboards.filter(d => d !== dashboard);
    } else {
      targetDashboards = [...targetDashboards, dashboard];
    }
  }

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
        targetDashboards,
        deliveryMethod,
        category: announcementCategory,
        isUrgent,
        createdAt: serverTimestamp(),
        createdBy: $user?.email || 'admin',
        type: 'announcement',
        read: false
      };

      // Add to notifications collection (will trigger Cloud Function)
      await addDoc(collection(db, 'admin_notifications'), notificationData);
      
      sendSuccess = true;
      
      // Reload announcements to show the new one
      setTimeout(async () => {
        await loadAnnouncements();
        setTimeout(() => {
          closeNotificationModal();
        }, 2000);
      }, 1500);

    } catch (err) {
      console.error('Error sending notification:', err);
      sendError = 'Failed to send notification. Please try again.';
    } finally {
      isSending = false;
    }
  }

  async function loadAnnouncements() {
    try {
      loading = true;
      const announcementsRef = collection(db, 'admin_notifications');
      const q = query(
        announcementsRef, 
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      
      const snapshot = await getDocs(q);
      announcements = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate()
      }));
      applyFilters();
    } catch (err) {
      console.error('Error loading announcements:', err);
      error = 'Failed to load announcements';
    } finally {
      loading = false;
    }
  }

  async function resendAnnouncement(announcementId: string) {
    try {
      const announcement = announcements.find(a => a.id === announcementId);
      if (!announcement) return;

      // Create a new announcement with the same data
      const newAnnouncementData = {
        title: announcement.title,
        message: announcement.message,
        targetDashboards: announcement.targetDashboards,
        deliveryMethod: announcement.deliveryMethod,
        category: announcement.category || 'general',
        isUrgent: announcement.isUrgent || false,
        createdAt: new Date(),
        createdBy: announcement.createdBy,
        type: 'announcement',
        read: false
      };

      // Add to notifications collection (will trigger the Cloud Function)
      const { addDoc, collection, serverTimestamp } = await import('firebase/firestore');
      await addDoc(collection(db, 'admin_notifications'), {
        ...newAnnouncementData,
        createdAt: serverTimestamp()
      });

      alert('Announcement resent successfully!');
      await loadAnnouncements();
    } catch (err) {
      console.error('Error resending announcement:', err);
      alert('Failed to resend announcement');
    }
  }

  function applyFilters() {
    filteredAnnouncements = announcements.filter(announcement => {
      // Date filter
      if (dateFilter) {
        const announcementDate = announcement.createdAt;
        const filterDate = new Date(dateFilter);
        if (!announcementDate || 
            announcementDate.getFullYear() !== filterDate.getFullYear() ||
            announcementDate.getMonth() !== filterDate.getMonth() ||
            announcementDate.getDate() !== filterDate.getDate()) {
          return false;
        }
      }

      // Type filter
      if (typeFilter) {
        if (typeFilter === 'urgent' && !announcement.isUrgent) return false;
        if (typeFilter === 'normal' && announcement.isUrgent) return false;
        if (typeFilter === 'failed' && !announcement.deliveryError) return false;
        if (typeFilter === 'success' && !announcement.deliveryStats) return false;
        if (typeFilter === 'sending' && (announcement.deliveryStats || announcement.deliveryError)) return false;
      }

      // Dashboard filter
      if (dashboardFilter && announcement.targetDashboards) {
        if (!announcement.targetDashboards.includes(dashboardFilter)) return false;
      }

      // Search text filter
      if (searchText) {
        const searchLower = searchText.toLowerCase();
        const titleMatch = announcement.title?.toLowerCase().includes(searchLower);
        const messageMatch = announcement.message?.toLowerCase().includes(searchLower);
        if (!titleMatch && !messageMatch) return false;
      }

      return true;
    });
  }

  // Apply filters when filter values change
  $: if (announcements.length > 0) {
    applyFilters();
  }

  function clearFilters() {
    dateFilter = '';
    typeFilter = '';
    dashboardFilter = '';
    searchText = '';
    applyFilters();
  }

  function toggleFilters() {
    showFilters = !showFilters;
  }

  // Check if any filters are active
  $: hasActiveFilters = dateFilter || typeFilter || dashboardFilter || searchText;

  async function markAsFailed(announcementId: string) {
    try {
      const announcementRef = doc(db, 'admin_notifications', announcementId);
      await updateDoc(announcementRef, {
        deliveryError: 'Manually marked as failed due to processing timeout',
        deliveryErrorAt: new Date()
      });
      
      // Reload announcements to reflect the change
      await loadAnnouncements();
    } catch (err) {
      console.error('Error marking announcement as failed:', err);
      alert('Failed to update announcement status');
    }
  }

  function formatDate(date: Date | null) {
    if (!date) return 'N/A';
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  }

  function getDashboardIcon(dashboards: string[]) {
    if (!dashboards || dashboards.length === 0) return '📢';
    if (dashboards.length > 1) return '👥';
    
    switch (dashboards[0]) {
      case 'user-dashboard': return '👤';
      case 'vendor-dashboard': return '🏪';
      case 'admin-dashboard': return '👨‍💼';
      default: return '📢';
    }
  }

  function getDashboardLabel(dashboards: string[]) {
    if (!dashboards || dashboards.length === 0) return 'No target';
    if (dashboards.length === 1) {
      switch (dashboards[0]) {
        case 'user-dashboard': return 'User Dashboard';
        case 'vendor-dashboard': return 'Vendor Dashboard'; 
        case 'admin-dashboard': return 'Admin Dashboard';
        default: return dashboards[0];
      }
    }
    
    // Multiple dashboards
    const labels = dashboards.map(d => {
      switch (d) {
        case 'user-dashboard': return 'User';
        case 'vendor-dashboard': return 'Vendor';
        case 'admin-dashboard': return 'Admin';
        default: return d;
      }
    });
    return labels.join(' + ') + ' Dashboards';
  }

  function getCategoryIcon(category: string) {
    switch (category) {
      case 'general': return '📢';
      case 'system': return '🔧';
      case 'maintenance': return '⚠️';
      case 'security': return '🔒';
      case 'promotion': return '🎉';
      case 'urgent': return '🚨';
      default: return '📢';
    }
  }

  function getCategoryLabel(category: string) {
    switch (category) {
      case 'general': return 'General';
      case 'system': return 'System Update';
      case 'maintenance': return 'Maintenance';
      case 'security': return 'Security Alert';
      case 'promotion': return 'Promotion';
      case 'urgent': return 'Urgent';
      default: return 'General';
    }
  }

  function getCategoryStyle(category: string) {
    switch (category) {
      case 'general': return 'bg-blue-100 text-blue-800';
      case 'system': return 'bg-purple-100 text-purple-800';
      case 'maintenance': return 'bg-yellow-100 text-yellow-800';
      case 'security': return 'bg-red-100 text-red-800';
      case 'promotion': return 'bg-green-100 text-green-800';
      case 'urgent': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  function isStuckSending(announcement: any): boolean {
    if (announcement.deliveryStats || announcement.deliveryError) return false;
    
    const createdAt = announcement.createdAt;
    if (!createdAt) return false;
    
    const now = new Date();
    const timeDiff = now.getTime() - createdAt.getTime();
    const fiveMinutes = 5 * 60 * 1000; // 5 minutes in milliseconds
    
    return timeDiff > fiveMinutes;
  }

  onMount(() => {
    loadAnnouncements();
  });
</script>

<svelte:head>
  <title>City Services - Announcement History</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Header -->
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Announcement History</h1>
      <p class="text-gray-600 mt-1">View and manage all system announcements and notifications</p>
    </div>
    <!-- Controls Row -->
    <div class="mb-6 flex justify-between items-center">
      <div class="flex items-center gap-3">
        <!-- Refresh Button -->
        <button 
          on:click={loadAnnouncements}
          class="px-3 py-2 text-sm text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 hover:text-gray-800 transition-colors shadow-sm flex items-center gap-2"
          disabled={loading}
          aria-label="Refresh announcements"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 {loading ? 'animate-spin' : ''}" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
        
        <!-- Filter Toggle Button -->
        <button 
          on:click={toggleFilters}
          class="px-3 py-2 text-sm text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 hover:text-gray-800 transition-colors shadow-sm flex items-center gap-2 {hasActiveFilters ? 'border-green-300 bg-green-50 text-green-700' : ''}"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
          Filter
          {#if hasActiveFilters}
            <span class="bg-green-200 text-green-800 text-xs px-1.5 py-0.5 rounded-full">
              {[dateFilter, typeFilter, dashboardFilter, searchText].filter(Boolean).length}
            </span>
          {/if}
        </button>
        
        {#if hasActiveFilters}
          <button 
            on:click={clearFilters}
            class="text-xs text-gray-500 hover:text-gray-700 underline"
          >
            Clear all filters
          </button>
        {/if}
      </div>
      
      <button 
        on:click={openNotificationModal}
        class="px-4 py-2 text-sm bg-lime-500 text-white rounded-lg hover:bg-lime-600 transition-colors shadow-sm flex items-center gap-2"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Send New Announcement
      </button>
    </div>

    <!-- Main Content Section -->
    <div class="space-y-6">
      <!-- Filters Section (when expanded) -->
      {#if showFilters}
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-gray-900">Filter Announcements</h3>
            <button 
              on:click={clearFilters}
              class="text-sm text-gray-500 hover:text-gray-700 underline"
            >
              Clear all
            </button>
          </div>
          
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <!-- Search -->
            <div>
              <label for="search" class="block text-sm font-medium text-gray-700 mb-2">Search</label>
              <input
                id="search"
                type="text"
                bind:value={searchText}
                placeholder="Search title or message..."
                class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              />
            </div>

            <!-- Date Filter -->
            <div>
              <label for="dateFilter" class="block text-sm font-medium text-gray-700 mb-2">Date</label>
              <input
                id="dateFilter"
                type="date"
                bind:value={dateFilter}
                class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              />
            </div>

            <!-- Type Filter -->
            <div>
              <label for="typeFilter" class="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                id="typeFilter"
                bind:value={typeFilter}
                class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              >
                <option value="">All Types</option>
                <option value="urgent">Urgent</option>
                <option value="normal">Normal</option>
                <option value="success">Successfully Sent</option>
                <option value="failed">Failed</option>
                <option value="sending">Sending</option>
              </select>
            </div>

            <!-- Dashboard Filter -->
            <div>
              <label for="dashboardFilter" class="block text-sm font-medium text-gray-700 mb-2">Dashboard</label>
              <select
                id="dashboardFilter"
                bind:value={dashboardFilter}
                class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
              >
                <option value="">All Dashboards</option>
                <option value="user-dashboard">User Dashboard</option>
                <option value="vendor-dashboard">Vendor Dashboard</option>
                <option value="admin-dashboard">Admin Dashboard</option>
              </select>
            </div>
          </div>
          
          <!-- Filter Results Summary -->
          {#if filteredAnnouncements.length !== announcements.length}
            <div class="mt-4 text-sm text-gray-600">
              Showing {filteredAnnouncements.length} of {announcements.length} announcements
            </div>
          {/if}
        </div>
      {/if}
      <!-- Announcements List -->
      {#if loading}
        <div class="flex justify-center items-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      {:else if error}
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-8">
          <div class="text-center">
            <svg class="w-16 h-16 text-red-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
            <h3 class="text-lg font-semibold text-gray-900 mb-2">Failed to load announcements</h3>
            <p class="text-gray-600 mb-4">{error}</p>
            <button 
              on:click={loadAnnouncements}
              class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      {:else if announcements.length === 0}
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
          <div class="text-center">
            <svg class="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
            <h3 class="text-lg font-semibold text-gray-900 mb-2">No announcements yet</h3>
            <p class="text-gray-600 mb-6">Start by sending your first announcement to users.</p>
            <button 
              on:click={openNotificationModal}
              class="px-6 py-3 bg-lime-500 text-white rounded-lg hover:bg-lime-600 transition-colors"
            >
              Send Announcement
            </button>
          </div>
        </div>
      {:else if filteredAnnouncements.length === 0}
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
          <div class="text-center">
            <svg class="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <h3 class="text-lg font-semibold text-gray-900 mb-2">No announcements match your filters</h3>
            <p class="text-gray-600 mb-6">Try adjusting your search criteria or clear all filters.</p>
            <button 
              on:click={clearFilters}
              class="px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
            >
              Clear Filters
            </button>
          </div>
        </div>
      {:else}
        <div class="space-y-4">
          {#each filteredAnnouncements as announcement}
            <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div class="flex items-start justify-between">
                <div class="flex-1">
                  <div class="flex items-center gap-3 mb-3">
                    <h3 class="text-lg font-semibold text-gray-900">
                      {announcement.title}
                    </h3>
                    {#if announcement.isUrgent}
                      <span class="px-2 py-1 bg-red-100 text-red-800 text-xs font-medium rounded-full">
                        🚨 URGENT
                      </span>
                    {:else if announcement.category}
                      <span class="px-2 py-1 {getCategoryStyle(announcement.category)} text-xs font-medium rounded-full">
                        {getCategoryIcon(announcement.category)} {getCategoryLabel(announcement.category)}
                      </span>
                    {/if}
                  </div>
                  
                  <p class="text-gray-700 mb-4 leading-relaxed">{announcement.message}</p>
                  
                  <div class="flex items-center gap-6 text-sm text-gray-500 mb-4">
                    <span class="flex items-center gap-2">
                      {getDashboardIcon(announcement.targetDashboards)}
                      {getDashboardLabel(announcement.targetDashboards)}
                    </span>
                    <span>{formatDate(announcement.createdAt || null)}</span>
                    <span>By: {announcement.createdBy}</span>
                  </div>
                  
                  <!-- Action buttons and metadata -->
                  <div class="flex items-center gap-3 flex-wrap">
                    <button 
                      on:click={() => resendAnnouncement(announcement.id)}
                      class="px-3 py-2 text-sm text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors flex items-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Resend
                    </button>
                    
                    {#if announcement.deliveryMethod}
                      <span class="px-3 py-1 text-xs text-gray-600 bg-gray-100 rounded-lg">
                        {announcement.deliveryMethod === 'push_only' ? 'Push Only' : 
                         announcement.deliveryMethod === 'email_only' ? 'Email Only' : 'Push + Email'}
                      </span>
                    {/if}
                  </div>
                </div>
                
                <!-- Status indicator -->
                {#if announcement.deliveryStats}
                  <div class="ml-6 text-right bg-lime-50 rounded-lg p-4 border border-lime-200">
                    <div class="text-sm font-medium text-lime-800">Delivered</div>
                    <div class="text-2xl font-bold text-lime-500">
                      {announcement.deliveryStats.totalSent}
                    </div>
                    <div class="text-xs text-lime-500">
                      of {announcement.deliveryStats.totalTargeted} sent
                    </div>
                    {#if announcement.deliveryStats.totalFailed > 0}
                      <div class="text-xs text-red-500 mt-1">
                        {announcement.deliveryStats.totalFailed} failed
                      </div>
                    {/if}
                  </div>
                {:else if announcement.deliveryError}
                  <div class="ml-6 text-right bg-red-50 rounded-lg p-4 border border-red-200">
                    <div class="text-sm font-medium text-red-800">Failed</div>
                    <div class="text-xs text-red-600 mt-1">
                      {announcement.deliveryError}
                    </div>
                  </div>
                {:else}
                  <div class="ml-6 text-right bg-yellow-50 rounded-lg p-4 border border-yellow-200">
                    {#if isStuckSending(announcement)}
                      <div class="text-sm font-medium text-red-800 mb-2">⚠️ Likely Failed</div>
                      <div class="text-xs text-gray-600 mb-3">
                        Sending for {Math.floor((new Date().getTime() - (announcement.createdAt?.getTime() || 0)) / (1000 * 60))} min
                      </div>
                      <button 
                        on:click={() => markAsFailed(announcement.id)}
                        class="px-3 py-1 bg-red-100 text-red-700 text-xs rounded-lg hover:bg-red-200 transition-colors"
                      >
                        Mark as Failed
                      </button>
                    {:else}
                      <div class="text-sm font-medium text-yellow-800 mb-2">Sending...</div>
                      <div class="w-6 h-6 border-2 border-yellow-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                      <div class="text-xs text-yellow-600">
                        Processing...
                      </div>
                    {/if}
                  </div>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      {/if}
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
                      class="text-xs text-purple-600 hover:text-purple-800 underline flex items-center gap-1"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Refresh
                    </button>
                  </div>
                  <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                    {#each contextualTitleSuggestions as title, idx}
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
                  <p class="text-xs text-purple-600 mt-2">Click any suggestion to use it • Context-aware based on your message</p>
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
                      class="text-xs text-pink-600 hover:text-pink-800 underline flex items-center gap-1"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Refresh
                    </button>
                  </div>
                  <div class="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                    {#each contextualMessageSuggestions as message, idx}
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
                  <p class="text-xs text-pink-600 mt-2">Click any template to use it • Context-aware based on your title</p>
                </div>
              {/if}
            </div>

            <!-- Target Dashboards -->
            <div>
              <fieldset class="mb-3">
                <legend class="block text-sm font-medium text-gray-900 mb-3">
                  Target Dashboards
                </legend>
                <div class="grid grid-cols-1 gap-3">
                  <label class="relative flex items-center p-4 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={targetDashboards.includes('user-dashboard')}
                      on:change={() => toggleDashboard('user-dashboard')}
                      class="mr-3 text-lime-500 focus:ring-lime-500 rounded"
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
                      class="mr-3 text-lime-500 focus:ring-lime-500 rounded"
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
                      class="mr-3 text-lime-500 focus:ring-lime-500 rounded"
                      disabled={isSending}
                    />
                    <div class="flex-1">
                      <div class="font-medium text-gray-900">Admin Dashboard</div>
                      <div class="text-sm text-gray-600">Send to internal admin users</div>
                    </div>
                  </label>
                </div>
              </fieldset>
              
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
                  <option value="general">📢 General</option>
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
            class="flex-1 px-4 py-3 bg-lime-500 text-white rounded-lg hover:bg-lime-600 focus:outline-none focus:ring-2 focus:ring-lime-500 focus:ring-offset-2 transition-colors disabled:bg-lime-400 disabled:cursor-not-allowed font-medium"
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

  /* Smooth animation for suggestions panel */
  @keyframes fade-in {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .animate-in {
    animation: fade-in 0.3s ease-out;
  }
</style>