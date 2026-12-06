import { test, expect } from '@playwright/test';

// Public routes that don't require authentication
const routes = [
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
const viewports = [
  { name: 'mobile', size: { width: 375, height: 812 } },
  { name: 'tablet', size: { width: 768, height: 1024 } },
  { name: 'desktop', size: { width: 1280, height: 800 } }
];

for (const route of routes) {
  for (const vp of viewports) {
    test(`${route} is usable at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize(vp.size);
      const res = await page.goto(route, { 
        waitUntil: 'domcontentloaded',
        timeout: 30000 // Increase timeout for complex pages
      });
      // Allow redirects (e.g., protected routes redirect to login)
      expect(res?.status()).toBeLessThan(500); // Allow 200s, 300s, 400s but not 500s
      // No horizontal scrollbars on common layouts (allow small tolerance)
      const hasHScroll = await page.evaluate(() => document.body.scrollWidth > document.body.clientWidth + 4);
      expect(hasHScroll, 'No horizontal overflow').toBeFalsy();
      // Check that content is present and accessible
      await expect(page.locator('body')).toBeVisible();
    });
  }
}
