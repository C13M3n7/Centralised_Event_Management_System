import { db } from '$lib/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import type { FirestoreError } from 'firebase/firestore';
export class EmailService {
  private static readonly DEFAULT_FROM = {
    email: 'no-reply@cityservicesevent.com',
    name: 'City Services Event'
  };

  static async sendOTP(params: { email: string; otp: string }): Promise<void> {
    const { email, otp } = params;
    const startTime = Date.now();
    try {
      this.validateEmail(email);
      this.validateOTP(otp);
      const emailRef = doc(db, 'emails', `otp_${Date.now()}`);
      await setDoc(emailRef, this.createOTPEmailDocument(email, otp));
      console.log(`OTP email triggered successfully in ${Date.now() - startTime}ms`);
    } catch (error: unknown) {
      console.error(`OTP email failed after ${Date.now() - startTime}ms`, error);
      throw this.handleEmailError(error);
    }
  }

  private static createOTPEmailDocument(email: string, otp: string) {
    return {
      to: [{ email: email, name: email.split('@')[0] }],
      from: EmailService.DEFAULT_FROM,
      subject: 'Your Verification Code',
      html: EmailService.generateOtpEmailHtml(otp),
      text: EmailService.generateOtpEmailText(otp),
      tags: ['otp'],
      metadata: {
        type: 'otp',
        timestamp: new Date().toISOString()
      }
    };
  }

  private static generateOtpEmailHtml(otp: string): string {
    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
        <!-- Company Logo -->
        <div style="text-align: center; margin-bottom: 30px;">
          <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" 
               alt="City Services Logo" 
               style="height: 60px; width: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
          <h3 style="margin: 8px 0 0 0; font-size: 18px; color: #374151; font-weight: 600;">City Services Event</h3>
        </div>
        
        <h2 style="color: #2563eb; text-align: center; margin-bottom: 20px;">Your Verification Code</h2>
        <p style="text-align: center;">Here's your one-time password (OTP):</p>
        <div style="font-size: 32px; font-weight: bold; margin: 30px 0; color: #2563eb; text-align: center; background: #eff6ff; padding: 20px; border-radius: 8px; letter-spacing: 4px;">
          ${otp}
        </div>
        <p style="font-size: 12px; color: #6b7280; text-align: center;">
          This code will expire in 10 minutes. Do not share it with anyone.
        </p>
        
        <!-- App Redirect Button -->
        <div style="text-align: center; margin: 24px 0;">
          <a href="http://www.cityservicesevent.com/" style="display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">🌐 Visit Our Website</a>
        </div>
        
        <p style="font-size: 12px; color: #9ca3af; text-align: center;">
          If you didn't request this code, please ignore this email.
        </p>
      </div>
    `;
  }

  private static generateOtpEmailText(otp: string): string {
    return `Your verification code is: ${otp}\n\n` +
      `This code will expire in 10 minutes. Do not share it with anyone.\n\n` +
      `If you didn't request this code, please ignore this email.`;
  }

