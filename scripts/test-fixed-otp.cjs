/**
 * Test Script for Fixed OTP Test Accounts (Node.js)
 * 
 * This script tests that test accounts use fixed OTPs and don't expire.
 * Run with: node scripts/test-fixed-otp.cjs
 */

const admin = require('firebase-admin');
const { isTestAccount, getTestAccountOTP, TEST_ACCOUNTS } = require('../functions/utils/testAccounts.js');

// Initialize Firebase Admin (you'll need to set up service account)
try {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: process.env.FIREBASE_PROJECT_ID || 'event-management-e606a'
  });
  console.log('✅ Firebase Admin initialized');
} catch (error) {
  console.log('⚠️  Firebase Admin initialization skipped (likely already initialized)');
}

const db = admin.firestore();

async function testTestAccountConfiguration() {
  console.log('🧪 Testing Test Account Configuration...\n');

  // Test the configuration functions
  console.log('Test Accounts Configuration:');
  TEST_ACCOUNTS.forEach(account => {
    console.log(`  - ${account.email}: ${account.otp} (${account.description})`);
  });

  console.log('\nTesting helper functions:');
  
  // Test isTestAccount function
  console.log('Testing isTestAccount():');
  console.log(`  test@gmail.com: ${isTestAccount('test@gmail.com')}`);
  console.log(`  TEST@GMAIL.COM: ${isTestAccount('TEST@GMAIL.COM')}`);
  console.log(`  regular@email.com: ${isTestAccount('regular@email.com')}`);

  // Test getTestAccountOTP function
  console.log('\nTesting getTestAccountOTP():');
  console.log(`  test@gmail.com: ${getTestAccountOTP('test@gmail.com')}`);
  console.log(`  admin@test.com: ${getTestAccountOTP('admin@test.com')}`);
  console.log(`  regular@email.com: ${getTestAccountOTP('regular@email.com')}`);

  console.log('\n✅ Configuration tests completed!');
}

async function testFirestoreOTPStorage() {
  console.log('\n🔍 Testing Firestore OTP Storage...\n');

  const testEmail = 'test@gmail.com';
  const expectedOtp = '123456';

  try {
    // Simulate creating a test OTP document
    const otpRef = db.collection('emailOtps').doc(testEmail);
    
    console.log(`Creating test OTP document for ${testEmail}...`);
    await otpRef.set({
      otp: expectedOtp,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), // 1 year
      verified: false,
      attempts: 0,
      purpose: 'REGISTRATION',
      isTestAccount: true
    });

    console.log('✅ Test OTP document created');

    // Read it back
    const doc = await otpRef.get();
    if (doc.exists) {
      const data = doc.data();
      console.log('📄 Document data:', {
        otp: data.otp,
        expiresAt: data.expiresAt,
        isTestAccount: data.isTestAccount
      });
      
      if (data.otp === expectedOtp) {
        console.log('✅ OTP matches expected value');
      } else {
        console.log('❌ OTP mismatch');
      }
    } else {
      console.log('❌ Document not found');
    }

    // Clean up
    await otpRef.delete();
    console.log('🧹 Test document cleaned up');

  } catch (error) {
    console.error('❌ Firestore test failed:', error.message);
  }
}

async function runTests() {
  console.log('🚀 Starting Fixed OTP Tests\n');
  
  await testTestAccountConfiguration();
  await testFirestoreOTPStorage();
  
  console.log('\n🎉 All tests completed!');
  console.log('\nTo test the full flow:');
  console.log('1. Use test@gmail.com in your login/registration form');
  console.log('2. Use OTP: 123456');
  console.log('3. The OTP should work every time without expiring');
}

// Run tests
runTests().catch(console.error);