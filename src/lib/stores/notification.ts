import { writable } from 'svelte/store';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface Notification {
    message: string;
    type: NotificationType;
    id?: string;
    duration?: number;
}

// Create a writable store for notifications
export const notifications = writable<Notification[]>([]);

// Function to add a notification
export function addNotification(notification: Notification): void {
    const id = Math.random().toString(36).substring(2, 9);
    const notificationWithId = { ...notification, id };
    
    notifications.update(current => [...current, notificationWithId]);
    
    // Auto-remove notification after duration (default: 5 seconds)
    const duration = notification.duration || 5000;
    setTimeout(() => {
        removeNotification(id);
    }, duration);
}

// Function to remove a notification
export function removeNotification(id: string): void {
    notifications.update(current => current.filter(n => n.id !== id));
}

// Helper functions for different notification types
export const showNotification = {
    set: (notification: Notification) => addNotification(notification),
    
    success: (message: string, duration?: number) => 
        addNotification({ message, type: 'success', duration }),
    
    error: (message: string, duration?: number) => 
        addNotification({ message, type: 'error', duration }),
    
    warning: (message: string, duration?: number) => 
        addNotification({ message, type: 'warning', duration }),
    
    info: (message: string, duration?: number) => 
        addNotification({ message, type: 'info', duration })
};
