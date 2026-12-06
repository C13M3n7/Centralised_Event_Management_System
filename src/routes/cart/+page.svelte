<!-- src/routes/cart/+page.svelte -->
<svelte:head>
  <title>City Services - Cart</title>
</svelte:head>

<script lang="ts">
  import CartSummaryModal from '$features/fnb/components/CartSummaryModal.svelte';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
    
  let showModal = true;
  let tableId = '';
  let tableCode = '';
  let isClosing = false;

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
    isClosing = true;
    history.back(); // Use browser back navigation for iOS-style behavior
    // Reset after navigation
    setTimeout(() => isClosing = false, 300);
  }
</script>
  
  <div class="min-h-screen bg-gray-50">
    <CartSummaryModal 
      isOpen={showModal} 
      onClose={closeModal} 
      vendorId="yourVendorIdHere"
      {tableId}
      isClosing={isClosing}
    />
  </div>