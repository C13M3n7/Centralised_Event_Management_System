// lib/event/archive-completed.js - Auto-archive completed events
const { logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');

/**
 * Core archiving logic (shared between scheduled and manual functions)
 */
async function archiveCompletedEventsLogic() {
  logger.info('Starting event archiving process');
  
  const db = admin.firestore();
  const batch = db.batch();
  let archivedCount = 0;
  let errorCount = 0;
  const archivedEvents = [];
  const now = new Date();
  
  try {
    logger.info(`Current date/time: ${now.toISOString()}`);
    
    // Query all events from 'events' collection
    const eventsSnapshot = await db.collection('events').get();
    logger.info(`Found ${eventsSnapshot.size} total events to check`);
      
      for (const doc of eventsSnapshot.docs) {
        try {
          const eventData = doc.data();
          const eventId = doc.id;
          
          // Check if event has ended
          let isCompleted = false;
          
          // Handle endDate as Timestamp or string
          if (eventData.endDate) {
            let endDate;
            
            if (eventData.endDate.toDate) {
              // Firestore Timestamp
              endDate = eventData.endDate.toDate();
            } else if (typeof eventData.endDate === 'string') {
              // ISO string date
              endDate = new Date(eventData.endDate);
            } else {
              logger.warn(`Event ${eventId} has invalid endDate format:`, eventData.endDate);
              continue;
            }
            
            // If event has endTime, combine date and time for accurate comparison
            if (eventData.endTime) {
              const [hours, minutes] = eventData.endTime.split(':').map(Number);
              endDate.setHours(hours, minutes, 0, 0);
            } else {
              // If no endTime specified, consider event ended at end of endDate (23:59:59)
              endDate.setHours(23, 59, 59, 999);
            }
            
            // Check if event has ended
            isCompleted = endDate < now;
            
            logger.info(`Event ${eventId} (${eventData.title}): endDate=${endDate.toISOString()}, isCompleted=${isCompleted}`);
          } else {
            logger.warn(`Event ${eventId} has no endDate, skipping`);
            continue;
          }
          
          // If event is completed, move it to pastEvents
          if (isCompleted) {
            // Prepare data for pastEvents collection
            const pastEventData = {
              ...eventData,
              // Preserve original data
              id: eventId,
              // Add archiving metadata
              archivedAt: admin.firestore.FieldValue.serverTimestamp(),
              archivedFrom: 'events',
              // Ensure required fields for archive display
              imageUrl: eventData.imageUrl || eventData.image || '',
              description: eventData.description || eventData.shortDescription || eventData.tagline || '',
              shortDescription: eventData.shortDescription || eventData.description || eventData.tagline || '',
              // Map attendees if needed
              expectedAttendees: eventData.expectedAttendees || eventData.attendees || null,
              // Preserve social media link if exists
              link: eventData.link || null,
              socialMedia: eventData.socialMedia || null,
            };
            
            // Add to pastEvents collection
            const pastEventRef = db.collection('pastEvents').doc(eventId);
            batch.set(pastEventRef, pastEventData);
            
            // Delete from events collection
            batch.delete(doc.ref);
            
            archivedCount++;
            archivedEvents.push({
              id: eventId,
              title: eventData.title,
              endDate: eventData.endDate,
            });
            
            logger.info(`Queued event ${eventId} (${eventData.title}) for archiving`);
          }
        } catch (eventError) {
          errorCount++;
          logger.error(`Error processing event ${doc.id}:`, eventError);
          // Continue processing other events
        }
      }
      
      // Commit all changes in batch
      if (archivedCount > 0) {
        await batch.commit();
        logger.info(`Successfully archived ${archivedCount} completed events`);
        logger.info('Archived events:', archivedEvents);
      } else {
        logger.info('No completed events found to archive');
      }
      
      return {
        success: true,
        archivedCount,
        errorCount,
        archivedEvents,
        timestamp: now.toISOString(),
      };
      
  } catch (error) {
    logger.error('Fatal error in archiving:', error);
    throw error;
  }
}

// Export the archiving logic for use in scheduled and manual functions
exports.archiveCompletedEventsLogic = archiveCompletedEventsLogic;

/**
 * Callable function to manually trigger archiving (for admin use)
 * Can be called from admin dashboard
 */
const { onCall } = require('firebase-functions/v2/https');

exports.manualArchiveEvents = onCall(
  {
    memory: '512MB',
    timeoutSeconds: 300,
  },
  async (request) => {
    // Verify admin authentication
    if (!request.auth) {
      throw new Error('Authentication required');
    }
    
    // Check if user is admin
    const db = admin.firestore();
    const userDoc = await db.collection('users').doc(request.auth.uid).get();
    
    if (!userDoc.exists || userDoc.data().role !== 'admin') {
      throw new Error('Admin access required');
    }
    
    logger.info(`Manual archive triggered by admin: ${request.auth.uid}`);
    
    // Run the archiving logic
    try {
      const result = await archiveCompletedEventsLogic();
      return result;
    } catch (error) {
      logger.error('Error in manual archive:', error);
      throw new Error(`Archive failed: ${error.message}`);
    }
  }
);
