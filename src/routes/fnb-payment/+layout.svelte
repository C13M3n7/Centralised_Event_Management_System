<script>
  // Hide the main header for all fnb-payment routes
  import { page } from '$app/stores';
  
  // This layout applies to all routes under /fnb-payment
  // It removes the global header and provides a clean layout
</script>

<!-- No header - just render the page content -->
<main class="min-h-screen">
  <slot />
</main>

<style>
  /* Ensure no global header styles interfere */
  :global(body) {
    padding-top: 0 !important;
  }
</style>