<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { addDoc, collection, updateDoc, db, getDoc, doc, getDocs, query, where } from '$lib/firebase';
  import { EmailService, generateTicketConfirmationEmailHtml, generateTicketConfirmationEmailText } from '$features/authentication/services/emailService';
  import { goto } from '$app/navigation';
  import { 
    awardLoyaltyPoints, 
    calculatePointsEarnedDynamic, 
    getLoyaltyBalance, 
    redeemLoyaltyPoints, 
    pointsToMoneyDynamic,
    getMaxRedeemablePointsDynamic,
    type LoyaltyPointsAccount
  } from '$features/profile/services/loyaltyPointsService';
  import { LoyaltyPointsConfigService } from '$features/adminDashboard/services/loyaltyConfigService';
  import { authStore } from '$features/authentication/stores/authStore';
  import { get } from 'svelte/store';
  import { PromoCodeService } from '$features/shared/services/promoCodeService';
  import { UserPromoService } from '$features/shared/services/userPromoService';
  import type { PromoCode } from '$features/shared/types/promoCode';
  import { getEventById } from '$features/events/services/eventService';
  import type { AppEvent } from '$features/shared/types/event';

  type Category = {
    id: number;
    name: string;
    price: string;
    quantity: number;
  };

  // Get event details from URL
  let eventName = $page.url.searchParams.get('event') || "Sunset Music Festival";
  let eventType = $page.url.searchParams.get('type') || "festival";
  let tiersParam = $page.url.searchParams.get('tiers');
  let userIdFromUrl = '';
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      if (pathParts.length > 2) {
        userIdFromUrl = pathParts[2];
      }
    }
  }

  let categories: Category[] = [];
  let eventId = $page.url.searchParams.get('eventId') || '';
  function initializeEventType() {
    // Parse pricing tiers from the URL if available
    if (tiersParam) {
      try {
        const parsedTiers = JSON.parse(tiersParam);
        categories = parsedTiers.map((tier: { name: string; price: number }, idx: number): Category => ({
          id: idx + 1,
          name: tier.name,
          price: `RM ${tier.price}`,
          quantity: 0
        }));
      } catch (err) {
        categories = [{ id: 1, name: "General Admission", price: "RM 0", quantity: 1 }];
      }
    } else if (eventType === 'free') {
      categories = [{ id: 1, name: "General Admission", price: "RM 0", quantity: 1 }];
    } else {
      // fallback: single base price
      categories = [{ id: 1, name: "Regular", price: "RM 0", quantity: 0 }];
    }
    calculateTotal();
  }

  let totalPrice: number = 0;
  let showPaymentSection = false;
  let paymentSuccess = false;
  let selectedPaymentMethod = "";
  let showBillplzForm = false;
  let showSpayForm = false;
  let paymentReference = "";
  let processingPayment = false;
  let paymentMethod = "";
  let isBackButtonLoading = false;
  let isApplyPromoLoading = false;
  let isRemovePromoLoading = false;
  let isPayButtonLoading = false;

  let name = '';
  let email = '';
  let amount = '';
  let description = `Payment for ${eventName} tickets`;
  let isLoading = false;
  let error = '';

  // Loyalty points functionality
  let loyaltyAccount: LoyaltyPointsAccount | null = null;
  let availablePoints = 0;
  let usePoints = false;
  let maxRedeemablePoints = 0;
  let pointsDiscount = 0;
  let pointsValue = 0;
  let loyaltyLoading = false;
  let loyaltySystemActive = true;
  let isLoyaltyMember = false; // Track if user is a loyalty member
  let minimumRedemption = 100; // Minimum points required for redemption

  // Ticket limit
  const MAX_TICKETS = 8;
  let totalTickets = 0;
  $: totalTickets = categories.reduce((sum, cat) => sum + cat.quantity, 0);

  // Promo code state
  let promoCodeInput = '';
  let appliedPromo: PromoCode | null = null;
  let promoDiscount = 0;
  let promoApplying = false;
  let promoMessage = '';
  let promoErrorMsg = '';
  let eligiblePromos: PromoCode[] = [];
  let loadingEligible = false;
  let currentEvent: AppEvent | null = null;

  type FreeItem = { name: string; quantity: number; unitPrice: number };

  function computeBogoFreeItems(items: { name: string; price: string; quantity: number }[], buyQty: number, freeQty: number): FreeItem[] {
    const groupSize = buyQty + freeQty;
    if (groupSize <= 0) return [];
    const totalItems = items.reduce((s, it) => s + (it.quantity || 0), 0);
    const fullGroups = Math.floor(totalItems / groupSize);
    const freeItemsCount = fullGroups * freeQty;
    if (freeItemsCount <= 0) return [];
    // Sort categories by unit price ascending
    const cats = items.map(it => ({
      name: it.name,
      unitPrice: parseInt((it.price || 'RM 0').toString().split(' ')[1]) || 0,
      quantity: it.quantity || 0
    })).sort((a, b) => a.unitPrice - b.unitPrice);
    let remaining = freeItemsCount;
    const breakdown: FreeItem[] = [];
    for (const c of cats) {
      if (remaining <= 0) break;
      if (c.quantity <= 0) continue;
      const freeHere = Math.min(remaining, c.quantity);
      breakdown.push({ name: c.name, quantity: freeHere, unitPrice: c.unitPrice });
      remaining -= freeHere;
    }
    return breakdown;
  }

  // Calculate points value dynamically
  async function updatePointsValue() {
    if (availablePoints > 0) {
      pointsValue = await pointsToMoneyDynamic(availablePoints);
    } else {
      pointsValue = 0;
    }
  }

  // Reactive calculation when usePoints changes
  $: {
    if (usePoints !== undefined) {
      calculateTotal();
    }
  }
  
  // Hide payment section if no tickets selected
  $: {
    if (!categories.some(cat => cat.quantity > 0)) {
      showPaymentSection = false;
    }
  }
  
  // Automatically disable usePoints if below minimum threshold
  $: {
    if (availablePoints < minimumRedemption && usePoints) {
      usePoints = false;
    }
  }

  async function calculateTotal() {
    const subtotal = categories.reduce((sum, cat) => {
      const priceValue = parseInt(cat.price.split(' ')[1]) || 0;
      return sum + (priceValue * cat.quantity);
    }, 0);

    // Calculate maximum redeemable points and discount dynamically
    if (usePoints && availablePoints >= minimumRedemption && loyaltySystemActive && isLoyaltyMember) {
      try {
        maxRedeemablePoints = await getMaxRedeemablePointsDynamic(subtotal, availablePoints);
        pointsDiscount = await pointsToMoneyDynamic(maxRedeemablePoints);
      } catch (error) {
        console.error('Error calculating points:', error);
        maxRedeemablePoints = 0;
        pointsDiscount = 0;
      }
    } else {
      maxRedeemablePoints = 0;
      pointsDiscount = 0;
    }

    // Recompute promo discount if a promo is applied
    if (appliedPromo) {
      try {
        if ((appliedPromo as any).promoKind === 'bogo') {
          // Compute BOGO discount: free the cheapest items based on buy/free quantities
          const buyQty = (appliedPromo as any).bogoBuyQty || 1;
          const freeQty = (appliedPromo as any).bogoFreeQty || 1;
          const groupSize = buyQty + freeQty;
          // Flatten all items with unit prices
          const unitPrices: number[] = [];
          categories.forEach(cat => {
            const unit = parseInt(cat.price.split(' ')[1]) || 0;
            for (let i = 0; i < (cat.quantity || 0); i++) unitPrices.push(unit);
          });
          // Sort ascending to identify cheapest items for free
          unitPrices.sort((a, b) => a - b);
          const totalItems = unitPrices.length;
          if (totalItems >= groupSize && groupSize > 0) {
            const fullGroups = Math.floor(totalItems / groupSize);
            const freeItemsCount = fullGroups * freeQty;
            let discount = 0;
            for (let i = 0; i < freeItemsCount && i < unitPrices.length; i++) {
              discount += unitPrices[i];
            }
            promoDiscount = Math.min(discount, subtotal);
          } else {
            promoDiscount = 0;
          }
        } else if (appliedPromo.discountType === 'percentage') {
          let d = subtotal * (appliedPromo.discountValue / 100);
          if (appliedPromo.maxDiscount) d = Math.min(d, appliedPromo.maxDiscount);
          promoDiscount = Math.min(d, subtotal);
        } else {
          promoDiscount = Math.min(appliedPromo.discountValue, subtotal);
        }
      } catch (e) {
        promoDiscount = 0;
      }
    } else {
      promoDiscount = 0;
    }

    totalPrice = Math.max(0, subtotal - pointsDiscount - promoDiscount);
    amount = totalPrice.toString();
  }

  function handleQuantityChange(index: number, value: number) {
    if (value < 0) value = 0;
    
    // Calculate total tickets if this change is applied
    const otherTickets = categories.reduce((sum, cat, idx) => 
      idx === index ? sum : sum + cat.quantity, 0);
    const newTotal = otherTickets + value;
    
    // Enforce maximum ticket limit
    if (newTotal > MAX_TICKETS) {
      value = MAX_TICKETS - otherTickets;
      if (value < 0) value = 0;
    }
    
    categories[index].quantity = value;
    calculateTotal();
  }

  async function applyPromoCode() {
    promoMessage = '';
    promoErrorMsg = '';
    if (!promoCodeInput || !categories.some(c => c.quantity > 0)) {
      promoErrorMsg = 'Add at least 1 ticket and enter a code';
      return;
    }
    const subtotal = categories.reduce((sum, cat) => {
      const priceValue = parseInt(cat.price.split(' ')[1]) || 0;
      return sum + (priceValue * cat.quantity);
    }, 0);
    const uid = $authStore?.user?.uid || userIdFromUrl || '';
    if (!uid) {
      promoErrorMsg = 'Please login to apply a promo code';
      return;
    }
    isApplyPromoLoading = true;
    promoApplying = true;
    try {
      const result = await PromoCodeService.validatePromoCode(
        promoCodeInput,
        uid,
        subtotal,
        { applicationType: 'event_tickets', eventId }
      );
      if (!result.isValid || !result.promoCode) {
        promoErrorMsg = result.error || 'Invalid promo code';
        appliedPromo = null;
        promoDiscount = 0;
      } else {
        appliedPromo = result.promoCode;
        // compute discount as in calculateTotal for accuracy (including BOGO)
        if ((appliedPromo as any).promoKind === 'bogo') {
          // Use same logic as calculateTotal
          const buyQty = (appliedPromo as any).bogoBuyQty || 1;
          const freeQty = (appliedPromo as any).bogoFreeQty || 1;
          const groupSize = buyQty + freeQty;
          const unitPrices: number[] = [];
          categories.forEach(cat => {
            const unit = parseInt(cat.price.split(' ')[1]) || 0;
            for (let i = 0; i < (cat.quantity || 0); i++) unitPrices.push(unit);
          });
          unitPrices.sort((a, b) => a - b);
          const totalItems = unitPrices.length;
          
          // Check if cart meets BOGO minimum requirements
          if (totalItems < groupSize || groupSize <= 0) {
            // Not enough items for BOGO - show clear error message
            promoErrorMsg = `This is a Buy ${buyQty} Get ${freeQty} Free promotion. You need at least ${groupSize} tickets to use this code.`;
            appliedPromo = null;
            promoDiscount = 0;
          } else {
            // Calculate BOGO discount
            const fullGroups = Math.floor(totalItems / groupSize);
            const freeItemsCount = fullGroups * freeQty;
            let discount = 0;
            for (let i = 0; i < freeItemsCount && i < unitPrices.length; i++) {
              discount += unitPrices[i];
            }
            promoDiscount = Math.min(discount, subtotal);
            promoMessage = `Applied ${appliedPromo.code} - RM${promoDiscount.toFixed(2)}`;
            promoErrorMsg = '';
          }
        } else if (appliedPromo.discountType === 'percentage') {
          let d = subtotal * (appliedPromo.discountValue / 100);
          if (appliedPromo.maxDiscount) d = Math.min(d, appliedPromo.maxDiscount);
          promoDiscount = Math.min(d, subtotal);
          promoMessage = `Applied ${appliedPromo.code} - RM${promoDiscount.toFixed(2)}`;
          promoErrorMsg = '';
        } else {
          promoDiscount = Math.min(appliedPromo.discountValue, subtotal);
          promoMessage = `Applied ${appliedPromo.code} - RM${promoDiscount.toFixed(2)}`;
          promoErrorMsg = '';
        }
        
        // Only show success message if promo was successfully applied (not already set in BOGO error case)
        if (appliedPromo && !promoErrorMsg) {
          // Success message already set above for each case
        }
      }
      await calculateTotal();
    } catch (err) {
      console.error('Error applying promo code:', err);
      promoErrorMsg = err instanceof Error ? err.message : 'Failed to apply code';
      appliedPromo = null;
      promoDiscount = 0;
    } finally {
      promoApplying = false;
      isApplyPromoLoading = false;
    }
  }

  async function removePromoCode() {
    isRemovePromoLoading = true;
    try {
      appliedPromo = null;
      promoDiscount = 0;
      promoMessage = '';
      // keep input for user to tweak or clear
      await calculateTotal();
    } catch (error) {
      console.error('Error removing promo code:', error);
    } finally {
      isRemovePromoLoading = false;
    }
  }

  async function proceedToPayment() {
    isPayButtonLoading = true;
    try {
      if (
        eventType === 'free' &&
        categories.length === 1 &&
        categories[0].price === "RM 0"
      ) {
        // Process free ticket reservation
        await processFreeTicket();
        return;
      }
      showPaymentSection = true;
      setTimeout(() => {
        const paymentSection = document.getElementById('payment-section');
        if (paymentSection) paymentSection.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } finally {
      isPayButtonLoading = false;
    }
  }

  async function processFreeTicket() {
    try {
      processingPayment = true;
      paymentReference = `FREE-${Date.now().toString().slice(-8)}`;
      
      const selectedTickets = categories.filter(cat => cat.quantity > 0);
      
      // Create payment record for free event (for attendance tracking)
      const paymentRef = await addDoc(collection(db, 'payments'), {
        name: name || $authStore?.user?.displayName || 'Guest User',
        email: email || $authStore?.user?.email || '',
        amount: 0,
        originalAmount: 0,
        pointsUsed: 0,
        pointsDiscount: 0,
        usedPromoCode: null,
        promoDiscount: 0,
        promoDetails: null,
        description: `Free reservation for ${eventName}`,
        status: 'free', // Mark as free for attendance tracking
        paymentMethod: 'free',
        createdAt: new Date().toISOString(),
        event: eventName,
        userId: userIdFromUrl,
        ticketDetails: selectedTickets,
        eventDate: $page.url.searchParams.get('eventDate') || null,
        eventId: eventId
      });

      // Update payment record with Order ID (using document ID)
      await updateDoc(paymentRef, {
        billplzId: paymentRef.id, // Use Firestore document ID as Order ID
        paymentReference: paymentReference
      });

      paymentSuccess = true;
      goto(
        `/user-dashboard/${userIdFromUrl}/ticket-payment/confirmation?event=${encodeURIComponent(eventName)}&type=${eventType}&payment_id=${paymentRef.id}&userId=${userIdFromUrl}&tickets=${encodeURIComponent(JSON.stringify(selectedTickets))}`
      );
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to process free ticket reservation.';
      processingPayment = false;
    }
  }

  function selectPaymentMethod(method: string) {
    selectedPaymentMethod = method;
    showBillplzForm = method === 'Card';
    showSpayForm = method === 'Spay';
    paymentMethod = method;
    setTimeout(() => {
      const formElement = document.querySelector('.payment-form-container');
      if (formElement) {
        formElement.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest'
        });
      }
    }, 50);
  }

  async function getUserProfile(userId: string) {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      return userDoc.exists() ? userDoc.data() : null;
    } catch (error) {
      console.error('Error fetching user profile:', error);
      return null;
    }
  }

  async function confirmPayment() {
  processingPayment = true;
  await processPayment('Spay');
  }

  async function handleBillplzSubmit() {
    if (!name || !email || !amount) {
      error = 'Please fill in all fields';
      return;
    }
    isLoading = true;
    processingPayment = true;
    await processPayment('Billplz');
  }

  async function processPayment(method: 'Spay' | 'Billplz') {
  try {
    const selectedTickets = categories.filter(cat => cat.quantity > 0);
    const originalAmount = categories.reduce((sum, cat) => {
      const priceValue = parseInt(cat.price.split(' ')[1]) || 0;
      return sum + (priceValue * cat.quantity);
    }, 0);

    // Redeem loyalty points if being used (only for loyalty members with minimum points)
    let pointsRedeemed = 0;
    if (usePoints && maxRedeemablePoints > 0 && userIdFromUrl && isLoyaltyMember && availablePoints >= minimumRedemption) {
      try {
        await redeemLoyaltyPoints(
          userIdFromUrl,
          maxRedeemablePoints,
          'temp-ticket-payment', // Will be updated with actual payment ID
          `Ticket Purchase - ${eventName}`
        );
        pointsRedeemed = maxRedeemablePoints;
        console.log(`Redeemed ${pointsRedeemed} loyalty points for ticket purchase`);
      } catch (pointsError) {
        console.error('Error redeeming loyalty points for ticket purchase:', pointsError);
        // Don't fail the payment if points redemption fails
      }
    }

    // 1. Create payment document in Firestore
    // Prepare promo details (including BOGO breakdown) for receipt
    let promoDetails: any = null;
    let bogoFreeItems: FreeItem[] = [];
    if (appliedPromo) {
      if ((appliedPromo as any).promoKind === 'bogo') {
        const buyQty = (appliedPromo as any).bogoBuyQty || 1;
        const freeQty = (appliedPromo as any).bogoFreeQty || 1;
        bogoFreeItems = computeBogoFreeItems(selectedTickets, buyQty, freeQty);
        promoDetails = {
          code: appliedPromo.code,
          promoKind: 'bogo',
          bogoBuyQty: buyQty,
          bogoFreeQty: freeQty,
          // use computed discount if we applied it; otherwise, sum of free items for display-only
          discountApplied: promoDiscount > 0
            ? promoDiscount
            : bogoFreeItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0),
          freeItems: bogoFreeItems
        };
      } else {
        // Handle other promo types (spending-based, percentage, fixed amount, etc.)
        promoDetails = {
          code: appliedPromo.code,
          promoKind: (appliedPromo as any).promoKind || 'spend_and_save',
          discountType: (appliedPromo as any).discountType || 'percentage',
          discountValue: (appliedPromo as any).discountValue || 0,
          discountApplied: promoDiscount,
          minSpendAmount: (appliedPromo as any).minSpendAmount || 0,
          description: appliedPromo.description || `${appliedPromo.code} discount applied`
        };
      }
    }

    const paymentRef = await addDoc(collection(db, 'payments'), {
      name,
      email,
      amount: parseFloat(amount) || totalPrice,
      originalAmount: originalAmount,
      pointsUsed: pointsRedeemed,
      pointsDiscount: pointsDiscount,
      usedPromoCode: appliedPromo ? appliedPromo.code : null,
      promoDiscount: appliedPromo ? promoDiscount : 0,
      promoDetails,
      description: `Payment for ${eventName} tickets`,
      status: 'paid',
      paymentMethod: method,
      createdAt: new Date().toISOString(),
      event: eventName,
      userId: userIdFromUrl,
      ticketDetails: selectedTickets,
      eventDate: $page.url.searchParams.get('eventDate') || null
    });

    // Update payment record with actual payment reference
    if (pointsRedeemed > 0) {
      await updateDoc(paymentRef, {
        pointsTransactionId: paymentRef.id
      });
    }

    // 1.4 Record promo usage if applicable
    // For BOGO, record usage if free items were granted even when no monetary discount applied
    if (appliedPromo && appliedPromo.id && (
      promoDiscount > 0 || ((appliedPromo as any).promoKind === 'bogo' && bogoFreeItems.length > 0)
    )) {
      try {
        // Check if this is a one-time use promo
        const isOneTimeUse = appliedPromo.oneTimePerUser === true;
        await PromoCodeService.recordUsage(appliedPromo.id, appliedPromo.code, userIdFromUrl, paymentRef.id, promoDiscount, isOneTimeUse);
      } catch (usageErr) {
        console.error('Failed to record promo usage:', usageErr);
      }
    }

    // 1.6 Award next-purchase rewards - MOVED TO CONFIRMATION PAGE
    // Promos are now awarded AFTER receipt generation for better UX timing
    
    // 1.5. Award loyalty points for ticket purchase (based on amount actually paid)
    if (userIdFromUrl && totalPrice > 0 && loyaltySystemActive) {
      try {
        // First, check if user is a loyalty member
        const userDoc = await getDoc(doc(db, 'users', userIdFromUrl));
        if (!userDoc.exists()) {
          console.log('User document not found for loyalty points awarding');
        } else {
          const userData = userDoc.data();
          isLoyaltyMember = userData.loyaltyMember === true;
          
          if (!isLoyaltyMember) {
            console.log('User is not a loyalty member - skipping points awarding for ticket purchase');
          } else {
            const pointsToAward = await calculatePointsEarnedDynamic(totalPrice);
            
            if (pointsToAward > 0) {
              await awardLoyaltyPoints(
                userIdFromUrl,
                pointsToAward,
                `Ticket Purchase - ${eventName}`,
                paymentRef.id,
                $page.url.searchParams.get('eventId') || undefined
              );
              
              // Mark points as awarded in the payment record
              await updateDoc(paymentRef, {
                loyaltyPointsEarned: pointsToAward,
                pointsAwarded: true
              });
              
              console.log(`Successfully awarded ${pointsToAward} loyalty points for ticket purchase of RM${totalPrice.toFixed(2)}`);
            }
          }
        }
      } catch (pointsError) {
        console.error('Error awarding loyalty points for ticket purchase:', pointsError);
        // Don't fail the payment if points awarding fails
      }
    }

    // 2. Do NOT send confirmation email here. It will be sent after QR is generated in the confirmation page.

    // 3. Handle payment provider
    if (method === 'Billplz') {
      const response = await fetch('/api/create-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          amount: parseFloat(amount),
          description,
          callback_url: `${window.location.origin}/api/callback?payment_id=${paymentRef.id}`,
          redirect_url: `${window.location.origin}/user-dashboard/${userIdFromUrl}/ticket-payment/confirmation?payment_id=${paymentRef.id}&userId=${userIdFromUrl}&event=${encodeURIComponent(eventName)}&type=${eventType}&tickets=${encodeURIComponent(JSON.stringify(selectedTickets))}`
        })
      });

      if (!response.ok) throw new Error('Failed to create bill');
      const bill = await response.json();

      await updateDoc(paymentRef, {
        billplzId: bill.id,
        billplzUrl: bill.url
      });

      window.location.href = bill.url; // redirect to Billplz checkout
    } else {
      // Spay / direct payment
      paymentSuccess = true;
      goto(`/user-dashboard/${userIdFromUrl}/ticket-payment/confirmation?event=${encodeURIComponent(eventName)}&type=${eventType}&payment_id=${paymentRef.id}&userId=${userIdFromUrl}&tickets=${encodeURIComponent(JSON.stringify(selectedTickets))}`);
    }
    } catch (err) {
      error = err instanceof Error ? err.message : 'Payment failed. Please try again.';
    } finally {
      processingPayment = false;
      isLoading = false;
    }
  }

  onMount(async () => {
    initializeEventType();
    
    // Load event data to check end date
    if (eventId) {
      try {
        currentEvent = await getEventById(eventId);
      } catch (e) {
        console.warn('Failed to load event data:', e);
      }
    }
    
    // Fetch eligible promos for this user/event for quick selection
    try {
      const uid = $authStore?.user?.uid || userIdFromUrl;
      if (uid) {
        loadingEligible = true;
        
        // Check if user has used any promos before (for first_time promo filtering)
        const usageSnapshot = await getDocs(
          query(collection(db, 'promocode_usage'), where('userId', '==', uid))
        );
        const hasUsedAnyPromo = usageSnapshot.docs.length > 0;
        
        // Load both traditional promos and new user promos
        const [traditionalPromos, userPromos] = await Promise.all([
          PromoCodeService.getUserAvailablePromos(uid, { applicationType: 'event_tickets', eventId }),
          UserPromoService.getUserPromos(uid, { applicationType: 'event_tickets', eventId })
        ]);
        
        // Convert user promos to PromoCode format
        const convertedUserPromos = userPromos.map(up => ({
          id: up.id,
          code: up.promoCode,
          applicationType: up.promoType as 'event_tickets' | 'fnb' | 'both',
          discountType: up.discountType,
          discountValue: up.discountValue,
          description: up.description,
          expiryDate: up.expiryDate,
          isActive: up.isActive,
          eventId: up.eventId,
          eventTitle: up.eventTitle,
          vendorId: up.vendorId,
          promoKind: up.promoKind,
          bogoBuyQty: up.bogoBuyQty,
          bogoFreeQty: up.bogoFreeQty,
          maxDiscount: up.maxDiscount,
          minOrderValue: up.minOrderValue,
          flashStartAt: up.flashStartAt,
          flashEndAt: up.flashEndAt,
          isUniversal: up.isUniversal,
          // Add required PromoCode properties with defaults
          usedCount: 0,
          oneTimePerUser: false,
          createdBy: 'system',
          createdAt: up.createdAt,
          updatedAt: up.createdAt
        } as PromoCode));
        
        // Merge and deduplicate
        const allPromos = [...convertedUserPromos, ...traditionalPromos];
        const seen = new Set<string>();
        const now = new Date();
        eligiblePromos = allPromos.filter(promo => {
          // Filter out duplicates
          if (seen.has(promo.code)) return false;
          seen.add(promo.code);
          
          // Filter out inactive promos
          if (!promo.isActive) return false;
          
          // Filter out expired promos
          if (promo.expiryDate && new Date(promo.expiryDate) < now) return false;
          
          // Filter out if event has ended (even if promo has no expiry date)
          if (currentEvent?.endDate && new Date(currentEvent.endDate) < now) return false;
          
          // Filter out flash sales that haven't started or have ended
          const promoKind = (promo as any).promoKind;
          if (promoKind === 'flash') {
            const flashStart = (promo as any).flashStartAt;
            const flashEnd = (promo as any).flashEndAt;
            if (flashStart && new Date(flashStart) > now) return false;
            if (flashEnd && new Date(flashEnd) < now) return false;
          }
          
          // Filter out first_time promos if user has used any promo before
          if (promoKind === 'first_time' && hasUsedAnyPromo) return false;
          
          return true;
        });
      }
    } catch (e) {
      console.warn('Failed to load eligible promos:', e);
    } finally {
      loadingEligible = false;
    }
    
    // Check if loyalty system is active and get minimum redemption threshold
    try {
      const config = await LoyaltyPointsConfigService.getConfig();
      loyaltySystemActive = config.isActive;
      minimumRedemption = config.minimumRedemption;
      console.log('Loyalty system active:', loyaltySystemActive, 'Minimum redemption:', minimumRedemption);
    } catch (error) {
      console.error('Error checking loyalty system status:', error);
      loyaltySystemActive = false;
    }
    
    // Auto-fill email and name for authenticated users
    console.log('User dashboard ticket payment - checking auth store:', $authStore);
    if ($authStore.user) {
      // Check if user is a loyalty member first
      try {
        const userDoc = await getDoc(doc(db, 'users', $authStore.user.uid));
        if (userDoc.exists()) {
          const userData = userDoc.data();
          isLoyaltyMember = userData.loyaltyMember === true;
          console.log('User loyalty member status:', isLoyaltyMember);
        }
      } catch (error) {
        console.error('Error checking loyalty member status:', error);
        isLoyaltyMember = false;
      }

      // Load loyalty points if system is active AND user is a loyalty member
      if (loyaltySystemActive && isLoyaltyMember) {
        try {
          loyaltyLoading = true;
          loyaltyAccount = await getLoyaltyBalance($authStore.user.uid);
          availablePoints = loyaltyAccount?.availablePoints || 0;
          await updatePointsValue();
          console.log('Loaded loyalty points:', availablePoints);
        } catch (error) {
          console.error('Error loading loyalty points:', error);
          availablePoints = 0;
        } finally {
          loyaltyLoading = false;
        }
      } else if (!isLoyaltyMember) {
        console.log('User is not a loyalty member - skipping loyalty points loading');
        availablePoints = 0;
      }
      
      if (!email) {
        email = $authStore.user.email || '';
        console.log('Auto-filled email:', email);
      }
      
      // Auto-fill name from Firestore user profile
      if (!name) {
        try {
          const userDoc = await getDoc(doc(db, 'users', $authStore.user.uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            const firstName = userData.firstName || '';
            const lastName = userData.lastName || '';
            const fullName = `${firstName} ${lastName}`.trim();
            
            if (fullName) {
              name = fullName;
              console.log('Auto-filled name from Firestore:', name);
            } else if ($authStore.user.displayName) {
              name = $authStore.user.displayName;
              console.log('Auto-filled name with displayName:', name);
            } else if ($authStore.user.email) {
              name = $authStore.user.email.split('@')[0];
              console.log('Auto-filled name with email username:', name);
            }
          }
        } catch (err) {
          console.error('Error fetching user profile for name:', err);
          // Fallback to displayName or email username
          if ($authStore.user.displayName) {
            name = $authStore.user.displayName;
          } else if ($authStore.user.email) {
            name = $authStore.user.email.split('@')[0];
          }
        }
      }
    }
  });
</script>

<svelte:head>
  <title>City Services - Ticket Purchase</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</svelte:head>

<div class="min-h-screen bg-gray-50 flex flex-col pt-20">
  <!-- Header -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="flex items-center">
      <button
        on:click={async () => {
          isBackButtonLoading = true;
          try {
            history.back();
          } finally {
            setTimeout(() => isBackButtonLoading = false, 500);
          }
        }}
        disabled={isBackButtonLoading}
        class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Go back"
      >
        {#if isBackButtonLoading}
          <svg class="animate-spin w-6 h-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-xl font-bold text-gray-900 ml-1">Ticket Payment</h1>
    </div>
  </div>
  {#if processingPayment}
    <div class="fixed inset-0 bg-white bg-opacity-80 flex flex-col justify-center items-center z-50">
      <div class="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
      <p>Processing payment...</p>
    </div>
  {/if}
  <main class="flex-1 overflow-y-auto pb-24">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-5 border-b border-gray-100">
      <h2 class="text-xl font-semibold text-gray-900 mb-2">{eventName}</h2>
      <p class="text-sm text-gray-500">Select your ticket type and quantity</p>
    </div>
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-5">
      <div class="space-y-4">
        {#each categories as category, index}
          <div class="flex justify-between items-center p-4 border border-gray-200 rounded-lg">
            <div>
              <h3 class="font-medium text-gray-900">{category.name}</h3>
              <p class="text-sm text-gray-500">{category.price}</p>
            </div>
            <div class="flex items-center">
              <button
                class="w-8 h-8 border border-gray-300 bg-white text-gray-700 disabled:text-gray-300 rounded-l-md"
                on:click={() => handleQuantityChange(index, category.quantity - 1)}
                disabled={category.quantity <= 0}>
                −
              </button>
              <input
                type="text"
                inputmode="numeric"
                value={category.quantity}
                on:focus={(e) => {
                  const target = e.target as HTMLInputElement;
                  target.select();
                }}
                on:input={(e) => {
                  const target = e.target as HTMLInputElement;
                  let val = target.value;
                  // Only allow digits
                  val = val.replace(/\D/g, '');
                  // Remove leading zeros but keep at least one digit
                  val = val.replace(/^0+/, '') || '0';
                  // Update the input field immediately
                  target.value = val;
                  // Update the quantity with max ticket limit
                  let numVal = parseInt(val) || 0;
                  const otherTickets = categories.reduce((sum, cat, idx) => 
                    idx === index ? sum : sum + cat.quantity, 0);
                  if (otherTickets + numVal > MAX_TICKETS) {
                    numVal = MAX_TICKETS - otherTickets;
                    if (numVal < 0) numVal = 0;
                    target.value = numVal.toString();
                  }
                  category.quantity = numVal;
                  calculateTotal();
                }}
                on:blur={(e) => {
                  const target = e.target as HTMLInputElement;
                  // Ensure valid number on blur
                  const numVal = parseInt(target.value) || 0;
                  target.value = numVal.toString();
                  category.quantity = numVal;
                  calculateTotal();
                }}
                aria-label="Quantity for {category.name}"
                class="w-12 text-center mx-1 border-y border-gray-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500" />
              <button
                class="w-8 h-8 border border-gray-300 bg-white text-gray-700 disabled:text-gray-300 rounded-r-md"
                on:click={() => handleQuantityChange(index, category.quantity + 1)}
                disabled={totalTickets >= MAX_TICKETS}>
                +
              </button>
            </div>
          </div>
        {/each}
      </div>
      
      <!-- Ticket Limit Warning -->
      {#if totalTickets >= MAX_TICKETS}
        <div class="mt-4 p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2">
          <svg class="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
          </svg>
          <div>
            <p class="text-sm font-medium text-amber-800">Maximum ticket limit reached</p>
            <p class="text-xs text-amber-700 mt-1">You can purchase up to {MAX_TICKETS} tickets per transaction.</p>
          </div>
        </div>
      {/if}
      
      <!-- Loyalty Points Section -->
      {#if eventType !== 'free' && categories.some(c => c.quantity > 0) && isLoyaltyMember}
        <div class="mt-6 pt-6 border-t border-gray-200">
          <div class="flex items-center justify-between mb-3">
            <span class="text-gray-700 font-medium">Loyalty Points</span>
            {#if loyaltySystemActive}
              <span class="text-sm text-gray-500">{availablePoints} pts (RM{pointsValue.toFixed(2)})</span>
            {:else}
              <span class="text-sm text-red-500">System Disabled</span>
            {/if}
          </div>
          
          {#if loyaltySystemActive}
            {#if availablePoints >= minimumRedemption}
              <div class="flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-200">
                <label for="usePoints" class="text-sm text-green-700 font-medium cursor-pointer">Use points</label>
                <div class="relative">
                  <input 
                    type="checkbox" 
                    id="usePoints"
                    bind:checked={usePoints}
                    class="sr-only"
                  />
                  <label 
                    for="usePoints" 
                    class="flex items-center cursor-pointer"
                  >
                    <div class="relative">
                      <div class={`w-11 h-6 rounded-full transition-colors duration-200 ${
                        usePoints ? 'bg-green-500' : 'bg-gray-300'
                      }`}>
                        <div class={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${
                          usePoints ? 'translate-x-5' : 'translate-x-0'
                        }`}></div>
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            {:else if availablePoints > 0}
              <div class="flex items-center justify-center p-3 bg-amber-50 rounded-lg border border-amber-200">
                <div class="text-center">
                  <svg class="w-5 h-5 text-amber-500 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                  <p class="text-xs text-amber-700 font-medium">Not enough points to redeem</p>
                  <p class="text-xs text-amber-600">Minimum required: {minimumRedemption} points</p>
                  <p class="text-xs text-amber-500">You need {minimumRedemption - availablePoints} more points</p>
                </div>
              </div>
            {:else}
              <div class="flex items-center justify-center p-3 bg-gray-50 rounded-lg border border-gray-200">
                <div class="text-center">
                  <svg class="w-5 h-5 text-gray-400 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3-1.343-3-3s1.343-3 3-3 3 1.343 3 3-1.343 3-3 3z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14c-4.418 0-8 3.582-8 8h16c0-4.418-3.582-8-8-8z" />
                  </svg>
                  <p class="text-xs text-gray-500">No available points</p>
                  <p class="text-xs text-gray-400">Make purchases to earn points</p>
                </div>
              </div>
            {/if}
          {:else}
            <div class="flex items-center justify-center p-3 bg-gray-50 rounded-lg border border-gray-200">
              <div class="text-center">
                <svg class="w-5 h-5 text-gray-400 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
                <p class="text-xs text-gray-500">Loyalty points temporarily disabled</p>
              </div>
            </div>
          {/if}
        </div>
      {/if}

      {#if eventType !== 'free' && categories.some(c => c.quantity > 0)}
        <!-- Promo Code Section -->
        <div class="mt-6 pt-6 border-t border-gray-200">
          <div class="flex items-center justify-between mb-3">
            <span class="text-gray-700 font-medium">Promo Code</span>
            {#if appliedPromo}
              <button 
                type="button" 
                class="text-sm text-red-600 hover:underline disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1" 
                on:click={removePromoCode}
                disabled={isRemovePromoLoading}
              >
                {#if isRemovePromoLoading}
                  <svg class="animate-spin h-3 w-3 text-red-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                {/if}
                Remove
              </button>
            {/if}
          </div>
          <div class="flex gap-2">
            <input
              type="text"
              placeholder="Enter promo code"
              class="flex-1 p-2.5 border border-gray-300 rounded uppercase"
              bind:value={promoCodeInput}
              disabled={isApplyPromoLoading}
            />
            <button
              type="button"
              class="px-4 py-2.5 rounded text-white font-medium bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center min-w-[90px]"
              on:click={applyPromoCode}
              disabled={isApplyPromoLoading || !promoCodeInput}
            >
              {#if isApplyPromoLoading}
                <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                Apply
              {/if}
            </button>
          </div>
          {#if eligiblePromos.length > 0}
            <div class="mt-2">
              <div class="text-xs text-gray-500 mb-1">Available for you</div>
              <div class="flex flex-wrap gap-2">
                {#each eligiblePromos as ep}
                  <button 
                    type="button" 
                    class="px-2 py-1 text-xs rounded-full border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    on:click={() => { promoCodeInput = ep.code; applyPromoCode(); }}
                    disabled={isApplyPromoLoading}
                  >
                    {ep.code}
                  </button>
                {/each}
              </div>
            </div>
          {:else if loadingEligible}
            <div class="mt-2 text-xs text-gray-400">Loading your promos...</div>
          {/if}
          {#if promoMessage}
            <div class="mt-2 text-sm text-green-600">{promoMessage}</div>
          {/if}
          {#if promoErrorMsg}
            <div class="mt-2 text-sm text-red-600">{promoErrorMsg}</div>
          {/if}
        </div>
      {/if}
      <!-- Order Totals -->
      <div class="mt-6 pt-6 border-t border-gray-200 space-y-3">
        <div class="flex justify-between">
          <span class="text-gray-600">Subtotal</span>
          <span class="text-gray-900">
            RM{(categories.reduce((sum, cat) => {
              const priceValue = parseInt(cat.price.split(' ')[1]) || 0;
              return sum + (priceValue * cat.quantity);
            }, 0)).toFixed(2)}
          </span>
        </div>
        {#if usePoints && pointsDiscount > 0 && isLoyaltyMember}
          <div class="flex justify-between text-green-600">
            <span>Points Discount</span>
            <span>-RM{pointsDiscount.toFixed(2)}</span>
          </div>
        {/if}
        {#if appliedPromo && promoDiscount > 0}
          <div class="flex justify-between text-green-600">
            <span>Promo ({appliedPromo.code})</span>
            <span>-RM{promoDiscount.toFixed(2)}</span>
          </div>
        {/if}
        <div class="flex justify-between font-semibold pt-3 border-t border-gray-200 mt-3">
          <span class="text-gray-900">Total</span>
          <span class="text-gray-900">RM{totalPrice.toFixed(2)}</span>
        </div>
      </div>
      <!-- Payment Methods Section -->
      {#if showPaymentSection && eventType !== 'free'}
        <div id="payment-section" class="mt-8 pt-5 border-t border-gray-200">
          <h3 class="text-base font-medium mt-6 mb-3">Payment Method</h3>
          <div class="mt-4">
            <button type="button" class={`p-3 border rounded-lg mb-3 cursor-pointer transition-all ${
              selectedPaymentMethod === 'Card' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
            }`} on:click={() => selectPaymentMethod('Card')} aria-label="Select Credit/Debit Card as payment method">
              <div class="flex items-center gap-3">
                <img src="https://cdn-icons-png.flaticon.com/512/9063/9063313.png" alt="Billplz" class="w-8 h-8 rounded" />
                <div>
                  <span class="font-medium">Credit/Debit Card</span>
                  <span class="block text-xs text-gray-500">Visa, Mastercard, etc.</span>
                </div>
              </div>
            </button>
            <button type="button" class={`p-3 border rounded-lg mb-3 cursor-pointer transition-all ${
              selectedPaymentMethod === 'Spay' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
            }`} on:click={() => selectPaymentMethod('Spay')} aria-label="Select Spay as payment method">
              <div class="flex items-center gap-3">
                <img src="https://play-lh.googleusercontent.com/_N6rLvVI8wwp8kCGEaAQBJtFBOwA62JUSp5vDxwBUDq1J0XCi8W4Wit3ECwdrwn3fyrr" alt="Spay" class="w-8 h-8 rounded" />
                <div>
                  <span class="font-medium">Spay</span>
                  <span class="block text-xs text-gray-500">Alternative payment</span>
                </div>
              </div>
            </button>
          </div>
          <div class="mt-5 transition-all duration-300">
            {#if showBillplzForm}
              <div class="payment-form-container p-5 bg-gray-50 rounded-lg border border-gray-200 mb-5 animate-fade-in">
                {#if error}
                  <div class="text-red-500 mb-4 p-2.5 bg-red-50 rounded border border-red-200">{error}</div>
                {/if}
                <form on:submit|preventDefault={handleBillplzSubmit}>
                  <div class="mb-4">
                    <label for="name" class="block text-sm mb-1">Full Name</label>
                    <input type="text" id="name" bind:value={name} required class="w-full p-2.5 border border-gray-300 rounded" />
                  </div>
                  <div class="mb-4">
                    <label for="email" class="block text-sm mb-1">Email</label>
                    <input type="email" id="email" bind:value={email} required class="w-full p-2.5 border border-gray-300 rounded" />
                  </div>
                  <div class="mb-4">
                    <label for="amount" class="block text-sm mb-1">Amount (MYR)</label>
                    <input type="number" id="amount" bind:value={amount} min="1" step="0.01" readonly class="w-full p-2.5 border border-gray-300 rounded bg-gray-100" />
                  </div>
                  <div class="mb-4">
                    <label for="description" class="block text-sm mb-1">Description</label>
                    <textarea id="description" bind:value={description} readonly class="w-full p-2.5 border border-gray-300 rounded bg-gray-100 min-h-20"></textarea>
                  </div>
                  <button type="submit" class="w-full py-3.5 rounded text-white font-medium bg-blue-600 disabled:bg-gray-400 flex items-center justify-center gap-2" disabled={isLoading}>
                    {#if isLoading}
                      <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    {/if}
                    {isLoading ? 'Processing...' : 'Pay Now'}
                  </button>
                </form>
              </div>
            {/if}
            {#if showSpayForm}
              <div class="payment-form-container p-5 bg-gray-50 rounded-lg border border-gray-200 mb-5 animate-fade-in">
                <h3 class="text-base font-medium mt-0 mb-4">Spay Payment</h3>
                <div class="flex flex-col items-center gap-4">
                  <img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=SPAY-{totalPrice}-{Date.now()}" 
                       alt="Spay QR Code" class="w-48 h-48 border border-gray-300 p-2 bg-white" />
                  <p>Scan this QR code to complete your payment of RM {totalPrice}</p>
                  <div class="bg-white p-4 rounded-lg border border-gray-200 mt-2 text-left">
                    <p class="mb-2">1. Open Spay app on your phone</p>
                    <p class="mb-2">2. Tap "Scan QR Code"</p>
                    <p class="mb-0">3. Confirm the payment details</p>
                  </div>
                </div>
                <button 
                  class="w-full py-3.5 rounded text-white font-medium bg-blue-600 mt-5 disabled:bg-gray-400 flex items-center justify-center gap-2" 
                  on:click={confirmPayment}
                  disabled={processingPayment}
                >
                  {#if processingPayment}
                    <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  {/if}
                  {processingPayment ? 'Processing...' : 'Complete Payment'}
                </button>
              </div>
            {/if}
          </div>
        </div>
      {/if}
    {#if !showPaymentSection && categories.some(cat => cat.quantity > 0)}
      <div class="mt-8 px-4 sm:px-6 lg:px-12 xl:px-16 pb-6">
        <button 
        data-testid="proceed-payment"
        class="w-full py-3.5 rounded-lg text-white font-medium bg-blue-600 hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2" 
        on:click={proceedToPayment}
        disabled={isPayButtonLoading || totalTickets > MAX_TICKETS}>
        {#if isPayButtonLoading}
          <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {/if}
        {eventType === 'free' ? 'Get Free Ticket' : 'Pay RM' + totalPrice.toFixed(2)}
        </button>
      </div>
    {/if}
    </div>
  </main>
</div>


<style>
  .animate-fade-in {
    animation: fadeIn 0.3s ease-in-out;
  }
  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
</style>