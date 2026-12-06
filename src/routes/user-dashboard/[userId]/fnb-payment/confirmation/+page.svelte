<script lang="ts">
    import { fly } from 'svelte/transition';
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { doc, getDoc, updateDoc, db } from '$lib/firebase';
    import { onMount, onDestroy } from 'svelte';
    import { onSnapshot } from 'firebase/firestore';
    import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
    import { cart } from '$features/fnb/stores/cartStore';
    import { awardLoyaltyPoints, calculatePointsEarnedDynamic } from '$features/profile/services/loyaltyPointsService';
    import { pendingOrders } from '$features/fnb/stores/pendingOrdersStore';
    
    // Payment status tracking
    let paymentStatus: 'processing' | 'pending' | 'paid' | 'failed' = 'processing';
    let paymentId = $page.url.searchParams.get('payment_id') || '';
    let paymentMethod = $page.url.searchParams.get('method') || '';
    let billplzId = $page.url.searchParams.get('billplz[id]') || '';
    let isPaidParam = $page.url.searchParams.get('billplz[paid]') === 'true';
    let error: string | null = null;
    let retryCount = 0;
    const maxRetries = 5;
    const retryDelay = 2000;
    
    // Order details
    let orderItems: {name: string, quantity: number, price: string}[] = [];
    let totalAmount = 0;
    let serviceFee = 0;
    let vendorName = '';
    let pointsEarned = 0;
    let orderData: any = null;
    
    // Loyalty points display
    let originalAmount = 0;
    let pointsUsed = 0;
    let pointsDiscount = 0;
    let subtotal = 0;
    let promoDetails: any = null;
  // Next-purchase promo notification
  // @ts-ignore: Prevent TypeScript from resolving the generated .d.svelte.ts file which requires --allowArbitraryExtensions
  import PromoEarnedNotificationComponent from '$features/shared/components/PromoEarnedNotification.svelte';
  import { UserPromoService, type PromoEarnedNotification } from '$features/shared/services/userPromoService';
  let earnedPromos: PromoEarnedNotification[] = [];
  let isBackButtonLoading = false;
  let isRetryPaymentLoading = false;
  let isReturnToMenuLoading = false;
  let isSubmitFeedbackLoading = false;
  let isDownloadReceiptLoading = false;
  let showPromoNotification = false;
    
    // Loyalty points tracking
    let pointsAlreadyAwarded = false;
    let isAwardingPoints = false;
    let isLoyaltyMember = false; // Track if user is a loyalty member
    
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
    let rating = 0;
    let hoverRating = 0;
    let feedback = '';
    let showLeaveWarningModal = false;
    let showFeedbackSuccess = false;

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

            // For cash and SPAY payments - use real-time listener or immediate check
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
            paymentStatus = paymentMethod === 'Cash' || paymentMethod === 'cash' ? 'pending' : 'failed';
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
          if (subtotal === 0 && originalAmount > 0) {
            subtotal = originalAmount / 1.05; // Reverse calculate subtotal
            serviceFee = originalAmount - subtotal; // Service fee is the difference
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
            userId: data.userId,
            method: paymentMethod === 'Spay' ? 'Spay' : 'Cash'
          });
        }

        // Remove from pending orders if payment is completed
        if (paymentStatus === 'paid') {
          pendingOrders.removeOrder(paymentId);
        }

        // Calculate and award loyalty points when payment is successful
        if (paymentStatus === 'paid' && data.userId && data.pointsAwarded !== true && !pointsAlreadyAwarded && !isAwardingPoints) {
          try {
            // First, check if user is a loyalty member
            const userDoc = await getDoc(doc(db, 'users', data.userId));
            if (!userDoc.exists()) {
              console.log('[F&B CONFIRMATION] User document not found');
              isAwardingPoints = false;
              return;
            }
            
            const userData = userDoc.data();
            isLoyaltyMember = userData.loyaltyMember === true;
            
            if (!isLoyaltyMember) {
              console.log('[F&B CONFIRMATION] User is not a loyalty member - skipping points awarding');
              pointsEarned = 0; // Don't show points for non-loyalty members
              isAwardingPoints = false;
              return;
            }
            
            // Set flag to prevent concurrent awarding
            isAwardingPoints = true;
            
            // Add a small delay to reduce race conditions
            await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));
            
            // Triple-check database state to prevent race conditions
            const paymentDoc = await getDoc(doc(db, 'fnbpayment', paymentId));
            if (paymentDoc.exists() && paymentDoc.data().pointsAwarded === true) {
              console.log('[F&B CONFIRMATION] Points already awarded in database (race condition prevented)');
              pointsAlreadyAwarded = true;
              pointsEarned = await calculatePointsEarnedDynamic(totalAmount); // Set for display
              isAwardingPoints = false;
              return;
            }
            
            // Check if transaction already exists
            const transactionId = `${data.userId}_${paymentId}`;
            const existingTransaction = await getDoc(doc(db, 'loyaltyTransactions', transactionId));
            if (existingTransaction.exists()) {
              console.log('[F&B CONFIRMATION] Transaction already exists (race condition prevented)');
              pointsAlreadyAwarded = true;
              pointsEarned = await calculatePointsEarnedDynamic(totalAmount); // Set for display
              isAwardingPoints = false;
              return;
            }
            
            // Calculate points earned based on CASH amount spent (final amount paid)
            // totalAmount already includes service fee and excludes points discount
            const pointsToAward = await calculatePointsEarnedDynamic(totalAmount);
            pointsEarned = pointsToAward;
            
            console.log(`[F&B CONFIRMATION] Attempting to award ${pointsToAward} loyalty points for F&B purchase`);
            console.log(`[F&B CONFIRMATION] Order ID: ${paymentId}, User ID: ${data.userId}`);
            
            // Award loyalty points (this has its own duplicate prevention)
            const success = await awardLoyaltyPoints(
              data.userId,
              pointsToAward,
              `F&B Purchase - ${vendorName}`,
              paymentId,
              eventId || undefined
            );
            
            if (success) {
              console.log(`[F&B CONFIRMATION] Successfully awarded ${pointsToAward} loyalty points for F&B purchase`);
              pointsAlreadyAwarded = true;
            } else {
              console.log('[F&B CONFIRMATION] Points awarding returned false (likely duplicate)');
              pointsAlreadyAwarded = true;
            }
          } catch (pointsError) {
            console.error('[F&B CONFIRMATION] Error awarding loyalty points:', pointsError);
            // Set points for display even if awarding failed
            pointsEarned = await calculatePointsEarnedDynamic(totalAmount);
          } finally {
            isAwardingPoints = false;
          }
        } else {
          // Check if user is a loyalty member for display purposes
          if (data.userId) {
            try {
              const userDoc = await getDoc(doc(db, 'users', data.userId));
              if (userDoc.exists()) {
                const userData = userDoc.data();
                isLoyaltyMember = userData.loyaltyMember === true;
                
                if (isLoyaltyMember) {
                  // Calculate points for display (even if not awarded) - based on final amount paid
                  pointsEarned = await calculatePointsEarnedDynamic(totalAmount);
                  // Check if points were already awarded in database
                  if (data.pointsAwarded === true) {
                    pointsAlreadyAwarded = true;
                  }
                } else {
                  // User is not a loyalty member, don't show points
                  pointsEarned = 0;
                }
              }
            } catch (error) {
              console.error('[F&B CONFIRMATION] Error checking user loyalty status:', error);
              pointsEarned = 0;
            }
          } else {
            pointsEarned = 0;
          }
        }

        // Check and award next-purchase promos (similar to ticket payment)
        try {
          const spend = (data.originalAmount || data.amount || 0);
          const userId = data.userId;
          if (userId && spend > 0) {
            const newPromos = await UserPromoService.checkAndAwardNextPurchasePromos(
              userId,
              spend,
              { applicationType: 'fnb', vendorId: data.vendorId }
            );
            if (newPromos && newPromos.length > 0) {
              earnedPromos = newPromos;
              setTimeout(() => (showPromoNotification = true), 1000);
            }
          }
        } catch (e) {
          console.warn('F&B: next-purchase award check failed', e);
        }

        // Send receipt email automatically if payment is successful and we have email
        if (paymentStatus === 'paid' && data.email) {
          console.log('Payment successful, preparing to send receipt email to:', data.email);
          // Wait for DOM to update and receipt to be rendered, then send email
          setTimeout(async () => {
            try {
              await loadHtml2Canvas();
              await sendReceiptEmail();
            } catch (emailError) {
              console.error('Error sending receipt email:', emailError);
              // Continue to mark order as visible even if email fails
            }
            
            // Mark order as visible to vendor after receipt is generated
            // This happens regardless of whether email was successful
            // Also ensure status is 'paid' (in case Billplz callback didn't fire on localhost)
            try {
              console.log('Marking order as visible to vendor:', paymentId);
              const updateData: any = {
                visibleToVendor: true,
                receiptGeneratedAt: new Date().toISOString()
              };
              
              // If payment is still processing (Billplz callback didn't fire), update to paid
              if (paymentStatus === 'processing' || paymentStatus === 'paid') {
                updateData.status = 'paid';
                updateData.paidAt = new Date().toISOString();
                console.log('Also updating status to paid (Billplz callback may not have fired)');
              }
              
              await updateDoc(doc(db, 'fnbpayment', paymentId), updateData);
              console.log('✅ Order marked as visible to vendor after receipt generation');
            } catch (error) {
              console.error('❌ Error marking order as visible to vendor:', error);
            }
          }, 1500); // Give extra time for DOM to fully render the receipt
        } else if (paymentStatus === 'paid' && !data.email) {
          // If no email but payment is successful, still mark as visible
          console.log('Payment successful but no email - marking order as visible to vendor');
          try {
            const updateData: any = {
              visibleToVendor: true,
              receiptGeneratedAt: new Date().toISOString()
            };
            
            // Also ensure status is paid (in case callback didn't fire)
            updateData.status = 'paid';
            updateData.paidAt = new Date().toISOString();
            
            await updateDoc(doc(db, 'fnbpayment', paymentId), updateData);
            console.log('✅ Order marked as visible to vendor (no email case)');
          } catch (error) {
            console.error('❌ Error marking order as visible to vendor:', error);
          }
        }
        }
      } catch (err) {
        console.error('Failed to fetch order details:', err);
      }
    }

    function setRating(value: number) {
      rating = value;
    }
    
    async function submitFeedback() {
      isSubmitFeedbackLoading = true;
      try {
        // Simulate processing
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Show success message on interface
        showFeedbackSuccess = true;
        
        // Reset feedback form
        rating = 0;
        feedback = '';
        
        // Auto-hide success message after 3 seconds
        setTimeout(() => {
          showFeedbackSuccess = false;
        }, 3000);
      } catch (error) {
        console.error('Failed to submit feedback:', error);
      } finally {
        isSubmitFeedbackLoading = false;
      }
    }

    function closeModal() {
      isVisible = false;
      setTimeout(() => {
        goto('/profile/orders/fnb');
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

<div class="fixed inset-0 z-50 overflow-y-auto">
  <!-- Overlay -->
  <div
    class="fixed inset-0 bg-black/30 transition-opacity duration-300 ease-out"
    class:opacity-100={isVisible}
    class:opacity-0={!isVisible}
    role="button"
    tabindex="0"
    on:click={closeModal}
    on:keydown={(e) => e.key === 'Enter' || e.key === ' ' ? closeModal() : null}
  ></div>

  {#if error || paymentStatus === 'failed'}
    <!-- Error State with Order Details -->
    <div
      class="relative w-full max-w-md mx-auto mt-8 bg-white rounded-lg shadow-xl overflow-y-auto max-h-[90vh]"
      in:fly={{ y: 0, duration: 300 }}
      out:fly={{ y: -100, duration: 200 }}
    >
      <!-- Back Button -->
      <div class="absolute top-4 left-4 z-10">
        <button 
          on:click={async () => {
            isBackButtonLoading = true;
            try {
              const userId = $page.params.userId;
              const paymentUrl = `/user-dashboard/${userId}/fnb-payment`;
              const params = new URLSearchParams();
              if (tableCodeParam) params.set('tableCode', tableCodeParam);
              if (vendorIdParam) params.set('vendorId', vendorIdParam);
              const finalUrl = params.toString() ? `${paymentUrl}?${params.toString()}` : paymentUrl;
              await goto(finalUrl);
            } finally {
              isBackButtonLoading = false;
            }
          }}
          disabled={isBackButtonLoading}
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Go back to payment"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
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
              const userId = $page.params.userId;
              const paymentUrl = `/user-dashboard/${userId}/fnb-payment`;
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
              const userId = $page.params.userId;
              let orderUrl;
              if (eventId) {
                orderUrl = tableCodeParam ? 
                  `/user-dashboard/${userId}/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                  `/user-dashboard/${userId}/events/${eventId}/fnb-menu`;
              } else {
                orderUrl = tableCodeParam ? 
                  `/user-dashboard/${userId}/E-order?tableCode=${tableCodeParam}` : 
                  `/user-dashboard/${userId}/E-order`;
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
      class="relative w-full max-w-md mx-auto mt-8 bg-white rounded-t-3xl shadow-xl overflow-y-auto max-h-[90vh]"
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
      class="relative w-full max-w-md mx-auto mt-8 bg-white rounded-lg shadow-xl"
      in:fly={{ y: 0, duration: 300 }}
      out:fly={{ y: -100, duration: 200 }}
    >
      <!-- Back Button -->
      <div class="absolute top-4 left-4">
        <button 
          on:click={async () => {
            isBackButtonLoading = true;
            try {
              const userId = $page.params.userId;
              console.log('Back button clicked. Current values:', { eventId, tableCodeParam, userId });
              let orderUrl;
              if (eventId) {
                // Navigate to proper FNB menu with eventId
                orderUrl = tableCodeParam ? 
                  `/user-dashboard/${userId}/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                  `/user-dashboard/${userId}/events/${eventId}/fnb-menu`;
              } else {
                // Fallback to E-order page
                orderUrl = tableCodeParam ? 
                  `/user-dashboard/${userId}/E-order?tableCode=${tableCodeParam}` : 
                  `/user-dashboard/${userId}/E-order`;
              }
              console.log('Navigating to:', orderUrl);
              await goto(orderUrl);
            } finally {
              isBackButtonLoading = false;
            }
          }}
          disabled={isBackButtonLoading}
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Go back"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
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
          {#if orderData?.email && paymentMethod !== 'Spay'}
            A confirmation email has been sent to your email.
          {/if}
        </p>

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
            
            <!-- Points Earned - Only show for loyalty members -->
            {#if pointsEarned > 0 && isLoyaltyMember}
              <div class="flex justify-between pt-2">
                <span class="text-sm text-green-600 font-medium">🎉 Points Earned</span>
                <span class="text-sm text-green-600 font-semibold">+{pointsEarned} points</span>
              </div>
            {/if}
          </div>
        </div>

        <!-- Rating Section -->
        <div class="mb-6">
          <h4 class="text-base font-medium text-gray-900 mb-3 text-center">Rate Your Experience</h4>
          
          <!-- Success Message -->
          {#if showFeedbackSuccess}
            <div class="mb-4 bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg animate-fade-in">
              <div class="flex items-center">
                <svg class="w-5 h-5 text-green-500 mr-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
                <p class="text-sm font-medium text-green-800">
                  Thank you for your feedback! Your rating and comments have been submitted.
                </p>
              </div>
            </div>
          {/if}
          
          <!-- Star Rating -->
          <div class="flex justify-center gap-1 mb-4">
            {#each [1, 2, 3, 4, 5] as star}
              <button 
                class="text-2xl focus:outline-none transition-transform hover:scale-110"
                on:click={() => setRating(star)}
                on:mouseenter={() => hoverRating = star}
                on:mouseleave={() => hoverRating = 0}
              >
                <span class={
                  star <= (hoverRating || rating) 
                    ? "text-yellow-400" 
                    : "text-gray-300"
                }>
                  ★
                </span>
              </button>
            {/each}
          </div>
          
          <!-- Feedback Textarea -->
          <div class="mb-4">
            <label for="feedback-textarea" class="block text-sm font-medium text-gray-700 mb-2">Your Feedback (Optional)</label>
            <textarea 
              id="feedback-textarea"
              bind:value={feedback}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" 
              rows="3" 
              placeholder="Share your experience..."></textarea>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="space-y-3">
          <button
            on:click={submitFeedback}
            disabled={isSubmitFeedbackLoading}
            class="w-full bg-blue-600 text-white py-3 rounded-md font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {#if isSubmitFeedbackLoading}
              <span class="flex items-center justify-center gap-2">
                <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="m12 2a10 10 0 0 0-10 10h4a6 6 0 0 1 6-6v-4z"></path>
                </svg>
                Submitting...
              </span>
            {:else}
              Submit Feedback
            {/if}
          </button>
          
          <button
            on:click={async () => {
              isReturnToMenuLoading = true;
              try {
                const userId = $page.params.userId;
                console.log('Return to Vendor Menu clicked. Current values:', { eventId, tableCodeParam, userId });
                let orderUrl;
                if (eventId) {
                  // Navigate to proper FNB menu with eventId
                  orderUrl = tableCodeParam ? 
                    `/user-dashboard/${userId}/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                    `/user-dashboard/${userId}/events/${eventId}/fnb-menu`;
                } else {
                  // Fallback to E-order page
                  orderUrl = tableCodeParam ? 
                    `/user-dashboard/${userId}/E-order?tableCode=${tableCodeParam}` : 
                    `/user-dashboard/${userId}/E-order`;
                }
                console.log('Navigating to:', orderUrl);
                await goto(orderUrl);
              } finally {
                isReturnToMenuLoading = false;
              }
            }}
            disabled={isReturnToMenuLoading}
            class="w-full border border-gray-300 text-gray-700 py-3 rounded-md font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {#if isReturnToMenuLoading}
              <span class="flex items-center justify-center gap-2">
                <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="m12 2a10 10 0 0 0-10 10h4a6 6 0 0 1 6-6v-4z"></path>
                </svg>
                Loading...
              </span>
            {:else}
              Return to Vendor Menu
            {/if}
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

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
              const userId = $page.params.userId;
              let orderUrl;
              if (eventId) {
                orderUrl = tableCodeParam ? 
                  `/user-dashboard/${userId}/events/${eventId}/fnb-menu?tableCode=${tableCodeParam}` : 
                  `/user-dashboard/${userId}/events/${eventId}/fnb-menu`;
              } else {
                orderUrl = tableCodeParam ? 
                  `/user-dashboard/${userId}/E-order?tableCode=${tableCodeParam}` : 
                  `/user-dashboard/${userId}/E-order`;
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

<!-- Promo Earned Notification -->
<PromoEarnedNotificationComponent 
  bind:isVisible={showPromoNotification}
  notifications={earnedPromos}
  on:close={() => (showPromoNotification = false)}
  on:viewPromos={() => goto(`/user-dashboard/${$page.params.userId}/profile/promocodes`)}
/> 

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