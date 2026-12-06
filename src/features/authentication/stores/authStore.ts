// authStore.ts
import { writable } from 'svelte/store';

// Define the AuthStoreState type
export type AuthStoreState = {
  user: any | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: any | null;
  isStorageFallback?: boolean; // Flag to indicate if we're running in memory-only mode
};

// Move initialState to module scope
export const initialState: AuthStoreState = {
  user: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  isStorageFallback: false
};

// Helper function to safely save to localStorage with fallback
function safeLocalStorageSet(key: string, value: string): { success: boolean; error?: string } {
  if (typeof window === 'undefined') {
    return { success: false, error: 'No window object' };
  }
  
  try {
    localStorage.setItem(key, value);
    return { success: true };
  } catch (error) {
    console.warn('localStorage quota exceeded, falling back to memory-only mode:', error);
    
    // Check if it's specifically a quota exceeded error
    if (error instanceof Error && error.message.includes('quota')) {
      return { 
        success: false, 
        error: 'QUOTA_EXCEEDED' 
      };
    }
    
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown storage error' 
    };
  }
}

// Add session persistence
function createAuthStore() {
  let storedAuth = null;
  let hasStorageError = false;
  
  if (typeof window !== 'undefined') {
    try {
      const authData = localStorage.getItem('auth');
      storedAuth = authData ? JSON.parse(authData) : null;
    } catch (error) {
      console.warn('Failed to parse stored auth data, clearing localStorage:', error);
      hasStorageError = true;
      try {
        localStorage.removeItem('auth');
      } catch (removeError) {
        console.error('Cannot access localStorage - running in storage fallback mode');
        hasStorageError = true;
      }
      storedAuth = null;
    }
  }
  
  // If we have a storage error, start with fallback state
  if (hasStorageError && storedAuth) {
    storedAuth.isStorageFallback = true;
    storedAuth.error = {
      type: 'STORAGE_ACCESS_ERROR',
      message: 'Unable to access browser storage. Authentication will work for this session only.',
      recoveryInstructions: 'Please check your browser settings or clear browsing data'
    };
  }

  const store = writable<AuthStoreState>(storedAuth || initialState);

  // Add simple, safe cross-tab synchronization
  if (typeof window !== 'undefined') {
    let syncInProgress = false;
    
    window.addEventListener('storage', (e) => {
      if (e.key === 'auth' && !syncInProgress) {
        syncInProgress = true;
        
        try {
          if (e.newValue) {
            const newAuthState = JSON.parse(e.newValue);
            console.log('🔄 Auth synchronized from another tab');
            store.set(newAuthState);
          } else {
            console.log('🔄 Logout from another tab');
            store.set(initialState);
            window.location.href = '/auth/login';
          }
        } catch (error) {
          console.warn('Sync error:', error);
        }
        
        setTimeout(() => { syncInProgress = false; }, 1000);
      }
    });
  }

  return {
    subscribe: store.subscribe,
    update: (updater: (state: AuthStoreState) => AuthStoreState) => {
      store.update(current => {
        const newState = updater(current);
        // Validate and sanitize the updated state
        const sanitizedState = {
          ...newState,
          // If user is undefined, set to null and mark as unauthenticated
          user: newState.user === undefined ? null : newState.user,
          // If user is undefined/null, ensure isAuthenticated is false
          isAuthenticated: newState.user === undefined || newState.user === null ? false : newState.isAuthenticated
        };
        
        if (typeof window !== 'undefined') {
          const result = safeLocalStorageSet('auth', JSON.stringify(sanitizedState));
          if (!result.success && result.error === 'QUOTA_EXCEEDED') {
            // Set storage fallback flag and show error
            sanitizedState.isStorageFallback = true;
            sanitizedState.error = {
              type: 'STORAGE_QUOTA_EXCEEDED',
              message: 'Storage quota exceeded. Authentication will work for this session only. Please clear your browser data or contact support.',
              recoveryInstructions: 'Go to Settings > Clear browsing data > Cached images and files'
            };
            console.error('🚨 localStorage quota exceeded - running in memory-only mode');
          }
        }
        return sanitizedState;
      });
    },
    set: (value: AuthStoreState) => {
      // Validate and sanitize the auth state
      const sanitizedValue = {
        ...value,
        // If user is undefined, set to null and mark as unauthenticated
        user: value.user === undefined ? null : value.user,
        // If user is undefined/null, ensure isAuthenticated is false
        isAuthenticated: value.user === undefined || value.user === null ? false : value.isAuthenticated
      };
      
      if (typeof window !== 'undefined') {
        const result = safeLocalStorageSet('auth', JSON.stringify(sanitizedValue));
        if (!result.success && result.error === 'QUOTA_EXCEEDED') {
          // Set storage fallback flag and show error
          sanitizedValue.isStorageFallback = true;
          sanitizedValue.error = {
            type: 'STORAGE_QUOTA_EXCEEDED',
            message: 'Storage quota exceeded. Authentication will work for this session only. Please clear your browser data or contact support.',
            recoveryInstructions: 'Go to Settings > Clear browsing data > Cached images and files'
          };
          console.error('🚨 localStorage quota exceeded - running in memory-only mode');
        }
      }
      store.set(sanitizedValue);
    },
    
    // Reset to initial state (useful for testing and error recovery)
    reset: () => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('auth');
      }
      store.set(initialState);
    }
  };
}

export const authStore = createAuthStore();

// Update logout to clear storage
export const logout = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('auth');
  }
  authStore.set(initialState);
};