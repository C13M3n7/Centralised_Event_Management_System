 // index.js - Optimized Firebase Functions Setup
const { logger } = require('firebase-functions/v2');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const { onRequest } = require('firebase-functions/v2/https');

// ======================
// 1. Firebase Admin Setup
// ======================
try {
  // Automatic credentials (recommended for Firebase-hosted functions)
  admin.initializeApp();
  logger.log('Firebase Admin initialized using automatic credentials');
} catch (error) {
  logger.error('Fatal Error: Failed to initialize Firebase Admin', error);
  process.exit(1); // Exit if initialization fails
}

// ======================
// 2. Global Configuration
// ======================
const globalConfig = {
  region: 'us-central1',
  memory: '1GB',
  timeoutSeconds: 60,
  maxInstances: 10,
  concurrency: 50,
};

setGlobalOptions(globalConfig);
logger.log('Global options set', globalConfig);

// ======================
// 3. Function Imports
// ======================
const functionImports = {
  './lib/auth/otp': ['verifyOtp'],
  './lib/auth/custom-token': ['createCustomToken'],
  './lib/admin/roles': ['createAdminUser', 'manageAdminRole', 'listUsers'],
  './lib/vendor/registration': ['verifyVendorEmail'],
  './lib/vendor/upload-documents': ['uploadVendorDocuments'],
  './lib/vendor/upload-logo': ['uploadVendorLogo'],
  './lib/vendor/upload-menu-image': ['uploadMenuImage'],
  './lib/user/cleanup': ['cleanupOldDeletedUsers', 'notifyUpcomingDeletions'],
  './lib/user/upload-qr': ['uploadQRToStorage'],
  './lib/user/upload-profile-image': ['uploadUserProfileImage'],
  './lib/event/upload-event-files': ['uploadEventFile'],
  './lib/event/delete-event-file': ['deleteEventFile'],
  './lib/storage/download-qr': ['downloadTableQR', 'getTableQRDownloadUrl'],
};

// Dynamic imports with enhanced error handling
Object.entries(functionImports).forEach(([modulePath, functions]) => {
  try {
    const module = require(modulePath);
    functions.forEach((fnName) => {
      if (typeof module[fnName] === 'function') {
        exports[fnName] = module[fnName];
        logger.log(`Successfully exported: ${fnName}`);
      } else {
        logger.error(`Function ${fnName} not found in ${modulePath}`);
      }
    });
  } catch (error) {
    logger.error(`Critical: Failed to load module ${modulePath}`, error);
  }
});

// ======================
// 3b. Notification Functions
// ======================
try {
  const notification = require('./lib/notification/newOrderNotification');
  if (typeof notification.notifyVendorOnNewOrder === 'function') {
    exports.notifyVendorOnNewOrder = notification.notifyVendorOnNewOrder;
    logger.log('Successfully exported: notifyVendorOnNewOrder');
  } else {
    logger.error('notifyVendorOnNewOrder not found in ./lib/notification/newOrderNotification');
  }
  
// Export the new order confirmation notification (triggered on update)
// if (typeof notification.notifyVendorOnOrderConfirmed === 'function') {
//   exports.notifyVendorOnOrderConfirmed = notification.notifyVendorOnOrderConfirmed;
//   logger.log('Successfully exported: notifyVendorOnOrderConfirmed');
// } else {
//   logger.error('notifyVendorOnOrderConfirmed not found in ./lib/notification/newOrderNotification');
// }
} catch (error) {
  logger.error('Critical: Failed to load notification function', error);
}

// Admin Announcement Notifications
try {
  const adminNotification = require('./lib/notification/adminAnnouncement');
  if (typeof adminNotification.sendAdminAnnouncement === 'function') {
    exports.sendAdminAnnouncement = adminNotification.sendAdminAnnouncement;
    logger.log('Successfully exported: sendAdminAnnouncement');
  } else {
    logger.error('sendAdminAnnouncement not found in ./lib/notification/adminAnnouncement');
  }
} catch (error) {
  logger.error('Critical: Failed to load admin announcement function', error);
}

// ======================
// 4. Scheduled Functions
// ======================
const { onSchedule } = require('firebase-functions/v2/scheduler');

// Daily cleanup of old deleted users (runs at 2 AM UTC)
exports.dailyUserCleanup = onSchedule('0 2 * * *', async (event) => {
  logger.info('Starting daily user cleanup job');
  try {
    const { cleanupOldDeletedUsers } = require('./lib/user/cleanup');
    const result = await cleanupOldDeletedUsers();
    logger.info('Daily user cleanup completed:', result);
    return result;
  } catch (error) {
    logger.error('Daily user cleanup failed:', error);
    throw error;
  }
});

// Daily archiving of completed events (runs at 3 AM UTC)
try {
  const { archiveCompletedEventsLogic, manualArchiveEvents } = require('./lib/event/archive-completed');
  
  // Export the scheduled function
  exports.archiveCompletedEvents = onSchedule(
    {
      schedule: '0 3 * * *', // Runs at 3 AM UTC daily
      timeZone: 'UTC',
      memory: '512MB',
      timeoutSeconds: 300,
    },
    async (event) => {
      const result = await archiveCompletedEventsLogic();
      return result;
    }
  );
  logger.log('Successfully configured: archiveCompletedEvents (scheduled)');
  
  // Export the manual callable function
  if (typeof manualArchiveEvents === 'function') {
    exports.manualArchiveEvents = manualArchiveEvents;
    logger.log('Successfully exported: manualArchiveEvents');
  }
} catch (error) {
  logger.error('Critical: Failed to load event archiving functions', error);
}

// Weekly notification about upcoming deletions (runs every Friday at 10 AM UTC)
exports.weeklyDeletionNotification = onSchedule('0 10 * * 5', async (event) => {
  logger.info('Starting weekly deletion notification job');
  try {
    const { notifyUpcomingDeletions } = require('./lib/user/cleanup');
    const result = await notifyUpcomingDeletions();
    logger.info('Weekly deletion notification completed:', result);
    return result;
  } catch (error) {
    logger.error('Weekly deletion notification failed:', error);
    throw error;
  }
});

// ======================
// 5. Health Check Endpoint
// ======================
exports.health = onRequest({ cors: true }, (req, res) => {
  res.status(200).json({
    status: 'healthy',
    environment: process.env.NODE_ENV || 'development',
    deployedAt: new Date().toISOString(),
    activeFunctions: Object.keys(exports).filter(k => k !== 'health')
  });
});

// ======================
// 6. Error Handling
// ======================
process.on('unhandledRejection', (reason, promise) => {
  logger.error('UNHANDLED REJECTION at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('UNCAUGHT EXCEPTION:', error);
  process.exit(1);
});

logger.log('Functions initialization complete', {
  totalExported: Object.keys(exports).length - 1,
  nodeVersion: process.version
});