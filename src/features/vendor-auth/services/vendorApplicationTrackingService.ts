// src/features/vendor-auth/services/vendorApplicationTrackingService.ts
import { 
  collection, 
  query,
  where,
  getDocs,
  doc,
  getDoc
} from 'firebase/firestore';
import { db, auth } from '$lib/firebase';

export interface ExistingApplicationInfo {
  eventIds: Set<string>;
  applications: Array<{
    id: string;
    eventId: string;
    status: string;
    submittedAt: Date;
    matchedBy: 'vendorId' | 'email' | 'uid';
  }>;
}

export const vendorApplicationTrackingService = {
  /**
   * Check existing applications for a vendor using secure queries
   * Only queries applications owned by the current user to respect Firebase security rules
   */
  async getExistingApplications(vendorId: string): Promise<ExistingApplicationInfo> {
    const result: ExistingApplicationInfo = {
      eventIds: new Set(),
      applications: []
    };

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.warn('No authenticated user for application tracking');
        return result;
      }

      const applicationsRef = collection(db, 'vendorApplications');

      // Strategy 1: Query by current user's UID (most secure and reliable)
      try {
        // Try multiple UID field patterns that might be used
        const uidPatterns = [
          'userId',
          'submittedBy',
          'createdBy',
          'vendorData.userId'
        ];

        for (const uidField of uidPatterns) {
          try {
            const uidQuery = query(applicationsRef, where(uidField, '==', currentUser.uid));
            const uidSnapshot = await getDocs(uidQuery);
            
            uidSnapshot.forEach((doc) => {
              const data = doc.data();
              
              // Skip if we already found this application
              if (result.eventIds.has(data.eventId)) {
                return;
              }
              
              result.eventIds.add(data.eventId);
              result.applications.push({
                id: doc.id,
                eventId: data.eventId,
                status: data.status || 'pending',
                submittedAt: data.submittedAt?.toDate() || new Date(),
                matchedBy: 'uid'
              });
            });
            
            if (uidSnapshot.size > 0) {
              console.log(`Found ${uidSnapshot.size} applications by UID field '${uidField}'`);
            }
          } catch (fieldError) {
            // Continue to next field if this one fails
            console.log(`UID field '${uidField}' query failed, trying next pattern`);
          }
        }
      } catch (error) {
        console.error('Error checking applications by UID patterns:', error);
      }

      // Strategy 2: Query by email (backup method)
      try {
        if (currentUser.email) {
          const emailPatterns = [
            'email',
            'contactEmail',
            'vendorData.email',
            'vendorData.contactEmail'
          ];

          for (const emailField of emailPatterns) {
            try {
              const emailQuery = query(applicationsRef, where(emailField, '==', currentUser.email));
              const emailSnapshot = await getDocs(emailQuery);
              
              emailSnapshot.forEach((doc) => {
                const data = doc.data();
                
                // Skip if we already found this application
                if (result.eventIds.has(data.eventId)) {
                  return;
                }
                
                result.eventIds.add(data.eventId);
                result.applications.push({
                  id: doc.id,
                  eventId: data.eventId,
                  status: data.status || 'pending',
                  submittedAt: data.submittedAt?.toDate() || new Date(),
                  matchedBy: 'email'
                });
              });
              
              if (emailSnapshot.size > 0) {
                console.log(`Found ${emailSnapshot.size} applications by email field '${emailField}'`);
              }
            } catch (fieldError) {
              // Continue to next field if this one fails
              console.log(`Email field '${emailField}' query failed, trying next pattern`);
            }
          }
        }
      } catch (error) {
        console.error('Error checking applications by email patterns:', error);
      }

      // Strategy 3: Query by vendorId (if the user has permission)
      try {
        const vendorIdQuery = query(applicationsRef, where('vendorId', '==', vendorId));
        const vendorIdSnapshot = await getDocs(vendorIdQuery);
        
        vendorIdSnapshot.forEach((doc) => {
          const data = doc.data();
          
          // Skip if we already found this application
          if (result.eventIds.has(data.eventId)) {
            return;
          }
          
          // Verify this application belongs to the current user
          const isUserApplication = data.userId === currentUser.uid || 
                                  data.submittedBy === currentUser.uid ||
                                  data.createdBy === currentUser.uid ||
                                  data.vendorData?.userId === currentUser.uid ||
                                  data.email === currentUser.email ||
                                  data.vendorData?.email === currentUser.email;
          
          if (isUserApplication) {
            result.eventIds.add(data.eventId);
            result.applications.push({
              id: doc.id,
              eventId: data.eventId,
              status: data.status || 'pending',
              submittedAt: data.submittedAt?.toDate() || new Date(),
              matchedBy: 'vendorId'
            });
          }
        });
        
        if (vendorIdSnapshot.size > 0) {
          console.log(`Found ${vendorIdSnapshot.size} applications by vendorId (verified ownership)`);
        }
      } catch (error) {
        // VendorId queries might fail due to permissions, that's okay
        console.log('VendorId query not permitted (this is normal for security)');
      }

      console.log(`📊 Total applications found: ${result.applications.length} for ${result.eventIds.size} unique events`);
      console.log(`📋 Applied event IDs:`, Array.from(result.eventIds));
      
      return result;
      
    } catch (error) {
      console.error('Error in getExistingApplications:', error);
      return result;
    }
  },

  /**
   * Filter events to only show those the vendor hasn't applied to
   */
  filterAvailableEvents(allEvents: any[], existingApplications: ExistingApplicationInfo) {
    return allEvents.filter(event => !existingApplications.eventIds.has(event.id));
  },

  /**
   * Get application status for a specific event
   */
  getApplicationStatus(eventId: string, existingApplications: ExistingApplicationInfo) {
    const application = existingApplications.applications.find(app => app.eventId === eventId);
    return application ? {
      status: application.status,
      submittedAt: application.submittedAt,
      matchedBy: application.matchedBy
    } : null;
  },

  /**
   * Get approved events for a vendor
   */
  getApprovedEvents(existingApplications: ExistingApplicationInfo) {
    return existingApplications.applications.filter(app => app.status === 'approved');
  },

  /**
   * Check if vendor is approved for a specific event
   */
  isApprovedForEvent(eventId: string, existingApplications: ExistingApplicationInfo): boolean {
    const application = existingApplications.applications.find(app => app.eventId === eventId);
    return application ? application.status === 'approved' : false;
  }
};