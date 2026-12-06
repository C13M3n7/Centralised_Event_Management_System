# 🔐 Authentication & User Management Testing

This directory contains comprehensive testing resources for **Authentication & User Management** functionality in the COS40005 Event Management System.

## 📁 Directory Structure

```
testing/authentication/
├── README.md                           # This file - main testing overview
├── manual-tests/
│   ├── google-signin-error-testing.md     # Google sign-in manual test cases
│   ├── popup-blocking-test-guide.md       # Browser popup blocking tests  
│   ├── network-error-testing.md           # Network connectivity tests
│   └── authentication-checklist.md        # Complete manual testing checklist
├── automated-tests/
│   ├── unit-tests-summary.md              # Overview of existing unit tests
│   └── test-execution-results.md          # Automated test execution results
└── documentation/
    ├── AUTHENTICATION_BUG_FIXES.md        # Bug fixes and resolutions
    ├── AUTHENTICATION_TESTING_SUMMARY.md  # Overall testing summary report
    └── GOOGLE_SIGNIN_ERROR_HANDLING.md    # Google sign-in error handling guide
```

## 🎯 Core Testing Focus Areas

### 1. 🔑 Google Sign-In Testing
- **Objective**: Ensure robust Google OAuth authentication
- **Coverage**: 
  - ✅ Popup blocking detection and user notification
  - ✅ Network error handling with retry mechanisms
  - ✅ User cancellation and error recovery flows
  - ✅ Invalid account handling and validation

### 2. 👥 Role Switching Testing (User/Vendor/Admin)
- **Objective**: Validate role-based access and transitions
- **Coverage**:
  - ✅ User role assignment and validation
  - ✅ Vendor approval process and access controls
  - ✅ Admin dashboard access and permissions
  - ✅ Role persistence across sessions

### 3. 🔐 Token Persistence Testing
- **Objective**: Ensure secure and reliable session management
- **Coverage**:
  - ✅ Token storage and retrieval mechanisms
  - ✅ Token refresh and expiration handling
  - ✅ Cross-tab session synchronization
  - ✅ Secure token cleanup on logout

## 🚀 Quick Start Guide

### For Google Sign-In Testing:
1. **Manual Testing**: See `manual-tests/google-signin-error-testing.md`
2. **Error Scenarios**: Use `documentation/GOOGLE_SIGNIN_ERROR_HANDLING.md`
3. **Bug Fixes**: Review `documentation/AUTHENTICATION_BUG_FIXES.md`

### For Role Switching Testing:
1. **Test Guide**: Follow `documentation/ROLE_SWITCHING_TEST_GUIDE.md`
2. **Manual Verification**: Test different user types (user/vendor/admin)
3. **Access Control**: Verify dashboard permissions for each role

### For Token Persistence Testing:
1. **Comprehensive Guide**: Use `documentation/TOKEN_PERSISTENCE_TEST_GUIDE.md`
2. **Browser Testing**: Test across different browsers and sessions
3. **Security Validation**: Verify token security and cleanup

### Automated Tests:
```bash
# Run all authentication tests
npm test -- --grep="auth"

# Run specific test suites
npm run test:unit -- authentication
npm run test:e2e -- authentication
```

## 📊 Test Coverage Overview

| Focus Area | Unit Tests | Manual Tests | Documentation | Status |
|------------|------------|--------------|---------------|---------|
| 🔑 Google Sign-In | ✅ 18 tests | ✅ 13 scenarios | ✅ Complete | ✅ |
| 👥 Role Switching | ✅ 15 tests | ✅ 8 scenarios | ✅ Complete | ✅ |
| 🔐 Token Persistence | ✅ 19 tests | ✅ 9 scenarios | ✅ Complete | ✅ |

**Total**: 52 automated tests + 30 manual test scenarios

## 🔧 Testing Tools & Resources

### Development Testing Tools
- **Test Buttons**: Available in development mode
- **Network Simulation**: Browser DevTools offline mode
- **Console Functions**: `window.simulateNetworkError()` for error testing
- **Popup Testing**: Browser popup blocking controls

### Documentation Resources
- **Bug Fixes**: `AUTHENTICATION_BUG_FIXES.md`
- **Test Summaries**: `AUTHENTICATION_TESTING_SUMMARY.md`  
- **Error Handling**: `GOOGLE_SIGNIN_ERROR_HANDLING.md`
- **Role Switching**: `ROLE_SWITCHING_TEST_GUIDE.md`
- **Token Management**: `TOKEN_PERSISTENCE_TEST_GUIDE.md`

## ✅ Current Status

All three core authentication areas have been thoroughly tested and documented:

- **Google Sign-In**: Error handling implemented and tested ✅
- **Role Switching**: Access controls validated across all user types ✅  
- **Token Persistence**: Session management working reliably ✅
| OTP Authentication | ✅ | ⏳ | ✅ | In Progress |
| Role Management | ✅ | ✅ | ✅ | Complete |
| Session Handling | ✅ | ⏳ | ✅ | In Progress |

## 👥 Team Members

- **Nicholas**: Authentication & User Management
- **Testing Branch**: `testing/Nicholas-Auth&User-Management`

---

*Last Updated: October 27, 2025*