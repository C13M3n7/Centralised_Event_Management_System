/**
 * Page Object Model for Authentication E2E Tests
 */

import { expect } from '@playwright/test';
import type { Page, Locator } from '@playwright/test';

export class AuthenticationPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly googleSignInButton: Locator;
  readonly otpInputs: Locator;
  readonly sendOtpButton: Locator;
  readonly verifyOtpButton: Locator;
  readonly loadingSpinner: Locator;
  readonly errorMessage: Locator;
  readonly successMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.locator('[data-testid="email-input"], input[type="email"]');
    this.googleSignInButton = page.locator('button[aria-label*="Google"], button:has(svg path[fill="#4285F4"]), button:has-text("Google"), [data-testid="google-signin-button"], .google-signin-button, button[class*="google"]');
    this.otpInputs = page.locator('[data-testid="otp-input"], input[inputmode="numeric"]');
    this.sendOtpButton = page.locator('[data-testid="send-otp"], button:has-text("Send OTP")');
    this.verifyOtpButton = page.locator('[data-testid="verify-otp"], button:has-text("Verify")');
    this.loadingSpinner = page.locator('[data-testid="loading-spinner"], .loading');
    this.errorMessage = page.locator('[data-testid="error-message"], .error');
    this.successMessage = page.locator('[data-testid="success-message"], .success');
  }

  async goto() {
    await this.page.goto('/auth/login');
  }

  async fillEmail(email: string) {
    await this.emailInput.fill(email);
  }

  async clickGoogleSignIn() {
    await this.googleSignInButton.click();
  }

  async fillOtp(otp: string) {
    const digits = otp.split('');
    const inputs = await this.otpInputs.all();
    
    for (let i = 0; i < Math.min(digits.length, inputs.length); i++) {
      await inputs[i].fill(digits[i]);
    }
  }

  async submitOtp() {
    await this.verifyOtpButton.click();
  }

  async waitForRedirect(expectedUrl: string, timeout: number = 10000) {
    await this.page.waitForURL(expectedUrl, { timeout });
  }

  async assertErrorMessage(expectedMessage: string) {
    await expect(this.errorMessage).toContainText(expectedMessage);
  }

  async assertSuccessMessage(expectedMessage: string) {
    await expect(this.successMessage).toContainText(expectedMessage);
  }

  async assertLoadingState(isLoading: boolean) {
    if (isLoading) {
      await expect(this.loadingSpinner).toBeVisible();
    } else {
      await expect(this.loadingSpinner).not.toBeVisible();
    }
  }
}

export class DashboardPage {
  readonly page: Page;
  readonly userMenu: Locator;
  readonly logoutButton: Locator;
  readonly profileSection: Locator;
  readonly roleIndicator: Locator;

  constructor(page: Page) {
    this.page = page;
    this.userMenu = page.locator('[data-testid="user-menu"]');
    this.logoutButton = page.locator('[data-testid="logout-button"]');
    this.profileSection = page.locator('[data-testid="profile-section"]');
    this.roleIndicator = page.locator('[data-testid="role-indicator"]');
  }

  async assertUserRole(expectedRole: string) {
    await expect(this.roleIndicator).toContainText(expectedRole);
  }

  async logout() {
    await this.userMenu.click();
    await this.logoutButton.click();
  }
}

/**
 * Helper functions for E2E test setup
 */
