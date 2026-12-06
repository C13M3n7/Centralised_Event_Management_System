// Script to check users collection
// Run with: node scripts/check-users.js

const admin = require('firebase-admin');

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: 'event-management-e606a'
});

const db = admin.firestore();

async function checkUsers() {
  console.log('Checking users collection...\n');
  
  try {
    // Get all users
    const usersSnapshot = await db.collection('users').get();
    
    console.log(`Total users in collection: ${usersSnapshot.size}\n`);
    
    if (usersSnapshot.empty) {
      console.log('❌ No users found in the collection!');
      return;
    }
    
    // Show recent users (last 10)
    console.log('Recent users:');
    console.log('='.repeat(80));
    
    const users = [];
    usersSnapshot.forEach(doc => {
      users.push({
        id: doc.id,
        data: doc.data()
      });
    });
    
    // Sort by creation date (newest first)
    users.sort((a, b) => {
      const timeA = a.data.createdAt?.toDate?.() || new Date(0);
      const timeB = b.data.createdAt?.toDate?.() || new Date(0);
      return timeB - timeA;
    });
    
    // Show last 10 users
    users.slice(0, 10).forEach((user, index) => {
      console.log(`\n${index + 1}. UID: ${user.id}`);
      console.log(`   Email: ${user.data.email || 'N/A'}`);
      console.log(`   DisplayEmail: ${user.data.displayEmail || 'N/A'}`);
      console.log(`   Created: ${user.data.createdAt?.toDate?.() || 'N/A'}`);
      console.log(`   Type: ${user.data.type || user.data.role || 'N/A'}`);
    });
    
    // Check for specific users mentioned in logs
    console.log('\n' + '='.repeat(80));
    console.log('\nChecking for specific users from logs:');
    
    const testUIDs = [
      'v14sS8bZI8N4EDVQS6fKcvRkkuQ2',
      'rJXcEVqO3SbhHzuVsXlqO5AeIFV2',
      'TBUC6GODHuUtPYwGw3uo1Hl4jyI2'
    ];
    
    for (const uid of testUIDs) {
      const userDoc = await db.collection('users').doc(uid).get();
      if (userDoc.exists) {
        console.log(`✅ Found ${uid}`);
        console.log(`   Email: ${userDoc.data().email}`);
      } else {
        console.log(`❌ NOT FOUND: ${uid}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

checkUsers()
  .then(() => {
    console.log('\n✅ Check complete');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error);
    process.exit(1);
  });
