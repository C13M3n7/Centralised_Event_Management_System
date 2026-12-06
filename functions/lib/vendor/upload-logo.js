// functions/lib/vendor/upload-logo.js
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { logger } = require('firebase-functions');

/**
 * Upload vendor logo to Firebase Storage
 * Handles logo uploads for vendor profile setup
 */
exports.uploadVendorLogo = onCall(async (request) => {
  try {
    const { auth, data } = request;
    
    // Check authentication
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Must be authenticated to upload logo');
    }
    
    const { dataUrl, fileName, vendorId } = data;
    
    // Validate input
    if (!dataUrl || !fileName) {
      throw new HttpsError('invalid-argument', 'dataUrl and fileName are required');
    }
    
    if (!vendorId) {
      throw new HttpsError('invalid-argument', 'vendorId is required');
    }
    
    logger.info('[uploadVendorLogo] Starting upload', { 
      vendorId, 
      fileName,
      userId: auth.uid 
    });
    
    const bucket = admin.storage().bucket();
    
    try {
      // Parse the data URL
      const matches = dataUrl.match(/^data:(.+);base64,(.+)$/);
      if (!matches) {
        throw new Error('Invalid data URL format');
      }
      
      const mimeType = matches[1];
      const base64Data = matches[2];
      const buffer = Buffer.from(base64Data, 'base64');
      
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(mimeType)) {
        throw new HttpsError('invalid-argument', 'Invalid file type. Only JPEG, PNG, and WebP images are allowed.');
      }
      
      // Validate file size (max 5MB)
      if (buffer.length > 5 * 1024 * 1024) {
        throw new HttpsError('invalid-argument', 'File size too large. Maximum size is 5MB.');
      }
      
      // Create storage path
      const timestamp = Date.now();
      const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
      const storagePath = `vendor-logos/${vendorId}_${timestamp}_${sanitizedFileName}`;
      
      // Upload to Firebase Storage
      const file = bucket.file(storagePath);
      await file.save(buffer, {
        metadata: {
          contentType: mimeType,
          metadata: {
            uploadedBy: auth.uid,
            vendorId: vendorId,
            originalFileName: fileName,
            uploadedAt: new Date().toISOString(),
            purpose: 'vendor-logo'
          }
        }
      });
      
      // Make the file publicly readable
      await file.makePublic();
      
      // Get the public URL
      const publicUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`;
      
      logger.info('[uploadVendorLogo] Logo uploaded successfully', {
        vendorId,
        fileName,
        storagePath,
        publicUrl
      });
      
      return {
        success: true,
        url: publicUrl,
        storagePath: storagePath,
        fileName: fileName
      };
      
    } catch (fileError) {
      logger.error('[uploadVendorLogo] Failed to upload logo', {
        vendorId,
        fileName,
        error: fileError.message
      });
      
      throw new HttpsError('internal', `Upload failed: ${fileError.message}`);
    }
    
  } catch (error) {
    logger.error('[uploadVendorLogo] Upload failed', {
      error: error.message,
      stack: error.stack,
      auth: request.auth?.uid
    });
    
    // Re-throw HttpsError as-is, wrap other errors
    if (error instanceof HttpsError) {
      throw error;
    }
    
    throw new HttpsError('internal', `Upload failed: ${error.message}`);
  }
});