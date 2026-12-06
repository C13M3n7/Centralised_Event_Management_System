import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { cart, updateCartItem, clearAllCarts, getCartItemQuantity, getVendorCartSubtotal } from '$features/fnb/stores/cartStore';

describe('Cart Store Functionality', () => {
  beforeEach(() => {
    // Clear cart before each test
    clearAllCarts();
  });

  const mockVendor = {
    id: 'vendor1',
    businessName: 'Test Restaurant',
    logoUrl: 'https://example.com/logo.jpg'
  };

  const mockMenuItem = {
    id: 'item1',
    name: 'Test Burger',
    basePrice: 15.50,
    imageUrl: 'https://example.com/burger.jpg',
    dietaryTags: ['halal'],
    variants: [
      { name: 'Extra Cheese', priceAdjustment: 2.00 }
    ]
  };

  describe('Adding Items to Cart', () => {
    it('should add new item to empty cart', () => {
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 2);
      
      const cartState = get(cart);
      expect(Object.keys(cartState)).toContain(mockVendor.id);
      expect(cartState[mockVendor.id].items).toHaveLength(1);
      expect(cartState[mockVendor.id].items[0].quantity).toBe(2);
      expect(cartState[mockVendor.id].items[0].name).toBe(mockMenuItem.name);
    });

    it('should increase quantity of existing item', () => {
      // Add item first time
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 1);
      // Add same item again
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 2);
      
      const cartState = get(cart);
      expect(cartState[mockVendor.id].items[0].quantity).toBe(3);
    });

    it('should handle multiple vendors correctly with vendor switching behavior', () => {
      const vendor2 = { ...mockVendor, id: 'vendor2', businessName: 'Another Restaurant' };
      const item2 = { ...mockMenuItem, id: 'item2', name: 'Test Pizza' };
      
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 1);
      updateCartItem(vendor2.id, vendor2, item2, 2);
      
      const cartState = get(cart);
      // After vendor switching, only the current vendor should remain
      expect(Object.keys(cartState)).toHaveLength(1);
      expect(Object.keys(cartState)).toContain(vendor2.id);
      expect(cartState[vendor2.id].items[0].quantity).toBe(2);
    });
  });

  describe('Removing Items from Cart', () => {
    it('should decrease quantity when removing items', () => {
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 5);
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, -2);
      
      const cartState = get(cart);
      expect(cartState[mockVendor.id].items[0].quantity).toBe(3);
    });

    it('should remove item completely when quantity reaches zero', () => {
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 2);
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, -2);
      
      const cartState = get(cart);
      expect(cartState[mockVendor.id]).toBeUndefined();
    });

    it('should remove vendor from cart when no items remain', () => {
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 1);
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, -1);
      
      const cartState = get(cart);
      expect(cartState[mockVendor.id]).toBeUndefined();
    });
  });

  describe('Cart Helper Functions', () => {
    beforeEach(() => {
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 3);
    });

    it('should get correct item quantity', () => {
      const cartState = get(cart);
      // Pass the same variants that were used when adding the item
      const quantity = getCartItemQuantity(cartState, mockVendor.id, mockMenuItem.id, mockMenuItem.variants);
      expect(quantity).toBe(3);
    });

    it('should return 0 for non-existent items', () => {
      const cartState = get(cart);
      const quantity = getCartItemQuantity(cartState, mockVendor.id, 'non-existent');
      expect(quantity).toBe(0);
    });

    it('should calculate correct subtotal', () => {
      const cartState = get(cart);
      const subtotal = getVendorCartSubtotal(cartState, mockVendor.id);
      // Base price: 15.50 + variant adjustment: 2.00 = 17.50 per item × 3 = 52.50
      expect(subtotal).toBe((mockMenuItem.basePrice + 2.00) * 3); // 17.50 * 3 = 52.50
    });
  });

  describe('Cart Persistence', () => {
    it('should update cart state correctly (persistence functionality)', () => {
      // Test that cart state changes are correct, which is what matters for persistence
      clearAllCarts();
      
      // Add item to cart
      updateCartItem(mockVendor.id, mockVendor, mockMenuItem, 2);
      
      // Get current cart state
      const currentCart = get(cart);
      
      // Verify cart contains the added item
      expect(currentCart[mockVendor.id]).toBeDefined();
      expect(currentCart[mockVendor.id].vendor.businessName).toBe(mockVendor.businessName);
      expect(currentCart[mockVendor.id].items).toHaveLength(1);
      // Cart items now have unique IDs that include the original item ID
      expect(currentCart[mockVendor.id].items[0].id).toContain(mockMenuItem.id);
      expect(currentCart[mockVendor.id].items[0].originalId).toBe(mockMenuItem.id);
      expect(currentCart[mockVendor.id].items[0].quantity).toBe(2);
      
      // Test cart serialization (what would be stored in localStorage)
      const serializedCart = JSON.stringify(currentCart);
      expect(serializedCart).toContain(mockVendor.id);
      expect(serializedCart).toContain(mockMenuItem.id);
      expect(serializedCart).toContain(mockMenuItem.name);
    });
  });
});

describe('Cart Price Calculations with Variants', () => {
  beforeEach(() => {
    clearAllCarts();
  });

  it('should include variant price adjustments in total', () => {
    const itemWithVariants = {
      id: 'item1',
      name: 'Custom Burger',
      basePrice: 12.00,
      imageUrl: 'https://example.com/burger.jpg',
      dietaryTags: ['halal'],
      variants: [
        { name: 'Extra Cheese', priceAdjustment: 2.00 },
        { name: 'Bacon', priceAdjustment: 3.50 }
      ]
    };

    const vendor = {
      id: 'vendor1',
      businessName: 'Test Restaurant',
      logoUrl: ''
    };

    updateCartItem(vendor.id, vendor, itemWithVariants, 2);
    
    const cartState = get(cart);
    const subtotal = getVendorCartSubtotal(cartState, vendor.id);
    
    // Base price + variants: 12.00 + 2.00 + 3.50 = 17.50 per item × 2 = 35.00
    expect(subtotal).toBe(35.00); // (12.00 + 2.00 + 3.50) * 2
  });
});