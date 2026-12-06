<!-- src\routes\admin-dashboard\events\+page.svelte -->
<script>
  import EventManager from '$features/adminDashboard/components/EventManager.svelte';
  
  // No need for local state management here anymore
  // Firestore will handle the state via the EventManager's onSnapshot
</script>

<svelte:head>
  <title>City Services - Event Management</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Header -->
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Event Management</h1>
      <p class="text-gray-600 mt-1">Create, manage, and monitor events across the platform</p>
    </div>

    <!-- Event Manager Component -->
    <EventManager />
  </div>
</div>