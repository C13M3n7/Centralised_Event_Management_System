// functions/lib/vendor/upload-documents.js
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { logger } = require('firebase-functions');

/**
 * Upload vendor documents to Firebase Storage
 * Handles multiple files for vendor applications
 */
exports.uploadVendorDocuments = onCall(async (request) => {
  try {
    const { auth, data } = request;
    
    // Check authentication
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Must be authenticated to upload documents');
    }
    
    const { files, vendorId, eventId } = data;
    
    // Validate input
    if (!files || !Array.isArray(files) || files.length === 0) {
      throw new HttpsError('invalid-argument', 'Files array is required');
    }
    
    if (!vendorId || !eventId) {
      throw new HttpsError('invalid-argument', 'vendorId and eventId are required');
    }
    
    logger.info('[uploadVendorDocuments] Starting upload', { 
      vendorId, 
      eventId,
      fileCount: files.length,
      userId: auth.uid 
    });
    
    const bucket = admin.storage().bucket();
    const uploadResults = [];
    
    // Process each file
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const { dataUrl, fileName, fieldName } = file;
      
      if (!dataUrl || !fileName || !fieldName) {
        logger.warn('[uploadVendorDocuments] Skipping invalid file', { index: i, fileName });
        continue;
      }
      
      try {
        // Parse the data URL
        const matches = dataUrl.match(/^data:(.+);base64,(.+)$/);
        if (!matches) {
          throw new Error('Invalid data URL format');
        }
        
        const mimeType = matches[1];
        const base64Data = matches[2];
        const buffer = Buffer.from(base64Data, 'base64');
        
        // Create storage path
        const timestamp = Date.now();
        const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
        const storagePath = `vendor-documents/${vendorId}/${eventId}/${fieldName}_${timestamp}_${sanitizedFileName}`;
        
        // Upload to Firebase Storage
        const file = bucket.file(storagePath);
        await file.save(buffer, {
          metadata: {
            contentType: mimeType,
            metadata: {
              uploadedBy: auth.uid,
              vendorId: vendorId,
              eventId: eventId,
              fieldName: fieldName,
              originalFileName: fileName,
              uploadedAt: new Date().toISOString()
            }
          }
        });
        
        // Make the file publicly readable
        await file.makePublic();
        
        // Get the public URL
        const publicUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`;
        
        uploadResults.push({
          fieldName: fieldName,
          fileName: fileName,
          url: publicUrl,
          storagePath: storagePath,
          success: true
        });
        
        logger.info('[uploadVendorDocuments] File uploaded successfully', {
          fieldName,
          fileName,
          storagePath,
          publicUrl
        });
        
      } catch (fileError) {
        logger.error('[uploadVendorDocuments] Failed to upload file', {
          fieldName: file.fieldName,
          fileName: file.fileName,
          error: fileError.message
        });
        
        uploadResults.push({
          fieldName: file.fieldName,
          fileName: file.fileName,
          url: null,
          error: fileError.message,
          success: false
        });
      }
    }
    
    const successCount = uploadResults.filter(r => r.success).length;
    const failureCount = uploadResults.filter(r => !r.success).length;
    
    logger.info('[uploadVendorDocuments] Upload batch completed', {
      vendorId,
      eventId,
      totalFiles: files.length,
      successCount,
      failureCount,
      results: uploadResults
    });
    
    return {
      success: true,
      results: uploadResults,
      summary: {
        total: files.length,
        successful: successCount,
        failed: failureCount
      }
    };
    
  } catch (error) {
    logger.error('[uploadVendorDocuments] Upload failed', {
      error: error.message,
      stack: error.stack,
      auth: request.auth?.uid
    });
    
    throw new HttpsError('internal', `Upload failed: ${error.message}`);
  }
});