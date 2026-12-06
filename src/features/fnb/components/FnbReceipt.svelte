<!-- F&B Receipt Component -->
<script lang="ts">
  import { onMount } from 'svelte';
  
  export let order: any;
  export let isVisible = false;
  export let onClose: () => void;
  
  let showShareModal = false;
  let shareEmail = '';
  let shareName = '';
  let isSharing = false;
  let shareSuccess = false;
  let receiptElement: HTMLElement;
  let html2canvas: ((element: HTMLElement, options?: any) => Promise<HTMLCanvasElement>) | null = null;
  
  // Dynamically import html2canvas only when needed
  onMount(async () => {
    try {
      const module = await import('html2canvas');
      html2canvas = module.default;
    } catch (error) {
      console.error('Failed to load html2canvas:', error);
      html2canvas = null;
    }
  });
  
  async function handleDownload() {
    if (!receiptElement) {
      console.error('Receipt element not available');
      alert('Receipt element not found. Please try again.');
      return;
    }
    
    if (!html2canvas) {
      console.error('html2canvas not loaded, trying fallback method');
      fallbackDownload();
      return;
    }
    
    try {
      console.log('Starting receipt download...');
      
      // Check if html2canvas is available before using
      if (!html2canvas) {
        throw new Error('html2canvas not loaded');
      }
      
      // Simple approach - use minimal options to avoid CSS parsing issues
      const canvas = await html2canvas(receiptElement, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: false,
        allowTaint: true,
        logging: false,
        foreignObjectRendering: false, // Disable to avoid CSS parsing issues
        width: receiptElement.offsetWidth,
        height: receiptElement.offsetHeight,
        scrollX: 0,
        scrollY: 0,
        windowWidth: receiptElement.offsetWidth,
        windowHeight: receiptElement.offsetHeight
      });
      
      console.log('Canvas created successfully');
      
      // Create download link
      const dataURL = canvas.toDataURL('image/png', 0.9);
      const link = document.createElement('a');
      link.download = `fnb-receipt-${order.id || 'unknown'}.png`;
      link.href = dataURL;
      
      // Trigger download
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      console.log('Download triggered successfully');
      
    } catch (error) {
      console.error('Error generating receipt image:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.log(`Error details: ${errorMessage}`);
      
      // If it's specifically the oklch error, try a different approach
      if (errorMessage.includes('oklch') || errorMessage.includes('color function')) {
        console.log('Detected CSS color parsing issue, trying alternative method...');
        try {
          await tryAlternativeDownload();
        } catch (altError) {
          console.log('Alternative method also failed, using fallback...');
          fallbackDownload();
        }
      } else {
        console.log('Trying fallback download method...');
        fallbackDownload();
      }
    }
  }
  
  async function tryAlternativeDownload() {
    // Create a new element with pure inline styles
    const cloneElement = receiptElement.cloneNode(true) as HTMLElement;
    
    // Strip all classes and use only inline styles
    const allElements = cloneElement.querySelectorAll('*');
    allElements.forEach(el => {
      if (el instanceof HTMLElement) {
        el.className = '';
        // Apply basic styling directly
        if (el.hasAttribute('data-receipt')) {
          el.style.cssText = 'padding: 24px; background-color: #ffffff; color: #000000; font-family: Arial, sans-serif; width: 400px;';
        }
      }
    });
    
    // Append to body temporarily for rendering
    cloneElement.style.position = 'absolute';
    cloneElement.style.left = '-9999px';
    cloneElement.style.top = '0';
    document.body.appendChild(cloneElement);
    
    try {
      if (!html2canvas) {
        throw new Error('html2canvas not available');
      }
      const canvas = await html2canvas(cloneElement, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: false,
        allowTaint: true
      });
      
      // Remove the temporary element
      document.body.removeChild(cloneElement);
      
      // Create download link
      const dataURL = canvas.toDataURL('image/png', 0.9);
      const link = document.createElement('a');
      link.download = `fnb-receipt-${order.id || 'unknown'}.png`;
      link.href = dataURL;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
    } catch (error) {
      // Clean up
      if (document.body.contains(cloneElement)) {
        document.body.removeChild(cloneElement);
      }
      throw error;
    }
  }
  
  function fallbackDownload() {
    // Fallback: Print the receipt or show alternative download method
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      const printContent = receiptElement.outerHTML;
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`
          <html>
            <head>
              <title>F&B Receipt</title>
              <style>
                body { font-family: Arial, sans-serif; margin: 20px; }
                .bg-green-600 { background-color: #16a34a !important; color: white !important; }
                .p-4 { padding: 16px; }
                .mb-4 { margin-bottom: 16px; }
                .rounded-lg { border-radius: 8px; }
                .text-center { text-align: center; }
                .font-bold { font-weight: bold; }
                .text-xl { font-size: 1.25rem; }
                .text-sm { font-size: 0.875rem; }
                .space-y-2 > * + * { margin-top: 8px; }
                .flex { display: flex; }
                .justify-between { justify-content: space-between; }
                .border-t { border-top: 1px solid #e5e7eb; }
                .pt-2 { padding-top: 8px; }
                .pt-4 { padding-top: 16px; }
                .font-medium { font-weight: 500; }
                .font-mono { font-family: monospace; }
                @media print { body { margin: 0; } }
              </style>
            </head>
            <body>${printContent}</body>
          </html>
        `);
        printWindow.document.close();
        printWindow.print();
      } else {
        alert('Unable to download receipt. Please try again or use the share function.');
      }
    } else {
      alert('Download not supported. Please use the share function to email the receipt.');
    }
  }
  
  function handleShare() {
    showShareModal = true;
  }
  
  async function sendReceipt() {
    if (!shareEmail || !shareName || !html2canvas) return;
    
    isSharing = true;
    
    try {
      // Generate image from receipt - use simple approach to avoid CSS issues
      if (!html2canvas) {
        throw new Error('html2canvas not available');
      }
      const canvas = await html2canvas(receiptElement, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: false,
        allowTaint: true,
        logging: false,
        foreignObjectRendering: false,
        width: receiptElement.offsetWidth,
        height: receiptElement.offsetHeight,
        scrollX: 0,
        scrollY: 0,
        windowWidth: receiptElement.offsetWidth,
        windowHeight: receiptElement.offsetHeight
      });
      
      const imageDataUrl = canvas.toDataURL('image/png');
      
      // Send email with receipt image
      const response = await fetch('/api/send-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: shareName,
          email: shareEmail,
          receiptImage: imageDataUrl,
          orderId: order.id,
          orderDetails: {
            vendor: order.vendorName,
            total: order.amount,
            date: order.createdAt,
            items: order.items
          }
        })
      });
      
      const result = await response.json();
      
      if (response.ok && result.success) {
        shareSuccess = true;
        // Show different message based on email service status
        if (result.note) {
          console.log('Email service note:', result.note);
        }
        setTimeout(() => {
          showShareModal = false;
          shareSuccess = false;
          shareEmail = '';
          shareName = '';
        }, 3000); // Increased to 3 seconds to show the message longer
      } else {
        throw new Error(result.error || 'Failed to send receipt');
      }
    } catch (error) {
      console.error('Error sending receipt:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      alert(`Failed to send receipt: ${errorMessage}`);
    } finally {
      isSharing = false;
    }
  }
  
  function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-MY', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
  
  function formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-MY', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }
  
  function getEventLocation(): string {
    // You can fetch this from your event data based on order.eventId
    return order.eventLocation || 'Event Venue';
  }
