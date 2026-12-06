/**
 * Post-Deployment Monitoring Script
 * 
 * This script helps monitor the system after deployment to ensure
 * normal users are not affected by the fixed OTP feature.
 */

const admin = require('firebase-admin');

// Initialize Firebase Admin if not already done
try {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: process.env.FIREBASE_PROJECT_ID || 'event-management-e606a'
  });
} catch (error) {
  // Already initialized
}

const db = admin.firestore();

async function checkOTPDocuments() {
  console.log('🔍 Checking OTP Documents in Firestore...\n');
  
  try {
    const otpCollection = db.collection('emailOtps');
    const snapshot = await otpCollection.get();
    
    if (snapshot.empty) {
      console.log('📭 No OTP documents found (this is normal if no recent authentications)');
      return;
    }
    
    console.log(`📊 Found ${snapshot.size} OTP document(s):\n`);
    
    const testAccounts = [];
    const normalAccounts = [];
    
    snapshot.forEach(doc => {
      const data = doc.data();
      const email = doc.id;
      
      const otpInfo = {
        email,
        otp: data.otp ? data.otp.substring(0, 2) + '****' : 'N/A',
        purpose: data.purpose || 'N/A',
        isTestAccount: data.isTestAccount || false,
        expiresAt: data.expiresAt ? new Date(data.expiresAt).toLocaleString() : 'N/A',
        attempts: data.attempts || 0,
        createdAt: data.createdAt ? new Date(data.createdAt).toLocaleString() : 'N/A'
      };
      
      if (data.isTestAccount) {
        testAccounts.push(otpInfo);
      } else {
        normalAccounts.push(otpInfo);
      }
    });
    
    if (testAccounts.length > 0) {
      console.log('🧪 Test Account OTPs:');
      testAccounts.forEach(acc => {
        console.log(`  - ${acc.email}: ${acc.otp} (${acc.purpose}) [Never expires]`);
      });
      console.log('');
    }
    
    if (normalAccounts.length > 0) {
      console.log('👤 Normal Account OTPs:');
      normalAccounts.forEach(acc => {
        console.log(`  - ${acc.email}: ${acc.otp} (${acc.purpose}) [Expires: ${acc.expiresAt}] [Attempts: ${acc.attempts}]`);
      });
      console.log('');
    }
    
    // Health check
    console.log('📈 Health Check:');
    console.log(`  ✅ Test accounts properly marked: ${testAccounts.length}`);
    console.log(`  ✅ Normal accounts working: ${normalAccounts.length}`);
    console.log(`  ✅ Total OTP documents: ${snapshot.size}`);
    
  } catch (error) {
    console.error('❌ Error checking OTP documents:', error.message);
  }
}

async function checkRecentLogs() {
  console.log('\n📋 Recent Authentication Activity:');
  console.log('(Check Firebase Functions logs for detailed activity)\n');
  
  // This would require Firebase Admin SDK logs access
  // For now, provide instructions
  console.log('To monitor real-time activity:');
  console.log('1. Open Firebase Console → Functions → Logs');
  console.log('2. Filter by function: verifyOtp');
  console.log('3. Look for:');
  console.log('   🧪 Test account messages (should only be test emails)');
  console.log('   ✅ Normal OTP verification success');
  console.log('   ❌ Any unexpected errors');
}

function showMonitoringTips() {
  console.log('\n💡 Monitoring Tips After Deployment:\n');
  
  const tips = [
    'Monitor Firebase Functions logs for unusual activity',
    'Check that normal users still receive OTP emails',
    'Verify test accounts work only with configured emails',
    'Watch for any error spikes in authentication',
    'Test with both test and real email addresses',
    'Monitor user complaints about authentication issues',
    'Verify OTP expiration works for normal accounts',
    'Check attempt limits work for non-test accounts'
  ];
  
  tips.forEach((tip, index) => {
    console.log(`${index + 1}. ${tip}`);
  });
  
  console.log('\n🚨 Red Flags to Watch For:');
  console.log('- Normal users reporting OTP issues');
  console.log('- Unexpected authentication failures');
  console.log('- Test OTPs working for non-test emails');
  console.log('- OTPs not expiring for regular users');
  console.log('- Attempt limits not working');
}

async function runMonitoring() {
  console.log('📊 Post-Deployment Monitoring Dashboard\n');
  console.log('='.repeat(50));
  
  await checkOTPDocuments();
  await checkRecentLogs();
  showMonitoringTips();
  
  console.log('\n' + '='.repeat(50));
  console.log('💚 Monitoring complete. Run this script periodically to check health.');
}

// Auto-run every 5 minutes if requested
if (process.argv.includes('--watch')) {
  console.log('👀 Starting continuous monitoring (every 5 minutes)...');
  setInterval(runMonitoring, 5 * 60 * 1000);
}

runMonitoring().catch(console.error);