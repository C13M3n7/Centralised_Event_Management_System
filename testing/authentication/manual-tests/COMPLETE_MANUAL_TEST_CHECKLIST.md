# 📋 Complete Manual Testing Checklist - Authentication & User Management

## 🎯 **Testing Instructions**
This checklist provides **full step-by-step instructions** for manually testing all 52 authentication test cases. Mark each test as ✅ **PASS**, ❌ **FAIL**, or ⏳ **SKIP**.

---

## 🔐 **1. Google Sign-in Authentication Tests** (13 tests)

### **Test 1.1: Successful Google Sign-in with New User**
**What it tests:** OAuth flow works for new users

**Pre-requisites:**
- [ ] Clear browser cache and localStorage
- [ ] Use Google account NOT registered in system
- [ ] Ensure popups are allowed

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Click "Sign in with Google" button
3. [ ] Complete Google OAuth in popup (select account, grant permissions)
4. [ ] Wait for popup to close automatically

**Expected Results:**
- [ ] Google popup opens successfully
- [ ] User completes authentication without errors  
- [ ] Popup closes automatically
- [ ] User redirected to appropriate dashboard
- [ ] New user profile created in system
- [ ] localStorage contains auth data

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.2: Successful Google Sign-in with Returning User**
**What it tests:** OAuth flow works for existing users

**Pre-requisites:**
- [ ] Clear browser cache and localStorage
- [ ] Use Google account ALREADY registered in system
- [ ] Ensure popups are allowed

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Click "Sign in with Google" button
3. [ ] Select existing Google account in popup
4. [ ] Complete authentication

**Expected Results:**
- [ ] Existing user profile is retrieved correctly
- [ ] User redirected based on their role (user/vendor/admin)
- [ ] Previous user preferences maintained
- [ ] Auth state persists in localStorage

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.3: Popup Blocked Error Handling** ⭐
**What it tests:** System handles popup blocking gracefully

**Pre-requisites:**
- [ ] Enable popup blocker in browser
- [ ] Chrome: `chrome://settings/content/popups` → "Don't allow sites to send pop-ups"
- [ ] Firefox: Settings → Privacy & Security → Block pop-up windows

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Click "Sign in with Google" button
3. [ ] Verify no popup opens (blocked by browser)
4. [ ] Check for error notification

**Expected Results:**
- [ ] No Google popup opens (blocked)
- [ ] Red error notification appears in top-right corner
- [ ] Error message: "Popup was blocked by your browser..."
- [ ] Loading spinner stops immediately
- [ ] User remains on login page

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.4: Authentication Cancelled by User**
**What it tests:** Handles user canceling OAuth flow

**Pre-requisites:**
- [ ] Ensure popups are allowed
- [ ] Clear browser state

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Click "Sign in with Google" button
3. [ ] When Google popup opens, click the X button to close it
4. [ ] Check system response

**Expected Results:**
- [ ] Google popup opens successfully
- [ ] User can close popup manually
- [ ] System shows error: "Sign-in was cancelled. Please try again."
- [ ] Loading spinner clears
- [ ] User can retry authentication

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.5: Network Error During Authentication** ⭐
**What it tests:** Handles network failures during OAuth

**Pre-requisites:**
- [ ] Ensure popups are allowed
- [ ] Access to browser DevTools

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Open DevTools → Network tab
3. [ ] Set network to "Offline" mode
4. [ ] Click "Sign in with Google" button
5. [ ] Check error handling

**Alternative Method:**
1. [ ] Navigate to `/auth/login`
2. [ ] Disconnect internet completely
3. [ ] Click "Sign in with Google" button

**Expected Results:**
- [ ] Red error notification popup appears
- [ ] Error message: "Network error occurred during authentication..."
- [ ] Offline warning banner appears below header
- [ ] Loading spinner clears
- [ ] No 500 errors when navigating

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.6: Auth Store Updates on Sign-in**
**What it tests:** Authentication state management

