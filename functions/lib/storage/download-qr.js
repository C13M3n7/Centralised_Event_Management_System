// functions/lib/storage/download-qr.js
const { onRequest } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');

/**
 * Cloud Function to download QR code images from Firebase Storage
 * This bypasses CORS issues when downloading from the browser
 * 
 * @param {string} fileName - The file name in storage (table_qr/{fileName})
 * @returns {blob} - The image file
 */
exports.downloadTableQR = onRequest(
  {
    cors: ['https://cityservicesevent.com', 'https://www.cityservicesevent.com'],
    maxInstances: 10,
    memory: '256MB',
    timeoutSeconds: 30,
  },
  async (req, res) => {
    try {
      // Only allow GET requests
      if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
      }

      // Get fileName from query parameter
      const { fileName } = req.query;

      if (!fileName) {
        logger.warn('Download request missing fileName parameter');
        return res.status(400).json({ error: 'fileName parameter is required' });
      }

      // Validate fileName format (security check)
      if (!/^table-\d+-[A-Z0-9]+\.png$/.test(fileName)) {
        logger.warn('Invalid fileName format:', fileName);
        return res.status(400).json({ error: 'Invalid file name format' });
      }

      logger.info('Downloading table QR:', fileName);

      // Get the file from Firebase Storage
      const bucket = admin.storage().bucket();
      const filePath = `table_qr/${fileName}`;
      const file = bucket.file(filePath);

      // Check if file exists
      const [exists] = await file.exists();
      if (!exists) {
        logger.warn('File not found:', filePath);
        return res.status(404).json({ error: 'File not found' });
      }

      // Get the file metadata
      const [metadata] = await file.getMetadata();
      
      // Set response headers
      res.set({
        'Content-Type': metadata.contentType || 'image/png',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'public, max-age=3600',
      });

      // Stream the file to the response
      const stream = file.createReadStream();
      
      stream.on('error', (error) => {
        logger.error('Stream error:', error);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Error streaming file' });
        }
      });

      stream.pipe(res);

      logger.info('Successfully served file:', fileName);
    } catch (error) {
      logger.error('Error downloading table QR:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  }
);

/**
 * Cloud Function to get a signed URL for a table QR code
 * This provides a temporary URL that can be used to download the file
 * 
 * @param {string} fileName - The file name in storage (table_qr/{fileName})
 * @returns {object} - Object containing the signed URL
 */
exports.getTableQRDownloadUrl = onRequest(
  {
    cors: ['https://cityservicesevent.com', 'https://www.cityservicesevent.com'],
    maxInstances: 10,
    memory: '256MB',
    timeoutSeconds: 30,
  },
  async (req, res) => {
    try {
      // Only allow POST requests
      if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
      }

      // Get fileName from request body
      const { fileName } = req.body;

      if (!fileName) {
        logger.warn('Download URL request missing fileName parameter');
        return res.status(400).json({ error: 'fileName is required' });
      }

      // Validate fileName format (security check)
      if (!/^table-\d+-[A-Z0-9]+\.png$/.test(fileName)) {
        logger.warn('Invalid fileName format:', fileName);
        return res.status(400).json({ error: 'Invalid file name format' });
      }

      logger.info('Generating signed URL for table QR:', fileName);

      // Get the file from Firebase Storage
      const bucket = admin.storage().bucket();
      const filePath = `table_qr/${fileName}`;
      const file = bucket.file(filePath);

      // Check if file exists
      const [exists] = await file.exists();
      if (!exists) {
        logger.warn('File not found:', filePath);
        return res.status(404).json({ error: 'File not found' });
      }

      // Generate signed URL (valid for 1 hour)
      const [signedUrl] = await file.getSignedUrl({
        action: 'read',
        expires: Date.now() + 60 * 60 * 1000, // 1 hour
      });

      logger.info('Successfully generated signed URL for:', fileName);
      
      return res.status(200).json({ 
        downloadUrl: signedUrl,
        fileName,
        expiresIn: 3600 // seconds
      });
    } catch (error) {
      logger.error('Error generating signed URL:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }
);