  private static validateEmail(email: string): void {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Invalid email address format');
    }
    const disposableDomains = ['mailinator.com', 'tempmail.com'];
    const domain = email.split('@')[1];
    if (disposableDomains.includes(domain)) {
      throw new Error('Disposable email addresses are not allowed');
    }
  }

  private static validateOTP(otp: string): void {
    if (!otp || !/^\d{6}$/.test(otp)) {
      throw new Error('OTP must be a 6-digit number');
    }
  }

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
      if (error.message && (error.message.includes('Invalid email') || error.message.includes('OTP must be'))) {
        return error;
      }
    }
    return new Error('Failed to send verification email. Please try again.');
  }

  static async checkDeliveryStatus(emailId: string): Promise<boolean> {
    try {
      const emailRef = doc(db, 'emails', emailId);
      const docSnap = await getDoc(emailRef);
      if (!docSnap.exists()) return false;
      const data = docSnap.data();
      return data.delivery?.state === 'SUCCESS';
    } catch (error) {
      console.error('Error checking delivery status:', error);
      return false;
    }
  }

  static async sendTicketConfirmation(params: {
    email: string;
    event: string;
    tickets: { name: string; price: string; quantity: number }[];
    amount: number;
    userName: string;
    orderId: string;
    eventDate?: string;
    qrCodeUrl?: string;
  }): Promise<void> {
    const { email, event, tickets, amount, userName, orderId, eventDate, qrCodeUrl } = params;
    const startTime = Date.now();
    try {
      console.log('[EmailService] sendTicketConfirmation called with:', {
        email, event, tickets, amount, userName, orderId, eventDate, 
        qrCodeUrl: qrCodeUrl ? `provided (${qrCodeUrl.length} chars)` : 'none'
      });
      this.validateEmail(email);
          // Check for existing email doc with this orderId
          const { getDocs, collection, query, where } = await import('firebase/firestore');
          const emailsQuery = query(collection(db, 'emails'), where('metadata.orderId', '==', orderId));
          const existing = await getDocs(emailsQuery);
          if (!existing.empty) {
            console.log(`[EmailService] Email for orderId ${orderId} already exists, skipping send.`);
            return;
          }
      // Use different subject for free events
      const subject = amount === 0 
        ? 'Your Free Event Ticket Confirmation' 
        : 'Your Ticket Confirmation';

      console.log('[EmailService] QR Code URL being used in email:', qrCodeUrl || 'NO URL PROVIDED');
      console.log('[EmailService] QR Code URL is Firebase Storage?', qrCodeUrl?.includes('firebasestorage.googleapis.com') || qrCodeUrl?.includes('storage.googleapis.com'));
      console.log('[EmailService] QR Code URL is base64?', qrCodeUrl?.startsWith('data:image'));

      const emailRef = doc(db, 'emails', `ticket_${Date.now()}`);
      const emailDoc: any = {
        to: [{ email: email, name: userName }],
        from: EmailService.DEFAULT_FROM,
        subject,
        html: generateTicketConfirmationEmailHtml({ 
          event, 
          tickets, 
          amount, 
          userName, 
          orderId, 
          eventDate, 
          qrCodeUrl // Use the URL directly (should be Firebase Storage URL now)
        }),
        text: generateTicketConfirmationEmailText({ event, tickets, amount, userName, orderId, eventDate }),
        tags: ['ticket-confirmation'],
        metadata: {
          type: 'ticket-confirmation',
          timestamp: new Date().toISOString(),
          orderId
        }
      };
      
      console.log('[EmailService] Writing email document to Firestore:', emailRef.id);
      await setDoc(emailRef, emailDoc);
      console.log('[EmailService] Email document created in Firestore:', emailRef.id);
      console.log(`[EmailService] Ticket confirmation email triggered successfully in ${Date.now() - startTime}ms`);
    } catch (error: unknown) {
      console.error(`[EmailService] Ticket confirmation email failed after ${Date.now() - startTime}ms`, error);
      throw this.handleEmailError(error);
    }
  }

  static async sendFnbReceipt(params: {
    email: string;
    userName: string;
    receiptImage: string;
    orderId: string;
    orderDetails?: {
      vendor?: string;
      total?: number;
      date?: string;
      items?: Array<{ name: string; quantity: number; price: number }>;
    };
    isManualShare?: boolean; // New parameter to allow manual sharing
  }): Promise<void> {
    const { email, userName, receiptImage, orderId, orderDetails, isManualShare = false } = params;
    const startTime = Date.now();
    try {
      console.log('[EmailService] sendFnbReceipt called with:', {
        email, userName, orderId, orderDetails
      });
      this.validateEmail(email);
      
      // Only check for duplicates for automatic emails, not manual shares
      if (!isManualShare) {
        const { getDocs, collection, query, where } = await import('firebase/firestore');
        const emailsQuery = query(collection(db, 'emails'), where('metadata.orderId', '==', orderId), where('metadata.type', '==', 'fnb-receipt'));
        const existing = await getDocs(emailsQuery);
        if (!existing.empty) {
          console.log(`[EmailService] F&B Receipt email for orderId ${orderId} already exists, skipping send.`);
          return;
        }
      } else {
        console.log(`[EmailService] Manual F&B receipt share for orderId ${orderId} to ${email}`);
      }
      
      const emailRef = doc(db, 'emails', `fnb_receipt_${Date.now()}`);
      const emailDoc = {
        to: [{ email: email, name: userName }],
        from: EmailService.DEFAULT_FROM,
        subject: `F&B Receipt - Order #${orderId.substring(0, 8)}`,
        html: generateFnbReceiptEmailHtml({ userName, orderId, orderDetails }),
        text: generateFnbReceiptEmailText({ userName, orderId, orderDetails }),
        attachments: [{
          filename: `fnb-receipt-${orderId.substring(0, 8)}.png`,
          content: receiptImage.split(',')[1], // Remove data:image/png;base64, prefix
          contentType: 'image/png',
          encoding: 'base64'
        }],
        tags: ['fnb-receipt'],
        metadata: {
          type: 'fnb-receipt',
          timestamp: new Date().toISOString(),
          orderId,
          isManualShare: isManualShare
        }
      };
      
      console.log('[EmailService] Writing F&B receipt email document to Firestore:', emailRef.id);
      await setDoc(emailRef, emailDoc);
      console.log('[EmailService] F&B receipt email document created in Firestore:', emailRef.id);
      console.log(`[EmailService] F&B receipt email triggered successfully in ${Date.now() - startTime}ms`);
    } catch (error: unknown) {
      console.error(`[EmailService] F&B receipt email failed after ${Date.now() - startTime}ms`, error);
      throw this.handleEmailError(error);
    }
  }

  static async sendAnnouncement(params: {
    email: string;
    userName: string;
    title: string;
    message: string;
    category: string;
    isUrgent: boolean;
    announcementId: string;
  }): Promise<void> {
    const { email, userName, title, message, category, isUrgent, announcementId } = params;
    const startTime = Date.now();
    try {
      console.log('[EmailService] sendAnnouncement called with:', {
        email, userName, title, category, isUrgent, announcementId
      });
      this.validateEmail(email);
      
      // Check for existing announcement email with this ID and email
      const { getDocs, collection, query, where } = await import('firebase/firestore');
      const emailsQuery = query(
        collection(db, 'emails'), 
        where('metadata.announcementId', '==', announcementId),
        where('to', 'array-contains', { email: email, name: userName })
      );
      const existing = await getDocs(emailsQuery);
      if (!existing.empty) {
        console.log(`[EmailService] Announcement email for ${announcementId} to ${email} already exists, skipping send.`);
        return;
      }
      
      // Determine subject based on category and urgency
      // Truncate title for email subject to keep notification concise (max ~50 chars for title part)
      const truncatedTitle = title.length > 50 ? title.substring(0, 47) + '...' : title;
      
      let subject = '';
      switch (category) {
        case 'system':
          subject = `🔧 System Update: ${truncatedTitle}`;
          break;
        case 'maintenance':
          subject = `⚠️ Maintenance Notice: ${truncatedTitle}`;
          break;
        case 'security':
          subject = `🔒 Security Alert: ${truncatedTitle}`;
          break;
        case 'urgent':
          subject = `🚨 URGENT: ${truncatedTitle}`;
          break;
        case 'promotion':
          subject = `🎉 Special Offer: ${truncatedTitle}`;
          break;
        default:
          subject = `📢 Announcement: ${truncatedTitle}`;
      }
      
      if (isUrgent && category !== 'urgent') {
        subject = `🚨 URGENT: ${truncatedTitle}`;
      }
      
      const emailRef = doc(db, 'emails', `announcement_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
      const emailDoc = {
        to: [{ email: email, name: userName }],
        from: EmailService.DEFAULT_FROM,
        subject: subject,
        html: generateAnnouncementEmailHtml({ userName, title, message, category, isUrgent }),
        text: generateAnnouncementEmailText({ userName, title, message, category, isUrgent }),
        tags: ['announcement', category],
        metadata: {
          type: 'announcement',
          category: category,
          isUrgent: isUrgent,
          timestamp: new Date().toISOString(),
          announcementId
        }
      };
      
      console.log('[EmailService] Writing announcement email document to Firestore:', emailRef.id);
      await setDoc(emailRef, emailDoc);
      console.log('[EmailService] Announcement email document created in Firestore:', emailRef.id);
      console.log(`[EmailService] Announcement email triggered successfully in ${Date.now() - startTime}ms`);
    } catch (error: unknown) {
      console.error(`[EmailService] Announcement email failed after ${Date.now() - startTime}ms`, error);
      throw this.handleEmailError(error);
    }
  }

  static async sendFnbPaymentConfirmation(params: {
    email: string;
    userName: string;
    orderId: string;
    orderDetails: {
      vendor?: string;
      total?: number;
      date?: string;
      items?: Array<{ name: string; quantity: number; price: number }>;
      subtotal?: number;
      serviceFee?: number;
      pointsDiscount?: number;
    };
  }): Promise<void> {
    const { email, userName, orderId, orderDetails } = params;
    const startTime = Date.now();
    try {
      console.log('[EmailService] sendFnbPaymentConfirmation called with:', {
        email, userName, orderId, orderDetails
      });
      this.validateEmail(email);
      
      // Check for existing payment confirmation email with this orderId
      const { getDocs, collection, query, where } = await import('firebase/firestore');
      const emailsQuery = query(
        collection(db, 'emails'), 
        where('metadata.orderId', '==', orderId),
        where('metadata.type', '==', 'fnb-payment-confirmation')
      );
      const existing = await getDocs(emailsQuery);
      if (!existing.empty) {
        console.log(`[EmailService] F&B Payment confirmation email for orderId ${orderId} already exists, skipping send.`);
        return;
      }
      
      const emailRef = doc(db, 'emails', `fnb_payment_${Date.now()}`);
      const emailDoc = {
        to: [{ email: email, name: userName }],
        from: EmailService.DEFAULT_FROM,
        subject: `F&B Receipt - Order #${orderId.substring(0, 8)}`,
        html: generateFnbPaymentConfirmationEmailHtml({ userName, orderId, orderDetails }),
        text: generateFnbPaymentConfirmationEmailText({ userName, orderId, orderDetails }),
        tags: ['fnb-payment-confirmation'],
        metadata: {
          type: 'fnb-payment-confirmation',
          timestamp: new Date().toISOString(),
          orderId
        }
      };
      
      console.log('[EmailService] Writing F&B payment confirmation email document to Firestore:', emailRef.id);
      await setDoc(emailRef, emailDoc);
      console.log('[EmailService] F&B payment confirmation email document created in Firestore:', emailRef.id);
      console.log(`[EmailService] F&B payment confirmation email triggered successfully in ${Date.now() - startTime}ms`);
    } catch (error: unknown) {
      console.error(`[EmailService] F&B payment confirmation email failed after ${Date.now() - startTime}ms`, error);
      throw this.handleEmailError(error);
    }
  }

  static async sendContactMessage(params: {
    name: string;
    email: string;
    message: string;
  }): Promise<void> {
    const { name, email, message } = params;
    const startTime = Date.now();
    try {
      console.log('[EmailService] sendContactMessage called with:', { name, email });
      this.validateEmail(email);

      // Send notification to admin about new contact message
      const emailRef = doc(db, 'emails', `contact_${Date.now()}`);
      const emailDoc = {
        to: [{ 
          email: 'teoje888@gmail.com', // Admin email
          name: 'City Services Support' 
        }],
        replyTo: { email: email, name: name }, // User can reply directly to sender
        from: EmailService.DEFAULT_FROM,
        subject: `New Contact Form Message from ${name}`,
        html: generateContactMessageEmailHtml({ name, email, message }),
        text: generateContactMessageEmailText({ name, email, message }),
        tags: ['contact-form'],
        metadata: {
          type: 'contact-message',
          timestamp: new Date().toISOString(),
          senderEmail: email,
          senderName: name
        }
      };
      
      console.log('[EmailService] Writing contact message email document to Firestore:', emailRef.id);
      await setDoc(emailRef, emailDoc);
      console.log('[EmailService] Contact message email document created in Firestore:', emailRef.id);
      console.log(`[EmailService] Contact message email triggered successfully in ${Date.now() - startTime}ms`);
    } catch (error: unknown) {
      console.error(`[EmailService] Contact message email failed after ${Date.now() - startTime}ms`, error);
      throw this.handleEmailError(error);
    }
  }
}

