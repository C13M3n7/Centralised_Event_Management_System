<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  const dispatch = createEventDispatcher();

  export let email: string;
  export let existingData: any = null; // Accept existing user data for incomplete profiles
  
  let firstName = '';
  let lastName = '';
  let dateOfBirth = '';
  let interests: string[] = [
    "Music Events", 
    "Sports", 
    "Food & Beverage", 
    "Workshops", 
    "Technology", 
    "Arts & Culture",
    "Conference"
  ];
  let selectedInterests: string[] = [];
  let race = '';
  let isSubmitting = false;
  let errors: Record<string, string> = {};
  let showSuccess = false;

  // Pre-fill form with existing data if available
  onMount(() => {
    if (existingData) {
      console.log('📝 [LoyaltyProfileForm] Pre-filling with existing data:', existingData);
      firstName = existingData.firstName || '';
      lastName = existingData.lastName || '';
      dateOfBirth = existingData.birthDate || '';
      selectedInterests = existingData.interests || [];
      race = existingData.race || '';
    }
  });

  const validateForm = () => {
    errors = {};
    let isValid = true;

    if (!firstName.trim()) {
      errors.firstName = 'First name is required';
      isValid = false;
    }

    if (!lastName.trim()) {
      errors.lastName = 'Last name is required';
      isValid = false;
    }

    if (!dateOfBirth) {
      errors.dateOfBirth = 'Date of birth is required';
      isValid = false;
    } else {
      // Additional date validation if needed
      const dob = new Date(dateOfBirth);
      const today = new Date();
      if (dob >= today) {
        errors.dateOfBirth = 'Date must be in the past';
        isValid = false;
      }
    }

    if (selectedInterests.length === 0) {
      errors.interests = 'Please select at least one interest';
      isValid = false;
    }

    if (!race) {
      errors.race = 'Please select your race';
      isValid = false;
    }

    return isValid;
  };

  const handleSubmit = async () => {
    dispatch('error', '');
    
    if (!validateForm()) {
      return;
    }

    isSubmitting = true;
    
    try {
      dispatch('submit', {
        firstName,
        lastName,
        birthDate: dateOfBirth,
        interests: selectedInterests,
        race,
        loyaltyMember: true,
        joinedAt: new Date().toISOString(),
        points: 1250,
        status: 'active',
        profileComplete: true
      });
      
      // Show success state
      showSuccess = true;
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error) {
      dispatch('error', error instanceof Error ? error.message : 'Submission failed');
    } finally {
      isSubmitting = false;
    }
  };
</script>

<div class="w-full">
  <div class="bg-white rounded-xl shadow-lg max-w-3xl mx-auto p-4 sm:p-6 md:p-8 mt-6 sm:mt-10">
    
    <h2 class="text-xl sm:text-2xl md:text-3xl font-bold mb-6 sm:mb-8 text-center text-gray-900">Complete Your Profile</h2>
    
    <div class="mb-4 sm:mb-6">
      <label for="email-display" class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">Email</label>
      <div id="email-display" class="p-2.5 sm:p-3 bg-gray-50 rounded-lg border border-gray-200 text-gray-700 text-sm sm:text-base break-all">
        {email}
      </div>
    </div>

    <div class="space-y-4 sm:space-y-5">
      <!-- Name fields in responsive grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
        <div>
          <label for="firstName" class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
            First Name {#if errors.firstName}<span class="text-red-500">*</span>{/if}
          </label>
          <input
            id="firstName"
            class="w-full border rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 text-sm sm:text-base focus:ring-2 focus:ring-blue-500 focus:border-blue-500 {errors.firstName ? 'border-red-500' : 'border-gray-300'}"
            bind:value={firstName}
            placeholder="Enter first name"
            required
          />
          {#if errors.firstName}
            <p class="mt-1 text-xs sm:text-sm text-red-600">{errors.firstName}</p>
          {/if}
        </div>

        <div>
          <label for="lastName" class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
            Last Name {#if errors.lastName}<span class="text-red-500">*</span>{/if}
          </label>
          <input
            id="lastName"
            class="w-full border rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 text-sm sm:text-base focus:ring-2 focus:ring-blue-500 focus:border-blue-500 {errors.lastName ? 'border-red-500' : 'border-gray-300'}"
            bind:value={lastName}
            placeholder="Enter last name"
            required
          />
          {#if errors.lastName}
            <p class="mt-1 text-xs sm:text-sm text-red-600">{errors.lastName}</p>
          {/if}
        </div>
      </div>

      <div>
        <label for="dateOfBirth" class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
          Date of Birth {#if errors.dateOfBirth}<span class="text-red-500">*</span>{/if}
        </label>
        <input
          id="dateOfBirth"
          type="date"
          class="w-full border rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 text-sm sm:text-base focus:ring-2 focus:ring-blue-500 focus:border-blue-500 {errors.dateOfBirth ? 'border-red-500' : 'border-gray-300'}"
          bind:value={dateOfBirth}
          required
          max={new Date().toISOString().split('T')[0]}
        />
        {#if errors.dateOfBirth}
          <p class="mt-1 text-xs sm:text-sm text-red-600">{errors.dateOfBirth}</p>
        {/if}
      </div>

      <fieldset class="space-y-2 sm:space-y-3">
        <legend class="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
          Interests {#if errors.interests}<span class="text-red-500">*</span>{/if}
        </legend>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
          {#each interests as interest, i}
            <div class="flex items-center gap-2 sm:gap-3 p-2 hover:bg-gray-50 rounded-md transition-colors">
              <input 
                type="checkbox" 
                id={`interest-${i}`}
                class="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 flex-shrink-0"
                bind:group={selectedInterests} 
                value={interest}
              />
              <label for={`interest-${i}`} class="text-xs sm:text-sm text-gray-700 cursor-pointer">{interest}</label>
            </div>
          {/each}
        </div>
        {#if errors.interests}
          <p class="mt-1 text-xs sm:text-sm text-red-600">{errors.interests}</p>
        {/if}
      </fieldset>

      <div>
        <label for="race" class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-2">
          Race {#if errors.race}<span class="text-red-500">*</span>{/if}
        </label>
        <select
          id="race"
          class="w-full border rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 text-sm sm:text-base focus:ring-2 focus:ring-blue-500 focus:border-blue-500 {errors.race ? 'border-red-500' : 'border-gray-300'}"
          bind:value={race}
          required
        >
          <option value="">Select Race</option>
          <option value="Asian">Asian</option>
          <option value="Caucasian">Caucasian</option>
          <option value="Black">Black</option>
          <option value="Hispanic">Hispanic</option>
          <option value="Other">Other</option>
        </select>
        {#if errors.race}
          <p class="mt-1 text-xs sm:text-sm text-red-600">{errors.race}</p>
        {/if}
      </div>

      <button
        class="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 sm:py-3 rounded-lg mt-4 sm:mt-6 disabled:opacity-50 transition-colors duration-200 flex items-center justify-center text-sm sm:text-base font-medium shadow-md hover:shadow-lg"
        on:click={handleSubmit}
        disabled={isSubmitting}
      >
        {#if isSubmitting}
          <svg class="animate-spin -ml-1 mr-2 sm:mr-3 h-4 w-4 sm:h-5 sm:w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          Processing...
        {:else}
          Complete Registration
        {/if}
      </button>
    </div>
  </div>
</div>

<style>
  /* Add smooth transitions for error states */
  input, select {
    transition: border-color 0.2s ease;
  }
</style>