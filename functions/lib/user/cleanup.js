// functions/lib/user/cleanup.js
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');

/**
 * Clean up users that have been in the dustbin for more than 7 days
 */
async function cleanupOldDeletedUsers() {
  const db = getFirestore();
  
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    logger.info('Starting cleanup of users deleted before:', sevenDaysAgo);
    
    const oldDeletedUsersQuery = db.collection('deletedUsers')
      .where('deletedAt', '<=', sevenDaysAgo);
    
    const snapshot = await oldDeletedUsersQuery.get();
    
    if (snapshot.empty) {
      logger.info('No old deleted users found for cleanup');
      return { deletedCount: 0 };
    }
    
    const batch = db.batch();
    const deletedUsers = [];
    
    snapshot.docs.forEach(doc => {
      deletedUsers.push({
        id: doc.id,
        email: doc.data().email,
        deletedAt: doc.data().deletedAt
      });
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    logger.info(`Successfully permanently deleted ${deletedUsers.length} users:`, 
      deletedUsers.map(u => u.email));
    
    return { 
      deletedCount: deletedUsers.length,
      deletedUsers: deletedUsers
    };
    
  } catch (error) {
    logger.error('Error cleaning up old deleted users:', error);
    throw error;
  }
}

/**
 * Send notification emails to admins about upcoming permanent deletions
 */
async function notifyUpcomingDeletions() {
  const db = getFirestore();
  
  try {
    const twoDaysFromNow = new Date();
    twoDaysFromNow.setDate(twoDaysFromNow.getDate() + 2);
    
    const fiveDaysAgo = new Date();
    fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
    
    // Find users that will be permanently deleted in 2 days
    const upcomingDeletionsQuery = db.collection('deletedUsers')
      .where('deletedAt', '<=', fiveDaysAgo)
      .where('deletedAt', '>', new Date(fiveDaysAgo.getTime() - 24 * 60 * 60 * 1000)); // Only users deleted exactly 5 days ago
    
    const snapshot = await upcomingDeletionsQuery.get();
    
    if (snapshot.empty) {
      logger.info('No users scheduled for permanent deletion in 2 days');
      return { notificationCount: 0 };
    }
    
    const upcomingDeletions = snapshot.docs.map(doc => ({
      id: doc.id,
      email: doc.data().email,
      role: doc.data().role,
      deletedAt: doc.data().deletedAt,
      deletedBy: doc.data().deletedBy
    }));
    
    logger.info(`Found ${upcomingDeletions.length} users scheduled for permanent deletion:`, 
      upcomingDeletions.map(u => u.email));
    
    // Here you would implement email notification logic
    // For now, just log the information
    
    return {
      notificationCount: upcomingDeletions.length,
      upcomingDeletions: upcomingDeletions
    };
    
  } catch (error) {
    logger.error('Error notifying about upcoming deletions:', error);
    throw error;
  }
}

module.exports = {
  cleanupOldDeletedUsers,
  notifyUpcomingDeletions
};