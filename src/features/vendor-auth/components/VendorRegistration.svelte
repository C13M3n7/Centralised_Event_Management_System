<!-- src/features/vendor-auth/components/SurveyVendorRegistration.svelte -->
<script lang="ts">
  import { onMount, afterUpdate } from 'svelte';
  import { Model } from 'survey-core';
  import { vendorFormBuilderService } from '$features/adminDashboard/services/vendorFormService';
  import { vendorService } from '../services/vendorService';
  import { toast } from 'svelte-sonner';
  import { auth } from '$lib/firebase';
  import 'survey-core/survey-core.min.css';

  export let eventId: string;
  export let formId: string | undefined = undefined;

  let surveyForm: any = null;
  let surveyModel: Model;
  let surveyContainer: HTMLDivElement;
  let isLoading = true;
  let isSubmitting = false;

  onMount(async () => {
    await loadForm();
  });

  afterUpdate(() => {
    // Render survey form when DOM is updated and container is available
    if (surveyModel && surveyContainer) {
      surveyContainer.innerHTML = '';
      surveyModel.render(surveyContainer);
    }
  });

  async function loadForm() {
    try {
      if (formId) {
        // Load specific form
        surveyForm = await vendorFormBuilderService.getFormById(formId);
      } else {
        // Load active form for event
        surveyForm = await vendorFormBuilderService.getActiveForm(eventId);
      }

      if (surveyForm) {
        surveyModel = new Model(surveyForm.schema);
        surveyModel.onComplete.add(async (sender: any) => {
          await submitForm(sender.data);
        });
      }
    } catch (error) {
      toast.error('Failed to load registration form');
      console.error('Form load error:', error);
    } finally {
      isLoading = false;
    }
  }

  async function submitForm(formData: any) {
    isSubmitting = true;
    
    try {
      // Get current user ID
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('You must be logged in to submit an application');
      }

      const result = await vendorService.submitVendorApplication({
        formId: surveyForm.id,
        eventId: eventId,
        vendorData: formData,
        userId: currentUser.uid, // Add required userId field
        status: 'pending',
        submittedAt: new Date()
      });

      if (result.success) {
        toast.success('Application submitted successfully!');
        // Redirect or show success message
      } else {
        toast.error('Failed to submit application');
        surveyModel.clear(false); // Allow retry
      }
    } catch (error) {
      toast.error('Error submitting application');
      surveyModel.clear(false);
    } finally {
      isSubmitting = false;
    }
  }
</script>

<div class="max-w-4xl mx-auto py-8 px-4">
  {#if isLoading}
    <div class="text-center py-12">
      <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-[#10b982] mx-auto"></div>
      <p class="mt-4 text-gray-600">Loading registration form...</p>
    </div>
  {:else if surveyForm && surveyModel}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
      <div class="text-center mb-8">
        <h1 class="text-3xl font-bold text-gray-900 mb-2">{surveyForm.title}</h1>
        {#if surveyForm.description}
          <p class="text-gray-600 text-lg">{surveyForm.description}</p>
        {/if}
      </div>
      
      <div class="survey-container" bind:this={surveyContainer}>
        <!-- Survey will be rendered here via DOM manipulation -->
      </div>


    </div>
  {:else}
    <div class="text-center py-12 bg-white rounded-xl shadow-sm border border-gray-100">
      <svg class="w-16 h-16 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <h3 class="text-lg font-medium text-gray-900 mb-2">No Registration Form Available</h3>
      <p class="text-gray-600">Vendor registration is not currently open for this event.</p>
    </div>
  {/if}
</div>