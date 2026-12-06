// src/features/adminDashboard/stores/vendorStore.ts
import { writable } from 'svelte/store';
import type { VendorFormData } from '$features/shared/types/vendor';

export interface VendorRegistration {
  eventId: string;
  vendorData: VendorFormData;
  isEditing: boolean;
  vendorId?: string; // For editing existing vendors
}

export const vendorStore = writable<VendorRegistration | null>(null);