**Pre-requisites:**
- [ ] Browser DevTools available
- [ ] Valid Google account

**Steps:**
1. [ ] Open DevTools → Console tab
2. [ ] Navigate to `/auth/login`
3. [ ] In console, type: `window.$authStore` to check initial state
4. [ ] Complete Google sign-in
5. [ ] Check `window.$authStore` again after sign-in

**Expected Results:**
- [ ] Initial auth store shows unauthenticated state
- [ ] After sign-in, auth store contains user data
- [ ] User object has correct email, name, role
- [ ] isAuthenticated flag is true

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.7: localStorage Persistence**
**What it tests:** Auth data persists in browser storage

**Pre-requisites:**
- [ ] Valid Google account

**Steps:**
1. [ ] Complete Google sign-in
2. [ ] Open DevTools → Application tab → Storage → Local Storage
3. [ ] Look for authentication-related keys
4. [ ] Check values contain user data
5. [ ] Sign out and check localStorage again

**Expected Results:**
- [ ] localStorage contains auth keys after sign-in
- [ ] User data is properly stored
- [ ] localStorage is cleared after logout
- [ ] No sensitive data remains after logout

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.8: Corrupted localStorage Handling**
**What it tests:** System handles corrupted storage data

**Pre-requisites:**
- [ ] Browser DevTools access

**Steps:**
1. [ ] Sign in successfully
2. [ ] Open DevTools → Application → Local Storage
3. [ ] Find auth-related keys and modify values to invalid JSON
4. [ ] Refresh the page
5. [ ] Check system behavior

**Expected Results:**
- [ ] System detects corrupted data
- [ ] Corrupted data is cleared automatically
- [ ] User is prompted to sign in again
- [ ] No JavaScript errors in console

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.9: Loading State Management**
**What it tests:** Loading states during authentication

**Pre-requisites:**
- [ ] Clear browser state

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Click "Sign in with Google" button
3. [ ] Observe loading states during OAuth flow
4. [ ] Check loading indicators disappear after completion

**Expected Results:**
- [ ] Loading spinner appears when clicked
- [ ] Button shows loading state
- [ ] Loading clears after success/failure
- [ ] No stuck loading states

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.10: Authentication Error States**
**What it tests:** Error state management

**Pre-requisites:**
- [ ] Access to simulate errors

**Steps:**
1. [ ] Navigate to `/auth/login`
2. [ ] Use development console: `window.simulateNetworkError()`
3. [ ] Try to sign in
4. [ ] Check error state handling

**Expected Results:**
- [ ] Error state is properly displayed
- [ ] User can recover from error
- [ ] Error clears on retry
- [ ] No persistent error states

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.11: Undefined User Handling**
**What it tests:** Null safety for user objects

**Pre-requisites:**
- [ ] Browser console access

**Steps:**
1. [ ] Navigate to application
2. [ ] In console: `window.$authStore.set({user: undefined})`
3. [ ] Navigate around the application
4. [ ] Check for JavaScript errors

**Expected Results:**
- [ ] No JavaScript errors with undefined user
- [ ] Application handles null user gracefully
- [ ] User is prompted to authenticate
- [ ] No crashes or blank screens

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.12: Missing localStorage Fallback**
**What it tests:** Handles localStorage unavailability

**Pre-requisites:**
- [ ] Browser settings access

**Steps:**
1. [ ] Disable localStorage in browser (or use private browsing)
2. [ ] Try to sign in
3. [ ] Check system behavior
4. [ ] Verify fallback mechanisms work

**Expected Results:**
- [ ] System detects localStorage unavailability
- [ ] Fallback storage mechanism used
- [ ] Authentication still works
- [ ] User is informed if needed

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 1.13: Server-Side Rendering Compatibility**
**What it tests:** SSR compatibility (no window object)

**Pre-requisites:**
- [ ] Access to server logs or build process

**Steps:**
1. [ ] Run `npm run build`
2. [ ] Check build logs for SSR errors
3. [ ] Verify no window object references break build
4. [ ] Test authentication after build

