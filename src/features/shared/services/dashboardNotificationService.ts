// src/features/shared/services/dashboardNotificationService.ts
import { onSnapshot, collection, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { showNotificationToast } from '$features/shared/stores/notificationToast';

export class DashboardNotificationService {
  private unsubscribe: (() => void) | null = null;
  private processedNotifications = new Set<string>();

  /**
   * Start listening for dashboard-specific notifications
   * @param userId - The current user's ID
   * @param userType - The user type ('user', 'vendor', 'admin')
   * @param dashboardType - The current dashboard ('user-dashboard', 'vendor-dashboard', 'admin-dashboard')
   */
  startListening(userId: string, userType: string, dashboardType: string) {
    if (this.unsubscribe) {
      this.unsubscribe();
    }

    // Listen for new user notifications that match this dashboard
    const notificationsRef = collection(db, 'user_notifications');
    const q = query(
      notificationsRef,
      where('userId', '==', userId),
      where('userType', '==', userType),
      where('read', '==', false),
      orderBy('createdAt', 'desc'),
      limit(10)
    );

    this.unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const notification = change.doc.data();
          const notificationId = change.doc.id;

          // Skip if already processed
          if (this.processedNotifications.has(notificationId)) {
            return;
          }

          // Check if this notification should be shown on current dashboard
          const targetDashboard = notification.targetDashboard || 'all';
          const shouldShow = targetDashboard === 'all' || targetDashboard === dashboardType;

          if (shouldShow && notification.type === 'admin_announcement') {
            // Show toast notification
            this.showDashboardToast(notification);
            this.processedNotifications.add(notificationId);
          }
        }
      });
    });
  }

  private showDashboardToast(notification: any) {
    const icon = this.getNotificationIcon(notification.category, notification.isUrgent);
    const message = this.formatNotificationMessage(notification);
    
    showNotificationToast(
      message,
      icon,
      'status_change', // Use existing toast type
      notification.isUrgent ? 10000 : 6000 // Urgent notifications stay longer
    );

    // Play sound for urgent notifications
    if (notification.isUrgent) {
      this.playNotificationSound();
    }
  }

  private getNotificationIcon(category: string, isUrgent: boolean): string {
    if (isUrgent) return '🚨';
    
    switch (category) {
      case 'system': return '🔧';
      case 'maintenance': return '⚠️';
      case 'security': return '🔒';
      case 'promotion': return '🎉';
      case 'urgent': return '🚨';
      default: return '📢';
    }
  }

  private formatNotificationMessage(notification: any): string {
    const prefix = notification.isUrgent ? 'URGENT: ' : '';
    return `${prefix}${notification.title} - ${notification.message}`;
  }

  private playNotificationSound() {
    try {
      const audio = new Audio('/notification.mp3');
      audio.volume = 0.5;
      audio.play().catch(e => console.log('Could not play notification sound:', e));
    } catch (e) {
      console.log('Audio not available:', e);
    }
  }

  stopListening() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.processedNotifications.clear();
  }
}

// Singleton instance
export const dashboardNotificationService = new DashboardNotificationService();