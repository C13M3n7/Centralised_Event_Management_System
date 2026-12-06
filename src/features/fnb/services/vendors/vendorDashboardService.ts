import { vendorCoreService } from './vendorCoreService';
import type { Vendor } from '$features/shared/types/vendor';
import { VendorServiceError } from '../shared/errors';

/**
 * Service for vendor dashboard operations
 */
export const vendorDashboardService = {
  /**
   * Updates vendor profile from dashboard
   */
  async updateVendorProfile(eventId: string, vendorId: string, data: Partial<Vendor>): Promise<void> {
    try {
      // Add any dashboard-specific validation here
      await vendorCoreService.updateVendor(eventId, vendorId, data);
    } catch (error) {
      throw new VendorServiceError(
        'Failed to update profile', 
        'PROFILE_UPDATE_ERROR', 
        error
      );
    }
  },

  /**
   * Gets complete vendor info for dashboard
   */
  async getVendorForDashboard(eventId: string, vendorId: string): Promise<Vendor> {
    try {
      const vendor = await vendorCoreService._getVendorDoc(eventId, vendorId);
      if (!vendor) {
        throw new VendorServiceError('Vendor not found', 'VENDOR_NOT_FOUND');
      }
      return vendor;
    } catch (error) {
      throw new VendorServiceError(
        'Failed to load vendor data', 
        'VENDOR_FETCH_ERROR', 
        error
      );
    }
  }
};