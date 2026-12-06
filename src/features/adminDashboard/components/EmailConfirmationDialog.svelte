<!-- src/features/adminDashboard/components/EmailConfirmationDialog.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  
  const dispatch = createEventDispatcher();
  
  export let isOpen = false;
  export let emailType: 'approval' | 'rejection' | 'suspension' = 'approval';
  export let vendorName = '';
  export let businessName = '';
  export let eventName = '';
  export let isResend = false;
  
  let isProcessing = false;
  
  function getEmailDetails() {
    switch (emailType) {
      case 'approval':
        return {
          title: isResend ? 'Resend Approval Email' : 'Send Approval Email',
          message: `Send ${isResend ? 'another' : 'a'} welcome & approval email to ${businessName}?`,
          confirmText: isResend ? 'Resend Email' : 'Send Welcome Email',
          confirmClass: 'bg-green-600 hover:bg-green-700 focus:ring-green-500',
          icon: '✅',
          color: 'green',
          description: 'Professional welcome email with setup instructions and dashboard access'
        };
      case 'rejection':
        return {
          title: isResend ? 'Resend Rejection Email' : 'Send Rejection Email',
          message: `Send ${isResend ? 'another' : 'a'} rejection notification email to ${businessName}?`,
          confirmText: isResend ? 'Resend Email' : 'Send Rejection Notice',
          confirmClass: 'bg-red-600 hover:bg-red-700 focus:ring-red-500',
          icon: '❌',
          color: 'red',
          description: 'Respectful rejection email with constructive feedback and future opportunities'
        };
      case 'suspension':
        return {
          title: isResend ? 'Resend Suspension Email' : 'Send Suspension Email',
          message: `Send ${isResend ? 'another' : 'a'} suspension notification email to ${businessName}?`,
          confirmText: isResend ? 'Resend Email' : 'Send Suspension Notice',
          confirmClass: 'bg-yellow-600 hover:bg-yellow-700 focus:ring-yellow-500',
          icon: '🚫',
          color: 'yellow',
          description: 'Official suspension notice with reason and resolution steps'
        };
    }
  }
  
  function handleConfirm() {
    if (isProcessing) return;
    
    isProcessing = true;
    dispatch('confirm', { emailType });
  }
  
  function handleCancel() {
    if (isProcessing) return;
    
    isOpen = false;
    dispatch('cancel');
  }
  
  // Reset form when dialog closes/opens
  $: if (!isOpen) {
    isProcessing = false;
  }
  
  $: emailDetails = getEmailDetails();
</script>

{#if isOpen}
  <!-- Modal Backdrop -->
  <div class="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center p-4">
    <!-- Modal Content -->
    <div class="relative bg-white rounded-xl shadow-2xl max-w-md w-full mx-auto">
      <!-- Header -->
      <div class="flex items-start justify-between p-6 border-b border-gray-200 rounded-t-xl">
        <div class="flex items-center space-x-3">
          <div class={`w-10 h-10 rounded-full flex items-center justify-center ${
            emailDetails.color === 'green' ? 'bg-green-100' :
            emailDetails.color === 'red' ? 'bg-red-100' : 'bg-yellow-100'
          }`}>
            <span class="text-xl">{emailDetails.icon}</span>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-gray-900">{emailDetails.title}</h3>
            <p class="text-sm text-gray-500 mt-1">{vendorName}</p>
          </div>
        </div>
        <button
          on:click={handleCancel}
          class="text-gray-400 hover:text-gray-500 focus:outline-none focus:text-gray-500 transition ease-in-out duration-150"
          disabled={isProcessing}
          aria-label="Close dialog"
        >
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      
      <!-- Body -->
      <div class="p-6 space-y-4">
        <!-- Confirmation Message -->
        <div class={`p-4 rounded-lg border ${
          emailDetails.color === 'green' ? 'bg-green-50 border-green-200' :
          emailDetails.color === 'red' ? 'bg-red-50 border-red-200' : 'bg-yellow-50 border-yellow-200'
        }`}>
          <p class={`text-sm font-medium ${
            emailDetails.color === 'green' ? 'text-green-800' :
            emailDetails.color === 'red' ? 'text-red-800' : 'text-yellow-800'
          }`}>
            {emailDetails.message}
          </p>
        </div>
        
        <!-- Email Description -->
        <div class="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <div class="flex items-start space-x-2">
            <svg class="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z"/>
              <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z"/>
            </svg>
            <div class="text-xs text-blue-700">
              <p class="font-medium">Email Content:</p>
              <p>{emailDetails.description}</p>
              <p class="mt-1 text-blue-600">Event: {eventName}</p>
            </div>
          </div>
        </div>
        
        {#if isResend}
          <div class="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <div class="flex items-center space-x-2">
              <span class="text-amber-600">⚠️</span>
              <p class="text-xs text-amber-700 font-medium">
                This email was already sent before. Are you sure you want to send it again?
              </p>
            </div>
          </div>
        {/if}
      </div>
      
      <!-- Footer -->
      <div class="flex items-center justify-end space-x-3 px-6 py-4 bg-gray-50 border-t border-gray-200 rounded-b-xl">
        <button
          on:click={handleCancel}
          class="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
          disabled={isProcessing}
        >
          Cancel
        </button>
        <button
          on:click={handleConfirm}
          class={`px-4 py-2 text-sm font-medium text-white rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors duration-200 ${emailDetails.confirmClass}`}
          disabled={isProcessing}
        >
          {#if isProcessing}
            <div class="flex items-center space-x-2">
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="m4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Sending...</span>
            </div>
          {:else}
            {emailDetails.confirmText}
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}
