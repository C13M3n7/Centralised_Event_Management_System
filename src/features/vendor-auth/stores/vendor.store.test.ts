import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { vendorStore } from '../stores/vendor.store';

describe('Vendor Store', () => {
    const mockVendor = {
        businessName: 'Test Business',
        registrationNumber: 'REG123',
        contactPerson: 'John Doe',
        email: 'test@example.com',
        phone: '1234567890',
        businessCategory: 'Food & Beverage',
        description: 'Test Description',
        documents: {
            registration: 'test.pdf',
            identification: 'test.jpg'
        },
        status: 'pending' as const
    };

    it('should initialize as null', () => {
        expect(get(vendorStore)).toBeNull();
    });

    it('should update vendor data', () => {
        vendorStore.set(mockVendor);
        expect(get(vendorStore)).toEqual(mockVendor);
    });

    it('should update vendor status', () => {
        vendorStore.set(mockVendor);
        vendorStore.updateStatus('approved');
        const updatedVendor = get(vendorStore);
        expect(updatedVendor?.status).toBe('approved');
    });

    it('should reset to null', () => {
        vendorStore.set(mockVendor);
        vendorStore.reset();
        expect(get(vendorStore)).toBeNull();
    });
});