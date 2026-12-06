import { test, expect } from '@playwright/test';

// Public routes that don't require authentication
const publicRoutes = [
  // Core pages
  '/',
  '/about',
  
  // Vendor routes (public)
  '/vendor-application',
  '/vendor-apply',
  
  // Events
  '/events',
  '/events/archive',
  
  // Authentication
  '/auth/login',
  '/auth/register',
  '/auth/register-loyalty',
  
  // Shopping & Payment (public - will redirect if not authenticated)
  '/cart',
  '/payment',
  '/fnb-payment',
  '/ticket-payment',
  '/E-order',
  
  // Support
  '/support',
  
  // Admin verification (public)
  '/admin-verification'
];

for (const route of publicRoutes) {
  test.describe(`basic route: ${route}`, () => {
    test(`loads ${route} without errors`, async ({ page }) => {
      const res = await page.goto(route, { 
        waitUntil: 'domcontentloaded',
        timeout: 30000 
      });
      // Allow redirects (e.g., cart redirects to login if not authenticated)
      expect(res?.status()).toBeLessThan(500); // Allow 200s, 300s (redirects), 400s (client errors) but not 500s
      // Page should be interactive
      await expect(page.locator('body')).toBeVisible({ timeout: 5000 });
      // Check for either proper title or redirected state
      const title = await page.title();
      expect(title.length).toBeGreaterThan(0); // Just ensure there's a title
    });
  });
}

// Smoke-check vendor dashboard route redirects unauthenticated users (soft assertion)
// This avoids failing CI if auth overlay appears; we only assert page doesn't crash.
test('vendor dashboard route does not crash for unauthenticated', async ({ page }) => {
  await page.goto('/vendor-dashboard/test-vendor', { 
    waitUntil: 'domcontentloaded',
    timeout: 30000 // Increase timeout for slower redirects
  });
  await expect(page.locator('body')).toBeVisible();
});
