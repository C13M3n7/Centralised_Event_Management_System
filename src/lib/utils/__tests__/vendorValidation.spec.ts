import { describe, it, expect } from 'vitest';
import {
  validateBusinessName,
  validateContactName,
  validateEmail,
  validatePhone,
  validateDescription,
  FIELD_LIMITS
} from '../vendorValidation';

describe('Vendor Validation Tests', () => {
  describe('Business Name Validation', () => {
    it('should accept valid business names', () => {
      const result = validateBusinessName('Test Business & Co.');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject business names that are too short', () => {
      const result = validateBusinessName('A');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('at least 2 characters');
    });

    it('should reject business names that are too long', () => {
      const longName = 'A'.repeat(101);
      const result = validateBusinessName(longName);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('not exceed 100 characters');
    });

    it('should accept business names with underscores', () => {
      const result = validateBusinessName('Baskin_Robbins');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should accept business names with allowed punctuation', () => {
      const result = validateBusinessName("O'Reilly & Sons, Inc. (2024)");
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should accept business names with any special characters', () => {
      const result = validateBusinessName('Test@Business#$%^&*');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should accept business names with emojis', () => {
      const result = validateBusinessName('YueXin#92Ltd 🍔🍕');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });
  });

  describe('Contact Name Validation', () => {
    it('should accept valid contact names', () => {
      const result = validateContactName('John Doe');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject contact names with numbers', () => {
      const result = validateContactName('John123');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('letters');
    });

    it('should reject contact names that are too short', () => {
      const result = validateContactName('J');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('at least 2 characters');
    });
  });

  describe('Email Validation', () => {
    it('should accept valid email addresses', () => {
      const result = validateEmail('test@example.com');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject invalid email addresses', () => {
      const result = validateEmail('invalid-email');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('valid email');
    });
  });

  describe('Phone Validation', () => {
    it('should accept valid phone numbers', () => {
      const result = validatePhone('0123456789');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject phone numbers that are too short', () => {
      const result = validatePhone('123');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('at least 8 characters');
    });

    it('should reject phone numbers with invalid characters', () => {
      const result = validatePhone('012-ABC-DEF');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('invalid characters');
    });
  });

  describe('Description Validation', () => {
    it('should accept valid descriptions', () => {
      const result = validateDescription('This is a valid business description.');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should reject descriptions that are too short', () => {
      const result = validateDescription('Too short');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('at least 10 characters');
    });
  });

  describe('Field Limits', () => {
    it('should have correct field limits defined', () => {
      expect(FIELD_LIMITS.businessName.min).toBe(2);
      expect(FIELD_LIMITS.businessName.max).toBe(100);
      expect(FIELD_LIMITS.contactName.min).toBe(2);
      expect(FIELD_LIMITS.contactName.max).toBe(100);
      expect(FIELD_LIMITS.phone.min).toBe(8);
      expect(FIELD_LIMITS.phone.max).toBe(20);
    });
  });
});
