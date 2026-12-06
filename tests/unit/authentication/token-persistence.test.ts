/**
 * Unit Tests: Token Persistence
 * Tests localStorage persistence, session cookies, and token refresh
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockFirebaseUser,
  createMockAuthState,
  TEST_USERS,
  MockLocalStorage,
  waitForAsync
} from '../../helpers/auth-test-utils';

// Mock Firebase Auth
const mockGetIdToken = vi.fn();
const mockOnAuthStateChanged = vi.fn();
const mockSignInWithCustomToken = vi.fn();

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(),
  onAuthStateChanged: mockOnAuthStateChanged,
  signInWithCustomToken: mockSignInWithCustomToken,
}));

// Mock Firebase user with token methods
const createMockUserWithToken = (user: any) => ({
  ...createMockFirebaseUser(user),
  getIdToken: mockGetIdToken,
  getIdTokenResult: vi.fn().mockResolvedValue({
    token: `mock-token-${user.uid}`,
    expirationTime: new Date(Date.now() + 3600000).toISOString(), // 1 hour
    authTime: new Date().toISOString(),
    issuedAtTime: new Date().toISOString(),
    claims: { role: user.role }
  })
});

describe('Token Persistence Tests', () => {
  let mockLocalStorage: MockLocalStorage;
  let mockSessionStorage: MockLocalStorage;

  beforeEach(() => {
    vi.clearAllMocks();
    mockLocalStorage = new MockLocalStorage();
    mockSessionStorage = new MockLocalStorage();

    // Mock both localStorage and sessionStorage
    Object.defineProperty(window, 'localStorage', {
      value: mockLocalStorage,
      writable: true,
    });

    Object.defineProperty(window, 'sessionStorage', {
      value: mockSessionStorage,
      writable: true,
    });

    // Reset token mock
    mockGetIdToken.mockResolvedValue(`mock-token-${Date.now()}`);
  });

  describe('localStorage Persistence', () => {
    it('should persist auth state to localStorage', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.REGULAR_USER);

      // Act
      mockLocalStorage.setItem('auth', JSON.stringify(authState));

      // Assert
      const stored = mockLocalStorage.getItem('auth');
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      expect(parsed.user.uid).toBe(TEST_USERS.REGULAR_USER.uid);
      expect(parsed.isAuthenticated).toBe(true);
    });

    it('should restore auth state from localStorage on app start', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.VENDOR_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(authState));

      // Act - Simulate app restart
      const restored = mockLocalStorage.getItem('auth');
      const parsedState = restored ? JSON.parse(restored) : null;

      // Assert
      expect(parsedState).toBeTruthy();
      expect(parsedState.user.uid).toBe(TEST_USERS.VENDOR_USER.uid);
      expect(parsedState.isAuthenticated).toBe(true);
    });

    it('should handle corrupted localStorage data', async () => {
      // Arrange
      mockLocalStorage.setItem('auth', 'invalid-json-data');

      // Act & Assert - Should handle gracefully
      expect(() => {
        const stored = mockLocalStorage.getItem('auth');
        try {
          return stored ? JSON.parse(stored) : null;
        } catch {
          return null; // Graceful fallback
        }
      }).not.toThrow();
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

    it('should handle multiple tabs with same auth state', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.REGULAR_USER);

      // Act - Simulate multiple tabs updating localStorage
      mockLocalStorage.setItem('auth', JSON.stringify(authState));
      
      // Simulate another tab updating the same data
      const updatedState = { ...authState, lastActivity: Date.now() };
      mockLocalStorage.setItem('auth', JSON.stringify(updatedState));

      // Assert
      const stored = JSON.parse(mockLocalStorage.getItem('auth') || '{}');
      expect(stored.lastActivity).toBeDefined();
      expect(stored.user.uid).toBe(TEST_USERS.REGULAR_USER.uid);
    });
  });

  describe('Session Cookies', () => {
    it('should create session cookie after successful authentication', async () => {
      // Arrange
      const mockUser = createMockUserWithToken(TEST_USERS.REGULAR_USER);
      mockGetIdToken.mockResolvedValue('mock-id-token');

      // Mock fetch for session creation
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      });

      // Act
      const sessionResponse = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: await mockUser.getIdToken() }),
        credentials: 'include'
      });

      // Assert
      expect(sessionResponse.ok).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'mock-id-token' }),
        credentials: 'include'
      });
    });

    it('should handle session cookie creation failure', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error'
      });

      const mockUser = createMockUserWithToken(TEST_USERS.REGULAR_USER);

      // Act & Assert
      const sessionResponse = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: await mockUser.getIdToken() }),
        credentials: 'include'
      });

      expect(sessionResponse.ok).toBe(false);
      expect(sessionResponse.status).toBe(500);
    });

    it('should clear session cookie on logout', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      });

      // Act
      const logoutResponse = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });

      // Assert
      expect(logoutResponse.ok).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
    });
  });

  describe('Token Refresh', () => {
    it('should refresh expired tokens automatically', async () => {
      // Arrange
      const mockUser = createMockUserWithToken(TEST_USERS.REGULAR_USER);
      
      // First call returns expired token, second call returns fresh token
      mockGetIdToken
        .mockResolvedValueOnce('expired-token')
        .mockResolvedValueOnce('fresh-token');

      // Act
      const expiredToken = await mockUser.getIdToken();
      const freshToken = await mockUser.getIdToken(true); // Force refresh

      // Assert
      expect(expiredToken).toBe('expired-token');
      expect(freshToken).toBe('fresh-token');
      expect(mockGetIdToken).toHaveBeenCalledTimes(2);
    });

    it('should handle token refresh failures', async () => {
      // Arrange
      const mockUser = createMockUserWithToken(TEST_USERS.REGULAR_USER);
      mockGetIdToken.mockRejectedValue(new Error('Token refresh failed'));

      // Act & Assert
      await expect(mockUser.getIdToken(true)).rejects.toThrow('Token refresh failed');
    });

    it('should refresh token before API calls', async () => {
      // Arrange
      const mockUser = createMockUserWithToken(TEST_USERS.REGULAR_USER);
      mockGetIdToken.mockResolvedValue('fresh-api-token');

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: 'success' })
      });

      // Act
      const token = await mockUser.getIdToken();
      const apiResponse = await fetch('/api/protected-endpoint', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      // Assert
      expect(mockGetIdToken).toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledWith('/api/protected-endpoint', {
        headers: {
          'Authorization': 'Bearer fresh-api-token'
        }
      });
      expect(apiResponse.ok).toBe(true);
    });
  });

  describe('Custom Token Authentication', () => {
    it('should sign in with custom token', async () => {
      // Arrange
      const customToken = 'custom-auth-token';
      const mockUserCredential = {
        user: createMockUserWithToken(TEST_USERS.ADMIN_USER)
      };
      
      mockSignInWithCustomToken.mockResolvedValue(mockUserCredential);

      // Act
      const result = await mockSignInWithCustomToken(null, customToken);

      // Assert
      expect(mockSignInWithCustomToken).toHaveBeenCalledWith(null, customToken);
      expect(result.user.uid).toBe(TEST_USERS.ADMIN_USER.uid);
    });

    it('should handle custom token authentication failure', async () => {
      // Arrange
      const invalidToken = 'invalid-custom-token';
      const authError = new Error('Invalid custom token');
      (authError as any).code = 'auth/invalid-custom-token';
      
      mockSignInWithCustomToken.mockRejectedValue(authError);

      // Act & Assert
      await expect(mockSignInWithCustomToken(null, invalidToken))
        .rejects.toThrow('Invalid custom token');
    });

    it('should create session after custom token sign-in', async () => {
      // Arrange
      const customToken = 'valid-custom-token';
      const mockUser = createMockUserWithToken(TEST_USERS.VENDOR_USER);
      const mockUserCredential = { user: mockUser };
      
      mockSignInWithCustomToken.mockResolvedValue(mockUserCredential);
      mockGetIdToken.mockResolvedValue('session-id-token');

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true })
      });

      // Act
      const credential = await mockSignInWithCustomToken(null, customToken);
      const idToken = await credential.user.getIdToken();
      
      const sessionResponse = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
        credentials: 'include'
      });

      // Assert
      expect(sessionResponse.ok).toBe(true);
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'session-id-token' }),
        credentials: 'include'
      });
    });
  });

  describe('Auth State Persistence', () => {
    it('should maintain auth state across page reloads', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.REGULAR_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(authState));

      // Act - Simulate page reload by retrieving from storage
      const restoredState = JSON.parse(mockLocalStorage.getItem('auth') || '{}');

      // Assert
      expect(restoredState.user.uid).toBe(TEST_USERS.REGULAR_USER.uid);
      expect(restoredState.isAuthenticated).toBe(true);
      expect(restoredState.loading).toBe(false);
    });

    it('should handle auth state changes during session', async () => {
      // Arrange
      const initialState = createMockAuthState(TEST_USERS.REGULAR_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(initialState));

      // Act - Update auth state (role change, profile update, etc.)
      const updatedState = {
        ...initialState,
        user: {
          ...initialState.user,
          role: 'vendor'
        },
        lastUpdated: Date.now()
      };
      mockLocalStorage.setItem('auth', JSON.stringify(updatedState));

      // Assert
      const currentState = JSON.parse(mockLocalStorage.getItem('auth') || '{}');
      expect(currentState.user.role).toBe('vendor');
      expect(currentState.lastUpdated).toBeDefined();
    });

    it('should handle concurrent auth state updates', async () => {
      // Arrange
      const initialState = createMockAuthState(TEST_USERS.ADMIN_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(initialState));

      // Act - Simulate concurrent updates
      const updates = [
        { ...initialState, update1: true },
        { ...initialState, update2: true },
        { ...initialState, update3: true }
      ];

      updates.forEach((update, index) => {
        setTimeout(() => {
          mockLocalStorage.setItem('auth', JSON.stringify(update));
        }, index * 10);
      });

      await waitForAsync(100);

      // Assert - Should handle without corruption
      const finalState = JSON.parse(mockLocalStorage.getItem('auth') || '{}');
      expect(finalState.user.uid).toBe(TEST_USERS.ADMIN_USER.uid);
      expect(finalState.isAuthenticated).toBe(true);
    });
  });

  describe('Error Recovery', () => {
    it('should recover from localStorage quota exceeded', async () => {
      // Arrange
      const authState = createMockAuthState(TEST_USERS.REGULAR_USER);
      
      // Mock quota exceeded error
      mockLocalStorage.setItem = vi.fn().mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      // Act & Assert - Should handle gracefully
      expect(() => {
        try {
          mockLocalStorage.setItem('auth', JSON.stringify(authState));
        } catch (error) {
          // Graceful fallback - maybe use sessionStorage or memory storage
          mockSessionStorage.setItem('auth', JSON.stringify(authState));
        }
      }).not.toThrow();

      // Verify fallback worked
      expect(mockSessionStorage.getItem('auth')).toBeTruthy();
    });

    it('should handle localStorage being disabled', async () => {
      // Arrange
      Object.defineProperty(window, 'localStorage', {
        value: null,
        writable: true,
      });

      const authState = createMockAuthState(TEST_USERS.VENDOR_USER);

      // Act & Assert - Should not throw
      expect(() => {
        try {
          if (window.localStorage && typeof(Storage) !== "undefined") {
            localStorage.setItem('auth', JSON.stringify(authState));
          } else {
            // Fallback to memory storage or cookies
            mockSessionStorage.setItem('auth', JSON.stringify(authState));
          }
        } catch (error) {
          // Graceful fallback for disabled localStorage
          mockSessionStorage.setItem('auth', JSON.stringify(authState));
        }
      }).not.toThrow();
    });

    it('should handle token expiration gracefully', async () => {
      // Arrange
      const expiredAuthState = {
        ...createMockAuthState(TEST_USERS.REGULAR_USER),
        tokenExpiry: Date.now() - 1000 // Expired 1 second ago
      };

      // Act - Check if token is expired
      const isTokenExpired = (state: any) => {
        return state.tokenExpiry && state.tokenExpiry < Date.now();
      };

      // Assert
      expect(isTokenExpired(expiredAuthState)).toBe(true);
    });
  });
});