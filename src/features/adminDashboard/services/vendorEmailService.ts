// src/features/adminDashboard/services/vendorEmailService.ts
import { db } from '$lib/firebase';
import { doc, setDoc, getDoc, updateDoc, addDoc, collection } from 'firebase/firestore';
import type { FirestoreError } from 'firebase/firestore';

export interface VendorEmailData {
  vendorEmail: string;
  vendorName: string;
  businessName: string;
  eventName: string;
  eventId: string;
  applicationId: string;
  adminNotes?: string;
  contactPerson?: string;
}

export interface EmailStatusResult {
  success: boolean;
  emailId?: string;
  error?: string;
}

export class VendorEmailService {
  private static readonly DEFAULT_FROM = {
    email: 'no-reply@cityservicesevent.com',
    name: 'City Services Event'
  };

  private static readonly CITY_SERVICES_LOGO = 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2';

  /**
   * Send vendor application submission confirmation email
   */
  static async sendSubmissionConfirmationEmail(emailData: VendorEmailData): Promise<EmailStatusResult> {
    const startTime = Date.now();
    try {
      this.validateEmailData(emailData);
      
      // Fetch actual event name from database if not provided or placeholder
      let actualEventName = emailData.eventName;
      if (!actualEventName || actualEventName === 'Event Application') {
        try {
          const eventDoc = await getDoc(doc(db, 'events', emailData.eventId));
          if (eventDoc.exists()) {
            actualEventName = eventDoc.data().name || eventDoc.data().title || 'Event';
          }
        } catch (eventError) {
          console.warn('⚠️ Could not fetch event name, using fallback');
          actualEventName = 'Event';
        }
      }
      
      // Update email data with actual event name for templates
      const updatedEmailData = { ...emailData, eventName: actualEventName };
      
      const emailDoc = {
        to: [{ 
          email: emailData.vendorEmail, 
          name: emailData.contactPerson || emailData.vendorName 
        }],
        from: this.DEFAULT_FROM,
        subject: `✅ Application Received - ${actualEventName}`,
        html: this.generateSubmissionConfirmationEmailHtml(updatedEmailData),
        text: this.generateSubmissionConfirmationEmailText(updatedEmailData),
        tags: ['vendor-submission', 'vendor-notification'],
        metadata: {
          type: 'vendor-submission-confirmation',
          timestamp: new Date().toISOString(),
          applicationId: emailData.applicationId,
          eventId: emailData.eventId,
          vendorEmail: emailData.vendorEmail,
          vendorName: emailData.vendorName,
          businessName: emailData.businessName,
          eventName: actualEventName
        }
      };

      const docRef = await addDoc(collection(db, 'emails'), emailDoc);
      console.log(`📧 Submission confirmation email queued: ${docRef.id} (${Date.now() - startTime}ms)`);
      
      // Update application with submission email status
      await this.updateApplicationEmailStatus(emailData.applicationId, 'submission_confirmation', docRef.id);
      
      return { 
        success: true, 
        emailId: docRef.id 
      };
    } catch (error: unknown) {
      console.error('❌ Failed to send submission confirmation email:', error);
      throw this.handleEmailError(error);
    }
  }

  /**
   * Send vendor application approval email
   */
  static async sendApprovalEmail(emailData: VendorEmailData): Promise<EmailStatusResult> {
    const startTime = Date.now();
    try {
      console.log('[VendorEmailService] Sending approval email to:', emailData.vendorEmail);
      
      this.validateEmailData(emailData);
      
      const emailRef = doc(db, 'emails', `vendor_approval_${Date.now()}_${emailData.applicationId}`);
      const emailDoc = {
        to: [{ 
          email: emailData.vendorEmail, 
          name: emailData.contactPerson || emailData.vendorName 
        }],
        from: VendorEmailService.DEFAULT_FROM,
        subject: `🎉 Application Approved - Welcome to ${emailData.eventName}!`,
        html: this.generateApprovalEmailHtml(emailData),
        text: this.generateApprovalEmailText(emailData),
        tags: ['vendor-approval', 'vendor-notification'],
        metadata: {
          type: 'vendor-approval',
          timestamp: new Date().toISOString(),
          applicationId: emailData.applicationId,
          eventId: emailData.eventId,
          vendorEmail: emailData.vendorEmail
        }
      };
      
      await setDoc(emailRef, emailDoc);
      
      // Update application with email sent status
      await this.updateApplicationEmailStatus(emailData.applicationId, 'approval', emailRef.id);
      
      console.log(`[VendorEmailService] Approval email sent successfully in ${Date.now() - startTime}ms`);
      return { success: true, emailId: emailRef.id };
    } catch (error: unknown) {
      console.error(`[VendorEmailService] Approval email failed after ${Date.now() - startTime}ms`, error);
      return { success: false, error: this.handleEmailError(error).message };
    }
  }

