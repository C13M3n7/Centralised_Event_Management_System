import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export interface OfflineState {
  isOnline: boolean;
  lastOfflineTime: number | null;
  showOfflineBanner: boolean;
  hasShownNotification: boolean;
}

const createOfflineStore = () => {
  const initialState: OfflineState = {
    isOnline: browser ? navigator.onLine : true,
    lastOfflineTime: null,
    showOfflineBanner: false,
    hasShownNotification: false
  };

  const { subscribe, set, update } = writable<OfflineState>(initialState);

  return {
    subscribe,
    setOnline: () => update(state => ({ 
      ...state, 
      isOnline: true, 
      showOfflineBanner: false,
      hasShownNotification: false
    })),
    setOffline: () => update(state => ({ 
      ...state, 
      isOnline: false, 
      lastOfflineTime: Date.now(),
      showOfflineBanner: true,
      hasShownNotification: false
    })),
    hideBanner: () => update(state => ({ 
      ...state, 
      showOfflineBanner: false 
    })),
    setNotificationShown: () => update(state => ({
      ...state,
      hasShownNotification: true
    })),
    reset: () => set(initialState)
  };
};

export const offlineStore = createOfflineStore();