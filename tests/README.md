# Authentication Testing Guide - Focused Approach

## 🎯 **Overview**

This guide provides **focused testing** for Authentication & User Management features, specifically targeting:
- ✅ Google Sign-in functionality
- ✅ Role switching (user/vendor/admin)
- ✅ Token persistence
- ❌ **Excludes**: UI/UX and Cross-browser testing

## 🚀 **Quick Start**

### Run Core Authentication Tests
```bash
# Run focused authentication tests (Recommended)
npm run test:auth-core
```

**Expected Output:**
```
✓ tests/unit/authentication/google-signin.test.ts (13 tests)
✓ tests/unit/authentication/role-switching.test.ts (19 tests) 
✓ tests/unit/authentication/token-persistence.test.ts (20 tests)

Test Files  3 passed (3)
Tests       52 passed (52)
Duration    ~6s
```

---

## 🔧 **Core Testing (Recommended)**

### Unit Tests - Your Main Focus
Test authentication logic without browser complexity:

```bash
# Primary command - run this for your assignment
npm run test:auth-core

# Alternative commands
npm run test:unit:run      # All unit tests (53 total)
npm run test:auth          # Authentication tests only
```

**What Gets Tested:**
- ✅ Google Sign-in OAuth flow (13 tests)
- ✅ Role switching logic (19 tests)
- ✅ Token persistence mechanisms (20 tests)
- ✅ Error handling scenarios
- ✅ Security validation

### Optional E2E Tests
Browser-based testing (not required for your assignment focus):

```bash
# Run all E2E tests
npm run test:e2e

# Run E2E tests with UI mode (visual test runner)
npm run test:e2e:ui

# Run only authentication E2E tests
npx playwright test tests/e2e/authentication

# Run specific test file
npx playwright test tests/e2e/authentication/google-signin.spec.ts
```

**E2E Test Coverage:**
- ✅ Complete Google OAuth flow
- ✅ Role-based dashboard redirection
- ✅ Route protection mechanisms
- ✅ Token persistence across sessions
- ✅ Multi-tab synchronization
- ✅ Cross-browser compatibility

### Test Configuration

**Playwright Configuration** (`playwright.config.ts`):
- Tests run against `http://localhost:5173`
- Supports Chrome, Firefox, Safari, and mobile viewports
- Automatic screenshots on failure
- Video recording for debugging

**Vitest Configuration** (`vitest.config.ts`):
- Uses happy-dom for DOM simulation
- Firebase modules are mocked
- SvelteKit modules are mocked
- Global test setup in `tests/helpers/vitest-setup.ts`

---

## 📋 **Manual Testing**

### Complete Manual Testing Checklist
Comprehensive manual test cases are documented in:
```
tests/manual/authentication-testing-checklist.md
```

### Key Manual Testing Areas

1. **Google Sign-in Flow**
   - New user registration
   - Returning user authentication
   - Error handling (popup blocked, cancelled auth, network errors)
   - UI/UX behavior during authentication

2. **Role Switching & Navigation**
   - User → User Dashboard
   - Vendor → Vendor Dashboard  
   - Admin → Admin Dashboard
   - Route protection enforcement
   - Dynamic role changes

3. **Token Persistence**
   - localStorage persistence across page reloads
   - Session cookie management
   - Token refresh mechanisms
   - Multi-tab synchronization

4. **Cross-Browser Testing**
   - Chrome, Firefox, Safari, Edge compatibility
   - Mobile browser testing
   - Responsive design verification

5. **Security Testing**
   - Token security verification
   - Session hijacking prevention
   - Complete logout cleanup

### Manual Testing Best Practices

```bash
# Start fresh development server
npm run dev

# Clear browser data before each test session
# Use browser developer tools to inspect:
# - localStorage for auth state
# - Network tab for API calls
# - Console for error messages
# - Application tab for cookies
```

---

## 🏗️ **Test Structure**

### Directory Structure
```
tests/
├── unit/
│   └── authentication/
│       ├── google-signin.test.ts
│       ├── role-switching.test.ts
│       └── token-persistence.test.ts
├── e2e/
│   └── authentication/
│       ├── google-signin.spec.ts
│       ├── role-switching.spec.ts
│       └── token-persistence.spec.ts
├── helpers/
│   ├── auth-test-utils.ts
│   ├── page-objects.ts
│   └── vitest-setup.ts
└── manual/
    └── authentication-testing-checklist.md
```

