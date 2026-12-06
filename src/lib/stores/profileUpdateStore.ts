import { writable } from 'svelte/store';

interface ProfileUpdate {
  firstName?: string;
  lastName?: string;
  email?: string;
  photoURL?: string;
  timestamp: number;
}

function createProfileUpdateStore() {
  const { subscribe, set } = writable<ProfileUpdate | null>(null);

  return {
    subscribe,
    notify: (update: Omit<ProfileUpdate, 'timestamp'>) => {
      console.log('[ProfileUpdateStore] Notifying update:', update);
      set({ ...update, timestamp: Date.now() });
    },
    clear: () => {
      console.log('[ProfileUpdateStore] Clearing update');
      set(null);
    }
  };
}

export const profileUpdateStore = createProfileUpdateStore();
