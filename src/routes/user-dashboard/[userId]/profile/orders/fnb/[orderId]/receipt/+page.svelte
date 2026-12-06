<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { doc, getDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  
  let loading = true;
  let error: string | null = null;
  let order: any = null;
  let userId = '';
  let orderId = '';
  let isDownloading = false;
  let isPrinting = false;
  
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userId = pathParts[2];
      }
    }
    orderId = $page.params.orderId;
  }
  
  onMount(async () => {
    try {
      if (!orderId) {
        error = 'No order ID provided';
        loading = false;
        return;
      }
      
      const orderDoc = await getDoc(doc(db, 'fnbpayment', orderId));
      
      if (!orderDoc.exists()) {
        error = 'Receipt not found';
        loading = false;
        return;
      }
      
      order = {
        id: orderDoc.id,
        ...orderDoc.data()
      };
      
    } catch (err) {
      console.error('Error loading receipt:', err);
      error = err instanceof Error ? err.message : 'Failed to load receipt';
    } finally {
      loading = false;
    }
  });
  
  function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  
  async function downloadReceipt() {
    if (isDownloading) return;
    isDownloading = true;
    
    try {
      const html2pdf = (await import('html2pdf.js')).default;
      const options = {
        margin: 0.5,
        filename: `fnb-receipt-${order.billplzId || order.paymentReference || order.id}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
      };
      
      const element = document.getElementById('receipt-content');
      if (element) {
        await html2pdf().set(options).from(element).save();
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      isDownloading = false;
    }
  }
  
  function printReceipt() {
    if (isPrinting) return;
    isPrinting = true;
    
    window.print();
    
    // Reset after a brief delay
    setTimeout(() => {
      isPrinting = false;
    }, 1000);
  }
</script>

<svelte:head>
  <title>City Services - F&B Receipt</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes">
</svelte:head>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6 print:hidden">
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div class="flex items-center">
        <button 
          on:click={() => goto(`/user-dashboard/${userId}/profile/orders/fnb`)}
          class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Back to My Orders"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 class="text-xl font-bold text-gray-900 ml-1">Receipt</h1>
      </div>
      
      <div class="flex gap-2">
        <button
          on:click={downloadReceipt}
          disabled={isDownloading}
          class="px-3 sm:px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-xs sm:text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {#if isDownloading}
            <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          {/if}
          <span class="hidden sm:inline">Download PDF</span>
          <span class="sm:hidden">PDF</span>
        </button>
        <button
          on:click={printReceipt}
          disabled={isPrinting}
          class="px-3 sm:px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-xs sm:text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {#if isPrinting}
            <div class="w-4 h-4 border-2 border-gray-700 border-t-transparent rounded-full animate-spin"></div>
          {/if}
          Print
        </button>
      </div>
    </div>
  </div>

  {#if loading}
    <div class="flex justify-center items-center h-96">
      <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-500"></div>
    </div>
  {:else if error}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="max-w-2xl mx-auto text-center">
      <p class="text-red-500 mb-4">{error}</p>
      <button 
        on:click={() => goto(`/user-dashboard/${userId}/profile/orders/fnb`)}
        class="px-4 py-2 bg-green-600 text-white rounded-lg"
      >
        Back to Orders
      </button>
    </div>
    </div>
  {:else if order}
    <main class="px-4 sm:px-6 lg:px-12 xl:px-16 py-4 sm:py-8">
    <div class="max-w-4xl mx-auto">
      <div id="receipt-content" class="bg-white rounded-lg sm:rounded-xl shadow-lg p-4 sm:p-6 md:p-8 border border-gray-200">
        <!-- Receipt Header -->
        <div class="text-center mb-6 sm:mb-8 pb-4 sm:pb-6 border-b-2 border-gray-200">
          <h1 class="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">F&B Receipt</h1>
          <p class="text-sm sm:text-base text-gray-600">Thank you for your purchase!</p>
        </div>

        <!-- Order Information -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-6 sm:mb-8">
          <div class="bg-gray-50 rounded-lg p-4">
            <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-2">Receipt Details</h3>
            <p class="text-sm sm:text-base text-gray-900 font-medium break-words">
              Order ID: {order.paymentMethod === 'cash' ? order.paymentReference?.slice(0, 8) : order.billplzId?.slice(0, 8)}
            </p>
            <p class="text-xs sm:text-sm text-gray-600 mt-1">Date: {formatDate(order.createdAt)}</p>
            <p class="text-xs sm:text-sm text-gray-600 mt-1">
              Status: <span class="text-green-600 font-medium">
                {order.status ? (order.status.charAt(0).toUpperCase() + order.status.slice(1)) : 'N/A'}
              </span>
            </p>
          </div>
          
          <div class="bg-gray-50 rounded-lg p-4">
            <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-2">Customer Details</h3>
            <p class="text-sm sm:text-base text-gray-900 font-medium break-words">{order.name}</p>
            <p class="text-xs sm:text-sm text-gray-600 mt-1 break-all">{order.email}</p>
          </div>
        </div>

        <!-- Vendor Information -->
        <div class="mb-6 sm:mb-8">
          <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-3">Vendor</h3>
          <div class="bg-gray-50 rounded-lg p-4">
            <h4 class="text-lg sm:text-xl font-bold text-gray-900 mb-1 break-words">{order.vendorName}</h4>
            {#if order.description}
              <p class="text-sm sm:text-base text-gray-600 break-words">{order.description}</p>
            {/if}
          </div>
        </div>

        <!-- Items Details -->
        <div class="mb-6 sm:mb-8">
          <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-3">Items Ordered</h3>
          
          <!-- Mobile View (Cards) -->
          <div class="block sm:hidden space-y-3">
            {#each order.items as item}
              <div class="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <div class="flex justify-between items-start mb-2">
                  <h4 class="font-medium text-gray-900 flex-1 pr-2 break-words">{item.name}</h4>
                  <span class="bg-gray-200 text-gray-700 px-2 py-1 rounded text-xs font-medium whitespace-nowrap">
                    x{item.quantity}
                  </span>
                </div>
                {#if item.customerNote}
                  <p class="text-xs text-gray-600 italic mb-2 break-words">Note: {item.customerNote}</p>
                {/if}
                <div class="flex justify-between items-center text-sm">
                  <span class="text-gray-600">Unit Price:</span>
                  <span class="text-gray-900 font-medium">RM {(item.price || 0).toFixed(2)}</span>
                </div>
                <div class="flex justify-between items-center text-sm mt-2 pt-2 border-t border-gray-200">
                  <span class="text-gray-700 font-medium">Subtotal:</span>
                  <span class="text-gray-900 font-semibold">
                    RM {((item.price || 0) * item.quantity).toFixed(2)}
                  </span>
                </div>
              </div>
            {/each}
          </div>
          
          <!-- Desktop View (Table) -->
          <div class="hidden sm:block bg-gray-50 rounded-lg overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full min-w-full">
                <thead class="bg-gray-100">
                  <tr>
                    <th class="text-left px-4 py-3 text-sm font-semibold text-gray-700">Item</th>
                    <th class="text-center px-4 py-3 text-sm font-semibold text-gray-700">Quantity</th>
                    <th class="text-right px-4 py-3 text-sm font-semibold text-gray-700">Price</th>
                    <th class="text-right px-4 py-3 text-sm font-semibold text-gray-700">Total</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  {#each order.items as item}
                    <tr>
                      <td class="px-4 py-3 text-gray-900">
                        {item.name}
                        {#if item.customerNote}
                          <p class="text-xs text-gray-600 italic mt-1">Note: {item.customerNote}</p>
                        {/if}
                      </td>
                      <td class="px-4 py-3 text-center text-gray-700">{item.quantity}</td>
                      <td class="px-4 py-3 text-right text-gray-700">RM {(item.price || 0).toFixed(2)}</td>
                      <td class="px-4 py-3 text-right text-gray-900 font-medium">
                        RM {((item.price || 0) * item.quantity).toFixed(2)}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Payment Information -->
        <div class="mb-6 sm:mb-8 bg-gray-50 rounded-lg p-4">
          <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-3">Payment Details</h3>
          <div class="space-y-2 text-sm">
            <div class="flex justify-between">
              <span class="text-gray-600">Payment Method:</span>
              <span class="text-gray-900 font-medium capitalize">{order.paymentMethod || 'Online'}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-600">Transaction ID:</span>
              <span class="text-gray-900 font-mono text-xs">
                {order.paymentMethod === 'cash' ? order.paymentReference : order.billplzId || 'N/A'}
              </span>
            </div>
          </div>
        </div>

        <!-- Total Amount -->
        <div class="border-t-2 border-gray-200 pt-4 sm:pt-6">
          <div class="flex justify-between items-center mb-6 sm:mb-8 bg-green-50 rounded-lg p-4">
            <span class="text-lg sm:text-xl font-bold text-gray-900">Total Amount</span>
            <span class="text-2xl sm:text-3xl font-bold text-green-600">RM {(order.amount || 0).toFixed(2)}</span>
          </div>
        </div>

        <!-- Footer -->
        <div class="border-t border-gray-200 pt-4 sm:pt-6 mt-4 sm:mt-6 text-center text-xs sm:text-sm text-gray-500">
          <p class="mb-2">This is a computer-generated receipt and does not require a signature.</p>
          <p>For any queries, please contact the vendor or our support team.</p>
        </div>
      </div>

      <!-- Action Buttons (Outside receipt content for visibility) -->
      <div class="mt-6 print:hidden">
        <button
          on:click={() => goto(`/user-dashboard/${userId}/profile/orders/fnb`)}
          class="w-full py-3 px-6 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-center flex items-center justify-center gap-2 transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Back to My Orders
        </button>
      </div>
    </div>
    </main>
  {/if}
</div>

<style>
  @media print {
    :global(.print\:hidden) {
      display: none;
    }
    
    :global(body) {
      background: white;
    }
    
    #receipt-content {
      box-shadow: none;
      border: none;
      padding: 1rem;
    }
    
    /* Show table on print, hide mobile cards */
    .sm\:block {
      display: block !important;
    }
    
    .sm\:hidden {
      display: none !important;
    }
  }
  
  /* Ensure proper text wrapping on small screens */
  @media (max-width: 640px) {
    #receipt-content {
      overflow-wrap: break-word;
      word-wrap: break-word;
      word-break: break-word;
    }
  }
</style>
