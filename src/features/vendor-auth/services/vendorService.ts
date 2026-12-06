// src/features/vendor-auth/services/vendorService.ts
import { 
  collection, 
  addDoc, 
  updateDoc, 
  doc, 
  getDocs,
  query,
  where,
  orderBy
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import { auth } from '$lib/firebase';
import { processFormDataFilesViaCloudFunction } from '$lib/utils';
import type { VendorApplication } from '$features/adminDashboard/types/vendorForm';

export interface VendorData {
  eventId: string;
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  businessType: string;
  description: string;
  address?: string;
  website?: string;
  socialMedia?: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
  };
  taxId?: string;
  healthPermit?: string;
}

export const vendorService = {
    // Check if vendor already exists for an event
  async checkVendorExists(businessName: string, eventId: string): Promise<boolean> {
    try {
      const q = query(
        collection(db, 'vendors'),
        where('businessName', '==', businessName),
        where('eventId', '==', eventId)
      );
      const snapshot = await getDocs(q);
      return !snapshot.empty;
    } catch (error) {
      console.error('Error checking vendor existence:', error);
      return false;
    }
  },
  // Create a new vendor
  async createVendor(vendorData: VendorData): Promise<{ success: boolean; id?: string; error?: string }> {
    try {
      const docRef = await addDoc(collection(db, 'vendors'), {
        ...vendorData,
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'pending',
        approvedAt: null,
        approvedBy: null
      });
      return { success: true, id: docRef.id };
    } catch (error) {
      console.error('Error creating vendor:', error);
      return { success: false, error: (error as Error).message };
    }
  },

  // Update vendor status (for admin approval)
  async updateVendorStatus(vendorId: string, status: string, adminId: string): Promise<{ success: boolean; error?: string }> {
    try {
      await updateDoc(doc(db, 'vendors', vendorId), {
        status,
        approvedAt: status === 'approved' ? new Date() : null,
        approvedBy: status === 'approved' ? adminId : null
      });
      return { success: true };
    } catch (error) {
      console.error('Error updating vendor status:', error);
      return { success: false, error: (error as Error).message };
    }
  },

  // Get vendors by event
  async getVendorsByEvent(eventId: string): Promise<any[]> {
    try {
      const q = query(collection(db, 'vendors'), where('eventId', '==', eventId));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      console.error('Error fetching vendors:', error);
      return [];
    }
  },
    // Submit vendor application using the form template
  async submitVendorApplication(applicationData: Omit<VendorApplication, 'id'>): Promise<{ success: boolean; id?: string; error?: string; warning?: string }> {
    console.log('🔄 Starting vendor application submission process...', {
      formId: applicationData.formId,
      eventId: applicationData.eventId,
      vendorId: applicationData.vendorId
    });
    
    try {
      // First check for existing applications by the same vendor for the same event
      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.log('❌ User not authenticated');
        return { success: false, error: 'User not authenticated' };
      }

      console.log('✅ User authenticated:', currentUser.uid);
      
      // Debug: Check user token and authentication status
      try {
        const token = await currentUser.getIdTokenResult();
        console.log('🔍 User token info:', {
          uid: currentUser.uid,
          email: currentUser.email,
          emailVerified: currentUser.emailVerified,
          tokenClaims: token.claims
        });
      } catch (tokenError) {
        console.error('❌ Error getting user token:', tokenError);
      }

      // Check for duplicate applications using multiple strategies
      const duplicateChecks = [
        // Check by vendorId + eventId
        applicationData.vendorId && applicationData.eventId ? 
          query(collection(db, 'vendorApplications'), 
            where('vendorId', '==', applicationData.vendorId),
            where('eventId', '==', applicationData.eventId)) : null,
        
        // Check by user UID + eventId  
        query(collection(db, 'vendorApplications'),
          where('userId', '==', currentUser.uid),
          where('eventId', '==', applicationData.eventId)),
        
        // Check by email + eventId (if email exists in vendor data)
        applicationData.vendorData && typeof applicationData.vendorData === 'object' && 
        'email' in applicationData.vendorData ?
          query(collection(db, 'vendorApplications'),
            where('vendorData.email', '==', (applicationData.vendorData as any).email),
            where('eventId', '==', applicationData.eventId)) : null
      ].filter(Boolean);

      // Execute duplicate checks
      for (const duplicateQuery of duplicateChecks) {
        if (duplicateQuery) {
          const duplicateSnapshot = await getDocs(duplicateQuery);
          if (!duplicateSnapshot.empty) {
            const duplicateData = duplicateSnapshot.docs.map(doc => ({
              id: doc.id,
              eventId: doc.data().eventId,
              status: doc.data().status,
              submittedAt: doc.data().submittedAt
            }));
            console.log('🚫 Duplicate application detected for event:', applicationData.eventId);
            console.log('📋 Existing applications found:', duplicateData);
            return { 
              success: false, 
              error: 'You have already submitted an application for this event. Please check your application history.' 
            };
          }
        }
      }

      // If no duplicates found, proceed with submission
      console.log('✅ No duplicate found, proceeding with application submission');
      
      // Process any file uploads in the vendor data (optional - application can proceed without files if storage fails)
      console.log('🔄 Processing file uploads in vendor data...');
      const basePath = `vendor-documents/${currentUser.uid}/${applicationData.eventId}`;
      
      let processedVendorData = applicationData.vendorData;
      let fileUploadWarning = null;
      
      try {
        console.log('🔍 About to process files via Cloud Function for vendor:', currentUser.uid, 'event:', applicationData.eventId);
        processedVendorData = await processFormDataFilesViaCloudFunction(applicationData.vendorData, currentUser.uid, applicationData.eventId);
        console.log('✅ File processing completed successfully');
      } catch (fileError: any) {
        console.warn('⚠️ File upload failed, but application will continue without files:', fileError);
        
        // Determine the type of storage error
        if (fileError?.message?.includes('Firebase Storage API is not enabled')) {
          fileUploadWarning = 'File uploads are currently unavailable (Storage API not enabled). Your application has been submitted without file attachments.';
        } else if (fileError?.message?.includes('Service storage is not available')) {
          fileUploadWarning = 'File storage service is temporarily unavailable. Your application has been submitted without file attachments.';
        } else {
          fileUploadWarning = 'File upload failed due to a technical issue. Your application has been submitted without file attachments.';
        }
        
        // Clean up any file data from the vendor data to avoid confusion
        const cleanedVendorData = { ...applicationData.vendorData };
        Object.keys(cleanedVendorData).forEach(key => {
          if (Array.isArray(cleanedVendorData[key]) && cleanedVendorData[key].some((item: any) => item instanceof File)) {
            cleanedVendorData[key] = []; // Clear file arrays
          }
        });
        
        processedVendorData = cleanedVendorData;
        console.log('🧹 Cleaned vendor data of file references');
      }
      
      const documentData = {
        ...applicationData,
        vendorData: processedVendorData, // Use the processed data with file URLs
        userId: currentUser.uid, // Ensure userId is always set
        submittedBy: currentUser.uid, // Additional tracking field
        submittedAt: new Date(),
        status: 'pending'
      };
      
      console.log('📋 Document data to be saved:', documentData);
      console.log('🔍 Document data structure check:', {
        hasUserId: !!documentData.userId,
        userIdValue: documentData.userId,
        hasEventId: !!documentData.eventId,
        eventIdValue: documentData.eventId,
        hasFormId: !!documentData.formId,
        formIdValue: documentData.formId,
        hasVendorData: !!documentData.vendorData,
        vendorDataType: typeof documentData.vendorData,
        documentKeys: Object.keys(documentData)
      });
      
      // Test authentication before document creation
      try {
        const testToken = await currentUser.getIdTokenResult(true); // Force refresh
        console.log('🔍 Fresh token check:', {
          uid: testToken.claims.sub,
          email: testToken.claims.email,
          emailVerified: testToken.claims.email_verified,
          authTime: testToken.claims.auth_time,
          issuedAt: testToken.claims.iat,
          expirationTime: testToken.claims.exp,
          hasCustomClaims: Object.keys(testToken.claims).filter(key => !['iss', 'aud', 'auth_time', 'user_id', 'sub', 'iat', 'exp', 'email', 'email_verified', 'firebase'].includes(key)),
          tokenAge: testToken.claims.iat ? Date.now() / 1000 - Number(testToken.claims.iat) : 'unknown'
        });
        
        // Try a simple read operation first to test permissions
        console.log('🧪 Testing read permissions on vendorApplications...');
        const testQuery = query(collection(db, 'vendorApplications'), where('userId', '==', currentUser.uid));
        const testResult = await getDocs(testQuery);
        console.log('✅ Read test successful, found', testResult.size, 'existing applications');
        
      } catch (tokenError) {
        console.error('❌ Token or read permission error:', tokenError);
        return { 
          success: false, 
          error: `Authentication issue: ${tokenError instanceof Error ? tokenError.message : 'Unknown authentication error'}` 
        };
      }
      
      console.log('🚀 Attempting to create document in vendorApplications collection...');
      
      // Get fresh ID token to check claims
      const idTokenResult = await currentUser.getIdTokenResult(true);
      console.log('🎫 Fresh token claims:', idTokenResult.claims);
      
      try {
        console.log(' Creating application document...');
        const docRef = await addDoc(collection(db, 'vendorApplications'), documentData);
        console.log('📝 Application submitted successfully with ID:', docRef.id);
        
        // Send submission confirmation email
        try {
          console.log('📧 Sending submission confirmation email...');
          const { VendorEmailService } = await import('$features/adminDashboard/services/vendorEmailService');
          
          // Extract email from vendor data
          const vendorEmail = processedVendorData?.email || 
                            processedVendorData?.contactEmail || 
                            currentUser.email;
          
          if (vendorEmail) {
            await VendorEmailService.sendSubmissionConfirmationEmail({
              vendorEmail: vendorEmail,
              vendorName: processedVendorData?.businessName || 'Vendor',
              businessName: processedVendorData?.businessName || 'Your Business',
              eventName: 'Event Application', // Will be updated by email service with actual event name
              eventId: applicationData.eventId,
              applicationId: docRef.id,
              contactPerson: processedVendorData?.contactPerson || processedVendorData?.contactName || 'Applicant'
            });
            
            console.log('✅ Submission confirmation email queued successfully');
          } else {
            console.warn('⚠️ No email address found for submission confirmation');
          }
        } catch (emailError) {
          console.error('❌ Failed to send submission confirmation email:', emailError);
          // Don't fail the entire application submission due to email issues
        }
        
        return { 
          success: true, 
          id: docRef.id,
          ...(fileUploadWarning && { warning: fileUploadWarning }) // Include warning only if it exists
        };
        
      } catch (error) {
        console.error('❌ Application submission failed:', error);
        throw error; // Re-throw to be caught by outer catch
      }
    } catch (error) {
      console.error('Error submitting application:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  },
    // Get active forms for events
  async getActiveFormsForEvents(eventIds: string[]): Promise<any[]> {
    try {
      if (eventIds.length === 0) return [];
      
      const q = query(
        collection(db, 'vendorRegistrationForms'),
        where('eventId', 'in', eventIds),
        where('isActive', '==', true)
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      }));
    } catch (error) {
      console.error('Error fetching active forms:', error);
      return [];
    }
  }

  
};