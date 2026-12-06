// src/features/shared/services/notificationService.ts

import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit, 
  onSnapshot, 
  doc, 
  updateDoc, 
  deleteDoc, 
  writeBatch,
  serverTimestamp,
  getDocs,
  type Unsubscribe 
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import { showNotificationToast, showPendingOrdersReminder, hidePendingOrdersReminder, isOrderToastDismissed } from '$features/shared/stores/notificationToast';

export interface Notification {
  id: string;
  title?: string; // Optional title for admin announcements
  message: string;
  time: string;
  unread: boolean;
  type: 'order' | 'system' | 'admin_announcement';
  orderId?: string;
  eventId?: string; // Added eventId field
  category?: string;
  isUrgent?: boolean;
  createdAt?: Date;
  clearedAt?: Date;
}

export interface NotificationState {
  notifications: Notification[];
  announcements: Notification[];
  unreadCount: number;
  loading: boolean;
  history: Notification[];
  loadingHistory: boolean;
  currentEventId?: string | null; // Track current event context
}

export class NotificationService {
  private notificationUnsubscribe: Unsubscribe | null = null;
  private announcementUnsubscribe: Unsubscribe | null = null;
  private eventContextUnsubscribe: (() => void) | null = null;
  private listeners: Array<(state: NotificationState) => void> = [];
  private currentVendorId: string | null = null;
  private currentEventId: string | null = null;
  private isRunning: boolean = false; // Track if service is already running
  private currentState: NotificationState = {
    notifications: [],
    announcements: [],
    unreadCount: 0,
    loading: false,
    history: [],
    loadingHistory: false,
    currentEventId: null
  };

