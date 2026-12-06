/**
 * Initialize Test Account OTPs in Firestore
 * 
 * This script creates OTP documents in the emailOtps collection for all test accounts.
 * These OTPs expire after 1 year and are marked as test accounts.
 * 
 * Run with: node scripts/initialize-test-otps.cjs
 */

const admin = require('firebase-admin');
const { TEST_ACCOUNTS } = require('../functions/utils/testAccounts.js');
const path = require('path');

// Initialize Firebase Admin with service account
try {
  const serviceAccount = require('../serviceAccountKey.json');
  
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: serviceAccount.project_id
  });
  console.log('✅ Firebase Admin initialized\n');
} catch (error) {
  console.error('❌ Failed to initialize Firebase Admin:', error.message);
  console.log('Make sure serviceAccountKey.json exists in the project root.\n');
  process.exit(1);
}

const db = admin.firestore();

/**
 * Get the appropriate purpose for each test account based on email
 */
function getPurposeForAccount(email) {
  switch (email) {
    case 'loyalty@test.com':
      return 'LOYALTY_REGISTRATION';
    case 'vendor@test.com':
      return 'VENDOR_LOGIN';
    case 'test-applicant@gmail.com':
      return 'VENDOR_REGISTRATION';
    case 'admin@test.com':
      return 'ADMIN_LOGIN';
    case 'test@gmail.com':
    default:
      return 'REGISTRATION';
  }
}

async function initializeTestOTPs() {
  console.log('🚀 Initializing Test Account OTPs in Firestore\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const now = new Date();
  const oneYearFromNow = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  let successCount = 0;
  let errorCount = 0;

  for (const account of TEST_ACCOUNTS) {
    try {
      const otpRef = db.collection('emailOtps').doc(account.email);
      const purpose = getPurposeForAccount(account.email);
      
      console.log(`📧 Setting up OTP for: ${account.email}`);
      console.log(`   OTP: ${account.otp}`);
      console.log(`   Purpose: ${purpose}`);
      console.log(`   Expires: ${oneYearFromNow.toISOString()}`);

      await otpRef.set({
        otp: account.otp,
        createdAt: now.toISOString(),
        expiresAt: oneYearFromNow.toISOString(),
        verified: false,
        attempts: 0,
        purpose: purpose,
        isTestAccount: true
      });

      console.log(`   ✅ OTP document created successfully\n`);
      successCount++;

    } catch (error) {
      console.error(`   ❌ Failed to create OTP for ${account.email}:`, error.message, '\n');
      errorCount++;
    }
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`\n📊 Summary:`);
  console.log(`   ✅ Success: ${successCount}`);
  console.log(`   ❌ Errors: ${errorCount}`);
  console.log(`   📝 Total: ${TEST_ACCOUNTS.length}`);
  console.log('\n🎉 Initialization complete!');
  console.log('\n💡 Test credentials:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  TEST_ACCOUNTS.forEach(account => {
    console.log(`   • ${account.email.padEnd(30)} - OTP: ${account.otp}`);
    console.log(`     ${account.description}`);
  });
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

async function verifyOTPs() {
  console.log('\n🔍 Verifying OTPs in Firestore...\n');
  
  for (const account of TEST_ACCOUNTS) {
    try {
      const otpRef = db.collection('emailOtps').doc(account.email);
      const doc = await otpRef.get();
      
      if (doc.exists) {
        const data = doc.data();
        const isValid = data.otp === account.otp && data.isTestAccount === true;
        console.log(`${isValid ? '✅' : '❌'} ${account.email}: OTP ${data.otp}, Test Account: ${data.isTestAccount}`);
      } else {
        console.log(`❌ ${account.email}: Document not found`);
      }
    } catch (error) {
      console.error(`❌ ${account.email}: Error reading document:`, error.message);
    }
  }
  
  console.log('\n✅ Verification complete!\n');
}

// Run the initialization
async function run() {
  try {
    await initializeTestOTPs();
    await verifyOTPs();
    process.exit(0);
  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  }
}

run();
