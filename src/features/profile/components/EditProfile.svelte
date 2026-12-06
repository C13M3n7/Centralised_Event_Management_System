<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores'; // Add this import
  import { updateDoc, doc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { authStore } from '$features/authentication/stores/authStore';

  type Profile = {
    firstName: string;
    lastName: string;
    email: string;
    dob: { day: string; month: string; year: string };
    interests: string[];
    race: string;
    image: string;
    photoURL?: string;
  };

  export let profile: Profile;

  // Split editingField into two types: profile fields and modal states
  type ProfileField = keyof Omit<Profile, 'dob' | 'interests'> | 'dob' | 'interests' | 'race';
  type ModalState = 'imageOptions' | 'viewPhoto' | 'camera' | 'iconSelection' | null;
  let editingField: ProfileField | ModalState = null;
  
  let tempValue: string | string[] = '';
  let dobError = '';
  let emailError = '';
  let isSaving = false;

  const interestOptions = ['Music Events', 'Sports', 'Food & Beverage', 'Workshops', 'Technology', 'Arts & Culture', 'Conference'];
  const raceOptions = ['Asian', 'Black', 'White', 'Mixed', 'Other'];
  
  // Predefined avatar icons
  const avatarIcons = [
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F2.png?alt=media&token=55fed638-ac84-442a-a02b-b74891a19519',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F3.png?alt=media&token=1f59a7d1-a3d4-424f-897b-cb3952501325',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F4.png?alt=media&token=3eb15c07-a8cf-4aaa-a3f9-522f743e5ed1',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F5.png?alt=media&token=ba060e6e-32ce-41ba-a4fd-d813354d12df',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F6.png?alt=media&token=c97f3879-8bd3-432e-959f-cd898206b6b7',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F7.png?alt=media&token=f655bf77-5615-415e-8d5d-344c165a5950',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F8.png?alt=media&token=aa189400-27f6-40eb-af6f-1906a9e76444',
    'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/profile%20icons%2F9.png?alt=media&token=b4a11314-9254-4cb3-b22a-d7be6a15c9f5'
  ];

  const dispatch = createEventDispatcher<{
    save: Profile;
  }>();
  
  // Preload avatar images for instant rendering
  onMount(() => {
    avatarIcons.forEach(url => {
      const img = new Image();
      img.src = url;
    });
  });

    // Get userId from URL params
  const userId = $page.params.userId;

  // Update the navigation function
  const goBackToProfile = () => goto(`/user-dashboard/${userId}/profile`);

  function getProfileFieldValue(field: ProfileField): string | string[] {
    if (field === 'dob') {
      return `${profile.dob.day}/${profile.dob.month}/${profile.dob.year}`;
    }
    if (field === 'interests') {
      return profile.interests;
    }
    if (field === 'race') {
      return profile.race;
    }
    return profile[field] || '';
  }

  function openImageOptions() {
    editingField = 'imageOptions';
  }

  function openEdit(field: ProfileField) {
    editingField = field;
    if (field === 'dob') {
      tempValue = `${profile.dob.year}-${profile.dob.month.padStart(2, '0')}-${profile.dob.day.padStart(2, '0')}`;
    } else if (field === 'interests') {
      tempValue = [...profile.interests];
    } else if (field === 'race') {
      tempValue = profile.race;
    } else {
      tempValue = profile[field] || '';
    }
    dobError = '';
    emailError = '';
  }

function saveField() {
  if (editingField === 'dob') {
    const [year, month, day] = (tempValue as string).split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) {
      dobError = 'Invalid date';
      return;
    }
    profile.dob = {
      day: String(day).padStart(2, '0'),
      month: String(month).padStart(2, '0'),
      year: String(year)
    };
  } else if (editingField === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tempValue as string)) {
      emailError = 'Invalid email format';
      return;
    }
    profile.email = tempValue as string;
  } else if (editingField === 'interests') {
    profile.interests = Array.isArray(tempValue) ? tempValue : [tempValue as string];
  } else if (editingField === 'race') {
    profile.race = tempValue as string;
  } else if (editingField && editingField !== 'imageOptions' && editingField !== 'viewPhoto' && editingField !== 'camera' && editingField !== 'iconSelection') {
    profile[editingField] = tempValue as string;
  }
  
  isSaving = true;
  editingField = null;
  dispatch('save', {
    ...profile,
    photoURL: profile.image // Make sure to include the photoURL in the saved data
  });
  
  // Reset saving state after brief delay
  setTimeout(() => isSaving = false, 1000);
}


  function cancelEdit() {
    editingField = null;
    tempValue = '';
    dobError = '';
    emailError = '';
  }

  function chooseFromGallery(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      // Validate file size (2MB max)
      if (file.size > 2 * 1024 * 1024) {
        alert('File size must be less than 2MB');
        return;
      }
      
      // Validate file type
      if (!file.type.match('image.*')) {
        alert('Please select an image file');
        return;
      }
      
      // Convert to base64 data URL (like vendor profile)
      const reader = new FileReader();
      reader.onload = (e) => {
        profile.image = e.target?.result as string;
        dispatch('save', profile);
        editingField = null;
      };
      reader.readAsDataURL(file);
    }
  }

  function deletePhoto() {
    profile.image = '';
    dispatch('save', profile);
    editingField = null;
  }
  
  function chooseAvatar(avatarUrl: string) {
    profile = { ...profile, image: avatarUrl };
    editingField = null;
    dispatch('save', profile);
  }