**Expected Results:**
- [ ] Build completes without SSR errors
- [ ] No window object errors in server logs
- [ ] Authentication works in production build
- [ ] Proper environment detection

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

## 👤 **2. Role Switching Tests** (19 tests)

### **Test 2.1: Regular User Role Detection**
**What it tests:** System correctly identifies regular users

**Pre-requisites:**
- [ ] User account with NO vendor/admin roles
- [ ] Clear browser state

**Steps:**
1. [ ] Sign in with regular user account
2. [ ] Check browser console: `window.$authStore.subscribe(s => console.log(s.user.role))`
3. [ ] Navigate to `/user-dashboard`
4. [ ] Try accessing `/vendor-dashboard` (should be blocked)

**Expected Results:**
- [ ] User role is detected as "user" or equivalent
- [ ] User dashboard is accessible
- [ ] Vendor/admin dashboards are blocked
- [ ] Role badge shows "User" in UI

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.2: Vendor User Role Detection**
**What it tests:** System correctly identifies vendor users

**Pre-requisites:**
- [ ] User account with vendor role/approval
- [ ] Clear browser state

**Steps:**
1. [ ] Sign in with vendor user account
2. [ ] Check console for role detection
3. [ ] Navigate to `/vendor-dashboard`
4. [ ] Verify vendor-specific features are available

**Expected Results:**
- [ ] User role includes vendor privileges
- [ ] Vendor dashboard is accessible
- [ ] Vendor-specific menu items appear
- [ ] Role badge shows "Vendor" in UI

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.3: Admin User Role Detection**
**What it tests:** System correctly identifies admin users

**Pre-requisites:**
- [ ] User account with admin privileges
- [ ] Clear browser state

**Steps:**
1. [ ] Sign in with admin user account
2. [ ] Check console for role detection
3. [ ] Navigate to `/admin-dashboard`
4. [ ] Verify admin-specific features are available

**Expected Results:**
- [ ] User role includes admin privileges
- [ ] Admin dashboard is accessible
- [ ] Admin-specific menu items appear
- [ ] Role badge shows "Admin" in UI

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.4: Regular User Dashboard Redirect**
**What it tests:** Regular users are redirected correctly

**Pre-requisites:**
- [ ] Regular user account

**Steps:**
1. [ ] Sign in with regular user
2. [ ] Check automatic redirect after sign-in
3. [ ] Verify landing page is user dashboard
4. [ ] Try direct navigation to other dashboards

**Expected Results:**
- [ ] Automatically redirected to `/user-dashboard`
- [ ] User dashboard displays correctly
- [ ] Other dashboards remain inaccessible
- [ ] Navigation reflects user role

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.5: Vendor User Dashboard Redirect**
**What it tests:** Vendor users are redirected correctly

**Pre-requisites:**
- [ ] Vendor user account

**Steps:**
1. [ ] Sign in with vendor user
2. [ ] Check automatic redirect after sign-in
3. [ ] Verify landing page is vendor dashboard
4. [ ] Check access to user features too

**Expected Results:**
- [ ] Automatically redirected to `/vendor-dashboard`
- [ ] Vendor dashboard displays correctly
- [ ] Can also access user dashboard features
- [ ] Admin dashboard remains blocked

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.6: Admin User Dashboard Redirect**
**What it tests:** Admin users are redirected correctly

**Pre-requisites:**
- [ ] Admin user account

**Steps:**
1. [ ] Sign in with admin user
2. [ ] Check automatic redirect after sign-in
3. [ ] Verify landing page is admin dashboard
4. [ ] Test access to all dashboard types

**Expected Results:**
- [ ] Automatically redirected to `/admin-dashboard`
- [ ] Admin dashboard displays correctly
- [ ] Can access user and vendor dashboards too
- [ ] All features available to admin

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.7: Dual Role Handling (Vendor + Admin)**
**What it tests:** Users with multiple roles work correctly

**Pre-requisites:**
- [ ] User account with both vendor AND admin roles

