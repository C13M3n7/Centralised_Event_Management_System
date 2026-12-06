<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import confetti from 'canvas-confetti';
  import { EmailService } from '$features/authentication/services/emailService';
  import { toast } from 'svelte-sonner';

  // Get userId from URL using $page store (reactive)
  let userId: string = '';
  $: userId = $page.params.userId;

  let name = '';
  let email = '';
  let phone = '';
  let message = '';
  let isSubmitting = false;
  let success = false;
  let phoneError = '';
  let emailError = '';
  let messageError = '';
  let isNavigating = false;
  let showTemplates = false;

  // Smart suggestions - issue templates
  const issueTemplates = [
    {
      icon: '🔒',
      category: 'Login/Account Issues',
      template: "I'm having trouble logging in. Error message: "
    },
    {
      icon: '💳',
      category: 'Payment Problems',
      template: "I encountered a payment issue. Transaction ID/Error: "
    },
    {
      icon: '🎫',
      category: 'Booking Issues',
      template: "I need help with my booking. Booking ID: "
    },
    {
      icon: '🐛',
      category: 'Technical Bug',
      template: "I found a bug. Steps to reproduce: 1) "
    },
    {
      icon: '❓',
      category: 'General Question',
      template: "I have a question about: "
    }
  ];

  // Contextual suggestions based on message content
  $: smartSuggestions = getSmartSuggestions(message);

  function getSmartSuggestions(msg: string) {
    if (!msg || msg.length < 10) return [];
    
    const lower = msg.toLowerCase();
    const suggestions = [];

    if (lower.includes('login') || lower.includes('password') || lower.includes('sign in')) {
      suggestions.push("Include any error messages you see");
      suggestions.push("Have you tried resetting your password?");
    } else if (lower.includes('payment') || lower.includes('charge') || lower.includes('paid')) {
      suggestions.push("Please provide your transaction or booking ID");
      suggestions.push("What payment method did you use?");
    } else if (lower.includes('booking') || lower.includes('ticket') || lower.includes('reservation')) {
      suggestions.push("Include your booking confirmation number");
      suggestions.push("When did you make this booking?");
    } else if (lower.includes('error') || lower.includes('bug') || lower.includes('broken') || lower.includes('not working')) {
      suggestions.push("What page were you on when this happened?");
      suggestions.push("Can you describe the steps to reproduce this?");
    } else if (lower.includes('refund') || lower.includes('cancel')) {
      suggestions.push("Include your booking ID for faster processing");
      suggestions.push("When was the original booking made?");
    }

    return suggestions.slice(0, 3); // Max 3 suggestions
  }

  const validatePhone = () => {
    const phoneRegex = /^[0-9]{9,15}$/;
    phoneError = phone && !phoneRegex.test(phone)
      ? 'Please enter a valid phone number (9–15 digits)'
      : '';
  };

  const validateEmail = () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    emailError = !email
      ? 'Email is required'
      : !emailRegex.test(email)
        ? 'Please enter a valid email address'
        : '';
  };

  const validateForm = () => {
    validateEmail();
    validatePhone();
    if (!message) {
      messageError = 'Message is required';
    } else {
      messageError = '';
    }

    return !emailError && !phoneError && !messageError;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    isSubmitting = true;
    try {
      // Save to feedback API first
      const feedbackResponse = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'support',
          feedback: message,
          email,
          phone: phone || undefined,
          contactName: name,
          page: window.location.pathname,
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString()
        })
      });

      if (!feedbackResponse.ok) {
        throw new Error('Failed to save support message');
      }

      // Also send email notification to teoje888@gmail.com
      await EmailService.sendContactMessage({
        name: name || 'Anonymous',
        email: email,
        message: `${message}${phone ? `\n\nPhone: ${phone}` : ''}`
      });
      
      confetti({ particleCount: 120, spread: 80 });
      success = true;
      
      // Reset form
      name = '';
      email = '';
      phone = '';
      message = '';
      
      toast.success('Support request submitted! We\'ll get back to you within 24 hours.');
    } catch (error: any) {
      console.error('Failed to send support request:', error);
      toast.error(error.message || 'Failed to submit request. Please try again or email us directly at teoje888@gmail.com');
    } finally {
      isSubmitting = false;
    }
  };

  // Updated to go back to profile page
  const navigateBack = () => goto(`/user-dashboard/${userId}/profile`);
</script>
<svelte:head>
  <title>City Services - Support & Help</title>
</svelte:head>

