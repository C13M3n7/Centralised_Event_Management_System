<!-- src/routes/vendor-dashboard/[vendorId]/+layout.svelte -->

<script lang="ts">
  import type { AppUser } from '$lib/types';
  import type { Vendor } from '$features/shared/types/vendor';
  
  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
    user: AppUser;
  };
</script>

<slot {data} />