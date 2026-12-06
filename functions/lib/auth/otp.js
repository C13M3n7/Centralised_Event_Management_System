const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions/v2');
const {
  isTestAccount: isTestAccountConfigured,
  getTestAccountOTP
} = require('../../utils/testAccounts');

// Safety check for production environment
const isProduction = process.env.NODE_ENV === 'production' || 
                    process.env.GCLOUD_PROJECT === 'event-management-e606a-prod';

// Test accounts (fixed OTPs like test@gmail.com / 123456) are disabled in
// production so they cannot be used to authenticate there.
const isTestAccount = (email) => !isProduction && isTestAccountConfigured(email);

if (isProduction) {
  logger.warn('🚨 Test accounts are disabled in production environment.');
}

// ==============================================
// EMAIL NORMALIZATION STRATEGY
// ==============================================
// All email addresses are normalized to lowercase throughout the authentication flow
// to ensure case-insensitive login. This prevents issues where users might
// accidentally use uppercase letters when logging in or registering.
// 
// The validateInput() function normalizes all emails to lowercase before
// any database operations, ensuring consistency across the entire system.
// ==============================================

// Initialize Firebase services with enhanced configuration
const initializeFirebase = () => {
  if (!admin.apps.length) {
    try {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        databaseURL: `https://${process.env.GCLOUD_PROJECT}.firebaseio.com`,
        storageBucket: `${process.env.GCLOUD_PROJECT}.appspot.com`
      });
      logger.log('Firebase Admin initialized with project:', process.env.GCLOUD_PROJECT);
    } catch (error) {
      logger.error('Firebase initialization failed', { error: error.message });
      throw new Error('Service initialization failed');
    }
  }
  return {
    db: admin.firestore(),
    auth: admin.auth()
  };
};

const { db, auth } = initializeFirebase();

/**
 * Central OTP Verification Handler
 * 
 * Flow:
 * 1. Validates input parameters
 * 2. Verifies OTP against stored record
 * 3. Routes to appropriate workflow based on purpose
 * 4. Returns standardized auth response
 * 
 * Security Features:
 * - Input sanitization
 * - OTP attempt limiting
 * - Purpose validation
 * - Automatic OTP cleanup
 */
exports.verifyOtp = onCall({
  region: 'us-central1',
  cors: true,
  enforceAppCheck: false, // Allow unauthenticated access for OTP verification
  memory: '1GB',
  timeoutSeconds: 120,
  invoker: 'public'
}, async (request) => {
  // Input validation pipeline
  const validateInput = () => {
    if (!request.data) {
      throw new HttpsError('invalid-argument', 'Request payload required');
    }

    const { email, otp, purpose } = request.data;
    
    if (!email || !otp || !purpose) {
      throw new HttpsError('invalid-argument', 'Email, OTP and purpose required');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpsError('invalid-argument', 'Invalid email format');
    }

    if (!/^\d{6}$/.test(otp)) {
      throw new HttpsError('invalid-argument', 'OTP must be 6 digits');
    }

    return {
      email: email.trim().toLowerCase(),
      otp,
      purpose
    };
  };

  // Main verification workflow
  try {
    const { email, otp, purpose } = validateInput();
    logger.log('OTP verification initiated', { email, purpose });

    // OTP Verification Steps
    const otpRef = db.collection('emailOtps').doc(email);
    const otpDoc = await otpRef.get();

    // For test accounts, allow OTP verification even if document doesn't exist
    if (!otpDoc.exists && !isTestAccount(email)) {
      throw new HttpsError('not-found', 'OTP not found');
    }

    const otpData = otpDoc.exists ? otpDoc.data() : {};
    await verifyOtpValidity(otpRef, otpData, otp, purpose, email);

    // Route to appropriate handler
    const result = await routeVerificationFlow(request, email, purpose);
    
    // Only delete OTP for non-test accounts (test accounts keep their OTPs)
    if (!isTestAccount(email)) {
      await otpRef.delete();
    }

    return formatAuthResponse(result, email);

  } catch (error) {
    logger.error('OTP verification failed', {
      error: error.message,
      code: error.code,
      stack: error.stack
    });

    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', 'Authentication service unavailable');
  }
});

// --- Core Verification Functions ---

/**
 * Validates OTP against stored record with security checks
 */
