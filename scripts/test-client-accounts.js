/**
 * Quick test to verify test account detection is working
 */

// Since we can't import TypeScript directly, let's just test the logic
const TEST_ACCOUNTS = [
  {
    email: 'test@gmail.com',
    otp: '123456',
    description: 'Normal user test account (for regular registration)'
  },
  {
    email: 'loyalty@test.com',
    otp: '123456',
    description: 'Loyalty user test account (for loyalty registration)'
  },
  {
    email: 'admin@test.com',
    otp: '654321',
    description: 'Admin test account'
  },
  {
    email: 'vendor@test.com',
    otp: '111111',
    description: 'Vendor test account'
  }
];

function isTestAccount(email) {
  const normalizedEmail = email.trim().toLowerCase();
  return TEST_ACCOUNTS.some(account => account.email === normalizedEmail);
}

function getTestAccountOTP(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const testAccount = TEST_ACCOUNTS.find(account => account.email === normalizedEmail);
  return testAccount ? testAccount.otp : null;
}

console.log('Testing account detection:');
console.log('test@gmail.com:', isTestAccount('test@gmail.com'), 'OTP:', getTestAccountOTP('test@gmail.com'));
console.log('loyalty@test.com:', isTestAccount('loyalty@test.com'), 'OTP:', getTestAccountOTP('loyalty@test.com'));
console.log('vendor@test.com:', isTestAccount('vendor@test.com'), 'OTP:', getTestAccountOTP('vendor@test.com'));
console.log('admin@test.com:', isTestAccount('admin@test.com'), 'OTP:', getTestAccountOTP('admin@test.com'));
console.log('regular@email.com:', isTestAccount('regular@email.com'), 'OTP:', getTestAccountOTP('regular@email.com'));