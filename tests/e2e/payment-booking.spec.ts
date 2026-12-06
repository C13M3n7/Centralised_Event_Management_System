import { test, expect } from '@playwright/test';

test.describe('Payment & Booking E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Set up test environment
    await page.goto('/');
    
    // Mock authentication if needed
    await page.evaluate(() => {
      localStorage.setItem('authUser', JSON.stringify({
        uid: 'test-user-123',
        email: 'test@example.com',
        displayName: 'Test User'
      }));
    });
  });

  test.describe('Ticket Purchase Flow', () => {
    test('should complete full ticket purchase with Billplz', async ({ page }) => {
      // Navigate to event page
      await page.goto('/events');
      
      // Click on first event (adjust selector based on your UI)
      await page.click('[data-testid="event-card"]:first-child');
      
      // Click Buy Tickets button
      await page.click('button:has-text("Buy Tickets")');
      
      // Should redirect to ticket payment page
      await expect(page).toHaveURL(/.*ticket-payment.*/);
      
      // Select ticket quantity
      await page.click('[data-testid="quantity-increase"]');
      await page.click('[data-testid="quantity-increase"]'); // 2 tickets
      
      // Verify total updates
      const total = await page.locator('[data-testid="total-amount"]').textContent();
      expect(total).toContain('RM');
      
      // Proceed to payment
      await page.click('button:has-text("Proceed to Payment")');
      
      // Select Billplz payment method
      await page.click('[data-testid="payment-method-billplz"]');
      
      // Fill payment form
      await page.fill('input[name="name"]', 'Test Customer');
      await page.fill('input[name="email"]', 'customer@test.com');
      
      // Submit payment (this would normally redirect to Billplz)
      await page.click('button:has-text("Pay")');
      
      // In test environment, mock the redirect
      await page.goto('/user-dashboard/test-user-123/ticket-payment/confirmation?payment_id=test-payment');
      
      // Verify confirmation page
      await expect(page.locator('h1')).toContainText('Ticket Confirmed');
      await expect(page.locator('[data-testid="qr-code"]')).toBeVisible();
    });

    test('should handle free event tickets', async ({ page }) => {
      // Create or navigate to free event
      await page.goto('/user-dashboard/test-user-123/ticket-payment?event=Free Event&type=free');
      
      // Should show "Get Free Ticket" button
      await expect(page.locator('button')).toContainText('Get Free Ticket');
      
      // Click to get free ticket
      await page.click('button:has-text("Get Free Ticket")');
      
      // Should redirect directly to confirmation
      await expect(page).toHaveURL(/.*confirmation.*/);
      await expect(page.locator('text=Thank you for your reservation')).toBeVisible();
    });

    test('should apply promo codes correctly', async ({ page }) => {
      await page.goto('/user-dashboard/test-user-123/ticket-payment?event=Test Event&type=paid');
      
      // Add tickets
      await page.click('[data-testid="quantity-increase"]');
      
      // Apply promo code
      await page.fill('input[placeholder*="promo"]', 'SAVE20');
      await page.click('button:has-text("Apply")');
      
      // Verify discount applied
      await expect(page.locator('.promo-message')).toContainText('Applied SAVE20');
      await expect(page.locator('[data-testid="promo-discount"]')).toBeVisible();
      
      // Verify total updated
      const discountElement = await page.locator('[data-testid="promo-discount"]');
      const discount = await discountElement.textContent();
      expect(discount).toContain('-RM');
    });
  });

  test.describe('F&B Cart & Payment Flow', () => {
    test('should add items to cart from vendor page', async ({ page }) => {
      // Navigate to vendor page
      await page.goto('/fnb');
      await page.click('[data-testid="vendor-card"]:first-child');
      
      // Add items to cart
      await page.click('[data-testid="add-to-cart"]:first-child');
      await page.click('[data-testid="add-to-cart"]:first-child'); // Add 2 of same item
      
      // Verify cart icon shows quantity
      const cartBadge = page.locator('[data-testid="cart-badge"]');
      await expect(cartBadge).toContainText('2');
      
      // Navigate to cart
      await page.click('[data-testid="cart-button"]');
      await expect(page).toHaveURL(/.*cart.*/);
      
      // Verify cart contents
      await expect(page.locator('[data-testid="cart-item"]')).toHaveCount(1);
      await expect(page.locator('[data-testid="item-quantity"]')).toContainText('2');
    });

    test('should handle multi-vendor cart', async ({ page }) => {
      // Add item from first vendor
      await page.goto('/fnb');
      await page.click('[data-testid="vendor-card"]:first-child');
      await page.click('[data-testid="add-to-cart"]:first-child');
      
      // Navigate back and add from second vendor
      await page.click('button[aria-label="Go back"]');
      await page.click('[data-testid="vendor-card"]:nth-child(2)');
      await page.click('[data-testid="add-to-cart"]:first-child');
      
      // Check cart shows multiple vendors
      await page.click('[data-testid="cart-button"]');
      await expect(page.locator('[data-testid="vendor-section"]')).toHaveCount(2);
    });

    test('should complete F&B payment flow', async ({ page }) => {
      // Setup cart with items first
      await page.evaluate(() => {
        const mockCart = {
          'vendor1': {
            vendor: { id: 'vendor1', businessName: 'Test Restaurant', logoUrl: '' },
            items: [
              { 
                id: 'item1', 
                name: 'Test Burger', 
                basePrice: 15.50, 
                quantity: 2,
                imageUrl: 'test.jpg'
              }
            ]
          }
        };
        localStorage.setItem('cart', JSON.stringify(mockCart));
      });
      
      // Navigate to F&B payment
      await page.goto('/user-dashboard/test-user-123/fnb-payment?vendorId=vendor1');
      
      // Verify cart items display
      await expect(page.locator('[data-testid="cart-item"]')).toBeVisible();
      await expect(page.locator('text=Test Burger')).toBeVisible();
      
      // Select payment method
      await page.click('[data-testid="payment-cash"]');
      
      // Fill customer details
      await page.fill('input[id="cash-name"]', 'Test Customer');
      await page.fill('input[id="cash-email"]', 'test@example.com');
      
      // Submit payment
      await page.click('button:has-text("Confirm Order")');
      
      // Verify confirmation
      await expect(page).toHaveURL(/.*confirmation.*/);
      await expect(page.locator('text=Order Confirmed')).toBeVisible();
    });
  });

  test.describe('Loyalty Points Integration', () => {
    test.beforeEach(async ({ page }) => {
      // Mock user with loyalty membership and points
      await page.evaluate(() => {
        localStorage.setItem('loyaltyAccount', JSON.stringify({
          availablePoints: 500,
          isLoyaltyMember: true
        }));
      });
    });

    test('should allow points redemption during ticket purchase', async ({ page }) => {
      await page.goto('/user-dashboard/test-user-123/ticket-payment?event=Test Event');
      
      // Add tickets
      await page.click('[data-testid="quantity-increase"]');
      
      // Toggle use points
      await page.check('input[id="usePoints"]');
      
      // Verify points discount appears
      await expect(page.locator('[data-testid="points-discount"]')).toBeVisible();
      await expect(page.locator('[data-testid="points-discount"]')).toContainText('-RM');
      
      // Verify total is reduced
      const total = await page.locator('[data-testid="total-amount"]').textContent();
      expect(parseFloat(total?.replace('RM', '') || '0')).toBeLessThan(100); // Assuming original was higher
    });

    test('should show insufficient points message', async ({ page }) => {
      // Mock user with insufficient points
      await page.evaluate(() => {
        localStorage.setItem('loyaltyAccount', JSON.stringify({
          availablePoints: 50, // Below minimum redemption
          isLoyaltyMember: true
        }));
      });
      
      await page.goto('/user-dashboard/test-user-123/ticket-payment?event=Test Event');
      
      // Should show insufficient points message
      await expect(page.locator('text=Not enough points to redeem')).toBeVisible();
      await expect(page.locator('text=Minimum required: 100 points')).toBeVisible();
    });
  });

  test.describe('Payment Method Testing', () => {
    test('should switch between payment methods', async ({ page }) => {
      await page.goto('/user-dashboard/test-user-123/fnb-payment?vendorId=vendor1');
      
      // Select different payment methods and verify UI changes
      await page.click('[data-testid="payment-billplz"]');
      await expect(page.locator('input[id="name"]')).toBeVisible();
      
      await page.click('[data-testid="payment-spay"]');
      await expect(page.locator('img[alt*="QR"]')).toBeVisible();
      
      await page.click('[data-testid="payment-cash"]');
      await expect(page.locator('input[id="cash-name"]')).toBeVisible();
    });
  });

  test.describe('Error Handling', () => {
    test('should handle payment API failures gracefully', async ({ page }) => {
      // Mock API failure
      await page.route('**/api/create-bill', route => {
        route.abort('failed');
      });
      
      await page.goto('/user-dashboard/test-user-123/fnb-payment?vendorId=vendor1');
      
      // Try to submit payment
      await page.fill('input[id="name"]', 'Test User');
      await page.fill('input[id="email"]', 'test@example.com');
      await page.click('button:has-text("Pay")');
      
      // Should show error message
      await expect(page.locator('.error-message')).toBeVisible();
      await expect(page.locator('text=Payment failed')).toBeVisible();
    });

    test('should validate required fields', async ({ page }) => {
      await page.goto('/user-dashboard/test-user-123/ticket-payment?event=Test Event');
      
      // Try to proceed without filling required fields
      await page.click('[data-testid="quantity-increase"]');
      await page.click('button:has-text("Proceed to Payment")');
      await page.click('[data-testid="payment-method-billplz"]');
      await page.click('button:has-text("Pay")');
      
      // Should show validation errors
      await expect(page.locator('text=Please fill in all fields')).toBeVisible();
    });
  });

  test.describe('Mobile Responsiveness', () => {
    test.use({ viewport: { width: 375, height: 667 } }); // iPhone SE

    test('should work on mobile devices', async ({ page }) => {
      await page.goto('/user-dashboard/test-user-123/ticket-payment?event=Test Event');
      
      // Verify mobile-specific UI elements
      await expect(page.locator('button[aria-label="Back"]')).toBeVisible();
      
      // Test mobile interactions
      await page.tap('[data-testid="quantity-increase"]');
      await page.tap('button:has-text("Proceed to Payment")');
      
      // Verify responsive layout
      const paymentSection = page.locator('[data-testid="payment-section"]');
      await expect(paymentSection).toBeVisible();
    });
  });
});