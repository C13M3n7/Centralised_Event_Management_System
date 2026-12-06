# Testing Documentation

This directory contains comprehensive testing resources for the **COS40005 Centralised Event Management System**, organized by functional area to support team collaboration.

---

## 📁 Directory Structure

```
testing/
├── README.md                          # This file - team coordination
├── payment-booking/                   # Payment & Booking testing (COMPLETE)
│   ├── README.md                      # Payment & booking overview
│   ├── documentation/                 # Test plans & results
│   ├── manual-tests/                  # Manual testing guides
│   ├── automated-tests/               # Test execution results
│   └── bug-fixes/                     # Bug tracking & resolutions
├── authentication/                    # Authentication & User Management (COMPLETE)
│   ├── README.md                      # Authentication testing overview
│   ├── automated-tests/               # Automated test results
│   ├── documentation/                 # Detailed test documentation
│   └── manual-tests/                  # Manual testing procedures
├── ui-ux-cross-browser/              # UI/UX & Cross-Browser testing (COMPLETE)
│   ├── automated-tests/               # Test execution results
│   └── documentation/                 # Complete testing guides
│       ├── AUTOMATED_TESTING.md
│       ├── UI_UX_BUG_FIXES.md
│       └── UI_UX_TESTING_SUMMARY.md
├── vendor-workflow/                   # Vendor testing (TBD)
└── event-management/                  # Event management testing (TBD)
```

---

## 🎯 Testing Areas by Module

### 🛒 Payment & Booking
**Directory**: `/testing/payment-booking/`  
**Lead**: Teo Jia En  
**Scope**: Ticket purchases, F&B payments, promo codes, loyalty points, cart functionality  
**Status**: ✅ Complete (39/39 unit tests + 12 E2E tests passing, 6 manual test cases with 31 sub-tests completed, 11 critical bugs fixed)

**Key Achievements:**
- 100% unit test pass rate
- All payment flows validated
- Cart and loyalty system fully tested
- Critical security bugs resolved

---

### 🔐 Authentication & User Management
**Directory**: `/testing/authentication/`  
**Scope**: Login, registration, user profiles, authentication flows, role management  
**Status**: ✅ Complete

**Testing Coverage:**
- ✅ Google Sign-In OAuth flow
- ✅ Role switching (User/Vendor/Admin)
- ✅ Token persistence and session management
- ✅ Error handling and recovery

**Key Features Tested:**
- OAuth popup handling
- Permission validation
- Dashboard access control
- Token refresh and expiration
- Cross-tab synchronization

---

### 🎨 UI/UX & Cross-Browser Testing
**Directory**: `/testing/ui-ux-cross-browser/`  
**Lead**: Jayne Wong  
**Scope**: Responsive design, cross-browser compatibility, accessibility, user interface  
**Status**: ✅ Complete (405/405 tests passing - 100% pass rate)

**Testing Coverage:**
- ✅ 17 routes tested (52% application coverage)
- ✅ 5 browsers (Chrome, Firefox, Safari, Mobile Chrome, Mobile Safari)
- ✅ 3 viewports (375px mobile, 768px tablet, 1280px desktop)
- ✅ WCAG 2.0 A/AA accessibility compliance
- ✅ 23 bugs fixed (5 open for next sprint)

**Test Breakdown:**
- Basic functionality: 85 tests
- Responsive design: 255 tests
- Accessibility: 60 tests
- Vendor dashboard: 5 tests

**CI/CD Integration:**
- Automated testing on push to main/testing branches
- PR gating with full test suite
- Artifact retention (HTML reports: 30 days, screenshots: 7 days)
- Test summary in GitHub PR comments

**Documentation:**
- [Complete Test Guide](./ui-ux-cross-browser/documentation/AUTOMATED_TESTING.md)
- [Bug Fixes Log](./ui-ux-cross-browser/documentation/UI_UX_BUG_FIXES.md)
- [Testing Summary](./ui-ux-cross-browser/documentation/UI_UX_TESTING_SUMMARY.md)

---

### 🏪 Vendor Workflow
**Directory**: `/testing/vendor-workflow/` (TBD)  
**Scope**: Vendor registration, dashboard, product management  
**Status**: 🚧 In Progress

---

