<script lang="ts">
  import { onMount } from 'svelte';
  import RegistrationFlow from './shared/RegistrationFlow.svelte';
  import SocialButtons from './shared/SocialButtons.svelte';
  import LoyaltyProfileForm from './LoyaltyProfileForm.svelte';
  import { auth, googleProvider } from '$lib/firebase';
  import { signInWithPopup, signInWithCustomToken } from 'firebase/auth';
  import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { sendEmailOTP, verifyEmailOTP } from '../services/authService';
  import { authStore } from '$features/authentication/stores/authStore';

  // Add this prop
  export let setSelectedType: (type: null) => void;

  // Define the goBack function before using it
  const goBack = () => {
    setSelectedType(null);
  };

  // Props
  export let redirectTo: string | null = null;
  export let eventId: string | null = null;
  export let otpSent = false; // Lifted to parent to preserve across view switches
  export let email = ''; // Lifted to parent to preserve across view switches
  export let countdown = 60; // Lifted to parent to preserve across view switches
  export let error = ""; // Lifted to parent to preserve across view switches
  export let isLoading = false; // Lifted to parent to preserve across view switches

  // State variables
  let otp: string[] = Array(6).fill('');
  let isWaitingForAuth = false;
  let isInputValid = false;
  let socialLoading: 'google' | null = null;
  let timer: number | null = null;
  let verifiedEmail = ''; // Normalized email for backend
  let displayEmail = ''; // Original email as typed by user for display
  let showProfileForm = false;
  let showSuccessMessage = false;
  let uid = '';
  let existingUserData: any = null; // Store existing user data for incomplete profiles
  let otpComponentRef: any; // Reference to OTPVerification component for attempt tracking

  // Check if user is already authenticated with incomplete profile on mount
  onMount(async () => {
    const currentUser = auth.currentUser;
    if (currentUser) {
      console.log('🔍 [RegisterLoyalty] User already authenticated, checking profile status');
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        const userDoc = await getDoc(userRef);
        
        if (userDoc.exists()) {
          const userData = userDoc.data();
          console.log('🔍 [RegisterLoyalty] User data:', { 
            type: userData.type, 
            profileComplete: userData.profileComplete 
          });
          
          if (userData.type === 'LOYALTY_PROGRAM' && userData.profileComplete === false) {
            console.log('✅ [RegisterLoyalty] Showing profile form for existing user');
            uid = currentUser.uid;
            displayEmail = userData.displayEmail || userData.email || currentUser.email || '';
            verifiedEmail = userData.email || currentUser.email?.toLowerCase() || '';
            existingUserData = userData;
            showProfileForm = true;
          } else if (userData.profileComplete === true) {
            // Already complete, redirect to dashboard
            console.log('✅ [RegisterLoyalty] Profile already complete, redirecting');
            window.location.assign(`/user-dashboard/${currentUser.uid}`);
          }
        }
      } catch (error) {
        console.error('Error checking user profile:', error);
      }
    }
  });

  // Debug: Watch showProfileForm changes
  $: {
    console.log('🔍 [RegisterLoyalty] showProfileForm changed:', showProfileForm);
    if (showProfileForm) {
      console.log('📝 [RegisterLoyalty] Profile form should be visible now!');
    }
  }

  const registrationFlowParams = {
    title: 'Loyalty Program Registration', // This will be displayed as the main title
    redirectUrl: 'loyalty',
    programType: 'LOYALTY_PROGRAM' as const,
    onBack: goBack // Pass the back function
  };

  const sendVerification = async () => {
    error = "";
    isLoading = true;
    try {
      const normalizedEmail = email.toLowerCase().trim();
      
      // Check if email already exists in users collection
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', normalizedEmail));
      const snapshot = await getDocs(q);
      
      if (!snapshot.empty) {
        error = 'This email is already registered. Please use a different email or login.';
        return;
      }
      
      await sendEmailOTP(normalizedEmail, 'LOYALTY_REGISTRATION');
      otpSent = true;
      startCountdown();
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Failed to send verification';
    } finally {
      isLoading = false;
    }
  };

  const verifyOTP = async () => {
    // Prevent double submission
    if (isWaitingForAuth || isLoading) {
      console.log('Already processing, ignoring duplicate request');
      return;
    }
    
    isWaitingForAuth = true;
    isLoading = true;
    error = '';
    
    try {
      const fullOtp = otp.join('');
      if (fullOtp.length !== 6) {
        error = 'Please enter complete OTP';
        return;
      }

      // Store original email for display
      displayEmail = email.trim();
      
      // Normalize email to lowercase for case-insensitive authentication
      const normalizedEmail = email.trim().toLowerCase();
      const result = await verifyEmailOTP(normalizedEmail, fullOtp, 'LOYALTY_REGISTRATION');
      verifiedEmail = normalizedEmail;
      uid = result.uid;
      
      // Reset attempts on successful verification
      if (otpComponentRef) {
        otpComponentRef.resetAttempts();
      }
      
      const userCredential = await signInWithCustomToken(auth, result.customToken);
      const firebaseUser = userCredential.user;

      // Create session cookie
      const idToken = await userCredential.user.getIdToken();
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
        credentials: 'include'
      });

      // Update authStore
      authStore.set({
        isAuthenticated: true,
        loading: false,
        error: null,
        user: {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          role: 'user'
        },
      });

      // Check if user already exists and profile is complete
      const userRef = doc(db, 'users', uid);
      const userDoc = await getDoc(userRef);
      const profileComplete = userDoc.data()?.profileComplete;
      
      console.log('🔍 [RegisterLoyalty] Profile check:', {
        exists: userDoc.exists(),
        profileComplete,
        showProfileForm,
        uid
      });
      
      if (userDoc.exists() && profileComplete === true) {
        console.log('✅ [RegisterLoyalty] Profile complete - redirecting to dashboard');
        // Always redirect to user dashboard homepage after registration
        const redirectPath = `/user-dashboard/${uid}`;
        showSuccessMessage = true;
        await new Promise(resolve => setTimeout(resolve, 500));
        window.location.assign(redirectPath);
      } else {
        console.log('📝 [RegisterLoyalty] Profile incomplete - showing form');
        // Create user doc if not exists, or update with profileComplete: false
        if (!userDoc.exists()) {
          await setDoc(userRef, {
            uid: uid,
            email: verifiedEmail, // Normalized email for queries
            displayEmail: displayEmail, // Original email for display
            type: 'LOYALTY_PROGRAM',
            firstName: '',
            lastName: '',
            points: 1250,
            tier: 'silver',
            profileComplete: false,
            loyaltyMember: true,
            createdAt: new Date(),
            verified: true,
            authMethod: 'EMAIL'
          });
          console.log('✅ [RegisterLoyalty] User document created');
        }
        showProfileForm = true;
        console.log('✅ [RegisterLoyalty] showProfileForm set to true');
      }
    } catch (err) {
      // Record failed attempt
      if (otpComponentRef) {
        otpComponentRef.recordFailedAttempt();
      } else {
        error = err instanceof Error ? err.message : 'Verification failed';
        otp = Array(6).fill('');
      }
    } finally {
      isWaitingForAuth = false;
      isLoading = false;
    }
  };

  const handleProfileSubmit = async (event: { detail: any }) => {
    try {
      isLoading = true;
      error = "";
      
      if (!uid) {
        throw new Error('User not properly initialized');
      }

      const userRef = doc(db, 'users', uid);
      
      await setDoc(userRef, {
        ...event.detail,
        type: 'LOYALTY_PROGRAM',
        email: verifiedEmail, // Normalized email for queries
        displayEmail: displayEmail, // Original email for display
        profileComplete: true,
        loyaltyMember: true,
        points: 1250,
        tier: 'silver',
        status: 'active',
        updatedAt: new Date().toISOString(),
        authMethod: 'EMAIL'
      }, { merge: true });
      
      // Always redirect to user dashboard homepage after profile submit
      const redirectPath = `/user-dashboard/${uid}`;
      showSuccessMessage = true;
      await new Promise(resolve => setTimeout(resolve, 500));
      window.location.assign(redirectPath);
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Failed to save profile';
      console.error('Profile submission error:', err);
    } finally {
      isLoading = false;
    }
  };

  const handleSocialLogin = async (provider: 'google') => {
    try {
      socialLoading = provider;
      error = "";
      
      if (!googleProvider) {
        throw new Error('Google provider not initialized');
      }
      
      const result = await signInWithPopup(auth, googleProvider);
      
      const user = result.user;
      if (!user.email || !user.uid) throw new Error('No email or UID found from social login');
      
      // Store both normalized and display emails
      displayEmail = user.email; // Original from Google
      const userEmail = user.email.toLowerCase(); // Normalized
      uid = user.uid;
      verifiedEmail = userEmail;

      // Check if email already exists in users collection (regardless of UID)
      const normalizedEmail = userEmail.toLowerCase().trim();
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', normalizedEmail));
      const snapshot = await getDocs(q);
      
      if (!snapshot.empty) {
        // Email exists - this is a REGISTRATION page, user should login instead
        const existingUserDoc = snapshot.docs[0];
        const existingUserId = existingUserDoc.id;
        const existingUserData = existingUserDoc.data();
        
        // Block registration - user already has an account
        console.log('🚫 Email already registered, blocking registration');
        
        // Sign out and show error
        try {
          await auth.signOut();
          console.log('✅ Signed out successfully');
        } catch (signOutError) {
          console.error('Sign out error:', signOutError);
        }
        
        throw new Error('This email is already registered. Please login instead.');
      }

      // Create session cookie
      const idToken = await user.getIdToken();
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
        credentials: 'include'
      });
      
      const userRef = doc(db, 'users', uid);
      const userDoc = await getDoc(userRef);
      
      const userData = {
        email: userEmail,
        authMethod: 'GOOGLE',
        lastLogin: new Date().toISOString(),
        verified: true,
        type: 'LOYALTY_PROGRAM'
      };

      if (userDoc.exists() && userDoc.data()?.profileComplete === true) {
        // Always redirect to user dashboard homepage after social login
        const redirectPath = `/user-dashboard/${uid}`;
        showSuccessMessage = true;
        await new Promise(resolve => setTimeout(resolve, 500));
        window.location.assign(redirectPath);
      } else {
        // New user - show profile form
        showProfileForm = true;
        await setDoc(userRef, {
          ...userData,
          createdAt: new Date().toISOString(),
          profileComplete: false
        });
      }
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Social login failed';
      console.error('Google login error:', err);
    } finally {
      socialLoading = null;
    }
  };

  function resetOTP() {
    otp = Array(6).fill('');
  }

  function startCountdown() {
    countdown = 60;
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(() => countdown -= 1, 1000);
  }

  async function resendCode() {
    await sendVerification();
    resetOTP();
  }

  function clearOTP() {
    resetOTP();
    error = '';
  }

  onMount(() => {
    resetOTP();
    return () => {
      if (timer) window.clearInterval(timer);
    };
  });
