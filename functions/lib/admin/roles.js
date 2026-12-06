const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions/v2");
const { FieldValue } = require("firebase-admin/firestore");

// Helper to verify admin status from auth token
const verifyAdmin = (context) => {
  if (!context?.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required');
  }

  // Support multiple admin claim formats for flexibility
  const isAdmin = context.auth.token.admin || 
                 context.auth.token.superAdmin || 
                 context.auth.token.level === 'super-admin';

  if (!isAdmin) {
    throw new HttpsError('permission-denied', 'Admin access required');
  }
};

/**
 * Creates or upgrades a user to admin status
 * @param {string} email - User email to make admin
 * @returns {Promise<Object>} Operation result
 */
exports.createAdminUser = onCall({
  region: 'us-central1',
  cors: true,
  memory: '256MB',
  timeoutSeconds: 60,
  enforceAppCheck: false,
  allowUnauthenticated: false, // Changed to require auth
}, async (request) => {
  try {
    verifyAdmin(request);

    const { email } = request.data;
    if (!email || !email.includes('@')) {
      throw new HttpsError('invalid-argument', 'Valid email required');
    }

    // Get or create user
    let user;
    try {
      user = await admin.auth().getUserByEmail(email);
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        user = await admin.auth().createUser({ email });
      } else {
        throw error;
      }
    }

    // Set admin claims
    await admin.auth().setCustomUserClaims(user.uid, { 
      ...user.customClaims,
      admin: true,
      superAdmin: true,
      level: 'super-admin'
    });
    
    // Update user document
    await admin.firestore().collection('users').doc(user.uid).set({
      email,
      admin: true,
      superAdmin: true,
      role: 'super-admin',
      createdAt: FieldValue.serverTimestamp(),
      lastUpdated: FieldValue.serverTimestamp()
    }, { merge: true });

    logger.log(`Admin created: ${email}`);
    return { 
      success: true,
      uid: user.uid,
      email: user.email
    };

  } catch (error) {
    logger.error('Admin creation failed', error);
    throw new HttpsError('internal', 'Admin creation failed');
  }
});

/**
 * Promotes or demotes a user's admin status
 * @param {string} targetEmail - User email to modify
 * @param {string} targetUid - User UID for verification
 * @param {string} action - 'promote' or 'demote'
 */
exports.manageAdminRole = onCall({
  region: 'us-central1',
  cors: true,
  memory: '256MB',
  timeoutSeconds: 60,
  enforceAppCheck: false,
  allowUnauthenticated: false, // Changed to require auth
}, async (request) => {
  try {
    verifyAdmin(request);

    const { targetEmail, targetUid, action } = request.data;
    
    if (!targetEmail || !targetUid || !['promote', 'demote'].includes(action)) {
      throw new HttpsError('invalid-argument', 'Invalid parameters');
    }

    // Get or create user if promoting
    let targetUser;
    try {
      targetUser = await admin.auth().getUserByEmail(targetEmail);
    } catch (error) {
      if (error.code === 'auth/user-not-found' && action === 'promote') {
        targetUser = await admin.auth().createUser({ email: targetEmail });
      } else {
        throw error;
      }
    }

    // Verify UID matches email for security
    if (targetUser.uid !== targetUid) {
      throw new HttpsError('failed-precondition', 'UID/email mismatch');
    }

    // Prevent self-modification
    if (targetUser.uid === request.auth.uid) {
      throw new HttpsError('failed-precondition', 'Cannot modify own role');
    }

    // Update claims
    await admin.auth().setCustomUserClaims(targetUser.uid, { 
      ...(targetUser.customClaims || {}),
      admin: action === 'promote',
      superAdmin: action === 'promote',
      level: action === 'promote' ? 'super-admin' : undefined
    });
    
    // Sync with Firestore
    await admin.firestore().collection('users').doc(targetUser.uid).set({
      admin: action === 'promote',
      superAdmin: action === 'promote',
      lastUpdated: FieldValue.serverTimestamp()
    }, { merge: true });

    logger.log(`User ${targetEmail} ${action}d`);
    return { 
      success: true,
      email: targetUser.email,
      newRole: action === 'promote' ? 'admin' : 'user'
    };

  } catch (error) {
    logger.error('Role management failed', error);
    throw new HttpsError('internal', 'Role update failed');
  }
});

/**
 * Lists all users with their admin status
 * @returns {Promise<Object>} List of users with roles
 */
exports.listUsers = onCall({
  region: 'us-central1',
  cors: true,
  memory: '512MB', // Increased for larger user bases
  timeoutSeconds: 60,
  enforceAppCheck: false,
  allowUnauthenticated: false,
}, async (request) => {
  try {
    verifyAdmin(request);
    
    const { users } = await admin.auth().listUsers(1000);
    
    return {
      count: users.length,
      users: users.map(user => ({
        uid: user.uid,
        email: user.email,
        isAdmin: !!user.customClaims?.admin,
        role: user.customClaims?.level || 'user'
      }))
    };
  } catch (error) {
    logger.error('User listing failed', error);
    throw new HttpsError('internal', 'Failed to list users');
  }
});