// Helper to generate an .ics calendar file as a data URL
function generateCalendarLink(params: {
  event: string;
  eventDate?: string;
  userName: string;
  location?: string;
  description?: string;
}) {
  if (!params.eventDate) return '#';
  const start = new Date(params.eventDate);
  // Default to 2 hours duration
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);

  function formatICSDate(date: Date) {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  }

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    `SUMMARY:${params.event}`,
    `DTSTART:${formatICSDate(start)}`,
    `DTEND:${formatICSDate(end)}`,
    `DESCRIPTION:Ticket for ${params.event} - ${params.userName}${params.description ? '\\n' + params.description : ''}`,
    `LOCATION:${params.location || ''}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  // Return as a data URL for download
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
}

/**
 * Generates HTML content for ticket payment confirmation email
 * Updated to use similar style/structure as OTP verification email.
 */
export function generateTicketConfirmationEmailHtml(params: {
  event: string;
  tickets: { name: string; price: string; quantity: number }[];
  amount: number;
  userName: string;
  orderId: string;
  eventDate?: string;
  qrCodeUrl?: string; // add QR code url here later
  calendarLink?: string; // optional .ics link
  locationName?: string;
  description?: string;
}) {
  const calendarLink = params.calendarLink ||
    generateCalendarLink({
      event: params.event,
      eventDate: params.eventDate,
      userName: params.userName,
      location: params.locationName,
      description: params.description
    });
  const googleCalendarLink = generateGoogleCalendarLink({
    event: params.event,
    eventDate: params.eventDate,
    userName: params.userName,
    location: params.locationName,
    description: params.description
  });

  const ticketRows = params.tickets.map(
    t => `<tr>
      <td style="padding:8px 0;">${t.quantity} × ${t.name}</td>
      <td style="padding:8px 0; text-align:right;">${t.price}</td>
    </tr>`
  ).join('');

  return `
  <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
    <!-- Company Logo -->
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" 
           alt="City Services Logo" 
           style="height: 60px; width: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
      <h3 style="margin: 8px 0 0 0; font-size: 18px; color: #374151; font-weight: 600;">City Services Event</h3>
    </div>
    
    <div style="text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px;">
      <h1 style="color: #2563eb; margin: 0;">🎟️ Ticket Confirmation</h1>
      <p style="margin: 4px 0; font-size: 14px; color: #6b7280;">Your e-ticket for <strong>${params.event}</strong></p>
    </div>

    <p>Hi <strong>${params.userName}</strong>,</p>
    <p>${params.amount === 0 ? 'Thank you for registering!' : 'Thank you for your purchase!'} Your ticket details are below:</p>

    ${params.eventDate ? `<p><strong>📅 Event Date:</strong> ${params.eventDate}</p>` : ''}

    <table style="width:100%; border-collapse:collapse; margin-top: 12px;">
      <thead>
        <tr>
          <th style="text-align:left; color:#2563eb; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">Ticket</th>
          <th style="text-align:right; color:#2563eb; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">Price</th>
        </tr>
      </thead>
      <tbody>
        ${ticketRows}
      </tbody>
    </table>

    <div style="margin: 20px 0; text-align: center;">
      <div style="font-size: 20px; font-weight: bold; color: #2563eb;">
        ${params.amount === 0 ? '🎉 Free Event Registration' : `💰 Total Paid: RM ${params.amount.toFixed(2)}`}
      </div>
      <div style="font-size: 14px; margin-top: 6px; color: #6b7280;">
        Order ID: <strong>${params.orderId}</strong>
      </div>
    </div>

    <!-- QR Code -->
    <div style="text-align:center; margin: 20px 0;">
      <p style="margin-bottom: 8px;">📲 Scan this QR code at the entrance</p>
      <img src="${params.qrCodeUrl || 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fdefault_qr.png?alt=media'}" alt="E-ticket QR" style="width:250px; height:250px; border: 3px solid #2563eb; border-radius: 12px; display: block; margin: 0 auto;" />
    </div>

    <!-- Removed calendar buttons -->

    <!-- App Redirect Button -->
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://www.cityservicesevent.com/" style="display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">🌐 Visit Our Website</a>
    </div>

    <p style="font-size: 12px; color: #6b7280; margin-top: 30px; text-align:center;">
      Please present this email or your QR code at the event entrance.<br />
      If you have any questions, contact us at <a href="mailto:support@cityservicesevent.com">support@cityservicesevent.com</a><br />
      Thank you for choosing City Services Event!
    </p>
  </div>
  `;
}


/**
 * Generates plain text content for ticket payment confirmation email
 * Updated to match OTP email text style.
 */
export function generateTicketConfirmationEmailText(params: {
  event: string;
  tickets: { name: string; price: string; quantity: number }[];
  amount: number;
  userName: string;
  orderId: string;
  eventDate?: string;
}) {
  const ticketLines = params.tickets.map(
    t => `${t.quantity}x ${t.name} - RM ${t.price}`
  ).join('\n');

  return `🎟️Your ${params.amount === 0 ? 'free event registration' : 'ticket payment'} is confirmed!