</script>

<!-- Show profile form directly if user is already authenticated with incomplete profile -->
{#if showProfileForm && existingUserData}
  <div class="w-full max-w-2xl mx-auto px-4">
    <LoyaltyProfileForm
      email={displayEmail}
      existingData={existingUserData}
      on:submit={handleProfileSubmit}
      on:error={(e: {detail: string}) => error = e.detail}
    />
  </div>
{:else}
  <RegistrationFlow 
      {...registrationFlowParams}
      showProfileForm={showProfileForm}
      bind:otpComponentRef
      on:send={sendVerification}
      on:verify={verifyOTP}  
      on:resend={resendCode}
      on:clear={clearOTP}
      bind:otp
      bind:email
      bind:otpSent
      bind:error
      bind:isLoading
      bind:isInputValid
      bind:countdown
      bind:isWaitingForAuth
    >
      <!-- Your existing slots -->
      <div slot="benefits" class="space-y-6">
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Earn Rewards</p>
        <p class="text-gray-600 text-sm">Collect points with every event attendance and purchase</p>
      </div>
    </div>
    
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Exclusive Perks</p>
        <p class="text-gray-600 text-sm">Access member-only events and early bird tickets</p>
      </div>
    </div>
    
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Special Discounts</p>
        <p class="text-gray-600 text-sm">Enjoy exclusive pricing and promotional offers</p>
      </div>
    </div>
  </div>

  <div slot="social-login">
        <!-- In RegisterLoyalty.svelte, update the SocialButtons component usage -->
        <SocialButtons 
          on:login={({ detail: { provider } }) => handleSocialLogin(provider)}
          context="signup"
        />
      </div>
      
      <div slot="profile-form">
        <LoyaltyProfileForm
          email={displayEmail}
          existingData={existingUserData}
          on:submit={handleProfileSubmit}
          on:error={(e: {detail: string}) => error = e.detail}
        />
      </div>
    </RegistrationFlow>
{/if}

{#if showSuccessMessage}
    <div class="fixed inset-0 bg-white bg-opacity-30 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-lg shadow-xl p-6 text-center max-w-md w-full mx-4">
        <svg class="w-16 h-16 text-green-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
        </svg>
        <h2 class="text-2xl font-bold text-gray-800 mb-3">
          {redirectTo && eventId ? "You're all set!" : "Registration Complete!"}
        </h2>
        <p class="text-gray-600 mb-4">
          {redirectTo && eventId ? "Grab your tickets now." : "Thank you for joining our loyalty program"}
        </p>
        <div class="w-full bg-gray-200 rounded-full h-2.5">
          <div class="bg-green-500 h-2.5 rounded-full animate-pulse" style="width: 100%"></div>
        </div>
      </div>
    </div>
  {/if}