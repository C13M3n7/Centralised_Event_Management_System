// functions/lib/event/delete-event-file.js
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getStorage } = require('firebase-admin/storage');
const { logger } = require('firebase-functions/v2');

/**
 * Cloud Function to delete event files from Firebase Storage
 * Uses direct HTTP call with Authorization header to bypass Firebase SDK issues
 */
exports.deleteEventFile = onCall(async (request) => {
  try {
    logger.info('📥 Received delete request', { 
      fileUrl: request.data?.fileUrl,
      hasAuth: !!request.auth 
    });

    // Verify authentication
    if (!request.auth) {
      logger.warn('⚠️ Unauthenticated delete attempt');
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    // Get file URL from request
    const { fileUrl } = request.data;

    if (!fileUrl || typeof fileUrl !== 'string') {
      logger.warn('⚠️ Invalid file URL:', fileUrl);
      throw new HttpsError('invalid-argument', 'Valid file URL is required');
    }

    // Don't try to delete data URLs (preview images)
    if (fileUrl.startsWith('data:')) {
      logger.info('ℹ️ Skipping delete for data URL');
      return { 
        success: true, 
        message: 'Data URL skipped (no server file to delete)' 
      };
    }

    // Extract storage path from URL
    // URL format: https://storage.googleapis.com/{bucket}/...
    // or https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{path}
    let storagePath;
    
    if (fileUrl.includes('storage.googleapis.com')) {
      // Format: https://storage.googleapis.com/bucket/path/to/file.jpg
      const bucket = fileUrl.match(/storage\.googleapis\.com\/([^/]+)\//)?.[1];
      if (bucket) {
        storagePath = fileUrl.split(`${bucket}/`)[1];
      }
    } else if (fileUrl.includes('firebasestorage.googleapis.com')) {
      // Format: https://firebasestorage.googleapis.com/v0/b/bucket/o/path%2Fto%2Ffile.jpg
      const pathMatch = fileUrl.match(/\/o\/(.+?)(\?|$)/);
      if (pathMatch) {
        storagePath = decodeURIComponent(pathMatch[1]);
      }
    }

    if (!storagePath) {
      logger.warn('⚠️ Could not extract storage path from URL:', fileUrl);
      throw new HttpsError('invalid-argument', 'Invalid file URL format');
    }

    logger.info('🗑️ Deleting file from storage:', storagePath);

    // Delete file from Firebase Storage (server-side)
    const bucket = getStorage().bucket();
    const file = bucket.file(storagePath);
    
    // Check if file exists
    const [exists] = await file.exists();
    if (!exists) {
      logger.warn('⚠️ File does not exist:', storagePath);
      return {
        success: true,
        message: 'File already deleted or does not exist'
      };
    }

    // Delete the file
    await file.delete();
    
    logger.info('✅ File deleted successfully:', storagePath);

    return {
      success: true,
      message: 'File deleted successfully',
      deletedPath: storagePath
    };

  } catch (error) {
    logger.error('❌ Error deleting file:', error);
    
    // Don't expose internal error details to client
    if (error instanceof HttpsError) {
      throw error;
    }
    
    throw new HttpsError('internal', 'Failed to delete file');
  }
});
