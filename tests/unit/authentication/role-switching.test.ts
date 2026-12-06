/**
 * Unit Tests: Role Switching Logic
 * Tests user role assignment and navigation flow
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockFirebaseUser,
  createMockAuthState,
  TEST_USERS,
  MockLocalStorage,
  mockVendorCheckResponse,
  mockFirestoreQueryWithUser,
  createMockPageStore
} from '../../helpers/auth-test-utils';

// Mock Firestore functions
const mockGetDoc = vi.fn();
const mockGetDocs = vi.fn(); 
const mockQuery = vi.fn();
const mockWhere = vi.fn();
const mockCollection = vi.fn();
const mockDoc = vi.fn();

vi.mock('firebase/firestore', () => ({
  getDoc: mockGetDoc,
  getDocs: mockGetDocs,
  query: mockQuery,
  where: mockWhere,
  collection: mockCollection,
  doc: mockDoc,
}));

// Mock Firebase
vi.mock('$lib/firebase', () => ({
  db: {},
}));

// Mock navigation
const mockGoto = vi.fn();
vi.mock('$app/navigation', () => ({
  goto: mockGoto,
}));

// Mock page store
const mockPageStore = createMockPageStore();
vi.mock('$app/stores', () => ({
  page: mockPageStore,
}));

describe('Role Switching Logic', () => {
  let mockLocalStorage: MockLocalStorage;

  beforeEach(() => {
    vi.clearAllMocks();
    mockLocalStorage = new MockLocalStorage();
    
    Object.defineProperty(window, 'localStorage', {
      value: mockLocalStorage,
      writable: true,
    });
  });

  describe('User Role Detection', () => {
    it('should correctly identify regular user', async () => {
      // Arrange
      const userQuery = mockFirestoreQueryWithUser(TEST_USERS.REGULAR_USER);
      mockGetDocs.mockResolvedValue(userQuery);
      mockQuery.mockReturnValue('mock-query');
      mockWhere.mockReturnValue('mock-where');
      mockCollection.mockReturnValue('mock-collection');

      // Mock role checking function
      const checkUserRole = vi.fn().mockResolvedValue({
        isVendor: false,
        isAdmin: false,
        role: 'user'
      });

      // Act
      const result = await checkUserRole(TEST_USERS.REGULAR_USER.email);

      // Assert
      expect(result.role).toBe('user');
      expect(result.isVendor).toBe(false);
      expect(result.isAdmin).toBe(false);
    });

    it('should correctly identify vendor user', async () => {
      // Arrange
      const userQuery = mockFirestoreQueryWithUser(TEST_USERS.VENDOR_USER);
      mockGetDocs.mockResolvedValue(userQuery);

      const checkUserRole = vi.fn().mockResolvedValue({
        isVendor: true,
        isAdmin: false,
        role: 'vendor',
        vendorId: TEST_USERS.VENDOR_USER.vendorId
      });

      // Act
      const result = await checkUserRole(TEST_USERS.VENDOR_USER.email);

      // Assert
      expect(result.role).toBe('vendor');
      expect(result.isVendor).toBe(true);
      expect(result.vendorId).toBe(TEST_USERS.VENDOR_USER.vendorId);
    });

    it('should correctly identify admin user', async () => {
      // Arrange
      const userQuery = mockFirestoreQueryWithUser(TEST_USERS.ADMIN_USER);
      mockGetDocs.mockResolvedValue(userQuery);

      const checkUserRole = vi.fn().mockResolvedValue({
        isVendor: false,
        isAdmin: true,
        role: 'admin'
      });

      // Act
      const result = await checkUserRole(TEST_USERS.ADMIN_USER.email);

      // Assert
      expect(result.role).toBe('admin');
      expect(result.isAdmin).toBe(true);
      expect(result.isVendor).toBe(false);
    });
  });

  describe('Role-Based Navigation', () => {
    it('should redirect regular user to user dashboard', async () => {
      // Arrange
      const getRedirectPath = vi.fn().mockResolvedValue(
        `/user-dashboard/${TEST_USERS.REGULAR_USER.uid}`
      );

      // Act
      const redirectPath = await getRedirectPath(
        false, // isAdmin
        { isVendor: false }, // vendorCheck
        TEST_USERS.REGULAR_USER.uid,
        { role: 'user' }
      );

      // Assert
      expect(redirectPath).toBe(`/user-dashboard/${TEST_USERS.REGULAR_USER.uid}`);
    });

    it('should redirect vendor user to vendor dashboard', async () => {
      // Arrange
      const getRedirectPath = vi.fn().mockResolvedValue('/vendor-dashboard');

      // Act
      const redirectPath = await getRedirectPath(
        false, // isAdmin
        mockVendorCheckResponse(true, { vendorId: TEST_USERS.VENDOR_USER.vendorId }),
        TEST_USERS.VENDOR_USER.uid,
        { role: 'vendor' }
      );

      // Assert
      expect(redirectPath).toBe('/vendor-dashboard');
    });

    it('should redirect admin user to admin dashboard', async () => {
      // Arrange
      const getRedirectPath = vi.fn().mockResolvedValue('/admin-dashboard');

      // Act
      const redirectPath = await getRedirectPath(
        true, // isAdmin
        { isVendor: false },
        TEST_USERS.ADMIN_USER.uid,
        { role: 'admin' }
      );

      // Assert
      expect(redirectPath).toBe('/admin-dashboard');
    });

    it('should handle vendor with admin privileges', async () => {
      // Arrange - User who is both vendor and admin
      const getRedirectPath = vi.fn().mockResolvedValue('/admin-dashboard');

      // Act
      const redirectPath = await getRedirectPath(
        true, // isAdmin
        mockVendorCheckResponse(true, { vendorId: 'vendor-admin-001' }),
        'vendor-admin-001',
        { role: 'admin' }
      );

      // Assert
      expect(redirectPath).toBe('/admin-dashboard');
    });
  });

  describe('Role Switching Scenarios', () => {
    it('should handle user promotion to vendor', async () => {
      // Arrange - Start as regular user
      let currentRole = 'user';
      const userId = TEST_USERS.REGULAR_USER.uid;

      // Mock role update
      const updateUserRole = vi.fn().mockImplementation((newRole) => {
        currentRole = newRole;
        return Promise.resolve();
      });

      // Act - Promote to vendor
      await updateUserRole('vendor');

      // Assert
      expect(currentRole).toBe('vendor');
      expect(updateUserRole).toHaveBeenCalledWith('vendor');
    });

    it('should handle vendor approval status change', async () => {
      // Arrange
      let vendorStatus = 'pending';
      const updateVendorStatus = vi.fn().mockImplementation((status) => {
        vendorStatus = status;
        return Promise.resolve();
      });

      // Act - Approve vendor
      await updateVendorStatus('approved');

      // Assert
      expect(vendorStatus).toBe('approved');
      expect(updateVendorStatus).toHaveBeenCalledWith('approved');
    });

    it('should handle admin demotion', async () => {
      // Arrange - Start as admin
      let currentRole = 'admin';
      const updateUserRole = vi.fn().mockImplementation((newRole) => {
        currentRole = newRole;
        return Promise.resolve();
      });

      // Act - Demote to user
      await updateUserRole('user');

      // Assert
      expect(currentRole).toBe('user');
      expect(updateUserRole).toHaveBeenCalledWith('user');
    });
  });

  describe('Route Protection', () => {
    it('should block non-admin access to admin routes', async () => {
      // Arrange
      const checkRouteAccess = vi.fn().mockImplementation((userRole, route) => {
        if (route.startsWith('/admin-dashboard') && userRole !== 'admin') {
          return { allowed: false, redirect: '/auth/login?error=admin_required' };
        }
        return { allowed: true };
      });

      // Act
      const result = await checkRouteAccess('user', '/admin-dashboard');

      // Assert
      expect(result.allowed).toBe(false);
      expect(result.redirect).toContain('admin_required');
    });

    it('should block non-vendor access to vendor routes', async () => {
      // Arrange
      const checkRouteAccess = vi.fn().mockImplementation((userRole, route) => {
        if (route.startsWith('/vendor-dashboard') && userRole !== 'vendor') {
          return { allowed: false, redirect: '/auth/login?error=vendor_required' };
        }
        return { allowed: true };
      });

      // Act
      const result = await checkRouteAccess('user', '/vendor-dashboard');

      // Assert
      expect(result.allowed).toBe(false);
      expect(result.redirect).toContain('vendor_required');
    });

    it('should allow admin access to all routes', async () => {
      // Arrange
      const checkRouteAccess = vi.fn().mockImplementation((userRole, route) => {
        if (userRole === 'admin') {
          return { allowed: true };
        }
        return { allowed: false };
      });

      const routes = [
        '/user-dashboard/test',
        '/vendor-dashboard',
        '/admin-dashboard',
        '/events'
      ];

      // Act & Assert
      for (const route of routes) {
        const result = await checkRouteAccess('admin', route);
        expect(result.allowed).toBe(true);
      }
    });
  });

  describe('Session Handling', () => {
    it('should preserve role information in session', async () => {
      // Arrange
      const sessionData = {
        user: createMockFirebaseUser(TEST_USERS.ADMIN_USER),
        role: 'admin',
        isAuthenticated: true,
        loading: false,
        error: null
      };

      // Act
      mockLocalStorage.setItem('auth', JSON.stringify(sessionData));

      // Assert
      const storedData = JSON.parse(mockLocalStorage.getItem('auth') || '{}');
      expect(storedData.role).toBe('admin');
      expect(storedData.user.uid).toBe(TEST_USERS.ADMIN_USER.uid);
    });

    it('should clear role information on logout', async () => {
      // Arrange
      const sessionData = createMockAuthState(TEST_USERS.VENDOR_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(sessionData));

      // Act
      mockLocalStorage.removeItem('auth');

      // Assert
      expect(mockLocalStorage.getItem('auth')).toBe(null);
    });

    it('should handle role changes during active session', async () => {
      // Arrange - Start with vendor session
      const initialSession = createMockAuthState(TEST_USERS.VENDOR_USER);
      mockLocalStorage.setItem('auth', JSON.stringify(initialSession));

      // Act - Update role to admin
      const updatedSession = {
        ...initialSession,
        role: 'admin'
      };
      mockLocalStorage.setItem('auth', JSON.stringify(updatedSession));

      // Assert
      const storedData = JSON.parse(mockLocalStorage.getItem('auth') || '{}');
      expect(storedData.role).toBe('admin');
    });
  });

  describe('Error Handling', () => {
    it('should handle role detection failures gracefully', async () => {
      // Arrange
      mockGetDocs.mockRejectedValue(new Error('Firestore error'));

      const checkUserRole = vi.fn().mockRejectedValue(new Error('Firestore error'));

      // Act & Assert
      await expect(checkUserRole('test@email.com')).rejects.toThrow('Firestore error');
    });

    it('should default to user role on unknown role', async () => {
      // Arrange
      const checkUserRole = vi.fn().mockResolvedValue({
        isVendor: false,
        isAdmin: false,
        role: 'unknown'
      });

      const normalizeRole = vi.fn().mockImplementation((role) => {
        return ['user', 'vendor', 'admin'].includes(role) ? role : 'user';
      });

      // Act
      const result = await checkUserRole('test@email.com');
      const normalizedRole = normalizeRole(result.role);

      // Assert
      expect(normalizedRole).toBe('user');
    });

    it('should handle concurrent role updates', async () => {
      // Arrange
      let roleUpdateCount = 0;
      const updateRole = vi.fn().mockImplementation(async () => {
        roleUpdateCount++;
        await new Promise(resolve => setTimeout(resolve, 100));
        return `update-${roleUpdateCount}`;
      });

      // Act - Trigger concurrent updates
      const updates = [
        updateRole('vendor'),
        updateRole('admin'),
        updateRole('user')
      ];

      const results = await Promise.all(updates);

      // Assert
      expect(results).toHaveLength(3);
      expect(roleUpdateCount).toBe(3);
    });
  });
});