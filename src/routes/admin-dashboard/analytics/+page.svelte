<!-- Admin Analytics Page -->
<script>
  import Analytics from '$features/adminDashboard/components/Analytics.svelte';
</script>

<svelte:head>
  <title>City Services - Analytics</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Header -->
    <div class>
      <h1 class="text-3xl font-bold text-gray-900">Admin Analytics</h1>
      <p class="text-gray-600 mt-1">Monitor platform performance, user engagement, and key metrics</p>
    </div>

    <!-- Analytics Component -->
    <Analytics />
  </div>
</div>
  