Hi ${params.userName},

Your ${params.amount === 0 ? 'registration for' : 'payment for'} ${params.event} has been confirmed.

Event: ${params.event}
${params.eventDate ? `Event Date: ${params.eventDate}\n` : ''}
Order ID: ${params.orderId}

Tickets:
${ticketLines}

${params.amount === 0 ? '🎉 Free Event Registration' : `Total Paid: RM ${params.amount.toFixed(2)}`}

📲 Scan your QR code in the email to enter the event.
📅 Add to Calendar: [Click the button in your email]

Please present this email or your QR code at the event entrance.

If you have any questions, contact us at support@cityservicesevent.com
Thank you for choosing City Services Event!
`;
}

// Google Calendar link generator
function generateGoogleCalendarLink(params: {
  event: string;
  eventDate?: string;
  userName: string;
  location?: string;
  description?: string;
}) {
  if (!params.eventDate) return '#';
  const start = new Date(params.eventDate);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  function formatCalDate(date: Date) {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  }
  const details = encodeURIComponent(`Ticket for ${params.event} - ${params.userName}${params.description ? '\n' + params.description : ''}`);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(params.event)}&dates=${formatCalDate(start)}/${formatCalDate(end)}&details=${details}&location=${encodeURIComponent(params.location || '')}`;
}

