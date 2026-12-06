<script lang="ts">
  import EmailInputForm from './EmailInputForm.svelte';
  import OTPVerification from './OTPVerification.svelte';
  import { createEventDispatcher, onMount } from 'svelte';
  
  export let title: string;
  export let redirectUrl: string;
  export const programType: 'LOYALTY_PROGRAM' | 'EVENT_REGISTRATION' = 'EVENT_REGISTRATION';
  export let showProfileForm = false;
  export let otpComponentRef: any = undefined; // Reference to OTP component for attempt tracking
  
  // Common state
  export let otpSent = false;
  export let email = '';
  export let otp: string[] = [];
  export let isWaitingForAuth = false;
  export let countdown = 60;
  export let isInputValid = false;
  export let isLoading = false;
  export let error = "";
  export const socialLoading: 'google' | null = null;
  export let timer: number | null = null;
  export let registrationComplete = false;
  export let onBack: () => void;
  
  // Back button loading state
  let isBackLoading = false;
  
  // Common functions
  export function resetOTP() {
    otp = Array(6).fill('');
  }
  
  export function startCountdown() {
    countdown = 60;
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(() => countdown -= 1, 1000);
  }
  
  onMount(() => {
    resetOTP();
    return () => {
      if (timer) window.clearInterval(timer);
    };
  });

  const dispatch = createEventDispatcher();

  function handleSend() {
    dispatch('send');
  }

  function handleVerify() {
    dispatch('verify');
  }

  async function handleBack() {
    isBackLoading = true;
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      onBack();
    } finally {
      isBackLoading = false;
    }
  }

  function handleResend() {
    dispatch('resend');
  }

  function handleClear() {
    dispatch('clear');
  }
</script>

<div class="min-h-screen md:min-h-0 flex bg-white pt-16 md:pt-0">
  <!-- Left Side - Branding (hidden on mobile AND hidden on desktop in new layout) -->
  <div class="hidden">
    <div class="absolute inset-0 opacity-[0.03]" style="background-image: radial-gradient(circle at 1px 1px, rgb(0,189,125) 1px, transparent 0); background-size: 40px 40px;"></div>
    
    <div class="relative z-10 max-w-lg mx-auto">
      <div class="mb-12">
        <div class="inline-flex items-center gap-3 mb-6 px-4 py-2 bg-gradient-to-r from-[rgb(0,189,125)]/10 to-[rgb(2,74,114)]/10 rounded-full border border-[rgb(0,189,125)]/20">
          <div class="w-8 h-8 bg-gradient-to-br from-[rgb(0,189,125)] to-[rgb(2,74,114)] rounded-full flex items-center justify-center">
            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
          </div>
          <span class="text-sm font-semibold text-gray-700">Secure Registration</span>
        </div>
        
        <h2 class="text-4xl xl:text-5xl font-bold text-gray-900 leading-tight mb-4">
          {title}
        </h2>
        <p class="text-gray-600 text-lg">
          Join our platform to access exclusive events and community benefits.
        </p>
      </div>
      
      <div class="space-y-6">
        <slot name="benefits">
          <!-- Default benefits if none provided -->
          <div class="flex items-start gap-4">
            <div class="w-12 h-12 bg-gradient-to-br from-[rgb(0,189,125)]/20 to-[rgb(2,74,114)]/20 rounded-xl flex items-center justify-center flex-shrink-0">
              <svg class="w-6 h-6 text-[rgb(0,189,125)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
              </svg>
            </div>
            <div>
              <p class="text-gray-900 font-semibold mb-1">Secure Authentication</p>
              <p class="text-gray-600 text-sm">Your data is protected with industry-standard security</p>
            </div>
          </div>
          
          <div class="flex items-start gap-4">
            <div class="w-12 h-12 bg-gradient-to-br from-[rgb(0,189,125)]/20 to-[rgb(2,74,114)]/20 rounded-xl flex items-center justify-center flex-shrink-0">
              <svg class="w-6 h-6 text-[rgb(0,189,125)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
              </svg>
            </div>
            <div>
              <p class="text-gray-900 font-semibold mb-1">Quick Setup</p>
              <p class="text-gray-600 text-sm">Get started in minutes with our simple process</p>
            </div>
          </div>
        </slot>
      </div>
    </div>
  </div>
  
  <!-- Right Side - Registration Form -->
  <div class="w-full flex items-center justify-center p-6 sm:p-8 md:p-0">
    <div class="w-full {showProfileForm ? 'max-w-4xl' : 'max-w-2xl md:max-w-none'} mx-auto md:mx-0">
      {#if !registrationComplete}
        {#if !otpSent && !showProfileForm}
          <!-- Back Button (hidden on desktop, only show on mobile) -->
          <div class="md:hidden relative" style="margin-top: 7rem; z-index: 20;">
            <button
              on:click={handleBack}
              disabled={isBackLoading}
              class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-100 hover:bg-gray-200 transition disabled:opacity-50 disabled:cursor-not-allowed group"
              aria-label="Go back"
              style="position: relative; z-index: 21;"
            >
              {#if isBackLoading}
                <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-5 h-5 text-gray-600 group-hover:text-gray-800 transition" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              {/if}
            </button>
          </div>
          
          <div class="mb-6 text-center">
            <h2 class="text-2xl lg:text-3xl font-bold text-gray-900 mb-2">{title}</h2>
          </div>
          
          <div class="space-y-6">
            <slot name="pre-form" />
            
            <EmailInputForm
              bind:email
              bind:error
              bind:isInputValid
              bind:isLoading
              on:send={handleSend}
            />
            
            <slot name="social-login" />
          </div>
    {:else if otpSent && !showProfileForm}
      <!-- OTP Verification section with back button -->
      <div class="space-y-6">
        <div class="flex items-center gap-4 mb-6 md:hidden">
          <button 
            on:click={handleBack}
            disabled={isBackLoading}
            class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-200 hover:bg-gray-300 transition disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Go back"
          >
            {#if isBackLoading}
              <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            {/if}
          </button>
          <h1 class="text-2xl font-bold">Verify OTP</h1>
        </div>
        
        <OTPVerification
          bind:this={otpComponentRef}
          bind:otp={otp}
          {isLoading}
          {countdown}
          {error}
          {email}
          {isWaitingForAuth}
          purpose="register"
          on:verify={handleVerify}
          on:clear={handleClear}
          on:resend={handleResend}
          activeTab="email"
        />
      </div>
        {:else}
          <!-- Profile form section -->
          <slot name="profile-form" />
        {/if}
      {:else}
        <div class="bg-white rounded-2xl shadow-lg border border-gray-100 p-8 text-center">
          <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
          </div>
          <h2 class="text-2xl font-bold text-gray-900 mb-2">Registration Complete!</h2>
          <p class="text-gray-600 mb-4">Thank you for registering</p>
          <p class="text-gray-500">Redirecting to {redirectUrl} page...</p>
        </div>
      {/if}
    </div>
  </div>
</div>