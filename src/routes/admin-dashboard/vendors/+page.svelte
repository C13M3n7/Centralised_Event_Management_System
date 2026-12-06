<!-- src/routes/admin-dashboard/vendors/+page.svelte -->
<script lang="ts">
  import VendorManagement from '$features/adminDashboard/components/VendorManagement.svelte';
</script>

<svelte:head>
  <title>City Services - Vendor Management</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <VendorManagement />
  </div>
</div>