async function verifyOtpValidity(otpRef, otpData, submittedOtp, purpose, email) {
  // Special handling for test accounts
  if (isTestAccount(email)) {
    logger.log('🧪 Test account OTP verification', { 
      email, 
      purpose,
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString()
    });
    
    const expectedTestOtp = getTestAccountOTP(email);
    if (submittedOtp !== expectedTestOtp) {
      logger.warn('🚨 Invalid test OTP attempt', { 
        email, 
        submittedOtp: submittedOtp.substring(0, 2) + '****', // Partial log for security
        expectedOtp: expectedTestOtp.substring(0, 2) + '****'
      });
      throw new HttpsError('permission-denied', 'Invalid test OTP');
    }
    
    // Test accounts don't have expiration or attempt limits
    logger.log('🧪 Test account OTP verified successfully', { 
      email, 
      purpose,
      success: true,
      timestamp: new Date().toISOString()
    });
    return;
  }

  // Regular OTP validation for non-test accounts
  // Expiration check
  if (new Date(otpData.expiresAt) < new Date()) {
    await otpRef.delete();
    throw new HttpsError('deadline-exceeded', 'OTP expired');
  }

  // Purpose validation
  if (otpData.purpose !== purpose) {
    throw new HttpsError('permission-denied', 'OTP purpose mismatch');
  }

  // Attempt tracking
  const attempts = (otpData.attempts || 0) + 1;
  if (otpData.otp !== submittedOtp) {
    await otpRef.update({ attempts });
    
    if (attempts >= 3) {
      await otpRef.delete();
      throw new HttpsError('permission-denied', 'Too many attempts');
    }
    throw new HttpsError('permission-denied', 'Invalid OTP');
  }
}

/**
 * Routes verification to appropriate workflow handler
 */
async function routeVerificationFlow(request, email, purpose) {
  switch (purpose) {
    case 'VENDOR_REGISTRATION':
      return handleVendorRegistration(request, email);
    case 'LOYALTY_REGISTRATION':
      return handleLoyaltyRegistration(email);
    case 'ADMIN_LOGIN':
    case 'VENDOR_LOGIN':
    case 'LOGIN':
      return handleLoginFlow(request, email, purpose);
    case 'REGISTRATION':
      return handleRegistrationFlow(email);
    default:
      throw new HttpsError('invalid-argument', 'Unsupported purpose');
  }
}

/**
 * Standardizes authentication response format
 */
function formatAuthResponse(result, email) {
  const baseResponse = {
    customToken: result.customToken || null,
    sessionCookie: result.sessionCookie || null,
    uid: result.uid || null,
    email: email,
    isAdmin: result.isAdmin || false,
    isVendor: result.isVendor || false,
    vendorId: result.vendorId || null,
    eventId: result.eventId || null,
    isNewUser: result.isNewUser || false,
    role: result.role || 'user'
  };

  logger.log('Auth response prepared', { 
    uid: baseResponse.uid,
    role: baseResponse.role 
  });
  return baseResponse;
}

// --- Workflow Handlers ---

async function handleLoginFlow(request, email, purpose) {
  logger.log('Processing login', { email, purpose });

  const userSnapshot = await db.collection('users')
    .where('email', '==', email)
    .limit(1)
    .get();

  if (userSnapshot.empty) {
    throw new HttpsError('not-found', 'Account not found');
  }

  const userDoc = userSnapshot.docs[0];
  const userData = userDoc.data();

  // Role-based access control
  validateRoleAccess(purpose, userData);

  // Update login timestamp
  await userDoc.ref.update({
    lastLogin: admin.firestore.FieldValue.serverTimestamp()
  });

  // Prepare auth claims
  const claims = buildAuthClaims(userData);
  await auth.setCustomUserClaims(userDoc.id, claims);

  // Generate tokens
  const tokens = await generateAuthTokens(userDoc.id, claims);
  return { ...tokens, uid: userDoc.id };
}

