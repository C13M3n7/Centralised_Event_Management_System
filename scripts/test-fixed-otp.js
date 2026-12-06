/**
 * Test Script for Fixed OTP Test Accounts
 * 
 * This script tests that test accounts use fixed OTPs and don't expire.
 * Run this script to verify the implementation works correctly.
 */

import { sendEmailOTP, verifyEmailOTP } from '../src/features/authentication/services/otpService.js';
import { TEST_ACCOUNTS } from '../src/lib/config/testAccounts.js';

async function testFixedOTP() {
  console.log('🧪 Testing Fixed OTP Implementation...\n');

  for (const testAccount of TEST_ACCOUNTS) {
    console.log(`Testing ${testAccount.email} with expected OTP: ${testAccount.otp}`);
    
    try {
      // Step 1: Send OTP (should create fixed OTP in database)
      console.log('  📤 Sending OTP...');
      await sendEmailOTP(testAccount.email, 'REGISTRATION');
      console.log('  ✅ OTP sent successfully');

      // Step 2: Verify with correct OTP
      console.log('  🔐 Verifying with correct OTP...');
      const result = await verifyEmailOTP(testAccount.email, testAccount.otp, 'REGISTRATION');
      console.log('  ✅ OTP verification successful:', {
        uid: result.uid,
        email: result.email,
        isNewUser: result.isNewUser
      });

      // Step 3: Try to verify again (should still work for test accounts)
      console.log('  🔄 Re-verifying OTP (should work for test accounts)...');
      const result2 = await verifyEmailOTP(testAccount.email, testAccount.otp, 'REGISTRATION');
      console.log('  ✅ Re-verification successful');

      console.log(`  🎉 ${testAccount.email} test passed!\n`);
    } catch (error) {
      console.error(`  ❌ ${testAccount.email} test failed:`, error.message);
      console.log('');
    }
  }

  // Test with a regular email to ensure normal flow still works
  console.log('Testing regular email (should generate random OTP)...');
  try {
    await sendEmailOTP('regular@example.com', 'REGISTRATION');
    console.log('✅ Regular email OTP generation works');
  } catch (error) {
    console.error('❌ Regular email test failed:', error.message);
  }

  console.log('\n🧪 Test completed!');
}

// Run the test if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  testFixedOTP().catch(console.error);
}

export { testFixedOTP };