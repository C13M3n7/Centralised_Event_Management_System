// Test script for manual event archiving
// Run with: node scripts/test-archive-events.js

const admin = require('firebase-admin');
const serviceAccount = require('../serviceAccountKey.json');

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function testArchiveEvents() {
  console.log('🔍 Testing Event Archiving System\n');
  console.log('=' .repeat(60));
  
  try {
    const now = new Date();
    console.log(`Current Date/Time: ${now.toISOString()}\n`);
    
    // Get all events
    const eventsSnapshot = await db.collection('events').get();
    console.log(`📊 Total events in 'events' collection: ${eventsSnapshot.size}`);
    
    if (eventsSnapshot.empty) {
      console.log('⚠️  No events found in events collection');
      return;
    }
    
    // Analyze each event
    const completedEvents = [];
    const activeEvents = [];
    
    eventsSnapshot.forEach(doc => {
      const event = doc.data();
      const eventId = doc.id;
      
      console.log(`\n📅 Event: ${event.title} (${eventId})`);
      console.log(`   Start: ${event.startDate}`);
      console.log(`   End: ${event.endDate}`);
      console.log(`   End Time: ${event.endTime || 'Not specified'}`);
      
      // Check if completed
      if (event.endDate) {
        let endDate;
        
        if (event.endDate.toDate) {
          endDate = event.endDate.toDate();
        } else if (typeof event.endDate === 'string') {
          endDate = new Date(event.endDate);
        } else {
          console.log('   ⚠️  Invalid endDate format');
          return;
        }
        
        // Combine with end time if available
        if (event.endTime) {
          const [hours, minutes] = event.endTime.split(':').map(Number);
          endDate.setHours(hours, minutes, 0, 0);
        } else {
          endDate.setHours(23, 59, 59, 999);
        }
        
        const isCompleted = endDate < now;
        
        console.log(`   Full End Date/Time: ${endDate.toISOString()}`);
        console.log(`   Status: ${isCompleted ? '✅ COMPLETED' : '🟢 ACTIVE'}`);
        
        if (isCompleted) {
          completedEvents.push({
            id: eventId,
            title: event.title,
            endDate: endDate.toISOString(),
          });
        } else {
          activeEvents.push({
            id: eventId,
            title: event.title,
            endDate: endDate.toISOString(),
          });
        }
      } else {
        console.log('   ⚠️  No endDate field');
      }
    });
    
    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('📊 SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Events: ${eventsSnapshot.size}`);
    console.log(`✅ Completed Events: ${completedEvents.length}`);
    console.log(`🟢 Active Events: ${activeEvents.length}`);
    
    if (completedEvents.length > 0) {
      console.log('\n📦 Events to be archived:');
      completedEvents.forEach((event, index) => {
        console.log(`${index + 1}. ${event.title}`);
        console.log(`   ID: ${event.id}`);
        console.log(`   Ended: ${event.endDate}`);
      });
    }
    
    // Check pastEvents collection
    console.log('\n' + '='.repeat(60));
    const pastEventsSnapshot = await db.collection('pastEvents').get();
    console.log(`📚 Current 'pastEvents' collection: ${pastEventsSnapshot.size} events`);
    
    if (!pastEventsSnapshot.empty) {
      console.log('\nArchived events:');
      pastEventsSnapshot.forEach((doc, index) => {
        const event = doc.data();
        console.log(`${index + 1}. ${event.title} (${doc.id})`);
        if (event.archivedAt) {
          console.log(`   Archived: ${event.archivedAt.toDate().toISOString()}`);
        }
      });
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✨ Test Complete!\n');
    
    if (completedEvents.length > 0) {
      console.log('💡 To manually archive completed events, run:');
      console.log('   node scripts/manual-archive-events.js');
    } else {
      console.log('✅ No events need archiving at this time');
    }
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    process.exit(0);
  }
}

testArchiveEvents();
