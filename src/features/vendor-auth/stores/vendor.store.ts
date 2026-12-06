import { writable } from 'svelte/store';
import type { VendorRegistration } from '../services/vendor-registration.service';

function createVendorStore() {
    const { subscribe, set, update } = writable<VendorRegistration | null>(null);

    return {
        subscribe,
        set: (vendor: VendorRegistration | null) => set(vendor),
        update: (fn: (vendor: VendorRegistration | null) => VendorRegistration | null) => update(fn),
        reset: () => set(null),
        updateStatus: (status: 'pending' | 'approved' | 'rejected') =>
            update(vendor => vendor ? { ...vendor, status } : null)
    };
}

export const vendorStore = createVendorStore();