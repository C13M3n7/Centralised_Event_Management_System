<svelte:head>
  <title>City Services - F&B Payment</title>
</svelte:head>

<script lang="ts">
    console.log('Payment page script started');
    
    import { cart } from '$features/fnb/stores/cartStore';
    import { goto } from '$app/navigation';
    import { onMount } from 'svelte';
    import { addDoc, collection, updateDoc, getDoc, doc, db } from '$lib/firebase';
    import type { MultiVendorCart, CartItem, VendorCart } from '$features/fnb/stores/cartStore';
    import { page } from '$app/stores';
    import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
    import { authStore } from '$features/authentication/stores/authStore';
    import { 
        getLoyaltyBalance, 
        redeemLoyaltyPoints, 
        pointsToMoneyDynamic,
        calculatePointsEarnedDynamic,
        getMaxRedeemablePointsDynamic,
        type LoyaltyPointsAccount
    } from '$features/profile/services/loyaltyPointsService';
    import { get } from 'svelte/store';
    import { pendingOrders } from '$features/fnb/stores/pendingOrdersStore';
    
    console.log('Payment page imports completed');
  
    // Configuration: Set to true to enforce Gmail-only addresses for F&B payments
    const REQUIRE_GMAIL_ONLY = true;
  
    let selectedMethod: string = 'BillPlz'; // Pre-select credit card
    let showBillplzForm = false;
    
    // Billplz form variables
    let name = '';
    let email = '';
    let error = '';
    let isLoading = false;
    let emailError = ''; // Separate email validation error
    let isEmailValid = false; // Track email validity

    // Loyalty points functionality
    let usePoints = false;
    let loyaltyAccount: LoyaltyPointsAccount | null = null;
    let availablePoints = 0;
    let pointsDiscount = 0;
    let loyaltyLoading = false;
    let isLoyaltyMember = false; // Add this to track if user is a loyalty member
    let isBackButtonLoading = false;
    
    // Calculate points value reactively
    // Points value will be calculated dynamically using admin configuration
    let pointsValue = 0;
    let maxRedeemablePoints = 0;

    // Payment processing state to prevent UI flickering
    let isProcessingPayment = false;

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

    // Generate unique payment reference for cash orders
    function generatePaymentReference(): string {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substring(2, 8);
        return `CASH-${timestamp}-${random}`.toUpperCase();
    }

    // Get vendor information from URL parameters  
    let vendorId = '';
    
    // Table information
    let tableId = '';
    let tableCode = '';
    let eventId = '';
    
    // Extract table parameters from URL
    $: tableCodeParam = $page.url.searchParams.get('tableCode');
    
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

            // Load user's loyalty points and auto-fill email/name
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
                
                // Only load loyalty points if user is a loyalty member
                if (isLoyaltyMember) {
                    loyaltyAccount = await getLoyaltyBalance(auth.user.uid);
                    availablePoints = loyaltyAccount?.availablePoints || 0;
                    console.log('Loaded loyalty points for loyalty member:', availablePoints);
                } else {
                    console.log('User is not a loyalty member');
                    availablePoints = 0;
                }
                
                // Auto-fill email for authenticated user
                if (auth.user.email && !email) {
                    email = auth.user.email;
                    console.log('Auto-filled email:', email);
                    // Trigger validation immediately after auto-fill
                    validateEmail(email);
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
            
            console.log('onMount completed successfully');
        } catch (error) {
            console.error('Error in onMount:', error);
            availablePoints = 0;
        } finally {
            loyaltyLoading = false;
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
    
    // Calculate totals based on actual cart data with fallbacks
    $: subtotal = cartItems?.reduce((total: number, item: CartItem) => 
        total + calculateItemPrice(item) * item.quantity, 0) || 0;
    $: serviceFee = subtotal * 0.05; // 5% service fee
    
    // Calculate total quantity of all items
    $: totalQuantity = cartItems?.reduce((total: number, item: CartItem) => total + item.quantity, 0) || 0;
    
    // Calculate points discount and final total - FIXED: Remove isProcessingPayment check
    $: {
        if (usePoints && availablePoints > 0 && isLoyaltyMember) {
            // Calculate maximum redeemable points using admin configuration
            getMaxRedeemablePointsDynamic(subtotal + serviceFee, availablePoints).then(maxForBill => {
                maxRedeemablePoints = maxForBill;
                return pointsToMoneyDynamic(maxRedeemablePoints);
            }).then(discount => {
                pointsDiscount = discount;
                pointsValue = discount; // Update display value
            }).catch(error => {
                console.error('Error calculating points discount:', error);
                pointsDiscount = 0;
                pointsValue = 0;
            });
        } else {
            pointsDiscount = 0;
            pointsValue = 0;
            maxRedeemablePoints = 0;
        }
    }
    $: total = subtotal + serviceFee - pointsDiscount;
  
    // Real-time email validation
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
              console.log('❌ Invalid - incomplete Gmail domain');
              return;
            }
          } else {
            // Valid Gmail format
            emailError = '';
            isEmailValid = true;
            console.log('✅ Valid Gmail address');
            return;
          }
        }
        // Still typing, no @ yet
        emailError = '';
        isEmailValid = false;
        console.log('Still typing, no @ yet');
      } else {
        // Comprehensive email validation regex for any domain
        const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        
        if (!emailRegex.test(emailValue)) {
          if (emailValue.includes('@')) {
            emailError = 'Please enter a valid email address (e.g., user@gmail.com)';
            isEmailValid = false;
          } else {
            emailError = '';
            isEmailValid = false;
          }
          return;
        }
        
        // Email is valid
        emailError = '';
        isEmailValid = true;
      }
    }
    
    // Reactive validation when email changes
    $: if (email) {
      validateEmail(email);
    }

    function selectPaymentMethod(method: string) {
      selectedMethod = method;
      // No longer need to show/hide form - it's always visible
    }
  
    async function handleBillplzPayment() {
      if (isProcessingPayment) {
        console.log('Payment already in progress, ignoring duplicate request');
        return;
      }

      if (!name || !email) {
        error = 'Please fill in all required fields (Name and Email)';
        return;
      }

      // Validate email format with Gmail enforcement if enabled
      if (REQUIRE_GMAIL_ONLY) {
        const gmailRegex = /^[a-zA-Z0-9._-]+@gmail\.com$/i;
        if (!gmailRegex.test(email)) {
          error = 'Only Gmail addresses (@gmail.com) are accepted for food & beverage payments. Please use your Gmail account.';
          return;
        }
      } else {
        // Standard email validation
        const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(email)) {
          error = 'Invalid email format. Please enter a valid email address (e.g., user@gmail.com)';
          return;
        }
      }

      // Calculate final total RIGHT BEFORE payment to ensure accuracy
      const finalTotal = subtotal + serviceFee - pointsDiscount;
      
      // Validate amount
      if (finalTotal <= 0) {
        error = 'Invalid payment amount. Total must be greater than RM 0.00';
        return;
      }

      if (finalTotal > 100000) {
        error = 'Payment amount of RM ' + finalTotal.toFixed(2) + ' exceeds maximum limit of RM 100,000.00';
        return;
      }

      isLoading = true;
      isProcessingPayment = true;
      error = '';
  
      try {
        console.log('Billplz payment started, total:', finalTotal);

        // Create payment record in Firestore first
        const paymentRef = await addDoc(collection(db, 'fnbpayment'), {
          name: name || '',
          email: email || '',
          amount: finalTotal,
          description: generateFoodDescription(cartItems || []),
          status: 'paid', // Card payments are immediately marked as paid
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          method: 'BillPlz',
          pointsUsed: usePoints || false,
          pointsDiscount: pointsDiscount || 0,
          vendorId: vendorId || '',
          vendorName: vendorName || currentVendor?.businessName || 'Unknown Vendor',
          vendor: vendorName || currentVendor?.businessName || 'Unknown Vendor',
          tableId: tableId || '',
          tableCode: tableCode || '',
          eventId: eventId || '',
          timestamp: new Date(),
          items: (cartItems || []).map(item => ({
            id: item.id || '',
            name: item.name || '',
            quantity: item.quantity || 0,
            price: calculateItemPrice(item),
            variants: item.variants || [],
            note: item.customerNote || ''
          }))
        });

        console.log('Payment record created with ID:', paymentRef.id);
  
        // Call our SvelteKit endpoint to create Billplz bill
        const billData = {
          name,
          email,
          amount: finalTotal,
          description: generateFoodDescription(cartItems || []),
          callback_url: `${window.location.origin}/api/callback?payment_id=${paymentRef.id}`,
          redirect_url: `${window.location.origin}/fnb-payment/confirmation?payment_id=${paymentRef.id}${tableCodeParam ? `&tableCode=${tableCodeParam}` : ''}${vendorId ? `&vendorId=${vendorId}` : ''}`
        };

        console.log('Creating Billplz bill with amount:', finalTotal);
        console.log('Bill data:', {
          name: billData.name,
          email: billData.email,
          amount: billData.amount,
          description: billData.description?.substring(0, 100)
        });

        const response = await fetch('/api/create-bill', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(billData)
        });
  
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ 
            error: 'Network error or server is unavailable' 
          }));
          console.error('Failed to create bill:', {
            status: response.status,
            statusText: response.statusText,
            errorData
          });
          
          // Provide detailed error messages based on status code
          let detailedError = 'Failed to create payment bill. ';
          if (response.status === 400) {
            detailedError += 'Invalid payment information provided. Please check your details.';
          } else if (response.status === 401 || response.status === 403) {
            detailedError += 'Payment service authentication failed. Please contact support.';
          } else if (response.status === 500) {
            detailedError += 'Payment service error. Please try again or contact support.';
          } else if (response.status === 503) {
            detailedError += 'Payment service is temporarily unavailable. Please try again later.';
          } else {
            detailedError += errorData.error || 'Unknown error occurred. Please try again.';
          }
          
          throw new Error(detailedError);
        }
  
        const bill = await response.json();
        console.log('Billplz bill created:', bill.id);

        // Update Firestore with Billplz ID immediately
        try {
          await updateDoc(paymentRef, {
            billplzId: bill.id,
            billplzUrl: bill.url,
            status: 'paid' // Update status to paid for card payments
          });
          console.log('Billplz ID successfully stored in Firestore');
        } catch (updateError) {
          console.error('Failed to update Firestore with Billplz ID:', updateError);
          throw new Error('Failed to complete payment setup. Please try again.');
        }
  
        console.log('Redirecting to Billplz...');
        // Redirect to Billplz payment page
        window.location.href = bill.url;
      } catch (err) {
        console.error('Payment processing error:', err);
        
        // Provide user-friendly error messages
        if (err instanceof Error) {
          error = err.message;
        } else {
          error = 'Payment processing failed. Please check your internet connection and try again. If the problem persists, please contact support.';
        }
        
        isLoading = false;
        isProcessingPayment = false;
      }
    }
  
    async function handlePayment() {
      if (isProcessingPayment) {
        console.log('Payment already in progress, ignoring duplicate request');
        return;
      }

      if (!selectedMethod) {
        alert('Please select a payment method.');
        return;
      }

      // If Billplz, we handle it separately
      if (selectedMethod === 'BillPlz') {
        return;
      }

      // Validate required fields for Cash payment only
      if (selectedMethod === 'Cash' && (!name || !email)) {
        error = 'Please fill in all required fields (Name and Email)';
        return;
      }

      // Validate email format with Gmail enforcement for Cash
      if (selectedMethod === 'Cash') {
        if (REQUIRE_GMAIL_ONLY) {
          const gmailRegex = /^[a-zA-Z0-9._-]+@gmail\.com$/i;
          if (!gmailRegex.test(email)) {
            error = 'Only Gmail addresses (@gmail.com) are accepted for food & beverage payments. Please use your Gmail account.';
            return;
          }
        } else {
          // Standard email validation
          const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
          if (!emailRegex.test(email)) {
            error = 'Invalid email format. Please enter a valid email address (e.g., user@gmail.com)';
            return;
          }
        }
      }

      isLoading = true;
      isProcessingPayment = true;
      error = '';

      try {
        // Determine status based on payment method (FIXED)
        const paymentStatus = selectedMethod === 'Cash' ? 'pending' : 'paid';
        
        // Generate payment reference for cash orders (FIXED)
        const paymentReference = selectedMethod === 'Cash' ? generatePaymentReference() : '';

        // Create payment record in Firestore
        const paymentData = {
          name: name || '',
          email: email || '',
          amount: total,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          description: generateFoodDescription(cartItems || []),
          method: selectedMethod,
          status: paymentStatus, // Use the correct status
          timestamp: new Date(),
          items: (cartItems || []).map(item => ({
            id: item.id || '',
            name: item.name || '',
            quantity: item.quantity || 0,
            price: calculateItemPrice(item),
            variants: item.variants || [],
            note: item.customerNote || ''
          })),
          pointsUsed: usePoints || false,
          pointsDiscount: pointsDiscount || 0,
          vendorId: vendorId || '',
          vendorName: vendorName || currentVendor?.businessName || 'Unknown Vendor',
          vendor: vendorName || currentVendor?.businessName || 'Unknown Vendor',
          tableId: tableId || '',
          tableCode: tableCode || '',
          eventId: eventId || '',
          // Add payment reference for cash orders (FIXED)
          ...(selectedMethod === 'Cash' && { paymentReference })
        };

        console.log('Creating payment with data:', paymentData);
        const paymentRef = await addDoc(collection(db, 'fnbpayment'), paymentData);
        console.log('Payment created successfully:', paymentRef.id);

        // ADD PENDING ORDER TO NOTIFICATION SYSTEM FOR CASH ORDERS (FIXED)
        if (selectedMethod === 'Cash') {
          pendingOrders.addOrder({
            paymentId: paymentRef.id,
            vendorName: vendorName || currentVendor?.businessName || 'Unknown Vendor',
            totalAmount: total,
            orderTime: new Date().toISOString(),
            tableCode: tableCode || tableCodeParam || '',
            tableId: tableId || '',
            eventId: eventId || '',
            vendorId: vendorId || '',
            method: 'Cash',
          });
          console.log('Added cash order to pending orders notification');
        }
        
        // Simulate processing time
        await new Promise((r) => setTimeout(r, 1500));
        
        // Clear all carts
        cart.set({});
        
        // Redirect to payment confirmation with payment ID
        const confirmationUrl = `/fnb-payment/confirmation?payment_id=${paymentRef.id}&method=${selectedMethod}${tableCodeParam ? `&tableCode=${tableCodeParam}` : ''}${vendorId ? `&vendorId=${vendorId}` : ''}`;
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
        isProcessingPayment = false;
      }
    }

    function handleImageError(event: Event) {
      const target = event.target as HTMLImageElement;
      target.src = '/fallback.png';
    }
  </script>
  
