<!-- src/routes/cart/+page.svelte -->
<script lang="ts">
  import CartSummaryModal from '$features/fnb/components/CartSummaryModal - Copy.svelte';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
    
  let showModal = true;
  let tableId = '';
  let tableCode = '';

  // Get tableCode from query params
  let tableCodeParam = '';
  $page.url.searchParams.forEach((value, key) => {
    if (key === 'tableCode') tableCodeParam = value;
  });

  onMount(async () => {
    // Fetch table info if tableCode is provided
    if (tableCodeParam) {
      const tableInfo = await getTableInfoByCode(tableCodeParam);
      if (tableInfo) {
        tableId = tableInfo.tableId;
        tableCode = tableInfo.tableCode;
      }
    }
  });

  function closeModal() {
    history.back(); // Use browser back navigation for iOS-style behavior
  }
</script>
  
  <div class="min-h-screen bg-gray-50">
    <CartSummaryModal 
      isOpen={showModal} 
      onClose={closeModal} 
      vendorId="yourVendorIdHere"
      {tableId}
    />
  </div>