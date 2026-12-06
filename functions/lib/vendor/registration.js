// functions/lib/vendor/registration.js
const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');

// functions/lib/vendor/registration.js
exports.verifyVendorEmail = onCall({
  region: 'us-central1',
  cors: true,
  enforceAppCheck: false,
  allowUnauthenticated: false,
}, async (request) => {
  if (!request.auth || !request.auth.token.admin) {
    throw new HttpsError('permission-denied', 'Admin access required');
  }

  const { email, eventId } = request.data;
  if (!email || !eventId) {
    throw new HttpsError('invalid-argument', 'Email and event ID required');
  }

  try {
    // 1. Create/get auth record
    let user;
    try {
      user = await admin.auth().getUserByEmail(email);
    } catch (error) {
      if (error.code === 'auth/user-not-found') {
        user = await admin.auth().createUser({ 
          email,
          emailVerified: true 
        });
      } else {
        throw error;
      }
    }

    // 2. Set vendor claims
    await admin.auth().setCustomUserClaims(user.uid, {
      vendor: true,
      verified: true,
      admin: false,
      vendorId: user.uid,
      eventId
    });

    // 3. Create user document
    await admin.firestore().collection('users').doc(user.uid).set({
      email,
      role: 'vendor',
      verified: true,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lastUpdated: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    // 4. Create event-specific vendor document
    const vendorData = {
      userId: user.uid,
      email: email,
      eventId: eventId,
      businessName: 'New Vendor', // Default name
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    };

    await admin.firestore()
      .collection('events')
      .doc(eventId)
      .collection('vendors')
      .doc(user.uid)
      .set(vendorData, { merge: true });

    return { 
      success: true, 
      uid: user.uid,
      email: user.email,
      eventId: eventId
    };

  } catch (error) {
    console.error('Vendor verification error:', error);
    throw new HttpsError('internal', error.message || 'Vendor verification failed');
  }
});