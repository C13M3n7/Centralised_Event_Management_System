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
  let ticketId = '';
  let isDownloading = false;
  let isPrinting = false;
  let isBackNavigating = false;
  
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userId = pathParts[2];
      }
    }
    ticketId = $page.params.ticketId;
  }
  
  onMount(async () => {
    try {
      if (!ticketId) {
        error = 'No ticket ID provided';
        loading = false;
        return;
      }
      
      const paymentDoc = await getDoc(doc(db, 'payments', ticketId));
      
      if (!paymentDoc.exists()) {
        error = 'Receipt not found';
        loading = false;
        return;
      }
      
      order = {
        id: paymentDoc.id,
        ...paymentDoc.data()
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
        filename: `receipt-${order.billplzId || order.id}.pdf`,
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
  <title>City Services - Ticket Receipt</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=yes">
</svelte:head>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6 print:hidden">
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div class="flex items-center">
        <button 
          on:click={async () => {
            try {
              isBackNavigating = true;
              await goto(`/user-dashboard/${userId}/profile/orders/tickets`);
            } finally {
              isBackNavigating = false;
            }
          }}
          disabled={isBackNavigating}
          class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Back to My Tickets"
        >
          {#if isBackNavigating}
            <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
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
        on:click={async () => {
          try {
            isBackNavigating = true;
            await goto(`/user-dashboard/${userId}/profile/orders/tickets`);
          } finally {
            isBackNavigating = false;
          }
        }}
        disabled={isBackNavigating}
        class="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
      >
        {#if isBackNavigating}
          <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {/if}
        Back to Tickets
      </button>
    </div>
    </div>
  {:else if order}
    <main class="px-4 sm:px-6 lg:px-12 xl:px-16 py-4 sm:py-8">
    <div class="max-w-4xl mx-auto">
      <div id="receipt-content" class="bg-white rounded-lg sm:rounded-xl shadow-lg p-4 sm:p-6 md:p-8 border border-gray-200">
        <!-- Receipt Header -->
        <div class="text-center mb-6 sm:mb-8 pb-4 sm:pb-6 border-b-2 border-gray-200">
          <h1 class="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">Payment Receipt</h1>
          <p class="text-sm sm:text-base text-gray-600">Thank you for your purchase!</p>
        </div>

        <!-- Order Information -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-6 sm:mb-8">
          <div class="bg-gray-50 rounded-lg p-4">
            <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-2">Receipt Details</h3>
            <p class="text-sm sm:text-base text-gray-900 font-medium break-words">Order ID: {order.billplzId || order.id}</p>
            <p class="text-xs sm:text-sm text-gray-600 mt-1">Date: {formatDate(order.createdAt)}</p>
            <p class="text-xs sm:text-sm text-gray-600 mt-1">Status: <span class="text-green-600 font-medium">{order.status ? (order.status.charAt(0).toUpperCase() + order.status.slice(1)) : 'N/A'}</span></p>
          </div>
          
          <div class="bg-gray-50 rounded-lg p-4">
            <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-2">Customer Details</h3>
            <p class="text-sm sm:text-base text-gray-900 font-medium break-words">{order.name}</p>
            <p class="text-xs sm:text-sm text-gray-600 mt-1 break-all">{order.email}</p>
          </div>
        </div>

        <!-- Event Information -->
        <div class="mb-6 sm:mb-8">
          <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-3">Event</h3>
          <div class="bg-gray-50 rounded-lg p-4">
            <h4 class="text-lg sm:text-xl font-bold text-gray-900 mb-1 break-words">{order.event}</h4>
            {#if order.description}
              <p class="text-sm sm:text-base text-gray-600 break-words">{order.description}</p>
            {/if}
          </div>
        </div>

        <!-- Ticket Details -->
        <div class="mb-6 sm:mb-8">
          <h3 class="text-xs sm:text-sm font-semibold text-gray-500 uppercase mb-3">Tickets</h3>
          
          <!-- Mobile View (Cards) -->
          <div class="block sm:hidden space-y-3">
            {#each order.ticketDetails as ticket}
              <div class="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <div class="flex justify-between items-start mb-2">
                  <h4 class="font-medium text-gray-900 flex-1 pr-2 break-words">{ticket.name}</h4>
                  <span class="bg-gray-200 text-gray-700 px-2 py-1 rounded text-xs font-medium whitespace-nowrap">
                    x{ticket.quantity}
                  </span>
                </div>
                <div class="flex justify-between items-center text-sm">
                  <span class="text-gray-600">Unit Price:</span>
                  <span class="text-gray-900 font-medium">{ticket.price}</span>
                </div>
                <div class="flex justify-between items-center text-sm mt-2 pt-2 border-t border-gray-200">
                  <span class="text-gray-700 font-medium">Subtotal:</span>
                  <span class="text-gray-900 font-semibold">
                    RM {(parseFloat(ticket.price.replace('RM', '').trim()) * ticket.quantity).toFixed(2)}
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
                    <th class="text-left px-4 py-3 text-sm font-semibold text-gray-700">Ticket Type</th>
                    <th class="text-center px-4 py-3 text-sm font-semibold text-gray-700">Quantity</th>
                    <th class="text-right px-4 py-3 text-sm font-semibold text-gray-700">Price</th>
                    <th class="text-right px-4 py-3 text-sm font-semibold text-gray-700">Total</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  {#each order.ticketDetails as ticket}
                    <tr>
                      <td class="px-4 py-3 text-gray-900">{ticket.name}</td>
                      <td class="px-4 py-3 text-center text-gray-700">{ticket.quantity}</td>
                      <td class="px-4 py-3 text-right text-gray-700">{ticket.price}</td>
                      <td class="px-4 py-3 text-right text-gray-900 font-medium">
                        RM {(parseFloat(ticket.price.replace('RM', '').trim()) * ticket.quantity).toFixed(2)}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Total Amount -->
        <div class="border-t-2 border-gray-200 pt-4 sm:pt-6">
          <div class="flex justify-between items-center mb-6 sm:mb-8 bg-green-50 rounded-lg p-4">
            <span class="text-lg sm:text-xl font-bold text-gray-900">Total Amount</span>
            <span class="text-2xl sm:text-3xl font-bold text-green-600">RM {order.amount.toFixed(2)}</span>
          </div>
        </div>

        <!-- Footer -->
        <div class="border-t border-gray-200 pt-4 sm:pt-6 mt-4 sm:mt-6 text-center text-xs sm:text-sm text-gray-500">
          <p class="mb-2">This is a computer-generated receipt and does not require a signature.</p>
          <p>For any queries, please contact our support team.</p>
        </div>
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
