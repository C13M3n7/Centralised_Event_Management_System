<script lang="ts">
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { auth, db } from '$lib/firebase';
  import { doc, getDoc } from 'firebase/firestore';
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import RegisterLoyalty from '$features/authentication/components/RegisterLoyalty.svelte';

  let prefilledEmail: string = '';
  let isReturningUser: boolean = false;
  let pageTitle: string = 'Complete Your Registration';
  let pageDescription: string = 'Finish setting up your loyalty member account';

  onMount(async () => {
    // Get email from URL parameters
    prefilledEmail = $page.url.searchParams.get('email') || '';
    
    // Check if user is authenticated and has incomplete profile
    const currentUser = auth.currentUser;
    if (currentUser) {
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        const userDoc = await getDoc(userRef);
        
        if (userDoc.exists()) {
          const userData = userDoc.data();
          if (userData.type === 'LOYALTY_PROGRAM' && userData.profileComplete === false) {
            isReturningUser = true;
            pageTitle = 'Complete Your Profile';
            pageDescription = 'Please complete your profile to continue';
            if (!prefilledEmail) {
              prefilledEmail = userData.displayEmail || userData.email || '';
            }
          }
        }
      } catch (error) {
        console.error('Error checking user status:', error);
      }
    }
  });

  // Provide a no-op function for setSelectedType since we're on a dedicated page
  const handleBack = () => {
    // For incomplete profiles, don't allow going back - they must complete profile
    if (isReturningUser) {
      // Show a message that they need to complete the profile
      alert('Please complete your profile to continue using the platform.');
      return;
    }
    // For new registrations, allow going back to login
    window.location.href = '/auth/login';
  };
</script>

<svelte:head>
  <title>City Services - Loyalty Registration</title>
  <meta name="description" content={pageDescription} />
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-16">
  <div class="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    {#if isReturningUser}
      <!-- Warning box for incomplete profile -->
      <div class="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800 shadow-sm mt-10">
        <div class="flex items-start gap-3">
          <svg class="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
          </svg>
          <div>
            <p class="font-medium">Your loyalty user profile is incomplete.</p>
            <p class="mt-1">Please fill in all required information to access the platform to enjoy your benefits as a loyalty user!</p>
          </div>
        </div>
      </div>
    {/if}

    <RegisterLoyalty setSelectedType={handleBack} />
  </div>
</div>