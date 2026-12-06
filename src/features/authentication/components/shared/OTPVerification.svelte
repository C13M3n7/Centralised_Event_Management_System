<script lang="ts">
  import { createEventDispatcher, onDestroy, tick, onMount } from 'svelte';
  export let otp: string[];
  export let isOtpComplete = false;
  export let isLoading = false;
  export let countdown = 0;
  export let error: string = "";
  export let activeTab: 'email' | 'phone';
  export let email = '';
  export let displayPhone = '';
  export let isWaitingForAuth = false;
  export let expirationTime: string = "";
  export let purpose: 'login' | 'register' = 'register'; // Default to register for backward compatibility
  
  const dispatch = createEventDispatcher();
  $: isOtpComplete = otp.every(digit => digit !== '') && otp.length === 6;

  // Store input references
  let inputRefs: HTMLInputElement[] = [];

  // Attempt tracking
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds
  let attemptCount = 0;
  let remainingAttempts = MAX_ATTEMPTS;
  let isLocked = false;
  let lockoutEndTime: number | null = null;
  let lockoutCountdown = 0;
  let lockoutInterval: NodeJS.Timeout | null = null;

  // Load lockout state from localStorage on mount (email-specific)
  onMount(() => {
    if (!email) return;
    
    const lockoutKey = `otp_lockout_${email.toLowerCase()}`;
    const stored = localStorage.getItem(lockoutKey);
    if (stored) {
      const data = JSON.parse(stored);
      if (data.lockoutEndTime > Date.now()) {
        isLocked = true;
        lockoutEndTime = data.lockoutEndTime;
        attemptCount = data.attemptCount || MAX_ATTEMPTS;
        remainingAttempts = 0;
        startLockoutCountdown();
      } else {
        // Lockout expired, clear it
        localStorage.removeItem(lockoutKey);
        attemptCount = 0;
        remainingAttempts = MAX_ATTEMPTS;
      }
    }
  });

  // Start lockout countdown timer
  function startLockoutCountdown() {
    if (lockoutInterval) clearInterval(lockoutInterval);
    
    lockoutInterval = setInterval(() => {
      if (lockoutEndTime) {
        lockoutCountdown = Math.max(0, Math.ceil((lockoutEndTime - Date.now()) / 1000));
        
        if (lockoutCountdown <= 0) {
          // Lockout expired
          isLocked = false;
          attemptCount = 0;
          remainingAttempts = MAX_ATTEMPTS;
          lockoutEndTime = null;
          const lockoutKey = `otp_lockout_${email.toLowerCase()}`;
          localStorage.removeItem(lockoutKey);
          if (lockoutInterval) clearInterval(lockoutInterval);
        }
      }
    }, 1000);
  }

  // Handle failed verification
  export function recordFailedAttempt() {
    if (isLocked) return;
    
    // Clear OTP boxes by updating each element
    for (let i = 0; i < otp.length; i++) {
      otp[i] = '';
      if (inputRefs[i]) {
        inputRefs[i].value = '';
      }
    }
    otp = [...otp]; // Trigger reactivity
    
    attemptCount++;
    remainingAttempts = MAX_ATTEMPTS - attemptCount;
    
    if (attemptCount >= MAX_ATTEMPTS) {
      // Lock the user out
      isLocked = true;
      lockoutEndTime = Date.now() + LOCKOUT_DURATION;
      remainingAttempts = 0;
      
      // Save to localStorage (email-specific)
      const lockoutKey = `otp_lockout_${email.toLowerCase()}`;
      localStorage.setItem(lockoutKey, JSON.stringify({
        lockoutEndTime,
        attemptCount
      }));
      
      startLockoutCountdown();
      // Don't set static error - let reactive statement handle it
    } else {
      error = `Invalid code. ${remainingAttempts} attempt${remainingAttempts !== 1 ? 's' : ''} remaining.`;
    }
    
    // Focus first input after clearing
    setTimeout(() => {
      if (inputRefs[0]) {
        inputRefs[0].focus();
      }
    }, 0);
  }

  // Reset attempts on successful verification
  export function resetAttempts() {
    attemptCount = 0;
    remainingAttempts = MAX_ATTEMPTS;
    isLocked = false;
    lockoutEndTime = null;
    if (email) {
      const lockoutKey = `otp_lockout_${email.toLowerCase()}`;
      localStorage.removeItem(lockoutKey);
    }
    if (lockoutInterval) clearInterval(lockoutInterval);
  }

  // Update error message with lockout countdown
  $: if (isLocked && lockoutCountdown > 0) {
    error = `Too many failed attempts. Locked for ${Math.floor(lockoutCountdown / 60)}m ${lockoutCountdown % 60}s`;
  }

  // Countdown timer
  let countdownInterval: NodeJS.Timeout;
  $: {
    if (expirationTime) {
      clearInterval(countdownInterval);
      const expirationDate = new Date(expirationTime);
      countdownInterval = setInterval(() => {
        const now = new Date();
        // Set resend interval to 1 minute (60 seconds) for login
        countdown = Math.max(Math.floor((expirationDate.getTime() - now.getTime()) / 1000), 0);
        if (countdown > 60) countdown = 60;
      }, 1000);
    }
  }
  onDestroy(() => {
    clearInterval(countdownInterval);
    if (lockoutInterval) clearInterval(lockoutInterval);
  });
  
  // Simple input handling
  const handleInput = (e: Event, i: number) => {
    const input = e.target as HTMLInputElement;
    const val = input.value.replace(/\D/g, '');
    
    // Clear error when user starts typing
    if (error) error = '';
    
    // Take only the first digit
    const digit = val ? val[0] : '';
    otp[i] = digit;
    input.value = digit;
    
    // Auto-focus next input if digit entered
    if (digit && i < 5) {
      // Use requestAnimationFrame for better timing
      requestAnimationFrame(() => {
        // Trigger reactivity
        otp = [...otp];
        
        // Use direct reference instead of querySelector
        requestAnimationFrame(() => {
          const nextInput = inputRefs[i + 1];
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
        dispatch('verify');
      }, 100);
    }
  };
  
  // Keyboard navigation for backspace and arrows only
  const handleKeyDown = (e: KeyboardEvent, i: number) => {
    const input = e.target as HTMLInputElement;
    if (e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      
      if (otp[i]) {
        // Clear current input
        otp[i] = '';
        otp = [...otp];
        input.value = '';
        if (error) error = '';
      } else if (i > 0) {
        // Move to previous and clear it
        const prevInput = inputRefs[i - 1];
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
      if (error) error = '';
      return;
    }
    
    // Handle arrow keys
    if (e.key === 'ArrowLeft' && i > 0) {
      e.preventDefault();
      const prevInput = inputRefs[i - 1];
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
      const nextInput = inputRefs[i + 1];
      if (nextInput) {
        requestAnimationFrame(() => {
          nextInput.focus();
          nextInput.select();
        });
      }
      return;
    }
    
    // Allow numeric keys - don't block them
  };

  // Enhanced paste handling (works from any input)
  const handlePaste = async (e: ClipboardEvent, startIndex: number = 0) => {
    e.preventDefault();
    e.stopPropagation();
    const pasted = e.clipboardData?.getData('text') || '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6).split('');
    
    // Clear error when pasting
    if (error) error = '';
    
    // Clear all inputs and fill with pasted digits
    otp = Array(6).fill('');
    digits.forEach((digit, idx) => {
      if (idx < 6) otp[idx] = digit;
    });
    otp = [...otp];
    
    // Update all input refs and DOM values
    await tick();
    for (let i = 0; i < 6; i++) {
      if (inputRefs[i]) {
        inputRefs[i].value = otp[i] || '';
      }
    }
    
    // Focus the appropriate input
    const focusIndex = Math.min(digits.length, 5);
    if (inputRefs[focusIndex]) {
      inputRefs[focusIndex].focus();
      inputRefs[focusIndex].select();
    }
    
    // Auto-submit if complete code pasted
    if (digits.length === 6) {
      setTimeout(() => {
        (document.activeElement as HTMLElement)?.blur();
        dispatch('verify');
      }, 150);
    }
  };

  // Process error messages to be user-friendly
  $: displayError = (() => {
    if (!error) return '';
    
    const lowerError = error.toLowerCase();
    
    // Pass through custom attempt messages unchanged
    if (lowerError.includes('attempt') || lowerError.includes('locked')) {
      return error;
    }
    
    // Handle HTTP error codes
    if (lowerError.includes('403') || lowerError.includes('forbidden')) {
      return 'Invalid or expired code. Please check your code and try again.';
    }
    if (lowerError.includes('401') || lowerError.includes('unauthorized')) {
      return 'Invalid verification code. Please try again.';
    }
    if (lowerError.includes('429') || lowerError.includes('too many')) {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    if (lowerError.includes('expired')) {
      return 'This code has expired. Please request a new one.';
    }
    if (lowerError.includes('invalid')) {
      return 'Invalid verification code. Please check and try again.';
    }
    if (lowerError.includes('network') || lowerError.includes('connection')) {
      return 'Network error. Please check your connection and try again.';
    }
    
    // Return user-friendly version if it's already user-friendly, otherwise generic message
    if (!lowerError.includes('http') && !lowerError.includes('error:') && !lowerError.includes('exception')) {
      return error;
    }
    
    return 'Verification failed. Please check your code and try again.';
  })();

  let isShaking = false;
  const triggerShake = () => {
    isShaking = true;
    setTimeout(() => isShaking = false, 400);
  };
</script>

<h1 class="text-xl sm:text-2xl font-bold text-center mb-6 break-words px-2 leading-tight">
  {#if activeTab === 'phone'}
    <span class="block mb-1">Enter code sent to</span>
    <span class="block text-blue-600">{displayPhone}</span>
  {:else}
    <span class="block mb-1">We sent a code to</span>
    <span class="block text-blue-600 text-sm sm:text-lg break-all">{email}</span>
  {/if}
</h1>

{#if isWaitingForAuth && activeTab === 'email'}
  <div class="mb-4 text-center text-blue-600">Checking verification status...</div>
{/if}

<div 
  class="flex gap-2 justify-center mb-4 {isShaking ? 'shake' : ''}"
>
  {#each otp as _, i}
    <input
      bind:this={inputRefs[i]}
      type="text"
      inputmode="numeric"      
      pattern="\d*"           
      maxlength="1"
      tabindex="{i + 1}"
      data-otp-index={i}
      on:input={(e) => handleInput(e, i)}
      on:keydown={(e) => handleKeyDown(e, i)}
      on:paste={(e) => handlePaste(e, i)}
      disabled={isLocked}
      class="w-12 h-12 text-center border rounded-lg text-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all {isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}"
      autocomplete="one-time-code"
    />
  {/each}
</div>  

<button on:click={() => dispatch('clear')} class="text-sm text-blue-600 mb-4" disabled={isLocked}>
  Clear code
</button>

{#if displayError}
  <div class="text-red-500 text-sm my-2 text-center {isLocked ? 'font-semibold' : ''}">{displayError}</div>
{/if}

<button
  on:click={() => dispatch('verify')}
  disabled={!isOtpComplete || isLoading || isLocked}
  class="w-full bg-blue-600 text-white py-3 rounded-lg mb-4 disabled:opacity-50 disabled:cursor-not-allowed"
>
  {#if isLocked}
    Locked - Too Many Attempts
  {:else if isLoading}
    Verifying...
  {:else if purpose === 'login'}
    Verify & Login
  {:else}
    Complete Registration
  {/if}
</button>

{#if countdown > 0}
  <p class="text-center text-gray-600 mb-2">
    Resend code in {Math.floor(countdown / 60)}m {countdown % 60}s
  </p>
{:else}
  <button 
    on:click={() => dispatch('resend')} 
    disabled={isLocked}
    class="text-blue-600 w-full py-2 disabled:opacity-50 disabled:cursor-not-allowed"
  >
    Resend code
  </button>
{/if}

<div class="text-center text-red-500 text-sm mb-2">
  If you haven't received your OTP in over 1 minute, please check your spam or request for the OTP again.
</div>

<style>
  .shake {
    animation: shake 0.4s ease-in-out;
  }
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20%, 60% { transform: translateX(-4px); }
    40%, 80% { transform: translateX(4px); }
  }
</style>