**Steps:**
1. [ ] Sign in with dual-role user
2. [ ] Check which dashboard loads by default
3. [ ] Test access to both vendor and admin features
4. [ ] Verify no privilege conflicts

**Expected Results:**
- [ ] System handles dual roles without errors
- [ ] Higher privilege (admin) takes precedence
- [ ] Can access features from both roles
- [ ] Role switching works between dashboards

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.8: User to Vendor Promotion**
**What it tests:** Role upgrades work during active session

**Pre-requisites:**
- [ ] Admin account to promote user
- [ ] Regular user account to be promoted

**Steps:**
1. [ ] Sign in as regular user (keep session open)
2. [ ] In another tab, sign in as admin
3. [ ] Promote the user to vendor status
4. [ ] Return to user's tab and refresh/check access

**Expected Results:**
- [ ] User gains vendor privileges immediately or after refresh
- [ ] Can now access vendor dashboard
- [ ] Previous user data remains intact
- [ ] Role badge updates in UI

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.9: Vendor Approval Status Change**
**What it tests:** Vendor approval process affects access

**Pre-requisites:**
- [ ] User with pending vendor application
- [ ] Admin account to approve/deny

**Steps:**
1. [ ] User applies for vendor status
2. [ ] Check that vendor dashboard is not accessible
3. [ ] Admin approves vendor application
4. [ ] User signs out and back in
5. [ ] Check vendor dashboard access

**Expected Results:**
- [ ] Pending vendor cannot access vendor dashboard
- [ ] After approval, vendor dashboard becomes accessible
- [ ] Approval status reflects in user interface
- [ ] Role transition is smooth

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.10: Admin Demotion**
**What it tests:** Role downgrades work correctly

**Pre-requisites:**
- [ ] Admin account to be demoted
- [ ] Super admin account to perform demotion

**Steps:**
1. [ ] Sign in as admin user
2. [ ] Verify admin dashboard access
3. [ ] Another admin demotes this user
4. [ ] Refresh or sign out/in
5. [ ] Check that admin access is removed

**Expected Results:**
- [ ] Admin privileges are removed immediately or after refresh
- [ ] Admin dashboard becomes inaccessible
- [ ] User falls back to appropriate role (user/vendor)
- [ ] No residual admin permissions

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.11: Admin Route Protection**
**What it tests:** Non-admins cannot access admin routes

**Pre-requisites:**
- [ ] Regular user account
- [ ] Vendor user account

**Steps:**
1. [ ] Sign in as regular user
2. [ ] Try to navigate directly to `/admin-dashboard`
3. [ ] Sign out, sign in as vendor
4. [ ] Try to navigate to admin routes again

**Expected Results:**
- [ ] Regular user is blocked from admin routes
- [ ] Vendor user is blocked from admin routes
- [ ] Users are redirected to appropriate dashboard
- [ ] Access control works consistently

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.12: Vendor Route Protection**
**What it tests:** Non-vendors cannot access vendor routes

**Pre-requisites:**
- [ ] Regular user account

**Steps:**
1. [ ] Sign in as regular user
2. [ ] Try to navigate directly to `/vendor-dashboard`
3. [ ] Try to access vendor-specific features
4. [ ] Check that access is properly blocked

**Expected Results:**
- [ ] Regular user is blocked from vendor routes
- [ ] User is redirected to appropriate dashboard
- [ ] Vendor-specific features are not accessible
- [ ] Error/warning message is appropriate

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.13: Admin Universal Access**
**What it tests:** Admins can access all system areas

**Pre-requisites:**
- [ ] Admin user account

**Steps:**
1. [ ] Sign in as admin
2. [ ] Navigate to `/user-dashboard` - should work
3. [ ] Navigate to `/vendor-dashboard` - should work
4. [ ] Navigate to `/admin-dashboard` - should work
5. [ ] Try accessing all major features