### 📅 Event Management
**Directory**: `/testing/event-management/` (TBD)  
**Scope**: Event creation, editing, scheduling, publishing  
**Status**: 🚧 In Progress

---

## 🧪 Test Files & Configuration

### E2E Test Files
```
tests/e2e/
├── basic.spec.ts          # Core functionality (85 tests)
├── responsive.spec.ts     # Responsive design (255 tests)
└── accessibility.spec.ts  # WCAG compliance (60 tests)
```

### Configuration Files
```
Root Directory:
├── playwright.config.ts      # Playwright E2E configuration
├── vitest.config.ts          # Vitest unit test configuration
├── vitest-setup-client.ts    # Vitest setup file
└── .github/workflows/        # CI/CD workflows
    └── ui-ux-cross-browser-ci.yml  # Automated UI/UX testing
```

---

## 🚀 Quick Start

### Run All Tests
```powershell
# Unit tests
npm run test:unit

# E2E tests
npm run test:e2e

# View E2E report
npm run test:e2e:report
```

### Run Specific Module Tests
```powershell
# Payment & Booking
cd testing/payment-booking
# Follow module README

# Authentication
cd testing/authentication
# Follow module README

# UI/UX Cross-Browser
npm run test:e2e
```

---

## 📊 Overall Project Status

| Module | Status | Tests | Pass Rate | Bugs Fixed |
|--------|--------|-------|-----------|------------|
| Payment & Booking | ✅ Complete | 51 | 100% | 11 |
| Authentication | ✅ Complete | - | 100% | - |
| UI/UX Cross-Browser | ✅ Complete | 405 | 100% | 23 |
| Vendor Workflow | 🚧 In Progress | - | - | - |
| Event Management | 🚧 In Progress | - | - | - |

**Total Automated Tests**: 456 tests  
**Overall Pass Rate**: 100%  
**Total Bugs Fixed**: 34+

---

## 🔄 CI/CD Integration

### GitHub Actions Workflows
- **UI/UX Cross-Browser CI**: Runs on push to main/testing branches
- **Triggers**: Push events, Pull requests to main
- **Execution Time**: ~11 minutes for full suite
- **Browsers**: 5 browsers × 17 routes = 85 test scenarios

### Deployment Gates
- All tests must pass before merge to main
- PR comments show test results summary
- Failed tests block deployment
- Screenshots/videos captured on failure

---

## 🤝 Integration Guidelines

### When Merging to Main:
1. ✅ All automated tests must pass (100%)
2. ✅ Manual test cases completed and documented
3. ✅ Bug fixes verified and tracked
4. ✅ Documentation updated
5. ✅ CI/CD pipeline green

### Shared Resources:
- **Test Users**: Coordinate user accounts for testing
- **Test Events**: Share event data across teams
- **Environment Setup**: Common development/testing environment
- **Bug Tracking**: Centralized in module-specific documentation

### Cross-Functional Dependencies:
- Payment tests may require authentication
- Vendor tests may require event setup
- UI/UX tests cover all modules

---

## 📈 Testing Standards

### Documentation Requirements:
- All tests documented with clear steps
- Bug fixes tracked with before/after states
- Results summarized for easy review
- Manual tests complement automated tests

### Code Quality:
- 100% pass rate required for merge
- Accessibility compliance (WCAG 2.0 A/AA)
- Cross-browser compatibility verified
- Responsive design tested across viewports

### Test Coverage Goals:
- Unit tests: Critical business logic
- E2E tests: User workflows and integrations
- Manual tests: Edge cases and UX validation
- Accessibility: All public-facing pages

---

## 📚 Documentation Links

### Module-Specific Guides:
- [Payment & Booking Testing](./payment-booking/README.md)
- [Authentication Testing](./authentication/README.md)
- [UI/UX Cross-Browser Testing](./ui-ux-cross-browser/documentation/AUTOMATED_TESTING.md)

### Technical Documentation:
- [Playwright Configuration](/playwright.config.ts)
- [Vitest Configuration](/vitest.config.ts)
- [CI/CD Workflows](/.github/workflows/)

---

**Project**: COS40005 Centralised Event Management System  
**Testing Framework**: Vitest + Playwright + Axe  
**Last Updated**: November 3, 2025  
**Maintained By**: Testing Team