async function handleVendorRegistration(request, email) {
  logger.log('Vendor registration initiated', { email });
  
  // Check if this is admin-created vendor or self-registration
  const isAdminCreated = request.auth?.token?.admin;
  const { eventId, vendorData } = request.data || {};
  
  if (isAdminCreated) {
    // Admin creating vendor for specific event
    if (!eventId) {
      throw new HttpsError('invalid-argument', 'Event ID required for admin-created vendors');
    }

    // Create vendor account
    const userRecord = await auth.createUser({ 
      email, 
      emailVerified: true 
    });

    // Create vendor document
    const vendorRef = db.collection('events').doc(eventId)
      .collection('vendors').doc();
    
    await vendorRef.set({
      userId: userRecord.uid,
      contactEmail: email,
      eventId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'pending',
      ...vendorData
    });

    // Set vendor claims
    const claims = {
      role: 'vendor',
      vendorId: vendorRef.id,
      eventId
    };
    await auth.setCustomUserClaims(userRecord.uid, claims);

  // Create user document
  await db.collection('users').doc(userRecord.uid).set({
    email,
    displayEmail: email, // Store display email (will be updated by client if needed)
    role: 'vendor',
    vendorId: vendorRef.id,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

    return {
      ...claims,
      customToken: await auth.createCustomToken(userRecord.uid),
      uid: userRecord.uid
    };
  } else {
    // Self-registration as vendor applicant
    logger.log('Creating vendor applicant account', { email });
    
    const userRecord = await auth.createUser({
      email,
      emailVerified: true
    });

    const claims = {
      role: 'vendor-applicant'
    };
    await auth.setCustomUserClaims(userRecord.uid, claims);

    await db.collection('users').doc(userRecord.uid).set({
      email,
      role: 'vendor-applicant',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      profileComplete: false,
      authMethod: 'EMAIL',
      verified: true
    });

    logger.log('Vendor applicant account created', { uid: userRecord.uid });

    return {
      ...claims,
      customToken: await auth.createCustomToken(userRecord.uid),
      uid: userRecord.uid,
      isNewUser: true,
      isVendor: false // They're applicant, not approved vendor yet
    };
  }
}

async function handleRegistrationFlow(email) {
  // Check if user already exists
  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(email);
    logger.log('User already exists, using existing account', { uid: userRecord.uid });
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      // User doesn't exist, create new one
      userRecord = await auth.createUser({
        email,
        emailVerified: true
      });
      logger.log('Created new user', { uid: userRecord.uid });
    } else {
      throw error;
    }
  }

  // Update or create user document
  try {
    await db.collection('users').doc(userRecord.uid).set({
      email,
      displayEmail: email, // Store display email (will be updated by client if needed)
      role: 'user',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    logger.log('Successfully created/updated user document in Firestore', { uid: userRecord.uid, email });
  } catch (firestoreError) {
    logger.error('Failed to create user document in Firestore', { 
      uid: userRecord.uid, 
      email,
      error: firestoreError.message 
    });
    throw new HttpsError('internal', 'Failed to create user document');
  }

  return {
    customToken: await auth.createCustomToken(userRecord.uid),
    uid: userRecord.uid,
    isNewUser: true
  };
}

async function handleLoyaltyRegistration(email) {
  // Check if user already exists
  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(email);
    logger.log('User already exists, using existing account', { uid: userRecord.uid });
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      // User doesn't exist, create new one
      userRecord = await auth.createUser({
        email,
        emailVerified: true
      });
      logger.log('Created new user', { uid: userRecord.uid });
    } else {
      throw error;
    }
  }

  const claims = {
    role: 'user',
    loyaltyMember: true
  };
  await auth.setCustomUserClaims(userRecord.uid, claims);

  // Update or create user document
  try {
    await db.collection('users').doc(userRecord.uid).set({
      email,
      displayEmail: email, // Store display email (will be updated by client if needed)
      role: 'user',
      loyaltyMember: true,
      points: 0,
      tier: 'bronze',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      profileComplete: false
    });
    logger.log('Successfully created user document in Firestore', { uid: userRecord.uid, email });
  } catch (firestoreError) {
    logger.error('Failed to create user document in Firestore', { 
      uid: userRecord.uid, 
      email,
      error: firestoreError.message 
    });
    throw new HttpsError('internal', 'Failed to create user document');
  }

  return {
    ...claims,
    customToken: await auth.createCustomToken(userRecord.uid),
    uid: userRecord.uid,
    isNewUser: true
  };
}

// --- Helper Functions ---

function validateRoleAccess(purpose, userData) {
  switch (purpose) {
    case 'ADMIN_LOGIN':
      if (!userData.admin && !userData.superAdmin) {
        throw new HttpsError('permission-denied', 'Admin access required');
      }
      break;
    case 'VENDOR_LOGIN':
      if (userData.role !== 'vendor') {
        throw new HttpsError('permission-denied', 'Vendor account required');
      }
      break;
  }
}

function buildAuthClaims(userData) {
  return {
    role: userData.role,
    email: userData.email,
    ...(userData.admin && { admin: true }),
    ...(userData.superAdmin && { superAdmin: true }),
    ...(userData.role === 'vendor' && { vendor: true })
  };
}

async function generateAuthTokens(uid, claims) {
  const customToken = await auth.createCustomToken(uid, claims);
  
  try {
    const sessionCookie = await auth.createSessionCookie(customToken, {
      expiresIn: 60 * 60 * 24 * 5 * 1000 // 5 days
    });
    return { customToken, sessionCookie };
  } catch (error) {
    logger.error('Session cookie creation failed', error);
    return { customToken };
  }
}