**Expected Results:**
- [ ] Admin can access user dashboard
- [ ] Admin can access vendor dashboard
- [ ] Admin can access admin dashboard
- [ ] All features available to admin user

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.14: Role Information Session Persistence**
**What it tests:** Roles persist across browser sessions

**Pre-requisites:**
- [ ] Any user account with specific role

**Steps:**
1. [ ] Sign in and verify role is detected correctly
2. [ ] Close browser completely
3. [ ] Reopen browser and navigate to application
4. [ ] Check that role information is still correct

**Expected Results:**
- [ ] Role information persists after browser restart
- [ ] No need to re-authenticate
- [ ] Correct dashboard loads automatically
- [ ] Role-based access remains consistent

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.15: Role Clearing on Logout**
**What it tests:** Role data is cleared on logout

**Pre-requisites:**
- [ ] Any user account

**Steps:**
1. [ ] Sign in and verify role is set
2. [ ] Check localStorage/console for role data
3. [ ] Sign out
4. [ ] Check that role data is cleared
5. [ ] Verify no residual permissions

**Expected Results:**
- [ ] Role information is cleared from storage
- [ ] No role-based access remains after logout
- [ ] User must re-authenticate for access
- [ ] Clean logout state

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.16: Live Role Updates During Session**
**What it tests:** Role changes reflect in active sessions

**Pre-requisites:**
- [ ] Multi-tab setup or multiple users

**Steps:**
1. [ ] User signed in with current role
2. [ ] Admin changes user's role in another tab/system
3. [ ] Check if role change reflects in user's active session
4. [ ] Test access changes immediately

**Expected Results:**
- [ ] Role changes are detected in active session
- [ ] Access permissions update accordingly
- [ ] User is notified of role change if applicable
- [ ] Smooth transition without crashes

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.17: Role Detection Failure Handling**
**What it tests:** System handles role detection errors

**Pre-requisites:**
- [ ] Ability to simulate role detection errors

**Steps:**
1. [ ] Sign in successfully
2. [ ] Simulate role detection failure (network error, corrupt data)
3. [ ] Check system behavior
4. [ ] Verify fallback mechanisms

**Expected Results:**
- [ ] System detects role detection failure
- [ ] Falls back to safe default (usually regular user)
- [ ] User is informed of the issue
- [ ] No system crashes or blank screens

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.18: Unknown Role Default Handling**
**What it tests:** System handles unrecognized roles

**Pre-requisites:**
- [ ] Ability to set unknown role value

**Steps:**
1. [ ] Modify user role to unknown value (e.g., "superuser", "moderator")
2. [ ] Sign in or refresh application
3. [ ] Check what default role is assigned
4. [ ] Verify access permissions

**Expected Results:**
- [ ] Unknown role defaults to regular user
- [ ] System doesn't crash with unknown role
- [ ] User has safe, minimal permissions
- [ ] Role can be corrected by admin

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 2.19: Concurrent Role Updates**
**What it tests:** Multiple simultaneous role changes

**Pre-requisites:**
- [ ] Multiple admin accounts or rapid role changes

**Steps:**
1. [ ] Set up scenario with multiple role changes happening quickly
2. [ ] Have different admins change user roles simultaneously
3. [ ] Check final role state
4. [ ] Verify no race conditions or conflicts

**Expected Results:**
- [ ] System handles concurrent updates gracefully
- [ ] Final role state is consistent
- [ ] No conflicting permissions
- [ ] Latest change takes precedence

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

## 🔑 **3. Token Persistence Tests** (20 tests)

### **Test 3.1: Auth State localStorage Persistence**
**What it tests:** Authentication data is stored in localStorage

**Pre-requisites:**
- [ ] Valid user account
- [ ] Browser DevTools access

**Steps:**
1. [ ] Clear all browser data
2. [ ] Sign in successfully
3. [ ] Open DevTools → Application → Local Storage
4. [ ] Look for authentication-related keys
5. [ ] Verify data content and structure

