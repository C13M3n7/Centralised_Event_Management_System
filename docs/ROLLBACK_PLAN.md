# Emergency Rollback Plan for Fixed OTP Feature

## 🚨 If Something Goes Wrong After Deployment

### Quick Rollback Steps

1. **Immediate Disable (Client-side only)**
   ```bash
   # Comment out test account imports
   # In src/features/authentication/services/otpService.ts
   # Comment line: import { isTestAccount, getTestAccountOTP } from '$lib/config/testAccounts';
   
   npm run build
   # Deploy your frontend
   ```

2. **Full Rollback (Functions + Client)**
   ```bash
   # Checkout previous version
   git log --oneline  # Find previous commit
   git checkout <previous-commit-hash>
   
   # Deploy old functions
   firebase deploy --only functions
   
   # Deploy old frontend
   npm run build
   # Deploy your frontend
   ```

### Partial Disable Options

#### Option 1: Disable in Production Only
```javascript
// In functions/lib/auth/otp.js, add at the top:
const DISABLE_TEST_ACCOUNTS = process.env.NODE_ENV === 'production';

// Then modify the test account check:
if (isTestAccount(email) && !DISABLE_TEST_ACCOUNTS) {
  // ... test account logic
}
```

#### Option 2: Environment Variable Control
```javascript
// In functions/lib/auth/otp.js:
const TEST_ACCOUNTS_ENABLED = process.env.ENABLE_TEST_ACCOUNTS === 'true';

if (isTestAccount(email) && TEST_ACCOUNTS_ENABLED) {
  // ... test account logic
}
```

### Monitoring for Issues

#### Signs that rollback is needed:
- [ ] Normal users can't log in
- [ ] OTPs not being sent to regular emails
- [ ] Authentication errors spiking
- [ ] Test OTPs working for non-test emails
- [ ] Normal OTPs not expiring

#### Firebase Console Checks:
1. **Functions Logs**: Look for error spikes
2. **Authentication**: Check success/failure rates
3. **Firestore**: Check emailOtps collection for anomalies

### Testing After Rollback

```bash
# Test normal flow still works
# Use a real email address (not test@gmail.com)
# Verify:
# 1. OTP email is received
# 2. OTP expires after 10 minutes
# 3. Attempt limits work (max 3 tries)
# 4. OTP is deleted after successful verification
```

### Communication Plan

#### If rollback is needed:
1. **Notify team immediately**
2. **Document the issue**
3. **Test the rollback thoroughly**
4. **Plan fix before re-deploying**

#### Status communication:
```
🚨 ROLLBACK: Fixed OTP feature disabled due to [issue]
✅ RESTORED: Normal authentication flow restored
🔧 INVESTIGATING: Root cause analysis in progress
```

### Prevention for Future Deployments

1. **Always test in staging first**
2. **Deploy during low-traffic hours**
3. **Have monitoring ready before deployment**
4. **Keep rollback commands ready**
5. **Test with both test and real accounts**

### Emergency Contacts

- **Firebase Console**: https://console.firebase.google.com/
- **Function Logs**: Firebase Console → Functions → Logs
- **Firestore**: Firebase Console → Firestore Database

### Files to Check After Issues

1. `functions/lib/auth/otp.js` - Main OTP verification logic
2. `src/features/authentication/services/otpService.ts` - Client OTP service
3. `functions/utils/testAccounts.js` - Test account configuration
4. Firebase Functions logs for error details

Remember: **Better safe than sorry** - rollback if in doubt, investigate offline, then redeploy with fixes.