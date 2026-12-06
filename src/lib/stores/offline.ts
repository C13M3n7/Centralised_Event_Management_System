import { writable } from 'svelte/store';

export const isOffline = writable(typeof window !== 'undefined' ? !navigator.onLine : false);
export const wasOffline = writable(false);

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    const wasOfflineValue = !navigator.onLine; // previous state before this event
    wasOffline.set(wasOfflineValue);
    isOffline.set(false);
    
    // Trigger cart sync and other recovery operations when coming back online
    setTimeout(() => {
      // Allow other components to react to online status change
      window.dispatchEvent(new CustomEvent('app:online-recovered'));
    }, 100);
  });
  
  window.addEventListener('offline', () => {
    isOffline.set(true);
    wasOffline.set(false);
  });
}