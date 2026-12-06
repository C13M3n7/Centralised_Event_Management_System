// Manual script to archive completed events
// Run with: node scripts/manual-archive-events.js

const admin = require('firebase-admin');
const serviceAccount = require('../serviceAccountKey.json');

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function archiveCompletedEvents() {
  console.log('🗄️  Manual Event Archiving\n');
  console.log('=' .repeat(60));
  
  const batch = db.batch();
  let archivedCount = 0;
  const archivedEvents = [];
  const now = new Date();
  
  try {
    console.log(`Current Date/Time: ${now.toISOString()}\n`);
    
    const eventsSnapshot = await db.collection('events').get();
    console.log(`Found ${eventsSnapshot.size} events to process\n`);
    
    for (const doc of eventsSnapshot.docs) {
      const eventData = doc.data();
      const eventId = doc.id;
      
      let isCompleted = false;
      
      if (eventData.endDate) {
        let endDate;
        
        if (eventData.endDate.toDate) {
          endDate = eventData.endDate.toDate();
        } else if (typeof eventData.endDate === 'string') {
          endDate = new Date(eventData.endDate);
        } else {
          console.log(`⚠️  Skipping ${eventId}: Invalid endDate format`);
          continue;
        }
        
        if (eventData.endTime) {
          const [hours, minutes] = eventData.endTime.split(':').map(Number);
          endDate.setHours(hours, minutes, 0, 0);
        } else {
          endDate.setHours(23, 59, 59, 999);
        }
        
        isCompleted = endDate < now;
        
        if (isCompleted) {
          console.log(`✅ Archiving: ${eventData.title}`);
          console.log(`   ID: ${eventId}`);
          console.log(`   Ended: ${endDate.toISOString()}`);
          
          const pastEventData = {
            ...eventData,
            id: eventId,
            archivedAt: admin.firestore.FieldValue.serverTimestamp(),
            archivedFrom: 'events',
            imageUrl: eventData.imageUrl || eventData.image || '',
            description: eventData.description || eventData.shortDescription || eventData.tagline || '',
            shortDescription: eventData.shortDescription || eventData.description || eventData.tagline || '',
            expectedAttendees: eventData.expectedAttendees || eventData.attendees || null,
            link: eventData.link || null,
            socialMedia: eventData.socialMedia || null,
          };
          
          const pastEventRef = db.collection('pastEvents').doc(eventId);
          batch.set(pastEventRef, pastEventData);
          batch.delete(doc.ref);
          
          archivedCount++;
          archivedEvents.push({
            id: eventId,
            title: eventData.title,
            endDate: endDate.toISOString(),
          });
        } else {
          console.log(`🟢 Active: ${eventData.title} (ends ${endDate.toISOString()})`);
        }
      } else {
        console.log(`⚠️  Skipping ${eventId}: No endDate`);
      }
    }
    
    if (archivedCount > 0) {
      console.log('\n' + '='.repeat(60));
      console.log('💾 Committing changes to Firestore...');
      await batch.commit();
      console.log('✅ Successfully committed!');
      
      console.log('\n📊 ARCHIVING SUMMARY');
      console.log('='.repeat(60));
      console.log(`Events archived: ${archivedCount}`);
      console.log('\nArchived events:');
      archivedEvents.forEach((event, index) => {
        console.log(`${index + 1}. ${event.title}`);
        console.log(`   ID: ${event.id}`);
        console.log(`   Ended: ${event.endDate}`);
      });
    } else {
      console.log('\n✅ No completed events found to archive');
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✨ Archiving Complete!\n');
    
  } catch (error) {
    console.error('❌ Error during archiving:', error);
    throw error;
  } finally {
    process.exit(0);
  }
}

// Confirm before running
console.log('⚠️  WARNING: This will move completed events from "events" to "pastEvents" collection');
console.log('Press Ctrl+C to cancel, or wait 3 seconds to proceed...\n');

setTimeout(() => {
  archiveCompletedEvents();
}, 3000);
