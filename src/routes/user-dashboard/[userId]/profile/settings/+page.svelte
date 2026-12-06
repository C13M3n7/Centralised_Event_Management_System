<script lang="ts">
  import EditProfile from '$features/profile/components/EditProfile.svelte';
  import { onMount } from 'svelte';
  import { doc, getDoc, updateDoc, db } from '$lib/firebase';
  import { authStore } from '$features/authentication/stores/authStore';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { get } from 'svelte/store';
  import { toast } from 'svelte-sonner';
  import { profileUpdateStore } from '$lib/stores/profileUpdateStore';
  import { uploadUserProfileImage } from '$lib/firebase/storage-upload';

  let profile = {
    firstName: '',
    lastName: '',
    email: '',
    dob: { day: '01', month: '01', year: '2000' },
    interests: [] as string[],
    race: '',
    image: '',
    photoURL: ''
  };
  
  let loading = true;
  let error: string | null = null;
  const userId = $page.params.userId;
  let isBackButtonLoading = false;
  let componentKey = 0; // Key to force EditProfile component to re-render

  const DEFAULT_PROFILE_IMAGE = 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/users%2Fdefault.jpg?alt=media&token=c582aa7f-b2cf-40d8-b50e-93bbdbbcce20';

  // Navigation function to go back to profile
  const goBackToProfile = () => goto(`/user-dashboard/${userId}/profile`);

  onMount(() => {
    let unsubscribe: () => void;
    
    const init = async () => {
      unsubscribe = authStore.subscribe(async (store) => {
        if (!store.isAuthenticated || !store.user?.uid) {
          await goto('/auth/login');
          return;
        }

        try {
          const userDoc = await getDoc(doc(db, 'users', store.user.uid));
          
          if (userDoc.exists()) {
            const userData = userDoc.data();
            console.log('Loaded user data:', userData); // Debug log
            
            profile = {
              firstName: userData.firstName || '',
              lastName: userData.lastName || '',
              email: userData.email || store.user?.email || '',
              dob: userData.birthDate 
                ? parseDate(userData.birthDate)
                : { day: '01', month: '01', year: '2000' },
              interests: Array.isArray(userData.interests) ? userData.interests : [],
              race: userData.race || '',
              image: userData.photoURL || DEFAULT_PROFILE_IMAGE,
              photoURL: userData.photoURL || DEFAULT_PROFILE_IMAGE
            };
            
            console.log('Parsed profile:', profile); // Debug log
          } else {
            error = 'User profile not found';
          }
        } catch (err) {
          console.error('Error loading profile:', err);
          error = err instanceof Error ? err.message : 'Failed to load profile';
        } finally {
          loading = false;
        }
      });
    };

    init();
    
    return () => {
      if (unsubscribe) unsubscribe();
    };
  });

  function parseDate(dateString: string) {
    const date = new Date(dateString);
    return {
      day: String(date.getDate()).padStart(2, '0'),
      month: String(date.getMonth() + 1).padStart(2, '0'),
      year: String(date.getFullYear())
    };
  }

