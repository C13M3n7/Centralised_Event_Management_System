# Fixed OTP Test Accounts

This feature allows certain email addresses to use fixed OTPs that never expire. This is useful for testing and development purposes.

## Overview

The system now supports "test accounts" - special email addresses that:
- Always use the same OTP code
- Never expire
- Don't send actual emails
- Can be verified multiple times

## Configuration

Test accounts are configured in:
- **Client-side**: `src/lib/config/testAccounts.ts`
- **Firebase Functions**: `functions/utils/testAccounts.js`

## Default Test Accounts

| Email | OTP | Purpose |
|-------|-----|---------|
| `test@gmail.com` | `123456` | Normal user (regular registration) |
| `loyalty@test.com` | `123456` | Loyalty user (loyalty registration) |
| `admin@test.com` | `654321` | Admin test account |
| `vendor@test.com` | `111111` | Vendor test account |

## How It Works

### Client Side (otpService.ts)
1. When `sendEmailOTP()` is called with a test email:
   - Detects it's a test account using `isTestAccount()`
   - Uses the fixed OTP from `getTestAccountOTP()`
   - Sets expiration to 1 year in the future (never expires)
   - Skips sending actual email
   - Marks the OTP document with `isTestAccount: true`

### Firebase Functions (otp.js)
1. When `verifyOtp` is called with a test email:
   - Detects it's a test account
   - Allows verification even if no document exists
   - Uses the fixed OTP for validation
   - Skips expiration and attempt limit checks
   - Keeps the OTP document (doesn't delete after verification)

## Usage

### In Development/Testing
```javascript
// These will always work with their fixed OTPs:
await sendEmailOTP('test@gmail.com', 'REGISTRATION');
await verifyEmailOTP('test@gmail.com', '123456', 'REGISTRATION'); // Always succeeds

await sendEmailOTP('admin@test.com', 'ADMIN_LOGIN');
await verifyEmailOTP('admin@test.com', '654321', 'ADMIN_LOGIN'); // Always succeeds
```

### In UI Forms

**For Normal User Registration:**
1. Enter `test@gmail.com` in regular registration form
2. Click "Send OTP"
3. Enter `123456` as the OTP
4. Creates a normal user account

**For Loyalty User Registration:**
1. Enter `loyalty@test.com` in loyalty registration form
2. Click "Send OTP" 
3. Enter `123456` as the OTP
4. Creates a loyalty user account with points and tier

## Security Notes

⚠️ **Important**: These test accounts should only be used in development and testing environments. Make sure to:
1. Use different test emails in production (or disable this feature entirely)
2. Never use these test accounts for real user data
3. Consider adding environment checks to disable test accounts in production

## Adding New Test Accounts

1. **Client-side**: Add to `TEST_ACCOUNTS` array in `src/lib/config/testAccounts.ts`
2. **Functions**: Add to `TEST_ACCOUNTS` array in `functions/utils/testAccounts.js`
3. Both configurations must match exactly

Example:
```typescript
// Client-side (testAccounts.ts)
{
  email: 'newtest@example.com',
  otp: '999888',
  description: 'New test account'
}
```

```javascript
// Functions (testAccounts.js)
{
  email: 'newtest@example.com',
  otp: '999888',
  description: 'New test account'
}
```

## Testing

Run the test script to verify everything works:
```bash
node scripts/test-fixed-otp.cjs
```

## Benefits

1. **Consistent Testing**: Always know what OTP to use
2. **No Email Dependencies**: Tests don't require email service
3. **Faster Development**: No need to check emails during development
4. **Automated Testing**: Can write automated tests with predictable OTPs
5. **No Expiration**: Can test at any time without time pressure

## Implementation Details

The feature works by:
1. **Detection**: Checking if email matches test account list
2. **Special Handling**: Using fixed OTPs instead of random generation
3. **Extended Expiry**: Setting far future expiration dates
4. **Persistence**: Keeping OTP documents for reuse
5. **Bypass Security**: Skipping normal security checks for test accounts

This ensures test accounts behave predictably while maintaining all normal security for real accounts.