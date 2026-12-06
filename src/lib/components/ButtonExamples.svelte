<script lang="ts">
  // Example: Migrating FNB Payment Confirmation Page Buttons
  import Button from '$lib/components/Button.svelte';
  import IconButton from '$lib/components/IconButton.svelte';
  import { goto } from '$app/navigation';
  
  // Loading states for different actions
  let isSubmittingFeedback = false;
  let isReturningToMenu = false;
  let isRetryingPayment = false;
  let isBackButtonLoading = false;

  // Example 1: Submit Feedback Button
  async function submitFeedback() {
    isSubmittingFeedback = true;
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      console.log('Feedback submitted');
      // Navigate after submission
      await goto('/menu');
    } catch (error) {
      console.error('Failed to submit feedback:', error);
      alert('Failed to submit feedback');
    } finally {
      isSubmittingFeedback = false;
    }
  }

  // Example 2: Return to Menu Button
  async function returnToMenu() {
    isReturningToMenu = true;
    try {
      await goto('/events/123/fnb-menu');
    } finally {
      isReturningToMenu = false;
    }
  }

  // Example 3: Retry Payment Button
  async function retryPayment() {
    isRetryingPayment = true;
    try {
      await goto('/fnb-payment');
    } finally {
      isRetryingPayment = false;
    }
  }

  // Example 4: Back Button
  async function goBack() {
    isBackButtonLoading = true;
    try {
      history.back();
    } finally {
      isBackButtonLoading = false;
    }
  }
</script>

<!-- Example Layout -->
<div class="max-w-md mx-auto p-6 space-y-6">
  
  <!-- Back Button Example (Icon Button) -->
  <div class="absolute top-4 left-4">
    <IconButton 
      loading={isBackButtonLoading}
      ariaLabel="Go back"
      on:click={goBack}
    >
      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
      </svg>
    </IconButton>
  </div>

  <!-- Section 1: Failed Payment Actions -->
  <div class="space-y-3">
    <h3 class="text-lg font-semibold">Failed Payment Actions</h3>
    
    <!-- Retry Payment Button -->
    <Button 
      variant="primary"
      fullWidth
      loading={isRetryingPayment}
      icon="left"
      on:click={retryPayment}
    >
      <svg slot="icon-left" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
      </svg>
      Retry Payment
    </Button>

    <!-- Return to Menu Button -->
    <Button 
      variant="ghost"
      fullWidth
      loading={isReturningToMenu}
      on:click={returnToMenu}
    >
      Return to Menu
    </Button>
  </div>

  <!-- Section 2: Success Actions -->
  <div class="space-y-3">
    <h3 class="text-lg font-semibold">Success Actions</h3>
    
    <!-- Submit Feedback Button -->
    <Button 
      variant="success"
      fullWidth
      loading={isSubmittingFeedback}
      on:click={submitFeedback}
    >
      {#if isSubmittingFeedback}
        Submitting...
      {:else}
        Submit Feedback
      {/if}
    </Button>

    <!-- Secondary Action -->
    <Button 
      variant="secondary"
      fullWidth
      loading={isReturningToMenu}
      on:click={returnToMenu}
    >
      Return to Vendor Menu
    </Button>
  </div>

  <!-- Section 3: Different Variants Showcase -->
  <div class="space-y-3">
    <h3 class="text-lg font-semibold">All Variants</h3>
    
    <Button variant="primary" on:click={() => alert('Primary')}>Primary</Button>
    <Button variant="secondary" on:click={() => alert('Secondary')}>Secondary</Button>
    <Button variant="danger" on:click={() => alert('Danger')}>Delete Item</Button>
    <Button variant="success" on:click={() => alert('Success')}>Confirm</Button>
    <Button variant="ghost" on:click={() => alert('Ghost')}>Cancel</Button>
  </div>

  <!-- Section 4: Icon Buttons Showcase -->
  <div class="space-y-3">
    <h3 class="text-lg font-semibold">Icon Buttons</h3>
    
    <div class="flex gap-2">
      <!-- Close Button -->
      <IconButton ariaLabel="Close" variant="default">
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </IconButton>

      <!-- Edit Button -->
      <IconButton ariaLabel="Edit" variant="primary">
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      </IconButton>

      <!-- Delete Button -->
      <IconButton ariaLabel="Delete" variant="danger">
        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </IconButton>
    </div>
  </div>
</div>
