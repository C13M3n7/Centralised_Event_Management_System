// functions/lib/event/upload-event-files.js
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { logger } = require('firebase-functions');

/**
 * Unified upload function for all event-related files
 * Handles banner, layout, brief, venue map, and speaker photos
 */
exports.uploadEventFile = onCall(async (request) => {
  try {
    const { auth, data } = request;
    
    // Check authentication
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Must be authenticated to upload files');
    }
    
    const { dataUrl, fileName, eventId, fileType, metadata } = data;
    
    // Validate input
    if (!dataUrl || !fileName) {
      throw new HttpsError('invalid-argument', 'dataUrl and fileName are required');
    }
    
    if (!eventId) {
      throw new HttpsError('invalid-argument', 'eventId is required');
    }
    
    if (!fileType) {
      throw new HttpsError('invalid-argument', 'fileType is required (banner, layout, brief, venue-map, speaker-photo)');
    }
    
    logger.info('[uploadEventFile] Starting upload', { 
      eventId, 
      fileName,
      fileType,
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
      
      // Validate file type and size based on fileType
      let allowedTypes, maxSize, maxSizeLabel, storagePath;
      
      if (fileType === 'brief') {
        // PDF file
        allowedTypes = ['application/pdf'];
        maxSize = 10 * 1024 * 1024; // 10MB
        maxSizeLabel = '10MB';
        storagePath = 'event-briefs';
      } else {
        // Image files
        allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        maxSize = 5 * 1024 * 1024; // 5MB
        maxSizeLabel = '5MB';
        
        switch(fileType) {
          case 'banner':
            storagePath = 'event-banners';
            break;
          case 'layout':
            storagePath = 'event-layouts';
            break;
          case 'venue-map':
            storagePath = 'venue-maps';
            break;
          case 'speaker-photo':
            storagePath = 'speaker-photos';
            break;
          default:
            storagePath = 'event-files';
        }
      }
      
      if (!allowedTypes.includes(mimeType)) {
        const expectedTypes = fileType === 'brief' ? 'PDF' : 'JPEG, PNG, or WebP images';
        throw new HttpsError('invalid-argument', `Invalid file type. Only ${expectedTypes} are allowed.`);
      }
      
      if (buffer.length > maxSize) {
        throw new HttpsError('invalid-argument', `File size too large. Maximum size is ${maxSizeLabel}.`);
      }
      
      // Create storage path
      const timestamp = Date.now();
      const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
      const fullPath = `${storagePath}/${eventId}_${timestamp}_${sanitizedFileName}`;
      
      // Upload to Firebase Storage
      const file = bucket.file(fullPath);
      await file.save(buffer, {
        metadata: {
          contentType: mimeType,
          metadata: {
            uploadedBy: auth.uid,
            eventId: eventId,
            fileType: fileType,
            originalFileName: fileName,
            uploadedAt: new Date().toISOString(),
            ...metadata
          }
        }
      });
      
      // Make the file publicly readable
      await file.makePublic();
      
      // Get the public URL
      const publicUrl = `https://storage.googleapis.com/${bucket.name}/${fullPath}`;
      
      logger.info('[uploadEventFile] File uploaded successfully', {
        eventId,
        fileName,
        fileType,
        storagePath: fullPath,
        publicUrl
      });
      
      return {
        success: true,
        url: publicUrl,
        storagePath: fullPath,
        fileName: fileName,
        fileType: fileType
      };
      
    } catch (fileError) {
      logger.error('[uploadEventFile] Failed to upload file', {
        eventId,
        fileName,
        fileType,
        error: fileError.message
      });
      
      throw new HttpsError('internal', `Upload failed: ${fileError.message}`);
    }
    
  } catch (error) {
    logger.error('[uploadEventFile] Upload failed', {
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
