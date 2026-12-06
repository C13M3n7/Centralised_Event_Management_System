<!-- src/features/adminDashboard/components/VendorStatusChangeDialog.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  
  const dispatch = createEventDispatcher();
  
  export let isOpen = false;
  export let action: 'approve' | 'reject' | 'suspend' = 'approve';
  export let vendorName = '';
  export let businessName = '';
  export let eventName = '';
  export let isReinstatement = false; // New prop to indicate reinstatement
  
  let sendEmail = true;
  let adminNotes = '';
  let isProcessing = false;
  let validationError = '';
  
  // Smart suggestions for rejection reasons
  let showRejectionSuggestions = false;
  let rejectionSuggestions: string[] = [];
  
  interface ActionDetails {
    title: string;
    message: string;
    confirmText: string;
    confirmClass: string;
    icon: string;
    emailLabel: string;
    emailDescription: string;
    emailPreview: string;
    color: string;
  }
  
  // Generate smart suggestions for rejection reasons
  function generateRejectionSuggestions(): string[] {
    return [
      'Incomplete business documentation - missing required business registration or tax documents',
      'Business type does not align with event requirements - your products/services do not match the event focus',
      'Insufficient business history - unable to verify adequate operating experience for this event',
      'Product/service quality does not meet our vendor standards based on provided portfolio',
      'Previous vendor performance concerns - history of issues with event participation or customer complaints',
      'Limited product variety - insufficient range of offerings for this event type',
      'Pricing structure does not align with event positioning and target audience expectations',
      'Location/logistics concerns - business location makes event participation impractical',
      'Application submitted after deadline - all vendor slots have been filled for this event',
      'Duplicate application - you have already been approved/rejected for this event',
      'Business license expired or invalid - please renew and resubmit your application',
      'Incomplete application information - missing critical business or contact details',
      'Event capacity reached - maximum number of vendors in your category has been met',
      'Insurance requirements not met - unable to verify required liability coverage',
      'Food safety certification missing or expired (for F&B vendors)',
    ];
  }
  
  function loadRejectionSuggestions() {
    if (action === 'reject') {
      rejectionSuggestions = generateRejectionSuggestions();
    }
  }
  
  function selectRejectionSuggestion(suggestion: string) {
    adminNotes = suggestion;
    showRejectionSuggestions = false;
    validationError = '';
  }
  
  function getActionDetails(): ActionDetails {
    switch (action) {
      case 'approve':
        if (isReinstatement) {
          return {
            title: 'Reinstate Vendor',
            message: `Are you sure you want to reinstate ${businessName} for ${eventName}? This will restore their vendor access and reactivate their profile.`,
            confirmText: 'Reinstate Vendor',
            confirmClass: 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500',
            icon: '🔄',
            emailLabel: 'Send reinstatement notification email',
            emailDescription: 'Send welcome back email with account reactivation confirmation',
            emailPreview: 'Welcome back email confirming account reactivation and restored access',
            color: 'blue'
          };
        } else {
          return {
            title: 'Approve Vendor Application',
            message: `Are you sure you want to approve ${businessName} for ${eventName}?`,
            confirmText: 'Approve Application',
            confirmClass: 'bg-green-600 hover:bg-green-700 focus:ring-green-500',
            icon: '✅',
            emailLabel: 'Send welcome & approval email',
            emailDescription: 'Send professional welcome email with setup instructions',
            emailPreview: 'Professional welcome email with setup instructions and dashboard access',
            color: 'green'
          };
        }
      case 'reject':
        return {
          title: 'Reject Vendor Application',
          message: `Are you sure you want to reject ${businessName} for ${eventName}?`,
          confirmText: 'Reject Application',
          confirmClass: 'bg-red-600 hover:bg-red-700 focus:ring-red-500',
          icon: '❌',
          emailLabel: 'Send rejection notification email',
          emailDescription: 'Send respectful rejection email with constructive feedback',
          emailPreview: 'Respectful rejection email with constructive feedback and future opportunities',
          color: 'red'
        };
      case 'suspend':
        return {
          title: 'Suspend Vendor Account',
          message: `Are you sure you want to suspend ${businessName} from ${eventName}?`,
          confirmText: 'Suspend Account',
          confirmClass: 'bg-yellow-600 hover:bg-yellow-700 focus:ring-yellow-500',
          icon: '🚫',
          emailLabel: 'Send suspension notification email',
          emailDescription: 'Send official suspension notice with resolution steps',
          emailPreview: 'Official suspension notice with reason and resolution steps',
          color: 'yellow'
        };
    }
  }
  
  function handleConfirm() {
    if (isProcessing) return;
    
    // Validation: Rejection reason is required
    if (action === 'reject' && !adminNotes.trim()) {
      validationError = 'Rejection reason is required. Please provide feedback to help the vendor understand the decision.';
      return;
    }
    
    isProcessing = true;
    dispatch('confirm', {
      action,
      sendEmail,
      notes: adminNotes.trim() || undefined
    });
  }
  
  function handleCancel() {
    if (isProcessing) return;
    
    isOpen = false;
    adminNotes = '';
    sendEmail = true;
    validationError = '';
    showRejectionSuggestions = false;
    dispatch('cancel');
  }
  
  // Reset form when dialog closes/opens or action changes
  $: if (!isOpen) {
    adminNotes = '';
    sendEmail = true;
    isProcessing = false;
    validationError = '';
    showRejectionSuggestions = false;
  }
  
  // Reset form when action changes
  $: if (action) {
    adminNotes = '';
    sendEmail = true;
    validationError = '';
    showRejectionSuggestions = false;
    loadRejectionSuggestions();
  }
  
  // Debug logging to see what's happening (remove in production)
  $: if (isOpen) {
    console.log('Dialog opened with action:', action);
  }
  
  // Ensure action details are reactive to action changes - make it more explicit
  let actionDetails: ActionDetails;
  $: {
    actionDetails = getActionDetails();
  }
  
  // Additional debug for action changes
  $: console.log('Action prop changed to:', action);
