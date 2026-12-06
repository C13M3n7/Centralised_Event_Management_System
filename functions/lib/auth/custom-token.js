const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions/v2');

/**
 * Generates a Firebase custom token with role-based claims
 * 
 * Flow:
 * 1. Validates email input
 * 2. Gets or creates user account
 * 3. Checks admin status from Firestore
 * 4. Generates token with custom claims
 * 
 * @param {string} email - User email address
 * @returns {Object} { token: string } Custom auth token
 * @throws {HttpsError} For invalid requests or system failures
 */
exports.createCustomToken = onCall({
  region: 'us-central1',
  cors: true,
  memory: '256MB',
  timeoutSeconds: 60,
  enforceAppCheck: true, // Enabled for security
  allowUnauthenticated: false, // Must be called by authenticated user
}, async (request) => {
  // Input validation
  const email = request.data?.email?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Valid email is required');
  }

  try {
    logger.log('Initiating custom token generation', { 
      requestor: request.auth?.uid,
      targetEmail: email 
    });

    // Get or create user account
    let userRecord;
    try {
      userRecord = await admin.auth().getUserByEmail(email);
      logger.log('Found existing user', { uid: userRecord.uid });
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        userRecord = await admin.auth().createUser({ 
          email,
          emailVerified: false 
        });
        logger.log('Created new user', { uid: userRecord.uid });
      } else {
        throw error;
      }
    }

    // Verify admin status from authoritative source
    const userDoc = await admin.firestore()
      .doc(`users/${userRecord.uid}`)
      .get();

    const isAdmin = userDoc.exists && 
                   userDoc.data().role === 'super-admin';

    // Prepare custom claims
    const additionalClaims = {
      isAdmin,
      emailVerified: userRecord.emailVerified || false,
      createdAt: Date.now()
    };

    // Generate and return token
    const token = await admin.auth().createCustomToken(
      userRecord.uid, 
      additionalClaims
    );

    logger.log('Successfully generated custom token', { 
      uid: userRecord.uid,
      isAdmin,
      tokenLength: token.length 
    });

    return { token };

  } catch (error) {
    logger.error('Custom token generation failed', {
      error: error.message,
      code: error.code,
      stack: error.stack,
      email: email,
      requestor: request.auth?.uid
    });

    // Security consideration: Don't reveal specific error details
    throw new HttpsError('internal', 'Authentication service unavailable');
  }
});