async function handleSave(event: CustomEvent<{
  firstName?: string;
  lastName?: string;
  email?: string;
  dob?: { day: string; month: string; year: string };
  interests?: string[];
  race?: string;
  image?: string;
  photoURL?: string;
}>) {
  try {
    console.log('[Settings] Received save event with data:', event.detail);
    
    const store = get(authStore);
    if (!store.isAuthenticated || !store.user?.uid) {
      throw new Error('User not authenticated');
    }

    let photoURL = profile.photoURL;
    
    // Handle image changes
    if (event.detail.image && event.detail.image !== profile.photoURL && !event.detail.image.startsWith('http')) {
      try {
        console.log('[Settings] Uploading new image via Cloud Function...');
        
        const fileExt = event.detail.image.split(';')[0].split('/')[1] || 'jpg';
        const fileName = `profile_${store.user.uid}.${fileExt}`;
        
        photoURL = await uploadUserProfileImage(event.detail.image, fileName);
        console.log('[Settings] Got download URL from Cloud Function:', photoURL);
      } catch (uploadError) {
        console.error('[Settings] Upload error details:', uploadError);
        console.error('[Settings] Error message:', uploadError instanceof Error ? uploadError.message : String(uploadError));
        console.error('[Settings] Error stack:', uploadError instanceof Error ? uploadError.stack : 'No stack trace');
        throw new Error(`Failed to upload profile image: ${uploadError instanceof Error ? uploadError.message : String(uploadError)}`);
      }
    } else if (event.detail.image === '') {
      // Reset to default profile image
      photoURL = DEFAULT_PROFILE_IMAGE;
    } else if (event.detail.image) {
      // Keep existing image URL
      photoURL = event.detail.image;
    }

    const updatedData = {
      firstName: event.detail.firstName || profile.firstName,
      lastName: event.detail.lastName || profile.lastName,
      email: event.detail.email || profile.email,
      birthDate: event.detail.dob 
        ? `${event.detail.dob.year}-${event.detail.dob.month}-${event.detail.dob.day}`
        : (profile.dob ? `${profile.dob.year}-${profile.dob.month}-${profile.dob.day}` : ''),
      interests: event.detail.interests || profile.interests,
      race: event.detail.race || profile.race,
      photoURL: photoURL,
      updatedAt: new Date().toISOString()
    };

    console.log('[Settings] Saving to Firestore:', updatedData);
    await updateDoc(doc(db, 'users', store.user.uid), updatedData);
    
    console.log('[Settings] Firestore update complete, updating local profile');
    
    // Update local profile state to reflect changes immediately
    profile = {
      firstName: event.detail.firstName || profile.firstName,
      lastName: event.detail.lastName || profile.lastName,
      email: event.detail.email || profile.email,
      dob: event.detail.dob || profile.dob,
      interests: event.detail.interests || profile.interests,
      race: event.detail.race || profile.race,
      image: photoURL,
      photoURL: photoURL
    };
    
    console.log('[Settings] Local profile updated to:', profile);
    
    // Force reactive update by reassigning
    profile = { ...profile };
    
    // Increment key to force EditProfile component to re-render
    componentKey++;
    console.log('[Settings] Incremented componentKey to:', componentKey);
    
    // Update auth store if email changed
    if (event.detail.email !== store.user?.email) {
      authStore.update(store => ({
        ...store,
        user: store.user ? {
          ...store.user,
          email: event.detail.email
        } : null
      }));
    }
    
    // Set a flag in sessionStorage to trigger profile reload with updated data
    const sessionData = {
      firstName: event.detail.firstName || profile.firstName,
      lastName: event.detail.lastName || profile.lastName,
      email: event.detail.email || profile.email,
      photoURL: photoURL
    };
    console.log('[Settings] Storing in sessionStorage:', sessionData);
    sessionStorage.setItem('profileUpdated', JSON.stringify(sessionData));
    
    // Also notify the profile update store
    profileUpdateStore.notify(sessionData);
    console.log('[Settings] Notified profileUpdateStore');
    
      toast.success('Profile updated!', {
        description: 'Your changes have been saved',
        duration: 3000,
        position: 'top-center',
        style: "background: rgb(0, 189, 125); color: black; border-radius: 8px;",
        action: {
          label: 'Close',
          onClick: () => {
            // undo logic here
          }
        }
      });


    } catch (err) {
      console.error('Failed to save profile:', err);
      error = err instanceof Error ? err.message : 'Failed to save profile';
      toast.error(error, {
        duration: 4000,
        position: 'top-center',
        style: "background: rgb(2, 74, 114); color: black; border-radius: 8px;"
      });

    }
  }
</script>

<svelte:head>
  <title>City Services - Profile Settings</title>
</svelte:head>

{#if loading}
  <div class="min-h-screen bg-gray-50 flex items-center justify-center">
    <div class="text-center">
      <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
      <p class="text-gray-600">Loading your profile...</p>
    </div>
  </div>
{:else if error}
  <div class="min-h-screen bg-gray-50 flex items-center justify-center p-4">
    <div class="bg-white rounded-xl shadow-sm p-8 max-w-md w-full text-center border border-gray-100">
      <svg class="w-16 h-16 text-red-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <p class="text-red-500 text-lg font-medium mb-4">{error}</p>
      <button 
        on:click={goBackToProfile} 
        class="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
      >
        Back to Profile
      </button>
    </div>
  </div>
{:else}
  <div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
    <!-- Header with Back Button -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex items-center justify-center relative">
        <button 
          on:click={() => {
            isBackButtonLoading = true;
            // Use window.location.href for a full page reload with cache busting
            window.location.href = `/user-dashboard/${userId}/profile?t=${Date.now()}`;
          }}
          disabled={isBackButtonLoading}
          class="absolute left-0 p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Back to Profile"
        >
          {#if isBackButtonLoading}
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
        <h1 class="text-3xl md:text-4xl font-black text-neutral-900">Profile Settings</h1>
      </div>
    </div>
    
    <!-- Main Content -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">
      {#key componentKey}
        <EditProfile {profile} on:save={handleSave} />
      {/key}
    </div>
  </div>
{/if}