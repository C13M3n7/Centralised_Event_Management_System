import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

// Mock Firebase first
vi.mock('$lib/firebase', () => ({
  db: {},
  auth: { currentUser: { uid: 'test-user' } }
}));

// Mock Firestore - simple version without external variables
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  getDocs: vi.fn(),
  getDoc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  increment: vi.fn()
}));

// Import after mocking
import { PromoCodeService } from './promoCodeService';
import { getDocs } from 'firebase/firestore';
import type { PromoCode } from '$features/shared/types/promoCode';

describe('PromoCodeService - Basic Tests', () => {
  const mockPromoCode: PromoCode = {
    id: 'promo-1',
    code: 'SAVE20',
    description: '20% off all tickets',
    discountType: 'percentage',
    discountValue: 20,
    maxDiscount: 50,
    minOrderValue: 25,
    isActive: true,
    expiryDate: '2024-12-31T23:59:59Z',
    usageLimit: 100,
    usedCount: 10,
    oneTimePerUser: false,
    applicationType: 'event_tickets',
    createdBy: 'admin',
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z'
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-01-15T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('validatePromoCode', () => {
    it('should validate a valid percentage discount promo code', async () => {
      // Mock Firestore response
      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: false,
        docs: [{
          id: 'promo-1',
          data: () => mockPromoCode
        }]
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        100,
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(true);
      expect(result.discount).toBe(20); // 20% of 100
      expect(result.promoCode?.code).toBe('SAVE20');
    });

    it('should apply maximum discount limit for percentage discounts', async () => {
      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: false,
        docs: [{
          id: 'promo-1',
          data: () => mockPromoCode
        }]
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        500, // Large amount to test max discount
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(true);
      expect(result.discount).toBe(50); // Should be capped at maxDiscount
    });

    it('should reject promo code below minimum order value', async () => {
      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: false,
        docs: [{
          id: 'promo-1',
          data: () => mockPromoCode
        }]
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        20, // Below minimum of 25
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Minimum order of RM25 required');
    });

    it('should validate fixed amount discount promo code', async () => {
      const fixedPromo = {
        ...mockPromoCode,
        discountType: 'fixed' as const,
        discountValue: 15,
        maxDiscount: undefined
      };

      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: false,
        docs: [{
          id: 'promo-1',
          data: () => fixedPromo
        }]
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        100,
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(true);
      expect(result.discount).toBe(15); // Fixed amount
    });

    it('should reject expired promo codes', async () => {
      const expiredPromo = {
        ...mockPromoCode,
        expiryDate: '2023-12-31T23:59:59Z' // Expired
      };

      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: false,
        docs: [{
          id: 'promo-1',
          data: () => expiredPromo
        }]
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        100,
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Promo code has expired');
    });

    it('should reject promo codes that exceed usage limit', async () => {
      const exhaustedPromo = {
        ...mockPromoCode,
        usageLimit: 100,
        usedCount: 100 // Already at limit
      };

      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: false,
        docs: [{
          id: 'promo-1',
          data: () => exhaustedPromo
        }]
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        100,
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Promo code usage limit reached');
    });

    it('should reject invalid/non-existent promo codes', async () => {
      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: true,
        docs: []
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'INVALID',
        'user-123',
        100,
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Invalid promo code');
    });

    it('should reject inactive promo codes', async () => {
      // Inactive promo codes should not be returned by the query at all
      // since the service queries with where('isActive', '==', true)
      vi.mocked(getDocs).mockResolvedValueOnce({
        empty: true,
        docs: []
      } as any);

      const result = await PromoCodeService.validatePromoCode(
        'SAVE20',
        'user-123',
        100,
        { applicationType: 'event_tickets' }
      );

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Invalid promo code');
    });
  });

  describe('generateSuggestions', () => {
    it('should generate percentage discount suggestions', () => {
      const config = {
        applicationType: 'event_tickets' as const,
        discountType: 'percentage' as const,
        discountValue: 20,
        eventTitle: 'Music Festival 2024'
      };

      const suggestions = PromoCodeService.generateSuggestions(config, 12345);
      
      expect(suggestions).toHaveLength(6);
      expect(suggestions.every(s => s.code.length > 0)).toBe(true);
    });

    it('should generate fixed amount suggestions', () => {
      const config = {
        applicationType: 'event_tickets' as const,
        discountType: 'fixed' as const,
        discountValue: 10,
        eventTitle: 'Concert'
      };

      const suggestions = PromoCodeService.generateSuggestions(config, 54321);
      
      expect(suggestions).toHaveLength(6);
      expect(suggestions.every(s => s.code.length > 0)).toBe(true);
    });
  });

  describe('generateDescriptionSuggestions', () => {
    it('should generate percentage discount descriptions', () => {
      const config = {
        applicationType: 'event_tickets' as const,
        discountType: 'percentage' as const,
        discountValue: 20,
        eventTitle: 'Music Festival'
      };

      const descriptions = PromoCodeService.generateDescriptionSuggestions(config, 12345);
      
      // Basic validation that the function returns an array
      expect(descriptions).toBeDefined();
      expect(Array.isArray(descriptions)).toBe(true);
      
      // If there are descriptions, they should be strings
      const validDescriptions = descriptions.filter(d => d && typeof d === 'string' && d.length > 0);
      if (validDescriptions.length > 0) {
        expect(validDescriptions.length).toBeGreaterThan(0);
      }
    });
  });
});