/**
 * Generates HTML content for F&B receipt email
 */
export function generateFnbReceiptEmailHtml(params: {
  userName: string;
  orderId: string;
  orderDetails?: {
    vendor?: string;
    total?: number;
    date?: string;
    items?: Array<{ name: string; quantity: number; price: number }>;
  };
}) {
  const itemRows = params.orderDetails?.items?.map(
    item => `<tr>
      <td style="padding:8px 0;">${item.quantity} × ${item.name}</td>
      <td style="padding:8px 0; text-align:right;">RM ${((item.price || 0) * (item.quantity || 0)).toFixed(2)}</td>
    </tr>`
  ).join('') || '<tr><td colspan="2" style="padding:8px 0;">No items listed</td></tr>';

  return `
  <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
    <!-- Company Logo -->
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" 
           alt="City Services Logo" 
           style="height: 60px; width: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
      <h3 style="margin: 8px 0 0 0; font-size: 18px; color: #374151; font-weight: 600;">City Services Event</h3>
    </div>
    
    <div style="text-align: center; border-bottom: 2px solid #16a34a; padding-bottom: 16px; margin-bottom: 20px;">
      <h1 style="color: #16a34a; margin: 0;">🍽️ F&B Order Receipt</h1>
      <p style="margin: 4px 0; font-size: 14px; color: #6b7280;">Your food & beverage order confirmation</p>
    </div>

    <p>Hi <strong>${params.userName}</strong>,</p>
    <p>Thank you for your order! Your F&B receipt is attached as an image.</p>

    <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
      <h3 style="margin-top: 0; color: #333;">Order Details:</h3>
      <p><strong>Order ID:</strong> ${params.orderId}</p>
      ${params.orderDetails?.vendor ? `<p><strong>Vendor:</strong> ${params.orderDetails.vendor}</p>` : ''}
      ${params.orderDetails?.total ? `<p><strong>Total Amount:</strong> RM ${params.orderDetails.total.toFixed(2)}</p>` : ''}
      ${params.orderDetails?.date ? `<p><strong>Order Date:</strong> ${new Date(params.orderDetails.date).toLocaleDateString()}</p>` : ''}
      
      ${params.orderDetails?.items ? `
        <h4 style="color: #333;">Items Ordered:</h4>
        <table style="width:100%; border-collapse:collapse; margin-top: 12px;">
          <thead>
            <tr>
              <th style="text-align:left; color:#16a34a; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">Item</th>
              <th style="text-align:right; color:#16a34a; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
        </table>
      ` : ''}
    </div>

    <p>📎 <strong>Your receipt is attached as an image to this email.</strong></p>

    <!-- App Redirect Button -->
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://www.cityservicesevent.com/" style="display: inline-block; background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">🌐 Visit Our Website</a>
    </div>

    <p style="font-size: 12px; color: #6b7280; margin-top: 30px; text-align:center;">
      If you have any questions about your order, please don't hesitate to contact us.<br />
      Contact us at <a href="mailto:support@cityservicesevent.com">support@cityservicesevent.com</a><br />
      Thank you for choosing City Services Event!
    </p>
  </div>
  `;
}

