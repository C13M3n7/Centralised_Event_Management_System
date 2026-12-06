import { test, expect } from '@playwright/test';

test.describe('Vendor Registration Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to home page and login
    await page.goto('/');
    await page.click('[data-testid="login-button"]');
    await page.fill('[data-testid="email-input"]', 'testvendor@test.com');
    await page.fill('[data-testid="password-input"]', 'testpassword');
    await page.click('[data-testid="submit-login"]');
  });

  test('complete registration flow with valid data', async ({ page }) => {
    // Navigate to vendor registration page
    await page.goto('/vendor-apply');

    // Fill in basic information
    await page.fill('[data-testid="business-name"]', 'Test Business');
    await page.fill('[data-testid="registration-number"]', 'REG123456');
    await page.fill('[data-testid="contact-name"]', 'John Doe');
    await page.fill('[data-testid="contact-email"]', 'john@test.com');
    await page.fill('[data-testid="contact-phone"]', '1234567890');
    await page.selectOption('[data-testid="business-category"]', 'Food & Beverage');
    await page.fill('[data-testid="business-description"]', 'Test business description');

    // Upload documents
    await page.setInputFiles('[data-testid="registration-doc"]', 'test-files/registration.pdf');
    await page.setInputFiles('[data-testid="identification-doc"]', 'test-files/id.jpg');

    // Submit form
    await page.click('[data-testid="submit-application"]');

    // Verify submission
    await expect(page.locator('.success-message')).toBeVisible();
    await expect(page).toHaveURL(/.*vendor-dashboard/);
  });

  test('shows validation errors for invalid data', async ({ page }) => {
    await page.goto('/vendor-apply');

    // Try to submit empty form
    await page.click('[data-testid="submit-application"]');

    // Verify validation errors
    await expect(page.locator('[data-testid="business-name-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="registration-number-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-name-error"]')).toBeVisible();
  });

  test('handles file upload errors', async ({ page }) => {
    await page.goto('/vendor-apply');

    // Try to upload invalid file
    const invalidFile = 'test-files/invalid.exe';
    await page.setInputFiles('[data-testid="registration-doc"]', invalidFile);

    // Verify error message
    await expect(page.locator('[data-testid="file-upload-error"]')).toBeVisible();
  });
});

test.describe('Admin Verification Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login as admin
    await page.goto('/');
    await page.click('[data-testid="login-button"]');
    await page.fill('[data-testid="email-input"]', 'admin@test.com');
    await page.fill('[data-testid="password-input"]', 'adminpassword');
    await page.click('[data-testid="submit-login"]');
  });

  test('admin can view and approve vendor', async ({ page }) => {
    // Navigate to admin verification page
    await page.goto('/admin-verification');

    // Click on pending vendor
    await page.click('[data-testid="vendor-card-pending"]');

    // Verify vendor details
    await expect(page.locator('[data-testid="vendor-business-name"]')).toHaveText('Test Business');
    await expect(page.locator('[data-testid="vendor-status"]')).toHaveText('Pending');

    // Approve vendor
    await page.click('[data-testid="approve-button"]');
    await page.click('[data-testid="confirm-approve"]');

    // Verify status change
    await expect(page.locator('[data-testid="vendor-status"]')).toHaveText('Approved');
  });

  test('admin can reject vendor with reason', async ({ page }) => {
    await page.goto('/admin-verification');
    await page.click('[data-testid="vendor-card-pending"]');

    // Reject vendor
    await page.click('[data-testid="reject-button"]');
    await page.fill('[data-testid="rejection-reason"]', 'Invalid documentation');
    await page.click('[data-testid="confirm-reject"]');

    // Verify status change
    await expect(page.locator('[data-testid="vendor-status"]')).toHaveText('Rejected');
  });
});

test.describe('Vendor Status Updates', () => {
  test('vendor can view application status', async ({ page }) => {
    // Login as vendor
    await page.goto('/');
    await page.click('[data-testid="login-button"]');
    await page.fill('[data-testid="email-input"]', 'testvendor@test.com');
    await page.fill('[data-testid="password-input"]', 'testpassword');
    await page.click('[data-testid="submit-login"]');

    // Navigate to vendor dashboard
    await page.goto('/vendor-dashboard');

    // Verify status display
    await expect(page.locator('[data-testid="application-status"]')).toBeVisible();
    const status = await page.locator('[data-testid="application-status"]').textContent();
    expect(['Pending', 'Approved', 'Rejected']).toContain(status);
  });

  test('vendor receives status update notification', async ({ page }) => {
    // Setup: Create a pending application and approve it
    // This would typically be done through API calls in a beforeEach hook

    await page.goto('/vendor-dashboard');

    // Verify notification
    await expect(page.locator('[data-testid="status-notification"]')).toBeVisible();
  });
});