</script>

{#if isOpen}
  <!-- Modal Backdrop -->
  <div class="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center p-4">
    <!-- Modal Content -->
    <div class="relative bg-white rounded-xl shadow-2xl max-w-lg w-full mx-auto">
      <!-- Header -->
      <div class="flex items-start justify-between p-6 border-b border-gray-200 rounded-t-xl">
        <div class="flex items-center space-x-3">
          <div class={`w-10 h-10 rounded-full flex items-center justify-center ${
            actionDetails.color === 'green' ? 'bg-green-100' :
            actionDetails.color === 'red' ? 'bg-red-100' : 'bg-yellow-100'
          }`}>
            <span class="text-xl">{actionDetails.icon}</span>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-gray-900">{actionDetails.title}</h3>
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
          actionDetails.color === 'green' ? 'bg-green-50 border-green-200' :
          actionDetails.color === 'red' ? 'bg-red-50 border-red-200' : 'bg-yellow-50 border-yellow-200'
        }`}>
          <p class={`text-sm font-medium ${
            actionDetails.color === 'green' ? 'text-green-800' :
            actionDetails.color === 'red' ? 'text-red-800' : 'text-yellow-800'
          }`}>
            {actionDetails.message}
          </p>
        </div>

        <!-- Important Warning for Reject/Suspend -->
        {#if action === 'reject' || action === 'suspend'}
          <div class="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div class="flex items-start space-x-2">
              <svg class="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
              </svg>
              <div>
                <h4 class="text-sm font-medium text-amber-800">⚠️ Important: This Action Cannot Be Undone</h4>
                <p class="text-xs text-amber-700 mt-1">
                  {#if action === 'suspend'}
                    Suspending this vendor will immediately revoke their vendor access and revert their role to "vendor-applicant". They will need to submit a new application to regain vendor status.
                  {:else}
                    Rejecting this application is permanent. The vendor will need to submit a completely new application if they wish to reapply.
                  {/if}
                </p>
              </div>
            </div>
          </div>
        {/if}
        
        <!-- Email Option -->
        <div class="bg-gray-50 rounded-lg p-4">
          <div class="flex items-start space-x-3">
            <div class="flex items-center h-5">
              <input
                id="send-email"
                name="send-email"
                type="checkbox"
                bind:checked={sendEmail}
                class={`h-4 w-4 rounded border-gray-300 focus:ring-2 focus:ring-offset-2 ${
                  actionDetails.color === 'green' ? 'text-green-600 focus:ring-green-500' :
                  actionDetails.color === 'red' ? 'text-red-600 focus:ring-red-500' : 'text-yellow-600 focus:ring-yellow-500'
                }`}
                disabled={isProcessing}
              />
            </div>
            <div class="flex-1">
              <label for="send-email" class="text-sm font-medium text-gray-900 cursor-pointer">
                {actionDetails.emailLabel}
              </label>
              <p class="text-xs text-gray-500 mt-1">
                {actionDetails.emailDescription}
              </p>
              {#if action === 'approve'}
                <p class="text-xs text-blue-600 mt-1">
                  ✨ {actionDetails.emailPreview}
                </p>
              {:else if action === 'reject'}
                <p class="text-xs text-blue-600 mt-1">
                  💬 {actionDetails.emailPreview}
                </p>
              {:else if action === 'suspend'}
                <p class="text-xs text-blue-600 mt-1">
                  ⚠️ {actionDetails.emailPreview}
                </p>
              {/if}
            </div>
          </div>
        </div>
        
        <!-- Admin Notes -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <label for="admin-notes" class="block text-sm font-medium text-gray-700">
              {action === 'approve' ? 'Welcome Message (Optional)' : 
               action === 'reject' ? 'Rejection Reason (Required)' : 
               'Suspension Reason (Required for email)'}
              {#if action === 'reject'}
                <span class="text-red-600">*</span>
              {/if}
            </label>
            {#if action === 'reject'}
              <button
                type="button"
                on:click={() => showRejectionSuggestions = !showRejectionSuggestions}
                class="text-xs font-medium text-blue-600 hover:text-blue-700 focus:outline-none focus:underline transition-colors duration-200"
                disabled={isProcessing}
              >
                {showRejectionSuggestions ? '✕ Hide' : '💡 Show'} Smart Suggestions
              </button>
            {/if}
          </div>
          
          {#if validationError}
            <div class="mb-2 p-2 bg-red-50 border border-red-200 rounded-md">
              <p class="text-xs text-red-600 flex items-center space-x-1">
                <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
                </svg>
                <span>{validationError}</span>
              </p>
            </div>
          {/if}
          
          {#if action === 'reject' && showRejectionSuggestions}
            <div class="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg max-h-64 overflow-y-auto">
              <p class="text-xs font-medium text-blue-800 mb-2">💡 Click a suggestion to use it:</p>
              <div class="space-y-2">
                {#each rejectionSuggestions as suggestion}
                  <button
                    type="button"
                    on:click={() => selectRejectionSuggestion(suggestion)}
                    class="w-full text-left px-3 py-2 text-xs bg-white hover:bg-blue-100 border border-blue-200 rounded-md transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={isProcessing}
                  >
                    {suggestion}
                  </button>
                {/each}
              </div>
            </div>
          {/if}
          
          <textarea
            id="admin-notes"
            bind:value={adminNotes}
            on:input={() => validationError = ''}
            placeholder={action === 'approve' ? 
              'Add a welcome message or special instructions...' :
              action === 'reject' ?
              'Provide clear, constructive feedback to help the vendor understand the decision...' :
              'Explain the reason for suspension and any steps for resolution...'}
            rows="4"
            class={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-2 focus:ring-blue-500 text-sm ${
              validationError ? 'border-red-300 focus:border-red-500' : 'border-gray-300 focus:border-blue-500'
            }`}
            disabled={isProcessing}
          ></textarea>
          {#if action === 'reject' && !adminNotes.trim()}
            <p class="text-xs text-red-600 mt-1">
              ⚠️ A rejection reason is required to help the vendor understand and improve
            </p>
          {:else if action === 'suspend' && sendEmail && !adminNotes.trim()}
            <p class="text-xs text-yellow-600 mt-1">
              ⚠️ A suspension reason is highly recommended when sending suspension emails
            </p>
          {/if}
        </div>
        
        <!-- Email Preview Info -->
        {#if sendEmail}
          <div class="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div class="flex items-start space-x-2">
              <svg class="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z"/>
                <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z"/>
              </svg>
              <div class="text-xs text-blue-700">
                <p class="font-medium">
                  {action === 'approve' ? 'Welcome email will be sent to:' :
                   action === 'reject' ? 'Rejection notice will be sent to:' :
                   'Suspension notice will be sent to:'}
                </p>
                <p>{vendorName}</p>
                <p class="mt-1 text-blue-600">
                  {action === 'approve' ? 'Professional welcome template with City Services branding' :
                   action === 'reject' ? 'Respectful rejection template with feedback and future opportunities' :
                   'Official suspension notice template with resolution steps'}
                </p>
              </div>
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
          class={`px-4 py-2 text-sm font-medium text-white rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors duration-200 ${actionDetails.confirmClass}`}
          disabled={isProcessing}
        >
          {#if isProcessing}
            <div class="flex items-center space-x-2">
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="m4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>Processing...</span>
            </div>
          {:else}
            {actionDetails.confirmText}
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Ensure modal appears above everything */
  :global(body.modal-open) {
    overflow: hidden;
  }
</style>