<!-- Page Wrapper -->
<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header with Back Button -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="flex items-center justify-center relative">
      <button 
        on:click={async () => {
          try {
            isNavigating = true;
            await goto(`/user-dashboard/${userId}/profile`);
          } finally {
            isNavigating = false;
          }
        }}
        disabled={isNavigating}
        class="absolute left-0 p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Back to Profile"
      >
        {#if isNavigating}
          <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-3xl md:text-4xl font-black text-neutral-900">Support & Help</h1>
    </div>
  </div>

  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">
    <!-- Help Description -->
    <div class="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6 rounded-r-lg">
      <div class="flex items-start">
        <svg class="w-6 h-6 text-blue-500 mr-3 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <div>
          <h3 class="text-sm font-semibold text-blue-900 mb-1">Need technical support or assistance?</h3>
          <p class="text-sm text-blue-800">Use this form for: technical issues, booking problems, payment questions, or general help with our platform.</p>
        </div>
      </div>
    </div>

    <!-- Address Info Card -->
    <div class="bg-white rounded-xl shadow-sm hover:shadow-md transition-all duration-200 p-6 mb-6 border border-gray-100">
      <h3 class="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <svg class="w-5 h-5 text-pink-600" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
        </svg>
        Our Address
      </h3>
      <div class="space-y-1 text-gray-700 ml-7">
        <p>2nd Floor, No.31A, Lot 4584, Block 218 KLND</p>
        <p>3rd Exchange Commercial Centre</p>
        <p>3 1/2 Miles, Penrissen Road, Kuching, Malaysia</p>
      </div>

      <div class="space-y-3 mt-6 ml-7">
        <a href="tel:0133001881" class="flex items-center gap-3 text-gray-700 hover:text-blue-600 transition-colors group">
          <div class="p-2 rounded-lg bg-gray-50 group-hover:bg-blue-50 transition-colors">
            <svg class="w-5 h-5 text-gray-600 group-hover:text-blue-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M3 5a2 2 0 012-2h3.6a1 1 0 01.7.3l2.4 2.4a1 1 0 010 1.4l-1.4 1.4a16 16 0 006.6 6.6l1.4-1.4a1 1 0 011.4 0l2.4 2.4a1 1 0 01.3.7V19a2 2 0 01-2 2h-1C9.7 21 3 14.3 3 6V5z" />
            </svg>
          </div>
          <span>013-300 1881</span>
        </a>

        <a href="mailto:inquiry@cityservices.care" class="flex items-center gap-3 text-gray-700 hover:text-blue-600 transition-colors group">
          <div class="p-2 rounded-lg bg-gray-50 group-hover:bg-blue-50 transition-colors">
            <svg class="w-5 h-5 text-gray-600 group-hover:text-blue-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M3 8l7.9 5.3a2 2 0 002.2 0L21 8m-16 11h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <span>inquiry@cityservices.care</span>
        </a>
      </div>
    </div>

    <!-- Social Links -->
    <div class="flex gap-4 mb-6">
      <a href="https://facebook.com/yourpage" target="_blank" rel="noopener noreferrer"
        class="p-3 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 hover:border-gray-300 hover:shadow-md transition-all duration-200 group">
        <img src="https://cdn.simpleicons.org/facebook/1877F2" alt="Facebook" class="w-5 h-5" />
      </a>
      <a href="https://instagram.com/yourpage" target="_blank" rel="noopener noreferrer"
        class="p-3 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 hover:border-gray-300 hover:shadow-md transition-all duration-200 group">
        <img src="https://cdn.simpleicons.org/instagram/E4405F" alt="Instagram" class="w-5 h-5" />
      </a>
    </div>

    <!-- Form or Success Message -->
    {#if success}
      <div class="bg-white p-8 border border-gray-200 rounded-xl text-center shadow-sm hover:shadow-md transition-all">
        <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg class="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 class="text-xl font-semibold text-gray-900 mb-2">Support Request Submitted!</h2>
        <p class="text-gray-600 mb-6">Our support team will respond within <span class="font-semibold">24 hours</span>.</p>
        <button on:click={() => success = false}
          class="bg-gray-900 text-white px-6 py-3 rounded-xl text-sm font-medium hover:bg-gray-800 transition-all hover:shadow-md">
          Submit Another Request
        </button>
      </div>
    {:else}
      <div class="bg-white rounded-xl shadow-sm hover:shadow-md transition-all duration-200 p-6 border border-gray-100">
        <div class="mb-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
            <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            Submit a Support Request
          </h2>
          <p class="text-sm text-gray-600">
            Experiencing issues or need help? Describe your problem below and our support team will assist you.
          </p>
        </div>

      <form on:submit|preventDefault={handleSubmit} class="space-y-4">
        <div>
          <label for="name" class="block text-sm font-medium text-gray-700 mb-2">Full Name</label>
          <input id="name" type="text" bind:value={name}
            class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-white hover:border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all" />
        </div>

        <div>
          <label for="email" class="block text-sm font-medium text-gray-700 mb-2">Email*</label>
          <input
            id="email"
            type="email"
            bind:value={email}
            on:input={validateEmail}
            on:blur={validateEmail}
            placeholder="you@example.com"
            required
            class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-white hover:border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all" />
          {#if emailError}
            <p class="text-sm text-red-600 mt-1 flex items-center gap-1">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
              {emailError}
            </p>
          {/if}
        </div>

        <div>
          <label for="phone" class="block text-sm font-medium text-gray-700 mb-2">Phone</label>
          <input id="phone" type="tel" bind:value={phone} on:blur={validatePhone}
            placeholder="e.g. 0133001881"
            class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-white hover:border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all" />
          {#if phoneError}
            <p class="text-sm text-red-600 mt-1 flex items-center gap-1">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
              {phoneError}
            </p>
          {/if}
        </div>

        <div>
          <label for="message" class="block text-sm font-medium text-gray-700 mb-2">Describe Your Issue or Question*</label>
          <textarea
            id="message"
            rows="5"
            bind:value={message}
            on:input={() => {
              messageError = !message ? 'Message is required' : '';
            }}
            on:blur={() => {
              messageError = !message ? 'Message is required' : '';
            }}
            placeholder="Please provide details about your issue, error messages, or what you need help with..."
            class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-white hover:border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
          ></textarea>
          {#if messageError}
            <p class="text-sm text-red-600 mt-1 flex items-center gap-1">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
              {messageError}
            </p>
          {/if}

          <!-- Issue Templates Toggle Button -->
          {#if !message || message.length < 5}
            {#if !showTemplates}
              <button type="button"
                class="mt-3 w-full text-left text-sm bg-blue-50 hover:bg-blue-100 border border-blue-200 hover:border-blue-300 px-4 py-3 rounded-lg transition-all flex items-center justify-between group"
                on:click={() => showTemplates = true}>
                <span class="flex items-center gap-2 font-medium text-blue-700">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Need help getting started? Choose a template
                </span>
                <svg class="w-5 h-5 text-blue-600 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            {:else}
              <div class="mt-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div class="flex items-center justify-between mb-3">
                  <p class="text-sm font-semibold text-blue-900 flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Choose an issue template:
                  </p>
                  <button type="button"
                    class="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
                    on:click={() => showTemplates = false}>
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Close
                  </button>
                </div>
                <div class="space-y-2">
                  {#each issueTemplates as template}
                    <button type="button"
                      class="w-full text-left text-sm bg-white hover:bg-blue-50 border border-blue-200 hover:border-blue-400 px-3 py-2.5 rounded-lg transition-all group"
                      on:click={() => { message = template.template; showTemplates = false; }}>
                      <div class="flex items-center gap-2">
                        <span class="text-lg">{template.icon}</span>
                        <span class="font-medium text-gray-700 group-hover:text-blue-700">{template.category}</span>
                      </div>
                    </button>
                  {/each}
                </div>
              </div>
            {/if}
          {/if}

          <!-- Contextual Suggestions (shown as user types) -->
          {#if smartSuggestions.length > 0}
            <div class="mt-3 space-y-2">
              <p class="text-xs font-medium text-gray-600 flex items-center gap-1">
                <svg class="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
                Helpful tips:
              </p>
              {#each smartSuggestions as suggestion}
                <button type="button"
                  class="block w-full text-left text-sm bg-green-50 hover:bg-green-100 border border-green-200 hover:border-green-300 px-3 py-2 rounded-lg transition-all"
                  on:click={() => message += ` ${suggestion}`}>
                  💡 {suggestion}
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <button type="submit" disabled={isSubmitting}
          class="w-full bg-gray-900 text-white font-medium text-sm py-3 rounded-xl transition-all hover:bg-gray-800 hover:shadow-md disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center">
          {#if isSubmitting}
            <svg class="animate-spin mr-2 h-5 w-5" viewBox="0 0 24 24" fill="none">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor"
                d="M4 12a8 8 0 018-8v4l4-4-4-4v4a12 12 0 00-12 12h4z" />
            </svg>
            Sending...
          {:else}
            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
            Submit Support Request
          {/if}
        </button>
      </form>
      </div>
    {/if}
  </div>
</div>