<script lang="ts">
  import { onMount } from 'svelte';
  import RegistrationFlow from './shared/RegistrationFlow.svelte';
  import SocialButtons from './shared/SocialButtons.svelte';
  import { auth, googleProvider } from '$lib/firebase';
  import { signInWithPopup, signInWithCustomToken } from 'firebase/auth';
  import { doc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { sendEmailOTP, verifyEmailOTP } from '../services/authService';
  import { goto } from '$app/navigation';

  // Props
  export let redirectTo: string | null = null;
  export let eventId: string | null = null;
  export let allowAuthRedirect: boolean = true;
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
  let showSuccessMessage = false;
  let otpComponentRef: any; // Reference to OTPVerification component for attempt tracking

  const registrationFlowParams = {
    title: 'Event Registration',
    redirectUrl: 'events',
    programType: 'EVENT_REGISTRATION' as const,
    showProfileForm: false
  };

  // Add this prop
  export let setSelectedType: (type: null) => void;
  
  // Modify the goBack function
  const goBack = () => {
    setSelectedType(null);
  };

  const verifyOTP = async () => {
    isLoading = true;
    isWaitingForAuth = true;
    error = "";
    
    try {
      const fullOtp = otp.join('');
      
      // Store original email as typed for display
      const displayEmail = email.trim();
      
      // Normalize for authentication
      const normalizedEmail = email.trim().toLowerCase();

      const result = await verifyEmailOTP(normalizedEmail, fullOtp, 'REGISTRATION');
      
      if (!result.isNewUser) {
        throw new Error('Registration failed - not a new user');
      }

      if (!result.customToken) {
        throw new Error('Authentication failed - missing token from server');
      }

      const userCredential = await signInWithCustomToken(auth, result.customToken);
      const uid = userCredential.user.uid;

      // Create user document
      const userRef = doc(db, 'users', uid);
      await setDoc(userRef, {
        email: normalizedEmail, // Normalized for queries
        displayEmail: displayEmail, // Original for display
        type: 'EVENT_REGISTRATION',
        authMethod: 'EMAIL',
        createdAt: new Date().toISOString(),
        verified: true,
        admin: false
      });

      // Create session cookie
      const idToken = await userCredential.user.getIdToken();
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
        credentials: 'include'
      });

      // Reset attempts on successful verification
      if (otpComponentRef) {
        otpComponentRef.resetAttempts();
      }

  // Redirect based on redirectTo prop or default to user dashboard
  const redirectPath = redirectTo || `/user-dashboard/${uid}`;
  showSuccessMessage = true;
  await new Promise(resolve => setTimeout(resolve, 500));
  window.location.href = redirectPath;
  window.location.reload();

    } catch (err: any) {
      // Record failed attempt
      if (otpComponentRef) {
        otpComponentRef.recordFailedAttempt();
      } else {
        error = err instanceof Error ? err.message : 'Verification failed';
        otp = Array(6).fill('');
      }
    } finally {
      isLoading = false;
      isWaitingForAuth = false;
    }
  };

  const handleSocialLogin = async (provider: 'google') => {
    try {
      socialLoading = provider;
      error = "";
      
      // CRITICAL: Block redirects BEFORE Google Sign-In popup
      allowAuthRedirect = false;
      console.log('🔒 Blocking redirects during Google Sign-In validation');
      
      if (!googleProvider) {
        throw new Error('Google provider not initialized');
      }
      const result = await signInWithPopup(auth, googleProvider);
      
      // Store original email from Google
      const displayEmail = result.user?.email || '';
      const userEmail = displayEmail.toLowerCase();
      if (!userEmail) throw new Error('No email found from social login');

      // Check if email already exists in users collection (regardless of UID)
      const normalizedEmail = userEmail.toLowerCase().trim();
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', normalizedEmail));
      const snapshot = await getDocs(q);
      
      if (!snapshot.empty) {
        // Email exists - this is a REGISTRATION page, user should login instead
        const existingUserDoc = snapshot.docs[0];
        const existingUserId = existingUserDoc.id;
        
        // Block registration - user already has an account
        console.log('🚫 Email already registered, blocking registration');
        
        // Give the parent component time to react to the flag change
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // Sign out and show error
        try {
          await auth.signOut();
          console.log('✅ Signed out successfully');
        } catch (signOutError) {
          console.error('Sign out error:', signOutError);
        }
        
        throw new Error('This email is already registered. Please login instead.');
      }

      // Email doesn't exist or same user - create/update account
      const userRef = doc(db, 'users', result.user.uid);
      await setDoc(userRef, {
        email: normalizedEmail,
        type: 'EVENT_REGISTRATION',
        authMethod: 'GOOGLE',
        createdAt: new Date().toISOString(),
        verified: true
      }, { merge: true });

      // Create session cookie
      const idToken = await result.user.getIdToken();
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
        credentials: 'include'
      });
      
  // Success - allow redirect
  allowAuthRedirect = true;
  const redirectPath = redirectTo || `/user-dashboard/${result.user.uid}`;
  showSuccessMessage = true;
  await new Promise(resolve => setTimeout(resolve, 500));
  window.location.href = redirectPath;
  window.location.reload();
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Login failed';
      // Keep allowAuthRedirect as false so error message stays visible
    } finally {
      socialLoading = null;
    }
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
      
      await sendEmailOTP(normalizedEmail, 'REGISTRATION');
      otpSent = true;
      startCountdown();
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Failed to send verification';
      console.error('Send verification error:', err);
    } finally {
      isLoading = false;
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

<RegistrationFlow 
  {...registrationFlowParams}
  onBack={goBack}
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
  <div slot="benefits" class="space-y-6">
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Easy Ticket Access</p>
        <p class="text-gray-600 text-sm">Browse and purchase event tickets instantly</p>
      </div>
    </div>
    
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Event Updates</p>
        <p class="text-gray-600 text-sm">Get notified about upcoming events and new features on the platform</p>
      </div>
    </div>
    
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Secure Transactions</p>
        <p class="text-gray-600 text-sm">Safe and encrypted payment processing</p>
      </div>
    </div>
  </div>

  <div slot="social-login">
    <!-- In RegisterEvent.svelte, update the SocialButtons component usage -->
    <SocialButtons 
      on:login={({ detail: { provider } }) => handleSocialLogin(provider)}
      context="signup" 
    />
  </div>
</RegistrationFlow>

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
        {redirectTo && eventId ? "Grab your tickets now." : "Thank you for registering for our event"}
      </p>
      <div class="w-full bg-gray-200 rounded-full h-2.5">
        <div class="bg-green-500 h-2.5 rounded-full animate-pulse" style="width: 100%"></div>
      </div>
    </div>
  </div>
{/if}