</script>

<style>
  /* Override any problematic CSS for html2canvas compatibility */
  .receipt-container {
    background-color: #ffffff !important;
    color: #000000 !important;
  }
  
  .receipt-header {
    background-color: #16a34a !important;
    color: #ffffff !important;
  }
  
  /* Ensure no modern CSS color functions are used */
  .receipt-container * {
    border-color: #e5e7eb !important;
  }
</style>

{#if isVisible}
  <!-- Receipt Modal Overlay -->
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
      <!-- Modal Header -->
      <div class="p-4 border-b border-gray-200 flex justify-between items-center">
        <h2 class="text-lg font-semibold text-gray-900">F&B Receipt</h2>
        <button
          on:click={onClose}
          class="text-gray-400 hover:text-gray-600"
          aria-label="Close receipt modal"
        >
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      
      <!-- Receipt Content -->
      <div bind:this={receiptElement} data-receipt class="receipt-container" style="width: 400px; min-height: 600px; padding: 24px; background-color: #ffffff; color: #000000; font-family: Arial, sans-serif; box-sizing: border-box; margin: 0 auto;">
        <!-- Header with Green Background -->
        <div class="receipt-header" style="background-color: #16a34a; color: #ffffff; padding: 16px; border-radius: 8px; margin-bottom: 16px; text-align: center; width: 100%; box-sizing: border-box;">
          <h1 style="font-size: 20px; font-weight: bold; margin: 0; text-align: center;">{order.vendorName || 'F&B Vendor'}</h1>
          <p style="font-size: 14px; color: #e5f3e5; margin: 4px 0 0 0; text-align: center;">{getEventLocation()}</p>
        </div>
        
        <!-- Order ID -->
        <div style="text-align: center; margin-bottom: 16px;">
          <p style="font-size: 14px; color: #666666; margin: 0;">Order ID</p>
          <p style="font-family: monospace; font-size: 18px; font-weight: 500; margin: 4px 0 0 0;">{order.id}</p>
        </div>
        
        <!-- Date & Time -->
        <div style="text-align: center; margin-bottom: 24px;">
          <p style="font-size: 14px; color: #666666; margin: 0;">Start Date & Time</p>
          <p style="font-weight: 500; margin: 4px 0 0 0;">{formatDate(order.createdAt)}</p>
          <p style="font-weight: 500; margin: 4px 0 0 0;">{formatTime(order.createdAt)}</p>
        </div>
        
        <!-- Items List -->
        <div style="margin-bottom: 24px; width: 100%;">
          <h3 style="font-weight: 600; color: #000000; margin-bottom: 12px; font-size: 16px; text-align: left;">Items Ordered</h3>
          <div style="width: 100%;">
            {#each order.items as item}
              <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; width: 100%; padding: 8px 0; border-bottom: 1px solid #f0f0f0;">
                <div style="flex: 1; margin-right: 16px;">
                  <p style="font-size: 14px; font-weight: 500; margin: 0; color: #000000; line-height: 1.3;">{item.name}</p>
                  <p style="font-size: 12px; color: #666666; margin: 4px 0 0 0;">Qty: {item.quantity}</p>
                  {#if item.customerNote}
                    <p style="font-size: 12px; color: #999999; font-style: italic; margin: 4px 0 0 0; word-wrap: break-word;">Note: {item.customerNote}</p>
                  {/if}
                </div>
                <div style="flex-shrink: 0; text-align: right;">
                  <p style="font-size: 14px; font-weight: 500; color: #000000; margin: 0;">RM {((item.price || 0) * (item.quantity || 0)).toFixed(2)}</p>
                </div>
              </div>
            {/each}
          </div>
        </div>
        
        <!-- Order Summary -->
        <div style="border-top: 2px solid #e5e7eb; padding-top: 16px; margin-bottom: 24px; width: 100%;">
          <div style="width: 100%;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px; width: 100%;">
              <span style="font-size: 14px; color: #000000;">Subtotal:</span>
              <span style="font-size: 14px; color: #000000; font-weight: 500;">RM {(order.amount || 0).toFixed(2)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 12px; margin-top: 12px; font-weight: bold; font-size: 18px; width: 100%;">
              <span style="color: #000000;">Total:</span>
              <span style="color: #000000;">RM {(order.amount || 0).toFixed(2)}</span>
            </div>
          </div>
        </div>
        
        <!-- Payment Details -->
        <div style="margin-bottom: 24px;">
          <h4 style="font-weight: 500; color: #000000; margin-bottom: 8px; font-size: 16px;">Payment Details</h4>
          <div style="font-size: 14px; color: #666666;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
              <span>Order ID:</span>
              <span style="font-family: monospace; color: #000000;">{order.billplzId || order.paymentReference || order.id}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
              <span>Status:</span>
              <span style="text-transform: capitalize; font-weight: 500; color: #16a34a;">{order.status}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
              <span>Amount:</span>
              <span style="font-weight: 500; color: #000000;">RM {(order.amount || 0).toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
      
      <!-- Action Buttons -->
      <div class="p-4 border-t border-gray-200 flex gap-3">
        <button
          on:click={handleDownload}
          class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Download
        </button>
        <button
          on:click={handleShare}
          class="flex-1 bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z" />
          </svg>
          Share
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showShareModal}
  <!-- Share Modal -->
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-60 p-4">
    <div class="bg-white rounded-lg max-w-md w-full p-6">
      {#if shareSuccess}
        <div class="text-center">
          <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-900 mb-2">Receipt Sent!</h3>
          <p class="text-gray-600">The receipt has been sent to {shareEmail}</p>
        </div>
      {:else}
        <h3 class="text-lg font-semibold text-gray-900 mb-4">Share Receipt</h3>
        <p class="text-sm text-gray-600 mb-4">Enter your details to receive the receipt via email</p>
        <form on:submit|preventDefault={sendReceipt} class="space-y-4">
          <div>
            <label for="shareName" class="block text-sm font-medium text-gray-700 mb-1">Your Name</label>
            <input
              id="shareName"
              type="text"
              bind:value={shareName}
              required
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="Enter your name"
            />
          </div>
          <div>
            <label for="shareEmail" class="block text-sm font-medium text-gray-700 mb-1">Your Email Address</label>
            <input
              id="shareEmail"
              type="email"
              bind:value={shareEmail}
              required
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="Enter your email address"
            />
          </div>
          <div class="flex gap-3 pt-4">
            <button
              type="button"
              on:click={() => showShareModal = false}
              class="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              disabled={isSharing}
            >
              Cancel
            </button>
            <button
              type="submit"
              class="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              disabled={isSharing || !shareEmail || !shareName}
            >
              {#if isSharing}
                <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                Sending...
              {:else}
                Send Receipt
              {/if}
            </button>
          </div>
        </form>
      {/if}
    </div>
  </div>
{/if}