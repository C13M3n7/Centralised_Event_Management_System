/**
 * Unified Vendor Management System
 * 
 * This service handles the complete vendor lifecycle:
 * 1. User applies as vendor-applicant
 * 2. Admin approves → User becomes vendor 
 * 3. Vendor gets profiles in relevant collections
 * 4. Vendor can apply to multiple events
 */

import { 
  doc, 
  setDoc, 
  updateDoc, 
  getDoc, 
  getDocs,
  collection, 
  addDoc, 
  query, 
  where,
  serverTimestamp,
  deleteDoc 
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import { vendorDataService } from './vendorDataService';

export class UnifiedVendorService {
  
  /**
   * When admin approves vendor application, this creates:
   * 1. Updates user role to 'vendor'
   * 2. Creates top-level vendor profile
   * 3. Creates event-specific vendor profile
   * 4. Links them all together
   */
  async promoteUserToVendor(applicationId: string, applicationData: any) {
    console.log(`🎉 Starting unified vendor promotion for ${applicationData.userId}`);
    
    try {
      // 1. Update user role (already done in current system)
      const userRef = doc(db, 'users', applicationData.userId);
      
      // Extract social links from application data
      let socialLinks = {};
      if (applicationData.vendorData) {
        // Map registration form fields to social links structure
        if (applicationData.vendorData.companyWebsiteSocialMedia) {
          socialLinks.instagram = applicationData.vendorData.companyWebsiteSocialMedia;
        }
        if (applicationData.vendorData.website) {
          socialLinks.website = applicationData.vendorData.website;
        }
        // Could also check for other social media fields if they exist
      }
      
      await updateDoc(userRef, {
        role: 'vendor',
        updatedAt: serverTimestamp(),
        vendorPromotedAt: serverTimestamp(),
        vendorPromotedBy: 'admin',
        ...(Object.keys(socialLinks).length > 0 && { socialLinks })
      });
      console.log(`✅ User role updated to vendor`, { socialLinks });

      // 2. Create top-level vendor profile for cross-event management
      // Get standardized vendor data using the new service
      console.log('🔄 Getting standardized vendor data for promotion...');
      const standardizedData = await vendorDataService.getStandardizedVendorData(applicationData.userId);
      
      // Merge with application data (application data can override if more specific)
      const finalVendorData = {
        ...standardizedData,
        // Override with application data if provided
        businessName: applicationData.vendorData?.businessName || standardizedData.businessName || 'Unknown Business',
        contactName: applicationData.vendorData?.contactName || applicationData.vendorData?.contactPerson || standardizedData.contactName || 'Not provided',
        contactEmail: applicationData.vendorData?.email || standardizedData.contactEmail || 'Not provided',
        contactPhone: applicationData.vendorData?.phone || standardizedData.contactPhone || 'Not provided',
        phone: applicationData.vendorData?.phone || standardizedData.phone || 'Not provided',
        businessType: applicationData.vendorData?.businessType || standardizedData.businessType || 'Not specified',
        description: applicationData.vendorData?.description || standardizedData.description || '',
        website: applicationData.vendorData?.website || standardizedData.website || '',
        socialLinks: socialLinks
      };
      
      console.log('✅ Final standardized vendor data for promotion:', finalVendorData);

      const topLevelVendorData = {
        userId: applicationData.userId,
        ...finalVendorData,
        
        // Vendor management info
        status: 'active',
        approvedAt: serverTimestamp(),
        approvedBy: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        
        // Track events this vendor is approved for
        approvedEvents: [applicationData.eventId],
        totalApplications: 1,
        
        // Link to original application
        originalApplicationId: applicationId
      };

      // Create top-level vendor with userId as document ID for easy lookup
      const topLevelVendorRef = doc(db, 'vendors', applicationData.userId);
      await setDoc(topLevelVendorRef, topLevelVendorData);
      console.log(`✅ Top-level vendor profile created: vendors/${applicationData.userId}`);

      // 3. Create event-specific vendor profile (for menu items, orders, etc)
      const eventVendorData = {
        // Link to top-level vendor
        topLevelVendorId: applicationData.userId,
        vendorId: applicationData.userId, // For backward compatibility
        
        // Copy essential info for event-specific operations with consistent field mapping
        userId: applicationData.userId,
        businessName: topLevelVendorData.businessName,
        contactName: topLevelVendorData.contactName,
        contactEmail: topLevelVendorData.contactEmail,
        contactPhone: topLevelVendorData.contactPhone, // Use contactPhone for consistency
        phone: topLevelVendorData.phone, // Keep both for backward compatibility
        businessType: topLevelVendorData.businessType,
        socialLinks: socialLinks,
        
        // Event-specific info
        eventId: applicationData.eventId,
        applicationId: applicationId,
        status: 'active',
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        
        // Event-specific vendor settings
        boothLocation: '',
        specialRequirements: '',
        eventNotes: ''
      };

      await setDoc(doc(db, 'events', applicationData.eventId, 'vendors', applicationData.userId), eventVendorData);
      console.log(`✅ Event-specific vendor profile created in events/${applicationData.eventId}/vendors/${applicationData.userId}`);

      return {
        success: true,
        vendorId: applicationData.userId,
        message: 'Vendor promotion completed successfully'
      };

    } catch (error) {
      console.error('❌ Error in unified vendor promotion:', error);
      throw error;
    }
  }

  /**
   * When a vendor (who's already approved) applies to additional events
   */
  async addVendorToEvent(vendorUserId: string, eventId: string, applicationId: string) {
    console.log(`🔄 Adding existing vendor ${vendorUserId} to event ${eventId}`);
    
    try {
      // 1. Update top-level vendor to track new event
      const vendorRef = doc(db, 'vendors', vendorUserId);
      const vendorDoc = await getDoc(vendorRef);
      
      if (!vendorDoc.exists()) {
        throw new Error('Top-level vendor profile not found');
      }

      const vendorData = vendorDoc.data();
      const currentEvents = vendorData.approvedEvents || [];
      
      if (!currentEvents.includes(eventId)) {
        await updateDoc(vendorRef, {
          approvedEvents: [...currentEvents, eventId],
          totalApplications: (vendorData.totalApplications || 0) + 1,
          updatedAt: serverTimestamp()
        });
      }

      // 2. Create event-specific vendor profile
      const eventVendorData = {
        topLevelVendorId: vendorUserId,
        vendorId: vendorUserId,
        userId: vendorUserId,
        businessName: vendorData.businessName,
        contactName: vendorData.contactName,
        contactEmail: vendorData.contactEmail,
        phone: vendorData.phone,
        businessType: vendorData.businessType,
        eventId: eventId,
        applicationId: applicationId,
        status: 'active',
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp()
      };

      await setDoc(doc(db, 'events', eventId, 'vendors', vendorUserId), eventVendorData);
      console.log(`✅ Vendor added to event ${eventId} with ID ${vendorUserId}`);

      return { success: true };

    } catch (error) {
      console.error('❌ Error adding vendor to event:', error);
      throw error;
    }
  }

  /**
   * Get vendor information for authentication/routing
   */
  async getVendorInfo(userId: string) {
    try {
      // Check if user has a top-level vendor profile
      const vendorRef = doc(db, 'vendors', userId);
      const vendorDoc = await getDoc(vendorRef);
      
      if (vendorDoc.exists()) {
        return {
          id: userId,
          ...vendorDoc.data(),
          isTopLevelVendor: true
        };
      }

      // Fallback: check legacy vendor structure
      const legacyQuery = query(
        collection(db, 'vendors'),
        where('userId', '==', userId)
      );
      const legacyResults = await getDocs(legacyQuery);
      
      if (!legacyResults.empty) {
        const legacyDoc = legacyResults.docs[0];
        return {
          id: legacyDoc.id,
          ...legacyDoc.data(),
          isLegacyVendor: true
        };
      }

      return null;
    } catch (error) {
      console.error('Error getting vendor info:', error);
      return null;
    }
  }

  /**
   * Get all events a vendor is approved for
   */
  async getVendorEvents(vendorUserId: string) {
    try {
      const vendorRef = doc(db, 'vendors', vendorUserId);
      const vendorDoc = await getDoc(vendorRef);
      
      if (vendorDoc.exists()) {
        const data = vendorDoc.data();
        return data.approvedEvents || [];
      }
      
      return [];
    } catch (error) {
      console.error('Error getting vendor events:', error);
      return [];
    }
  }

  /**
   * Suspend vendor access and revert role to vendor-applicant
   * This allows them to apply for events again but removes current vendor privileges
   */
  async suspendVendorAccess(userId: string, applicationId: string, reason: string) {
    console.log(`🚫 Starting vendor suspension for user ${userId}`);
    
    try {
      // 1. Update user role back to vendor-applicant
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        role: 'vendor-applicant',
        vendorStatus: 'suspended',
        suspendedAt: serverTimestamp(),
        suspendedBy: 'admin',
        suspensionReason: reason,
        suspensionApplicationId: applicationId,
        updatedAt: serverTimestamp()
      });
      console.log(`✅ User role reverted to vendor-applicant due to suspension`);

      // 2. Update vendor profile to mark as suspended (keep for record keeping)
      const vendorRef = doc(db, 'vendors', userId);
      const vendorDoc = await getDoc(vendorRef);
      
      if (vendorDoc.exists()) {
        await updateDoc(vendorRef, {
          status: 'suspended',
          suspendedAt: serverTimestamp(),
          suspendedBy: 'admin',
          suspensionReason: reason,
          suspensionApplicationId: applicationId,
          updatedAt: serverTimestamp()
        });
        console.log(`✅ Vendor profile marked as suspended`);
      }

      // 3. Mark all event-specific vendor profiles as inactive/suspended
      const vendorData = vendorDoc.exists() ? vendorDoc.data() : null;
      if (vendorData?.approvedEvents) {
        for (const eventId of vendorData.approvedEvents) {
          try {
            const eventVendorRef = doc(db, 'events', eventId, 'vendors', userId);
            const eventVendorDoc = await getDoc(eventVendorRef);
            
            if (eventVendorDoc.exists()) {
              await updateDoc(eventVendorRef, {
                status: 'inactive', // Change from 'active' to 'inactive'
                suspendedAt: serverTimestamp(),
                suspendedBy: 'admin',
                suspensionReason: reason,
                suspensionApplicationId: applicationId,
                previousStatus: 'active', // Track what it was before suspension
                updatedAt: serverTimestamp()
              });
              console.log(`✅ Event ${eventId} vendor profile marked as inactive due to suspension`);
            }
          } catch (eventError) {
            console.warn(`⚠️ Failed to suspend vendor profile for event ${eventId}:`, eventError);
          }
        }
      }

      // 4. Also handle the specific event vendor document for this application
      // Find the event ID from the application data and suspend that specific vendor record
      const applicationEventId = applicationId ? await this.getEventIdFromApplication(applicationId) : null;
      if (applicationEventId && applicationEventId !== vendorData?.approvedEvents?.[0]) {
        try {
          const specificEventVendorRef = doc(db, 'events', applicationEventId, 'vendors', userId);
          const specificEventVendorDoc = await getDoc(specificEventVendorRef);
          
          if (specificEventVendorDoc.exists()) {
            await updateDoc(specificEventVendorRef, {
              status: 'inactive',
              suspendedAt: serverTimestamp(),
              suspendedBy: 'admin',
              suspensionReason: reason,
              suspensionApplicationId: applicationId,
              previousStatus: specificEventVendorDoc.data().status || 'active',
              updatedAt: serverTimestamp()
            });
            console.log(`✅ Specific event ${applicationEventId} vendor profile marked as inactive`);
          }
        } catch (eventError) {
          console.warn(`⚠️ Failed to suspend specific event vendor profile:`, eventError);
        }
      }

      return { success: true, message: 'Vendor access suspended successfully' };
    } catch (error) {
      console.error('Error suspending vendor access:', error);
      throw error;
    }
  }

  /**
   * Revert vendor back to applicant (for rejections when no other approved apps)
   */
  async revertVendorToApplicant(userId: string, applicationId: string, reason: string) {
    console.log(`❌ Reverting vendor to applicant for user ${userId}`);
    
    try {
      // 1. Update user role back to vendor-applicant
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        role: 'vendor-applicant',
        vendorStatus: 'rejected',
        rejectedAt: serverTimestamp(),
        rejectedBy: 'admin',
        rejectionReason: reason,
        rejectionApplicationId: applicationId,
        updatedAt: serverTimestamp()
      });
      console.log(`✅ User role reverted to vendor-applicant due to rejection`);

      return { success: true, message: 'Vendor reverted to applicant successfully' };
    } catch (error) {
      console.error('Error reverting vendor to applicant:', error);
      throw error;
    }
  }

  /**
   * Get all applications for a specific user
   */
  async getUserApplications(userId: string) {
    try {
      const applicationsQuery = query(
        collection(db, 'vendorApplications'),
        where('userId', '==', userId)
      );
      const snapshot = await getDocs(applicationsQuery);
      
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (error) {
      console.error('Error getting user applications:', error);
      return [];
    }
  }

  /**
   * Get event ID from application ID
   */
  async getEventIdFromApplication(applicationId: string): Promise<string | null> {
    try {
      const applicationRef = doc(db, 'vendorApplications', applicationId);
      const applicationDoc = await getDoc(applicationRef);
      
      if (applicationDoc.exists()) {
        const data = applicationDoc.data();
        return data.eventId || null;
      }
      
      return null;
    } catch (error) {
      console.error('Error getting event ID from application:', error);
      return null;
    }
  }

  /**
   * Reactivate vendor for specific event (when previously suspended vendor gets approved again)
   */
  /**
   * Reactivate a suspended vendor - comprehensive reinstatement
   */
  async reactivateVendorForEvent(userId: string, eventId: string, applicationId: string) {
    console.log(`🔄 Starting comprehensive vendor reinstatement for user ${userId}, event ${eventId}`);
    
    try {
      // 1. Update user role back to vendor
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        role: 'vendor',
        vendorStatus: 'active',
        reinstatedAt: serverTimestamp(),
        reinstatedBy: 'admin',
        reinstatementApplicationId: applicationId,
        // Keep suspension history for audit trail
        previousSuspensionReason: null, // Move current suspension to history if needed
        suspensionReason: null, // Clear current suspension
        updatedAt: serverTimestamp()
      });
      console.log(`✅ User role updated back to vendor`);

      // 2. Update top-level vendor profile status
      const vendorRef = doc(db, 'vendors', userId);
      const vendorDoc = await getDoc(vendorRef);
      
      if (vendorDoc.exists()) {
        const currentData = vendorDoc.data();
        await updateDoc(vendorRef, {
          status: 'active',
          reinstatedAt: serverTimestamp(),
          reinstatedBy: 'admin',
          reinstatementApplicationId: applicationId,
          // Keep suspension history
          previousSuspensionReason: currentData.suspensionReason || null,
          suspensionReason: null, // Clear current suspension
          suspendedAt: null, // Clear suspension timestamp
          updatedAt: serverTimestamp()
        });
        console.log(`✅ Top-level vendor profile reactivated`);
      }

      // 3. Reactivate event-specific vendor document (update existing, don't create new)
      const eventVendorRef = doc(db, 'events', eventId, 'vendors', userId);
      const eventVendorDoc = await getDoc(eventVendorRef);
      
      if (eventVendorDoc.exists()) {
        const currentData = eventVendorDoc.data();
        await updateDoc(eventVendorRef, {
          status: 'active',
          reinstatedAt: serverTimestamp(),
          reinstatedBy: 'admin',
          reinstatementApplicationId: applicationId,
          // Keep suspension history for audit trail
          previousSuspensionReason: currentData.suspensionReason || null,
          suspensionReason: null, // Clear current suspension reason
          suspendedAt: null, // Clear suspension timestamp
          updatedAt: serverTimestamp()
        });
        console.log(`✅ Event ${eventId} vendor profile reactivated (updated existing document)`);
      } else {
        // This shouldn't happen, but create if missing
        console.warn(`⚠️ Event vendor document missing for ${userId} in event ${eventId}, this shouldn't happen during reinstatement`);
      }

      return { success: true };
    } catch (error) {
      console.error('Error during comprehensive vendor reinstatement:', error);
      throw error;
    }
  }

  /**
   * Reinstate a suspended vendor by updating their application status and calling reactivation
   */
  async reinstateVendor(userId: string, applicationId: string) {
    console.log(`🔄 Starting vendor reinstatement process for user ${userId}, application ${applicationId}`);
    
    try {
      // 1. Get the application to find the event ID
      const appRef = doc(db, 'vendorApplications', applicationId);
      const appDoc = await getDoc(appRef);
      
      if (!appDoc.exists()) {
        throw new Error('Application not found');
      }
      
      const appData = appDoc.data();
      const eventId = appData.eventId;
      
      if (!eventId) {
        throw new Error('Event ID not found in application');
      }

      // 2. Update the application status to approved
      await updateDoc(appRef, {
        status: 'approved',
        reviewedAt: serverTimestamp(),
        reviewedBy: 'admin',
        reinstatedAt: serverTimestamp(),
        reinstatedBy: 'admin',
        notes: appData.notes ? `${appData.notes} | REINSTATED: Previously suspended vendor reinstated.` : 'REINSTATED: Previously suspended vendor reinstated.',
        updatedAt: serverTimestamp()
      });
      console.log(`✅ Application ${applicationId} status updated to approved`);

      // 3. Perform comprehensive reactivation
      await this.reactivateVendorForEvent(userId, eventId, applicationId);
      
      console.log(`✅ Vendor ${userId} successfully reinstated for event ${eventId}`);
      return { success: true };
      
    } catch (error) {
      console.error('Error during vendor reinstatement:', error);
      throw error;
    }
  }

  /**
   * Migration function to fix vendor subcollection document IDs
   * This moves vendors from auto-generated IDs to their actual vendor IDs
   */
  async fixVendorSubcollectionIds() {
    console.log('🔄 Starting vendor subcollection ID migration...');
    
    try {
      // Get all events
      const eventsSnapshot = await getDocs(collection(db, 'events'));
      
      for (const eventDoc of eventsSnapshot.docs) {
        const eventId = eventDoc.id;
        console.log(`🔍 Checking event ${eventId}...`);
        
        // Get all vendors in this event's subcollection
        const vendorsSnapshot = await getDocs(collection(db, 'events', eventId, 'vendors'));
        
        for (const vendorDoc of vendorsSnapshot.docs) {
          const vendorData = vendorDoc.data();
          const currentDocId = vendorDoc.id;
          const correctVendorId = vendorData.vendorId || vendorData.userId || vendorData.topLevelVendorId;
          
          // If the document ID doesn't match the vendor's actual ID, fix it
          if (correctVendorId && currentDocId !== correctVendorId) {
            console.log(`🔧 Fixing ${eventId}/vendors/${currentDocId} → ${correctVendorId}`);
            
            // Create document with correct ID
            await setDoc(doc(db, 'events', eventId, 'vendors', correctVendorId), vendorData);
            
            // Copy any subcollections (like menuItems)
            try {
              const menuItemsSnapshot = await getDocs(collection(db, 'events', eventId, 'vendors', currentDocId, 'menuItems'));
              for (const menuDoc of menuItemsSnapshot.docs) {
                await setDoc(doc(db, 'events', eventId, 'vendors', correctVendorId, 'menuItems', menuDoc.id), menuDoc.data());
              }
              console.log(`  ✅ Migrated ${menuItemsSnapshot.size} menu items`);
            } catch (menuError) {
              console.log(`  ℹ️ No menu items to migrate for this vendor`);
            }
            
            // Delete old document
            await deleteDoc(doc(db, 'events', eventId, 'vendors', currentDocId));
            console.log(`  🗑️ Removed old document ${currentDocId}`);
          } else {
            console.log(`  ✅ ${eventId}/vendors/${currentDocId} already has correct ID`);
          }
        }
      }
      
      console.log('✅ Migration completed successfully!');
      return { success: true, message: 'All vendor subcollection IDs have been fixed' };
      
    } catch (error) {
      console.error('❌ Migration failed:', error);
      throw error;
    }
  }
}

export const unifiedVendorService = new UnifiedVendorService();