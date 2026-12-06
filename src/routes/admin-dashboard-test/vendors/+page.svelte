<!-- src/routes/admin-dashboard-test/vendors/+page.svelte -->
<script lang="ts">
  import VendorManagement from '$features/adminDashboard/components/VendorManagement.svelte';
</script>

<svelte:head>
  <title>City Services - Vendor Management / Admin Test</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <!-- Test Environment Banner -->
    <div class="mb-6 bg-emerald-50 border border-emerald-200 rounded-lg p-4">
      <div class="flex items-center gap-2">
        <svg class="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
        <span class="text-emerald-800 font-medium">Test Environment - Vendor Management</span>
      </div>
      <p class="text-emerald-700 text-sm mt-1">You are in the test version with F&B vendor management and menu integration features available.</p>
    </div>
    
    <VendorManagement />
  </div>
</div>