/**
 * Generates plain text content for F&B receipt email
 */
export function generateFnbReceiptEmailText(params: {
  userName: string;
  orderId: string;
  orderDetails?: {
    vendor?: string;
    total?: number;
    date?: string;
    items?: Array<{ name: string; quantity: number; price: number }>;
  };
}) {
  const itemLines = params.orderDetails?.items?.map(
    item => `${item.quantity}x ${item.name} - RM ${((item.price || 0) * (item.quantity || 0)).toFixed(2)}`
  ).join('\n') || 'No items listed';

  return `🍽️ F&B Order Receipt

Hi ${params.userName},

Thank you for your order! Your F&B receipt is attached as an image.

Order Details:
Order ID: ${params.orderId}
${params.orderDetails?.vendor ? `Vendor: ${params.orderDetails.vendor}\n` : ''}${params.orderDetails?.total ? `Total Amount: RM ${params.orderDetails.total.toFixed(2)}\n` : ''}${params.orderDetails?.date ? `Order Date: ${new Date(params.orderDetails.date).toLocaleDateString()}\n` : ''}
${params.orderDetails?.items ? `\nItems Ordered:\n${itemLines}\n` : ''}
📎 Your receipt is attached as an image to this email.

If you have any questions about your order, please don't hesitate to contact us.
Contact us at support@cityservicesevent.com
Thank you for choosing City Services Event!
`;
}

/**
 * Generates HTML content for F&B payment confirmation email (matches the screenshot format)
 */
export function generateFnbPaymentConfirmationEmailHtml(params: {
  userName: string;
  orderId: string;
  orderDetails: {
    vendor?: string;
    total?: number;
    date?: string;
    items?: Array<{ name: string; quantity: number; price: number }>;
    subtotal?: number;
    serviceFee?: number;
    pointsDiscount?: number;
  };
}) {
  const itemRows = params.orderDetails?.items?.map(
    item => `<tr>
      <td style="padding:8px 0; color:#16a34a;">${item.quantity} × ${item.name}</td>
      <td style="padding:8px 0; text-align:right; color:#16a34a;">RM ${((item.price || 0) * (item.quantity || 0)).toFixed(2)}</td>
    </tr>`
  ).join('') || '<tr><td colspan="2" style="padding:8px 0;">No items listed</td></tr>';

  return `
  <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
    <!-- Company Logo -->
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" 
           alt="City Services Logo" 
           style="height: 60px; width: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
      <h3 style="margin: 8px 0 0 0; font-size: 18px; color: #374151; font-weight: 600;">City Services Event</h3>
    </div>
    
    <div style="text-align: center; border-bottom: 2px solid #16a34a; padding-bottom: 16px; margin-bottom: 20px;">
      <h1 style="color: #16a34a; margin: 0;">🍽️ F&B Order Receipt</h1>
      <p style="margin: 4px 0; font-size: 14px; color: #6b7280;">Your food & beverage order confirmation</p>
    </div>

    <p>Hi <strong>${params.userName}</strong> ,</p>
    <p>Thank you for your order! Your F&B receipt is attached as an image.</p>

    <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
      <h3 style="margin-top: 0; color: #333;">Order Details:</h3>
      <p><strong>Order ID:</strong> ${params.orderId}</p>
      ${params.orderDetails?.vendor ? `<p><strong>Vendor:</strong> <span style="color: #2563eb;">${params.orderDetails.vendor}</span></p>` : ''}
      ${params.orderDetails?.total ? `<p><strong>Total Amount:</strong> RM ${params.orderDetails.total.toFixed(2)}</p>` : ''}
      ${params.orderDetails?.date ? `<p><strong>Order Date:</strong> ${new Date(params.orderDetails.date).toLocaleDateString()}</p>` : ''}
      
      ${params.orderDetails?.items ? `
        <h4 style="color: #333;">Items Ordered:</h4>
        <table style="width:100%; border-collapse:collapse; margin-top: 12px;">
          <thead>
            <tr>
              <th style="text-align:left; color:#16a34a; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">Item</th>
              <th style="text-align:right; color:#16a34a; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
        </table>
      ` : ''}
    </div>

    <p>📎 <strong>Your receipt is attached as an image to this email.</strong></p>

    <!-- App Redirect Button -->
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://www.cityservicesevent.com/" style="display: inline-block; background-color: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">🌐 Visit Our Website</a>
    </div>

    <div style="font-size: 12px; color: #6b7280; margin-top: 30px; text-align:center; border-top: 1px solid #e5e7eb; padding-top: 20px;">
      If you have any questions about your order, please don't hesitate to contact us.<br />
      Contact us at <a href="mailto:support@cityservicesevent.com" style="color: #2563eb;">support@cityservicesevent.com</a><br />
      Thank you for choosing City Services Event!
    </div>
  </div>
  `;
}

