// src/features/vendor-auth/services/vendorLookupService.ts
import { 
  collection, 
  query,
  where,
  getDocs,
  collectionGroup
} from 'firebase/firestore';
import { db } from '$lib/firebase';

export interface VendorInfo {
  id: string;
  eventId: string;
  businessName: string;
  contactEmail: string;
  userId: string;
  status: string;
}

export const vendorLookupService = {
  /**
   * Check if a user is an existing vendor by their Firebase Auth UID
   */
  async checkIfUserIsVendor(userId: string): Promise<VendorInfo | null> {
    try {
      // First, check unified vendors collection (new system)
      const unifiedVendorsQuery = query(
        collection(db, 'vendors'),
        where('userId', '==', userId)
      );
      
      const unifiedSnapshot = await getDocs(unifiedVendorsQuery);
      
      if (!unifiedSnapshot.empty) {
        // Found in unified vendors collection
        const vendorDoc = unifiedSnapshot.docs[0];
        const vendorData = vendorDoc.data();
        
        return {
          id: vendorDoc.id, // Use document ID as vendorId for routing
          eventId: '', // Unified vendors don't have a specific eventId
          businessName: vendorData.businessName || '',
          contactEmail: vendorData.contactEmail || '',
          userId: vendorData.userId || '',
          status: vendorData.status || ''
        };
      }
      
      // Fallback: check legacy event-specific vendor collections
      const vendorsQuery = query(
        collectionGroup(db, 'vendors'),
        where('userId', '==', userId)
      );
      
      const querySnapshot = await getDocs(vendorsQuery);
      
      if (querySnapshot.empty) {
        return null;
      }
      
      // Return the first vendor found (in case they have multiple events)
      const vendorDoc = querySnapshot.docs[0];
      const vendorData = vendorDoc.data();
      
      // Extract eventId from the document path: events/{eventId}/vendors/{vendorId}
      const eventId = vendorDoc.ref.parent?.parent?.id;
      
      return {
        id: vendorDoc.id,
        eventId: eventId || '',
        businessName: vendorData.businessName || '',
        contactEmail: vendorData.contactEmail || '',
        userId: vendorData.userId || '',
        status: vendorData.status || ''
      };
    } catch (error) {
      console.error('Error checking if user is vendor:', error);
      return null;
    }
  },

  /**
   * Get all vendor profiles for a user across different events
   */
  async getAllVendorProfilesForUser(userId: string): Promise<VendorInfo[]> {
    try {
      const allVendors: VendorInfo[] = [];
      
      // Check unified vendors collection first
      const unifiedVendorsQuery = query(
        collection(db, 'vendors'),
        where('userId', '==', userId)
      );
      
      const unifiedSnapshot = await getDocs(unifiedVendorsQuery);
      
      // Add unified vendors
      unifiedSnapshot.docs.forEach(doc => {
        const vendorData = doc.data();
        
        allVendors.push({
          id: doc.id,
          eventId: '', // Unified vendors don't have a specific eventId
          businessName: vendorData.businessName || '',
          contactEmail: vendorData.contactEmail || '',
          userId: vendorData.userId || '',
          status: vendorData.status || ''
        });
      });
      
      // Also check legacy event-specific vendor collections
      const vendorsQuery = query(
        collectionGroup(db, 'vendors'),
        where('userId', '==', userId)
      );
      
      const querySnapshot = await getDocs(vendorsQuery);
      
      // Add legacy vendors
      querySnapshot.docs.forEach(doc => {
        const vendorData = doc.data();
        const eventId = doc.ref.parent?.parent?.id;
        
        allVendors.push({
          id: doc.id,
          eventId: eventId || '',
          businessName: vendorData.businessName || '',
          contactEmail: vendorData.contactEmail || '',
          userId: vendorData.userId || '',
          status: vendorData.status || ''
        });
      });
      
      return allVendors;
    } catch (error) {
      console.error('Error getting vendor profiles for user:', error);
      return [];
    }
  }
};