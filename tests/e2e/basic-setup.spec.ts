import { test, expect } from '@playwright/test';

test.describe('Payment & Booking - Quick Setup Test', () => {
  test('should verify basic application loads', async ({ page }) => {
    // Navigate to the home page
    await page.goto('/');
    
    // Check if the page loads (look for any basic element)
    await expect(page.locator('body')).toBeVisible();
    
    console.log('✅ Basic application setup test passed');
  });

  test('should check if event pages are accessible', async ({ page }) => {
    // Try to navigate to events page
    await page.goto('/events');
    
    // Wait for navigation to complete
    await page.waitForLoadState('networkidle');
    
    // Check if page loaded without major errors
    const title = await page.title();
    expect(title).toBeTruthy();
    
    console.log('✅ Events page accessibility test passed');
  });
});