/**
 * Generates plain text content for F&B payment confirmation email
 */
export function generateFnbPaymentConfirmationEmailText(params: {
  userName: string;
  orderId: string;
  orderDetails: {
    vendor?: string;
    total?: number;
    date?: string;
    items?: Array<{ name: string; quantity: number; price: number }>;
    subtotal?: number;
    serviceFee?: number;
    pointsDiscount?: number;
  };
}) {
  const itemLines = params.orderDetails?.items?.map(
    item => `${item.quantity}x ${item.name} - RM ${((item.price || 0) * (item.quantity || 0)).toFixed(2)}`
  ).join('\n') || 'No items listed';

  return `🍽️ F&B Order Receipt

Hi ${params.userName},

Thank you for your order! Your F&B payment has been confirmed.

Order Details:
Order ID: ${params.orderId}
${params.orderDetails?.vendor ? `Vendor: ${params.orderDetails.vendor}\n` : ''}${params.orderDetails?.total ? `Total Amount: RM ${params.orderDetails.total.toFixed(2)}\n` : ''}${params.orderDetails?.date ? `Order Date: ${new Date(params.orderDetails.date).toLocaleDateString()}\n` : ''}
${params.orderDetails?.items ? `\nItems Ordered:\n${itemLines}\n` : ''}
If you have any questions about your order, please don't hesitate to contact us.
Contact us at support@cityservicesevent.com
Thank you for choosing City Services Event!
`;
}

/**
 * Generates HTML content for announcement email
 */
export function generateAnnouncementEmailHtml(params: {
  userName: string;
  title: string;
  message: string;
  category: string;
  isUrgent: boolean;
}) {
  const { userName, title, message, category, isUrgent } = params;
  
  // Category-specific styling
  let categoryColor = '#2563eb';
  let categoryIcon = '📢';
  let categoryBg = '#eff6ff';
  
  switch (category) {
    case 'system':
      categoryColor = '#7c3aed';
      categoryIcon = '🔧';
      categoryBg = '#f3f4f6';
      break;
    case 'maintenance':
      categoryColor = '#f59e0b';
      categoryIcon = '⚠️';
      categoryBg = '#fef3c7';
      break;
    case 'security':
      categoryColor = '#dc2626';
      categoryIcon = '🔒';
      categoryBg = '#fee2e2';
      break;
    case 'urgent':
      categoryColor = '#dc2626';
      categoryIcon = '🚨';
      categoryBg = '#fee2e2';
      break;
    case 'promotion':
      categoryColor = '#16a34a';
      categoryIcon = '🎉';
      categoryBg = '#dcfce7';
      break;
  }
  
  if (isUrgent) {
    categoryColor = '#dc2626';
    categoryIcon = '🚨';
    categoryBg = '#fee2e2';
  }

  return `
  <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
    <!-- Company Logo -->
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" 
           alt="City Services Logo" 
           style="height: 60px; width: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
      <h3 style="margin: 8px 0 0 0; font-size: 18px; color: #374151; font-weight: 600;">City Services Event</h3>
    </div>
    
    <div style="text-align: center; border-bottom: 2px solid ${categoryColor}; padding-bottom: 16px; margin-bottom: 20px; background: ${categoryBg}; padding: 20px; margin: -24px -24px 20px -24px; border-radius: 12px 12px 0 0;">
      <h1 style="color: ${categoryColor}; margin: 0; font-size: 24px;">${categoryIcon} ${isUrgent ? 'URGENT ANNOUNCEMENT' : 'Announcement'}</h1>
      <p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280; text-transform: uppercase; font-weight: 600; letter-spacing: 1px;">${category.replace('_', ' ')}</p>
    </div>

    <div style="margin-bottom: 20px;">
      <h2 style="color: ${categoryColor}; margin: 0 0 16px 0; font-size: 20px; line-height: 1.3;">${title}</h2>
    </div>

    <p style="margin-bottom: 20px; color: #333;">Hi <strong>${userName}</strong>,</p>
    
    <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid ${categoryColor};">
      <div style="color: #374151; line-height: 1.6; white-space: pre-wrap;">${message}</div>
    </div>

    ${isUrgent ? `
    <div style="background-color: #fee2e2; border: 1px solid #f87171; padding: 16px; border-radius: 8px; margin: 20px 0;">
      <div style="flex items-center;">
        <span style="color: #dc2626; font-weight: bold; font-size: 14px;">⚠️ This is an urgent announcement that requires immediate attention.</span>
      </div>
    </div>
    ` : ''}

    <!-- App Redirect Button -->
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://www.cityservicesevent.com/" style="display: inline-block; background-color: ${categoryColor}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">🌐 Visit Our Website</a>
    </div>

    <div style="font-size: 12px; color: #6b7280; margin-top: 30px; text-align:center; border-top: 1px solid #e5e7eb; padding-top: 20px;">
      If you have any questions, please don't hesitate to contact us.<br />
      <a href="mailto:support@cityservicesevent.com" style="color: ${categoryColor};">support@cityservicesevent.com</a><br />
      Thank you for choosing City Services Event!
    </div>
  </div>
  `;
}

