// functions/lib/user/upload-qr.js
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');

/**
 * Cloud Function to upload QR code to Firebase Storage
 * This runs server-side where Storage is available
 */
exports.uploadQRToStorage = onCall(async (request) => {
  const startTime = Date.now();
  
  try {
    // Get auth context
    const { auth, data } = request;
    
    if (!auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }
    
    const { qrDataUrl, paymentId } = data;
    
    if (!qrDataUrl || !paymentId) {
      throw new HttpsError('invalid-argument', 'qrDataUrl and paymentId are required');
    }
    
    if (!qrDataUrl.startsWith('data:image/png;base64,')) {
      throw new HttpsError('invalid-argument', 'qrDataUrl must be a base64 PNG data URL');
    }
    
    logger.info('[uploadQRToStorage] Starting upload', { paymentId, userId: auth.uid });
    
    // Extract base64 data (remove data:image/png;base64, prefix)
    const base64Data = qrDataUrl.split(',')[1];
    const buffer = Buffer.from(base64Data, 'base64');
    
    // Get Storage bucket
    const bucket = admin.storage().bucket();
    
    // Create file reference
    const fileName = `qr-codes/ticket-${paymentId}-${Date.now()}.png`;
    const file = bucket.file(fileName);
    
    // Upload the buffer
    await file.save(buffer, {
      metadata: {
        contentType: 'image/png',
        metadata: {
          paymentId,
          userId: auth.uid,
          uploadedAt: new Date().toISOString()
        }
      },
      public: true // Make publicly accessible
    });
    
    // Get public URL
    const publicUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;
    
    logger.info('[uploadQRToStorage] Upload successful', { 
      paymentId, 
      publicUrl,
      duration: Date.now() - startTime 
    });
    
    return { 
      success: true, 
      url: publicUrl 
    };
    
  } catch (error) {
    logger.error('[uploadQRToStorage] Upload failed', {
      error: error.message,
      duration: Date.now() - startTime
    });
    
    if (error instanceof HttpsError) {
      throw error;
    }
    
    throw new HttpsError('internal', `Failed to upload QR code: ${error.message}`);
  }
});