<!-- The rest of your HTML template remains exactly the same -->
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
            const backUrl = tableCodeParam 
              ? `/events/${eventId}/fnb-menu/${vendorId}?tableCode=${tableCodeParam}&openCart=true`
              : `/events/${eventId}/fnb-menu/${vendorId}?openCart=true`;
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
          <span class="text-sm text-gray-500">{availablePoints} pts (RM{pointsValue.toFixed(2)} max)</span>
        </div>
        <div class="flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-200">
          <label for="usePoints" class="text-sm text-green-700 font-medium cursor-pointer">Use points</label>
          <div class="relative">
            <input 
              type="checkbox" 
              id="usePoints"
              bind:checked={usePoints}
              disabled={isProcessingPayment}
              class="sr-only"
            />
            <label 
              for="usePoints" 
              class={`flex items-center ${isProcessingPayment ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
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
          <span class="text-emerald-700">Points Discount</span>
          <span class="text-emerald-700">-RM{pointsDiscount.toFixed(2)}</span>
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
            <p class={`text-xs ${selectedMethod === 'BillPlz' ? 'text-gray-700' : 'text-gray-500'}`}>Visa, Mastercard, etc</p>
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
        {#if REQUIRE_GMAIL_ONLY}
          <div class="text-blue-700 text-sm p-3 bg-blue-50 rounded-lg border-l-4 border-blue-500 flex items-start gap-2">
            <svg class="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/>
            </svg>
            <div>
              <p class="font-semibold">Gmail Required</p>
              <p class="mt-1">For F&B payments, only Gmail addresses (@gmail.com) are accepted. Please use your Gmail account.</p>
            </div>
          </div>
        {/if}
        
        {#if error}
          <div class="text-red-700 text-sm p-3 bg-red-50 rounded-lg border-l-4 border-red-500 flex items-start gap-2">
            <svg class="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
            </svg>
            <div>
              <p class="font-semibold">Payment Error</p>
              <p class="mt-1">{error}</p>
            </div>
          </div>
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
            on:input={() => {
              console.log('Input event fired, email:', email);
              validateEmail(email);
            }}
            on:blur={() => {
              console.log('Blur event fired, email:', email);
              validateEmail(email);
            }}
            required
            aria-invalid={!!emailError}
            class="w-full p-3 border-2 rounded-lg transition-all duration-200 focus:outline-none focus:ring-2"
            class:border-gray-300={!emailError && !isEmailValid}
            class:focus\:ring-blue-500={!emailError && !isEmailValid}
            class:border-red-500={!!emailError}
            class:focus\:ring-red-500={!!emailError}
            class:border-green-500={isEmailValid && !emailError}
            class:focus\:ring-green-500={isEmailValid && !emailError}
            placeholder={REQUIRE_GMAIL_ONLY ? "yourname@gmail.com" : "user@gmail.com"}
          />
          
          <!-- Always show validation feedback area -->
          <div class="mt-2 min-h-[24px]">
            {#if emailError}
              <p class="text-sm text-red-600 font-medium flex items-center gap-1 animate-shake">
                <svg class="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
                </svg>
                {emailError}
              </p>
            {:else if isEmailValid}
              <p class="text-sm text-green-600 font-medium flex items-center gap-1">
                <svg class="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
                </svg>
                ✓ Valid Gmail address
              </p>
            {:else if REQUIRE_GMAIL_ONLY && email}
              <p class="text-sm text-gray-500">Please enter a Gmail address (@gmail.com)</p>
            {/if}
          </div>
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
        {#if REQUIRE_GMAIL_ONLY}
          <div class="text-blue-700 text-sm p-3 bg-blue-50 rounded-lg border-l-4 border-blue-500 flex items-start gap-2">
            <svg class="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/>
            </svg>
            <div>
              <p class="font-semibold">Gmail Required</p>
              <p class="mt-1">For F&B payments, only Gmail addresses (@gmail.com) are accepted. Please use your Gmail account.</p>
            </div>
          </div>
        {/if}

        {#if error}
          <div class="text-red-700 text-sm p-3 bg-red-50 rounded-lg border-l-4 border-red-500 flex items-start gap-2">
            <svg class="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
            </svg>
            <div>
              <p class="font-semibold">Payment Error</p>
              <p class="mt-1">{error}</p>
            </div>
          </div>
        {/if}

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
          <label for="cash-email" class="block text-sm font-medium text-gray-700 mb-2">
            Email {#if REQUIRE_GMAIL_ONLY}<span class="text-blue-600">(Gmail only)</span>{/if}
          </label>
          <input
            type="email"
            id="cash-email"
            bind:value={email}
            on:input={() => validateEmail(email)}
            on:blur={() => validateEmail(email)}
            required
            aria-invalid={!!emailError}
            class="w-full p-3 rounded-lg transition-colors focus:outline-none border-2"
            class:border-gray-300={!emailError && !isEmailValid}
            class:border-red-500={!!emailError && !!email}
            class:focus\:ring-red-500={!!emailError && !!email}
            class:border-green-500={isEmailValid && !!email}
            class:focus\:ring-green-500={isEmailValid && !!email}
            class:focus\:border-blue-500={!emailError && !isEmailValid}
            placeholder={REQUIRE_GMAIL_ONLY ? "yourname@gmail.com" : "user@gmail.com"}
          />
          <!-- Email validation feedback -->
          <div class="min-h-[28px] mt-1">
            {#if emailError && email}
              <p class="text-sm text-red-600 flex items-center gap-1 animate-shake">
                <svg class="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
                </svg>
                {emailError}
              </p>
            {:else if isEmailValid && email}
              <p class="text-sm text-green-600 flex items-center gap-1">
                <svg class="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
                </svg>
                ✓ Valid Gmail address
              </p>
            {/if}
          </div>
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
      class="w-full bg-blue-600 text-white py-4 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      on:click={selectedMethod === 'BillPlz' ? handleBillplzPayment : handlePayment}
      disabled={isLoading || !selectedMethod || (selectedMethod === 'BillPlz' && (!name || !email || !isEmailValid || !!emailError)) || (selectedMethod === 'Cash' && (!name || !email || !isEmailValid || !!emailError))}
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
      {:else if emailError && selectedMethod === 'BillPlz'}
        Invalid Email - Cannot Process Payment
      {:else}
        Pay RM{total.toFixed(2)}
      {/if}
    </button>
  </div>

  <!-- Add bottom padding to prevent content from being hidden behind the fixed button -->
  <div class="h-20"></div>
</div>

<style>
  /* Fix browser autofill background so validation borders are visible */
  :global(input:-webkit-autofill),
  :global(input:-webkit-autofill:focus) {
    -webkit-box-shadow: 0 0 0px 1000px white inset !important;
    box-shadow: 0 0 0px 1000px white inset !important;
    -webkit-text-fill-color: #111827 !important; /* gray-900 */
  }

  @keyframes fade-in {
    from { opacity: 0; transform: translateY(-10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    10%, 30%, 50%, 70%, 90% { transform: translateX(-2px); }
    20%, 40%, 60%, 80% { transform: translateX(2px); }
  }
  
  .animate-fade-in {
    animation: fade-in 0.3s ease-out;
  }
  
  .animate-shake {
    animation: shake 0.3s ease-in-out;
  }
</style>