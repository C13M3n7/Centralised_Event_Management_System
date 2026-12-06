import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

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

for (const route of routes) {
  test.describe(`a11y: ${route}`, () => {
    test(`has no serious/critical accessibility violations`, async ({ page }) => {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      const accessibilityScanResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .exclude('.storybook-root')
        .analyze();
      const serious = accessibilityScanResults.violations.filter((v: any) => ['serious', 'critical'].includes(v.impact || ''));
      expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
    });
  });
}
