const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { logger } = require('firebase-functions');

/**
 * Firebase Cloud Function to upload menu item images
 * Handles image validation and storage
 */
exports.uploadMenuImage = onCall(async (request) => {
  try {
    const { auth, data } = request;

    // Authentication check
    if (!auth) {
      throw new HttpsError(
        'unauthenticated',
        'User must be authenticated to upload menu images'
      );
    }

    const { imageData, vendorId, eventId, itemId } = data;

    // Validate required fields
    if (!imageData) {
      throw new HttpsError('invalid-argument', 'Image data is required');
    }

    if (!vendorId) {
      throw new HttpsError('invalid-argument', 'Vendor ID is required');
    }

    if (!eventId) {
      throw new HttpsError('invalid-argument', 'Event ID is required');
    }

    logger.info('[uploadMenuImage] Starting upload', {
      vendorId,
      eventId,
      itemId: itemId || 'new',
      userId: auth.uid
    });

    // Verify user has permission to upload for this vendor
    const userDoc = await admin.firestore().collection('users').doc(auth.uid).get();
    const isAdmin = userDoc.exists && userDoc.data().role === 'Admin';
    
    if (!isAdmin && auth.uid !== vendorId) {
      throw new HttpsError(
        'permission-denied',
        'You do not have permission to upload images for this vendor'
      );
    }

    const bucket = admin.storage().bucket();

    try {
      // Parse the data URL
      const matches = imageData.match(/^data:(.+);base64,(.+)$/);
      if (!matches) {
        throw new Error('Invalid data URL format');
      }

      const mimeType = matches[1];
      const base64Data = matches[2];
      const buffer = Buffer.from(base64Data, 'base64');

      // Validate image type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(mimeType)) {
        throw new HttpsError(
          'invalid-argument',
          'Invalid image type. Only JPEG, PNG, and WebP images are allowed.'
        );
      }

      // Validate file size (max 5MB)
      if (buffer.length > 5 * 1024 * 1024) {
        throw new HttpsError(
          'invalid-argument',
          'Image size exceeds 5MB limit'
        );
      }

      // Generate unique filename
      const timestamp = Date.now();
      const storagePath = itemId 
        ? `menu-items/${vendorId}/${eventId}/${itemId}_${timestamp}.jpg`
        : `menu-items/${vendorId}/${eventId}/temp_${timestamp}.jpg`;

      // Upload to Firebase Storage
      const file = bucket.file(storagePath);
      await file.save(buffer, {
        metadata: {
          contentType: mimeType,
          metadata: {
            vendorId: vendorId,
            eventId: eventId,
            itemId: itemId || 'temp',
            uploadedBy: auth.uid,
            uploadedAt: new Date().toISOString()
          }
        }
      });

      // Make file publicly accessible
      await file.makePublic();

      // Get public URL
      const publicUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`;

      logger.info('[uploadMenuImage] Menu image uploaded successfully', {
        vendorId,
        eventId,
        itemId: itemId || 'new',
        storagePath,
        publicUrl,
        size: buffer.length
      });

      return {
        success: true,
        imageUrl: publicUrl,
        filename: storagePath,
        message: 'Menu image uploaded successfully'
      };

    } catch (fileError) {
      logger.error('[uploadMenuImage] Failed to upload menu image', {
        vendorId,
        eventId,
        error: fileError.message
      });

      throw new HttpsError('internal', `Upload failed: ${fileError.message}`);
    }

  } catch (error) {
    logger.error('[uploadMenuImage] Upload failed', {
      error: error.message,
      stack: error.stack,
      auth: request.auth?.uid
    });

    // Re-throw HttpsError as-is, wrap other errors
    if (error instanceof HttpsError) {
      throw error;
    }

    throw new HttpsError('internal', `Failed to upload menu image: ${error.message}`);
  }
});