  /**
   * Send vendor application rejection email
   */
  static async sendRejectionEmail(emailData: VendorEmailData): Promise<EmailStatusResult> {
    const startTime = Date.now();
    try {
      console.log('[VendorEmailService] Sending rejection email to:', emailData.vendorEmail);
      
      this.validateEmailData(emailData);
      
      const emailRef = doc(db, 'emails', `vendor_rejection_${Date.now()}_${emailData.applicationId}`);
      const emailDoc = {
        to: [{ 
          email: emailData.vendorEmail, 
          name: emailData.contactPerson || emailData.vendorName 
        }],
        from: VendorEmailService.DEFAULT_FROM,
        subject: `Application Update - ${emailData.eventName}`,
        html: this.generateRejectionEmailHtml(emailData),
        text: this.generateRejectionEmailText(emailData),
        tags: ['vendor-rejection', 'vendor-notification'],
        metadata: {
          type: 'vendor-rejection',
          timestamp: new Date().toISOString(),
          applicationId: emailData.applicationId,
          eventId: emailData.eventId,
          vendorEmail: emailData.vendorEmail
        }
      };
      
      await setDoc(emailRef, emailDoc);
      
      // Update application with email sent status
      await this.updateApplicationEmailStatus(emailData.applicationId, 'rejection', emailRef.id);
      
      console.log(`[VendorEmailService] Rejection email sent successfully in ${Date.now() - startTime}ms`);
      return { success: true, emailId: emailRef.id };
    } catch (error: unknown) {
      console.error(`[VendorEmailService] Rejection email failed after ${Date.now() - startTime}ms`, error);
      return { success: false, error: this.handleEmailError(error).message };
    }
  }

  /**
   * Send vendor suspension email
   */
  static async sendSuspensionEmail(emailData: VendorEmailData): Promise<EmailStatusResult> {
    const startTime = Date.now();
    try {
      console.log('[VendorEmailService] Sending suspension email to:', emailData.vendorEmail);
      console.log('[VendorEmailService] Email data:', emailData);
      
      this.validateEmailData(emailData);
      
      const emailRef = doc(db, 'emails', `vendor_suspension_${Date.now()}_${emailData.applicationId}`);
      const emailDoc = {
        to: [{ 
          email: emailData.vendorEmail, 
          name: emailData.contactPerson || emailData.vendorName 
        }],
        from: VendorEmailService.DEFAULT_FROM,
        subject: `Important: Account Status Update - ${emailData.eventName}`,
        html: this.generateSuspensionEmailHtml(emailData),
        text: this.generateSuspensionEmailText(emailData),
        tags: ['vendor-suspension', 'vendor-notification'],
        metadata: {
          type: 'vendor-suspension',
          timestamp: new Date().toISOString(),
          applicationId: emailData.applicationId,
          eventId: emailData.eventId,
          vendorEmail: emailData.vendorEmail
        }
      };
      
      console.log('[VendorEmailService] Writing suspension email document to Firestore:', emailRef.id);
      await setDoc(emailRef, emailDoc);
      
      // Update application with email sent status
      console.log('[VendorEmailService] Updating application email status...');
      await this.updateApplicationEmailStatus(emailData.applicationId, 'suspension', emailRef.id);
      
      console.log(`[VendorEmailService] Suspension email sent successfully in ${Date.now() - startTime}ms`);
      return { success: true, emailId: emailRef.id };
    } catch (error: unknown) {
      console.error(`[VendorEmailService] Suspension email failed after ${Date.now() - startTime}ms`, error);
      console.error('[VendorEmailService] Error details:', error);
      return { success: false, error: this.handleEmailError(error).message };
    }
  }

