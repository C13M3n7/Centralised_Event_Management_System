<!-- src/features/adminDashboard/components/EventVendorManager.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { vendorFormBuilderService } from '../services/vendorFormService';
  import { toast } from 'svelte-sonner';
  import type { VendorApplication } from '../types/vendorForm';

  export let eventId: string;

  let approvedVendors: VendorApplication[] = [];
  let loading = true;
  let selectedVendors: string[] = [];
  let showVendorDetails: string | null = null;

  onMount(async () => {
    await loadApprovedVendors();
  });

  async function loadApprovedVendors() {
    if (!eventId) return;
    
    loading = true;
    try {
      // Get all applications for this event
      const allApplications = await vendorFormBuilderService.getApplicationsByEvent(eventId);
      
      // Filter to only approved vendors
      approvedVendors = allApplications.filter(app => app.status === 'approved');
      
      console.log(`📊 Loaded ${approvedVendors.length} approved vendors for event ${eventId}`);
    } catch (error) {
      console.error('Error loading approved vendors:', error);
      toast.error('Failed to load approved vendors');
    } finally {
      loading = false;
    }
  }

  function toggleVendorSelection(vendorId: string) {
    if (selectedVendors.includes(vendorId)) {
      selectedVendors = selectedVendors.filter(id => id !== vendorId);
    } else {
      selectedVendors = [...selectedVendors, vendorId];
    }
  }

  function selectAllVendors() {
    selectedVendors = approvedVendors.map(vendor => vendor.id);
  }

  function clearVendorSelection() {
    selectedVendors = [];
  }

  function toggleVendorDetails(vendorId: string) {
    showVendorDetails = showVendorDetails === vendorId ? null : vendorId;
  }

  async function handleVendorStatusUpdate(applicationId: string, newStatus: 'approved' | 'rejected', notes?: string) {
    try {
      const result = await vendorFormBuilderService.updateApplicationStatus(applicationId, newStatus, notes);
      if (result.success) {
        toast.success(`Vendor ${newStatus} successfully`);
        await loadApprovedVendors(); // Reload to reflect changes
      } else {
        toast.error('Failed to update vendor status');
      }
    } catch (error) {
      console.error('Error updating vendor status:', error);
      toast.error('Error updating vendor status');
    }
  }

  function formatDate(date: any): string {
    if (!date) return 'N/A';
    
    try {
      // Handle Firestore Timestamp
      if (date.seconds) {
        return new Date(date.seconds * 1000).toLocaleDateString();
      }
      // Handle regular Date or string
      return new Date(date).toLocaleDateString();
    } catch (error) {
      return 'Invalid Date';
    }
  }

  // Reactive statement to update when eventId changes
  $: if (eventId) {
    loadApprovedVendors();
  }
</script>

