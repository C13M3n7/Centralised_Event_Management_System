<!-- Test Environment Layout - Matches Original Vendor Dashboard UI Exactly -->

<script lang="ts">
  import type { Vendor } from '$features/shared/types/vendor';
  
  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
    user: any;
  };

  // Inject test environment warning into all pages
  $: console.log('🧪 TEST ENVIRONMENT ACTIVE - Vendor Dashboard Testing Mode');
</script>

<!-- Test Environment Banner (Minimized) -->
<div class="bg-yellow-500 text-white px-4 py-1 text-center text-xs font-medium border-b-2 border-yellow-600">
  ⚠️ TEST MODE: F&B Integration Testing - Vendor ID: {data.vendorData.id}
</div>

<!-- Pass through to original layout system -->
<slot {data} />