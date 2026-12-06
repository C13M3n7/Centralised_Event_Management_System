<!-- src\features\adminDashboard\components\VendorManager.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { db, collection } from '$lib/firebase';
  import { getDocs, query, where, doc, updateDoc } from 'firebase/firestore';
  import { showNotification } from '$lib/stores/notification';
  
  // Define vendor status constants locally
  const VENDOR_STATUS = {
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    SUSPENDED: 'suspended'
  };

  // Local function implementations
  async function getVendorsByStatus(status: string) {
    const vendorsRef = collection(db, 'vendors');
    const q = query(vendorsRef, where('status', '==', status));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  async function updateVendorStatus(vendorId: string, status: string) {
    const vendorRef = doc(db, 'vendors', vendorId);
    await updateDoc(vendorRef, { status });
  }
    
  let vendors: any[] = [];
  let isLoading = true;
  
  let filterStatus = 'pending';

  onMount(async () => {
    await loadVendors();
  });

  async function loadVendors() {
    isLoading = true;
    isLoading = true;
    try {
      vendors = await getVendorsByStatus(filterStatus);
    } catch (error) {
      console.error('Error loading vendors:', error);
      showNotification.error('Error loading vendors. Please try again.');
    } finally {
      isLoading = false;
    }
  }

  async function handleStatusUpdate(vendorId: string, status: string) {
    try {
      await updateVendorStatus(vendorId, status);
      
      showNotification.success(`Vendor ${status} successfully`);
      
      await loadVendors(); // Reload vendors to reflect changes
    } catch (error) {
      console.error('Error updating vendor status:', error);
      showNotification.error('Error updating vendor status. Please try again.');
    }
  }

  $: filterStatus, loadVendors();
</script>

<div class="space-y-6">
  <div class="flex justify-between items-center">
    <h2 class="text-2xl font-bold text-gray-800">Vendor Management</h2>
    <div>
      <label for="status-filter" class="sr-only">Filter by status</label>
      <select
        id="status-filter"
        bind:value={filterStatus}
        class="px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
      >
        <option value="pending">Pending Approval</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
        <option value="all">All Vendors</option>
      </select>
    </div>
  </div>

  {#if isLoading}
    <div class="flex justify-center items-center py-12">
      <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
    </div>
  {:else if vendors.length === 0}
    <div class="text-center py-12 bg-gray-50 rounded-lg">
      <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <h3 class="mt-4 text-lg font-medium text-gray-900">No vendors found</h3>
      <p class="mt-2 text-sm text-gray-500">
        {filterStatus === 'pending' 
          ? 'No vendors are waiting for approval' 
          : `No vendors with status: ${filterStatus}`}
      </p>
    </div>
  {:else}
    <div class="grid gap-4">
      {#each vendors as vendor}
        <div class="bg-white rounded-lg shadow-md p-6 border-l-4 {vendor.status === 'approved' ? 'border-green-500' : vendor.status === 'rejected' ? 'border-red-500' : 'border-yellow-500'}">
          <div class="flex justify-between items-start">
            <div class="flex-1">
              <h3 class="text-lg font-semibold text-gray-900">{vendor.businessName}</h3>
              <p class="text-sm text-gray-600">{vendor.contactName} • {vendor.email} • {vendor.phone}</p>
              
              {#if vendor.boothType}
                <p class="text-sm text-gray-600 mt-1"><strong>Booth:</strong> {vendor.boothType}</p>
              {/if}
              
              {#if vendor.productCategory}
                <p class="text-sm text-gray-600"><strong>Category:</strong> {vendor.productCategory}</p>
              {/if}
              
              {#if vendor.productsDescription}
                <p class="text-sm text-gray-700 mt-2"><strong>Products:</strong> {vendor.productsDescription}</p>
              {/if}
              
              {#if vendor.electricalAppliances}
                <p class="text-sm text-gray-600 mt-2"><strong>Electrical Appliances:</strong> {vendor.electricalAppliances}</p>
              {/if}
              
              <p class="text-xs text-gray-500 mt-2">Applied on: {new Date(vendor.createdAt).toLocaleDateString()}</p>
            </div>
            
            <div class="flex flex-col items-end ml-4">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium {vendor.status === 'approved' ? 'bg-green-100 text-green-800' : vendor.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}">
                {vendor.status}
              </span>
              
              {#if vendor.status === 'pending'}
                <div class="mt-3 flex space-x-2">
                  <button 
                    on:click={() => handleStatusUpdate(vendor.id, VENDOR_STATUS.APPROVED)}
                    class="px-3 py-1 bg-green-600 text-white text-sm rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    Approve
                  </button>
                  <button 
                    on:click={() => handleStatusUpdate(vendor.id, VENDOR_STATUS.REJECTED)}
                    class="px-3 py-1 bg-red-600 text-white text-sm rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    Reject
                  </button>
                </div>
              {:else}
                <div class="mt-3">
                  <button 
                    on:click={() => handleStatusUpdate(vendor.id, VENDOR_STATUS.PENDING)}
                    class="px-3 py-1 bg-gray-600 text-white text-sm rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
                  >
                    Set to Pending
                  </button>
                </div>
              {/if}
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>