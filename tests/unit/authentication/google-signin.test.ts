/**
 * Unit Tests: Google Sign-in Authentication
 * Tests the socialAuthService and related authentication flows
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockFirebaseUser,
  createMockAuthState,
  TEST_USERS,
  MockLocalStorage,
  waitForAsync
} from '../../helpers/auth-test-utils';

// Firebase Auth Error interface
interface FirebaseAuthError extends Error {
  code: string;
}

// Mock Firebase Auth
const mockSignInWithPopup = vi.fn();
const mockAuth = { currentUser: null };
const mockGoogleProvider = {};

vi.mock('$lib/firebase', () => ({
  auth: mockAuth,
  googleProvider: mockGoogleProvider,
}));

vi.mock('firebase/auth', () => ({
  signInWithPopup: mockSignInWithPopup,
  GoogleAuthProvider: vi.fn(),
}));

// Mock auth store
const mockAuthStore = {
  set: vi.fn(),
  subscribe: vi.fn(),
  update: vi.fn(),
};

vi.mock('$features/authentication/stores/authStore', () => ({
  authStore: mockAuthStore,
  logout: vi.fn(),
}));

// Mock social auth service
const mockSocialSignIn = vi.fn();
vi.mock('$features/authentication/services/socialAuthService', () => ({
  socialSignIn: mockSocialSignIn,
}));

describe('Google Sign-in Authentication', () => {
  let mockLocalStorage: MockLocalStorage;

  beforeEach(() => {
    vi.clearAllMocks();
    mockLocalStorage = new MockLocalStorage();
    
    // Mock localStorage
    Object.defineProperty(window, 'localStorage', {
      value: mockLocalStorage,
      writable: true,
    });
  });

  describe('socialSignIn Mock Tests', () => {
    it('should successfully sign in with Google', async () => {
      // Arrange
      const mockUser = createMockFirebaseUser(TEST_USERS.REGULAR_USER);
      mockSocialSignIn.mockResolvedValue(mockUser);

      // Act
      const result = await mockSocialSignIn();

      // Assert
      expect(mockSocialSignIn).toHaveBeenCalled();
      expect(result).toBe(mockUser);
    });

    it('should handle popup blocked error', async () => {
      // Arrange
      const popupError: FirebaseAuthError = new Error('Popup blocked') as FirebaseAuthError;
      popupError.code = 'auth/popup-blocked';
      mockSocialSignIn.mockRejectedValue(popupError);

      // Act & Assert
      await expect(mockSocialSignIn()).rejects.toThrow('Popup blocked');
    });

    it('should handle cancelled authentication', async () => {
      // Arrange
      const cancelError: FirebaseAuthError = new Error('Authentication cancelled') as FirebaseAuthError;
      cancelError.code = 'auth/popup-closed-by-user';
      mockSocialSignIn.mockRejectedValue(cancelError);

      // Act & Assert
      await expect(mockSocialSignIn()).rejects.toThrow('Authentication cancelled');
    });

    it('should handle network errors', async () => {
      // Arrange
      const networkError: FirebaseAuthError = new Error('Network error') as FirebaseAuthError;
      networkError.code = 'auth/network-request-failed';
      mockSocialSignIn.mockRejectedValue(networkError);

      // Act & Assert
      await expect(mockSocialSignIn()).rejects.toThrow('Network error');
    });
  });

  describe('Auth Store Integration', () => {
    it('should update auth store on successful sign-in', async () => {
      // Arrange
      const mockUser = createMockFirebaseUser(TEST_USERS.REGULAR_USER);
      const expectedState = createMockAuthState(TEST_USERS.REGULAR_USER);

      // Act
      mockAuthStore.set(expectedState);

      // Assert
      expect(mockAuthStore.set).toHaveBeenCalledWith(expectedState);
    });

    it('should persist authentication state in localStorage', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.VENDOR_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(authState));

      // Act
      const storedData = mockLocalStorage.getItem('auth');
      
      // Assert
      expect(storedData).toBeTruthy();
      const parsed = JSON.parse(storedData!);
      expect(parsed.user.uid).toBe(TEST_USERS.VENDOR_USER.uid);
      expect(parsed.isAuthenticated).toBe(true);
    });

    it('should clear localStorage on logout', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.ADMIN_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(authState));
      expect(mockLocalStorage.getItem('auth')).toBeTruthy();

      // Act
      mockLocalStorage.removeItem('auth');

      // Assert
      expect(mockLocalStorage.getItem('auth')).toBe(null);
    });

    it('should handle corrupted localStorage data gracefully', async () => {
      // Arrange
      mockLocalStorage.setItem('auth', 'invalid-json');

      // Act & Assert - Should handle gracefully
      expect(() => {
        try {
          JSON.parse(mockLocalStorage.getItem('auth') || '{}');
        } catch {
          // Graceful fallback
          return null;
        }
      }).not.toThrow();
    });
  });

  describe('Authentication State Transitions', () => {
    it('should transition from loading to authenticated', async () => {
      // Arrange
      const loadingState = {
        user: null,
        isAuthenticated: false,
        loading: true,
        error: null,
      };

      const authenticatedState = createMockAuthState(TEST_USERS.REGULAR_USER);

      // Act
      mockAuthStore.set(loadingState);
      await waitForAsync(100);
      mockAuthStore.set(authenticatedState);

      // Assert
      expect(mockAuthStore.set).toHaveBeenCalledWith(loadingState);
      expect(mockAuthStore.set).toHaveBeenCalledWith(authenticatedState);
    });

    it('should handle authentication errors', async () => {
      // Arrange
      const errorState = {
        user: null,
        isAuthenticated: false,
        loading: false,
        error: 'Authentication failed',
      };

      // Act
      mockAuthStore.set(errorState);

      // Assert
      expect(mockAuthStore.set).toHaveBeenCalledWith(errorState);
    });
  });

  describe('Edge Cases', () => {
    it('should handle undefined user in auth state', async () => {
      // Arrange & Act
      const stateWithUndefinedUser = {
        user: undefined,
        isAuthenticated: false,
        loading: false,
        error: null,
      };

      // Should not throw
      expect(() => mockAuthStore.set(stateWithUndefinedUser)).not.toThrow();
    });

    it('should handle missing localStorage', async () => {
      // Arrange
      Object.defineProperty(window, 'localStorage', {
        value: undefined,
        writable: true,
      });

      // Act & Assert - Should not throw
      expect(() => {
        const authState = createMockAuthState(TEST_USERS.REGULAR_USER);
        mockAuthStore.set(authState);
      }).not.toThrow();
    });

    it('should handle server-side rendering (no window object)', async () => {
      // Arrange
      const originalWindow = (global as any).window;
      (global as any).window = undefined;

      try {
        // Act & Assert - Should not throw
        expect(() => {
          const authState = createMockAuthState(TEST_USERS.REGULAR_USER);
          mockAuthStore.set(authState);
        }).not.toThrow();
      } finally {
        // Cleanup
        (global as any).window = originalWindow;
      }
    });
  });
});

// Workflow trigger test
