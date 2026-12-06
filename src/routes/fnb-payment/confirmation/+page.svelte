<script lang="ts">
    import { fly } from 'svelte/transition';
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { doc, getDoc, updateDoc, db } from '$lib/firebase';
    import { onMount, onDestroy } from 'svelte';
    import { onSnapshot } from 'firebase/firestore';
    import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
    import { cart } from '$features/fnb/stores/cartStore';
    import { pendingOrders } from '$features/fnb/stores/pendingOrdersStore';
    // Loyalty points are not used for non-authenticated users
    
    // Payment status tracking
    let paymentStatus: 'processing' | 'pending' | 'paid' | 'failed' = 'processing';
    let paymentId = $page.url.searchParams.get('payment_id') || '';
    let paymentMethod = $page.url.searchParams.get('method') || '';
    let billplzId = $page.url.searchParams.get('billplz[id]') || '';
    let isPaidParam = $page.url.searchParams.get('billplz[paid]') === 'true';
    
    // Prevent duplicate processing - if we have userId in URL, redirect to user-dashboard confirmation
    const userId = $page.url.searchParams.get('userId');
    if (userId && paymentId) {
      console.log('[FNB-PAYMENT CONFIRMATION] Redirecting to user-dashboard confirmation to prevent duplicates');
      const currentParams = $page.url.searchParams.toString();
      goto(`/user-dashboard/${userId}/fnb-payment/confirmation?${currentParams}`);
    }
    let error: string | null = null;
    let retryCount = 0;
    const maxRetries = 5;
    const retryDelay = 2000;
    
    // Order details
    let orderItems: {name: string, quantity: number, price: string}[] = [];
    let totalAmount = 0;
    let serviceFee = 0;
    let vendorName = '';
    let orderData: any = null;
    
    // Loyalty points display (for non-authenticated users, these won't be used)
    let originalAmount = 0;
    let pointsUsed = 0;
    let pointsDiscount = 0;
    let subtotal = 0;
    let promoDetails: any = null;
    
    // Loading states
    let isBackButtonLoading = false;
    let isRetryPaymentLoading = false;
    let isReturnToMenuLoading = false;
    
    // Table info
    let tableId = '';
    let tableCode = '';
    let eventId = '';
    let tableCodeParam = $page.url.searchParams.get('tableCode') || '';
    let vendorIdParam = $page.url.searchParams.get('vendorId') || '';
    
    // Receipt elements
    let receiptElement: HTMLElement;
    let html2canvas: ((element: HTMLElement, options?: any) => Promise<HTMLCanvasElement>) | null = null;
    
    // Function to clear only specific vendor's cart
    function clearVendorCart(vendorId: string) {
        if (vendorId) {
            cart.update(currentCart => {
                const newCart = { ...currentCart };
                delete newCart[vendorId];
                return newCart;
            });
            console.log('Cleared cart for vendor:', vendorId);
        } else {
            // Don't clear entire cart if no vendor ID - just log warning
            console.warn('Cannot clear cart: No vendor ID specified');
        }
    }
    
    // UI state
    let isVisible = false;
    let showLeaveWarningModal = false;

    // Load html2canvas dynamically
    async function loadHtml2Canvas() {
        if (!html2canvas) {
            try {
                const module = await import('html2canvas');
                html2canvas = module.default;
            } catch (error) {
                console.error('Failed to load html2canvas:', error);
            }
        }
    }

    // Send automatic receipt email after successful payment
    async function sendReceiptEmail() {
        if (!orderData || !receiptElement) {
            console.log('Missing required data for receipt email:', {
                orderData: !!orderData,
                receiptElement: !!receiptElement,
                html2canvas: !!html2canvas
            });
            return;
        }

        if (!html2canvas) {
            console.warn('html2canvas not loaded, cannot send receipt email');
            return;
        }

        try {
            console.log('Generating receipt image for email...');
            
            // Generate receipt image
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
            console.log('Receipt image generated successfully');
            
            // Prepare order details for email
            const emailOrderDetails = {
                vendor: orderData.vendor || vendorName,
                total: totalAmount, // Final amount paid after discount
                originalTotal: originalAmount, // Original amount before discount
                pointsUsed: pointsUsed,
                pointsDiscount: pointsDiscount,
                date: orderData.createdAt,
                items: orderItems.map(item => ({
                    name: item.name,
                    quantity: item.quantity,
                    price: parseFloat(item.price.toString().replace('RM ', '')) || 0
                })),
                subtotal: subtotal,
                serviceFee: serviceFee
            };
            
            // Send receipt email
            const response = await fetch('/api/send-receipt', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: orderData.name || orderData.email?.split('@')[0] || 'Customer',
                    email: orderData.email,
                    receiptImage: imageDataUrl,
                    orderId: paymentId,
                    orderDetails: emailOrderDetails
                })
            });
            
            const result = await response.json();
            
            if (response.ok && result.success) {
                console.log('Receipt email sent successfully to:', orderData.email);
            } else {
                console.error('Failed to send receipt email:', result.error);
            }
        } catch (error) {
            console.error('Error sending receipt email:', error);
            // Don't throw error to avoid disrupting the payment confirmation flow
        }
    }

    async function checkPaymentStatus() {
        try {
            // Handle Billplz callback (both success and failure)
            if (billplzId) {
                if (isPaidParam) {
                    // Payment successful
                    paymentStatus = 'paid';
                    await fetchOrderDetails();
                    // Clear vendor cart after fetching order details (so we have vendorId from payment record)
                    if (orderData?.vendorId) {
                        clearVendorCart(orderData.vendorId);
                    } else if (vendorIdParam) {
                        clearVendorCart(vendorIdParam);
                    }
                } else {
                    // Payment failed
                    paymentStatus = 'failed';
                    error = 'Payment was not completed. Please try again.';
                    await fetchOrderDetails(); // Still fetch order details for display
                }
                return () => {};
            }

            if (!paymentId) {
                throw new Error('Missing payment reference');
            }

            const docRef = doc(db, 'fnbpayment', paymentId);

            // For cash payments - use real-time listener
            if (paymentMethod === 'Cash' || paymentMethod === 'cash' || paymentMethod === 'Spay') {
                const unsubscribe = onSnapshot(docRef, async (docSnap) => {
                    try {
                        if (!docSnap.exists()) {
                            paymentStatus = 'pending';
                            await fetchOrderDetails();
                            return;
                        }

                        const data = docSnap.data();
                        paymentStatus = data.status === 'completed' || data.status === 'paid' ? 'paid' : 'pending';

                        if (paymentStatus === 'paid') {
                            await fetchOrderDetails();
                            // Clear vendor cart after fetching order details
                            if (orderData?.vendorId) {
                                clearVendorCart(orderData.vendorId);
                            } else if (vendorIdParam) {
                                clearVendorCart(vendorIdParam);
                            }
                        } else {
                            await fetchOrderDetails();
                        }
                    } catch (err) {
                        console.error('Error in real-time listener:', err);
                        error = err instanceof Error ? err.message : 'Error checking payment status';
                        paymentStatus = 'pending';
                    }
                }, (err) => {
                    console.error('Snapshot listener error:', err);
                    error = err.message || 'Error listening for payment updates';
                    paymentStatus = 'pending';
                });

                return unsubscribe;
            }

            // For other payment methods
            const docSnap = await getDoc(docRef);
            if (!docSnap.exists()) {
                throw new Error('Payment record not found');
            }
            
            const data = docSnap.data();
            if (data.status === 'completed' || data.status === 'paid') {
                paymentStatus = 'paid';
                await fetchOrderDetails();
                // Clear vendor cart after fetching order details
                if (orderData?.vendorId) {
                    clearVendorCart(orderData.vendorId);
                } else if (vendorIdParam) {
                    clearVendorCart(vendorIdParam);
                }
            } else if (data.status === 'pending') {
                paymentStatus = 'pending';
                if (retryCount < maxRetries) {
                    retryCount++;
                    setTimeout(checkPaymentStatus, retryDelay);
                } else {
                    paymentStatus = 'failed';
                    error = 'Payment verification timeout';
                }
            } else {
                paymentStatus = 'failed';
            }
            return () => {};
        } catch (err) {
            console.error('Payment verification failed:', err);
            error = err instanceof Error ? err.message : 'Payment verification failed';
            paymentStatus = paymentMethod === 'Cash' || paymentMethod === 'cash' || paymentMethod === 'Spay' ? 'pending' : 'failed';
            return () => {};
        }
    }
    
    async function fetchOrderDetails() {
      try {
        if (!paymentId) return;
        
        const docRef = doc(db, 'fnbpayment', paymentId);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          const data = docSnap.data();
          orderData = data; // Store complete order data
          
          // Fix: Get vendor name from multiple possible fields
          vendorName = data.vendorName || data.vendor || 'Unknown Vendor';
          
          orderItems = data.items || [];
          
          console.log('Order details fetched:', { vendorName, totalAmount: data.amount });
          
          // Get table info from payment record if available
          if (data.tableId && !tableId) {
            tableId = data.tableId;
          }
          if (data.tableCode && !tableCode) {
            tableCode = data.tableCode;
          }
          if (data.eventId && !eventId) {
            eventId = data.eventId;
          }
          
          console.log('Table info from payment record:', { tableId: data.tableId, tableCode: data.tableCode, eventId: data.eventId });
          
          // Use the final amount from payment record (after discount)
          totalAmount = data.amount || 0; // This is the final amount paid
          
          // Get breakdown values directly from stored data
          originalAmount = data.originalAmount || 0;
          subtotal = data.subtotal || 0;
          serviceFee = data.serviceFee || 0;
          pointsDiscount = data.pointsDiscount || 0;
          pointsUsed = data.pointsUsed || 0;
          
          // Load promo details for display
          if (data.promoCode || data.usedPromoCode) {
            promoDetails = {
              code: data.promoCode || data.usedPromoCode,
              discountApplied: data.promoDiscount || 0,
              promoKind: 'spend_and_save' // Default for F&B promos
            };
          }
          
          // Fallback calculation if stored values are missing (for old records)
          if (subtotal === 0 && totalAmount > 0) {
            // If we have original amount, use it; otherwise calculate from items
            if (originalAmount > 0) {
              subtotal = originalAmount / 1.05; // Reverse calculate subtotal
              serviceFee = originalAmount - subtotal; // Service fee is the difference
            } else {
              // Calculate subtotal from items
              subtotal = orderItems.reduce((sum, item) => {
                const price = parseFloat(item.price.toString().replace('RM ', '')) || 0;
                return sum + (price * item.quantity);
              }, 0);
              serviceFee = subtotal * 0.05; // 5% service fee
              originalAmount = subtotal + serviceFee;
            }
          }
          
          console.log('Payment breakdown:', {
            originalAmount,
            pointsUsed,
            pointsDiscount,
            finalAmount: totalAmount,
            subtotal,
            serviceFee
          });

          // Add to pending orders store if this is a Cash or Spay payment and status is pending
          if ((paymentMethod === 'Cash' || paymentMethod === 'cash' || paymentMethod === 'Spay') && 
              (data.status === 'pending' || paymentStatus === 'pending')) {
            pendingOrders.addOrder({
              paymentId: paymentId,
              vendorName: vendorName,
              totalAmount: totalAmount,
              orderTime: data.createdAt || new Date().toISOString(),
              tableCode: tableCode || tableCodeParam,
              tableId: tableId,
              eventId: eventId,
              vendorId: data.vendorId,
              method: paymentMethod === 'Spay' ? 'Spay' : 'Cash'
            });
          }

          // Remove from pending orders if payment is completed
          if (paymentStatus === 'paid') {
            pendingOrders.removeOrder(paymentId);
          }

          // Loyalty points are not handled for non-authenticated users
          console.log('[FNB-PAYMENT CONFIRMATION] Non-authenticated user - loyalty points handled separately by user-dashboard confirmation');
          
          // Send receipt email automatically if payment is successful and we have a valid email
          // Check if email exists, is not 'N/A', and contains '@' symbol
          const hasValidEmail = data.email && data.email !== 'N/A' && data.email.includes('@');
          if (paymentStatus === 'paid' && hasValidEmail) {
            console.log('Payment successful, preparing to send receipt email to:', data.email);
            // Wait for DOM to update and then send email
            setTimeout(async () => {
              await loadHtml2Canvas();
              await sendReceiptEmail();
            }, 1000);
          } else if (paymentStatus === 'paid') {
            console.log('Payment successful but no valid email address found in order data. Email:', data.email);
          }
        }
      } catch (err) {
        console.error('Failed to fetch order details:', err);
      }
    }

    function closeModal() {
      isVisible = false;
      setTimeout(() => {
        goto('/');
      }, 300);
    }

    onMount(() => {
      isVisible = true;
      let unsubscribe: () => void = () => {};
      
      // Async initialization function
      const initialize = async () => {
        // Fetch table info first if tableCode is provided
        console.log('TableCodeParam:', tableCodeParam);
        if (tableCodeParam) {
          try {
            const tableInfo = await getTableInfoByCode(tableCodeParam);
            console.log('Table info fetched:', tableInfo);
            if (tableInfo) {
              tableId = tableInfo.tableId;
              tableCode = tableInfo.tableCode;
              eventId = tableInfo.eventId;
              console.log('Table ID set to:', tableId, 'Event ID set to:', eventId);
            }
          } catch (error) {
            console.error('Failed to fetch table info:', error);
          }
        }
        
        // Then check payment status and get cleanup function
        const cleanup = await checkPaymentStatus();
        unsubscribe = cleanup;
      };
      
      // Start initialization
      initialize();
      
      // Cleanup function
      return () => {
          unsubscribe();
      };
    });
    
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
        return orderData?.eventLocation || 'Event Venue';
    }
