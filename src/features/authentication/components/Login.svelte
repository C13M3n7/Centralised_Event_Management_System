<script lang="ts">
  // ==============================================
  // IMPORTS
  // ==============================================
  import { onMount } from 'svelte';
  import { auth, googleProvider } from '$lib/firebase';
  import { signInWithPopup, signInWithCustomToken, signInWithRedirect } from 'firebase/auth';
  import type { User } from 'firebase/auth';
  import { doc, setDoc, getDoc, collection, collectionGroup, query, where, getDocs } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { showNotification } from '$lib/stores/notification';
  import { showNotificationToast } from '$features/shared/stores/notificationToast';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { sendEmailOTP, verifyEmailOTP, checkAdminStatus } from '../services/otpService';
  import { authStore } from '$features/authentication/stores/authStore';
  import { get } from 'svelte/store';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';

  // UI Components
  import SocialButtons from './shared/SocialButtons.svelte';
  import EmailInputForm from './shared/EmailInputForm.svelte';
  import OTPVerification from './shared/OTPVerification.svelte';

  // ==============================================
  // EMAIL NORMALIZATION STRATEGY
  // ==============================================
  // All email addresses are normalized to lowercase throughout the authentication flow
  // to ensure case-insensitive login. This prevents issues where users might
  // accidentally use uppercase letters when logging in.
  // 
  // Implementation:
  // 1. EmailInputForm.svelte automatically converts input to lowercase
  // 2. All authentication functions normalize emails before processing
  // 3. Firebase stores all emails in lowercase
  // 4. Database queries always use lowercase emails
  // ==============================================

  // ==============================================
  // STATE MANAGEMENT
  // ==============================================
  export let redirectTo: string | null = null;
  export let eventId: string | null = null;
  // Form inputs
  let email = '';
  
  // OTP state
  let otp: string[] = Array(6).fill('');
  let otpSent = false;
  
  // Loading states
  let isLoading = false;
  let socialLoading: 'google' | null = null;
  let isBackButtonLoading = false;
  
  // UI feedback
  let showSuccessMessage = false;
  let isInputValid = false;
  let formError = "";
  let socialError = "";
  let showAdminAccessError = false;
  
  // Network state
  let isOnline = true;
  
  // OTP timer
  let countdown = 60;
  let timer: number | null = null;
  let expirationTime = "";

  let isWaitingForAuth = false;
  let isSignUpLoading = false;

  // OTP component reference
  let otpComponentRef: any;

  // Check if we're in mobile view (viewport width)
  let isMobileView = false;
  
  let isInAppBrowser = false; // You'll need to implement this detection
  let isIOS = false; // You'll need to implement this detection

  // Mobile OTP state
  let isOtpComplete = false;
  let mobileOtpAttempts = 0;
  const MAX_MOBILE_ATTEMPTS = 5;
  let remainingMobileAttempts = MAX_MOBILE_ATTEMPTS;
  let isMobileLocked = false;

  // ==============================================
  // LIFECYCLE HOOKS
  // ==============================================
  
  onMount(() => {
    // Check if we're in mobile view
    const checkMobileView = () => {
      isMobileView = window.innerWidth < 768; // md breakpoint is 768px
      console.log('[Mobile Detection] isMobileView:', isMobileView, 'width:', window.innerWidth);
    };
    checkMobileView();
    window.addEventListener('resize', checkMobileView);
    
    // Redirect if already authenticated
    (async () => {
      const store = get(authStore);
      if (store.isAuthenticated && store.user?.uid) {
        // Check admin or vendor
        let isAdmin = false;
        let vendorCheck = { isVendor: false };
        try {
          isAdmin = await checkAdminStatus(store.user.email);
          vendorCheck = await checkVendorStatus(store.user.email);
        } catch {}
        const redirectPath = await getRedirectPath(isAdmin, vendorCheck, store.user.uid, {});
        goto(redirectPath);
        return;
      }

      // Check for admin access errors in URL params
      if ($page.url.searchParams.get('error') === 'admin_required' || 
          $page.url.searchParams.get('error') === 'admin_check_failed') {
        showAdminAccessError = true;
        setTimeout(() => showAdminAccessError = false, 5000);
      }
    })();

    // Monitor network status for authentication-specific logic
    isOnline = navigator.onLine;
    const handleOnline = () => { 
      isOnline = true; 
      // Note: Global offline system now handles connection notifications
    };
    const handleOffline = () => { 
      isOnline = false; 
      // Note: Global offline banner will handle the offline warning
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Cleanup timer and event listeners on unmount
    return () => {
      if (timer) window.clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('resize', checkMobileView);
    };
  });

  // Reactive redirect if already authenticated
  $: if ($authStore.isAuthenticated && $authStore.user?.uid) {
    (async () => {
      let isAdmin = false;
      let vendorCheck = { isVendor: false };
      let roleDetectionFailed = false;
      
      try {
        isAdmin = await checkAdminStatus($authStore.user.email);
        vendorCheck = await checkVendorStatus($authStore.user.email);
      } catch (error) {
        console.error('Role detection failed:', error);
        roleDetectionFailed = true;
        
        // Show user-friendly error message
        showNotificationToast(
          'Unable to determine account privileges. Defaulting to regular user access.', 
          '⚠️', 
          'network_warning', 
          8000
        );
        
        // Default to regular user (safe fallback)
        isAdmin = false;
        vendorCheck = { isVendor: false };
      }
      
      const redirectPath = await getRedirectPath(isAdmin, vendorCheck, $authStore.user.uid, {});
      goto(redirectPath);
    })();
  }

  // ==============================================
  // REACTIVE DECLARATIONS
  // ==============================================
  
  // Validate email input
  $: isInputValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  // Check if OTP is complete
  $: isOtpComplete = otp.every(digit => digit !== '') && otp.length === 6;

  // ==============================================
  // UTILITY FUNCTIONS
  // ==============================================
  
  /**
   * Starts OTP countdown timer
   */
  const startCountdown = () => {
    countdown = 60; // 1 minute for resend
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(() => countdown -= 1, 1000);
    
    // Set expiration time to 10 minutes from now
    const now = new Date();
    now.setMinutes(now.getMinutes() + 10);
    expirationTime = now.toISOString();
  };

  /**
   * Handles back navigation
   */
const goBack = async () => {
  console.log('Back button clicked - going to home page');
  
  isBackButtonLoading = true;
  try {
    // Small delay to show loading indicator
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Always go to home page
    await goto('/', { replaceState: true });
  } finally {
    isBackButtonLoading = false;
  }
};

  // ==============================================
  // MOBILE OTP HANDLERS
  // ==============================================

  const handleOtpInput = (e: Event, i: number) => {
    const input = e.target as HTMLInputElement;
    const val = input.value.replace(/\D/g, '');
    
    // Clear error when user starts typing
    if (formError) formError = '';
    
    // Take only the first digit
    const digit = val ? val[0] : '';
    otp[i] = digit;
    input.value = digit;
    
    // Auto-focus next input if digit entered
    if (digit && i < 5) {
      requestAnimationFrame(() => {
        // Trigger reactivity
        otp = [...otp];
        
        // Find and focus next input
        requestAnimationFrame(() => {
          const nextInput = document.querySelector(`[data-otp-index="${i + 1}"]`) as HTMLInputElement;
          if (nextInput) {
            nextInput.focus();
            nextInput.select();
          }
        });
      });
    } else {
      // Trigger reactivity immediately if not moving focus
      otp = [...otp];
    }
    
    // Auto-submit when complete
    if (otp.every(d => d !== '') && otp.length === 6) {
      setTimeout(() => {
        (document.activeElement as HTMLElement)?.blur();
        verifyOTP();
      }, 100);
    }
  };

  const handleOtpKeyDown = (e: KeyboardEvent, i: number) => {
    const input = e.target as HTMLInputElement;
    if (e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      
      if (otp[i]) {
        // Clear current input
        otp[i] = '';
        otp = [...otp];
        input.value = '';
        if (formError) formError = '';
      } else if (i > 0) {
        // Move to previous and clear it
        const prevInput = document.querySelector(`[data-otp-index="${i - 1}"]`) as HTMLInputElement;
        if (prevInput) {
          otp[i - 1] = '';
          otp = [...otp];
          prevInput.value = '';
          requestAnimationFrame(() => {
            prevInput.focus();
            prevInput.select();
          });
        }
      }
      return;
    }
    
    // Handle delete key
    if (e.key === 'Delete') {
      e.preventDefault();
      e.stopPropagation();
      otp[i] = '';
      otp = [...otp];
      input.value = '';
      if (formError) formError = '';
      return;
    }
    
    // Handle arrow keys
    if (e.key === 'ArrowLeft' && i > 0) {
      e.preventDefault();
      const prevInput = document.querySelector(`[data-otp-index="${i - 1}"]`) as HTMLInputElement;
      if (prevInput) {
        requestAnimationFrame(() => {
          prevInput.focus();
          prevInput.select();
        });
      }
      return;
    }
    
    if (e.key === 'ArrowRight' && i < 5) {
      e.preventDefault();
      const nextInput = document.querySelector(`[data-otp-index="${i + 1}"]`) as HTMLInputElement;
      if (nextInput) {
        requestAnimationFrame(() => {
          nextInput.focus();
          nextInput.select();
        });
      }
      return;
    }
  };

  const handleOtpPaste = async (e: ClipboardEvent, startIndex: number = 0) => {
    e.preventDefault();
    e.stopPropagation();
    const pasted = e.clipboardData?.getData('text') || '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6).split('');
    
    // Clear error when pasting
    if (formError) formError = '';
    
    // Clear all inputs and fill with pasted digits
    otp = Array(6).fill('');
    digits.forEach((digit, idx) => {
      if (idx < 6) otp[idx] = digit;
    });
    otp = [...otp];
    
    // Update all input DOM values
    for (let i = 0; i < 6; i++) {
      const input = document.querySelector(`[data-otp-index="${i}"]`) as HTMLInputElement;
      if (input) {
        input.value = otp[i] || '';
      }
    }
    
    // Focus the appropriate input
    const focusIndex = Math.min(digits.length, 5);
    const focusInput = document.querySelector(`[data-otp-index="${focusIndex}"]`) as HTMLInputElement;
    if (focusInput) {
      focusInput.focus();
      focusInput.select();
    }
    
    // Auto-submit if complete code pasted
    if (digits.length === 6) {
      setTimeout(() => {
        (document.activeElement as HTMLElement)?.blur();
        verifyOTP();
      }, 150);
    }
  };

  // Mobile-specific failed attempt handler
  const handleMobileFailedAttempt = (errorMessage?: string) => {
    console.log('[Mobile OTP] handleMobileFailedAttempt called with:', errorMessage);
    console.log('[Mobile OTP] Before increment - attempts:', mobileOtpAttempts, 'remaining:', remainingMobileAttempts);
    
    mobileOtpAttempts++;
    remainingMobileAttempts = MAX_MOBILE_ATTEMPTS - mobileOtpAttempts;
    
    console.log('[Mobile OTP] After increment - attempts:', mobileOtpAttempts, 'remaining:', remainingMobileAttempts);
    
    // Clear all OTP inputs
    otp = Array(6).fill('');
    
    // Update all input DOM values
    for (let i = 0; i < 6; i++) {
      const input = document.querySelector(`[data-otp-index="${i}"]`) as HTMLInputElement;
      if (input) {
        input.value = '';
      }
    }
    
    if (mobileOtpAttempts >= MAX_MOBILE_ATTEMPTS) {
      isMobileLocked = true;
      formError = 'Too many failed attempts. Please try again later.';
      console.log('[Mobile OTP] Locked - formError set to:', formError);
    } else {
      // Show the actual error message if provided, otherwise show attempt count
      const baseError = errorMessage || 'Invalid code';
      formError = `${baseError}. ${remainingMobileAttempts} attempt${remainingMobileAttempts !== 1 ? 's' : ''} remaining.`;
      console.log('[Mobile OTP] Not locked - formError set to:', formError);
    }
    
    // Focus first input after clearing
    setTimeout(() => {
      const firstInput = document.querySelector(`[data-otp-index="0"]`) as HTMLInputElement;
      if (firstInput) {
        firstInput.focus();
      }
    }, 0);
  };

  // Reset mobile attempts
  const resetMobileAttempts = () => {
    mobileOtpAttempts = 0;
    remainingMobileAttempts = MAX_MOBILE_ATTEMPTS;
    isMobileLocked = false;
  };

  // ==============================================
  // AUTHENTICATION FUNCTIONS
  // ==============================================
  
  /**
   * Checks if an email belongs to a vendor using unified vendor system
   * @param email - Email to check
   * @returns Object with vendor status and details
   */
  const checkVendorStatus = async (email: string) => {
    try {
      // Check for role detection failure simulation (with localStorage fallback)
      if (typeof window !== 'undefined') {
        try {
          if (localStorage.getItem('simulateRoleFailure') === 'true') {
            throw new Error('Simulated role detection failure - vendor check failed');
          }
        } catch (storageError) {
          // localStorage not available - skip simulation check
          console.warn('localStorage not available for simulation check:', storageError instanceof Error ? storageError.message : String(storageError));
        }
      }
      
      // First find the user by email
      const usersQuery = query(
        collection(db, "users"),
        where("email", "==", email.toLowerCase())
      );
      const usersSnapshot = await getDocs(usersQuery);
      
      if (usersSnapshot.empty) {
        return { isVendor: false };
      }

      const userDoc = usersSnapshot.docs[0];
      const userData = userDoc.data();
      
      // Check if user has vendor role
      if (userData.role !== 'vendor') {
        return { isVendor: false };
      }

      // Import unified vendor service
      const { unifiedVendorService } = await import('$features/shared/services/unifiedVendorService');
      
      // Get vendor information
      const vendorInfo = await unifiedVendorService.getVendorInfo(userDoc.id);
      
      if (vendorInfo) {
        return {
          isVendor: true,
          vendorId: userDoc.id, // Use userId as vendorId for unified system
          eventId: null, // Unified vendors can work with multiple events
          isUnifiedVendor: true,
          vendorInfo: vendorInfo
        };
      }

      // Fallback: check legacy vendors collection
      const legacyVendorsQuery = query(
        collectionGroup(db, "vendors"),
        where("contactEmail", "==", email.toLowerCase())
      );
      const legacySnapshot = await getDocs(legacyVendorsQuery);
      
      if (!legacySnapshot.empty) {
        const vendorDoc = legacySnapshot.docs[0];
        return {
          isVendor: true,
          vendorId: vendorDoc.id,
          eventId: vendorDoc.ref.parent.parent?.id,
          isLegacyVendor: true
        };
      }

      return { isVendor: false };
    } catch (error) {
      console.error("Error checking vendor status:", error);
      return { isVendor: false };
    }
  };

  /**
   * Checks user type (loyalty or basic event user)
   * @param uid - User ID to check
   * @returns Object with user type information
   */
  const checkUserType = async (uid: string) => {
    try {
      const userRef = doc(db, 'users', uid);
      const userDoc = await getDoc(userRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        return {
          isLoyaltyUser: userData?.type === 'LOYALTY_PROGRAM',
          isEventUser: userData?.type === 'EVENT_REGISTRATION',
          profileComplete: userData?.profileComplete || false
        };
      }
      return { isLoyaltyUser: false, isEventUser: false, profileComplete: false };
    } catch (error) {
      console.error("Error checking user type:", error);
      return { isLoyaltyUser: false, isEventUser: false, profileComplete: false };
    }
  };
    
  /**
   * Sends OTP to the provided email
   */
  const sendOTP = async () => {
    formError = '';
    isLoading = true;
    resetMobileAttempts(); // Reset attempts when sending new OTP

    try {
      if (!email || typeof email !== 'string') {
        throw new Error('Please enter an email address');
      }
      
      // Validate email format first
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        throw new Error('Please enter a valid email format (e.g., name@example.com)');
      }
      
      // Normalize email to lowercase for case-insensitive authentication
      const normalizedEmail = email.trim().toLowerCase();
      
      // First determine if user is a vendor or admin
      const vendorCheck = await checkVendorStatus(normalizedEmail);
      
      // Check if user is admin
      const isAdmin = await checkAdminStatus(normalizedEmail);
      
      const purpose = vendorCheck.isVendor ? 'VENDOR_LOGIN' : 
                     isAdmin ? 'ADMIN_LOGIN' : 'LOGIN';
                     
      await sendEmailOTP(normalizedEmail, purpose);
      otpSent = true;
      startCountdown();
    } catch (err) {
      formError = err instanceof Error ? err.message : 'Failed to send OTP';
    } finally {
      isLoading = false;
    }
  };

  /**
   * Verifies the entered OTP and authenticates the user.
   */
  const verifyOTP = async () => {
    console.groupCollapsed('[OTP Verification] Starting verification process');
    isLoading = true;
    isWaitingForAuth = true;
    formError = '';
    
    try {
      const fullOtp = otp.join('');
      console.log('[OTP Verification] Entered OTP:', fullOtp);
      
      if (fullOtp.length !== 6) {
        throw new Error('Please enter a valid 6-digit OTP');
      }

      const normalizedEmail = email.trim().toLowerCase();
      console.log('[OTP Verification] Verifying email:', normalizedEmail);
      
      const [vendorCheck, isAdmin] = await Promise.all([
        checkVendorStatus(normalizedEmail),
        checkAdminStatus(normalizedEmail)
      ]);
      
      console.log('[OTP Verification] Role check results:', {
        isVendor: vendorCheck.isVendor,
        isAdmin: isAdmin
      });

      const purpose = isAdmin ? 'ADMIN_LOGIN' : 
                     vendorCheck.isVendor ? 'VENDOR_LOGIN' : 'LOGIN';
      console.log('[OTP Verification] Authentication purpose:', purpose);

      const result = await verifyEmailOTP(normalizedEmail, fullOtp, purpose);
      console.log('[OTP Verification] Server response:', result);

      if (!result.customToken && !result.sessionCookie) {
        throw new Error('No authentication tokens received');
      }

      // Extract uid from the result if available
      let uid = result.uid;
      if (!uid && result.customToken) {
        const userCredential = await signInWithCustomToken(auth, result.customToken);
        uid = userCredential.user.uid;
      }

      // Show success message and redirect immediately without delay
      showSuccessMessage = true;
      
      // Reset attempts on successful verification
      if (isMobileView) {
        resetMobileAttempts(); // Reset mobile attempts
      } else if (otpComponentRef) {
        otpComponentRef.resetAttempts();
      }
      
      // No delay - redirect immediately for fastest UX

      // Handle both session cookie and custom token flows
      if (result.sessionCookie) {
        console.log('[OTP Verification] Session cookie flow');
        await handleSessionCookieFlow(isAdmin, vendorCheck, uid);
      } else if (result.customToken) {
        console.log('[OTP Verification] Custom token flow');
        await handleCustomTokenFlow(result.customToken, isAdmin, vendorCheck, uid);
      }

    } catch (error) {
      console.error('[OTP Verification] Error:', error);
      console.log('[OTP Verification] isMobileView?', isMobileView);
      console.log('[OTP Verification] window.innerWidth:', typeof window !== 'undefined' ? window.innerWidth : 'N/A');
      
      document.cookie = `__session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
      
      // Extract error message
      const errorMessage = error instanceof Error ? error.message : 'Verification failed';
      console.log('[OTP Verification] Error message extracted:', errorMessage);
      
      // Record failed attempt based on actual view (not component ref)
      if (isMobileView) {
        // For mobile view, handle failed attempt with proper error messaging
        console.log('[OTP Verification] Mobile view - calling handleMobileFailedAttempt with:', errorMessage);
        handleMobileFailedAttempt(errorMessage);
        console.log('[OTP Verification] After handleMobileFailedAttempt, formError is:', formError);
      } else if (otpComponentRef) {
        // For desktop view, use the component's method
        console.log('[OTP Verification] Desktop view - using otpComponentRef.recordFailedAttempt()');
        otpComponentRef.recordFailedAttempt();
      }
    } finally {
      isLoading = false;
      isWaitingForAuth = false;
      console.groupEnd();
    }
  };

  const handleSessionCookieFlow = async (isAdmin: boolean, vendorCheck: any, uid: string) => {
  console.log('[Session Flow] Starting session cookie handling');
  // Skip userType check if we have event redirect (fast path optimization)
  const userType = (redirectTo && eventId) ? {} : await checkUserType(uid);
  const redirectPath = await getRedirectPath(isAdmin, vendorCheck, uid, userType);
    
  console.log('[Session Flow] Final redirect to:', redirectPath);
  // Use goto instead of window.location for better session preservation
  await goto(redirectPath);
  };

  const handleCustomTokenFlow = async (customToken: string, isAdmin: boolean, vendorCheck: any, uid: string) => {
    console.log('[Token Flow] Starting custom token handling');
    const userCredential = await signInWithCustomToken(auth, customToken);
    const idToken = await userCredential.user.getIdToken();
    
    console.log('[Token Flow] Creating session cookie');
    const sessionResponse = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: idToken }),
      credentials: 'include'
    });

    if (!sessionResponse.ok) {
      throw new Error('Failed to create session cookie');
    }

    console.log('[Token Flow] Session cookie created successfully');

    // Skip userType check if we have event redirect (fast path optimization)
    const userType = (redirectTo && eventId) ? {} : await checkUserType(uid);
    const redirectPath = await getRedirectPath(isAdmin, vendorCheck, uid, userType);
    
  console.log('[Token Flow] Final redirect to:', redirectPath);
  // Use goto instead of window.location for better session preservation  
  await goto(redirectPath);
  };

  /**
   * Determines the appropriate redirect path based on user type
   */
  const getRedirectPath = async (isAdmin: boolean, vendorCheck: any, uid: string, userType: any) => {
    console.log('🎯 Determining redirect path:', { 
      isAdmin, 
      isVendor: vendorCheck.isVendor, 
      redirectTo, 
      eventId,
      vendorId: vendorCheck.vendorId,
      userType 
    });

    // Check for stored post-login redirect intent
    const postLoginRedirect = sessionStorage.getItem('postLoginRedirect');
    if (postLoginRedirect) {
      console.log('🔄 Found post-login redirect intent:', postLoginRedirect);
      sessionStorage.removeItem('postLoginRedirect');
      return postLoginRedirect;
    }

    // PRIORITY 1: Handle event registration redirect first (fast path for common case)
    if (redirectTo && eventId && !isAdmin && !vendorCheck.isVendor) {
      console.log('🎯 Fast path - Event registration redirect:', `/events/${eventId}`);
      return `/events/${eventId}`;
    }

    // PRIORITY 2: Check if user is vendor-applicant
    try {
      const userRef = doc(db, 'users', uid);
      const userDoc = await getDoc(userRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        
        // Check if vendor-applicant
        if (userData.role === 'vendor-applicant') {
          console.log('🎯 User is vendor-applicant, redirecting to vendor-application page');
          return '/vendor-application';
        }
        
        // CRITICAL: Check if loyalty user with incomplete profile
        if (userData.type === 'LOYALTY_PROGRAM' && userData.profileComplete === false) {
          console.log('🎯 Loyalty user with incomplete profile, redirecting to complete profile');
          return `/auth/register-loyalty?email=${encodeURIComponent(userData.displayEmail || userData.email)}`;
        }
      }
    } catch (error) {
      console.error('Error checking user status:', error);
    }

    // Admin path (highest priority for admins)
    if (isAdmin) return '/admin-dashboard';

    // Vendor path (second priority)
    if (vendorCheck.isVendor) {
      // If redirectTo is 'events', send to vendor events tab
      if (redirectTo === 'events') {
        return `/vendor-dashboard/${vendorCheck.vendorId}/events`;
      }
      // If vendor was trying to apply for events, redirect to events page
      if (redirectTo && (redirectTo.includes('vendor-apply') || redirectTo.includes('event='))) {
        return `/vendor-dashboard/${vendorCheck.vendorId}/events`;
      }
      // Otherwise go to main vendor dashboard
      return `/vendor-dashboard/${vendorCheck.vendorId}`;
    }
    
    // Handle vendor type redirects - check URL params for vendor application flow
    const urlParams = new URLSearchParams(window.location.search);
    const authType = urlParams.get('type');
    const eventParam = urlParams.get('event');
    
    if (authType === 'vendor' && eventParam) {
      console.log('🔄 Vendor authentication successful, redirecting back with event:', eventParam);
      return `/?event=${eventParam}&action=vendor-apply`;
    }
    
    // Handle legacy vendor application redirects - redirect back to homepage with event parameter
    if (redirectTo && redirectTo.includes('vendor-apply')) {
      // Extract event parameter from the original URL
      const urlMatch = redirectTo.match(/event=([^&]+)/);
      if (urlMatch) {
        const eventParam = urlMatch[1];
        console.log('🔄 Redirecting back to homepage with event for vendor application:', eventParam);
        return `/?event=${eventParam}&action=vendor-apply`;
      }
      // Fallback to homepage
      return '/';
    }
    
    // If we have a general redirect (make sure it's not broken vendor-apply)
    if (redirectTo && !redirectTo.includes('vendor-apply')) {
      return redirectTo;
    }
    
    // Loyalty user path
    if (userType.isLoyaltyUser) return `/user-dashboard/${uid}/profile`;
    
    // Basic event user path
    if (userType.isEventUser) return `/user-dashboard/${uid}/events`;
    
    // Default path for new users
    return `/user-dashboard/${uid}`;
  };

  /**
   * Handles Google login (always uses redirect for iOS, warns for in-app browsers)
   */
  const handleSocialLogin = async (provider: 'google') => {
    try {
      socialLoading = provider;
      socialError = "";

      // Warn and block for in-app browsers (all devices)
      if (isInAppBrowser) {
        showNotificationToast(
          'Google login is not supported in in-app browsers (Facebook, Instagram, TikTok, etc). Please open this site in Safari on iOS or Chrome on Android.',
          '🚫',
          'network_error',
          12000
        );
        socialError = 'Google login is not supported in in-app browsers. Please use Safari.';
        return;
      }

      // Always use redirect for any iOS device/browser
      if (isIOS) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }

      // For other devices, try popup first
      const testPopup = window.open('', '_blank', 'width=500,height=600,scrollbars=yes,resizable=yes');
      if (!testPopup || testPopup.closed) {
        showNotificationToast(
          'Popup was blocked by your browser. Please allow popups for this site and try again.',
          '🚫',
          'network_error',
          8000
        );
        socialError = 'Popup was blocked by your browser. Please allow popups for this site and try again.';
        // Fallback to redirect for non-iOS mobile/desktop
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      try {
        testPopup.close();
      } catch (corsError) {
        // Safe to ignore
      }

      if (!googleProvider) {
        throw new Error('Google sign-in is not available');
      }

      let result: any;
      try {
        result = await signInWithPopup(auth, googleProvider);
      } catch (error: any) {
        if (error?.code === 'auth/popup-blocked') {
          showNotificationToast(
            'Popup was blocked by your browser. Please allow popups for this site and try again.',
            '🚫',
            'network_error',
            8000
          );
          socialError = 'Popup was blocked by your browser. Please allow popups for this site and try again.';
          await signInWithRedirect(auth, googleProvider);
          return;
        } else if (error?.code === 'auth/popup-closed-by-user') {
          throw new Error('Sign-in was cancelled. Please try again.');
        } else if (error?.code === 'auth/cancelled-popup-request') {
          throw new Error('Only one sign-in attempt allowed at a time.');
        } else {
          // For any other error, show persistent error message to use normal Gmail login
          socialError = 'Google sign-in is currently unavailable. Please use the normal login with your Gmail address and OTP.';
          showNotificationToast(
            'Google sign-in is currently unavailable. Please use the normal login with your Gmail address and OTP.',
            '🚫',
            'network_error',
            12000
          );
        }
        throw error;
      }

      // Store both original and normalized email
      const displayEmail = result.user?.email || '';
      const userEmail = displayEmail.toLowerCase();
      if (!userEmail) throw new Error('No email found from social login');

      // Check if user exists in our users collection
      const userRef = doc(db, 'users', result.user.uid);
      const userDoc = await getDoc(userRef);
      
      // If user doesn't exist in our collection, block access
      if (!userDoc.exists()) {
        await auth.signOut(); // Sign them out immediately
        throw new Error('This email is not registered. Please sign up first.');
      }

      // Check user type, vendor status, and admin status with error handling
      let vendorCheck = { isVendor: false };
      let isAdmin = false;
      let userType = { isLoyaltyUser: false, isEventUser: false, profileComplete: false };
      let roleDetectionFailed = false;
      
      try {
        const [vendorResult, adminResult, userTypeResult] = await Promise.all([
          checkVendorStatus(userEmail),
          checkAdminStatus(userEmail), 
          checkUserType(result.user.uid)
        ]);
        
        vendorCheck = vendorResult;
        isAdmin = adminResult;
        userType = userTypeResult;
      } catch (error) {
        console.error('Role detection failed during Google sign-in:', error);
        roleDetectionFailed = true;
        
        // Show user-friendly error message
        showNotificationToast(
          'Unable to determine account privileges. Defaulting to regular user access.', 
          '⚠️', 
          'network_warning', 
          8000
        );
        
        // Use safe defaults - regular user access
        vendorCheck = { isVendor: false };
        isAdmin = false;
        userType = { isLoyaltyUser: false, isEventUser: false, profileComplete: false };
        
        // IMPORTANT: Don't let role detection failure prevent authentication
        // The user is still successfully authenticated with Firebase
      }

      // Update user record with latest login info
      await setDoc(userRef, {
        email: userEmail, // Normalized for queries
        displayEmail: displayEmail, // Original for display
        authMethod: 'GOOGLE',
        lastLogin: new Date().toISOString(),
        verified: true
      }, { merge: true });

      // Update auth store with authenticated user data
      authStore.set({
        user: {
          uid: result.user.uid,
          email: userEmail,
          displayName: result.user.displayName || '',
          role: isAdmin ? 'admin' : (vendorCheck.isVendor ? 'vendor' : 'user'),
          photoURL: result.user.photoURL
        },
        isAuthenticated: true,
        loading: false,
        error: null
      });
      
      // Show success message before redirect
      showSuccessMessage = true;
      await new Promise(resolve => setTimeout(resolve, 500));

      // Determine redirect path using detected roles (or safe defaults if detection failed)
      const redirectPath = await getRedirectPath(isAdmin, vendorCheck, result.user.uid, userType);
      // Use goto instead of window.location for better session preservation
      await goto(redirectPath);
      
    } catch (err: any) {
      console.error(`${provider} login error`, err);
      
      // Handle network-related errors with popup notifications
      if (!isOnline) {
        const message = 'You are currently offline. Please check your internet connection and try again.';
        socialError = message;
        showNotificationToast(message, '📶', 'network_error', 8000); // 8 second duration for offline errors
      } else if (err?.code === 'auth/network-request-failed' || 
                err?.message?.includes('network') || 
                err?.message?.includes('offline')) {
        const message = 'Network error occurred during authentication. Please check your connection and try again.';
        socialError = message;
        showNotificationToast(message, '🌐', 'network_error', 8000); // 8 second duration for network errors
        // Don't navigate away on network errors - let user retry
      } else if (err?.code === 'auth/popup-blocked') {
        socialError = 'Popup was blocked by your browser. Please allow popups for this site and try again.';
      } else if (err?.code === 'auth/popup-closed-by-user') {
        socialError = 'Sign-in was cancelled. Please try again.';
      } else if (err?.code === 'auth/cancelled-popup-request') {
        socialError = 'Only one sign-in attempt allowed at a time.';
      } else {
        socialError = err instanceof Error ? err.message : 'Social login failed';
      }
    } finally {
      socialLoading = null;
    }
  };
  // ==============================================
  // UI HELPER FUNCTIONS
  // ==============================================
  
  /**
   * Resends OTP
   */
  const resendOTP = async () => {
    await sendOTP();
    otp = Array(6).fill('');
    resetMobileAttempts(); // Reset attempts when resending
  };

  /**
   * Clears OTP and returns to email input
   */
  const clearOTP = () => {
    otp = Array(6).fill('');
    formError = '';
    otpSent = false;
    resetMobileAttempts(); // Reset attempts when clearing
  };

  /**
   * Test function to simulate network errors (development only)
   * You can call this from browser console: window.simulateNetworkError()
   */
  const simulateNetworkError = () => {
    const message = 'Simulated network error for testing purposes';
    showNotificationToast(message, '⚠️', 'network_error', 8000);
    console.log('Network error simulation triggered');
  };

  // Expose test function globally for development
  if (typeof window !== 'undefined' && import.meta.env.DEV) {
    (window as any).simulateNetworkError = simulateNetworkError;
  }

  // Handle sign up navigation with loading
  const handleSignUpClick = async () => {
    isSignUpLoading = true;
    try {
      // Add a minimum delay to make loading visible
      await Promise.all([
        goto('/auth/register'),
        new Promise(resolve => setTimeout(resolve, 200))
      ]);
    } finally {
      setTimeout(() => {
        isSignUpLoading = false;
      }, 100);
    }
  };
</script>

<!-- ============================================== -->
<!-- MAIN COMPONENT TEMPLATE -->
<!-- ============================================== -->
{#if $authStore.loading}
  <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
    <LoadingSpinner size="lg" />
    <div class="mt-6 text-lg font-medium text-gray-700 animate-pulse">Checking session...</div>
  </div>
{:else if !$authStore.isAuthenticated}
  <!-- Mobile View -->
  <div class="md:hidden fixed inset-0 bg-white flex flex-col items-center justify-center px-4">
    <!-- Mobile Login Content (Centered) -->
    <div class="w-full max-w-[400px]">
      <!-- Mobile Back Button -->
      <div class="mb-6">
        <button 
          on:click|preventDefault={goBack}
          disabled={isBackButtonLoading}
          class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-100 hover:bg-gray-200 transition disabled:opacity-50 disabled:cursor-not-allowed group" 
          aria-label="Go back"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg class="w-5 h-5 text-gray-600 group-hover:text-gray-800 transition" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
      </div>

      <!-- Mobile Login Header -->
      <div class="mb-8 text-center">
        <h2 class="text-2xl font-bold text-gray-900 mb-2">Login</h2>
      </div>

      <!-- Form -->
      <div>
        {#if !otpSent}
          <EmailInputForm 
            bind:email
            error={formError}
            isInputValid={isInputValid}
            isLoading={isLoading}
            on:send={sendOTP}
          />
        {:else}
          <!-- Mobile OTP Verification with direct inputs -->
          <div class="w-full bg-white p-4 rounded-lg">
            <h1 class="text-xl font-bold text-center mb-6 break-words px-2 leading-tight">
              <span class="block mb-1">We sent a code to</span>
              <span class="block text-blue-600 text-sm break-all">{email}</span>
            </h1>

            {#if isWaitingForAuth}
              <div class="mb-4 text-center text-blue-600">Checking verification status...</div>
            {/if}

            <!-- OTP Inputs -->
            <div class="flex gap-2 justify-center mb-4 {formError ? 'shake' : ''}">
              {#each otp as _, i}
                <input
                  type="text"
                  inputmode="numeric"      
                  pattern="\d*"           
                  maxlength="1"
                  tabindex="{i + 1}"
                  data-otp-index={i}
                  on:input={(e) => handleOtpInput(e, i)}
                  on:keydown={(e) => handleOtpKeyDown(e, i)}
                  on:paste={(e) => handleOtpPaste(e, i)}
                  class="w-12 h-12 text-center border rounded-lg text-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all {isMobileLocked ? 'bg-gray-100 cursor-not-allowed' : ''}"
                  autocomplete="one-time-code"
                  bind:value={otp[i]}
                  disabled={isMobileLocked}
                />
              {/each}
            </div>  

            <button on:click={clearOTP} class="text-sm text-blue-600 mb-4" disabled={isMobileLocked}>
              Clear code
            </button>

            <button
              on:click={verifyOTP}
              disabled={!isOtpComplete || isLoading || isMobileLocked}
              class="w-full bg-blue-600 text-white py-3 rounded-lg mb-4 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {#if isMobileLocked}
                Locked - Too Many Attempts
              {:else if isLoading}
                Verifying...
              {:else}
                Verify & Login
              {/if}
            </button>

            {#if countdown > 0}
              <p class="text-center text-gray-600 mb-2">
                Resend code in {Math.floor(countdown / 60)}m {countdown % 60}s
              </p>
            {:else}
              <button 
                on:click={resendOTP} 
                disabled={isMobileLocked}
                class="text-blue-600 w-full py-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Resend code
              </button>
            {/if}

            <div class="text-center text-red-500 text-sm mb-2">
              If you haven't received your OTP in over 1 minute, please check your spam or request for the OTP again.
            </div>
          </div>
        {/if}

        <!-- Registration link and social buttons -->
        {#if !otpSent}
          <div class="text-center mt-6 text-base">
            <span class="text-gray-600">Not registered yet?</span>
            <button 
              on:click={handleSignUpClick}
              disabled={isSignUpLoading}
              class="text-lime-400 hover:text-lime-800 ml-1 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1 underline"
            >
              {#if isSignUpLoading}
                <svg class="animate-spin h-4 w-4 text-lime-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {/if}
              <span>Sign up here</span>
            </button>
          </div>

          <div class="mt-6">
            <SocialButtons 
              {socialLoading}
              error={socialError}
              on:login={({ detail: { provider } }) => handleSocialLogin(provider)}
              context="login" 
            />
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Desktop View - 50/50 Split Layout -->
  <div class="hidden md:block fixed inset-0 z-10">
    <!-- Background layer - completely non-interactive -->
    <div class="absolute inset-0" style="pointer-events: none;">
      <div class="absolute top-0 left-0 w-1/2 h-full bg-gradient-to-br from-lime-400 to-lime-800"></div>
      <div class="absolute top-0 right-0 w-1/2 h-full bg-white"></div>
    </div>
    
    <!-- Content layer - fully interactive -->
    <div class="relative w-full h-full flex">
      
      <!-- Left Side - Large Welcome Text (decorative only) -->
      <div class="w-1/2 flex flex-col items-center justify-center text-center px-8" style="pointer-events: none;">
        <h1 class="text-white leading-tight">
          <div class="text-6xl font-normal mb-4">Welcome To</div>
          <div class="text-8xl font-bold notranslate">City Services</div>
          <div class="text-8xl font-bold notranslate">Events</div>
        </h1>
      </div>
      
      <!-- Right Side - Login Form (fully interactive) -->
      <div class="w-1/2 flex items-center justify-center overflow-y-auto px-4">
        <div class="w-full max-w-[500px] py-8">
          <!-- Back Button (hidden on desktop) -->
          <div class="mb-6 md:hidden">
            <button 
              on:click|preventDefault={goBack}
              disabled={isBackButtonLoading}
              class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-100 hover:bg-gray-200 transition disabled:opacity-50 disabled:cursor-not-allowed group" 
              aria-label="Go back"
            >
              {#if isBackButtonLoading}
                <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-5 h-5 text-gray-600 group-hover:text-gray-800 transition" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              {/if}
            </button>
          </div>
          
          <!-- Mobile: Centered Login header -->
          <div class="md:hidden mb-6 text-center">
            <h2 class="text-2xl font-bold text-gray-900 mb-2">Login</h2>
            <p class="text-gray-600 text-sm">Access your account to continue</p>
          </div>

          <!-- Desktop: Login header -->
          <div class="mb-8 text-center">
            <h2 class="text-3xl font-bold text-gray-900">Login</h2>
          </div>

          <!-- Form -->
          <div>
            {#if !otpSent}
              <EmailInputForm 
                bind:email
                error={formError}
                isInputValid={isInputValid}
                isLoading={isLoading}
                on:send={sendOTP}
              />
            {:else}
              <!-- Desktop OTP Verification -->
              <OTPVerification
                bind:this={otpComponentRef}
                bind:otp
                activeTab="email"
                email={email}
                countdown={countdown}
                expirationTime={expirationTime}
                error={formError}
                isLoading={isLoading}
                isWaitingForAuth={isWaitingForAuth}
                purpose="login"
                on:verify={verifyOTP}
                on:resend={resendOTP}
                on:clear={clearOTP}
              />
            {/if}

            <!-- Registration link and social buttons -->
            {#if !otpSent}
              <div class="text-center mt-6 text-base">
                <span class="text-gray-600">Not registered yet?</span>
                <button 
                  on:click={handleSignUpClick}
                  disabled={isSignUpLoading}
                  class="text-lime-400 hover:text-lime-800 ml-1 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1 underline"
                >
                  {#if isSignUpLoading}
                    <svg class="animate-spin h-4 w-4 text-lime-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  {/if}
                  <span>Sign up here</span>
                </button>
              </div>

              <div class="mt-6">
                <SocialButtons 
                  {socialLoading}
                  error={socialError}
                  on:login={({ detail: { provider } }) => handleSocialLogin(provider)}
                  context="login" 
                />
              </div>
            {/if}
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- Success Message -->
{#if showSuccessMessage}
<div class="fixed inset-0 bg-white bg-opacity-30 flex items-center justify-center z-50 p-4">
  <div class="bg-white rounded-lg p-6 text-center max-w-md w-full mx-4">
    <svg class="w-16 h-16 text-lime-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
    </svg>
    {#if redirectTo && eventId}
      <h2 class="text-2xl font-bold text-gray-800 mb-3">You're all set!</h2>
      <p class="text-gray-600 mb-4">Grab your tickets now.</p>
    {:else}
      <h2 class="text-2xl font-bold text-gray-800 mb-3">Login Successful!</h2>
      <p class="text-gray-600 mb-4">You will be redirected shortly...</p>
    {/if}
    <div class="w-full bg-gray-200 rounded-full h-2.5">
      <div class="bg-lime-500 h-2.5 rounded-full animate-pulse" style="width: 100%"></div>
    </div>
  </div>
</div>
{/if}

<!-- Admin Access Error Toast -->
{#if showAdminAccessError}
  <div class="fixed top-4 right-4 bg-red-500 text-white px-4 py-3 rounded-md shadow-lg z-50 flex items-start animate-fade-in-out max-w-sm">
    <svg class="w-5 h-5 mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
    <div>
      <p class="font-medium">Admin Access Required</p>
      <p class="text-sm opacity-90">Please login with an admin account to access the dashboard.</p>
    </div>
  </div>
{/if}

<!-- Animation Styles -->
<style>
  @keyframes fade-in-out {
    0% { opacity: 0; transform: translateY(-10px); }
    10% { opacity: 1; transform: translateY(0); }
    90% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0; transform: translateY(-10px); }
  }
  .animate-fade-in-out {
    animation: fade-in-out 5s ease-in-out forwards;
  }

  .shake {
    animation: shake 0.4s ease-in-out;
  }
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20%, 60% { transform: translateX(-4px); }
    40%, 80% { transform: translateX(4px); }
  }
</style>