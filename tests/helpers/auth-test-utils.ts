/**
 * Authentication Test Utilities
 * Helper functions for testing authentication flows
 */

import { vi } from 'vitest';

export interface MockUser {
  uid: string;
  email: string;
  displayName?: string;
  role: 'user' | 'vendor' | 'admin';
  isLoyaltyMember?: boolean;
  vendorId?: string;
}

export interface MockFirebaseUser {
  uid: string;
  email: string;
  displayName?: string;
  getIdToken: () => Promise<string>;
}

/**
 * Creates a mock Firebase user for testing
 */
export function createMockFirebaseUser(user: MockUser): MockFirebaseUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email.split('@')[0],
    getIdToken: vi.fn().mockResolvedValue(`mock-token-${user.uid}`),
  };
}

/**
 * Creates mock Firestore user document data
 */
export function createMockUserDocument(user: MockUser) {
  return {
    email: user.email,
    role: user.role,
    firstName: user.displayName?.split(' ')[0] || 'Test',
    lastName: user.displayName?.split(' ')[1] || 'User',
    loyaltyMember: user.isLoyaltyMember || false,
    vendorId: user.vendorId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Mock localStorage utilities
 */
export class MockLocalStorage {
  private storage: Map<string, string> = new Map();

  getItem(key: string): string | null {
    return this.storage.get(key) || null;
  }

  setItem(key: string, value: string): void {
    this.storage.set(key, value);
  }

  removeItem(key: string): void {
    this.storage.delete(key);
  }

  clear(): void {
    this.storage.clear();
  }

  // Helper to get all stored data
  getAllItems(): Record<string, string> {
    return Object.fromEntries(this.storage);
  }
}

/**
 * Test data constants
 */
export const TEST_USERS = {
  REGULAR_USER: {
    uid: 'test-user-001',
    email: 'user@test.com',
    displayName: 'Test User',
    role: 'user' as const,
    isLoyaltyMember: true,
  },
  VENDOR_USER: {
    uid: 'test-vendor-001',
    email: 'vendor@test.com',
    displayName: 'Test Vendor',
    role: 'vendor' as const,
    vendorId: 'vendor-001',
  },
  ADMIN_USER: {
    uid: 'test-admin-001',
    email: 'admin@test.com',
    displayName: 'Test Admin',  
    role: 'admin' as const,
  },
  UNREGISTERED_USER: {
    uid: 'test-unregistered-001',
    email: 'unregistered@test.com',
    displayName: 'Unregistered User',
    role: 'user' as const,
  },
} as const;

/**
 * Mock auth state for testing
 */
export function createMockAuthState(user: MockUser | null) {
  return {
    user: user ? createMockFirebaseUser(user) : null,
    isAuthenticated: !!user,
    loading: false,
    error: null,
  };
}

/**
 * Simulate Google OAuth popup flow
 */
export function mockGoogleSignInFlow(user: MockUser) {
  return {
    user: createMockFirebaseUser(user),
    credential: null,
    operationType: 'signIn',
    providerId: 'google.com',
  };
}

/**
 * Mock Firestore query responses
 */
export function mockFirestoreQueryEmpty() {
  return {
    empty: true,
    docs: [],
    size: 0,
  };
}

export function mockFirestoreQueryWithUser(user: MockUser) {
  return {
    empty: false,
    docs: [{
      id: user.uid,
      data: () => createMockUserDocument(user),
      exists: () => true,
    }],
    size: 1,
  };
}

/**
 * Mock role checking responses
 */
export function mockVendorCheckResponse(isVendor: boolean, vendorDetails?: any) {
  if (!isVendor) {
    return { isVendor: false };
  }
  
  return {
    isVendor: true,
    vendorId: vendorDetails?.vendorId || 'vendor-001',
    eventId: vendorDetails?.eventId || null,
    isUnifiedVendor: true,
    vendorInfo: vendorDetails?.vendorInfo || {
      businessName: 'Test Vendor',
      status: 'approved',
    },
  };
}

/**
 * Wait for async operations in tests
 */
export function waitForAsync(ms: number = 0) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Mock window.location for redirect testing
 */
export function mockWindowLocation() {
  const mockLocation = {
    href: 'http://localhost:5173',
    origin: 'http://localhost:5173',
    assign: vi.fn(),
    replace: vi.fn(),
    reload: vi.fn(),
  };
  
  Object.defineProperty(window, 'location', {
    value: mockLocation,
    writable: true,
  });
  
  return mockLocation;
}

/**
 * Create mock page store for SvelteKit
 */
export function createMockPageStore(params: Record<string, string> = {}, searchParams: Record<string, string> = {}) {
  return {
    subscribe: vi.fn(),
    url: {
      searchParams: {
        get: (key: string) => searchParams[key] || null,
      },
    },
    params,
  };
}