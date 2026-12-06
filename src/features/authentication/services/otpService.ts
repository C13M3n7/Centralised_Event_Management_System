/**
 * Checks if a user is a vendor and returns vendor info
 */
export const checkVendorStatus = async (email: string) => {
  try {
    const usersRef = collection(db, 'users');
    const q = query(usersRef, where('email', '==', email.trim().toLowerCase()));
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) return { isVendor: false };
    const userDoc = querySnapshot.docs[0];
    const data = userDoc.data();
    return {
      isVendor: !!data.vendor,
      vendorId: data.vendorId || null,
      ...data
    };
  } catch (error) {
    console.error('Error checking vendor status:', error);
    return { isVendor: false };
  }
};
// Import Firebase services and utilities
import { app, db, functions as functionsClient } from '$lib/firebase';
import { doc, getDoc, setDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { EmailService } from './emailService';
import { FirebaseError } from 'firebase/app';
import { httpsCallable, getFunctions } from 'firebase/functions';
import { isTestAccount, getTestAccountOTP } from '$lib/config/testAccounts';
// NOTE: Not importing Firebase Functions - using direct HTTP calls instead

// ==============================================
// EMAIL NORMALIZATION STRATEGY
// ==============================================
// All email addresses are normalized to lowercase throughout the authentication flow
// to ensure case-insensitive login. This prevents issues where users might
// accidentally use uppercase letters when logging in or registering.
// 
// Every function in this service that accepts an email parameter will:
// 1. Trim whitespace: email.trim()
// 2. Convert to lowercase: .toLowerCase()
// 3. Use the normalized email for all database operations
// ==============================================

// Exported functions: sendEmailOTP, checkAdminStatus, verifyEmailOTP

// Constants
const OTP_EXPIRATION_MINUTES = 10; // OTP validity period

// Type definitions
// Update this in src/features/authentication/services/otpService.ts
type OtpPurpose = 
  'REGISTRATION' | 
  'LOGIN' | 
  'ADMIN_LOGIN' | 
  'VENDOR_REGISTRATION' | 
  'VENDOR_LOGIN' |
  'LOYALTY_REGISTRATION'; // Add this new type

interface OtpResponse {
  customToken: string;     // Firebase custom auth token
  uid: string;            // User ID
  email: string;          // User email
  isAdmin: boolean;       // Admin status flag
  isVendor?: boolean;     // Optional vendor status flag
  vendorId?: string;      // Optional vendor ID
  isNewUser?: boolean;    // Flag for new user registration
  sessionCookie?: string; // Optional session cookie for web auth
}

/**
 * Verifies an email OTP code with Firebase Cloud Function
 * @param email - User's email address
 * @param otp - One-time password to verify
 * @param purpose - The intended use case for this OTP
 * @returns Promise with authentication response
 */
export async function verifyEmailOTP(
  email: string, 
  otp: string, 
  purpose: OtpPurpose,
  eventId?: string,
  vendorData?: any // Add vendorData parameter
): Promise<OtpResponse> {
  try {
    console.log('Verifying OTP via callable function (preferred)');

    // Prefer Callable Functions SDK (handles protocol, headers, and auth seamlessly)
    const fns = functionsClient || getFunctions(app, 'us-central1');
    const callable = httpsCallable<
      { email: string; otp: string; purpose: OtpPurpose; eventId?: string; vendorData?: any },
      any
    >(fns, 'verifyOtp', { timeout: 120000 });

    const { data } = await callable({
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
      purpose,
      eventId,
      vendorData
    });

    if (data.error) {
      throw new FirebaseError(data.error.code || 'cloud-function-error', 
                            data.error.message || 'Error from cloud function');
    }

    // Validate required fields
    const missingFields = [];
    if (!data.customToken) missingFields.push('customToken');
    if (!data.uid) missingFields.push('uid');
    if (!data.email) missingFields.push('email');
    
    if (missingFields.length > 0) {
      throw new FirebaseError('invalid-response', 
        `Missing required fields in response: ${missingFields.join(', ')}`);
    }

    return {
      customToken: data.customToken,
      uid: data.uid,
      email: data.email,
      isAdmin: !!data.isAdmin,
      isVendor: !!data.isVendor,
      vendorId: data.vendorId || undefined,
      isNewUser: !!data.isNewUser,
      sessionCookie: data.sessionCookie || undefined
    };

  } catch (error: any) {
    console.error('OTP verification error:', {
      code: error.code,
      message: error.message,
      stack: error.stack
    });

    // Fallback: attempt direct HTTP call in case callable fails due to env constraints
    try {
      console.warn('Callable failed, attempting HTTP fallback...');
      const functionsUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/verifyOtp';
      const response = await fetch(functionsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            email: email.trim().toLowerCase(),
            otp: otp.trim(),
            purpose,
            eventId,
            vendorData
          }
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      const data = result.result || result;

      if (data.error) {
        throw new FirebaseError(data.error.code || 'cloud-function-error', data.error.message || 'Error from cloud function');
      }

      const missingFields = [];
      if (!data.customToken) missingFields.push('customToken');
      if (!data.uid) missingFields.push('uid');
      if (!data.email) missingFields.push('email');
      if (missingFields.length > 0) {
        throw new FirebaseError('invalid-response', `Missing required fields in response: ${missingFields.join(', ')}`);
      }

      return {
        customToken: data.customToken,
        uid: data.uid,
        email: data.email,
        isAdmin: !!data.isAdmin,
        isVendor: !!data.isVendor,
        vendorId: data.vendorId || undefined,
        isNewUser: !!data.isNewUser,
        sessionCookie: data.sessionCookie || undefined
      };
    } catch (fallbackError: any) {
      // Convert all errors to FirebaseError with proper codes
      if (fallbackError instanceof FirebaseError) {
        throw fallbackError;
      }
      throw new FirebaseError(
        fallbackError.code || error.code || 'otp-verification-failed',
        fallbackError.message || error.message || 'OTP verification failed. Please try again.'
      );
    }
  }
}
/**
 * Checks if a user has admin privileges
 * @param uid - Firebase Auth user ID
 * @returns Promise resolving to boolean admin status
 */
export const checkAdminStatus = async (email: string): Promise<boolean> => {
  // Check for role detection failure simulation (with localStorage fallback)
  if (typeof window !== 'undefined') {
    try {
      if (localStorage.getItem('simulateRoleFailure') === 'true') {
        console.error('Simulated role detection failure - admin check failed');
        throw new Error('Simulated role detection failure - admin check failed');
      }
    } catch (storageError) {
      // localStorage not available - skip simulation check
      console.warn('localStorage not available for admin simulation check:', storageError instanceof Error ? storageError.message : String(storageError));
    }
  }
  
  const usersRef = collection(db, 'users');
  const q = query(usersRef, where('email', '==', email.trim().toLowerCase()));
  const querySnapshot = await getDocs(q);
  
  if (querySnapshot.empty) return false;
  
  const userDoc = querySnapshot.docs[0];
  return userDoc.data()?.admin || userDoc.data()?.role === 'admin';
};

/**
 * Generates and sends an OTP email
 * @param email - Recipient email address
 * @param purpose - Intended use case for the OTP
 * @throws Error if preconditions aren't met
 */
export const sendEmailOTP = async (
  email: string, 
  purpose: OtpPurpose = 'REGISTRATION'
): Promise<void> => {
  const normalizedEmail = email.trim().toLowerCase();
  
  // Check if this is a test account
  if (isTestAccount(normalizedEmail)) {
    console.log('🧪 Test account detected, using fixed OTP');
    
    // Clean up any existing OTP for this email
    const otpRef = doc(db, 'emailOtps', normalizedEmail);
    await deleteDoc(otpRef).catch(() => {}); // Ignore errors if doc doesn't exist

    // Use fixed OTP for test accounts with far future expiration (never expires)
    const testOtp = getTestAccountOTP(normalizedEmail);
    const farFutureDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year from now

    // Store test OTP in Firestore
    await setDoc(otpRef, {
        otp: testOtp,
        createdAt: new Date().toISOString(),
        expiresAt: farFutureDate.toISOString(),
        verified: false,
        attempts: 0,
        purpose,
        isTestAccount: true // Mark as test account
    });

    console.log(`🧪 Test OTP set for ${normalizedEmail}: ${testOtp}`);
    return; // Skip email sending for test accounts
  }

  // Only verify user exists for login flows, not for registration flows
  if (purpose === 'LOGIN' || purpose === 'ADMIN_LOGIN' || purpose === 'VENDOR_LOGIN') {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', normalizedEmail));
      const querySnapshot = await getDocs(q);
      
      // Validate user exists for login flows
      if (querySnapshot.empty) throw new Error('No account found with this email');
      
      const userDoc = querySnapshot.docs[0];
      
      // Additional check for admin login
      if (purpose === 'ADMIN_LOGIN' && !userDoc.data()?.admin) {
          throw new Error('Admin access denied');
      }
  }

  // Clean up any existing OTP for this email
  const otpRef = doc(db, 'emailOtps', normalizedEmail);
  await deleteDoc(otpRef).catch(() => {}); // Ignore errors if doc doesn't exist

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60 * 1000);

  // Store OTP in Firestore
  await setDoc(otpRef, {
      otp,
      createdAt: new Date().toISOString(),
      expiresAt: expiresAt.toISOString(),
      verified: false,
      attempts: 0,
      purpose // Store the purpose with the OTP
  });

  // Send OTP via email service
  await EmailService.sendOTP({ email: normalizedEmail, otp });
};