  /**
   * Subscribe to notification state changes
   */
  subscribe(callback: (state: NotificationState) => void): () => void {
    this.listeners.push(callback);
    callback(this.currentState); // Send current state immediately
    
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Update state and notify all listeners
   */
  private updateState(newState: Partial<NotificationState>) {
    this.currentState = { ...this.currentState, ...newState };
    this.listeners.forEach(listener => {
      try {
        listener(this.currentState);
      } catch (error) {
        console.error('Error in notification listener:', error);
      }
    });
  }

  /**
   * Start listening for vendor notifications with event context support
   */
  startVendorNotifications(vendorId: string, eventId?: string | null) {
    // Prevent duplicate initialization for the same vendor and event
    if (this.isRunning && this.currentVendorId === vendorId && this.currentEventId === eventId) {
      console.log('🔔 NotificationService: Already running for this vendor and event, skipping initialization');
      return;
    }

    console.log('🔔 NotificationService: Starting for vendor:', vendorId, 'event:', eventId);
    
    this.currentVendorId = vendorId;
    this.currentEventId = eventId || null;
    this.isRunning = true;
    this.updateState({ loading: true, currentEventId: this.currentEventId });

    // Setup event-specific notification listener
    this.setupVendorNotificationListener();
    
    // Setup pending orders monitoring
    this.setupPendingOrdersMonitoring();

    this.updateState({ loading: false });
  }

  /**
   * Update event context and refresh notifications
   */
  updateEventContext(eventId: string | null) {
    if (this.currentEventId === eventId) return; // No change needed
    
    this.currentEventId = eventId;
    this.updateState({ currentEventId: eventId });
    
    // Restart notification listener with new event filter
    if (this.currentVendorId) {
      this.setupVendorNotificationListener();
      this.setupPendingOrdersMonitoring(); // Also restart pending orders monitoring
    }
  }

  /**
   * Setup vendor notification listener with event filtering
   */
  private setupVendorNotificationListener() {
    // Stop existing listener
    if (this.notificationUnsubscribe) {
      this.notificationUnsubscribe();
      this.notificationUnsubscribe = null;
    }

    if (!this.currentVendorId) return;

    // Build query with event filter if available
    console.log('🔔 NotificationService: Setting up query for vendor:', this.currentVendorId, 'event:', this.currentEventId);
    
    // Query for vendor notifications that haven't been cleared
    // NOTE: We can't use where('clearedAt', '==', null) because existing notifications 
    // might not have clearedAt field at all. Instead, we'll filter in code.
    const notificationsQuery = query(
      collection(db, 'notifications'),
      where('vendorId', '==', this.currentVendorId),
      orderBy('timestamp', 'desc'),
      limit(20)
    );
    console.log('🔔 NotificationService: Using query without clearedAt filter (will filter in code)');

    this.notificationUnsubscribe = onSnapshot(notificationsQuery, (snapshot) => {
      try {
        console.log('🔔 NotificationService: Received notification snapshot with', snapshot.docs.length, 'documents');
        console.log('🔔 Current seenNotificationIds:', Array.from(this.seenNotificationIds));
        
        const notifications = snapshot.docs
          .filter(doc => {
            const data = doc.data();
            // Filter out cleared notifications (those with clearedAt field)
            if (data.clearedAt) {
              console.log('🔕 Filtering out cleared notification:', doc.id);
              return false;
            }
            return true;
          })
          .map(doc => {
            const data = doc.data();
            console.log('🔔 Raw notification data:', {
              id: doc.id,
              vendorId: data.vendorId,
              eventId: data.eventId,
              message: data.message,
              read: data.read,
              type: data.type,
              timestamp: data.timestamp,
              clearedAt: data.clearedAt,
              alreadySeen: this.seenNotificationIds.has(doc.id)
            });
            return {
              id: doc.id,
              message: data.message,
              time: data.timestamp?.toDate().toLocaleString() || '',
              unread: data.read === false,
              type: 'order' as const,
              orderId: data.orderId,
              eventId: data.eventId, // Include eventId in notification
              createdAt: data.timestamp?.toDate()
            };
          });

        console.log('🔔 NotificationService: Mapped notifications:', notifications.map(n => ({
          id: n.id,
          unread: n.unread,
          message: n.message.substring(0, 50)
        })));        // Check for new notifications to show as toasts
        const newNotifications = this.getNewNotifications(notifications);
        
        // Show toast notifications for new items (selective filtering)
        newNotifications.forEach(notification => {
          this.showToastForNotification(notification);
        });

        // For header notifications, show all unread notifications (less restrictive)
        const headerNotifications = this.getHeaderNotifications(notifications);
        
        console.log('🔔 NotificationService: Updating state with', headerNotifications.length, 'header notifications');
        
        this.updateState({
          notifications: headerNotifications,
          unreadCount: this.calculateUnreadCount(headerNotifications, this.currentState.announcements)
        });
      } catch (error) {
        console.error('🔔 NotificationService: Error processing notifications:', error);
      }
    }, (error) => {
      if (error.code === 'permission-denied') {
        this.stopVendorNotifications();
        this.updateState({
          notifications: [],
          unreadCount: this.calculateUnreadCount([], this.currentState.announcements)
        });
      } else {
        console.error('Notifications listener error:', error);
      }
    });
  }

  /**
   * Start listening for announcements
   */
  startAnnouncements(currentDashboard: 'user-dashboard' | 'vendor-dashboard' | 'admin-dashboard') {
    const announcementsQuery = query(
      collection(db, 'admin_notifications'),
      where('type', '==', 'announcement'),
      where('targetDashboards', 'array-contains', currentDashboard),
      orderBy('createdAt', 'desc'),
      limit(10)
    );

    this.announcementUnsubscribe = onSnapshot(announcementsQuery, (snapshot) => {
      const announcements = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          title: data.title || 'Announcement',
          message: data.message,
          time: data.createdAt?.toDate().toLocaleString() || '',
          unread: true, // Announcements are always unread in dropdown
          type: 'admin_announcement' as const,
          category: data.category || 'general',
          isUrgent: data.isUrgent || false,
          createdAt: data.createdAt?.toDate()
        };
      });

      this.updateState({
        announcements,
        unreadCount: this.calculateUnreadCount(this.currentState.notifications, announcements)
      });
    }, (error) => {
      if (error.code === 'permission-denied') {
        this.stopAnnouncements();
        this.updateState({
          announcements: [],
          unreadCount: this.calculateUnreadCount(this.currentState.notifications, [])
        });
      } else {
        console.error('Announcements listener error:', error);
      }
    });
  }

  /**
   * Filter vendor notifications for header display (less restrictive than toast filtering)
   */
  private getHeaderNotifications(notifications: Notification[]): Notification[] {
    try {
      console.log('🔔 Header: Processing', notifications.length, 'notifications');
      
      // For header, show all recent unread notifications, not just new orders
      const seen = new Set();
      const filtered = notifications.filter((n) => {
        console.log('🔔 Header: Checking notification:', {
          id: n.id,
          unread: n.unread,
          message: n.message.substring(0, 50),
          type: n.type
        });
        
        // Show ALL notifications in header (both read and unread for Current tab)
        // The UI will style them differently based on read status
        console.log('� Header: Including notification (read/unread):', {
          id: n.id,
          unread: n.unread,
          message: n.message.substring(0, 30) + '...'
        });
        
        // For new orders, deduplicate by orderId
        if (n.message.includes('New order')) {
          const match = n.message.match(/#([\w-]+)/);
          if (match) {
            const orderId = match[1];
            if (seen.has(orderId)) {
              return false;
            }
            seen.add(orderId);
          }
          return true;
        }
        
        // For status changes, show them too
        if (n.message.includes('status changed')) {
          return true;
        }
        
        // For other notifications, show them
        return true;
      });
      
      console.log('🔔 Header: Filtered to', filtered.length, 'notifications');
      return filtered;
    } catch (error) {
      console.error('Error filtering header notifications:', error);
      return [];
    }
  }

  /**
   * Filter vendor notifications for toast display (more restrictive, only new orders)
   */
  private getFilteredVendorNotifications(notifications: Notification[]): Notification[] {
    const seen = new Set();
    return notifications.filter((n) => {
      // Only include unread notifications
      if (!n.unread) return false;
      // Only include notifications for new paid orders
      if (!n.message.includes('New order')) return false;
      // Extract orderId from message
      const match = n.message.match(/#([\w-]+)/);
      if (!match) return false;
      const orderId = match[1];
      if (seen.has(orderId)) return false;
      seen.add(orderId);
      return true;
    });
  }

  /**
   * Calculate total unread count
   */
  private calculateUnreadCount(notifications: Notification[], announcements: Notification[]): number {
    const notificationUnreadCount = notifications.filter(n => n.unread).length;
    const announcementUnreadCount = announcements.filter(a => a.unread).length;
    return notificationUnreadCount + announcementUnreadCount;
  }

  /**
   * Mark all notifications as read
   */
  async markAllNotificationsAsRead() {
    const unreadNotificationIds = this.currentState.notifications
      .filter(n => n.unread)
      .map(n => n.id);

    if (unreadNotificationIds.length === 0) return;

    // Update local state immediately for UI responsiveness
    const updatedNotifications = this.currentState.notifications.map(n => ({ 
      ...n, 
      unread: false 
    }));

    this.updateState({
      notifications: updatedNotifications,
      unreadCount: this.calculateUnreadCount(updatedNotifications, this.currentState.announcements)
    });

    // Update Firestore
    const batch = writeBatch(db);
    unreadNotificationIds.forEach(id => {
      const notifRef = doc(db, 'notifications', id);
      batch.update(notifRef, { read: true });
    });

    try {
      await batch.commit();
    } catch (error) {
      console.error('Failed to mark notifications as read:', error);
      // Revert local state on error
      this.updateState({
        notifications: this.currentState.notifications.map(n => 
          unreadNotificationIds.includes(n.id) ? { ...n, unread: true } : n
        )
      });
    }
  }

  /**
   * Clear all notifications (move to history instead of deleting)
   */
  async clearAllNotifications() {
    const notificationsToMove = [...this.currentState.notifications];
    
    if (notificationsToMove.length === 0) {
      console.log('🔔 NotificationService: No notifications to clear');
      return;
    }

    console.log('🔔 NotificationService: Clearing', notificationsToMove.length, 'notifications');

    // Add to history and clear current notifications
    const updatedHistory = [
      ...notificationsToMove.map(n => ({ ...n, clearedAt: new Date() })),
      ...this.currentState.history
    ].slice(0, 100); // Keep only last 100 history items

    this.updateState({
      notifications: [],
      history: updatedHistory,
      unreadCount: this.calculateUnreadCount([], this.currentState.announcements)
    });

    // Mark as cleared in Firestore (add clearedAt timestamp instead of deleting)
    const batch = writeBatch(db);
    notificationsToMove.forEach(notification => {
      const notifRef = doc(db, 'notifications', notification.id);
      batch.update(notifRef, { 
        read: true,
        clearedAt: serverTimestamp()
      });
    });

    try {
      await batch.commit();
    } catch (error) {
      console.error('Failed to clear notifications:', error);
    }
  }

  /**
   * Mark all announcements as read (local storage only)
   */
  markAllAnnouncementsAsRead() {
    const updatedAnnouncements = this.currentState.announcements.map(a => ({ 
      ...a, 
      unread: false 
    }));

    this.updateState({
      announcements: updatedAnnouncements,
      unreadCount: this.calculateUnreadCount(this.currentState.notifications, updatedAnnouncements)
    });

    // Store dismissed announcements in localStorage
    const dismissedIds = this.currentState.announcements.map(a => a.id);
    const existingDismissed = JSON.parse(localStorage.getItem('dismissedAnnouncements') || '[]');
    const newDismissed = [...new Set([...existingDismissed, ...dismissedIds])];
    localStorage.setItem('dismissedAnnouncements', JSON.stringify(newDismissed));
  }

  /**
   * Mark individual announcement as read
   */
  markAnnouncementAsRead(announcementId: string) {
    const updatedAnnouncements = this.currentState.announcements.map(a => 
      a.id === announcementId ? { ...a, unread: false } : a
    );

    this.updateState({
      announcements: updatedAnnouncements,
      unreadCount: this.calculateUnreadCount(this.currentState.notifications, updatedAnnouncements)
    });

    // Store individual dismissed announcement in localStorage
    const existingDismissed = JSON.parse(localStorage.getItem('dismissedAnnouncements') || '[]');
    if (!existingDismissed.includes(announcementId)) {
      const newDismissed = [...existingDismissed, announcementId];
      localStorage.setItem('dismissedAnnouncements', JSON.stringify(newDismissed));
    }
  }

  /**
   * Clear all announcements (move to history and hide from view)
   */
  clearAllAnnouncements() {
    const announcementsToMove = [...this.currentState.announcements];
    
    if (announcementsToMove.length === 0) return;

    // Add to history and clear current announcements
    const updatedHistory = [
      ...announcementsToMove.map(a => ({ ...a, clearedAt: new Date() })),
      ...this.currentState.history
    ].slice(0, 100); // Keep only last 100 history items

    this.updateState({
      announcements: [],
      history: updatedHistory,
      unreadCount: this.calculateUnreadCount(this.currentState.notifications, [])
    });

    // Store dismissed announcements in localStorage
    const announcementIds = announcementsToMove.map(a => a.id);
    const existingDismissed = JSON.parse(localStorage.getItem('dismissedAnnouncements') || '[]');
    const newDismissed = [...new Set([...existingDismissed, ...announcementIds])];
    localStorage.setItem('dismissedAnnouncements', JSON.stringify(newDismissed));
  }

  /**
   * Stop listening for vendor notifications
   */
  stopVendorNotifications() {
    if (this.notificationUnsubscribe) {
      this.notificationUnsubscribe();
      this.notificationUnsubscribe = null;
    }
  }

  /**
   * Stop listening for announcements
   */
  stopAnnouncements() {
    if (this.announcementUnsubscribe) {
      this.announcementUnsubscribe();
      this.announcementUnsubscribe = null;
    }
  }

  /**
   * Load notification history with event filtering support
   */
  async loadNotificationHistory(vendorId?: string) {
    this.updateState({ loadingHistory: true });

    try {
      let historyItems: Notification[] = [];

      // Load vendor notification history
      if (vendorId) {
        let notificationHistoryQuery;
        
        if (this.currentEventId) {
          // Filter by both vendorId and eventId for event-specific history
          notificationHistoryQuery = query(
            collection(db, 'notifications'),
            where('vendorId', '==', vendorId),
            where('eventId', '==', this.currentEventId),
            where('clearedAt', '!=', null),
            orderBy('clearedAt', 'desc'),
            limit(50)
          );
        } else {
          // Show all vendor notifications if no specific event selected
          notificationHistoryQuery = query(
            collection(db, 'notifications'),
            where('vendorId', '==', vendorId),
            where('clearedAt', '!=', null),
            orderBy('clearedAt', 'desc'),
            limit(50)
          );
        }

        const notificationSnapshot = await getDocs(notificationHistoryQuery);
        const vendorHistory = notificationSnapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            message: data.message,
            time: data.timestamp?.toDate().toLocaleString() || '',
            unread: false, // History items are always read
            type: 'order' as const,
            orderId: data.orderId,
            eventId: data.eventId, // Include eventId in history
            createdAt: data.timestamp?.toDate(),
            clearedAt: data.clearedAt?.toDate()
          };
        });
        historyItems.push(...vendorHistory);
      }

      // Load announcement history from localStorage and combine with server data
      const dismissedAnnouncements = JSON.parse(localStorage.getItem('dismissedAnnouncements') || '[]');
      if (dismissedAnnouncements.length > 0) {
        const currentDashboard = this.getCurrentDashboard();
        const announcementHistoryQuery = query(
          collection(db, 'admin_notifications'),
          where('type', '==', 'announcement'),
          where('targetDashboards', 'array-contains', currentDashboard),
          orderBy('createdAt', 'desc'),
          limit(30)
        );

        const announcementSnapshot = await getDocs(announcementHistoryQuery);
        const announcementHistory = announcementSnapshot.docs
          .filter(doc => dismissedAnnouncements.includes(doc.id))
          .map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              title: data.title || 'Announcement',
              message: data.message,
              time: data.createdAt?.toDate().toLocaleString() || '',
              unread: false, // History items are always read
              type: 'admin_announcement' as const,
              category: data.category || 'general',
              isUrgent: data.isUrgent || false,
              createdAt: data.createdAt?.toDate(),
              clearedAt: new Date() // Approximate cleared time
            };
          });
        historyItems.push(...announcementHistory);
      }

      // Sort by cleared date and combine with existing history
      historyItems.sort((a, b) => {
        const aTime = a.clearedAt?.getTime() || 0;
        const bTime = b.clearedAt?.getTime() || 0;
        return bTime - aTime;
      });

      // Combine with existing history and remove duplicates
      const combinedHistory = [...historyItems, ...this.currentState.history];
      const uniqueHistory = combinedHistory.filter((item, index, array) => 
        array.findIndex(i => i.id === item.id) === index
      ).slice(0, 100); // Keep only last 100 items

      this.updateState({
        history: uniqueHistory,
        loadingHistory: false
      });

    } catch (error) {
      console.error('Failed to load notification history:', error);
      this.updateState({ loadingHistory: false });
    }
  }

  /**
   * Get current dashboard type
   */
  private getCurrentDashboard(): 'user-dashboard' | 'vendor-dashboard' | 'admin-dashboard' {
    if (typeof window === 'undefined') return 'user-dashboard';
    
    const pathname = window.location.pathname;
    if (pathname.includes('/admin-dashboard')) return 'admin-dashboard';
    if (pathname.includes('/vendor-dashboard')) return 'vendor-dashboard';
    return 'user-dashboard';
  }

  /**
   * Clear notification history
   */
  clearHistory() {
    this.updateState({ history: [] });
  }

  /**
   * Stop all listeners
   */
  stop() {
    console.log('🔔 NotificationService: Stopping all listeners');
    
    this.stopVendorNotifications();
    this.stopAnnouncements();
    
    // Clean up pending orders monitoring
    if (this.pendingOrdersQuery) {
      this.pendingOrdersQuery();
      this.pendingOrdersQuery = null;
    }
    hidePendingOrdersReminder();
    
    // Clean up event context subscription
    if (this.eventContextUnsubscribe) {
      this.eventContextUnsubscribe();
      this.eventContextUnsubscribe = null;
    }
    
    // Reset state and properties but keep listeners subscribed
    this.currentVendorId = null;
    this.currentEventId = null;
    this.isRunning = false;
    // DON'T clear listeners - keep Header subscription active
    // this.listeners = []; 
    
    // Reset state to empty but notify listeners of the change
    const newState = {
      notifications: [],
      announcements: [],
      unreadCount: 0,
      loading: false,
      history: this.currentState.history, // Keep history
      loadingHistory: false,
      currentEventId: null
    };
    this.updateState(newState);
  }

  /**
   * Connect to vendor event context for automatic event switching
   */
  connectToEventContext(selectedEventIdStore: any) {
    // Clean up existing subscription
    if (this.eventContextUnsubscribe) {
      this.eventContextUnsubscribe();
    }

    // Subscribe to event context changes
    this.eventContextUnsubscribe = selectedEventIdStore.subscribe((eventId: string | null) => {
      console.log('🔔 NotificationService: Event context changed to:', eventId);
      this.updateEventContext(eventId);
    });
  }

  /**
   * Get current state
   */
  getState(): NotificationState {
    return this.currentState;
  }

  /**
   * Track previously seen notifications to identify new ones
   */
  private seenNotificationIds = new Set<string>();
  private shownOrderToasts = new Set<string>(); // Track order IDs that have shown new order toasts
  private shownStatusToasts = new Set<string>(); // Track notification IDs that have shown status change toasts
  private lastSoundTime = 0; // Track when sound was last played
  private pendingOrdersQuery: Unsubscribe | null = null;

  constructor() {
    // Load seen notification IDs from sessionStorage to persist across route changes
    // Only run on client side
    if (typeof window !== 'undefined') {
      this.loadSeenNotifications();
    }
  }

  /**
   * Load seen notification IDs from sessionStorage
   */
  private loadSeenNotifications() {
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('seenNotificationIds');
        if (stored) {
          const seenArray = JSON.parse(stored);
          this.seenNotificationIds = new Set(seenArray);
        }
      } catch (error) {
        console.error('Error loading seen notifications:', error);
      }
    }
  }

  /**
   * Save seen notification IDs to sessionStorage
   */
  private saveSeenNotifications() {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('seenNotificationIds', JSON.stringify([...this.seenNotificationIds]));
      } catch (error) {
        console.error('Error saving seen notifications:', error);
      }
    }
  }

  /**
   * Clear session-based tracking (useful for debugging or manual reset)
   */
  clearSessionTracking() {
    this.seenNotificationIds.clear();
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem('seenNotificationIds');
        console.log('🔔 NotificationService: Session tracking cleared');
      } catch (error) {
        console.error('Error clearing session tracking:', error);
      }
    }
  }

  /**
   * Get new notifications that haven't been seen before and should show as toasts
   */
  private getNewNotifications(notifications: Notification[]): Notification[] {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago
    
    const newNotifications = notifications.filter(notification => {
      // Always check seen status first - this is the most important filter
      if (this.seenNotificationIds.has(notification.id)) {
        console.log(`🔕 Skipping already seen notification: ${notification.id}`);
        return false;
      }

      // Only show toasts for unread notifications
      if (!notification.unread) {
        console.log(`🔕 Skipping read notification: ${notification.id}`);
        return false;
      }

      // Only show toasts for recent notifications (within last hour as safety net)
      if (notification.createdAt && notification.createdAt < oneHourAgo) {
        console.log(`🔕 Skipping old notification: ${notification.id}, created: ${notification.createdAt}`);
        return false;
      }

      // For new order notifications, use order-based tracking (not notification-based)
      if (notification.message.includes('New order')) {
        const orderIdMatch = notification.message.match(/#([\w-]+)/);
        if (orderIdMatch) {
          const orderId = orderIdMatch[1];
          
          // Don't show if this order toast was already dismissed
          if (isOrderToastDismissed(orderId)) {
            console.log(`🔕 Skipping dismissed order toast: ${orderId}`);
            return false;
          }
          
          // CRITICAL: Don't show if we've already shown a toast for this order ID
          if (this.shownOrderToasts.has(orderId)) {
            console.log(`🔕 Skipping order - already shown toast for: ${orderId}`);
            return false;
          }
          
          // Only show new order toasts for very recent notifications (1 minute)
          const oneMinuteAgo = new Date(now.getTime() - 1 * 60 * 1000);
          if (notification.createdAt && notification.createdAt < oneMinuteAgo) {
            console.log(`🔕 Skipping old new order notification (>1min): ${orderId}, created: ${notification.createdAt}`);
            return false;
          }
          
          // Validate order exists and is visible to vendor before showing notification
          // This is async but we'll validate in the background
          this.validateOrderVisibility(orderId).then(isVisible => {
            if (!isVisible) {
              console.log(`🔕 Order ${orderId} is not visible to vendor yet - skipping notification`);
              // Remove from shownOrderToasts so it can be shown later when visible
              this.shownOrderToasts.delete(orderId);
            }
          });
          
          // Mark this order as having shown a toast
          this.shownOrderToasts.add(orderId);
          console.log(`🔔 Showing new order toast: ${orderId} (now tracking in shownOrderToasts)`);
          return true;
        }
      }

      // For status changes, use notification-based tracking
      if (notification.message.includes('status changed')) {
        // Don't show if we've already shown this specific status change notification
        if (this.shownStatusToasts.has(notification.id)) {
          console.log(`🔕 Skipping status change - already shown: ${notification.id}`);
          return false;
        }
        
        const tenSecondsAgo = new Date(now.getTime() - 10 * 1000);
        if (notification.createdAt && notification.createdAt < tenSecondsAgo) {
          console.log(`🔕 Skipping old status change notification (>10s): ${notification.id}, created: ${notification.createdAt}`);
          return false;
        }
        
        // Mark this status change notification as shown
        this.shownStatusToasts.add(notification.id);
        console.log(`🔔 Showing status change toast: ${notification.id} (now tracking in shownStatusToasts)`);
        return true;
      }

      // For admin announcements, show them
      if (notification.type === 'admin_announcement') {
        console.log(`🔔 Showing admin announcement toast: ${notification.id}`);
        return true;
      }

      console.log(`🔕 Skipping notification (no matching criteria): ${notification.id}`);
      return false;
    });

    // Update seen notifications set and save to sessionStorage
    newNotifications.forEach(notification => {
      console.log(`📝 Marking notification as seen for toast: ${notification.id}`);
      this.seenNotificationIds.add(notification.id);
    });
    
    // Also mark all processed notifications as seen to prevent re-processing
    notifications.forEach(notification => {
      if (!this.seenNotificationIds.has(notification.id)) {
        console.log(`📝 Marking notification as seen (processed): ${notification.id}`);
        this.seenNotificationIds.add(notification.id);
      }
    });
    this.saveSeenNotifications();

    console.log(`🔔 Total new notifications to show as toasts: ${newNotifications.length}`);
    return newNotifications;
  }

  /**
   * Show toast notification for a new notification
   */
  private showToastForNotification(notification: Notification) {
    const now = Date.now();
    const shouldPlaySound = now - this.lastSoundTime > 5000; // 5 seconds between sounds
    
    // Determine toast type and icon based on notification content
    let icon = '🔔';
    let type: 'new_order' | 'status_change' | 'admin_announcement' = 'status_change';
    let customId = notification.id;

    if (notification.message.includes('New order')) {
      icon = '🛒';
      type = 'new_order';
      
      // Extract orderId for deduplication
      const orderIdMatch = notification.message.match(/#([\w-]+)/);
      if (orderIdMatch) {
        customId = orderIdMatch[1]; // Use orderId as toast ID
        
        // Mark this order toast as shown (will be marked as dismissed when user closes it)
        // Don't mark as dismissed here, let the user dismiss it manually
      }
      
      if (shouldPlaySound) {
        this.lastSoundTime = now;
      }
    } else if (notification.message.includes('status changed')) {
      icon = '🔄';
      type = 'status_change';
    } else if (notification.type === 'admin_announcement') {
      icon = '📢';
      type = 'admin_announcement';
    }

    // Prepare message for toast display (truncate admin announcements)
    let toastMessage = notification.message;
    if (type === 'admin_announcement') {
      toastMessage = notification.message.length > 100 ? 
        `${notification.message.substring(0, 97)}...` : 
        notification.message;
    }

    // Show toast with appropriate type and id
    showNotificationToast(
      toastMessage,
      icon,
      type,
      type === 'new_order' ? 8000 : 4000, // Longer duration for new orders
      customId, // Use orderId for new orders, notification.id for others
      type === 'admin_announcement' // Only admin announcements are persistent
    );
  }

  /**
   * Validate if an order is visible to vendor (has completed payment and receipt generation)
   */
  private async validateOrderVisibility(orderId: string): Promise<boolean> {
    try {
      const orderRef = doc(db, 'fnbpayment', orderId);
      const orderSnap = await getDocs(query(collection(db, 'fnbpayment'), where('__name__', '==', orderId)));
      
      if (orderSnap.empty) {
        console.log(`Order ${orderId} not found`);
        return false;
      }
      
      const orderData = orderSnap.docs[0].data();
      const status = orderData.status;
      const visibleToVendor = orderData.visibleToVendor;
      
      // Order is visible if:
      // 1. Status is 'pending' (cash order awaiting confirmation), OR
      // 2. Status is 'paid' AND visibleToVendor is true (receipt generated), OR
      // 3. Status is 'preparing' or 'completed' (already in workflow)
      const isVisible = 
        status === 'pending' || 
        (status === 'paid' && visibleToVendor === true) ||
        status === 'preparing' ||
        status === 'completed';
      
      console.log(`Order ${orderId} visibility check:`, {
        status,
        visibleToVendor,
        isVisible
      });
      
      return isVisible;
    } catch (error) {
      console.error(`Error validating order ${orderId} visibility:`, error);
      return false;
    }
  }

  /**
   * Setup monitoring for pending paid orders
   */
  private setupPendingOrdersMonitoring() {
    // Stop existing listener
    if (this.pendingOrdersQuery) {
      this.pendingOrdersQuery();
      this.pendingOrdersQuery = null;
    }

    if (!this.currentVendorId || !this.currentEventId) {
      hidePendingOrdersReminder();
      return;
    }

    // Query for orders with status 'paid' (pending preparation)
    const ordersQuery = query(
      collection(db, 'orders'),
      where('vendorId', '==', this.currentVendorId),
      where('eventId', '==', this.currentEventId),
      where('status', '==', 'paid')
    );

    this.pendingOrdersQuery = onSnapshot(ordersQuery, (snapshot) => {
      const pendingCount = snapshot.size;
      
      if (pendingCount > 0) {
        // Show persistent reminder for pending orders
        showPendingOrdersReminder(pendingCount, false); // No sound for reminders
      } else {
        // Hide reminder when no pending orders
        hidePendingOrdersReminder();
      }
    }, (error) => {
      console.error('Pending orders monitoring error:', error);
      hidePendingOrdersReminder();
    });
  }
}

// Export singleton instance
export const notificationService = new NotificationService();