// src/features/fnb/services/vendors/vendorCoreService.ts
import { db } from '$lib/firebase';
import { 
  deleteDoc, 
  getDoc, 
  doc, 
  setDoc,
  updateDoc, 
  serverTimestamp, 
  collection, 
  query, 
  where, 
  getDocs,
  writeBatch
} from 'firebase/firestore';
import type { Vendor, VendorFormData } from '$features/shared/types/vendor';
import { checkDuplicateDocument, createDocument } from '../shared/firestoreUtils';
import { VendorServiceError } from '../shared/errors';

export const vendorCoreService = {
  /**
   * Creates a new vendor with validation
   */
// In vendorCoreService.ts
async createVendor(vendorData: VendorFormData, eventId: string, userId: string): Promise<string> {
  try {
    // Check for duplicate business name within the same event
    const collectionPath = `events/${eventId}/vendors`;
    const isDuplicate = await checkDuplicateDocument(
      collectionPath,
      'businessName',
      vendorData.businessName,
      [where('eventId', '==', eventId)]
    );
    
    if (isDuplicate) {
      throw new VendorServiceError('Vendor with this name already exists for this event', 'DUPLICATE_VENDOR');
    }

    // Use the userId as the vendor ID for consistency
    const vendorId = userId;

    // Create the vendor document with specific ID using setDoc
    const vendorRef = doc(db, 'events', eventId, 'vendors', vendorId);
    const vendorDocData = {
      ...vendorData,
      vendorId, // Add this field
      eventId,
      userId,
      socialLinks: vendorData.socialLinks || {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      status: 'active'
    };
    
    await setDoc(vendorRef, vendorDocData);
    
    return vendorId;
  } catch (error) {
    throw error instanceof VendorServiceError
      ? error
      : new VendorServiceError('Failed to create vendor', 'VENDOR_CREATION_ERROR', error);
  }
},
  /**
   * Updates vendor profile information
   */
  async updateVendor(eventId: string, vendorId: string, data: Partial<VendorFormData>): Promise<void> {
    try {
      const batch = writeBatch(db);
      
      const updatePayload = {
        ...data,
        updatedAt: serverTimestamp()
      };
      
      console.log('🔄 Updating vendor in 3 locations:', {
        vendorId,
        eventId,
        fieldsToUpdate: Object.keys(data)
      });
      
      // Update vendor document in events/{eventId}/vendors/{vendorId}
      // Use set with merge to create if doesn't exist
      const vendorRef = doc(db, 'events', eventId, 'vendors', vendorId);
      batch.set(vendorRef, updatePayload, { merge: true });
      console.log('✓ Queued update for events/{eventId}/vendors/{vendorId}');
      
      // Update user document in users/{vendorId}
      // Use set with merge to create if doesn't exist
      const userRef = doc(db, 'users', vendorId);
      batch.set(userRef, updatePayload, { merge: true });
      console.log('✓ Queued update for users/{vendorId}');
      
      // Update top-level vendors collection (vendors/{vendorId}) - PRIMARY READ SOURCE!
      // Use set with merge to create if doesn't exist
      const topLevelVendorRef = doc(db, 'vendors', vendorId);
      batch.set(topLevelVendorRef, updatePayload, { merge: true });
      console.log('✓ Queued update for vendors/{vendorId}');
      
      console.log('🔄 Committing batch write...');
      await batch.commit();
      
      console.log('✅ Vendor profile updated successfully in all 3 locations!');
      console.log('📊 Updated fields:', updatePayload);
    } catch (error) {
      console.error('❌ Error updating vendor:', error);
      console.error('❌ Error details:', {
        vendorId,
        eventId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
      throw new VendorServiceError('Failed to update vendor', 'VENDOR_UPDATE_ERROR', error);
    }
  },

  /**
   * Gets vendor by ID (internal use)
   */
  async _getVendorDoc(eventId: string, vendorId: string): Promise<Vendor | null> {
    try {
      const vendorRef = doc(db, 'events', eventId, 'vendors', vendorId);
      const snap = await getDoc(vendorRef);
      
      if (snap.exists()) {
        return { 
          id: snap.id, 
          ...snap.data() 
        } as Vendor;
      }
      return null;
    } catch (error) {
      console.error('Error getting vendor document:', error);
      throw new VendorServiceError('Failed to get vendor', 'VENDOR_FETCH_ERROR', error);
    }
  },

  /**
   * Gets vendors by event ID with enhanced user data lookup
   */
async getVendorsByEvent(eventId: string): Promise<Vendor[]> {
  try {
    // First, get approved vendor applications for this event
    const applicationsRef = collection(db, 'vendorApplications');
    const applicationsQuery = query(
      applicationsRef, 
      where('eventId', '==', eventId), 
      where('status', '==', 'approved')
    );
    const applicationsSnapshot = await getDocs(applicationsQuery);

    if (applicationsSnapshot.empty) {
      return [];
    }

    // Get user IDs from applications
    const userIds = applicationsSnapshot.docs.map(doc => doc.data().userId);
    
    // Fetch user data for each vendor
    const vendors: Vendor[] = [];
    
    for (const userId of userIds) {
      try {
        // Get user data from users collection (contains logoUrl and other profile info)
        const userRef = doc(db, 'users', userId);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
          const userData = userSnap.data();
          
          // Only include vendors (users with role 'vendor')
          if (userData.role === 'vendor') {
            vendors.push({
              id: userId,
              vendorId: userId,
              businessName: userData.businessName || 'Unknown Business',
              contactName: userData.contactName || userData.name || 'Unknown Contact',
              contactEmail: userData.email || 'Unknown Email',
              contactPhone: userData.phone || '',
              phone: userData.phone || '',
              logoUrl: userData.logoUrl || null, // This is the key field we were missing!
              description: userData.description || '',
              businessType: userData.businessType || 'Food & Beverage',
              website: userData.website || '',
              socialLinks: userData.socialLinks || {},
              features: userData.features || [],
              categories: userData.categories || [],
              status: 'active',
              eventId: eventId,
              userId: userId,
              createdAt: userData.createdAt,
              updatedAt: userData.updatedAt
            } as Vendor);
          }
        }
      } catch (error) {
        console.error(`Error getting user data for vendor ${userId}:`, error);
        // Continue with other vendors even if one fails
      }
    }

    return vendors;
  } catch (error) {
    console.error('Error getting vendors by event:', error);
    return [];
  }
},
  /**
   * Deletes a vendor (soft delete by default)
   */
// In vendorCoreService.ts
async deleteVendor(eventId: string, vendorId: string): Promise<void> {
  const batch = writeBatch(db);
  
  try {
    const vendorRef = doc(db, 'events', eventId, 'vendors', vendorId);
    
    // Verify vendor exists before attempting deletion
    const vendorSnap = await getDoc(vendorRef);
    if (!vendorSnap.exists()) {
      throw new VendorServiceError('Vendor not found', 'VENDOR_NOT_FOUND');
    }

    // Always hard delete the vendor document
    batch.delete(vendorRef);

    // Optional: Delete user document if it exists
    const userRef = doc(db, 'users', vendorId);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      batch.delete(userRef);
    }

    await batch.commit();
  } catch (error) {
    console.error('Error deleting vendor:', error);
    throw new VendorServiceError(
      error instanceof VendorServiceError 
        ? error.message 
        : 'Failed to delete vendor', 
      'VENDOR_DELETION_ERROR', 
      error
    );
  }
},
  /**
   * Reactivates a soft-deleted vendor
   */
  async reactivateVendor(eventId: string, vendorId: string): Promise<void> {
    const batch = writeBatch(db);
    
    try {
      const vendorRef = doc(db, 'events', eventId, 'vendors', vendorId);
      const userRef = doc(db, 'users', vendorId);

      batch.update(vendorRef, {
        status: 'active',
        deletedAt: null
      });
      batch.update(userRef, {
        active: true,
        deletedAt: null
      });

      await batch.commit();
    } catch (error) {
      throw new VendorServiceError(
        'Failed to reactivate vendor', 
        'VENDOR_REACTIVATION_ERROR', 
        error
      );
    }
  }
};