</script>



<!-- Profile Picture -->
<div class="flex justify-center mb-6">
  <button on:click={openImageOptions} aria-label="Edit Profile Picture" class="relative w-24 h-24">
    {#if profile.image}
      <img src={profile.image} alt="Profile" class="rounded-full w-full h-full object-cover border-4 border-gray-300" />
    {:else}
      <div class="bg-gray-200 rounded-full w-full h-full flex items-center justify-center border-4 border-gray-300">
        <svg class="w-10 h-10 text-gray-500" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
        </svg>
      </div>
    {/if}
  </button>
</div>

<!-- Profile Fields -->
<div class="space-y-3">
  {#each [
    { label: 'First Name', key: 'firstName' },
    { label: 'Last Name', key: 'lastName' },
    { label: 'Email', key: 'email' },
    { label: 'Date of Birth', key: 'dob' },
    { label: 'Interests', key: 'interests' },
    { label: 'Race', key: 'race' }
  ] as field}
    <button
      type="button"
      class="flex justify-between items-center w-full text-left bg-white rounded-xl px-5 py-4 shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 hover:border-gray-200 group"
      on:click={() => openEdit(field.key as ProfileField)}
      aria-label={`Edit ${field.label}`}
    >
      <span class="text-sm font-medium text-gray-600">{field.label}</span>
      <div class="flex items-center gap-2 text-gray-900 font-medium">
        {#if field.key === 'dob'}
          <span class="text-sm">{profile.dob.day}/{profile.dob.month}/{profile.dob.year}</span>
        {:else}
          <span class="text-sm">{getProfileFieldValue(field.key as ProfileField)}</span>
        {/if}
        <svg class="w-5 h-5 text-gray-400 group-hover:text-gray-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </button>
  {/each}
</div>

<!-- Modal for Field Edits -->
{#if editingField && editingField !== 'imageOptions' && editingField !== 'viewPhoto' && editingField !== 'camera'}
  <div class="fixed inset-0 bg-gray-100 bg-opacity-95 z-50 flex items-start sm:items-center justify-center">
    <div class="bg-white w-full sm:max-w-md sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] sm:max-h-[80vh] animate-slide-down sm:mt-8">
      <div class="flex justify-between items-center px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-white to-gray-50">
        <button 
          on:click={cancelEdit} 
          disabled={isSaving}
          class="text-blue-600 font-medium disabled:opacity-50 hover:text-blue-700 transition-colors px-3 py-1 rounded-lg hover:bg-blue-50"
        >
          Cancel
        </button>
        <h2 class="text-base font-semibold capitalize text-gray-900">
          {editingField === 'dob' ? 'Date of Birth' : editingField}
        </h2>
        <button 
          on:click={saveField} 
          disabled={!!dobError || !!emailError || isSaving}
          class="text-blue-600 font-medium disabled:opacity-50 inline-flex items-center space-x-2 px-3 py-1 rounded-lg hover:bg-blue-50 transition-colors disabled:bg-gray-100"
        >
          {#if isSaving}
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span>Saving...</span>
          {:else}
            <span>Save</span>
          {/if}
        </button>
      </div>

      <div class="p-6 space-y-4 overflow-y-auto">
        {#if editingField === 'dob'}
          <input 
            type="date" 
            bind:value={tempValue} 
            class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-sm"
          />
          {#if dobError}
            <p class="text-red-500 text-sm flex items-center gap-2">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
              {dobError}
            </p>
          {/if}
        {:else if editingField === 'interests'}
          <div class="space-y-3">
            <div class="text-sm font-medium text-gray-700">Select your interests</div>
            <div class="space-y-2">
              {#each interestOptions as option}
                <label class="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer transition-colors">
                  <input 
                    type="checkbox" 
                    value={option}
                    checked={Array.isArray(tempValue) ? tempValue.includes(option) : false}
                    on:change={(e) => {
                      if (!Array.isArray(tempValue)) tempValue = [];
                      if (e.currentTarget.checked) {
                        tempValue = [...tempValue, option];
                      } else {
                        tempValue = tempValue.filter(i => i !== option);
                      }
                    }}
                    class="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-2 focus:ring-blue-500"
                  />
                  <span class="text-gray-900 font-medium">{option}</span>
                </label>
              {/each}
            </div>
          </div>
        {:else if editingField === 'race'}
          <select 
            bind:value={tempValue} 
            class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-sm bg-white"
          >
            {#each raceOptions as option}
              <option value={option} class="py-2">{option}</option>
            {/each}
          </select>
        {:else}
          <input 
            type={editingField === 'email' ? 'email' : 'text'} 
            bind:value={tempValue} 
            class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-sm"
            placeholder={`Enter your ${editingField}`}
          />
          {#if emailError}
            <p class="text-red-500 text-sm flex items-center gap-2">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
              {emailError}
            </p>
          {/if}
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Modal for Profile Picture Options -->
{#if editingField === 'imageOptions'}
  <div class="fixed inset-0 bg-gray-100 bg-opacity-95 z-50 flex items-start sm:items-center justify-center">
    <div class="bg-white w-full sm:max-w-md sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] sm:max-h-[80vh] animate-slide-down sm:mt-8">
      <div class="flex justify-between items-center px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-white to-gray-50">
        <button 
          on:click={() => editingField = null} 
          class="text-blue-600 font-medium hover:text-blue-700 transition-colors px-3 py-1 rounded-lg hover:bg-blue-50"
        >
          Cancel
        </button>
        <h2 class="text-base font-semibold text-gray-900">Change Photo</h2>
        <div class="w-16"></div>
      </div>
      <div class="p-6 space-y-3">
        <label class="flex items-center gap-3 p-4 rounded-xl border border-gray-200 hover:bg-blue-50 hover:border-blue-300 cursor-pointer transition-all group">
          <input type="file" accept="image/*" on:change={chooseFromGallery} class="hidden" />
          <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span class="text-blue-600 font-medium group-hover:text-blue-700">Upload Photo</span>
        </label>
        <button 
          on:click={() => editingField = 'iconSelection'} 
          class="w-full flex items-center gap-3 p-4 rounded-xl border border-gray-200 hover:bg-purple-50 hover:border-purple-300 transition-all group text-left"
        >
          <svg class="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span class="text-purple-600 font-medium group-hover:text-purple-700">Choose Avatar</span>
        </button>
        <button 
          on:click={deletePhoto} 
          class="w-full flex items-center gap-3 p-4 rounded-xl border border-gray-200 hover:bg-red-50 hover:border-red-300 transition-all group text-left"
        >
          <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
          <span class="text-red-600 font-medium group-hover:text-red-700">Delete Photo</span>
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Modal for Avatar Icon Selection -->
{#if editingField === 'iconSelection'}
  <div class="fixed inset-0 bg-gray-100 bg-opacity-95 z-50 flex items-start sm:items-center justify-center">
    <div class="bg-white w-full sm:max-w-lg sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] sm:max-h-[80vh] animate-slide-down sm:mt-8">
      <div class="flex justify-between items-center px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-white to-gray-50">
        <button 
          on:click={() => editingField = 'imageOptions'} 
          class="text-blue-600 font-medium hover:text-blue-700 transition-colors px-3 py-1 rounded-lg hover:bg-blue-50"
        >
          Back
        </button>
        <h2 class="text-base font-semibold text-gray-900">Choose Avatar</h2>
        <div class="w-16"></div>
      </div>
      <div class="p-6 overflow-y-auto">
        <div class="grid grid-cols-3 sm:grid-cols-4 gap-4">
          {#each avatarIcons as iconUrl, i}
            <button
              on:click={() => chooseAvatar(iconUrl)}
              class="aspect-square rounded-xl border-2 hover:border-purple-400 hover:shadow-lg transition-all duration-200 overflow-hidden group bg-gradient-to-br from-gray-50 to-gray-100 relative"
              class:border-purple-500={profile.image === iconUrl}
              class:shadow-lg={profile.image === iconUrl}
              aria-label="Select avatar {i + 1}"
            >
              <img 
                src={iconUrl} 
                alt="Avatar option {i + 1}" 
                loading="eager"
                decoding="async"
                class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-200"
              />
              {#if profile.image === iconUrl}
                <div class="absolute top-1 right-1">
                  <svg class="w-7 h-7 text-purple-600 bg-white rounded-full p-0.5 shadow-md" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
                  </svg>
                </div>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  @keyframes slide-down {
    from {
      transform: translateY(-100%);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }

  .animate-slide-down {
    animation: slide-down 0.3s ease-out;
  }
</style>