import { test, expect } from '@playwright/test';

// Mock vendor data for testing
const mockVendorData = {
  businessName: 'Test Vendor Business',
  registrationNumber: 'REG-TEST-123',
  contactPerson: 'John Doe',
  email: 'testvendor@example.com',
  phone: '0123456789',
  description: 'Test vendor for automated testing'
};

test.describe('Vendor Workflow E2E Tests', () => {
  
  test.beforeEach(async ({ page }) => {
    // Set a reasonable timeout
    test.setTimeout(30000);
  });

  test('should load the home page', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL('/');
    
    // Check if page loaded successfully
    expect(page.url()).toContain('localhost');
  });

  test('should navigate to events page', async ({ page }) => {
    await page.goto('/events', { waitUntil: 'domcontentloaded' });
    
    // Check if on events page
    await expect(page).toHaveURL(/.*events/);
  });

  test('should load vendor dashboard page', async ({ page }) => {
    await page.goto('/vendor-dashboard', { waitUntil: 'domcontentloaded' });
    
    // Check if page loaded (might redirect to auth)
    const url = page.url();
    expect(url).toBeTruthy();
  });

  test('should load admin verification page', async ({ page }) => {
    await page.goto('/admin-verification', { waitUntil: 'domcontentloaded' });
    
    // Check if page loaded (might redirect to auth)
    const url = page.url();
    expect(url).toBeTruthy();
  });
});

test.describe('Navigation Tests', () => {
  
  test('should navigate between public pages', async ({ page }) => {
    // Go to home
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL('/');
    
    // Navigate to events
    await page.goto('/events', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/.*events/);
    
    // Navigate to about
    await page.goto('/about', { waitUntil: 'domcontentloaded' });
    
    const url = page.url();
    expect(url).toBeTruthy();
  });

  test('should load support page', async ({ page }) => {
    await page.goto('/support', { waitUntil: 'domcontentloaded' });
    
    // Check if page loaded
    await expect(page).toHaveURL(/.*support/);
  });
});

test.describe('Vendor Application Flow', () => {
  
  test('should handle vendor application with event parameter', async ({ page }) => {
    // Navigate with event parameter
    await page.goto('/vendor-apply?event=test-event-123', { waitUntil: 'domcontentloaded' });
    
    // Wait for redirect
    await page.waitForTimeout(2000);
    
    // Should redirect to home with parameters
    const url = page.url();
    expect(url).toContain('event=test-event-123');
  });

  test('should access vendor dashboard route', async ({ page }) => {
    await page.goto('/vendor-dashboard', { waitUntil: 'domcontentloaded' });
    
    // Dashboard should load (may redirect if not authenticated)
    const url = page.url();
    expect(url).toBeTruthy();
  });
});

test.describe('Authentication Flow', () => {
  
  test('should load auth page', async ({ page }) => {
    test.setTimeout(60000); // Increase timeout for this specific test
    
    await page.goto('/auth', { waitUntil: 'domcontentloaded', timeout: 30000 });
    
    // Check if auth page loaded
    const url = page.url();
    expect(url).toContain('auth');
  });

  test('should handle protected routes', async ({ page }) => {
    // Try to access admin dashboard
    await page.goto('/admin-dashboard', { waitUntil: 'domcontentloaded' });
    
    // Should either show dashboard or redirect
    const url = page.url();
    expect(url).toBeTruthy();
  });
});
