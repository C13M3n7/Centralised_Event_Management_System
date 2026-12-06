// Script to migrate existing users to have displayEmail field
// Run this with: node scripts/migrate-display-email.js

const admin = require('firebase-admin');

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: 'event-management-e606a'
});

const db = admin.firestore();

async function migrateDisplayEmails() {
  console.log('Starting displayEmail migration...');
  
  try {
    const usersSnapshot = await db.collection('users').get();
    
    let updated = 0;
    let skipped = 0;
    
    for (const userDoc of usersSnapshot.docs) {
      const userData = userDoc.data();
      
      // Skip if displayEmail already exists
      if (userData.displayEmail) {
        skipped++;
        continue;
      }
      
      // If user has an email, set displayEmail to the same value
      if (userData.email) {
        await userDoc.ref.update({
          displayEmail: userData.email
        });
        console.log(`✅ Updated user ${userDoc.id}: ${userData.email}`);
        updated++;
      }
    }
    
    console.log('\n=== Migration Complete ===');
    console.log(`Updated: ${updated} users`);
    console.log(`Skipped: ${skipped} users (already had displayEmail)`);
    console.log(`Total: ${usersSnapshot.size} users`);
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
  }
}

// Run the migration
migrateDisplayEmails()
  .then(() => {
    console.log('\n✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error);
    process.exit(1);
  });