**Expected Results:**
- [ ] localStorage contains auth-related keys
- [ ] User data is properly structured
- [ ] Sensitive data is appropriately handled
- [ ] Data is readable and valid JSON

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.2: Auth State Restoration on App Start**
**What it tests:** Stored auth data is restored when app loads

**Pre-requisites:**
- [ ] Previously signed-in state

**Steps:**
1. [ ] Sign in and verify authentication works
2. [ ] Close browser tab (not entire browser)
3. [ ] Open new tab and navigate to application
4. [ ] Check if user is still authenticated
5. [ ] Verify all user data is available

**Expected Results:**
- [ ] User is automatically authenticated
- [ ] No sign-in required
- [ ] User data is fully restored
- [ ] Application functions normally

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.3: Corrupted localStorage Data Handling**
**What it tests:** System handles corrupted storage gracefully

**Pre-requisites:**
- [ ] Browser DevTools access

**Steps:**
1. [ ] Sign in successfully
2. [ ] Open DevTools → Application → Local Storage
3. [ ] Find auth keys and modify values to invalid JSON (e.g., `{broken json`)
4. [ ] Refresh the page
5. [ ] Check system behavior

**Expected Results:**
- [ ] System detects corrupted data
- [ ] Corrupted data is cleared automatically
- [ ] User is prompted to sign in again
- [ ] No JavaScript errors or crashes

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.4: localStorage Cleanup on Logout**
**What it tests:** All auth data is removed on logout

**Pre-requisites:**
- [ ] Signed-in state

**Steps:**
1. [ ] Sign in and verify localStorage has auth data
2. [ ] Note all auth-related keys in localStorage
3. [ ] Sign out using logout button
4. [ ] Check localStorage after logout
5. [ ] Verify complete cleanup

**Expected Results:**
- [ ] All auth-related keys are removed
- [ ] No sensitive data remains in localStorage
- [ ] Storage is clean after logout
- [ ] User cannot access protected areas

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.5: Multi-Tab Auth State Synchronization**
**What it tests:** Auth state stays synced across browser tabs

**Pre-requisites:**
- [ ] Ability to open multiple tabs

**Steps:**
1. [ ] Open Tab 1 and sign in
2. [ ] Open Tab 2 with same application
3. [ ] Verify Tab 2 shows user as authenticated
4. [ ] Sign out from Tab 1
5. [ ] Check Tab 2 authentication status

**Expected Results:**
- [ ] Tab 2 automatically shows authenticated state
- [ ] Logout in Tab 1 affects Tab 2
- [ ] Both tabs stay synchronized
- [ ] No inconsistent auth states

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.6: Session Cookie Creation**
**What it tests:** Session cookies are created after authentication

**Pre-requisites:**
- [ ] Browser DevTools access

**Steps:**
1. [ ] Clear all cookies
2. [ ] Sign in successfully
3. [ ] Open DevTools → Application → Cookies
4. [ ] Look for session-related cookies
5. [ ] Verify cookie properties (secure, httpOnly, etc.)

**Expected Results:**
- [ ] Session cookie is created after sign-in
- [ ] Cookie has appropriate security settings
- [ ] Cookie contains necessary session data
- [ ] Cookie expiration is set correctly

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.7: Session Cookie Creation Failure Handling**
**What it tests:** System handles cookie creation failures

**Pre-requisites:**
- [ ] Ability to block cookies

**Steps:**
1. [ ] Block cookies in browser settings
2. [ ] Try to sign in
3. [ ] Check system behavior
4. [ ] Verify fallback mechanisms

**Expected Results:**
- [ ] System detects cookie creation failure
- [ ] Appropriate fallback mechanism used
- [ ] User is informed if necessary
- [ ] Authentication still works or fails gracefully

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.8: Session Cookie Cleanup on Logout**
**What it tests:** Session cookies are removed on logout

**Pre-requisites:**
- [ ] Signed-in state with session cookies

**Steps:**
1. [ ] Verify session cookies exist
2. [ ] Sign out
3. [ ] Check cookies after logout
4. [ ] Verify complete cleanup