export class TestSetup {
  static async setupGoogleMock(page: Page, mockUserType: 'user' | 'vendor' | 'admin' = 'user') {
    const mockUsers = {
      user: { 
        uid: 'test-user-uid-123', 
        email: 'testuser@gmail.com', 
        displayName: 'Test User', 
        role: 'user',
        type: 'LOYALTY_PROGRAM',
        dashboard: '/user-dashboard/test-user-uid-123'
      },
      vendor: { 
        uid: 'test-vendor-uid-456', 
        email: 'testvendor@gmail.com', 
        displayName: 'Test Vendor', 
        role: 'vendor',
        type: 'LOYALTY_PROGRAM',
        dashboard: '/vendor-dashboard/test-vendor-uid-456'
      },
      admin: { 
        uid: 'test-admin-uid-789', 
        email: 'testadmin@gmail.com', 
        displayName: 'Test Admin', 
        role: 'admin',
        type: 'LOYALTY_PROGRAM',
        dashboard: '/admin-dashboard'
      }
    };
    
    const mockUser = mockUsers[mockUserType];
    
    // Mock Firebase network calls
    await page.route('**/*.googleapis.com/**', route => route.abort());
    await page.route('**/*.firebaseapp.com/**', route => route.abort());
    
    // Mock API calls
    await page.route('**/api/**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ 
          success: true, 
          isAdmin: mockUserType === 'admin',
          isVendor: mockUserType === 'vendor',
          uid: mockUser.uid 
        })
      });
    });
    
    // Comprehensive Firebase Auth mock
    await page.addInitScript((user) => {
      // Mock Firebase Auth object
      const mockAuth = {
        currentUser: user, // Set current user immediately
        onAuthStateChanged: (callback: any) => {
          // Call immediately with current user
          setTimeout(() => callback(user), 10);
          return () => {}; // unsubscribe function
        },
        signOut: () => {
          (mockAuth as any).currentUser = null;
          return Promise.resolve();
        },
        setPersistence: () => Promise.resolve()
      };
      
      // Mock Firestore
      const mockFirestore = {
        collection: (path: any) => ({
          doc: (id: any) => ({
            get: () => Promise.resolve({
              exists: () => true,
              id: id || user.uid,
              data: () => ({
                email: user.email,
                role: user.role,
                type: user.type,
                profileComplete: true,
                authMethod: 'GOOGLE',
                verified: true
              })
            }),
            set: () => Promise.resolve()
          })
        }),
        doc: (path: any) => ({
          get: () => Promise.resolve({
            exists: () => true,
            id: user.uid,
            data: () => ({
              email: user.email,
              role: user.role,
              type: user.type,
              profileComplete: true
            })
          }),
          set: () => Promise.resolve()
        })
      };
      
      // Mock signInWithPopup
      const mockSignInWithPopup = async (auth: any, provider: any) => {
        auth.currentUser = user;
        return { user: user };
      };
      
      // Override global Firebase objects
      (window as any).auth = mockAuth;
      (window as any).db = mockFirestore;
      (window as any).signInWithPopup = mockSignInWithPopup;
      (window as any).googleProvider = { setCustomParameters: () => (window as any).googleProvider };
      (window as any).GoogleAuthProvider = function() { return (window as any).googleProvider };
      
      // Mock window.open for popup test
      const originalOpen = window.open;
      window.open = function(url?: string | URL, target?: string, features?: string) {
        if (target === '_blank' && features?.includes('width=500')) {
          const mockWindow = { 
            closed: false, 
            close: function() { (this as any).closed = true; },
            location: { href: '' },
            document: { title: '' }
          };
          return mockWindow as any;
        }
        return null;
      };
      
    }, mockUser);
  }

  static async setupLocalStorageMock(page: Page, authData?: any) {
    await page.addInitScript((data) => {
      if (data) {
        localStorage.setItem('auth', JSON.stringify(data));
      }
    }, authData);
  }

  static async clearLocalStorage(page: Page) {
    try {
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
    } catch (error) {
      // Ignore security errors that occur when localStorage is not accessible
      // This can happen when the page hasn't fully loaded or is on a different origin
      console.warn('Could not clear localStorage/sessionStorage:', error);
    }
  }

  static async simulateNetworkFailure(page: Page, url: string) {
    await page.route(url, route => route.abort());
  }
}

/**
 * Test data for E2E tests
 */
export const E2E_TEST_DATA = {
  VALID_EMAILS: [
    'user@test.com',
    'vendor@test.com',
    'admin@test.com'
  ],
  INVALID_EMAILS: [
    'invalid-email',
    'user@',
    '@test.com',
    ''
  ],
  VALID_OTP: '123456',
  INVALID_OTP: '000000',
} as const;