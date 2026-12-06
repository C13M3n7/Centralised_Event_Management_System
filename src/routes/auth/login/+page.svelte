<script lang="ts">
  import Login from '$features/authentication/components/Login.svelte';
  import { page } from '$app/stores';
  
  // Get all possible redirect param names
  let redirectTo = $page.url.searchParams.get('redirect') || 
                  $page.url.searchParams.get('redirectTo') || 
                  $page.url.searchParams.get('from');
  let eventId = $page.url.searchParams.get('eventId');
</script>

<svelte:head>
  <title>City Services - Login</title>
</svelte:head>

<Login {redirectTo} {eventId} />