**Expected Results:**
- [ ] Session cookies are removed after logout
- [ ] No session data remains in cookies
- [ ] Clean logout state
- [ ] Cannot access protected areas

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.9: Automatic Token Refresh**
**What it tests:** Expired tokens are refreshed automatically

**Pre-requisites:**
- [ ] Signed-in state
- [ ] Ability to wait for token expiration or simulate it

**Steps:**
1. [ ] Sign in and note token expiration time
2. [ ] Wait for token to approach expiration (or simulate)
3. [ ] Make an API call or navigate to protected area
4. [ ] Check if token is refreshed automatically

**Expected Results:**
- [ ] Token is refreshed before expiration
- [ ] No interruption to user experience
- [ ] New token has updated expiration
- [ ] API calls continue to work

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.10: Token Refresh Failure Handling**
**What it tests:** System handles token refresh failures

**Pre-requisites:**
- [ ] Ability to simulate refresh failures

**Steps:**
1. [ ] Sign in successfully
2. [ ] Simulate token refresh failure (network error, invalid refresh token)
3. [ ] Try to access protected areas
4. [ ] Check system response

**Expected Results:**
- [ ] System detects refresh failure
- [ ] User is prompted to sign in again
- [ ] No broken states or errors
- [ ] Graceful fallback to login

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.11: Proactive Token Refresh Before API Calls**
**What it tests:** Tokens are refreshed before making API requests

**Pre-requisites:**
- [ ] Signed-in state
- [ ] Ability to monitor network requests

**Steps:**
1. [ ] Sign in and wait for token to be near expiration
2. [ ] Open DevTools → Network tab
3. [ ] Make an API call (e.g., load dashboard data)
4. [ ] Check if token refresh happens before API call

**Expected Results:**
- [ ] Token refresh occurs before API call
- [ ] API call uses fresh token
- [ ] No API call failures due to expired tokens
- [ ] Smooth user experience

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.12: Custom Token Authentication**
**What it tests:** System can authenticate with custom tokens

**Pre-requisites:**
- [ ] Custom token generation capability

**Steps:**
1. [ ] Generate custom authentication token
2. [ ] Use custom token to sign in
3. [ ] Verify authentication works
4. [ ] Check token properties and data

**Expected Results:**
- [ ] Custom token authentication works
- [ ] User data is correctly populated
- [ ] Session is established properly
- [ ] All features work with custom token

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.13: Custom Token Authentication Failure**
**What it tests:** System handles invalid custom tokens

**Pre-requisites:**
- [ ] Ability to create invalid custom tokens

**Steps:**
1. [ ] Create invalid/expired custom token
2. [ ] Try to authenticate with invalid token
3. [ ] Check error handling
4. [ ] Verify system security

**Expected Results:**
- [ ] Invalid token is rejected
- [ ] Appropriate error message shown
- [ ] No unauthorized access granted
- [ ] System remains secure

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.14: Session Creation After Custom Token Sign-in**
**What it tests:** Sessions are properly created with custom tokens

**Pre-requisites:**
- [ ] Valid custom token

**Steps:**
1. [ ] Sign in with custom token
2. [ ] Check that session is created
3. [ ] Verify session persistence
4. [ ] Test session functionality

**Expected Results:**
- [ ] Session is created after custom token auth
- [ ] Session persists across page reloads
- [ ] All session features work normally
- [ ] No difference from regular auth

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.15: Auth State Persistence Across Page Reloads**
**What it tests:** Authentication survives page refreshes

**Pre-requisites:**
- [ ] Signed-in state

**Steps:**
1. [ ] Sign in and navigate to any protected page
2. [ ] Refresh the page (F5 or Ctrl+R)
3. [ ] Check that user remains authenticated
4. [ ] Verify all user data is available
5. [ ] Test multiple page refreshes

**Expected Results:**
- [ ] User remains authenticated after refresh
- [ ] All user data is preserved
- [ ] No re-authentication required
- [ ] Application functions normally

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.16: Live Auth State Updates During Session**
**What it tests:** Auth state changes are reflected in real-time

