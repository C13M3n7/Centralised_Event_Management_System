<!-- src\routes\admin-dashboard-test\events\+page.svelte -->
<script>
  import TestEventManager from '$features/adminDashboard/components/TestEventManager.svelte';
  
  // Use TestEventManager which provides consistent dummy data for testing
  // This avoids Firebase dependency and provides predictable test results
</script>

<svelte:head>
  <title>City Services - Event Management / Admin Test</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <!-- Page Header -->
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Event Management</h1>
      <p class="mt-2 text-gray-600">Create, manage, and monitor events</p>
    </div>
    
    <!-- Test Event Manager Component with Dummy Data -->
    <TestEventManager />
  </div>
</div>