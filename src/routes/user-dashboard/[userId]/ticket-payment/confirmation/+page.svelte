<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { doc, updateDoc, db, getDoc } from '$lib/firebase';
  import { uploadTicketQRToStorage } from '$lib/utils';
  import { EmailService } from '$features/authentication/services/emailService';
  import { UserPromoService, type PromoEarnedNotification } from '$features/shared/services/userPromoService';
  import PromoEarnedNotificationComponent from '$features/shared/components/PromoEarnedNotification.svelte';
  import { authStore } from '$features/authentication/stores/authStore';
  import * as QRCode from 'qrcode';
  import { encryptData, decryptData } from '$features/shared/utils/encryption';
  import { calculatePointsEarnedDynamic } from '$features/profile/services/loyaltyPointsService';
  import { get } from 'svelte/store';

  let paymentId = $page.url.searchParams.get('payment_id') || '';
  let eventName = $page.url.searchParams.get('event') || 'Unknown Event';
  let eventType = $page.url.searchParams.get('type') || '';
  let userIdFromUrl = $page.url.searchParams.get('userId') || '';
  let ticketsParam = $page.url.searchParams.get('tickets') || '';
  let tickets: { name: string; price: string; quantity: number }[] = [];

  let qrDataUrl: string | null = null;
  let qrLoading = false;
  let qrError: string | null = null;
  let totalAmount: number = 0;
  let pointsEarned = 0;
  let pointsUsed = 0;
  let pointsDiscount = 0;
  let promoDetails: any = null;

  // Promo earned notifications
  let earnedPromos: PromoEarnedNotification[] = [];
  let showPromoNotification = false;

  // Parse tickets from URL with better error handling
  try {
    if (ticketsParam) {
      const parsedTickets = JSON.parse(ticketsParam);
      // Ensure each ticket has the required properties
      tickets = Array.isArray(parsedTickets) 
        ? parsedTickets.map(ticket => ({
            name: ticket?.name || 'General Admission',
            price: ticket?.price || 'RM0.00',
            quantity: ticket?.quantity || 1
          }))
        : [];
    }
  } catch (err) {
    console.error('Error parsing tickets from URL:', err);
    tickets = [];
  }


  async function generateAndSaveQR() {
    if (!paymentId) {
      return;
    }
    qrLoading = true;
    qrError = null;
    const docRef = doc(db, 'payments', paymentId);
    let base64QrDataUrl: string | null = null; // Store base64 separately
    
    try {
      // Always generate/upload QR if not present (for both paid and free events)
      let paymentSnap = await getDoc(docRef);
      let paymentData = paymentSnap.exists() ? paymentSnap.data() : null;
      let qrStorageUrl = paymentData && paymentData.qrCodeUrl ? paymentData.qrCodeUrl : null;
      if (!qrStorageUrl) {
        const qrPayload = {
          paymentId,
          timestamp: new Date().toISOString()
        };
        console.log('[DEBUG] QR payload before encryption:', qrPayload);
        const encrypted = encryptData(qrPayload);
        console.log('[DEBUG] Encrypted QR string:', encrypted);
        console.log('[DEBUG] Encrypted string length:', encrypted.length);
        
        // Test decryption immediately to verify it works
        const testDecrypt = decryptData(encrypted);
        console.log('[DEBUG] Test decryption result:', testDecrypt);
        
        // Generate base64 QR code
        base64QrDataUrl = await QRCode.toDataURL(encrypted, {
          width: 512,
          margin: 2,
          color: { dark: '#1F2937', light: '#ffffff00' }
        });
        console.log('[DEBUG] Generated base64 QR code, length:', base64QrDataUrl.length);
        
        // Try to upload to storage for display on page
        // If storage fails, we'll use base64 directly (it's already stored in base64QrDataUrl)
        try {
          qrStorageUrl = await uploadTicketQRToStorage(base64QrDataUrl, paymentId.slice(0, 8));
          console.log('[DEBUG] Uploaded QR to storage:', qrStorageUrl);
        } catch (uploadError) {
          console.warn('[DEBUG] Storage upload failed, will use base64 directly:', uploadError);
          // Use base64 as fallback
          qrStorageUrl = base64QrDataUrl;
        }
        
        // Update payment document with QR info and appropriate status
        const updateData: any = {
          qrCodeUrl: qrStorageUrl, // This will be either Storage URL or base64
          qrGeneratedAt: new Date().toISOString()
        };
        
        // Set status based on event type
        if (paymentData?.status === 'free') {
          updateData.status = 'free'; // Keep free status
        } else {
          updateData.status = 'paid'; // Set paid status for paid events
        }
        
        await updateDoc(docRef, updateData);
        console.log('[DEBUG] Updated payment doc with QR info');
      } else {
        // QR already exists, need to regenerate base64 for email
        console.log('[DEBUG] QR already exists in storage, regenerating base64 for email');
        const qrPayload = {
          paymentId,
          timestamp: new Date().toISOString()
        };
        const encrypted = encryptData(qrPayload);
        base64QrDataUrl = await QRCode.toDataURL(encrypted, {
          width: 512,
          margin: 2,
          color: { dark: '#1F2937', light: '#ffffff00' }
        });
        console.log('[DEBUG] Regenerated base64 QR code for existing payment');
      }

      // Ensure payment doc has qrCodeUrl before sending email
      let confirmedPaymentData = null;
      for (let i = 0; i < 10; i++) {
        const snap = await getDoc(docRef);
        confirmedPaymentData = snap.exists() ? snap.data() : null;
        if (confirmedPaymentData && confirmedPaymentData.qrCodeUrl) {
          break;
        }
        await new Promise(res => setTimeout(res, 300));
      }
      if (!confirmedPaymentData || !confirmedPaymentData.qrCodeUrl) {
        console.error('[DEBUG] QR code URL not confirmed in Firestore, aborting email send.');
        return;
      }

      // Set display QR to storage URL (for page display)
      qrDataUrl = confirmedPaymentData.qrCodeUrl;
      
      // Store the total amount for display
      totalAmount = confirmedPaymentData.amount || 0;
      
      // Store loyalty points information for display
      pointsEarned = confirmedPaymentData.loyaltyPointsEarned || 0;
      pointsUsed = confirmedPaymentData.pointsUsed || 0;
      pointsDiscount = confirmedPaymentData.pointsDiscount || 0;

      // Store promo details for display
      if (confirmedPaymentData.promoDetails) {
        promoDetails = confirmedPaymentData.promoDetails;
      } else if (confirmedPaymentData.usedPromoCode) {
        // Fallback: create basic promo details if only code is available
        promoDetails = {
          code: confirmedPaymentData.usedPromoCode,
          discountApplied: confirmedPaymentData.promoDiscount || 0,
          promoKind: 'spend_and_save'
        };
      }

      // Only check/send email after QR is confirmed and if not already sent
      if (!confirmedPaymentData.emailSent && confirmedPaymentData.qrCodeUrl) {
        console.log('[DEBUG] About to send email with QR code');
        console.log('[DEBUG] QR Code URL from Firestore:', confirmedPaymentData.qrCodeUrl);
        
        console.log('[DEBUG] Calling EmailService.sendTicketConfirmation with:', {
          email: confirmedPaymentData.email,
          orderId: paymentId,
          qrCodeUrl: confirmedPaymentData.qrCodeUrl
        });
        
        await EmailService.sendTicketConfirmation({
          email: confirmedPaymentData.email,
          event: confirmedPaymentData.event,
          tickets: confirmedPaymentData.ticketDetails,
          amount: confirmedPaymentData.amount,
          userName: confirmedPaymentData.name,
          orderId: paymentId,
          eventDate: confirmedPaymentData.eventDate,
          qrCodeUrl: confirmedPaymentData.qrCodeUrl // Firebase Storage URL only
        });
        
        console.log('[DEBUG] EmailService.sendTicketConfirmation completed');
        
        // Mark email as sent to prevent duplicate sends
        await updateDoc(docRef, { emailSent: true });
        console.log('[DEBUG] Email sent and marked as sent in database');
      } else if (!confirmedPaymentData.emailSent && !confirmedPaymentData.qrCodeUrl) {
        console.log('[DEBUG] Cannot send email: QR code not available in payment data');
      } else {
        console.log('[DEBUG] Email already sent for this order, skipping send.');
      }

      // QR code generation and email sending complete
      console.log('[DEBUG] QR code and email processing completed successfully');
      
    } catch (error) {
      qrError = 'Failed to generate QR code.';
      console.error('[DEBUG] Error in generateAndSaveQR:', error);
    } finally {
      qrLoading = false;
      
      // IMPORTANT: Only check for earned promos AFTER QR generation is complete (success or failure)
      // This ensures the receipt/QR is processed before awarding promos
      try {
        const auth = get(authStore);
        if (auth?.user?.uid && !qrError) {
          console.log('[DEBUG] QR generation completed successfully, now checking for earned promos...');
          // Get the payment data again to ensure we have the eventId and originalAmount
          const docRef = doc(db, 'payments', paymentId);
          const paymentSnapshot = await getDoc(docRef);
          if (paymentSnapshot.exists()) {
            const paymentData = paymentSnapshot.data();
            // Use originalAmount (before discounts) for spend & earn eligibility
            const eligibilityAmount = paymentData.originalAmount || paymentData.amount || totalAmount;
            console.log('[DEBUG] Using eligibility amount:', eligibilityAmount, '(originalAmount for spend & earn)');
            await checkEarnedPromos(auth.user.uid, eligibilityAmount, paymentData.eventId);
          }
        } else if (qrError) {
          console.log('[DEBUG] QR generation failed, skipping promo check');
        }
      } catch (promoError) {
        console.error('[DEBUG] Error checking earned promos (non-critical):', promoError);
        // Don't show error to user, this is a bonus feature
      }
    }
  }

  function returnToHome() {
    goto(`/user-dashboard/${userIdFromUrl}/events`);
  }

  async function checkEarnedPromos(userId: string, orderValue: number, eventId: string) {
    try {
      console.log('[DEBUG] 🎯 PROMO CHECK PHASE: Receipt completed, now checking for earned promos...');
      console.log('[DEBUG] checkEarnedPromos called with:', { userId, orderValue, eventId });
      
      // Check for next_purchase promos based on spending
      const newPromos = await UserPromoService.checkAndAwardNextPurchasePromos(
        userId,
        orderValue,
        { applicationType: 'event_tickets', eventId }
      );

      console.log('[DEBUG] Received newPromos:', newPromos);

      if (newPromos.length > 0) {
        earnedPromos = newPromos;
        console.log('[DEBUG] 🎉 PROMO AWARDED: Setting showPromoNotification to true');
        // Show notification after a slight delay for better UX
        setTimeout(() => {
          showPromoNotification = true;
          console.log('[DEBUG] 📱 NOTIFICATION SHOWN: Popup should now be visible');
        }, 1000); // Reduced delay since QR is already generated
      } else {
        console.log('[DEBUG] ❌ NO PROMOS: No new promos earned');
      }
    } catch (error) {
      console.error('Error checking earned promos:', error);
      // Don't show error to user, just log it
    }
  }

  function handlePromoNotificationClose() {
    showPromoNotification = false;
  }

  function handleViewPromos() {
    showPromoNotification = false;
    const auth = get(authStore);
    if (auth?.user?.uid) {
      goto(`/user-dashboard/${auth.user.uid}/profile/promocodes`);
    }
  }

  async function fetchPaymentData() {
    if (!paymentId) {
      return;
    }
    
    try {
      const docRef = doc(db, 'payments', paymentId);
      const paymentSnap = await getDoc(docRef);
      if (paymentSnap.exists()) {
        const paymentData = paymentSnap.data();
        totalAmount = paymentData.amount || 0;
        // Load loyalty points information
        pointsEarned = paymentData.loyaltyPointsEarned || 0;
        pointsUsed = paymentData.pointsUsed || 0;
        pointsDiscount = paymentData.pointsDiscount || 0;
        promoDetails = paymentData.promoDetails || null;
        
        // If points earned is not in the database but totalAmount > 0, calculate it
        if (!pointsEarned && totalAmount > 0) {
          try {
            pointsEarned = await calculatePointsEarnedDynamic(totalAmount);
          } catch (error) {
            console.error('Error calculating points earned:', error);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching payment data:', error);
    }
  }

  onMount(() => {
    // Always fetch payment data and generate QR for both free and paid events
    fetchPaymentData();
    generateAndSaveQR();
  });
</script>

<div class="min-h-screen bg-gray-50 flex flex-col">
  <main class="flex-1 w-full p-6 pt-20">
    <!-- Mobile View (< 768px) - Original Single Column Design -->
    <div class="block md:hidden max-w-md mx-auto">
      <div class="bg-white rounded-xl shadow-md p-4">
        <div class="text-center">
          <div class="mx-auto flex items-center justify-center h-10 w-10 rounded-full bg-green-100 mb-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <h1 class="text-xl font-bold text-gray-800 mb-1">
            {eventType === 'free' ? 'Ticket Reserved!' : 'Ticket Confirmed!'}
          </h1>
          <p class="text-sm text-gray-600 mb-3">
            {eventType === 'free'
              ? "Great! Your complimentary ticket has been successfully reserved. You're all set for the event!"
              : "Thank you for your purchase! Your payment has been processed successfully."
            }
          </p>
          
          <!-- Payment/Reservation Reference -->
          {#if paymentId}
            <div class="bg-blue-50 border border-blue-200 rounded-lg p-2 mb-3">
              <div class="flex items-center justify-center gap-2">
                <svg class="w-4 h-4 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M4 4a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H4zm2 6a2 2 0 104 0 2 2 0 00-4 0zm8-2a2 2 0 11-4 0 2 2 0 014 0z" clip-rule="evenodd" />
                </svg>
                <div class="text-center">
                  <p class="text-xs text-blue-600 font-medium">
                    {eventType === 'free' ? 'Reservation ID' : 'Order ID'}
                  </p>
                  <p class="text-sm font-mono font-bold text-blue-800">{paymentId}</p>
                </div>
              </div>
            </div>
          {/if}
        </div>

        <!-- Order Summary -->
        <div class="bg-gray-50 rounded-lg p-3 mb-2">
          <h2 class="text-base font-medium mb-2 text-center">Order Summary</h2>
          <div class="flex justify-between mb-1 text-sm">
            <span class="text-gray-600">Event: </span>
            <span class="font-medium">{eventName}</span>
          </div>
          {#if tickets.length > 0}
            {#each tickets as ticket}
              <div class="flex justify-between mb-2 text-sm">
                <span class="text-gray-600">{ticket.name}:</span>
                <span class="font-medium">{ticket.quantity} x {ticket.price}</span>
              </div>
            {/each}
          {:else}
            <div class="flex justify-between mb-2 text-sm">
              <span class="text-gray-600">General Admission:</span>
              <span class="font-medium">1 ticket</span>
            </div>
          {/if}
          
          {#if promoDetails && promoDetails.discountApplied > 0}
            <div class="bg-green-50 border border-green-200 rounded-lg p-2 mb-2 mt-1">
              <div class="flex items-center justify-between mb-2">
                <div class="flex items-center space-x-2">
                  <svg class="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V4a2 2 0 00-2-2H6zm1 2a1 1 0 000 2h6a1 1 0 100-2H7zm6 7a1 1 0 011 1v3a1 1 0 11-2 0v-3a1 1 0 011-1zm-3 3a1 1 0 100 2h.01a1 1 0 100-2H10zm-4 1a1 1 0 011-1h.01a1 1 0 110 2H7a1 1 0 01-1-1zm1-4a1 1 0 100 2h.01a1 1 0 100-2H7zm2 0a1 1 0 100 2h.01a1 1 0 100-2H9z" clip-rule="evenodd" />
                  </svg>
                  <span class="font-medium text-green-800">Promo Applied: {promoDetails.code}</span>
                </div>
                <span class="bg-green-600 text-white px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                  {#if promoDetails.promoKind === 'percentage'}
                    {promoDetails.discountValue}% OFF
                  {:else if promoDetails.promoKind === 'fixed'}
                    RM{promoDetails.discountValue} OFF
                  {:else if promoDetails.promoKind === 'bogo'}
                    {#if (promoDetails.bogoBuyQty || 1) === 1 && (promoDetails.bogoFreeQty || 1) === 1}
                      BUY 1 FREE 1
                    {:else}
                      <span class="whitespace-normal text-center leading-tight">
                        BUY {promoDetails.bogoBuyQty || 1}<br/>FREE {promoDetails.bogoFreeQty || 1}
                      </span>
                    {/if}
                  {:else if promoDetails.promoKind === 'flash'}
                    FLASH SALE
                  {:else if promoDetails.promoKind === 'first_time'}
                    FIRST TIME
                  {:else}
                    DISCOUNT
                  {/if}
                </span>
              </div>
              
              {#if promoDetails.description}
                <p class="text-sm text-green-700 mb-2">{promoDetails.description}</p>
              {/if}
              
              {#if promoDetails.promoKind === 'bogo' && promoDetails.freeItems && promoDetails.freeItems.length > 0}
                <div class="text-sm text-gray-700 space-y-1">
                  <div class="font-medium">Buy {promoDetails.bogoBuyQty || 1} Free {promoDetails.bogoFreeQty || 1}</div>
                  {#each (promoDetails.freeItems || []) as f}
                    <div class="flex justify-between">
                      <span class="text-gray-600">Free {f?.name || 'Item'}</span>
                      <span class="text-gray-600">{f?.quantity || 0} x RM{f?.unitPrice || 0}</span>
                    </div>
                  {/each}
                </div>
              {/if}
              
              <div class="flex justify-between items-center pt-2 border-t border-green-200">
                <span class="font-medium text-green-800">Total Discount</span>
                <span class="font-bold text-green-800 text-lg">-RM{(promoDetails.discountApplied || 0).toFixed(2)}</span>
              </div>
            </div>
          {/if}
          
          {#if eventType !== 'free'}
            <div class="border-t border-gray-300 mt-4 pt-4 space-y-3">
              {#if pointsUsed > 0}
                <div class="flex justify-between text-base">
                  <span class="text-green-600">Loyalty Points ({pointsUsed} pts)</span>
                  <span class="text-green-600 font-medium">-RM{pointsDiscount.toFixed(2)}</span>
                </div>
              {/if}
              <div class="flex justify-between text-lg">
                <span class="text-gray-600 font-semibold">Total Paid:</span>
                <span class="font-semibold">
                  {#if totalAmount > 0}
                    RM{totalAmount.toFixed(2)}
                  {:else}
                    Loading...
                  {/if}
                </span>
              </div>
              
              {#if pointsEarned > 0}
                <div class="flex justify-between pt-1 text-sm">
                  <span class="text-green-600 font-medium">🎉 Points Earned</span>
                  <span class="text-green-600 font-semibold">+{pointsEarned} points</span>
                </div>
              {/if}
            </div>
          {/if}
        </div>

        <!-- QR Code Section -->
        <div class="mt-3 flex flex-col items-center">
          <h3 class="text-base font-bold text-gray-800 mb-2">
            {eventType === 'free' ? 'Your Entry QR Code' : 'Your Ticket QR Code'}
          </h3>
          {#if qrLoading}
            <div class="flex flex-col items-center gap-2">
              <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              <div class="text-gray-500 text-xs">Generating QR code...</div>
            </div>
          {:else if qrError}
            <div class="text-red-500 text-center">
              <svg class="w-10 h-10 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div class="text-base">{qrError}</div>
            </div>
          {:else if qrDataUrl}
            <img src={qrDataUrl} alt="{eventType === 'free' ? 'Entry' : 'Ticket'} QR Code" class="w-80 h-80 border-4 border-green-600 rounded-2xl bg-white shadow-2xl p-4" />
            <div class="text-sm text-gray-600 mt-4 font-medium text-center">
              Scan this QR code at the event entrance
              {eventType === 'free' ? ' for your complimentary entry' : ''}
            </div>
          {:else}
            <div class="text-gray-500 text-center">
              <svg class="w-10 h-10 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <div class="text-sm">Loading QR code...</div>
            </div>
          {/if}
        </div>

        <div class="flex flex-col gap-2 mt-3">
          <button 
            on:click={returnToHome}
            class="w-full py-2 text-sm text-blue-600 font-medium hover:text-blue-800 transition-colors"
          >
            Return to Events
          </button>
        </div>
      </div>
    </div>

    <!-- Tablet/Desktop View (>= 768px) -->
    <div class="hidden md:block">
      <div class="px-4">
        <!-- Success Header -->
        <div class="text-center mb-6 mt-6">
          <div class="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 mb-3">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <h1 class="text-2xl font-bold text-gray-800 mb-2">
            {eventType === 'free' ? 'Ticket Reserved!' : 'Ticket Confirmed!'}
          </h1>
          <p class="text-gray-600 mb-4">
            {eventType === 'free'
              ? "Great! Your complimentary ticket has been successfully reserved. You're all set for the event!"
              : "Thank you for your purchase! Your payment has been processed successfully."
            }
          </p>
          
          <!-- Payment/Reservation Reference -->
          {#if paymentId}
            <div class="bg-blue-50 border border-blue-200 rounded-lg p-3 inline-block">
              <div class="flex items-center justify-center gap-2">
                <svg class="w-4 h-4 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M4 4a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H4zm2 6a2 2 0 104 0 2 2 0 00-4 0zm8-2a2 2 0 11-4 0 2 2 0 014 0z" clip-rule="evenodd" />
                </svg>
                <div class="text-center">
                  <p class="text-xs text-blue-600 font-medium">
                    {eventType === 'free' ? 'Reservation ID' : 'Order ID'}
                  </p>
                  <p class="text-sm font-mono font-bold text-blue-800">{paymentId}</p>
                </div>
              </div>
            </div>
          {/if}
        </div>

        {#if eventType === 'free'}
          <!-- FREE EVENTS: Vertical Stack Layout -->
          <div class="max-w-4xl mx-auto space-y-6 mb-4">  <!-- Changed from max-w-md to max-w-lg -->
            <!-- Order Summary Card -->
            <div class="bg-white rounded-xl shadow-md p-6 w-full">  <!-- Added w-full -->
              <h2 class="text-xl font-semibold mb-4 text-center">Order Summary</h2>
              <div class="space-y-4">
                <div class="flex justify-between text-base">
                  <span class="text-gray-600">Event:</span>
                  <span class="font-medium text-right">{eventName}</span>
                </div>
                {#if tickets.length > 0}
                  {#each tickets as ticket}
                    <div class="flex justify-between text-base">
                      <span class="text-gray-600">{ticket.name}:</span>
                      <span class="font-medium">{ticket.quantity} x {ticket.price}</span>
                    </div>
                  {/each}
                {:else}
                  <div class="flex justify-between text-base">
                    <span class="text-gray-600">General Admission:</span>
                    <span class="font-medium">1 x RM 0</span>
                  </div>
                {/if}
                
                <!-- Total for free events -->
                <div class="border-t border-gray-300 mt-4 pt-4">
                  <div class="flex justify-between text-lg">
                    <span class="text-gray-600 font-semibold">Total:</span>
                    <span class="font-semibold">FREE</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- QR Code Card -->
            <div class="bg-white rounded-xl shadow-md p-6 flex flex-col items-center justify-center w-full">  <!-- Added w-full -->
              <h3 class="text-lg font-bold text-gray-800 mb-4">Your Entry QR Code</h3>
              {#if qrLoading}
                <div class="flex flex-col items-center gap-2 py-8">
                  <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  <div class="text-gray-500 text-sm">Generating QR code...</div>
                </div>
              {:else if qrError}
                <div class="text-red-500 text-center py-8">
                  <svg class="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div class="text-lg">{qrError}</div>
                </div>
              {:else if qrDataUrl}
                <img src={qrDataUrl} alt="Entry QR Code" class="w-64 h-64 border-4 border-green-600 rounded-2xl bg-white shadow-lg p-4" />
                <div class="text-sm text-gray-600 mt-4 font-medium text-center">
                  Scan this QR code at the event entrance for your complimentary entry
                </div>
              {:else}
                <div class="text-gray-500 text-center py-8">
                  <svg class="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <div>Loading QR code...</div>
                </div>
              {/if}
            </div>
          </div>
        {:else}
          <!-- PAID EVENTS: Original Two Column Layout -->
          <div class="grid grid-cols-2 gap-6 mb-4">
            <!-- LEFT: Order Summary -->
            <div class="bg-white rounded-xl shadow-md p-4">
              <h2 class="text-xl font-semibold mb-3 text-center">Order Summary</h2>
              <div class="flex justify-between mb-4 text-base">
                <span class="text-gray-600">Event: </span>
                <span class="font-medium">{eventName}</span>
              </div>
              {#if tickets.length > 0}
                {#each tickets as ticket}
                  <div class="flex justify-between mb-4 text-base">
                    <span class="text-gray-600">{ticket.name}:</span>
                    <span class="font-medium">{ticket.quantity} x {ticket.price}</span>
                  </div>
                {/each}
              {:else}
                <!-- fallback for old URLs -->
                <div class="flex justify-between mb-4 text-base">
                  <span class="text-gray-600">General Admission:</span>
                  <span class="font-medium">1 ticket</span>
                </div>
              {/if}
              <!-- Promo Code Discount Details -->
              {#if promoDetails && promoDetails.discountApplied > 0}
                <div class="bg-green-50 border border-green-200 rounded-lg p-4 mb-4 mt-2">
                  <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center space-x-2">
                      <svg class="w-5 h-5 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                        <path fill-rule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V4a2 2 0 00-2-2H6zm1 2a1 1 0 000 2h6a1 1 0 100-2H7zm6 7a1 1 0 011 1v3a1 1 0 11-2 0v-3a1 1 0 011-1zm-3 3a1 1 0 100 2h.01a1 1 0 100-2H10zm-4 1a1 1 0 011-1h.01a1 1 0 110 2H7a1 1 0 01-1-1zm1-4a1 1 0 100 2h.01a1 1 0 100-2H7zm2 0a1 1 0 100 2h.01a1 1 0 100-2H9z" clip-rule="evenodd" />
                      </svg>
                      <span class="font-medium text-green-800">Promo Applied: {promoDetails.code}</span>
                    </div>
                    <span class="bg-green-600 text-white px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                      {#if promoDetails.promoKind === 'percentage'}
                        {promoDetails.discountValue}% OFF
                      {:else if promoDetails.promoKind === 'fixed'}
                        RM{promoDetails.discountValue} OFF
                      {:else if promoDetails.promoKind === 'bogo'}
                        {#if (promoDetails.bogoBuyQty || 1) === 1 && (promoDetails.bogoFreeQty || 1) === 1}
                          BUY 1 FREE 1
                        {:else}
                          <span class="whitespace-normal text-center leading-tight">
                            BUY {promoDetails.bogoBuyQty || 1}<br/>FREE {promoDetails.bogoFreeQty || 1}
                          </span>
                        {/if}
                      {:else if promoDetails.promoKind === 'flash'}
                        FLASH SALE
                      {:else if promoDetails.promoKind === 'first_time'}
                        FIRST TIME
                      {:else}
                        DISCOUNT
                      {/if}
                    </span>
                  </div>
                  
                  {#if promoDetails.description}
                    <p class="text-sm text-green-700 mb-2">{promoDetails.description}</p>
                  {/if}
                  
                  {#if promoDetails.promoKind === 'bogo' && promoDetails.freeItems && promoDetails.freeItems.length > 0}
                    <div class="text-sm text-gray-700 space-y-1">
                      <div class="font-medium">Buy {promoDetails.bogoBuyQty || 1} Free {promoDetails.bogoFreeQty || 1}</div>
                      {#each (promoDetails.freeItems || []) as f}
                        <div class="flex justify-between">
                          <span class="text-gray-600">Free {f?.name || 'Item'}</span>
                          <span class="text-gray-600">{f?.quantity || 0} x RM{f?.unitPrice || 0}</span>
                        </div>
                      {/each}
                    </div>
                  {/if}
                  
                  <div class="flex justify-between items-center pt-2 border-t border-green-200">
                    <span class="font-medium text-green-800">Total Discount</span>
                    <span class="font-bold text-green-800 text-lg">-RM{(promoDetails.discountApplied || 0).toFixed(2)}</span>
                  </div>
                </div>
              {/if}
              
              {#if eventType !== 'free'}
                <div class="border-t border-gray-300 mt-4 pt-4 space-y-3">
                  {#if pointsUsed > 0}
                    <div class="flex justify-between text-base">
                      <span class="text-green-600">Loyalty Points ({pointsUsed} pts)</span>
                      <span class="text-green-600 font-medium">-RM{pointsDiscount.toFixed(2)}</span>
                    </div>
                  {/if}
                  <div class="flex justify-between text-lg">
                    <span class="text-gray-600 font-semibold">Total Paid:</span>
                    <span class="font-semibold">
                      {#if totalAmount > 0}
                        RM{totalAmount.toFixed(2)}
                      {:else}
                        Loading...
                      {/if}
                    </span>
                  </div>
                  
                  <!-- Points Earned -->
                  {#if pointsEarned > 0}
                    <div class="flex justify-between pt-2 text-base">
                      <span class="text-green-600 font-medium">🎉 Points Earned</span>
                      <span class="text-green-600 font-semibold">+{pointsEarned} points</span>
                    </div>
                  {/if}
                </div>
              {/if}
            </div>

            <!-- RIGHT: QR Code Section -->
            <div class="bg-white rounded-xl shadow-md p-4 flex flex-col items-center justify-center">
              <h3 class="text-base font-bold text-gray-800 mb-3">
                {eventType === 'free' ? 'Your Entry QR Code' : 'Your Ticket QR Code'}
              </h3>
              {#if qrLoading}
                <div class="flex flex-col items-center gap-2">
                  <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  <div class="text-gray-500 text-sm">Generating QR code...</div>
                </div>
              {:else if qrError}
                <div class="text-red-500 text-center">
                  <svg class="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div class="text-lg">{qrError}</div>
                </div>
              {:else if qrDataUrl}
                <img src={qrDataUrl} alt="{eventType === 'free' ? 'Entry' : 'Ticket'} QR Code" class="w-80 h-80 border-4 border-green-600 rounded-2xl bg-white shadow-2xl p-4" />
                <div class="text-sm text-gray-600 mt-4 font-medium text-center">
                  Scan this QR code at the event entrance
                  {eventType === 'free' ? ' for your complimentary entry' : ''}
                </div>
              {:else}
                <div class="text-gray-500 text-center">
                  <svg class="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <div>Loading QR code...</div>
                </div>
              {/if}
            </div>
          </div>
        {/if}

        <!-- Return Button -->
        <div class="max-w-md mx-auto">
          <button 
            on:click={returnToHome}
            class="w-full py-2.5 text-blue-600 font-medium hover:text-blue-800 transition-colors"
          >
            Return to Events
          </button>
        </div>
      </div>
    </div>
  </main>
</div>

<!-- Promo Earned Notification -->
<PromoEarnedNotificationComponent 
  bind:isVisible={showPromoNotification}
  notifications={earnedPromos}
  on:close={handlePromoNotificationClose}
  on:viewPromos={handleViewPromos}
/>