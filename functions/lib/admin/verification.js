const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions/v2');

/**
 * Verifies admin status through multiple verification layers
 * 
 * Verification flow:
 * 1. Check JWT token claims (fastest, no DB call)
 * 2. Return immediately if unauthenticated
 * 3. Fallback to Firestore role check (most authoritative)
 * 
 * @returns {Object} { isAdmin: boolean, via?: string } 
 * @throws {HttpsError} Only for system errors, not for failed verification
 */
exports.verifyAdmin = onCall({
  region: 'us-central1',
  cors: true,
  enforceAppCheck: true, // Enabled for better security
  memory: '256MB',
  timeoutSeconds: 30,
  minInstances: 1 // Keep warm for faster verification
}, async (request) => {
  try {
    // Log initial request context (without exposing sensitive info)
    logger.log('Admin verification request', { 
      uid: request.auth?.uid,
      ip: request.rawRequest.ip 
    });

    // --- Tier 1: JWT Token Verification ---
    // Fastest check using existing token claims
    if (request.auth?.token?.admin || request.auth?.token?.superAdmin) {
      logger.log('Admin verified via token claims', { 
        uid: request.auth.uid,
        claims: Object.keys(request.auth.token).filter(k => k.includes('admin'))
      });
      return { 
        isAdmin: true, 
        via: 'token',
        level: request.auth.token.superAdmin ? 'super-admin' : 'admin'
      };
    }

    // --- Tier 2: Early Exit for Unauthenticated ---
    if (!request.auth) {
      logger.log('Unauthenticated request');
      return { isAdmin: false };
    }

    // --- Tier 3: Firestore Role Verification ---
    // Most authoritative source but requires DB read
    logger.log('Initiating Firestore role check', { uid: request.auth.uid });
    
    const userDoc = await admin.firestore()
      .doc(`adminRoles/${request.auth.uid}`) // Separate collection for faster reads
      .get();

    const roleData = userDoc.data() || {};
    const isAdmin = ['admin', 'super-admin'].includes(roleData.role);

    logger.log('Firestore verification complete', { 
      isAdmin,
      role: roleData.role,
      lastUpdated: roleData.lastUpdated
    });

    return { 
      isAdmin,
      via: 'firestore',
      ...(isAdmin && { role: roleData.role }) // Only include if admin
    };

  } catch (error) {
    // Log full error context for debugging
    logger.error('Admin verification system error', {
      error: error.message,
      stack: error.stack,
      uid: request.auth?.uid,
      code: error.code
    });

    // Fail-safe return for verification flows
    return { 
      isAdmin: false,
      error: 'Verification service unavailable'
    };
  }
});