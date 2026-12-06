import { describe, it, expect, vi, beforeEach } from 'vitest';
import { writable } from 'svelte/store';

interface VendorStore {
    id: string;
    businessName: string;
    status: 'pending' | 'approved' | 'rejected';
}

// Mock the vendor store
const mockVendor: VendorStore = {
    id: 'vendor-123',
    businessName: 'Test Business',
    status: 'pending'
};

describe('Vendor Store', () => {
    let store = writable<VendorStore>();

    beforeEach(() => {
        // Create a new writable store for each test
        store = writable<VendorStore>(mockVendor);
    });

    describe('Store Operations', () => {
        it('should initialize with mock vendor state', () => {
            let currentValue: VendorStore | undefined;
            store.subscribe(value => {
                currentValue = value;
            });
            expect(currentValue).toEqual(mockVendor);
        });

        it('should update vendor data', () => {
            let currentValue: VendorStore | undefined;
            store.subscribe(value => {
                currentValue = value;
            });
            
            const updatedVendor: VendorStore = {
                ...mockVendor,
                businessName: 'Updated Business'
            };
            store.set(updatedVendor);
            expect(currentValue).toEqual(updatedVendor);
        });

        it('should update vendor status', () => {
            let currentValue: VendorStore | undefined;
            store.subscribe(value => {
                currentValue = value;
            });
            
            store.update(state => ({
                ...state,
                status: 'approved'
            }));
            
            expect(currentValue?.status).toBe('approved');
        });
    });

    describe('Store Subscriptions', () => {
        it('should notify subscribers of changes', () => {
            const subscriber = vi.fn();
            store.subscribe(subscriber);
            store.set(mockVendor);
            expect(subscriber).toHaveBeenCalledWith(mockVendor);
        });
    });
});
