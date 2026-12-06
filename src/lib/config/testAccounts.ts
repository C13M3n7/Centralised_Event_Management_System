/**
 * Test Accounts Configuration
 * 
 * This configuration defines special test accounts that have fixed OTPs
 * and don't expire. These are useful for testing and development.
 */

export interface TestAccount {
  email: string;
  otp: string;
  description?: string;
}

/**
 * List of test accounts with fixed OTPs
 * These OTPs never expire and always work for authentication
 */
export const TEST_ACCOUNTS: TestAccount[] = [
  {
    email: 'test@gmail.com',
    otp: '123456',
    description: 'Normal user test account (for regular registration)'
  },
  {
    email: 'loyalty@gmail.com',
    otp: '123456',
    description: 'Loyalty user test account (for loyalty registration)'
  },
  {
    email: 'admin@gmail.com',
    otp: '654321',
    description: 'Admin test account'
  },
  {
    email: 'vendor@gmail.com',
    otp: '111111',
    description: 'Vendor test account'
  },
  {
    email: 'test-applicant@gmail.com',
    otp: '999999',
    description: 'Vendor applicant test account (pending vendor approval)'
  }
];

/**
 * Check if an email is a test account
 */
export function isTestAccount(email: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  return TEST_ACCOUNTS.some(account => account.email === normalizedEmail);
}

/**
 * Get the fixed OTP for a test account
 */
export function getTestAccountOTP(email: string): string | null {
  const normalizedEmail = email.trim().toLowerCase();
  const testAccount = TEST_ACCOUNTS.find(account => account.email === normalizedEmail);
  return testAccount ? testAccount.otp : null;
}

/**
 * Get all test account emails
 */
export function getTestAccountEmails(): string[] {
  return TEST_ACCOUNTS.map(account => account.email);
}