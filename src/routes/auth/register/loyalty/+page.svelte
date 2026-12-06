<!-- Loyalty Registration -->
<script lang="ts">
  import RegisterLoyalty from '$features/authentication/components/RegisterLoyalty.svelte';
  import { goto } from '$app/navigation';
  
  // Provide setSelectedType function for the component (goes back to register page)
  const setSelectedType = (type: null) => {
    goto('/auth/register');
  };
</script>

<RegisterLoyalty {setSelectedType} />