**Pre-requisites:**
- [ ] Multi-tab setup or external auth changes

**Steps:**
1. [ ] Sign in and maintain active session
2. [ ] Make auth state changes from another tab/system
3. [ ] Check if changes reflect in original session
4. [ ] Verify real-time synchronization

**Expected Results:**
- [ ] Auth state changes are detected in real-time
- [ ] Session updates without page refresh
- [ ] User permissions change accordingly
- [ ] Smooth state transitions

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.17: Concurrent Auth State Updates**
**What it tests:** Multiple simultaneous auth changes are handled

**Pre-requisites:**
- [ ] Ability to make concurrent auth changes

**Steps:**
1. [ ] Set up scenario with multiple auth changes happening simultaneously
2. [ ] Make concurrent updates to auth state
3. [ ] Check final auth state consistency
4. [ ] Verify no race conditions

**Expected Results:**
- [ ] Concurrent updates are handled gracefully
- [ ] Final auth state is consistent
- [ ] No conflicting authentication states
- [ ] Latest change takes precedence

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.18: localStorage Quota Exceeded Recovery**
**What it tests:** System handles localStorage quota limits

**Pre-requisites:**
- [ ] Ability to fill localStorage quota

**Steps:**
1. [ ] Fill localStorage to near quota limit
2. [ ] Try to sign in (which stores auth data)
3. [ ] Check system behavior with quota exceeded
4. [ ] Verify recovery mechanisms

**Expected Results:**
- [ ] System detects quota exceeded error
- [ ] Appropriate error handling implemented
- [ ] User is informed of storage issue
- [ ] Fallback storage mechanism used if available

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.19: localStorage Disabled Fallback**
**What it tests:** System works when localStorage is disabled

**Pre-requisites:**
- [ ] Ability to disable localStorage

**Steps:**
1. [ ] Disable localStorage in browser settings
2. [ ] Try to sign in
3. [ ] Check if authentication still works
4. [ ] Verify fallback storage mechanisms

**Expected Results:**
- [ ] System detects localStorage unavailability
- [ ] Fallback storage mechanism used (sessionStorage, cookies, etc.)
- [ ] Authentication works despite disabled localStorage
- [ ] User experience remains functional

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

### **Test 3.20: Token Expiration Graceful Handling**
**What it tests:** Expired tokens are handled gracefully

**Pre-requisites:**
- [ ] Ability to let tokens expire or simulate expiration

**Steps:**
1. [ ] Sign in and let session run until token expires
2. [ ] Try to access protected resources with expired token
3. [ ] Check system behavior
4. [ ] Verify graceful handling

**Expected Results:**
- [ ] System detects token expiration
- [ ] User is prompted to re-authenticate
- [ ] No crashes or error screens
- [ ] Smooth transition to login

**Result:** [ ] ✅ PASS / [ ] ❌ FAIL / [ ] ⏳ SKIP
**Notes:** _________________________________

---

## 📊 **Summary Tracking**

### **Test Results Overview**
| Category | Total Tests | Passed | Failed | Skipped |
|----------|-------------|--------|--------|---------|
| Google Sign-in | 13 | ___ | ___ | ___ |
| Role Switching | 19 | ___ | ___ | ___ |
| Token Persistence | 20 | ___ | ___ | ___ |
| **TOTAL** | **52** | **___** | **___** | **___** |

### **Critical Issues Found**
_List any critical issues that block core functionality:_

1. ________________________________________________
2. ________________________________________________  
3. ________________________________________________

### **Minor Issues Found**
_List any minor issues that don't block functionality:_

1. ________________________________________________
2. ________________________________________________
3. ________________________________________________

### **Testing Notes**
_General observations, browser compatibility, performance notes:_

___________________________________________________________
___________________________________________________________
___________________________________________________________

---

**Testing Completed By:** ________________  
**Date:** ________________  
**Browser(s) Used:** ________________  
**Environment:** ________________