### Test Utilities

**auth-test-utils.ts** - Unit testing helpers:
- Mock user creation
- Firebase mocking utilities
- localStorage simulation
- Test data constants

**page-objects.ts** - E2E testing helpers:
- Page Object Model for authentication pages
- Common test setup functions
- Cross-browser testing utilities

---

## 🧪 **Testing Scenarios**

### Focus Areas (Your Assignment)
✅ **Google Sign-in Testing**
- OAuth popup flow
- User creation/retrieval
- Error handling

✅ **Role Switching Testing**  
- User/vendor/admin role assignment
- Route protection
- Dynamic role changes

✅ **Token Persistence Testing**
- localStorage persistence
- Session cookies
- Token refresh mechanisms

### Areas NOT to Test (Handled by teammates)
❌ Vendor registration/approval workflows
❌ Event CRUD operations
❌ F&B menu integration
❌ Payment system integration
❌ Responsive design (covered in UI/UX testing)

---

## 🔍 **Debugging Tests**

### Unit Test Debugging
```bash
# Run tests in watch mode with verbose output
npx vitest --watch --reporter=verbose

# Run specific test file
npx vitest tests/unit/authentication/google-signin.test.ts

# Debug with console logs
npx vitest --reporter=verbose --no-coverage
```

### E2E Test Debugging
```bash
# Run with browser visible (headed mode)
npx playwright test --headed

# Run with debugging tools
npx playwright test --debug

# Generate test report
npx playwright show-report
```

### Common Issues & Solutions

**Issue:** Tests fail with Firebase connection errors
**Solution:** Ensure Firebase mocks are properly set up in vitest-setup.ts

**Issue:** E2E tests fail with popup blocked errors
**Solution:** Check that Google OAuth mocking is configured in page setup

**Issue:** localStorage tests fail
**Solution:** Verify happy-dom environment is configured in vitest.config.ts

**Issue:** Role switching tests inconsistent
**Solution:** Ensure proper cleanup between tests with beforeEach hooks

---

## 📊 **Test Reporting**

### Generate Test Reports
```bash
# Generate unit test coverage report
npx vitest --coverage

# Generate E2E test report
npx playwright test --reporter=html

# View E2E test report
npx playwright show-report
```

### Test Metrics to Track
- **Test Coverage:** Aim for >80% on authentication modules
- **Pass Rate:** All tests should pass consistently  
- **Performance:** E2E tests should complete within reasonable time
- **Cross-browser:** Tests should pass on Chrome, Firefox, Safari

---

## 🎯 **Test Execution Strategy**

### Development Workflow
1. **Unit Tests First:** Run unit tests during development
2. **E2E Tests for Integration:** Run E2E tests for complete flows
3. **Manual Testing for Edge Cases:** Use manual checklist for complex scenarios
4. **Cross-browser Verification:** Test on multiple browsers before deployment

### CI/CD Integration
```bash
# Add to GitHub Actions or similar CI pipeline
npm run test:unit:run  # Fast unit tests
npm run test:e2e      # Comprehensive E2E tests
```

### Before Deployment Checklist
- [ ] All unit tests pass
- [ ] All E2E tests pass
- [ ] Manual testing checklist completed
- [ ] Cross-browser testing verified
- [ ] Security testing completed
- [ ] Performance acceptable

---

## 📞 **Support & Troubleshooting**

### Common Commands
```bash
# Reset test environment
rm -rf node_modules/.vite && npm run dev

# Clear Playwright browsers
npx playwright install --force

# Restart development server
npm run dev

# Check TypeScript errors
npm run check
```

### Getting Help
- Check test logs and error messages
- Review browser developer tools during E2E tests
- Ensure all dependencies are installed correctly
- Verify Firebase project configuration

### Test Data Management
- Use consistent test accounts across all tests
- Clear browser state between manual test sessions
- Document any test data changes in team communication

---

## 🏁 **Success Criteria**

Authentication & User Management testing is successful when:

✅ **All automated tests pass consistently**
✅ **Manual testing checklist is completed**
✅ **Cross-browser compatibility verified** 
✅ **Security testing shows no vulnerabilities**
✅ **Performance meets acceptable standards**
✅ **Edge cases are handled gracefully**
✅ **Documentation is complete and accurate**

Remember: Focus on your assigned areas (Authentication & User Management) and avoid overlapping with your teammates' testing responsibilities (Vendor Workflow, Event Management, UI/UX, Payment & Booking).