</script>

<div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center overflow-y-auto" style="overscroll-behavior: contain;">
  <!-- Overlay - click disabled to prevent interference with scrolling -->
  <div
    class="fixed inset-0 bg-black/30 transition-opacity duration-300 ease-out pointer-events-none"
    class:opacity-100={isVisible}
    class:opacity-0={!isVisible}
  ></div>

  <!-- Scrollable content wrapper for mobile -->
  <div class="relative w-full h-full overflow-y-auto p-4 sm:p-0 sm:h-auto sm:overflow-visible" style="overscroll-behavior: contain; -webkit-overflow-scrolling: touch;">

  {#if error || paymentStatus === 'failed'}
    <!-- Error State with Order Details -->
    <div
      class="relative w-full max-w-md mx-auto mt-4 sm:mt-8 mb-4 bg-white rounded-t-3xl sm:rounded-xl shadow-xl min-h-0 overflow-y-auto max-h-[90vh]"
      in:fly={{ y: 0, duration: 300 }}
      out:fly={{ y: -100, duration: 200 }}
    >
      <!-- Back Button -->
      <div class="absolute top-4 left-4 z-10">
        <button 
          on:click={() => {
            const paymentUrl = `/fnb-payment`;
            const params = new URLSearchParams();
            if (tableCodeParam) params.set('tableCode', tableCodeParam);
            if (vendorIdParam) params.set('vendorId', vendorIdParam);
            const finalUrl = params.toString() ? `${paymentUrl}?${params.toString()}` : paymentUrl;
            goto(finalUrl);
          }}
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
          aria-label="Go back to payment"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
      </div>

      <div class="px-6 py-8">
        <!-- Error Icon -->
        <div class="flex justify-center mb-4">
          <div class="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
            <svg class="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        </div>

        <!-- Title and Message -->
        <h2 class="text-xl font-semibold text-center text-gray-900 mb-2">Payment Failed</h2>
        <p class="text-sm text-red-600 text-center mb-6">{error || 'Your payment could not be processed. Please try again.'}</p>

        <!-- Vendor Name -->
        {#if vendorName}
          <div class="text-center mb-6">
            <h3 class="text-lg font-medium text-gray-900">{vendorName}</h3>
          </div>
        {/if}

        <!-- Order Reference -->
        {#if paymentId}
          <div class="mb-6 text-center">
            <div class="inline-block px-4 py-2 bg-red-50 border border-red-200 rounded-lg">
              <p class="text-xs text-red-600 font-medium">Order Reference</p>
              <p class="text-sm font-mono text-gray-900 mt-1">{paymentId}</p>
            </div>
          </div>
        {/if}

        <!-- Order Summary (if available) -->
        {#if orderItems.length > 0}
          <div class="mb-6">
            <h4 class="text-base font-medium text-gray-900 mb-3">Order Summary</h4>
            
            <!-- Order Items -->
            <div class="bg-gray-50 rounded-lg p-4 mb-3">
              {#each orderItems as item}
                <div class="flex justify-between items-start py-2 border-b border-gray-200 last:border-0">
                  <div class="flex-1">
                    <p class="text-sm text-gray-900">{item.name}</p>
                    <p class="text-xs text-gray-500">Qty: {item.quantity}</p>
                  </div>
                  <p class="text-sm font-medium text-gray-900">RM{(parseFloat(item.price) * item.quantity).toFixed(2)}</p>
                </div>
              {/each}
            </div>

            <!-- Summary Totals -->
            <div class="space-y-2">
              <div class="flex justify-between">
                <span class="text-sm text-gray-600">Subtotal</span>
                <span class="text-sm font-medium">RM{subtotal.toFixed(2)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-sm text-gray-600">Service Fee (5%)</span>
                <span class="text-sm font-medium">RM{serviceFee.toFixed(2)}</span>
              </div>
              {#if promoDetails && promoDetails.discountApplied > 0}
                <div class="flex justify-between">
                  <span class="text-sm text-blue-600">Promo Discount ({promoDetails.code})</span>
                  <span class="text-sm text-blue-600 font-medium">-RM{promoDetails.discountApplied.toFixed(2)}</span>
                </div>
              {/if}
              {#if pointsUsed > 0}
                <div class="flex justify-between">
                  <span class="text-sm text-green-600">Loyalty Points ({pointsUsed} pts)</span>
                  <span class="text-sm text-green-600 font-medium">-RM{pointsDiscount.toFixed(2)}</span>
                </div>
              {/if}
              <div class="flex justify-between pt-2 border-t border-gray-200">
                <span class="text-base font-medium text-gray-900">Total Amount</span>
                <span class="text-base font-semibold text-gray-900">RM{totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>
        {/if}

        <!-- Help Text -->
        <div class="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p class="text-sm text-blue-800">
            <span class="font-medium">What happened?</span><br/>
            Your payment was not completed. This could be due to insufficient funds, incorrect payment details, or network issues.
          </p>
        </div>

        <!-- Action Buttons -->
        <div class="space-y-3">
          <!-- Retry Payment Button -->
          <button
            on:click={() => {
              const paymentUrl = `/fnb-payment`;
              const params = new URLSearchParams();
              if (tableCodeParam) params.set('tableCode', tableCodeParam);
              if (vendorIdParam) params.set('vendorId', vendorIdParam);
              const finalUrl = params.toString() ? `${paymentUrl}?${params.toString()}` : paymentUrl;
              goto(finalUrl);
            }}
            class="w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Retry Payment
          </button>
          
          <!-- Return to Menu Button -->
          <button
            on:click={() => {
              let orderUrl;
              if (eventId) {
                orderUrl = tableCodeParam ? 
                  `/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                  `/events/${eventId}/fnb-menu`;
              } else {
                orderUrl = tableCodeParam ? 
                  `/E-order?tableCode=${tableCodeParam}` : 
                  `/E-order`;
              }
              goto(orderUrl);
            }}
            class="w-full border border-gray-300 text-gray-700 py-3 rounded-xl font-medium hover:bg-gray-50 transition-colors"
          >
            Return to Menu
          </button>
        </div>
      </div>
    </div>

  {:else if paymentStatus === 'processing' || (paymentStatus === 'pending' && paymentMethod === 'Cash')}
    <!-- Loading/Pending State for Cash -->
    <div
      class="relative w-full max-w-md mx-auto mt-4 sm:mt-8 mb-4 bg-white rounded-t-3xl sm:rounded-xl shadow-xl min-h-0 overflow-y-auto max-h-[90vh]"
      in:fly={{ y: 0, duration: 300 }}
      out:fly={{ y: -100, duration: 200 }}
    >
      <div class="p-6 flex justify-center">
        <div class="w-12 h-1.5 bg-gray-200 rounded-full"></div>
      </div>

      <div class="px-6 pb-6">
        <div class="flex justify-center mb-6">
          {#if paymentMethod === 'Cash' || paymentMethod === 'cash'}
            <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center animate-pulse">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          {:else}
            <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
              <div class="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          {/if}
        </div>

        {#if paymentMethod === 'Cash' || paymentMethod === 'cash'}
          <h2 class="text-2xl font-semibold text-center text-gray-900 mb-2">Waiting for Staff</h2>
          <p class="text-gray-500 text-center mb-6">Please show this screen to a staff member to collect your cash payment</p>
          
          <!-- Order Reference Card - Prominent Display -->
          <div class="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl mb-6 shadow-lg">
            <p class="text-sm font-medium text-blue-100 text-center mb-2">Order Reference</p>
            <p class="text-2xl font-bold text-center font-mono mb-3 tracking-wider">{paymentId}</p>
            <button
              on:click={() => {
                navigator.clipboard.writeText(paymentId);
                alert('Order ID copied to clipboard!');
              }}
              class="w-full bg-white/20 hover:bg-white/30 text-white py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Copy Order ID
            </button>
          </div>

          <!-- Vendor and Table Info -->
          {#if vendorName || tableId}
            <div class="mb-6 space-y-2">
              {#if vendorName}
                <div class="flex items-center justify-center gap-2 text-gray-700">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  <span class="font-medium">{vendorName}</span>
                </div>
              {/if}
              {#if tableId}
                <div class="flex items-center justify-center gap-2 text-gray-700">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span class="font-medium">Table {tableId}</span>
                </div>
              {/if}
            </div>
          {/if}

          <!-- Order Summary -->
          {#if orderItems.length > 0}
            <div class="mb-6">
              <h4 class="text-base font-medium text-gray-900 mb-3">Order Summary</h4>
              
              <!-- Order Items -->
              <div class="bg-gray-50 rounded-lg p-4 mb-3 max-h-48 overflow-y-auto">
                {#each orderItems as item}
                  <div class="flex justify-between items-start py-2 border-b border-gray-200 last:border-0">
                    <div class="flex-1">
                      <p class="text-sm text-gray-900 font-medium">{item.name}</p>
                      <p class="text-xs text-gray-500">Qty: {item.quantity}</p>
                    </div>
                    <p class="text-sm font-semibold text-gray-900">RM{(parseFloat(item.price) * item.quantity).toFixed(2)}</p>
                  </div>
                {/each}
              </div>

              <!-- Payment Breakdown -->
              <div class="space-y-2 bg-white border border-gray-200 rounded-lg p-4">
                <div class="flex justify-between text-sm">
                  <span class="text-gray-600">Subtotal</span>
                  <span class="font-medium">RM{subtotal.toFixed(2)}</span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-gray-600">Service Fee (5%)</span>
                  <span class="font-medium">RM{serviceFee.toFixed(2)}</span>
                </div>
                {#if promoDetails && promoDetails.discountApplied > 0}
                  <div class="flex justify-between text-sm">
                    <span class="text-blue-600">Promo Discount</span>
                    <span class="text-blue-600 font-medium">-RM{promoDetails.discountApplied.toFixed(2)}</span>
                  </div>
                {/if}
                {#if pointsUsed > 0}
                  <div class="flex justify-between text-sm">
                    <span class="text-green-600">Loyalty Points</span>
                    <span class="text-green-600 font-medium">-RM{pointsDiscount.toFixed(2)}</span>
                  </div>
                {/if}
                <div class="flex justify-between pt-3 border-t-2 border-gray-300">
                  <span class="text-lg font-bold text-gray-900">Amount to Pay</span>
                  <span class="text-lg font-bold text-blue-600">RM{totalAmount.toFixed(2)}</span>
                </div>
              </div>
            </div>
          {/if}

          <!-- Important Notice -->
          <div class="mb-6 bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div class="flex gap-3">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p class="text-sm font-medium text-amber-900">Keep this screen open</p>
                <p class="text-xs text-amber-700 mt-1">A staff member will verify your payment and mark it as paid. This page will automatically update.</p>
              </div>
            </div>
          </div>

          <!-- Action Button with Confirmation -->
          <button
            on:click={() => {
              showLeaveWarningModal = true;
            }}
            class="w-full py-3 border-2 border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            Return to Menu
          </button>
        {:else}
          <h2 class="text-2xl font-semibold text-center text-gray-900 mb-2">
            {paymentStatus === 'processing' ? 'Processing Payment' : 'Verifying Payment'}
          </h2>
          <p class="text-gray-500 text-center mb-6">
            {paymentStatus === 'processing' 
              ? 'Please wait while we process your payment' 
              : `Attempt ${retryCount}/${maxRetries}`}
          </p>
        {/if}
      </div>
    </div>

  {:else if paymentStatus === 'paid'}
    <!-- Success State -->
    <div
      class="relative w-full max-w-md mx-auto mt-4 sm:mt-8 mb-4 bg-white rounded-t-3xl sm:rounded-xl shadow-xl min-h-0 overflow-visible"
      in:fly={{ y: 0, duration: 300 }}
      out:fly={{ y: -100, duration: 200 }}
    >
      <!-- Back Button -->
      <div class="absolute top-4 left-4">
        <button 
          on:click={() => {
            console.log('Back button clicked. Current values:', { eventId, tableCodeParam });
            let orderUrl;
            if (eventId) {
              // Navigate to proper FNB menu with eventId
              orderUrl = tableCodeParam ? 
                `/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                `/events/${eventId}/fnb-menu`;
            } else {
              // Fallback to E-order page
              orderUrl = tableCodeParam ? 
                `/E-order?tableCode=${tableCodeParam}` : 
                `/E-order`;
            }
            console.log('Navigating to:', orderUrl);
            goto(orderUrl);
          }}
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
          aria-label="Go back"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
      </div>

      <div class="px-6 py-8">
        <!-- Success Icon -->
        <div class="flex justify-center mb-4">
          <div class="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
            <svg class="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>

        <!-- Title and Message -->
        <h2 class="text-xl font-semibold text-center text-gray-900 mb-2">Payment Successful!</h2>
        <p class="text-sm text-gray-600 text-center mb-6">
          Thank you for your purchase! Your order has been successfully processed.
          {#if orderData?.email && orderData.email !== 'N/A' && orderData.email.includes('@') && paymentMethod !== 'Spay'}
            A confirmation email has been sent to your email.
          {/if}
        </p>

        <!-- Spay Placeholder Notice -->
        {#if paymentMethod === 'Spay'}
          <div class="mb-6 bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-lg">
            <div class="flex items-start">
              <svg class="w-5 h-5 text-blue-500 mr-3 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <h4 class="text-sm font-semibold text-blue-800 mb-1">Spay Integration - Coming Soon</h4>
                <p class="text-xs text-blue-700">
                  This is a placeholder for Spay payment integration. In the actual implementation, you would be redirected to the Spay app to complete your payment securely. For now, this demonstrates the payment flow.
                </p>
              </div>
            </div>
          </div>
        {/if}

        <!-- Vendor Name -->
        <div class="text-center mb-6">
          <h3 class="text-lg font-medium text-gray-900">{vendorName || 'Vendor'}</h3>
        </div>

        <!-- Table Number Display -->
        {#if tableId}
          <div class="mb-6 text-center">
            <div class="inline-block px-4 py-2 bg-green-100 text-green-800 rounded-full font-semibold">
              Table Number: {tableId}
            </div>
          </div>
        {:else if tableCodeParam}
          <div class="mb-6 text-center">
            <div class="inline-block px-4 py-2 bg-green-100 text-green-800 rounded-full font-semibold">
              Table Number: Loading...
            </div>
          </div>
        {/if}

        <!-- Payment Summary -->
        <div class="mb-6">
          <h4 class="text-base font-medium text-gray-900 mb-3">Payment Summary</h4>
          
          <!-- Order Items -->
          {#each orderItems as item}
            <div class="flex justify-between items-start py-2">
              <div class="flex-1">
                <p class="text-sm text-gray-900">{item.name}</p>
                <p class="text-xs text-gray-500">Qty: {item.quantity}</p>
              </div>
              <p class="text-sm font-medium text-gray-900">RM{(parseFloat(item.price) * item.quantity).toFixed(2)}</p>
            </div>
          {/each}

          <!-- Summary Totals -->
          <div class="border-t border-gray-200 mt-3 pt-3 space-y-2">
            <div class="flex justify-between">
              <span class="text-sm text-gray-600">Subtotal</span>
              <span class="text-sm font-medium">RM{subtotal.toFixed(2)}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm text-gray-600">Service Fee (5%)</span>
              <span class="text-sm font-medium">RM{serviceFee.toFixed(2)}</span>
            </div>
            {#if promoDetails && promoDetails.discountApplied > 0}
              <div class="flex justify-between">
                <span class="text-sm text-blue-600">Promo Discount ({promoDetails.code})</span>
                <span class="text-sm text-blue-600 font-medium">-RM{promoDetails.discountApplied.toFixed(2)}</span>
              </div>
            {/if}
            {#if pointsUsed > 0}
              <div class="flex justify-between">
                <span class="text-sm text-green-600">Loyalty Points ({pointsUsed} pts)</span>
                <span class="text-sm text-green-600 font-medium">-RM{pointsDiscount.toFixed(2)}</span>
              </div>
            {/if}
            <div class="flex justify-between pt-2 border-t border-gray-200">
              <span class="text-base font-medium text-gray-900">Total Paid</span>
              <span class="text-base font-semibold text-gray-900">RM{totalAmount.toFixed(2)}</span>
            </div>
            
            <!-- Points Earned - Hidden for non-authenticated users -->
            <!-- Note: This page is for non-authenticated users, loyalty points are handled in user-dashboard -->
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="space-y-3">
          <button
            on:click={async () => {
              isReturnToMenuLoading = true;
              try {
                console.log('Return to Vendor Menu clicked. Current values:', { eventId, tableCodeParam });
                let orderUrl;
                if (eventId) {
                  // Navigate to proper FNB menu with eventId
                  orderUrl = tableCodeParam ? 
                    `/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                    `/events/${eventId}/fnb-menu`;
                } else {
                  // Fallback to E-order page
                  orderUrl = tableCodeParam ? 
                    `/E-order?tableCode=${tableCodeParam}` : 
                    `/E-order`;
                }
                console.log('Navigating to:', orderUrl);
                await goto(orderUrl);
              } catch (error) {
                console.error('Failed to navigate to menu:', error);
              } finally {
                isReturnToMenuLoading = false;
              }
            }}
            disabled={isReturnToMenuLoading}
            class="w-full border border-gray-300 text-gray-700 py-3 rounded-md font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
          >
            {#if isReturnToMenuLoading}
              <svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Loading...
            {:else}
              Return to Vendor Menu
            {/if}
          </button>
        </div>
      </div>
    </div>
  {/if}

  </div> <!-- Close scrollable wrapper -->
</div> <!-- Close main container -->

<!-- Leave Warning Modal -->
{#if showLeaveWarningModal}
  <div class="fixed inset-0 z-[60] flex items-center justify-center p-4" style="background-color: rgba(0, 0, 0, 0.5);">
    <div class="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6" in:fly={{ y: 20, duration: 200 }}>
      <!-- Warning Icon -->
      <div class="flex justify-center mb-4">
        <div class="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center">
          <svg class="w-8 h-8 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
      </div>

      <!-- Title and Message -->
      <h3 class="text-xl font-semibold text-center text-gray-900 mb-3">Leave This Page?</h3>
      <p class="text-sm text-gray-600 text-center mb-6">
        Are you sure you want to leave? Please ensure a staff member has collected your payment first.
      </p>

      <!-- Action Buttons -->
      <div class="space-y-3">
        <button
          on:click={async () => {
            showLeaveWarningModal = false;
            isReturnToMenuLoading = true;
            try {
              let orderUrl;
              if (eventId) {
                orderUrl = tableCodeParam ? 
                  `/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                  `/events/${eventId}/fnb-menu`;
              } else {
                orderUrl = tableCodeParam ? 
                  `/E-order?tableCode=${tableCodeParam}` : 
                  `/E-order`;
              }
              await goto(orderUrl);
            } finally {
              isReturnToMenuLoading = false;
            }
          }}
          class="w-full bg-yellow-600 text-white py-3 rounded-xl font-semibold hover:bg-yellow-700 transition-colors"
        >
          Yes, Return to Menu
        </button>
        <button
          on:click={() => {
            showLeaveWarningModal = false;
          }}
          class="w-full border-2 border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
        >
          No, Stay Here
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Hidden Receipt Element for Email Generation -->
{#if paymentStatus === 'paid' && orderData}
  <div bind:this={receiptElement} style="position: absolute; left: -9999px; top: 0; width: 400px; min-height: 600px; padding: 24px; background-color: #ffffff; color: #000000; font-family: Arial, sans-serif; box-sizing: border-box;">
    <!-- Header with Green Background -->
    <div style="background-color: #16a34a; color: #ffffff; padding: 16px; border-radius: 8px; margin-bottom: 16px; text-align: center; width: 100%; box-sizing: border-box;">
      <h1 style="font-size: 20px; font-weight: bold; margin: 0; text-align: center;">{vendorName || 'F&B Vendor'}</h1>
      <p style="font-size: 14px; color: #e5f3e5; margin: 4px 0 0 0; text-align: center;">{getEventLocation()}</p>
    </div>
    
    <!-- Order ID -->
    <div style="text-align: center; margin-bottom: 16px;">
      <p style="font-size: 14px; color: #666666; margin: 0;">Order ID</p>
      <p style="font-family: monospace; font-size: 18px; font-weight: 500; margin: 4px 0 0 0;">{paymentId}</p>
    </div>
    
    <!-- Date & Time -->
    <div style="text-align: center; margin-bottom: 24px;">
      <p style="font-size: 14px; color: #666666; margin: 0;">Order Date & Time</p>
      <p style="font-weight: 500; margin: 4px 0 0 0;">{orderData.createdAt ? formatDate(orderData.createdAt) : ''}</p>
      <p style="font-weight: 500; margin: 4px 0 0 0;">{orderData.createdAt ? formatTime(orderData.createdAt) : ''}</p>
    </div>
    
    <!-- Items List -->
    <div style="margin-bottom: 24px; width: 100%;">
      <h3 style="font-weight: 600; color: #000000; margin-bottom: 12px; font-size: 16px; text-align: left;">Items Ordered</h3>
      <div style="width: 100%;">
        {#each orderItems as item}
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; width: 100%; padding: 8px 0; border-bottom: 1px solid #f0f0f0;">
            <div style="flex: 1; margin-right: 16px;">
              <p style="font-size: 14px; font-weight: 500; margin: 0; color: #000000; line-height: 1.3;">{item.name}</p>
              <p style="font-size: 12px; color: #666666; margin: 4px 0 0 0;">Qty: {item.quantity}</p>
            </div>
            <div style="flex-shrink: 0; text-align: right;">
              <p style="font-size: 14px; font-weight: 500; color: #000000; margin: 0;">RM {(parseFloat(item.price.toString().replace('RM ', '')) * item.quantity).toFixed(2)}</p>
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
          <span style="font-size: 14px; color: #000000; font-weight: 500;">RM {subtotal.toFixed(2)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px; width: 100%;">
          <span style="font-size: 14px; color: #000000;">Service Fee (5%):</span>
          <span style="font-size: 14px; color: #000000; font-weight: 500;">RM {serviceFee.toFixed(2)}</span>
        </div>
        {#if promoDetails && promoDetails.discountApplied > 0}
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; width: 100%;">
            <span style="font-size: 14px; color: #3b82f6;">Promo Discount ({promoDetails.code}):</span>
            <span style="font-size: 14px; color: #3b82f6; font-weight: 500;">-RM {promoDetails.discountApplied.toFixed(2)}</span>
          </div>
        {/if}
        {#if pointsUsed > 0}
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; width: 100%;">
            <span style="font-size: 14px; color: #16a34a;">Loyalty Points ({pointsUsed} pts):</span>
            <span style="font-size: 14px; color: #16a34a; font-weight: 500;">-RM {pointsDiscount.toFixed(2)}</span>
          </div>
        {/if}
        <div style="display: flex; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 12px; margin-top: 12px; font-weight: bold; font-size: 18px; width: 100%;">
          <span style="color: #000000;">Total Paid:</span>
          <span style="color: #000000;">RM {totalAmount.toFixed(2)}</span>
        </div>
      </div>
    </div>
    
    <!-- Payment Details -->
    <div style="margin-bottom: 24px;">
      <h4 style="font-weight: 500; color: #000000; margin-bottom: 8px; font-size: 16px;">Payment Details</h4>
      <div style="font-size: 14px; color: #666666;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>Order ID:</span>
          <span style="font-family: monospace; color: #000000;">{paymentId}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>Status:</span>
          <span style="text-transform: capitalize; font-weight: 500; color: #16a34a;">Paid</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span>Amount:</span>
          <span style="font-weight: 500; color: #000000;">RM {totalAmount.toFixed(2)}</span>
        </div>
      </div>
    </div>
  </div>
{/if}