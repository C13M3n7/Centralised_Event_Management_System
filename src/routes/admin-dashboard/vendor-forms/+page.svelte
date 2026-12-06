<!-- src/routes/admin-dashboard/vendor-forms/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import VendorFormBuilder from '$features/adminDashboard/components/VendorFormBuilder.svelte';

  let eventId = '';

  onMount(() => {
    const urlParams = new URLSearchParams(window.location.search);
    eventId = urlParams.get('eventId') || '';
  });
</script>

<svelte:head>
  <title>City Services - Vendor Forms</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <!-- Header -->
    <div class="flex justify-between items-center mb-8">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">Vendor Registration Forms</h1>
        <p class="text-gray-600 mt-1">Create and manage vendor application forms for events</p>
      </div>
      <a 
        href="/admin-dashboard/vendors" 
        class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
      >
        📊 Full Vendor Management
      </a>
    </div>

    <!-- Form Builder -->
    <div class="bg-white rounded-xl shadow-sm border border-gray-200">
      <div class="p-6">
        <VendorFormBuilder
          eventId={eventId}
          showEventSelector={true}
          compactMode={false}
        />
      </div>
    </div>
  </div>
</div>