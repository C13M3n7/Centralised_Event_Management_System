<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import RegistrationFlow from './shared/RegistrationFlow.svelte';
  import SocialButtons from './shared/SocialButtons.svelte';
  import { auth, googleProvider } from '$lib/firebase';
  import { signInWithPopup, signInWithCustomToken } from 'firebase/auth';
  import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { sendEmailOTP, verifyEmailOTP } from '../services/authService';
  import { authStore } from '$features/authentication/stores/authStore';

  // Props
  export let setSelectedType: (type: null) => void;
  export let allowAuthRedirect: boolean = true;
  export let redirectTo: string | null = null;
  export let eventId: string | null = null;

  // Define the goBack function
  const goBack = () => {
    console.log('🔍 RegisterVendor goBack called:', { redirectTo, eventId });
    
    // If there's a redirectTo URL, go there directly instead of going back to type selection
    if (redirectTo) {
      console.log('🔗 Going directly to redirectTo URL:', redirectTo);
      goto(redirectTo, { replaceState: true });
    } else {
      console.log('🔗 No redirectTo, going back to type selection');
      setSelectedType(null);
    }
  };

  // Helper function to handle redirect after successful registration
  const handleSuccessRedirect = () => {
    console.log('🔍 RegisterVendor handleSuccessRedirect:', { redirectTo, eventId });
    
    if (redirectTo) {
      console.log('🔗 Redirecting to specified redirectTo:', redirectTo);
      window.location.assign(redirectTo);
    } else {
      console.log('🔗 No redirectTo specified, going to vendor profile setup');
      window.location.assign('/vendor-profile-setup');
    }
  };

  // State variables
  export let otpSent = false; // Lifted to parent to preserve across view switches
  export let email = ''; // Lifted to parent to preserve across view switches
  export let countdown = 60; // Lifted to parent to preserve across view switches
  export let error = ""; // Lifted to parent to preserve across view switches
  export let isLoading = false; // Lifted to parent to preserve across view switches
  let otp: string[] = Array(6).fill('');
  let isWaitingForAuth = false;
  let isInputValid = false;
  let socialLoading: 'google' | null = null;
  let timer: number | null = null;
  let verifiedEmail = '';
  let showSuccessMessage = false;
  let uid = '';
  let otpComponentRef: any; // Reference to OTPVerification component for attempt tracking

  const registrationFlowParams = {
    title: 'Vendor Registration',
    redirectUrl: 'vendor',
    programType: 'EVENT_REGISTRATION' as const,
    onBack: goBack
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
			
			await sendEmailOTP(normalizedEmail, 'VENDOR_REGISTRATION');
			otpSent = true;
			startCountdown();
		} catch (err: any) {
			error = err.message || 'Failed to send verification code';
		} finally {
			isLoading = false;
		}
	};

	const verifyOTP = async () => {
    error = "";
    isLoading = true;
    isWaitingForAuth = true;

    try {
      const normalizedEmail = email.toLowerCase().trim();
      const otpString = otp.join('');
      
      // DEBUG: Log OTP array and joined string
      console.log('🔍 OTP Debug:', { otpArray: otp, otpString, length: otpString.length });
      
      if (otpString.length !== 6) {
        throw new Error('Please enter the complete 6-digit code');
      }

      // Call verifyEmailOTP with correct parameters (email, otp, purpose)
      const result = await verifyEmailOTP(normalizedEmail, otpString, 'VENDOR_REGISTRATION');
      const userCredential = await signInWithCustomToken(auth, result.customToken);
      
      const user = userCredential.user;
      verifiedEmail = normalizedEmail;
      uid = user.uid;

      // Create user document with vendor-applicant role
      const userData = {
        email: normalizedEmail,
        authMethod: 'EMAIL',
        lastLogin: new Date().toISOString(),
        verified: true,
        role: 'vendor-applicant', // Start as applicant, admin promotes to vendor
        createdAt: new Date().toISOString(),
        profileComplete: false
      };

      await setDoc(doc(db, 'users', uid), userData);

      // Reset attempts on successful verification
      if (otpComponentRef) {
        otpComponentRef.resetAttempts();
      }

      // ✅ CRITICAL: Set session cookie after successful authentication
      console.log('🔐 Setting session cookie for vendor applicant...');
      try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/auth/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ token: idToken })
        });
        
        if (!response.ok) {
          throw new Error(`Session API error: ${response.status}`);
        }
        
        console.log('✅ Session cookie set successfully for vendor applicant');
      } catch (sessionError) {
        console.error('❌ Failed to set session cookie:', sessionError);
        // Don't block the flow, but log the error
      }

      // Show success and redirect to vendor profile setup
      showSuccessMessage = true;
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Redirect to appropriate page
      handleSuccessRedirect();
      
    } catch (err: any) {
      // Record failed attempt
      if (otpComponentRef) {
        otpComponentRef.recordFailedAttempt();
      } else {
        error = err.message || 'Verification failed';
      }
      console.error('OTP verification error:', err);
    } finally {
      isLoading = false;
      isWaitingForAuth = false;
    }
  };

  const handleSocialLogin = async (provider: string) => {
    if (provider !== 'google') return;
    
    socialLoading = 'google';
    error = "";
    
    // CRITICAL: Block redirects BEFORE Google Sign-In popup
    allowAuthRedirect = false;
    console.log('🔒 Blocking redirects during Google Sign-In validation');
    
    try {
      if (!googleProvider) {
        throw new Error('Google provider not initialized');
      }
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const userEmail = user.email;
      uid = user.uid;
      
      if (!userEmail) {
        throw new Error('No email found from Google account');
      }

      // Check if email already exists in users collection (regardless of UID)
      const normalizedEmail = userEmail.toLowerCase().trim();
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', normalizedEmail));
      const snapshot = await getDocs(q);
      
      if (!snapshot.empty) {
        // Email exists - check if it's the same user or different account
        const existingUserDoc = snapshot.docs[0];
        const existingUserId = existingUserDoc.id;
        const existingUserData = existingUserDoc.data();
        
        if (existingUserId === uid) {
          // Same user, check if they can access vendor registration
          if (existingUserData?.role === 'vendor-applicant') {
            // ✅ Set session cookie for returning vendor applicant
            console.log('🔐 Setting session cookie for returning vendor applicant...');
            try {
              const idToken = await user.getIdToken();
              const response = await fetch('/api/auth/session', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({ token: idToken })
              });
              
              if (!response.ok) {
                throw new Error(`Session API error: ${response.status}`);
              }
              
              console.log('✅ Session cookie set successfully for returning vendor applicant');
            } catch (sessionError) {
              console.error('❌ Failed to set session cookie:', sessionError);
              // Don't block the flow, but log the error
            }
            
            showSuccessMessage = true;
            await new Promise(resolve => setTimeout(resolve, 500));
            handleSuccessRedirect();
            return;
          }
        }
        
        // Different user or different role - block registration
        // CRITICAL: Set flag BEFORE any async operations to prevent race condition
        console.log('🚫 Duplicate email detected, blocking redirect');
        allowAuthRedirect = false;
        
        // Give the parent component time to react to the flag change
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // Now sign out and throw error
        try {
          await auth.signOut();
          console.log('✅ Signed out successfully');
        } catch (signOutError) {
          console.error('Sign out error:', signOutError);
        }
        
        throw new Error('This email is already registered. Please use a different email or login.');
      }

      // Email doesn't exist - create new vendor-applicant account
      const userRef = doc(db, 'users', uid);
      const userData = {
        email: normalizedEmail,
        authMethod: 'GOOGLE',
        lastLogin: new Date().toISOString(),
        verified: true,
        role: 'vendor-applicant',
        createdAt: new Date().toISOString(),
        profileComplete: false
      };
      
      await setDoc(userRef, userData);
      
      // ✅ CRITICAL: Set session cookie after successful Google authentication
      console.log('🔐 Setting session cookie for Google vendor applicant...');
      try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/auth/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ token: idToken })
        });
        
        if (!response.ok) {
          throw new Error(`Session API error: ${response.status}`);
        }
        
        console.log('✅ Session cookie set successfully for Google vendor applicant');
      } catch (sessionError) {
        console.error('❌ Failed to set session cookie:', sessionError);
        // Don't block the flow, but log the error
      }
      
      // Success - allow redirect to vendor profile setup
      allowAuthRedirect = true;
      showSuccessMessage = true;
      await new Promise(resolve => setTimeout(resolve, 500));
      handleSuccessRedirect();
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Social login failed';
      console.error('Google login error:', err);
      // Keep allowAuthRedirect as false so error message stays visible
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
      <div class="w-12 h-12 bg-[#10b982]/10 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Expand Your Business</p>
        <p class="text-gray-600 text-sm">Reach thousands of potential customers at local events</p>
      </div>
    </div>
    
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-[#10b982]/10 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Sales Analytics</p>
        <p class="text-gray-600 text-sm">Track your performance with detailed insights</p>
      </div>
    </div>
    
    <div class="flex items-start gap-4">
      <div class="w-12 h-12 bg-[#10b982]/10 rounded-xl flex items-center justify-center flex-shrink-0">
        <svg class="w-6 h-6 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
        </svg>
      </div>
      <div>
        <p class="text-gray-900 font-semibold mb-1">Community Network</p>
        <p class="text-gray-600 text-sm">Connect with event organizers and other vendors</p>
      </div>
    </div>
  </div>

  <div slot="social-login">
    <SocialButtons 
      on:login={({ detail: { provider } }) => handleSocialLogin(provider)}
      context="signup"
      {socialLoading}
    />
  </div>
</RegistrationFlow>

{#if showSuccessMessage}
    <div class="fixed inset-0 bg-white bg-opacity-30 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-lg shadow-xl p-6 text-center max-w-md w-full mx-4">
        <svg class="w-16 h-16 text-green-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
        </svg>
        <h2 class="text-xl font-semibold text-gray-900 mb-2">Registration Successful!</h2>
        <p class="text-gray-600">
          Your vendor application account has been created. You'll now be redirected to complete your business profile.
        </p>
      </div>
    </div>
  {/if}
