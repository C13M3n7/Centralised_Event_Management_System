// src/features/fnb/services/vendors/vendorPublicService.ts
import { db } from '$lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import type { Vendor } from '$features/shared/types/vendor';
import { VendorServiceError } from '../shared/errors';
import { getImageUrl } from '../shared/imageService';

export const vendorPublicService = {
  async getVendorById(path: string): Promise<Vendor | null> {
    try {
      console.log(`Attempting to fetch vendor at path: ${path}`);
      
      // Split the path to handle both formats:
      // 1. Full path: "events/{eventId}/vendors/{vendorId}"
      // 2. Just vendor ID: "{vendorId}"
      const segments = path.split('/');
      
      let vendorRef;
      if (segments.length === 4 && segments[1] === 'events' && segments[3] === 'vendors') {
        // Full path provided: events/{eventId}/vendors/{vendorId}
        vendorRef = doc(db, 'events', segments[2], 'vendors', segments[4]);
      } else if (segments.length === 1) {
        // Just vendor ID provided - we can't handle this anymore since we need event context
        throw new VendorServiceError('Full path required (events/{eventId}/vendors/{vendorId})', 'INVALID_PATH');
      } else {
        throw new VendorServiceError('Invalid vendor path format', 'INVALID_PATH');
      }

      const vendorSnap = await getDoc(vendorRef);
      
      if (!vendorSnap.exists()) {
        console.warn(`Vendor not found at path: ${path}`);
        return null;
      }
      
      const vendorData = vendorSnap.data();
      const vendor: Vendor = {
        id: vendorSnap.id,
        userId: vendorData.userId,
        businessName: vendorData.businessName,
        contactEmail: vendorData.contactEmail,
        eventId: vendorData.eventId,
        createdAt: vendorData.createdAt,
        ...vendorData
      };

      const logoUrl = await getImageUrl(vendor.logoUrl || '', '/images/fallback-vendor.png');
      
      console.log('Successfully fetched vendor with logo URL');
      return {
        ...vendor,
        logoUrl: logoUrl
      };
    } catch (error) {
      console.error('Error in getVendorById:', error);
      throw new VendorServiceError('Failed to fetch vendor', 'VENDOR_FETCH_ERROR', error);
    }
  }
};