  /**
   * Check if email has been sent for a specific application and type
   */
  static async checkEmailStatus(applicationId: string, emailType: 'approval' | 'rejection' | 'suspension' | 'submission_confirmation'): Promise<{
    sent: boolean;
    emailId?: string;
    timestamp?: string;
  }> {
    try {
      const applicationDoc = await getDoc(doc(db, 'vendorApplications', applicationId));
      if (!applicationDoc.exists()) {
        return { sent: false };
      }
      
      const data = applicationDoc.data();
      const emailStatus = data.emailStatus?.[emailType];
      
      if (emailStatus) {
        return {
          sent: true,
          emailId: emailStatus.emailId,
          timestamp: emailStatus.timestamp
        };
      }
      
      return { sent: false };
    } catch (error) {
      console.error('Error checking email status:', error);
      return { sent: false };
    }
  }

  /**
   * Update application with email sent status
   */
  private static async updateApplicationEmailStatus(
    applicationId: string, 
    emailType: 'approval' | 'rejection' | 'suspension' | 'submission_confirmation',
    emailId: string
  ): Promise<void> {
    try {
      const updatePath = `emailStatus.${emailType}`;
      await updateDoc(doc(db, 'vendorApplications', applicationId), {
        [updatePath]: {
          sent: true,
          emailId,
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      console.error('Error updating application email status:', error);
      // Don't throw here as email was sent successfully
    }
  }

  /**
   * Validate email data
   */
  private static validateEmailData(emailData: VendorEmailData): void {
    if (!emailData.vendorEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailData.vendorEmail)) {
      throw new Error('Invalid vendor email address');
    }
    if (!emailData.vendorName) {
      throw new Error('Vendor name is required');
    }
    if (!emailData.businessName) {
      throw new Error('Business name is required');
    }
    if (!emailData.eventName) {
      throw new Error('Event name is required');
    }
    if (!emailData.applicationId) {
      throw new Error('Application ID is required');
    }
  }

  /**
   * Handle email errors
   */
  private static handleEmailError(error: unknown): Error {
    if (error instanceof Error) {
      if ('code' in error) {
        const firebaseError = error as FirestoreError;
        switch (firebaseError.code) {
          case 'permission-denied':
            return new Error('Email sending is currently restricted');
          case 'unavailable':
            return new Error('Email service is temporarily unavailable');
        }
      }
      return error;
    }
    return new Error('Failed to send vendor notification email. Please try again.');
  }

  /**
   * Generate approval email HTML template
   */
  private static generateApprovalEmailHtml(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
      <!-- Header with Logo -->
      <div style="text-align: center; border-bottom: 2px solid #16a34a; padding-bottom: 20px; margin-bottom: 24px;">
        <div style="width: 80px; height: 80px; border-radius: 50%; overflow: hidden; margin: 0 auto 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
          <img src="${VendorEmailService.CITY_SERVICES_LOGO}" alt="City Services Event" style="width: 100%; height: 100%; object-fit: cover;" />
        </div>
        <h1 style="color: #16a34a; margin: 0; font-size: 28px;">🎉 Application Approved!</h1>
        <p style="margin: 8px 0; font-size: 16px; color: #6b7280;">Welcome to ${emailData.eventName}</p>
      </div>

      <div style="margin-bottom: 24px;">
        <p style="font-size: 16px; color: #374151;">Dear <strong>${contactName}</strong>,</p>
        
        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          Congratulations! We're excited to inform you that your vendor application for <strong>${emailData.businessName}</strong> 
          has been <span style="color: #16a34a; font-weight: bold;">APPROVED</span> for ${emailData.eventName}.
        </p>
        
        <div style="background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 4px solid #16a34a;">
          <h3 style="color: #16a34a; margin-top: 0; font-size: 18px;">🚀 What's Next?</h3>
          <ul style="color: #374151; line-height: 1.8; padding-left: 20px;">
            <li><strong>Access Your Vendor Dashboard:</strong> Log in to manage your products, orders, and event details</li>
            <li><strong>Set Up Your Booth:</strong> Upload your menu/catalog and configure your offerings</li>
            <li><strong>Event Preparation:</strong> Review event guidelines and vendor requirements</li>
            <li><strong>Go Live:</strong> Start receiving orders and engaging with customers!</li>
          </ul>
        </div>

        ${emailData.adminNotes ? `
        <div style="background-color: #f9fafb; padding: 16px; border-radius: 8px; border-left: 4px solid #3b82f6; margin: 20px 0;">
          <h4 style="color: #1f2937; margin-top: 0; font-size: 14px; font-weight: 600;">📝 Additional Notes from Our Team:</h4>
          <p style="color: #4b5563; margin-bottom: 0; font-size: 14px; font-style: italic;">"${emailData.adminNotes}"</p>
        </div>
        ` : ''}

        <div style="background-color: #fffbeb; padding: 16px; border-radius: 8px; border: 1px solid #f59e0b; margin: 20px 0;">
          <h4 style="color: #92400e; margin-top: 0; font-size: 14px;">⚡ Quick Reminder</h4>
          <p style="color: #92400e; margin-bottom: 0; font-size: 14px;">
            Please ensure your vendor account setup is completed before the event begins. 
            Our team is here to help if you need any assistance!
          </p>
        </div>
      </div>

      <!-- Action Button -->
      <div style="text-align: center; margin: 32px 0;">
        <a href="https://www.cityservicesevent.com/auth/login" 
           style="display: inline-block; background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); color: white; padding: 16px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(22, 163, 74, 0.3);">
          🏪 Access Vendor Dashboard
        </a>
      </div>

      <!-- Contact Information -->
      <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 24px 0; text-align: center;">
        <h4 style="color: #1f2937; margin-top: 0;">Need Help Getting Started?</h4>
        <p style="color: #6b7280; margin: 8px 0;">Our vendor support team is ready to assist you!</p>
        <p style="color: #6b7280; margin: 0;">
          📧 <a href="mailto:vendor-support@cityservicesevent.com" style="color: #3b82f6;">vendor-support@cityservicesevent.com</a> | 
          📞 <a href="tel:+60123456789" style="color: #3b82f6;">+60 12-345 6789</a>
        </p>
      </div>

      <!-- Footer -->
      <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; text-align: center; color: #6b7280; font-size: 12px; margin-top: 32px;">
        <p style="margin: 0;">
          Thank you for partnering with City Services Event! Together, we'll create an amazing experience for all attendees.
        </p>
        <p style="margin: 8px 0 0 0;">
          © ${new Date().getFullYear()} City Services Event. All rights reserved. | 
          <a href="http://www.cityservicesevent.com" style="color: #3b82f6;">www.cityservicesevent.com</a>
        </p>
      </div>
    </div>
    `;
  }

  /**
   * Generate rejection email HTML template
   */
  private static generateRejectionEmailHtml(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
      <!-- Header with Logo -->
      <div style="text-align: center; border-bottom: 2px solid #ef4444; padding-bottom: 20px; margin-bottom: 24px;">
        <div style="width: 80px; height: 80px; border-radius: 50%; overflow: hidden; margin: 0 auto 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
          <img src="${VendorEmailService.CITY_SERVICES_LOGO}" alt="City Services Event" style="width: 100%; height: 100%; object-fit: cover;" />
        </div>
        <h1 style="color: #ef4444; margin: 0; font-size: 28px;">Application Update</h1>
        <p style="margin: 8px 0; font-size: 16px; color: #6b7280;">Regarding ${emailData.eventName}</p>
      </div>

      <div style="margin-bottom: 24px;">
        <p style="font-size: 16px; color: #374151;">Dear <strong>${contactName}</strong>,</p>
        
        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          Thank you for your interest in participating as a vendor at ${emailData.eventName} with <strong>${emailData.businessName}</strong>.
        </p>
        
        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          After careful consideration, we regret to inform you that we are unable to approve your application at this time.
        </p>

        ${emailData.adminNotes ? `
        <div style="background-color: #fef2f2; padding: 16px; border-radius: 8px; border-left: 4px solid #ef4444; margin: 20px 0;">
          <h4 style="color: #991b1b; margin-top: 0; font-size: 14px; font-weight: 600;">📝 Feedback from Our Team:</h4>
          <p style="color: #7f1d1d; margin-bottom: 0; font-size: 14px; font-style: italic;">"${emailData.adminNotes}"</p>
        </div>
        ` : ''}

        <div style="background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 4px solid #3b82f6;">
          <h3 style="color: #1e40af; margin-top: 0; font-size: 18px;">💡 Future Opportunities</h3>
          <ul style="color: #374151; line-height: 1.8; padding-left: 20px;">
            <li><strong>Stay Updated:</strong> Follow us for announcements about future events</li>
            <li><strong>Improve & Reapply:</strong> Consider the feedback and apply for upcoming events</li>
            <li><strong>Connect With Us:</strong> Join our vendor community for tips and updates</li>
            <li><strong>Other Events:</strong> Explore other City Services events that might be a better fit</li>
          </ul>
        </div>

        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          While we cannot accommodate your application for this particular event, we encourage you to stay connected 
          with us for future opportunities that may be a better match for your business.
        </p>
      </div>

      <!-- Action Button -->
      <div style="text-align: center; margin: 32px 0;">
        <a href="http://www.cityservicesevent.com/events" 
           style="display: inline-block; background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; padding: 16px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);">
          🌟 Explore Other Events
        </a>
      </div>

      <!-- Contact Information -->
      <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 24px 0; text-align: center;">
        <h4 style="color: #1f2937; margin-top: 0;">Questions or Need Clarification?</h4>
        <p style="color: #6b7280; margin: 8px 0;">Our team is here to help and provide guidance for future applications.</p>
        <p style="color: #6b7280; margin: 0;">
          📧 <a href="mailto:vendor-support@cityservicesevent.com" style="color: #3b82f6;">vendor-support@cityservicesevent.com</a> | 
          📞 <a href="tel:+60123456789" style="color: #3b82f6;">+60 12-345 6789</a>
        </p>
      </div>

      <!-- Footer -->
      <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; text-align: center; color: #6b7280; font-size: 12px; margin-top: 32px;">
        <p style="margin: 0;">
          Thank you for your interest in City Services Event. We appreciate your understanding and look forward to potential future collaborations.
        </p>
        <p style="margin: 8px 0 0 0;">
          © ${new Date().getFullYear()} City Services Event. All rights reserved. | 
          <a href="http://www.cityservicesevent.com" style="color: #3b82f6;">www.cityservicesevent.com</a>
        </p>
      </div>
    </div>
    `;
  }

  /**
   * Generate suspension email HTML template
   */
  private static generateSuspensionEmailHtml(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
      <!-- Header with Logo -->
      <div style="text-align: center; border-bottom: 2px solid #f59e0b; padding-bottom: 20px; margin-bottom: 24px;">
        <div style="width: 80px; height: 80px; border-radius: 50%; overflow: hidden; margin: 0 auto 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
          <img src="${VendorEmailService.CITY_SERVICES_LOGO}" alt="City Services Event" style="width: 100%; height: 100%; object-fit: cover;" />
        </div>
        <h1 style="color: #f59e0b; margin: 0; font-size: 28px;">⚠️ Account Status Update</h1>
        <p style="margin: 8px 0; font-size: 16px; color: #6b7280;">Important Notice for ${emailData.eventName}</p>
      </div>

      <div style="margin-bottom: 24px;">
        <p style="font-size: 16px; color: #374151;">Dear <strong>${contactName}</strong>,</p>
        
        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          We are writing to inform you that your vendor account for <strong>${emailData.businessName}</strong> 
          has been temporarily suspended for ${emailData.eventName}.
        </p>

        <div style="background-color: #fef3c7; padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 4px solid #f59e0b;">
          <h3 style="color: #92400e; margin-top: 0; font-size: 18px;">🚫 Suspension Details</h3>
          <p style="color: #92400e; line-height: 1.6; margin-bottom: 8px;">
            <strong>Status:</strong> Temporarily Suspended<br>
            <strong>Effective Date:</strong> ${new Date().toLocaleDateString()}<br>
            <strong>Event:</strong> ${emailData.eventName}
          </p>
        </div>

        ${emailData.adminNotes ? `
        <div style="background-color: #fef2f2; padding: 16px; border-radius: 8px; border-left: 4px solid #ef4444; margin: 20px 0;">
          <h4 style="color: #991b1b; margin-top: 0; font-size: 14px; font-weight: 600;">📝 Reason for Suspension:</h4>
          <p style="color: #7f1d1d; margin-bottom: 0; font-size: 14px; font-style: italic;">"${emailData.adminNotes}"</p>
        </div>
        ` : ''}

        <div style="background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 4px solid #3b82f6;">
          <h3 style="color: #1e40af; margin-top: 0; font-size: 18px;">🔄 Next Steps</h3>
          <ul style="color: #374151; line-height: 1.8; padding-left: 20px;">
            <li><strong>Contact Support:</strong> Reach out to our team to discuss the suspension</li>
            <li><strong>Provide Information:</strong> Submit any requested documentation or clarifications</li>
            <li><strong>Address Concerns:</strong> Work with us to resolve any issues</li>
            <li><strong>Reinstatement:</strong> Once resolved, your account can be reactivated</li>
          </ul>
        </div>

        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          <strong>Important:</strong> During this suspension period, you will not be able to receive new orders or 
          access certain vendor features. However, you can still contact our support team to resolve this matter.
        </p>

        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          We value our vendor partnership and want to work together to address any concerns. 
          Please contact us as soon as possible to begin the resolution process.
        </p>
      </div>

      <!-- Action Button -->
      <div style="text-align: center; margin: 32px 0;">
        <a href="mailto:vendor-support@cityservicesevent.com?subject=Account%20Suspension%20-%20${encodeURIComponent(emailData.businessName)}" 
           style="display: inline-block; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: white; padding: 16px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(245, 158, 11, 0.3);">
          📞 Contact Support Now
        </a>
      </div>

      <!-- Contact Information -->
      <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 24px 0; text-align: center;">
        <h4 style="color: #1f2937; margin-top: 0;">Urgent Support Contact</h4>
        <p style="color: #6b7280; margin: 8px 0;">Our vendor support team is standing by to assist you.</p>
        <p style="color: #6b7280; margin: 0;">
          📧 <a href="mailto:vendor-support@cityservicesevent.com" style="color: #3b82f6;">vendor-support@cityservicesevent.com</a> | 
          📞 <a href="tel:+60123456789" style="color: #3b82f6;">+60 12-345 6789</a><br>
          💬 <strong>Live Chat:</strong> Available 9 AM - 6 PM (Mon-Fri)
        </p>
      </div>

      <!-- Footer -->
      <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; text-align: center; color: #6b7280; font-size: 12px; margin-top: 32px;">
        <p style="margin: 0;">
          City Services Event is committed to maintaining a positive experience for all participants. 
          We appreciate your understanding and cooperation.
        </p>
        <p style="margin: 8px 0 0 0;">
          © ${new Date().getFullYear()} City Services Event. All rights reserved. | 
          <a href="http://www.cityservicesevent.com" style="color: #3b82f6;">www.cityservicesevent.com</a>
        </p>
      </div>
    </div>
    `;
  }

  /**
   * Generate plain text email templates
   */
  private static generateApprovalEmailText(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `🎉 APPLICATION APPROVED - WELCOME TO ${emailData.eventName.toUpperCase()}!

Dear ${contactName},

Congratulations! Your vendor application for ${emailData.businessName} has been APPROVED for ${emailData.eventName}.

WHAT'S NEXT:
• Access Your Vendor Dashboard: Log in to manage your products and orders
• Set Up Your Booth: Upload your menu/catalog and configure offerings
• Event Preparation: Review event guidelines and vendor requirements
• Go Live: Start receiving orders and engaging with customers!

${emailData.adminNotes ? `NOTES FROM OUR TEAM:\n"${emailData.adminNotes}"\n\n` : ''}QUICK REMINDER:
Please ensure your vendor account setup is completed before the event begins. Our team is here to help if you need assistance!

ACCESS YOUR DASHBOARD:
Visit: https://www.cityservicesevent.com/auth/login

NEED HELP?
Email: vendor-support@cityservicesevent.com
Phone: +60 12-345 6789

Thank you for partnering with City Services Event! Together, we'll create an amazing experience for all attendees.

© ${new Date().getFullYear()} City Services Event | www.cityservicesevent.com`;
  }

  private static generateRejectionEmailText(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `APPLICATION UPDATE - ${emailData.eventName.toUpperCase()}

Dear ${contactName},

Thank you for your interest in participating as a vendor at ${emailData.eventName} with ${emailData.businessName}.

After careful consideration, we regret to inform you that we are unable to approve your application at this time.

${emailData.adminNotes ? `FEEDBACK FROM OUR TEAM:\n"${emailData.adminNotes}"\n\n` : ''}FUTURE OPPORTUNITIES:
• Stay Updated: Follow us for announcements about future events
• Improve & Reapply: Consider the feedback and apply for upcoming events
• Connect With Us: Join our vendor community for tips and updates
• Other Events: Explore other City Services events that might be a better fit

While we cannot accommodate your application for this particular event, we encourage you to stay connected with us for future opportunities.

EXPLORE OTHER EVENTS:
Visit: http://www.cityservicesevent.com/events

QUESTIONS?
Email: vendor-support@cityservicesevent.com
Phone: +60 12-345 6789

Thank you for your interest in City Services Event. We appreciate your understanding and look forward to potential future collaborations.

© ${new Date().getFullYear()} City Services Event | www.cityservicesevent.com`;
  }

  private static generateSuspensionEmailText(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `⚠️ ACCOUNT STATUS UPDATE - ${emailData.eventName.toUpperCase()}

Dear ${contactName},

We are writing to inform you that your vendor account for ${emailData.businessName} has been temporarily suspended for ${emailData.eventName}.

SUSPENSION DETAILS:
• Status: Temporarily Suspended
• Effective Date: ${new Date().toLocaleDateString()}
• Event: ${emailData.eventName}

${emailData.adminNotes ? `REASON FOR SUSPENSION:\n"${emailData.adminNotes}"\n\n` : ''}NEXT STEPS:
• Contact Support: Reach out to our team to discuss the suspension
• Provide Information: Submit any requested documentation or clarifications
• Address Concerns: Work with us to resolve any issues
• Reinstatement: Once resolved, your account can be reactivated

IMPORTANT: During this suspension period, you will not be able to receive new orders or access certain vendor features. However, you can still contact our support team to resolve this matter.

We value our vendor partnership and want to work together to address any concerns. Please contact us as soon as possible to begin the resolution process.

CONTACT SUPPORT:
Email: vendor-support@cityservicesevent.com
Phone: +60 12-345 6789
Live Chat: Available 9 AM - 6 PM (Mon-Fri)

City Services Event is committed to maintaining a positive experience for all participants. We appreciate your understanding and cooperation.

© ${new Date().getFullYear()} City Services Event | www.cityservicesevent.com`;
  }

  /**
   * Generate submission confirmation email HTML template
   */
  private static generateSubmissionConfirmationEmailHtml(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `
    <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
      <!-- Header with Logo -->
      <div style="text-align: center; border-bottom: 2px solid #3b82f6; padding-bottom: 20px; margin-bottom: 24px;">
        <div style="width: 80px; height: 80px; border-radius: 50%; overflow: hidden; margin: 0 auto 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
          <img src="${VendorEmailService.CITY_SERVICES_LOGO}" alt="City Services Event" style="width: 100%; height: 100%; object-fit: cover;" />
        </div>
        <h1 style="color: #3b82f6; margin: 0; font-size: 28px;">✅ Application Received!</h1>
        <p style="margin: 8px 0; font-size: 16px; color: #6b7280;">Thank you for applying to ${emailData.eventName}</p>
      </div>

      <div style="margin-bottom: 24px;">
        <p style="font-size: 16px; color: #374151;">Dear <strong>${contactName}</strong>,</p>
        
        <p style="font-size: 16px; color: #374151; line-height: 1.6;">
          Thank you for submitting your vendor application for <strong>${emailData.businessName}</strong> 
          to participate in <strong>${emailData.eventName}</strong>. We have successfully received your application!
        </p>
        
        <div style="background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 4px solid #3b82f6;">
          <h3 style="color: #1e40af; margin-top: 0; font-size: 18px;">📋 What Happens Next?</h3>
          <ul style="color: #374151; line-height: 1.8; padding-left: 20px;">
            <li><strong>Application Review:</strong> Our team will carefully review your application within 3-5 business days</li>
            <li><strong>Status Updates:</strong> You'll receive email notifications about any status changes</li>
            <li><strong>Additional Information:</strong> We may contact you if we need any clarifications</li>
            <li><strong>Final Decision:</strong> You'll be notified via email once a decision is made</li>
          </ul>
        </div>

        <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; border: 1px solid #e2e8f0; margin: 20px 0;">
          <h4 style="color: #1f2937; margin-top: 0; font-size: 16px;">📊 Application Summary</h4>
          <div style="color: #4b5563; font-size: 14px; line-height: 1.6;">
            <p><strong>Business Name:</strong> ${emailData.businessName}</p>
            <p><strong>Event:</strong> ${emailData.eventName}</p>
            <p><strong>Application Date:</strong> ${new Date().toLocaleDateString()}</p>
            <p><strong>Application ID:</strong> ${emailData.applicationId}</p>
          </div>
        </div>

        <div style="background-color: #fffbeb; padding: 16px; border-radius: 8px; border: 1px solid #f59e0b; margin: 20px 0;">
          <h4 style="color: #92400e; margin-top: 0; font-size: 14px;">⏱️ Review Timeline</h4>
          <p style="color: #92400e; margin-bottom: 0; font-size: 14px;">
            We typically review applications within <strong>3-5 business days</strong>. 
            You'll receive an email notification once we've made a decision.
          </p>
        </div>
      </div>

      <!-- Action Button -->
      <div style="text-align: center; margin: 32px 0;">
        <a href="https://www.cityservicesevent.com/vendor-application" 
           style="display: inline-block; background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; padding: 16px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);">
          📋 Check Application Status
        </a>
      </div>

      <!-- Contact Information -->
      <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 24px 0; text-align: center;">
        <h4 style="color: #1f2937; margin-top: 0;">Questions About Your Application?</h4>
        <p style="color: #6b7280; margin: 8px 0;">Our vendor support team is here to help!</p>
        <p style="color: #6b7280; margin: 0;">
          📧 <a href="mailto:vendor-support@cityservicesevent.com" style="color: #3b82f6;">vendor-support@cityservicesevent.com</a> | 
          📞 <a href="tel:+60123456789" style="color: #3b82f6;">+60 12-345 6789</a>
        </p>
      </div>

      <!-- Footer -->
      <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; text-align: center; color: #6b7280; font-size: 12px; margin-top: 32px;">
        <p style="margin: 0;">
          Thank you for your interest in partnering with City Services Event! We appreciate your application and look forward to reviewing it.
        </p>
        <p style="margin: 8px 0 0 0;">
          © ${new Date().getFullYear()} City Services Event. All rights reserved. | 
          <a href="http://www.cityservicesevent.com" style="color: #3b82f6;">www.cityservicesevent.com</a>
        </p>
      </div>
    </div>
    `;
  }

  /**
   * Generate submission confirmation email text template
   */
  private static generateSubmissionConfirmationEmailText(emailData: VendorEmailData): string {
    const contactName = emailData.contactPerson || emailData.vendorName;
    
    return `✅ APPLICATION RECEIVED - ${emailData.eventName.toUpperCase()}

Dear ${contactName},

Thank you for submitting your vendor application for ${emailData.businessName} to participate in ${emailData.eventName}. We have successfully received your application!

APPLICATION SUMMARY:
• Business Name: ${emailData.businessName}
• Event: ${emailData.eventName}
• Application Date: ${new Date().toLocaleDateString()}
• Application ID: ${emailData.applicationId}

WHAT HAPPENS NEXT:
• Application Review: Our team will carefully review your application within 3-5 business days
• Status Updates: You'll receive email notifications about any status changes
• Additional Information: We may contact you if we need any clarifications
• Final Decision: You'll be notified via email once a decision is made

REVIEW TIMELINE:
We typically review applications within 3-5 business days. You'll receive an email notification once we've made a decision.

CHECK APPLICATION STATUS:
Visit: https://www.cityservicesevent.com/vendor-application

QUESTIONS ABOUT YOUR APPLICATION?
Email: vendor-support@cityservicesevent.com
Phone: +60 12-345 6789

Thank you for your interest in partnering with City Services Event! We appreciate your application and look forward to reviewing it.

© ${new Date().getFullYear()} City Services Event | www.cityservicesevent.com`;
  }
}