/**
 * Generates plain text content for announcement email
 */
export function generateAnnouncementEmailText(params: {
  userName: string;
  title: string;
  message: string;
  category: string;
  isUrgent: boolean;
}) {
  const { userName, title, message, category, isUrgent } = params;
  
  let categoryIcon = '📢';
  switch (category) {
    case 'system': categoryIcon = '🔧'; break;
    case 'maintenance': categoryIcon = '⚠️'; break;
    case 'security': categoryIcon = '🔒'; break;
    case 'urgent': categoryIcon = '🚨'; break;
    case 'promotion': categoryIcon = '🎉'; break;
  }
  
  if (isUrgent) {
    categoryIcon = '🚨';
  }

  return `${categoryIcon} ${isUrgent ? 'URGENT ANNOUNCEMENT' : 'ANNOUNCEMENT'}

${title}

Hi ${userName},

${message}

${isUrgent ? '\n⚠️ This is an urgent announcement that requires immediate attention.\n' : ''}
Category: ${category.replace('_', ' ').toUpperCase()}

If you have any questions, please don't hesitate to contact us.
Contact us at support@cityservicesevent.com
Thank you for choosing City Services Event!

Visit our website: http://www.cityservicesevent.com/
`;
}

/**
 * Generates HTML content for contact form message email (sent to admin)
 */
export function generateContactMessageEmailHtml(params: {
  name: string;
  email: string;
  message: string;
}) {
  const { name, email, message } = params;
  
  return `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); padding: 24px;">
    <!-- Company Logo -->
    <div style="text-align: center; margin-bottom: 20px;">
      <img src="https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2" 
           alt="City Services Logo" 
           style="height: 60px; width: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
      <h3 style="margin: 8px 0 0 0; font-size: 18px; color: #374151; font-weight: 600;">City Services Event</h3>
    </div>
    
    <div style="text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px;">
      <h1 style="color: #2563eb; margin: 0;">📧 New Contact Message</h1>
      <p style="margin: 4px 0; font-size: 14px; color: #6b7280;">From website contact form</p>
    </div>

    <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin-bottom: 20px;">
      <h3 style="margin: 0 0 12px 0; color: #374151;">Contact Details</h3>
      <p style="margin: 4px 0;"><strong>Name:</strong> ${name}</p>
      <p style="margin: 4px 0;"><strong>Email:</strong> <a href="mailto:${email}" style="color: #2563eb;">${email}</a></p>
    </div>

    <div style="background: #eff6ff; padding: 16px; border-radius: 8px; border-left: 4px solid #2563eb;">
      <h3 style="margin: 0 0 12px 0; color: #374151;">Message</h3>
      <p style="margin: 0; color: #374151; white-space: pre-wrap; line-height: 1.6;">${message}</p>
    </div>

    <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 12px; color: #6b7280;">
      <p style="margin: 0;">This message was sent via the City Services Event website contact form.</p>
      <p style="margin: 8px 0 0 0;">Click reply to respond directly to ${name}.</p>
    </div>
  </div>
  `;
}

/**
 * Generates plain text content for contact form message email
 */
export function generateContactMessageEmailText(params: {
  name: string;
  email: string;
  message: string;
}) {
  const { name, email, message } = params;
  
  return `📧 NEW CONTACT MESSAGE

Contact Details:
Name: ${name}
Email: ${email}

Message:
${message}

---
This message was sent via the City Services Event website contact form.
Reply to this email to respond directly to ${name}.
`;
}