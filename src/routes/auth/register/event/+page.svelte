<!-- Event Registration -->
<script lang="ts">
  import RegisterEvent from '$features/authentication/components/RegisterEvent.svelte';
  import { goto } from '$app/navigation';
  
  // Provide setSelectedType function for the component (goes back to register page)
  const setSelectedType = (type: null) => {
    goto('/auth/register');
  };
</script>

<RegisterEvent {setSelectedType} />