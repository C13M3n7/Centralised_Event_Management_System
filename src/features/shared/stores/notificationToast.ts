import { writable } from 'svelte/store';

export type ToastType = 'new_order' | 'status_change' | 'admin_announcement' | 'pending_orders_reminder' | 'network_success' | 'network_warning' | 'network_error';
export type Toast = {
  id: string;
  message: string;
  icon?: string;
  type: ToastType;
  duration?: number; // Only for auto-dismiss toasts
  persistent?: boolean; // For announcements - don't auto-dismiss
  orderCount?: number; // For pending orders reminder
  fullMessage?: string; // Full message for admin announcements (before truncation)
};

export const notificationToasts = writable<Toast[]>([]);

// Store for dismissed announcement IDs to prevent re-showing
export const dismissedAnnouncements = writable<Set<string>>(new Set());

let toastId = 0;
export function showNotificationToast(message: string, icon = '🔔', type: ToastType = 'status_change', duration?: number, customId?: string, persistent = false) {
  toastId++;
  // For new_order, use customId (orderId) as the toast id to prevent duplicates
  // For admin_announcement, use customId (notificationId) as the toast id
  const id = (type === 'new_order' || type === 'admin_announcement') && customId ? customId : `${Date.now()}-${toastId}`;
  const toast: Toast = { 
    id, 
    message, 
    icon, 
    type, 
    duration: persistent ? undefined : (duration || 4000),
    persistent 
  };
  
  notificationToasts.update((toasts) => {
    // For new_order and admin_announcement, replace any existing toast with the same id
    if (type === 'new_order' || type === 'admin_announcement') {
      return [...toasts.filter((t) => t.id !== id), toast];
    }
    return [...toasts, toast];
  });
  
  // Auto-dismiss for non-persistent toasts
  if (!persistent && (duration || 4000) > 0) {
    setTimeout(() => {
      notificationToasts.update((toasts) => toasts.filter((t) => t.id !== id));
    }, duration || 4000);
  }
}

export function dismissToast(id: string) {
  notificationToasts.update((toasts) => {
    const dismissedToast = toasts.find(t => t.id === id);
    
    // If it's a new_order toast, store the dismissal for persistence
    if (dismissedToast && dismissedToast.type === 'new_order') {
      storeDismissedOrderToast(id);
    }
    
    return toasts.filter((t) => t.id !== id);
  });
}

// Store dismissed order toast IDs to prevent them from reappearing
function storeDismissedOrderToast(orderId: string) {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('dismissedOrderToasts');
      const dismissedList = stored ? JSON.parse(stored) : [];
      
      if (!dismissedList.includes(orderId)) {
        dismissedList.push(orderId);
        // Keep only last 100 dismissed orders to prevent localStorage bloat
        if (dismissedList.length > 100) {
          dismissedList.splice(0, dismissedList.length - 100);
        }
        localStorage.setItem('dismissedOrderToasts', JSON.stringify(dismissedList));
      }
    } catch (error) {
      console.error('Error storing dismissed order toast:', error);
    }
  }
}

// Check if an order toast was previously dismissed
export function isOrderToastDismissed(orderId: string): boolean {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('dismissedOrderToasts');
      const dismissedList = stored ? JSON.parse(stored) : [];
      return dismissedList.includes(orderId);
    } catch (error) {
      console.error('Error checking dismissed order toast:', error);
      return false;
    }
  }
  return false;
}

// New function specifically for dismissing announcements
export function dismissAnnouncementToast(announcementId: string) {
  // Remove from current toasts
  notificationToasts.update((toasts) => toasts.filter((t) => t.id !== announcementId));
  
  // Add to dismissed announcements to prevent re-showing
  dismissedAnnouncements.update((dismissed) => {
    const newSet = new Set(dismissed);
    newSet.add(announcementId);
    // Store in localStorage for persistence
    localStorage.setItem('dismissedAnnouncements', JSON.stringify([...newSet]));
    return newSet;
  });
}

// Function to check if an announcement was previously dismissed
export function isAnnouncementDismissed(announcementId: string): boolean {
  let dismissed = false;
  dismissedAnnouncements.subscribe((dismissedSet) => {
    dismissed = dismissedSet.has(announcementId);
  })();
  return dismissed;
}

// Initialize dismissed announcements from localStorage
export function initializeDismissedAnnouncements() {
  if (typeof localStorage !== 'undefined') {
    try {
      const stored = localStorage.getItem('dismissedAnnouncements');
      if (stored) {
        const dismissedArray = JSON.parse(stored);
        dismissedAnnouncements.set(new Set(dismissedArray));
      }
    } catch (error) {
      console.error('Error loading dismissed announcements:', error);
    }
  }
}

export function clearAllToasts() {
  notificationToasts.set([]);
}

// New function to show pending orders reminder
export function showPendingOrdersReminder(orderCount: number, playSound = false) {
  const reminderId = 'pending_orders_reminder';
  
  // Remove any existing pending orders reminder
  notificationToasts.update((toasts) => toasts.filter((t) => t.id !== reminderId));
  
  if (orderCount > 0) {
    const message = orderCount === 1 
      ? `1 order waiting to be prepared`
      : `${orderCount} orders waiting to be prepared`;
    
    const toast: Toast = {
      id: reminderId,
      message,
      icon: '⏳',
      type: 'pending_orders_reminder',
      persistent: true, // Don't auto-dismiss
      orderCount
    };
    
    notificationToasts.update((toasts) => [...toasts, toast]);
    
    // Play sound only if requested (for new orders, not reminders)
    if (playSound && typeof window !== 'undefined') {
      // You can add sound logic here if needed
    }
  }
}

// New function to hide pending orders reminder
export function hidePendingOrdersReminder() {
  notificationToasts.update((toasts) => toasts.filter((t) => t.id !== 'pending_orders_reminder'));
}
