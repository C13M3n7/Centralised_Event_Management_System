<script lang="ts">
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import UserManager from '$features/adminDashboard/components/UserManager.svelte';
</script>

<svelte:head>
  <title>City Services - User Management</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">


    <UserManager />
  </div>
</div>