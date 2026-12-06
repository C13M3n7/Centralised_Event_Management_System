// src/features/adminDashboard/services/vendorFormBuilderService.ts
import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc,
  setDoc,
  deleteDoc, 
  getDocs, 
  getDoc,
  query,
  where,
  orderBy 
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import type { VendorRegistrationForm, VendorApplication, FormField, FormFieldType, Section } from '../types/vendorForm';

export interface ServiceResponse<T = string> {
  success: boolean;
  data?: T;
  error?: string;
  id?: string;
}

export const vendorFormBuilderService = {
  // Helper function to ensure only one form is active per event
  async deactivateOtherActiveForms(eventId: string, excludeFormId?: string): Promise<void> {
    try {
      const q = query(
        collection(db, 'vendorRegistrationForms'),
        where('eventId', '==', eventId),
        where('isActive', '==', true)
      );
      
      const snapshot = await getDocs(q);
      const updatePromises: Promise<void>[] = [];
      
      snapshot.docs.forEach(doc => {
        if (excludeFormId && doc.id === excludeFormId) return; // Skip the excluded form
        
        updatePromises.push(
          updateDoc(doc.ref, {
            isActive: false,
            updatedAt: new Date()
          })
        );
      });
      
      await Promise.all(updatePromises);
    } catch (error) {
      console.error('Error deactivating other active forms:', error);
      throw error;
    }
  },

  // Form Template Management
  async createFormTemplate(formData: Omit<VendorRegistrationForm, 'id' | 'createdAt' | 'updatedAt'>): Promise<ServiceResponse> {
    try {
      // If this form is set to active, deactivate other active forms for this event first
      if (formData.isActive) {
        await this.deactivateOtherActiveForms(formData.eventId);
      }
      
      // Add default section if none provided
      const defaultSectionId = crypto.randomUUID();
      const formWithDefaults = {
        ...formData,
        sections: formData.sections?.length ? formData.sections : [{
          id: defaultSectionId,
          title: 'Default Section',
          description: 'Initial section for your form',
          position: 0,
          fields: []
        }],
        defaultSectionId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      
      const docRef = await addDoc(collection(db, 'vendorRegistrationForms'), formWithDefaults);
      return { success: true, id: docRef.id };
    } catch (error) {
      console.error('Error creating form template:', error);
      return { success: false, error: (error as Error).message };
    }
  },

  async updateFormTemplate(formId: string, formData: Partial<VendorRegistrationForm>): Promise<ServiceResponse> {
    try {
      // Get the existing form data first
      const formDoc = await getDoc(doc(db, 'vendorRegistrationForms', formId));
      if (!formDoc.exists()) {
        return { success: false, error: 'Form not found' };
      }
      
      const existingForm = formDoc.data() as VendorRegistrationForm;
      
      // If setting this form to active, deactivate others
      if (formData.isActive === true) {
        await this.deactivateOtherActiveForms(existingForm.eventId, formId);
      }
      
      // Merge the updates with existing data
      const mergedForm = {
        ...existingForm,
        ...formData,
        id: formId, // Preserve the ID
        updatedAt: new Date(),
      };
      
      // Deep sanitize the entire merged object to remove any invalid nested entities
      // from old data that might have been merged in
      const sanitizedForm = JSON.parse(JSON.stringify(mergedForm));
      
      // Use setDoc instead of updateDoc to force complete document replacement
      // This avoids issues with invalid nested entities in old documents
      await setDoc(doc(db, 'vendorRegistrationForms', formId), sanitizedForm);
      
      return { success: true };
    } catch (error) {
      console.error('Error updating form template:', error);
      return { success: false, error: (error as Error).message };
    }
  },

  async getFormsByEvent(eventId: string): Promise<VendorRegistrationForm[]> {
    try {
      const q = query(
        collection(db, 'vendorRegistrationForms'), 
        where('eventId', '==', eventId)
        // Removed orderBy to avoid composite index requirement
      );
      const snapshot = await getDocs(q);
      const forms = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorRegistrationForm));

      // Sort client-side by updatedAt (descending - newest first)
      return forms.sort((a, b) => {
        const aTime = (a.updatedAt as any)?.seconds || 0;
        const bTime = (b.updatedAt as any)?.seconds || 0;
        return bTime - aTime; // Descending order
      });
    } catch (error) {
      console.error('Error fetching forms:', error);
      return [];
    }
  },

  async getActiveForm(eventId: string): Promise<VendorRegistrationForm | null> {
    try {
      console.log('Fetching active form for event:', eventId);
      const q = query(
        collection(db, 'vendorRegistrationForms'), 
        where('eventId', '==', eventId),
        where('isActive', '==', true)
      );
      const snapshot = await getDocs(q);
      if (snapshot.empty) {
        console.log('No active forms found for event:', eventId);
        return null;
      }
      
      // If multiple active forms, sort by updatedAt and return the most recent
      let forms = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorRegistrationForm));
      
      if (forms.length > 1) {
        console.warn(`⚠️ Multiple active forms (${forms.length}) found for event ${eventId}. Using most recent.`);
        // Sort by updatedAt in descending order (most recent first)
        forms = forms.sort((a, b) => {
          const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : 
                       (a.updatedAt as any)?.seconds ? (a.updatedAt as any).seconds * 1000 : 0;
          const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : 
                       (b.updatedAt as any)?.seconds ? (b.updatedAt as any).seconds * 1000 : 0;
          return bTime - aTime;
        });
      }
      
      const form = forms[0] || null;
      console.log('Active form found:', form);
      return form;
    } catch (error) {
      console.error('Error fetching active form:', error);
      return null;
    }
  },

  // Get all active forms for an event (for admin management)
  async getActiveFormsForEvent(eventId: string): Promise<VendorRegistrationForm[]> {
    try {
      const q = query(
        collection(db, 'vendorRegistrationForms'), 
        where('eventId', '==', eventId),
        where('isActive', '==', true)
      );
      const snapshot = await getDocs(q);
      const forms = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorRegistrationForm));
      
      // Sort by updatedAt in descending order (most recent first)
      return forms.sort((a, b) => {
        const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : 
                     (a.updatedAt as any)?.seconds ? (a.updatedAt as any).seconds * 1000 : 0;
        const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : 
                     (b.updatedAt as any)?.seconds ? (b.updatedAt as any).seconds * 1000 : 0;
        return bTime - aTime;
      });
    } catch (error) {
      console.error('Error fetching active forms:', error);
      return [];
    }
  },

  // Deactivate all other forms when activating one (ensure single active form)
  async setFormAsOnlyActive(formId: string, eventId: string): Promise<{ success: boolean; error?: string }> {
    try {
      // First, deactivate all other forms for this event
      const allFormsQuery = query(
        collection(db, 'vendorRegistrationForms'),
        where('eventId', '==', eventId),
        where('isActive', '==', true)
      );
      const allFormsSnapshot = await getDocs(allFormsQuery);
      
      // Deactivate all forms first
      const deactivatePromises = allFormsSnapshot.docs.map(doc => 
        updateDoc(doc.ref, { isActive: false })
      );
      await Promise.all(deactivatePromises);
      
      // Then activate the selected form
      await updateDoc(doc(db, 'vendorRegistrationForms', formId), { 
        isActive: true,
        updatedAt: new Date()
      });
      
      return { success: true };
    } catch (error) {
      console.error('Error setting form as only active:', error);
      return { success: false, error: (error as Error).message };
    }
  },

  async getFormById(formId: string): Promise<VendorRegistrationForm | null> {
    try {
      const docSnap = await getDoc(doc(db, 'vendorRegistrationForms', formId));
      return docSnap.exists() ? { 
        id: docSnap.id, 
        ...docSnap.data() 
      } as VendorRegistrationForm : null;
    } catch (error) {
      console.error('Error fetching form:', error);
      return null;
    }
  },

  async deleteFormTemplate(formId: string) {
    try {
      await deleteDoc(doc(db, 'vendorRegistrationForms', formId));
      return { success: true };
    } catch (error) {
      console.error('Error deleting form template:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  },

  async updateFormStructure(formId: string, sections: Section[]): Promise<ServiceResponse> {
    try {
      await updateDoc(doc(db, 'vendorRegistrationForms', formId), {
        sections,
        updatedAt: new Date(),
      });
      return { success: true };
    } catch (error) {
      console.error('Error updating form structure:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  },

  async configureFieldDefaults(fieldType: FormFieldType): Promise<Partial<FormField>> {
    const defaults: Partial<FormField> = {
      draggable: true,
      configurable: true,
      required: false,
      style: { width: '100%' }
    };

    switch(fieldType) {
      case 'section':
        return { ...defaults, label: 'New Section', description: '' };
      case 'text':
        return { ...defaults, placeholder: 'Enter text...' };
      case 'email':
        return { ...defaults, placeholder: 'example@domain.com' };
      case 'select':
        return { ...defaults, options: ['Option 1', 'Option 2'] };
      default:
        return defaults;
    }
  },

  // Vendor Applications Management
  async submitVendorApplication(applicationData: Omit<VendorApplication, 'id'>) {
    try {
      const docRef = await addDoc(collection(db, 'vendorApplications'), {
        ...applicationData,
        submittedAt: new Date(),
      });
      return { success: true, id: docRef.id };
    } catch (error) {
      console.error('Error submitting application:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  },

  async getVendorApplications(formId: string): Promise<VendorApplication[]> {
    try {
      const q = query(
        collection(db, 'vendorApplications'), 
        where('formId', '==', formId)
        // Removed orderBy to avoid composite index requirement
      );
      const snapshot = await getDocs(q);
      const applications = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorApplication));

      // Sort client-side by submittedAt (descending - newest first)
      return applications.sort((a, b) => {
        const aTime = (a.submittedAt as any)?.seconds || 0;
        const bTime = (b.submittedAt as any)?.seconds || 0;
        return bTime - aTime; // Descending order
      });
    } catch (error) {
      console.error('Error fetching applications:', error);
      return [];
    }
  },

  /**
   * Update application status with email tracking integration
   * This method is primarily for programmatic status updates and promotion logic
   * Email sending should be handled separately via VendorEmailService
   */
  async updateApplicationStatus(
    applicationId: string, 
    status: VendorApplication['status'], 
    notes?: string,
    reason?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const updateData: any = {
        status,
        reviewedAt: new Date(),
        reviewedBy: 'admin',
        updatedAt: new Date().toISOString()
      };
      
      // Handle status-specific fields
      if (status === 'rejected') {
        updateData.rejectionReason = reason || notes || 'No reason provided';
      } else if (status === 'suspended') {
        updateData.suspensionReason = reason || notes || 'No reason provided';
        updateData.suspendedAt = new Date();
      }
      
      // Only add notes if it's not undefined
      if (notes !== undefined) {
        updateData.notes = notes;
      }
      
      // Get the application data first for vendor promotion logic
      const applicationDoc = await getDoc(doc(db, 'vendorApplications', applicationId));
      if (!applicationDoc.exists()) {
        throw new Error('Application not found');
      }
      
      const applicationData = applicationDoc.data() as VendorApplication;
      
      // Update application status
      await updateDoc(doc(db, 'vendorApplications', applicationId), updateData);
      
      // If approved, promote user to vendor and create vendor profile
      if (status === 'approved' && applicationData.userId && applicationData.eventId) {
        console.log(`🎉 Promoting user ${applicationData.userId} to vendor for application ${applicationId}`);
        
        try {
          // Import the unified vendor service
          const { unifiedVendorService } = await import('$features/shared/services/unifiedVendorService');
          
          // Check if this user is already a vendor
          const existingVendorInfo = await unifiedVendorService.getVendorInfo(applicationData.userId);
          
          if (existingVendorInfo) {
            // User is already a vendor, just add them to this event
            console.log(`📋 User ${applicationData.userId} is already a vendor, adding to event ${applicationData.eventId}`);
            await unifiedVendorService.addVendorToEvent(applicationData.userId, applicationData.eventId, applicationId);
            
            // Check if they were previously suspended for this event and reactivate
            await unifiedVendorService.reactivateVendorForEvent(applicationData.userId, applicationData.eventId, applicationId);
          } else {
            // Check if user was previously suspended (has vendor status but not active)
            const userRef = await import('firebase/firestore').then(({ doc, getDoc }) => 
              getDoc(doc(db, 'users', applicationData.userId))
            );
            const userData = userRef.exists() ? userRef.data() : null;
            
            if (userData?.vendorStatus === 'suspended') {
              // User was previously suspended, restore their vendor status
              console.log(`🔄 Restoring previously suspended vendor ${applicationData.userId}`);
              await unifiedVendorService.promoteUserToVendor(applicationId, applicationData);
              await unifiedVendorService.reactivateVendorForEvent(applicationData.userId, applicationData.eventId, applicationId);
            } else {
              // First-time vendor promotion - create complete vendor profile
              console.log(`🆕 First-time vendor promotion for user ${applicationData.userId}`);
              await unifiedVendorService.promoteUserToVendor(applicationId, applicationData);
            }
          }
          
        } catch (promotionError) {
          console.error('Error during vendor promotion:', promotionError);
          // Don't fail the entire operation, but log the error
          console.warn('Application was approved but vendor promotion failed. Manual intervention may be required.');
        }
      }
      
      // If suspended, handle vendor account suspension and role reversion
      if (status === 'suspended' && applicationData.userId) {
        console.log(`🚫 Suspending vendor access for user ${applicationData.userId}`);
        
        try {
          // Import the unified vendor service for suspension handling
          const { unifiedVendorService } = await import('$features/shared/services/unifiedVendorService');
          
          // Revert user role from 'vendor' back to 'vendor-applicant'
          await unifiedVendorService.suspendVendorAccess(applicationData.userId, applicationId, updateData.suspensionReason);
          
          console.log(`✅ User ${applicationData.userId} role reverted to vendor-applicant due to suspension`);
        } catch (suspensionError) {
          console.error('Error during vendor suspension:', suspensionError);
          console.warn('Application was suspended but vendor access revocation failed. Manual intervention may be required.');
        }
      }
      
      // If rejected, also handle role reversion if user was previously a vendor
      if (status === 'rejected' && applicationData.userId) {
        console.log(`❌ Processing rejection for user ${applicationData.userId}`);
        
        try {
          // Import the unified vendor service for rejection handling
          const { unifiedVendorService } = await import('$features/shared/services/unifiedVendorService');
          
          // Check if user has other approved applications - if not, revert role
          const userApplications = await unifiedVendorService.getUserApplications(applicationData.userId);
          const hasOtherApprovedApps = userApplications.some((app: any) => app.id !== applicationId && app.status === 'approved');
          
          if (!hasOtherApprovedApps) {
            await unifiedVendorService.revertVendorToApplicant(applicationData.userId, applicationId, updateData.rejectionReason);
            console.log(`✅ User ${applicationData.userId} role reverted to vendor-applicant due to rejection (no other approved applications)`);
          }
        } catch (rejectionError) {
          console.error('Error during vendor rejection handling:', rejectionError);
          console.warn('Application was rejected but vendor access handling failed. Manual intervention may be required.');
        }
      }
      
      console.log(`✅ Application ${applicationId} status updated to ${status}`);
      return { 
        success: true,
        message: status === 'approved' ? 
          'Application approved and user promoted to vendor successfully' : 
          status === 'suspended' ?
          'Vendor has been suspended successfully' :
          `Application ${status} successfully`
      };
    } catch (error) {
      console.error('Error updating application status:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  },

  // Get vendor application statistics for admin dashboard
  async getVendorApplicationStats(): Promise<{
    totalApplications: number;
    pendingApplications: number;
    approvedApplications: number;
    rejectedApplications: number;
    suspendedApplications: number;
    totalVendors: number;
    recentApplications: VendorApplication[];
  }> {
    try {
      const applicationsRef = collection(db, 'vendorApplications');
      
      // Get all applications
      const allAppsSnapshot = await getDocs(applicationsRef);
      const allApplications = allAppsSnapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorApplication));
      
      // Calculate unique vendors by email
      const uniqueVendorEmails = new Set(
        allApplications
          .filter(app => app.vendorData?.email)
          .map(app => app.vendorData.email)
      );
      
      // Calculate statistics
      const stats = {
        totalApplications: allApplications.length,
        pendingApplications: allApplications.filter(app => app.status === 'pending').length,
        approvedApplications: allApplications.filter(app => app.status === 'approved').length,
        rejectedApplications: allApplications.filter(app => app.status === 'rejected').length,
        suspendedApplications: allApplications.filter(app => app.status === 'suspended').length,
        totalVendors: uniqueVendorEmails.size,
        recentApplications: allApplications
          .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
          .slice(0, 10) // Last 10 applications
      };
      
      return stats;
    } catch (error) {
      console.error('Error fetching vendor application stats:', error);
      return {
        totalApplications: 0,
        pendingApplications: 0,
        approvedApplications: 0,
        rejectedApplications: 0,
        suspendedApplications: 0,
        totalVendors: 0,
        recentApplications: []
      };
    }
  },

  // Get all applications for admin management
  async getAllApplications(): Promise<VendorApplication[]> {
    try {
      const applicationsRef = collection(db, 'vendorApplications');
      const snapshot = await getDocs(applicationsRef);
      const applications = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorApplication));

      // For approved applications, merge with vendor collection data
      const enrichedApplications = await Promise.all(applications.map(async (application) => {
        if (application.status === 'approved' && application.userId) {
          try {
            // Fetch vendor data from vendors collection
            const vendorDoc = await getDoc(doc(db, 'vendors', application.userId));
            if (vendorDoc.exists()) {
              const vendorData = vendorDoc.data();
              
              // Merge vendor collection data into application vendorData
              // Vendor collection data takes precedence for approved vendors
              application.vendorData = {
                ...application.vendorData,
                // Override with vendor collection data
                businessName: vendorData.businessName || application.vendorData?.businessName,
                contactName: vendorData.contactName || application.vendorData?.contactName,
                contactEmail: vendorData.contactEmail || application.vendorData?.contactEmail || application.vendorData?.email,
                contactPhone: vendorData.contactPhone || vendorData.phone || application.vendorData?.contactPhone || application.vendorData?.phone,
                phone: vendorData.phone || vendorData.contactPhone || application.vendorData?.phone || application.vendorData?.contactPhone,
                businessType: vendorData.businessType !== 'Not specified' ? vendorData.businessType : (application.vendorData?.question3 || application.vendorData?.businessType),
                description: vendorData.description || application.vendorData?.description,
                website: vendorData.website || application.vendorData?.website
              };
              
              console.log(`✅ Enriched approved vendor data for ${vendorData.businessName}:`, {
                phone: application.vendorData.phone,
                contactPhone: application.vendorData.contactPhone,
                businessType: application.vendorData.businessType
              });
            }
          } catch (error) {
            console.warn(`Failed to fetch vendor data for approved application ${application.id}:`, error);
          }
        }
        return application;
      }));

      // Sort by submission date (newest first)
      return enrichedApplications.sort((a, b) => {
        const aTime = (a.submittedAt as any)?.seconds || 0;
        const bTime = (b.submittedAt as any)?.seconds || 0;
        return bTime - aTime; // Descending order
      });
    } catch (error) {
      console.error('Error fetching all applications:', error);
      return [];
    }
  },

  // Get applications by event for management
  async getApplicationsByEvent(eventId: string): Promise<VendorApplication[]> {
    try {
      const q = query(
        collection(db, 'vendorApplications'),
        where('eventId', '==', eventId)
        // Removed orderBy to avoid composite index requirement
      );
      const snapshot = await getDocs(q);
      const applications = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as VendorApplication));

      // For approved applications, merge with vendor collection data
      const enrichedApplications = await Promise.all(applications.map(async (application) => {
        if (application.status === 'approved' && application.userId) {
          try {
            // Fetch vendor data from vendors collection
            const vendorDoc = await getDoc(doc(db, 'vendors', application.userId));
            if (vendorDoc.exists()) {
              const vendorData = vendorDoc.data();
              
              // Merge vendor collection data into application vendorData
              // Vendor collection data takes precedence for approved vendors
              application.vendorData = {
                ...application.vendorData,
                // Override with vendor collection data
                businessName: vendorData.businessName || application.vendorData?.businessName,
                contactName: vendorData.contactName || application.vendorData?.contactName,
                contactEmail: vendorData.contactEmail || application.vendorData?.contactEmail || application.vendorData?.email,
                contactPhone: vendorData.contactPhone || vendorData.phone || application.vendorData?.contactPhone || application.vendorData?.phone,
                phone: vendorData.phone || vendorData.contactPhone || application.vendorData?.phone || application.vendorData?.contactPhone,
                businessType: vendorData.businessType !== 'Not specified' ? vendorData.businessType : (application.vendorData?.question3 || application.vendorData?.businessType),
                description: vendorData.description || application.vendorData?.description,
                website: vendorData.website || application.vendorData?.website
              };
              
              console.log(`✅ Enriched approved vendor data for ${vendorData.businessName}:`, {
                phone: application.vendorData.phone,
                contactPhone: application.vendorData.contactPhone,
                businessType: application.vendorData.businessType
              });
            }
          } catch (error) {
            console.warn(`Failed to fetch vendor data for approved application ${application.id}:`, error);
          }
        }
        return application;
      }));

      // Sort client-side by submittedAt (descending - newest first)
      return enrichedApplications.sort((a, b) => {
        const aTime = (a.submittedAt as any)?.seconds || 0;
        const bTime = (b.submittedAt as any)?.seconds || 0;
        return bTime - aTime; // Descending order
      });
    } catch (error) {
      console.error('Error fetching applications by event:', error);
      return [];
    }
  }
};