<div class="space-y-6">
  {#if loading}
    <div class="bg-white rounded-lg shadow p-8">
      <div class="flex items-center justify-center">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span class="ml-3 text-gray-600 font-medium">Loading approved vendors...</span>
      </div>
    </div>
  
  {:else if approvedVendors.length === 0}
    <!-- No Approved Vendors -->
    <div class="bg-white rounded-lg shadow p-12 text-center">
      <svg class="mx-auto h-16 w-16 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
      <h3 class="mt-4 text-xl font-medium text-gray-900">No Approved Vendors</h3>
      <p class="mt-2 text-gray-500">No vendors have been approved for this event yet.</p>
      <div class="mt-6">
        <button 
          on:click={() => window.location.href = '/admin-dashboard/vendors'}
          class="inline-flex items-center px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Review Vendor Applications
        </button>
      </div>
    </div>

  {:else}
    <!-- Approved Vendors List -->
    <div class="space-y-4">
      <!-- Header with Actions -->
      <div class="bg-white rounded-lg shadow p-6">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
          <div>
            <h3 class="text-lg font-semibold text-gray-900">Approved Event Vendors</h3>
            <p class="text-sm text-gray-600 mt-1">{approvedVendors.length} vendor{approvedVendors.length === 1 ? '' : 's'} approved for this event</p>
          </div>
          
          <div class="flex items-center space-x-4">
            {#if selectedVendors.length > 0}
              <div class="flex space-x-2">
                <button
                  on:click={clearVendorSelection}
                  class="px-3 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors text-sm"
                >
                  Clear Selection ({selectedVendors.length})
                </button>
              </div>
            {:else if approvedVendors.length > 0}
              <button
                on:click={selectAllVendors}
                class="text-sm text-blue-600 hover:text-blue-800 transition-colors"
              >
                Select All
              </button>
            {/if}
          </div>
        </div>
      </div>

      <!-- Vendors Grid -->
      <div class="space-y-4">
        {#each approvedVendors as vendor}
          <div class="bg-white rounded-lg shadow hover:shadow-md transition-shadow overflow-hidden">
            <!-- Main Vendor Row -->
            <div class="p-6">
              <div class="flex items-center">
                <!-- Checkbox -->
                <div class="flex items-center mr-4">
                  <input
                    type="checkbox"
                    checked={selectedVendors.includes(vendor.id)}
                    on:change={() => toggleVendorSelection(vendor.id)}
                    class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </div>

                <!-- Vendor Info Grid -->
                <div class="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                  <!-- Business Details -->
                  <div class="space-y-1">
                    <div class="flex items-center space-x-2">
                      <div class="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                        <svg class="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z"/>
                        </svg>
                      </div>
                      <h4 class="font-medium text-gray-900 text-sm">
                        {vendor.vendorData?.boothSignageName || vendor.vendorData?.companyNameAndRegNumber || vendor.vendorData?.businessName || 'Unknown Business'}
                      </h4>
                    </div>
                    <p class="text-xs text-gray-600">📧 {vendor.vendorData?.email || 'No email'}</p>
                    <p class="text-xs text-gray-600">📱 {vendor.vendorData?.phone || 'No phone'}</p>
                  </div>

                  <!-- Business Type & Contact -->
                  <div class="space-y-1">
                    <p class="text-sm font-medium text-gray-900">{vendor.vendorData?.businessType || 'Not specified'}</p>
                    <p class="text-xs text-gray-600">👤 {vendor.vendorData?.contactPerson || 'Not provided'}</p>
                    {#if vendor.vendorData?.website}
                      <p class="text-xs">
                        <a href={vendor.vendorData.website} target="_blank" class="text-blue-600 hover:underline">
                          🌐 Website
                        </a>
                      </p>
                    {/if}
                  </div>

                  <!-- Application Info -->
                  <div class="space-y-1">
                    <div class="flex items-center space-x-2">
                      <span class="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800 border border-green-200">
                        ✅ Approved
                      </span>
                    </div>
                    <p class="text-xs text-gray-500">
                      Applied: {formatDate(vendor.submittedAt)}
                    </p>
                    {#if vendor.reviewedAt}
                      <p class="text-xs text-gray-500">
                        Approved: {formatDate(vendor.reviewedAt)}
                      </p>
                    {/if}
                  </div>

                  <!-- Actions -->
                  <div class="flex justify-end space-x-2">
                    <button
                      on:click={() => toggleVendorDetails(vendor.id)}
                      class="px-3 py-1 bg-blue-100 text-blue-700 text-xs rounded-md hover:bg-blue-200 transition-colors font-medium"
                    >
                      {showVendorDetails === vendor.id ? '🔼 Hide' : '👁️ Details'}
                    </button>
                    <button
                      on:click={() => handleVendorStatusUpdate(vendor.id, 'rejected', 'Status revoked by admin')}
                      class="px-3 py-1 bg-red-100 text-red-700 text-xs rounded-md hover:bg-red-200 transition-colors font-medium"
                      title="Revoke approval"
                    >
                      🚫 Revoke
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Expanded Details -->
            {#if showVendorDetails === vendor.id}
              <div class="px-6 pb-6 bg-gray-50 border-t border-gray-200">
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
                  <!-- Complete Contact Information -->
                  <div class="space-y-3">
                    <h5 class="font-medium text-gray-900 text-sm border-b border-gray-300 pb-1">📞 Contact Information</h5>
                    <div class="space-y-2 text-xs">
                      <p><span class="font-medium">Email:</span> {vendor.vendorData?.email || 'Not provided'}</p>
                      <p><span class="font-medium">Phone:</span> {vendor.vendorData?.phone || 'Not provided'}</p>
                      <p><span class="font-medium">Contact Person:</span> {vendor.vendorData?.contactPerson || 'Not provided'}</p>
                      {#if vendor.vendorData?.website}
                        <p><span class="font-medium">Website:</span> 
                          <a href={vendor.vendorData.website} target="_blank" class="text-blue-600 hover:underline ml-1">
                            {vendor.vendorData.website}
                          </a>
                        </p>
                      {/if}
                    </div>
                  </div>

                  <!-- Business Details -->
                  <div class="space-y-3">
                    <h5 class="font-medium text-gray-900 text-sm border-b border-gray-300 pb-1">🏢 Business Details</h5>
                    <div class="space-y-2 text-xs">
                      <p><span class="font-medium">Type:</span> {vendor.vendorData?.businessType || 'Not specified'}</p>
                      <p><span class="font-medium">Description:</span></p>
                      <p class="text-gray-600 bg-white p-2 rounded border text-xs">
                        {vendor.vendorData?.description || 'No description provided'}
                      </p>
                    </div>
                  </div>

                  <!-- Application Timeline -->
                  <div class="space-y-3">
                    <h5 class="font-medium text-gray-900 text-sm border-b border-gray-300 pb-1">⏱️ Application Timeline</h5>
                    <div class="space-y-2 text-xs">
                      <p><span class="font-medium">Application ID:</span> {vendor.id}</p>
                      <p><span class="font-medium">Submitted:</span> {formatDate(vendor.submittedAt)}</p>
                      <p><span class="font-medium">Status:</span> 
                        <span class="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium">Approved</span>
                      </p>
                      {#if vendor.reviewedAt}
                        <p><span class="font-medium">Approved On:</span> {formatDate(vendor.reviewedAt)}</p>
                      {/if}
                      {#if vendor.reviewedBy}
                        <p><span class="font-medium">Approved By:</span> {vendor.reviewedBy}</p>
                      {/if}
                      {#if vendor.notes}
                        <p><span class="font-medium">Notes:</span></p>
                        <p class="text-gray-600 bg-white p-2 rounded border text-xs">{vendor.notes}</p>
                      {/if}
                    </div>
                  </div>
                </div>


              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  /* Custom scrollbar for better UX */
  :global(.overflow-y-auto::-webkit-scrollbar) {
    width: 6px;
  }
  
  :global(.overflow-y-auto::-webkit-scrollbar-track) {
    background: #f1f1f1;
    border-radius: 3px;
  }
  
  :global(.overflow-y-auto::-webkit-scrollbar-thumb) {
    background: #c1c1c1;
    border-radius: 3px;
  }
  
  :global(.overflow-y-auto::-webkit-scrollbar-thumb:hover) {
    background: #a8a8a8;
  }
</style>