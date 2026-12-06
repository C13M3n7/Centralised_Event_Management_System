<script>
  import LoyaltyPointsConfig from '$features/adminDashboard/components/LoyaltyPointsConfig.svelte';
</script>

<svelte:head>
  <title>City Services - Loyalty Points Configuration</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Header -->
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Loyalty Points Management</h1>
      <p class="text-gray-600 mt-1">Configure earning rates, redemption settings, and tier thresholds for the loyalty program</p>
    </div>

    <!-- Main Content -->
    <LoyaltyPointsConfig />
  </div>
</div>