<script lang="ts">
    console.log('Payment page script started');
    
    import { cart } from '$features/fnb/stores/cartStore';
    import { goto } from '$app/navigation';
    import { onMount } from 'svelte';
    import { addDoc, collection, updateDoc, db, doc, getDoc, getDocs, query, where } from '$lib/firebase';
    import type { MultiVendorCart, CartItem, VendorCart } from '$features/fnb/stores/cartStore';
    import type { PromoCode } from '$features/fnb/types/promoCode';
    import { page } from '$app/stores';
    import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
    import { get } from 'svelte/store';
    import { authStore } from '$features/authentication/stores/authStore';
    
    console.log('Payment page imports completed');
  
    let selectedMethod: string = 'BillPlz'; // Pre-select credit card
    let isPaying = false;
    let showBillplzForm = false;
    
    // Billplz form variables
    let name = '';
    let email = '';
    let error = '';
    let isLoading = false;
    
    // Gmail-only validation for F&B payments
    const REQUIRE_GMAIL_ONLY = true;
    let emailError = ''; // Separate email validation error
    let isEmailValid = false; // Track email validity

    // Loyalty points functionality
    let usePoints = false;
    let availablePoints = 0;
    let pointsValue = 0;
    let pointsDiscount = 0;
    let maxRedeemablePoints = 0;
    let isLoyaltyMember = false;
    let loyaltySystemActive = true;
    let minimumRedemption = 100;
    let loyaltyAccount: any = null;
    let loyaltyLoading = false;
    let isBackButtonLoading = false;
    let isApplyPromoLoading = false;
    let isRemovePromoLoading = false;
    let isSelectPaymentLoading = false;

    // Import real loyalty services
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

    // Helper function to generate food names for payment description
    function generateFoodDescription(items: CartItem[]): string {
        if (!items || items.length === 0) return 'Payment for 0 items';
        
        const foodNames = items.map(item => item.name).filter(name => name);
        if (foodNames.length === 0) return 'Payment for items';
        
        if (foodNames.length === 1) {
            return `Payment for ${foodNames[0]}`;
        } else if (foodNames.length === 2) {
            return `Payment for ${foodNames[0]} & ${foodNames[1]}`;
        } else {
            return `Payment for ${foodNames.slice(0, -1).join(', ')} & ${foodNames[foodNames.length - 1]}`;
        }
    }

    // Promocode functionality
    let promoCodeInput = '';
    let appliedPromo: PromoCode | null = null;
    let promoDiscount = 0;
    let promoApplying = false;
    let promoMessage = '';
    let promoErrorMsg = '';
    let eligiblePromos: PromoCode[] = [];
    let loadingEligible = false;

  // Get vendor information from URL parameters  
  let vendorId = '';
  // Table information
  let tableId = '';
  let tableCode = '';
  let eventId = '';
  // Extract userId from URL params at component level (using same method as ticket payment)
  let userId = '';
  
  // Extract table parameters from URL
  $: tableCodeParam = $page.url.searchParams.get('tableCode');
  
  // Extract userId reactively - multiple methods for reliability
  $: {
    console.log('[FNB Payment] Page pathname:', $page.url.pathname);
    console.log('[FNB Payment] Page params:', $page.params);
    
    // Method 1: Parse from URL path (most reliable)
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const pathParts = $page.url.pathname.split('/');
      console.log('[FNB Payment] Path parts:', pathParts);
      if (pathParts.length > 2 && pathParts[2]) {
        userId = pathParts[2];
        console.log('[FNB Payment] ✓ Extracted userId from URL path:', userId);
      }
    }
    
    // Method 2: Fallback to params
    if (!userId && $page.params.userId) {
      userId = $page.params.userId;
      console.log('[FNB Payment] ✓ Using userId from params:', userId);
    }
    
    // Method 3: Get from auth store as last resort
    if (!userId) {
      const auth = get(authStore);
      if (auth?.user?.uid) {
        userId = auth.user.uid;
        console.log('[FNB Payment] ✓ Using userId from auth store:', userId);
      }
    }
    
    if (!userId) {
      console.error('[FNB Payment] ❌ CRITICAL: userId is still empty after all extraction methods!');
    }
  }
  
  // Make vendor info reactive
  $: {
    // Get vendor ID from URL parameters or from first vendor in cart
    vendorId = $page.url.searchParams.get('vendorId') || Object.keys($cart)[0] || '';
  }
  // Reactive vendor information with safety checks
  $: currentVendor = (() => {
    try {
      return vendorId && $cart && $cart[vendorId] ? $cart[vendorId].vendor : null;
    } catch (error) {
      console.error('Error accessing vendor:', error);
      return null;
    }
  })();
  $: vendorName = currentVendor?.businessName || 'Unknown Vendor';
  $: vendorLogo = currentVendor?.logoUrl || '';
    
    onMount(async () => {
        try {
            console.log('onMount started');
            console.log('tableCodeParam:', tableCodeParam);
            console.log('vendorId from URL:', vendorId);
            console.log('Cart store value:', $cart);
            console.log('Available vendors in cart:', Object.keys($cart || {}));
            
            // Get table information if tableCode is provided
            if (tableCodeParam) {
                console.log('Loading table info for:', tableCodeParam);
                const tableInfo = await getTableInfoByCode(tableCodeParam);
                if (tableInfo) {
                    tableId = tableInfo.tableId;
                    tableCode = tableInfo.tableCode;
                    eventId = tableInfo.eventId;
                    console.log('Table info loaded:', { tableId, tableCode, eventId });
                }
            }
            console.log('onMount completed successfully');
        } catch (error) {
            console.error('Error in onMount:', error);
        }

        // Load user's loyalty points and auto-fill email/name
        try {
            const auth = get(authStore);
            console.log('Auth store data:', auth);
            if (auth?.user?.uid) {
                loyaltyLoading = true;
                
                // First, check if user is a loyalty member from their profile
                let userData = null;
                try {
                    const userDoc = await getDoc(doc(db, 'users', auth.user.uid));
                    if (userDoc.exists()) {
                        userData = userDoc.data();
                        isLoyaltyMember = userData.loyaltyMember === true;
                        console.log('User loyalty member status:', isLoyaltyMember);
                    } else {
                        console.log('User document not found in Firestore');
                        isLoyaltyMember = false;
                    }
                } catch (err) {
                    console.error('Error fetching user profile:', err);
                    isLoyaltyMember = false;
                }
                
                // Check if loyalty system is active and get minimum redemption threshold
                const config = await LoyaltyPointsConfigService.getConfig();
                loyaltySystemActive = config.isActive;
                minimumRedemption = config.minimumRedemption;
                console.log('Loyalty system active:', loyaltySystemActive, 'Minimum redemption:', minimumRedemption);
                
                // Only load loyalty points if user is a loyalty member AND system is active
                if (loyaltySystemActive && isLoyaltyMember) {
                    loyaltyAccount = await getLoyaltyBalance(auth.user.uid);
                    availablePoints = loyaltyAccount?.availablePoints || 0;
                    await updatePointsValue();
                    console.log('Loaded loyalty points for loyalty member:', availablePoints);
                } else {
                    if (!loyaltySystemActive) {
                        console.log('Loyalty system is disabled by admin');
                    }
                    if (!isLoyaltyMember) {
                        console.log('User is not a loyalty member');
                    }
                    availablePoints = 0;
                }
                
                // Auto-fill email for authenticated user
                if (auth.user.email && !email) {
                    email = auth.user.email;
                    console.log('Auto-filled email:', email);
                }
                
                // Auto-fill name from Firestore user profile (use already fetched userData)
                if (!name) {
                    if (userData) {
                        const firstName = userData.firstName || '';
                        const lastName = userData.lastName || '';
                        const fullName = `${firstName} ${lastName}`.trim();
                        
                        if (fullName) {
                            name = fullName;
                            console.log('Auto-filled name from Firestore:', name);
                        } else if (auth.user.displayName) {
                            name = auth.user.displayName;
                            console.log('Auto-filled name with displayName:', name);
                        } else if (auth.user.email) {
                            name = auth.user.email.split('@')[0];
                            console.log('Auto-filled name with email username:', name);
                        }
                    } else {
                        // Fallback to displayName or email username
                        if (auth.user.displayName) {
                            name = auth.user.displayName;
                        } else if (auth.user.email) {
                            name = auth.user.email.split('@')[0];
                        }
                    }
                }
            } else {
                console.log('No authenticated user found');
            }
        } catch (err) {
            console.error('Error loading user data:', err);
            availablePoints = 0;
            isLoyaltyMember = false;
        } finally {
            loyaltyLoading = false;
        }

        // Load eligible promo codes for quick selection
        try {
            const auth = get(authStore);
            if (auth?.user?.uid) {
                loadingEligible = true;
                
                // Check if user has used any promos before (for first_time promo filtering)
                const usageSnapshot = await getDocs(
                    query(collection(db, 'promocode_usage'), where('userId', '==', auth.user.uid))
                );
                const hasUsedAnyPromo = usageSnapshot.docs.length > 0;
                
                // Load both traditional F&B promos and user promos
                const [traditionalPromos, userPromos] = await Promise.all([
                    import('$features/fnb/services/promoCodeService').then(module => 
                        module.PromoCodeService.getVendorPromoCodes(vendorId)
                    ),
                    import('$features/shared/services/userPromoService').then(module => 
                        module.UserPromoService.getUserPromos(auth.user!.uid, { applicationType: 'fnb', vendorId })
                    )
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
                    promoKind: up.promoKind as 'percentage' | 'fixed' | 'bogo' | 'vvip' | 'flash' | 'first_time' | 'next_purchase' | undefined,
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
                }));
                
                // Merge and deduplicate promos
                const allPromos = [...convertedUserPromos, ...traditionalPromos];
                const seen = new Set<string>();
                const now = new Date();
                eligiblePromos = allPromos.filter(promo => {
                    // Filter out duplicates
                    if (seen.has(promo.code)) return false;
                    seen.add(promo.code);
                    return true;
                }).filter(promo => {
                    // Filter for F&B applicable promos
                    const appType = promo.applicationType;
                    if (appType !== 'fnb' && appType !== 'both') return false;
                    
                    // Filter out inactive promos
                    if (!promo.isActive) return false;
                    
                    // Filter out expired promos
                    if (promo.expiryDate && new Date(promo.expiryDate) < now) return false;
                    
                    // Filter out flash sales that haven't started or have ended
                    const promoKind = promo.promoKind;
                    if (promoKind === 'flash') {
                        const flashStart = promo.flashStartAt;
                        const flashEnd = promo.flashEndAt;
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
    });

    // Get cart items from current vendor only (not all vendors)
    function getCurrentVendorCartItems(cart: MultiVendorCart, vendorId: string): CartItem[] {
        try {
            if (!cart || typeof cart !== 'object' || !vendorId) {
                console.warn('Cart or vendorId not available:', { cart, vendorId });
                return [];
            }
            
            const vendorCart = cart[vendorId];
            if (!vendorCart || !vendorCart.items) {
                console.warn('No items found for vendor:', vendorId);
                return [];
            }
            
            console.log('Found items for vendor', vendorId, ':', vendorCart.items);
            return vendorCart.items;
        } catch (error) {
            console.error('Error getting current vendor cart items:', error);
            return [];
        }
    }
    
    // Make cart items reactive with safety check - only current vendor
    $: cartItems = vendorId && $cart ? getCurrentVendorCartItems($cart, vendorId) : [];
    
    // Debug logging for cart items
    $: {
        console.log('Reactive update - vendorId:', vendorId);
        console.log('Reactive update - cart items:', cartItems);
        console.log('Reactive update - cart items length:', cartItems.length);
    }
    
    // Calculate total price including variants
    function calculateItemPrice(item: CartItem): number {
        let price = item.basePrice;
        // Add variant price adjustments
        if (item.variants && item.variants.length > 0) {
            const variantAdjustment = item.variants.reduce((sum, variant) => sum + (variant.priceAdjustment || 0), 0);
            price += variantAdjustment;
        }
        return price;
    }
    
    // Real-time email validation (Gmail-only for F&B payments)
    function validateEmail(emailValue: string) {
      console.log('🔍 validateEmail called with:', emailValue);
      console.log('REQUIRE_GMAIL_ONLY:', REQUIRE_GMAIL_ONLY);
      
      if (!emailValue || emailValue.trim() === '') {
        emailError = '';
        isEmailValid = false;
        console.log('Empty email, no validation');
        return;
      }
      
      if (REQUIRE_GMAIL_ONLY) {
        console.log('Gmail-only mode active');
        // Check if email contains @ symbol
        if (emailValue.includes('@')) {
          // Strict Gmail-only validation (gmail.com domain only)
          const gmailRegex = /^[a-zA-Z0-9._-]+@gmail\.com$/i;
          
          if (!gmailRegex.test(emailValue)) {
            // Check if they're typing a different domain
            const domainPart = emailValue.split('@')[1] || '';
            console.log('Domain part:', domainPart);
            if (domainPart && !domainPart.toLowerCase().startsWith('gmail')) {
              emailError = 'Only Gmail addresses (@gmail.com) are accepted for food & beverage payments';
              isEmailValid = false;
              console.log('❌ Invalid - non-Gmail domain detected');
              return;
            } else if (domainPart && domainPart.toLowerCase() !== 'gmail.com') {
              // They typed gmail but not gmail.com yet
              emailError = 'Only Gmail addresses (@gmail.com) are accepted for food & beverage payments';
              isEmailValid = false;
              console.log('❌ Invalid - incomplete gmail domain');
              return;
            } else if (!domainPart) {
              // Still typing the domain
              emailError = '';
              isEmailValid = false;
              console.log('⏳ Still typing domain...');
              return;
            }
          } else {
            // Valid Gmail address
            emailError = '';
            isEmailValid = true;
            console.log('✅ Valid Gmail address');
            return;
          }
        } else {
          // No @ yet, not ready to validate
          emailError = '';
          isEmailValid = false;
          console.log('⏳ No @ symbol yet');
          return;
        }
      } else {
        // Standard email validation when Gmail-only is disabled
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailValue)) {
          emailError = 'Please enter a valid email address';
          isEmailValid = false;
          console.log('❌ Invalid email format');
        } else {
          emailError = '';
          isEmailValid = true;
          console.log('✅ Valid email address');
        }
      }
    }
    
    // Reactive email validation
    $: if (email !== undefined) {
      validateEmail(email);
    }
    
    // Calculate totals based on actual cart data with fallbacks
    $: subtotal = cartItems?.reduce((total: number, item: CartItem) => 
        total + calculateItemPrice(item) * item.quantity, 0) || 0;
    $: serviceFee = subtotal * 0.05; // 5% service fee
    
    // Calculate total quantity of all items
    $: totalQuantity = cartItems?.reduce((total: number, item: CartItem) => total + item.quantity, 0) || 0;
    
    // Calculate points value dynamically
    async function updatePointsValue() {
        if (availablePoints > 0) {
            pointsValue = await pointsToMoneyDynamic(availablePoints);
        } else {
            pointsValue = 0;
        }
    }
    
    // Reactive calculation when usePoints or appliedPromo changes
    $: {
        if (usePoints !== undefined || appliedPromo !== undefined) {
            calculateTotal();
        }
    }
    
    // Automatically disable usePoints if below minimum threshold
    $: {
        if (availablePoints < minimumRedemption && usePoints) {
            usePoints = false;
        }
    }
    
    // Main calculation function similar to ticket payment
    async function calculateTotal() {
        const currentSubtotal = subtotal;
        const currentServiceFee = serviceFee;
        
        // Calculate maximum redeemable points and discount dynamically
        if (usePoints && availablePoints >= minimumRedemption && loyaltySystemActive && isLoyaltyMember) {
            try {
                // Use subtotal + serviceFee for F&B (bill total before any discounts)
                const billTotal = currentSubtotal + currentServiceFee;
                maxRedeemablePoints = await getMaxRedeemablePointsDynamic(billTotal, availablePoints);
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
        
        // Recalculate promo discount if promo is applied
        if (appliedPromo) {
            try {
                if ((appliedPromo as any).promoKind === 'bogo') {
                    // BOGO logic for F&B items (similar to ticket BOGO)
                    const buyQty = (appliedPromo as any).bogoBuyQty || 1;
                    const freeQty = (appliedPromo as any).bogoFreeQty || 1;
                    const groupSize = buyQty + freeQty;
                    
                    // Get all item prices for BOGO calculation
                    const unitPrices: number[] = [];
                    cartItems.forEach(item => {
                        const itemPrice = calculateItemPrice(item);
                        for (let i = 0; i < item.quantity; i++) {
                            unitPrices.push(itemPrice);
                        }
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
                        promoDiscount = Math.min(discount, currentSubtotal);
                    } else {
                        promoDiscount = 0;
                    }
                } else if (appliedPromo.discountType === 'percentage') {
                    let d = currentSubtotal * (appliedPromo.discountValue / 100);
                    if (appliedPromo.maxDiscount) d = Math.min(d, appliedPromo.maxDiscount);
                    promoDiscount = Math.min(d, currentSubtotal);
                } else {
                    promoDiscount = Math.min(appliedPromo.discountValue, currentSubtotal);
                }
            } catch (e) {
                console.error('Error calculating promo discount:', e);
                promoDiscount = 0;
            }
        } else {
            promoDiscount = 0;
        }
    }
    
    $: total = Math.max(0, subtotal + serviceFee - pointsDiscount - promoDiscount);

    // Promocode validation function
    async function applyPromoCode() {
        promoMessage = '';
        promoErrorMsg = '';
        if (!promoCodeInput.trim()) {
            promoErrorMsg = 'Please enter a promo code';
            return;
        }

        if (!cartItems.some(item => item.quantity > 0)) {
            promoErrorMsg = 'Add items to cart before applying promo code';
            return;
        }

        isApplyPromoLoading = true;
        promoApplying = true;
        
        try {
            const userId = $page.params.userId;
            const { PromoCodeService } = await import('$features/fnb/services/promoCodeService');
            
            const result = await PromoCodeService.validatePromoCode(
                promoCodeInput.trim(),
                userId,
                subtotal + serviceFee,
                vendorId,
                eventId
            );
            
            if (result.isValid && result.promoCode) {
                appliedPromo = result.promoCode;
                promoMessage = `Applied ${result.promoCode.code} - RM${result.discount.toFixed(2)} discount`;
                promoErrorMsg = '';
                
                // Recalculate total with promo applied
                await calculateTotal();
            } else {
                promoErrorMsg = result.error || 'Invalid promo code';
                appliedPromo = null;
                promoDiscount = 0;
            }
            
        } catch (error) {
            console.error('Error applying promo code:', error);
            promoErrorMsg = 'Failed to apply promo code. Please try again.';
            appliedPromo = null;
            promoDiscount = 0;
        } finally {
            promoApplying = false;
            isApplyPromoLoading = false;
        }
    }

    // Remove promo code
    async function removePromoCode() {
        isRemovePromoLoading = true;
        try {
            promoCodeInput = '';
            appliedPromo = null;
            promoMessage = '';
            promoErrorMsg = '';
            
            // Recalculate total without promo
            await calculateTotal();
        } catch (error) {
            console.error('Error removing promo code:', error);
        } finally {
            isRemovePromoLoading = false;
        }
    }
  
    function selectPaymentMethod(method: string) {
      selectedMethod = method;
      // No longer need to show/hide form - it's always visible
    }
  
    async function handleBillplzPayment() {
      if (!name || !email) {
        error = 'Please fill in all fields';
        return;
      }
      
      // Validate Gmail-only requirement
      if (REQUIRE_GMAIL_ONLY) {
        const gmailRegex = /^[a-zA-Z0-9._-]+@gmail\.com$/i;
        if (!gmailRegex.test(email)) {
          error = 'Only Gmail addresses (@gmail.com) are accepted for food & beverage payments';
          return;
        }
      }
  
      isLoading = true;
      error = '';
  
      try {
        // Validate userId exists
        if (!userId) {
          throw new Error('User ID is missing. Please try again.');
        }
        console.log('[Payment] Creating BillPlz payment for userId:', userId);
        
        // Use the current reactive totals (includes all discounts)
        const finalAmount = total;
        
        console.log('Pre-payment calculation debug:', {
          subtotal,
          serviceFee,
          usePoints,
          availablePoints,
          maxRedeemablePoints,
          pointsDiscount,
          promoDiscount,
          finalAmount,
          appliedPromo: appliedPromo ? appliedPromo.code : 'None'
        });
        
        // Redeem loyalty points if being used
        let pointsRedeemed = 0;
        if (usePoints && maxRedeemablePoints > 0 && isLoyaltyMember && loyaltySystemActive) {
            const auth = get(authStore);
            if (auth?.user?.uid) {
                try {
                    await redeemLoyaltyPoints(
                        auth.user.uid, 
                        maxRedeemablePoints, 
                        'temp-order-id', // Will be updated with actual order ID
                        `F&B Payment - ${vendorName || 'Vendor'}`
                    );
                    pointsRedeemed = maxRedeemablePoints;
                    // Update available points for UI
                    availablePoints -= maxRedeemablePoints;
                } catch (pointsError) {
                    console.error('Error redeeming loyalty points:', pointsError);
                    // Continue with payment even if points redemption fails
                    error = 'Failed to redeem points, but payment will continue';
                }
            }
        }
        
        // Create payment record in Firestore first
        console.log('[Payment] Creating Firestore doc with userId:', userId);
        console.log('[Payment] userId type:', typeof userId);
        console.log('[Payment] userId length:', userId?.length);
        console.log('[Payment] userId is empty?', !userId);
        
        if (!userId || userId.trim() === '') {
          console.error('[Payment] ❌ CRITICAL ERROR: userId is empty or whitespace!');
          throw new Error('User ID is missing. Please refresh the page and try again.');
        }
        
        const paymentData = {
          name: name || '',
          email: email || '',
          amount: isNaN(total) ? 0 : total,
          description: generateFoodDescription(cartItems || []),
          status: 'paid', // Mark as paid when completing BillPlz flow
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          userId: userId,
          method: 'BillPlz',
          pointsUsed: usePoints || false,
          pointsDiscount: isNaN(pointsDiscount) ? 0 : pointsDiscount,
          promoCode: appliedPromo ? appliedPromo.code : '',
          promoDiscount: isNaN(promoDiscount) ? 0 : promoDiscount,
          promoId: appliedPromo ? appliedPromo.id : '',
          vendorId: vendorId || '',
          // Fix: Ensure vendor name is properly stored with fallback
          vendorName: vendorName || currentVendor?.businessName || 'Unknown Vendor',
          vendor: vendorName || currentVendor?.businessName || 'Unknown Vendor', // Alternative field
          // Store breakdown for confirmation page
          subtotal: subtotal,
          serviceFee: serviceFee,
          originalAmount: subtotal + serviceFee, // Amount before discounts
          // Table information
          tableId: tableId || '',
          tableCode: tableCode || '',
          eventId: eventId || '',
          timestamp: new Date(),
          items: (cartItems || []).map(item => ({
            id: item.id || '',
            name: item.name || '',
            quantity: item.quantity || 0,
            price: isNaN(calculateItemPrice(item)) ? 0 : calculateItemPrice(item),
            variants: item.variants || [],
            note: item.customerNote || ''
          }))
        };
        console.log('[Payment] Payment data prepared:', paymentData);
        const paymentRef = await addDoc(collection(db, 'fnbpayment'), paymentData);
  
  // Call our SvelteKit endpoint to create Billplz bill
  const response = await fetch('/api/create-bill', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            name,
            email,
            amount: total,
            description: generateFoodDescription(cartItems || []),
            callback_url: `${window.location.origin}/api/callback?payment_id=${paymentRef.id}`,
            redirect_url: `${window.location.origin}/user-dashboard/${userId}/fnb-payment/confirmation?payment_id=${paymentRef.id}${tableCodeParam ? `&tableCode=${tableCodeParam}` : ''}${vendorId ? `&vendorId=${vendorId}` : ''}`
          })
        });
  
        if (!response.ok) {
          throw new Error('Failed to create bill');
        }
  
        const bill = await response.json();
  
        // Update Firestore with Billplz ID
        await updateDoc(paymentRef, {
          billplzId: bill.id,
          billplzUrl: bill.url
        });

        // Record promo code usage if promo was applied
        if (appliedPromo && appliedPromo.id && promoDiscount > 0) {
          try {
            const { PromoCodeService } = await import('$features/fnb/services/promoCodeService');
            await PromoCodeService.recordPromoCodeUsage(
              appliedPromo.id,
              appliedPromo.code,
              userId,
              paymentRef.id,
              promoDiscount
            );
          } catch (promoError) {
            console.error('Error recording promo code usage:', promoError);
            // Don't fail the payment process for promo recording errors
          }
        }
  
        // Issue next-purchase rewards for F&B if threshold met (use pre-discount spend)
        try {
          const { PromoCodeService: SharedPromoService } = await import('$features/shared/services/promoCodeService');
          const created = await SharedPromoService.issueNextPurchaseRewards(
            userId,
            (subtotal + serviceFee),
            { applicationType: 'fnb', vendorId }
          );
          if (created && created.length > 0) {
            await updateDoc(paymentRef, { issuedNextPurchaseRewards: created });
          }
        } catch (rewardErr) {
          console.warn('F&B: Failed to issue next-purchase rewards:', rewardErr);
        }

  // Redirect to Billplz payment page
        window.location.href = bill.url;
      } catch (err) {
        error = err instanceof Error ? err.message : 'Payment failed. Please try again.';
        isLoading = false;
      }
    }
  
    async function handlePayment() {
      if (!selectedMethod) {
        alert('Please select a payment method.');
        return;
      }

      // If Billplz, we handle it separately
      if (selectedMethod === 'BillPlz') {
        return;
      }

      // Validate required fields for Cash payment only (Spay doesn't need form)
      if (selectedMethod === 'Cash' && (!name || !email)) {
        error = 'Please fill in all fields';
        return;
      }

      isLoading = true;
      error = '';

      try {
        // Validate userId exists
        if (!userId) {
          throw new Error('User ID is missing. Please try again.');
        }
        console.log('[Payment] Creating Cash/Spay payment for userId:', userId);
        
        // Use the current reactive total (includes all discounts)
        const finalAmount = total;
        
        console.log('Cash payment calculation debug:', {
          subtotal,
          serviceFee,
          usePoints,
          availablePoints,
          maxRedeemablePoints,
          pointsDiscount,
          promoDiscount,
          finalAmount,
          appliedPromo: appliedPromo ? appliedPromo.code : 'None'
        });
        
        // Redeem loyalty points if being used
        let pointsRedeemed = 0;
        if (usePoints && maxRedeemablePoints > 0 && isLoyaltyMember && loyaltySystemActive) {
            const auth = get(authStore);
            if (auth?.user?.uid) {
                try {
                    await redeemLoyaltyPoints(
                        auth.user.uid, 
                        maxRedeemablePoints, 
                        'temp-order-id', // Will be updated with actual order ID
                        `F&B Payment - ${vendorName || 'Vendor'}`
                    );
                    pointsRedeemed = maxRedeemablePoints;
                    // Update available points for UI
                    availablePoints -= maxRedeemablePoints;
                } catch (pointsError) {
                    console.error('Error redeeming loyalty points:', pointsError);
                    // Continue with payment even if points redemption fails
                    error = 'Failed to redeem points, but payment will continue';
                }
            }
        }
        
        // Create payment record in Firestore for Cash/Spay payments
        console.log('[Payment] Creating Cash/Spay Firestore doc with userId:', userId);
        console.log('[Payment] userId type:', typeof userId);
        console.log('[Payment] userId length:', userId?.length);
        console.log('[Payment] userId is empty?', !userId);
        
        if (!userId || userId.trim() === '') {
          console.error('[Payment] ❌ CRITICAL ERROR: userId is empty or whitespace!');
          throw new Error('User ID is missing. Please refresh the page and try again.');
        }
        
        const paymentData = {
          name: name || (selectedMethod === 'Spay' ? 'Spay User' : ''),
          email: email || 'N/A',
          amount: isNaN(total) ? 0 : total,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          description: generateFoodDescription(cartItems || []),
          method: selectedMethod || 'Cash',
          status: selectedMethod === 'Cash' ? 'pending' : 'paid',
          timestamp: new Date(),
          userId: userId,
          items: (cartItems || []).map(item => ({
            id: item.id || '',
            name: item.name || '',
            quantity: item.quantity || 0,
            price: isNaN(calculateItemPrice(item)) ? 0 : calculateItemPrice(item),
            variants: item.variants || [],
            note: item.customerNote || ''
          })),
          pointsUsed: usePoints || false,
          pointsDiscount: isNaN(pointsDiscount) ? 0 : pointsDiscount,
          promoCode: appliedPromo ? appliedPromo.code : '',
          promoDiscount: isNaN(promoDiscount) ? 0 : promoDiscount,
          promoId: appliedPromo ? appliedPromo.id : '',
          vendorId: vendorId || '',
          // Fix: Ensure vendor name is properly stored with fallback
          vendorName: vendorName || currentVendor?.businessName || 'Unknown Vendor',
          vendor: vendorName || currentVendor?.businessName || 'Unknown Vendor', // Alternative field
          // Store breakdown for confirmation page
          subtotal: subtotal,
          serviceFee: serviceFee,
          originalAmount: subtotal + serviceFee, // Amount before discounts
          // Table information
          tableId: tableId || '',
          tableCode: tableCode || '',
          eventId: eventId || ''
        };

        console.log('Creating payment with data:', paymentData);
        const paymentRef = await addDoc(collection(db, 'fnbpayment'), paymentData);
        console.log('Payment created successfully:', paymentRef.id);
        
        // Record promo code usage if promo was applied
        if (appliedPromo && appliedPromo.id && promoDiscount > 0) {
          try {
            const { PromoCodeService } = await import('$features/fnb/services/promoCodeService');
            await PromoCodeService.recordPromoCodeUsage(
              appliedPromo.id,
              appliedPromo.code,
              userId,
              paymentRef.id,
              promoDiscount
            );
          } catch (promoError) {
            console.error('Error recording promo code usage:', promoError);
            // Don't fail the payment process for promo recording errors
          }
        }
        
        // Issue next-purchase rewards for F&B if threshold met (use pre-discount spend)
        try {
          const { PromoCodeService: SharedPromoService } = await import('$features/shared/services/promoCodeService');
          const created = await SharedPromoService.issueNextPurchaseRewards(
            userId,
            (subtotal + serviceFee),
            { applicationType: 'fnb', vendorId }
          );
          if (created && created.length > 0) {
            await updateDoc(paymentRef, { issuedNextPurchaseRewards: created });
          }
        } catch (rewardErr) {
          console.warn('F&B: Failed to issue next-purchase rewards:', rewardErr);
        }

        // Simulate processing time
        await new Promise((r) => setTimeout(r, 1500));
        
        // Clear all carts
        cart.set({});
        
  // Redirect to payment confirmation with payment ID
  const confirmationUrl = `/user-dashboard/${userId}/fnb-payment/confirmation?payment_id=${paymentRef.id}&method=${selectedMethod}${tableCodeParam ? `&tableCode=${tableCodeParam}` : ''}${vendorId ? `&vendorId=${vendorId}` : ''}`;
        goto(confirmationUrl, {
          state: {
            method: selectedMethod,
            total: total.toFixed(2),
            items: cartItems.map(item => ({
              ...item,
              price: calculateItemPrice(item)
            }))
          }
        });
      } catch (err) {
        console.error('Payment creation failed:', err);
        error = err instanceof Error ? err.message : 'Payment failed. Please try again.';
        isLoading = false;
      }
    }    function handleImageError(event: Event) {
      const target = event.target as HTMLImageElement;
      target.src = '/fallback.png';
    }
  </script>
  
<div class="min-h-screen bg-gray-50">
  <!-- Header -->
  <div class="bg-white shadow-sm">
    <div class="flex items-center px-4 py-3">
      <button 
        on:click={async () => {
          isBackButtonLoading = true;
          try {
            await new Promise(resolve => setTimeout(resolve, 100));
            // Navigate back to vendor menu with cart modal open
            const userId = $page.params.userId;
            const backUrl = tableCodeParam 
              ? `/user-dashboard/${userId}/events/${eventId}/fnb-menu/${vendorId}?tableCode=${tableCodeParam}&openCart=true`
              : `/user-dashboard/${userId}/events/${eventId}/fnb-menu/${vendorId}?openCart=true`;
            await goto(backUrl);
          } finally {
            isBackButtonLoading = false;
          }
        }}
        disabled={isBackButtonLoading}
        class="mr-4 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Go back"
      >
        {#if isBackButtonLoading}
          <svg class="animate-spin h-6 w-6 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="h-6 w-6 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-lg font-semibold text-gray-900">Payment</h1>
    </div>
  </div>

  <div class="p-4 space-y-4">
    <!-- Vendor Info -->
    <div class="bg-white rounded-lg p-4 shadow-sm">
      <div class="flex items-center gap-3">
        {#if vendorLogo}
          <img src={vendorLogo} alt={vendorName} class="h-12 w-12 rounded-full object-cover" />
        {:else}
          <div class="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
            <span class="text-red-600 font-bold text-lg">{vendorName.charAt(0).toUpperCase()}</span>
          </div>
        {/if}
        <div>
          <p class="font-semibold text-gray-900">{vendorName || 'Loading...'}</p>
          <p class="text-sm text-gray-500">{totalQuantity} items</p>
        </div>
      </div>
    </div>

    <!-- Table Information -->
    {#if tableId || tableCodeParam}
      <div class="bg-white rounded-lg p-4 shadow-sm">
        <div class="flex items-center justify-between">
          <span class="text-gray-700 font-medium">Table Information</span>
          <div class="text-right">
            {#if tableId}
              <div class="inline-block px-3 py-1 bg-green-100 text-green-800 rounded-full font-semibold text-sm">
                Table {tableId}
              </div>
            {:else if tableCodeParam}
              <div class="inline-block px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full font-semibold text-sm">
                Code: {tableCodeParam}
              </div>
            {/if}
          </div>
        </div>
      </div>
    {/if}

    <!-- Your Order -->
    <div class="bg-white rounded-lg shadow-sm">
      <div class="p-4 border-b border-gray-100">
        <h2 class="font-semibold text-gray-900">Your Order</h2>
      </div>
      <div class="p-4 space-y-3">
        {#each cartItems as item, index}
          <div class="flex items-center gap-3">
            <img 
              src={item.imageUrl || '/static/images/default_image.jpg'} 
              alt={item.name} 
              class="w-12 h-12 rounded-lg object-cover"
              on:error={handleImageError}
            />
            <div class="flex-1">
              <p class="font-medium text-gray-900">{item.name}</p>
              <p class="text-sm text-gray-500">Qty: {item.quantity}</p>
              {#if item.variants && item.variants.length > 0}
                <div class="mt-1 pl-2 border-l-2 border-gray-100 space-y-0.5">
                  {#each item.variants as variant}
                    <div class="text-xs text-gray-600">
                      {variant.name}
                      <span class="text-gray-500 font-medium ml-1">
                        {#if variant.priceAdjustment > 0}
                          (+RM{variant.priceAdjustment.toFixed(2)})
                        {:else if variant.priceAdjustment < 0}
                          (-RM{Math.abs(variant.priceAdjustment).toFixed(2)})
                        {:else}
                          (Free)
                        {/if}
                      </span>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
            <div class="text-right">
              <p class="font-semibold text-gray-900">RM{(calculateItemPrice(item) * item.quantity).toFixed(2)}</p>
            </div>
          </div>
          {#if index < cartItems.length - 1}
            <hr class="border-gray-100" />
          {/if}
        {:else}
          <div class="text-center py-4 text-gray-500">
            <p>No items in cart</p>
          </div>
        {/each}
      </div>
    </div>

    <!-- Loyalty Points - Only show for loyalty members -->
    {#if isLoyaltyMember}
      <div class="bg-white rounded-lg p-4 shadow-sm">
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
            {#if usePoints && maxRedeemablePoints > 0}
              <div class="mt-2 p-2 bg-blue-50 rounded border border-blue-200">
                <p class="text-xs text-blue-700">
                  <span class="font-medium">Using {maxRedeemablePoints} of {availablePoints} points</span>
                  {#if maxRedeemablePoints < availablePoints}
                    <br />
                    <span class="text-blue-600">
                      ℹ️ Max 50% of bill can be paid with points
                    </span>
                  {/if}
                </p>
              </div>
            {/if}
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

    <!-- Promo Code Section -->
    {#if cartItems && cartItems.length > 0}
      <div class="bg-white rounded-lg p-4 shadow-sm">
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
        
        <div class="flex gap-2 mb-3">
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
            disabled={isApplyPromoLoading || !promoCodeInput.trim()}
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
          <div class="mb-3">
            <div class="text-xs text-gray-500 mb-2">Available for you:</div>
            <div class="flex flex-wrap gap-2">
              {#each eligiblePromos as promo}
                <button 
                  type="button" 
                  class="px-3 py-1 text-xs rounded-full border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  on:click={() => { promoCodeInput = promo.code; applyPromoCode(); }}
                  disabled={isApplyPromoLoading}
                >
                  {promo.code}
                </button>
              {/each}
            </div>
          </div>
        {:else if loadingEligible}
          <div class="text-xs text-gray-400 mb-3">Loading your promos...</div>
        {/if}

        {#if promoMessage}
          <div class="text-sm text-green-600 mb-2">{promoMessage}</div>
        {/if}
        {#if promoErrorMsg}
          <div class="text-sm text-red-600">{promoErrorMsg}</div>
        {/if}
      </div>
    {/if}

    <!-- Price Summary -->
    <div class="bg-white rounded-lg p-4 shadow-sm space-y-2">
      <div class="flex justify-between text-sm">
        <span class="text-gray-600">Subtotal</span>
        <span class="text-gray-900">RM{subtotal.toFixed(2)}</span>
      </div>
      <div class="flex justify-between text-sm">
        <span class="text-gray-600">Service Fee</span>
        <span class="text-gray-900">RM{serviceFee.toFixed(2)}</span>
      </div>
      {#if usePoints && pointsDiscount > 0 && isLoyaltyMember}
        <div class="flex justify-between text-sm">
          <span class="text-green-600">Points Discount</span>
          <span class="text-green-600">-RM{pointsDiscount.toFixed(2)}</span>
        </div>
      {/if}
      {#if appliedPromo && promoDiscount > 0}
        <div class="flex justify-between text-sm">
          <span class="text-blue-600">Promo Discount ({appliedPromo.code})</span>
          <span class="text-blue-600">-RM{promoDiscount.toFixed(2)}</span>
        </div>
      {/if}
      <div class="border-t pt-2 flex justify-between">
        <span class="font-semibold text-gray-900">Total</span>
        <span class="font-semibold text-gray-900">RM{total.toFixed(2)}</span>
      </div>
    </div>

    <!-- Payment Method -->
    <div class="bg-white rounded-lg shadow-sm">
      <div class="p-4 border-b border-gray-100">
        <h2 class="font-semibold text-gray-900">Payment Method</h2>
      </div>
      <div class="p-4 grid grid-cols-3 gap-3">
        <!-- Credit/Debit Card -->
        <button
          type="button"
          class={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-colors ${
            selectedMethod === 'BillPlz'
              ? 'border-red-500 bg-red-50'
              : 'border-gray-200 hover:border-gray-300'
          }`}
          on:click={() => selectPaymentMethod('BillPlz')}
        >
          <div class="w-12 h-8 rounded flex items-center justify-center">
            <img src="https://cdn-icons-png.flaticon.com/512/9063/9063313.png" alt="Billplz" class="w-6 h-6" />
          </div>
          <div class="text-center">
            <p class="text-xs font-semibold text-gray-900">Credit/Debit Card</p>
            <p class="text-xs text-gray-500">Visa, Mastercard, etc</p>
          </div>
        </button>

        <!-- Spay -->
        <button
          type="button"
          class={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-colors ${
            selectedMethod === 'Spay'
              ? 'border-orange-500 bg-orange-50'
              : 'border-gray-200 hover:border-gray-300'
          }`}
          on:click={() => selectPaymentMethod('Spay')}
        >
          <div class="w-12 h-8 rounded flex items-center justify-center">
            <img src="https://play-lh.googleusercontent.com/_N6rLvVI8wwp8kCGEaAQBJtFBOwA62JUSp5vDxwBUDq1J0XCi8W4Wit3ECwdrwn3fyrr" alt="Spay" class="w-6 h-6" />
          </div>
          <div class="text-center">
            <p class="text-xs font-semibold text-gray-900">Spay</p>
            <p class="text-xs text-gray-500">Alternative payment</p>
          </div>
        </button>

        <!-- Cash -->
        <button
          type="button"
          class={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-colors ${
            selectedMethod === 'Cash'
              ? 'border-green-500 bg-green-50'
              : 'border-gray-200 hover:border-gray-300'
          }`}
          on:click={() => selectPaymentMethod('Cash')}
        >
          <div class="w-12 h-8 rounded flex items-center justify-center">
            <img src="https://cdn-icons-png.flaticon.com/512/2703/2703542.png" alt="Cash" class="w-6 h-6" />
          </div>
          <div class="text-center">
            <p class="text-xs font-semibold text-gray-900">Cash</p>
            <p class="text-xs text-gray-500">Physical payment</p>
          </div>
        </button>
      </div>
    </div>

    <!-- Payment Form (conditional based on payment method) -->
    {#if selectedMethod === 'BillPlz'}
      <!-- Credit/Debit Card Form -->
      <div class="bg-white rounded-lg p-4 shadow-sm space-y-4">
        {#if error}
          <div class="text-red-500 text-sm p-2.5 bg-red-50 rounded border border-red-200">{error}</div>
        {/if}
        
        <div>
          <label for="name" class="block text-sm font-medium text-gray-700 mb-2">Full Name</label>
          <input 
            type="text" 
            id="name" 
            bind:value={name} 
            required 
            class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" 
            placeholder=""
          />
        </div>

        <div>
          <label for="email" class="block text-sm font-medium text-gray-700 mb-2">
            Email {#if REQUIRE_GMAIL_ONLY}<span class="text-blue-600 font-semibold">(Gmail only)</span>{/if}
          </label>
          <input 
            type="email" 
            id="email" 
            bind:value={email}
            on:input={() => validateEmail(email)}
            on:blur={() => validateEmail(email)}
            required 
            class="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 {emailError ? 'border-red-500' : 'border-gray-300'}" 
            placeholder={REQUIRE_GMAIL_ONLY ? "yourname@gmail.com" : "your@email.com"}
          />
          {#if emailError}
            <p class="mt-1 text-xs text-red-600 flex items-start gap-1">
              <svg class="w-4 h-4 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
              </svg>
              {emailError}
            </p>
          {:else if REQUIRE_GMAIL_ONLY && email}
            <p class="mt-1 text-xs text-blue-600 flex items-center gap-1">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
              </svg>
              Only @gmail.com addresses accepted
            </p>
          {/if}
        </div>

        <div>
          <label for="amount" class="block text-sm font-medium text-gray-700 mb-2">Amount (MYR)</label>
          <input 
            id="amount"
            type="text" 
            value={total.toFixed(2)} 
            readonly 
            class="w-full p-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700" 
          />
        </div>

        <div>
          <label for="description" class="block text-sm font-medium text-gray-700 mb-2">Description</label>
          <input 
            id="description"
            type="text" 
            value={generateFoodDescription(cartItems || [])} 
            readonly 
            class="w-full p-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700" 
          />
        </div>
      </div>
    {:else if selectedMethod === 'Spay'}
      <!-- Spay Payment -->
      <div class="bg-white rounded-lg p-6 shadow-sm space-y-4">
        <h3 class="text-lg font-semibold text-gray-900">Spay Payment</h3>
        
        <!-- Future Implementation Note -->
							<div class="bg-blue-50 border border-blue-200 rounded-lg p-3">
								<p class="text-sm text-blue-800">
									<span class="font-medium">Note:</span> Full Spay integration is planned for future implementation. QR is just for placeholder.
								</p>
							</div>        <div class="flex flex-col items-center gap-4">
          <img 
            alt="Spay QR Code" 
            class="w-48 h-48 border border-gray-300 p-2 bg-white" 
            src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=SPAY-{total.toFixed(2)}"
          />
          <p class="text-center text-gray-600">
            Scan QR code for payment of RM {total.toFixed(2)}
          </p>
        </div>
        
        <div class="bg-white p-4 rounded-lg border border-gray-200 mt-2 text-left">
          <div class="space-y-2 text-sm text-gray-700">
            <p><span class="font-medium">1.</span> Open Spay app on your phone</p>
            <p><span class="font-medium">2.</span> Tap "Scan QR Code"</p>
            <p><span class="font-medium">3.</span> Confirm the payment details</p>
          </div>
        </div>
      </div>
    {:else if selectedMethod === 'Cash'}
      <!-- Cash Payment Form -->
      <div class="bg-white rounded-lg p-4 shadow-sm space-y-4">
        <div>
          <label for="cash-name" class="block text-sm font-medium text-gray-700 mb-2">Full Name</label>
          <input 
            type="text" 
            id="cash-name" 
            bind:value={name} 
            required 
            class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" 
            placeholder=""
          />
        </div>

        <div>
          <label for="cash-email" class="block text-sm font-medium text-gray-700 mb-2">Email</label>
          <input 
            type="email" 
            id="cash-email" 
            bind:value={email} 
            required 
            class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" 
            placeholder=""
          />
        </div>

        <div>
          <label for="cash-amount" class="block text-sm font-medium text-gray-700 mb-2">Amount (MYR)</label>
          <input 
            id="cash-amount"
            type="text" 
            value={total.toFixed(2)} 
            readonly 
            class="w-full p-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700" 
          />
        </div>

        <div>
          <label for="cash-description" class="block text-sm font-medium text-gray-700 mb-2">Description</label>
          <input 
            id="cash-description"
            type="text" 
            value={generateFoodDescription(cartItems || [])} 
            readonly 
            class="w-full p-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700" 
          />
        </div>
      </div>
    {/if}
  </div>

  <!-- Bottom Pay Button -->
  <div class="fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-gray-200">
    <button 
      type="button" 
      class="w-full bg-blue-600 text-white py-4 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
      on:click={selectedMethod === 'BillPlz' ? handleBillplzPayment : handlePayment}
      disabled={isLoading || !selectedMethod || (selectedMethod === 'BillPlz' && (!name || !email)) || (selectedMethod === 'Cash' && (!name || !email))}
    >
      {#if isLoading}
        <div class="flex items-center justify-center gap-2">
          <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          Processing...
        </div>
      {:else if selectedMethod === 'Cash'}
        Confirm Order RM{total.toFixed(2)}
      {:else if selectedMethod === 'Spay'}
        Pay with Spay RM{total.toFixed(2)}
      {:else}
        Pay RM{total.toFixed(2)}
      {/if}
    </button>
  </div>

  <!-- Add bottom padding to prevent content from being hidden behind the fixed button -->
  <div class="h-20"></div>
</div>
  
  <style>
    @keyframes fade-in {
      from { opacity: 0; transform: translateY(-10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    
    .animate-fade-in {
      animation: fade-in 0.3s ease-out;
    }
  </style>