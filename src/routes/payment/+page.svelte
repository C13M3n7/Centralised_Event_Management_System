<svelte:head>
  <title>City Services - Payment</title>
</svelte:head>

<script lang="ts">
    import { cart, getVendorItemCount, clearVendorCart } from '$features/fnb/stores/cartStore';
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { addDoc, collection, updateDoc, db } from '$lib/firebase';
    import { authStore } from '$features/authentication/stores/authStore';
    import { 
        getLoyaltyBalance, 
        redeemLoyaltyPoints, 
        pointsToMoneyDynamic, 
        calculatePointsEarnedDynamic,
        type LoyaltyPointsAccount
    } from '$features/profile/services/loyaltyPointsService';
    import { onMount } from 'svelte';
    import { get } from 'svelte/store';
  
    // Get vendorId and userId from URL params
    let vendorId: string | null = null;
    let eventId: string | null = null;
  
    // Subscribe to page store to get current URL
    $: {
        // Extract eventId and vendorId from query string
        const queryString = $page.url.search;
        const pathInQuery = queryString.substring(1); // Remove the leading '?'
        const pathParts = pathInQuery.split('/');
        
        if (pathParts.length >= 4) {
            eventId = pathParts[1];
            vendorId = pathParts[3];
        } else if ($page.url.pathname.includes('/fnb-menu/')) {
            // Alternative extraction if coming from direct menu link
            const menuPathParts = $page.url.pathname.split('/');
            if (menuPathParts.length >= 7) {
                eventId = menuPathParts[4];
                vendorId = menuPathParts[6];
            }
        }

        console.log('Extracted eventId:', eventId);
        console.log('Extracted vendorId:', vendorId);
    }

    let showPaymentSection = false;
    let paymentSuccess = false;
    let selectedPaymentMethod = "";
    let showBillplzForm = false;
    let showSpayForm = false;
    let showCashForm = false;
    let paymentReference = "";
    let processingPayment = false;
    
    // Billplz and Cash form variables
    let name = '';
    let email = '';
    let amount = '';
    let description = 'Payment for event tickets';
    let isLoading = false;
    let paymentUrl = '';
    let error = '';

    // Loyalty points system
    let loyaltyAccount: LoyaltyPointsAccount | null = null;
    let availablePoints = 0;
    let availablePointsValue = 0;
    let usePoints = false;
    let loyaltyLoading = false;
    let isBackButtonLoading = false;
    
    // Update points value when available points change
    $: if (availablePoints > 0) {
        pointsToMoneyDynamic(availablePoints).then(value => {
            availablePointsValue = value;
        });
    }

    // Declare all reactive variables
    let subtotal = 0;
    let serviceFee = 0;
    let grandTotalBeforeDiscount = 0;
    let maxRedeemablePoints = 0;
    let pointsDiscount = 0;
    let total = '0.00';
    let itemCount = 0;
    let paymentError: string | null = null;
    let retryCount = 0;
    const maxRetries = 2;
    
    // Reactive calculations
    $: {
        const currentCart = vendorId ? $cart[vendorId] : null;
        const items = currentCart?.items || [];
        
        subtotal = items.reduce((total, item) => total + (item.basePrice * item.quantity), 0);
        serviceFee = subtotal * 0.05;
        grandTotalBeforeDiscount = subtotal + serviceFee;
        if (usePoints && availablePoints > 0) {
            calculatePointsEarnedDynamic(grandTotalBeforeDiscount).then(maxForBill => {
                maxRedeemablePoints = Math.min(availablePoints, maxForBill);
                return pointsToMoneyDynamic(maxRedeemablePoints);
            }).then(discount => {
                pointsDiscount = discount;
            });
        } else {
            maxRedeemablePoints = 0;
            pointsDiscount = 0;
        }
        total = Math.max(0, (grandTotalBeforeDiscount - pointsDiscount)).toFixed(2);
        amount = total;
        itemCount = vendorId ? getVendorItemCount($cart, vendorId) : 0;
    }

    // Load user's loyalty points on component mount
    onMount(async () => {
        try {
            const auth = get(authStore);
            if (auth?.user?.uid) {
                loyaltyLoading = true;
                loyaltyAccount = await getLoyaltyBalance(auth.user.uid);
                availablePoints = loyaltyAccount?.availablePoints || 0;
            }
        } catch (err) {
            console.error('Error loading loyalty points:', err);
            availablePoints = 0;
        } finally {
            loyaltyLoading = false;
        }
    });

    function proceedToPayment() {
      showPaymentSection = true;
      setTimeout(() => {
        const paymentSection = document.getElementById('payment-section');
        if (paymentSection) {
          paymentSection.scrollIntoView({ behavior: 'smooth' });
        }
      }, 50);
    }
  
    function selectPaymentMethod(method: string) {
        selectedPaymentMethod = method;
        showBillplzForm = method === 'Card';
        showSpayForm = method === 'Spay';
        showCashForm = method === 'Cash';
        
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

    async function handleBillplzSubmit() {
        if (!name || !email) {
            error = 'Please fill in all fields';
            return;
        }

        isLoading = true;
        error = '';
        paymentError = null;

        try {
            const currentCart = vendorId ? $cart[vendorId] : null;
            const items = currentCart?.items || [];
            
            // Redeem loyalty points if being used
            let pointsRedeemed = 0;
            if (usePoints && maxRedeemablePoints > 0) {
                const auth = get(authStore);
                if (auth?.user?.uid) {
                    try {
                        await redeemLoyaltyPoints(
                            auth.user.uid, 
                            maxRedeemablePoints, 
                            'temp-order-id', // Will be updated with actual order ID
                            `F&B Payment - ${vendorId ? $cart[vendorId]?.vendor?.businessName : 'Vendor'}`
                        );
                        pointsRedeemed = maxRedeemablePoints;
                        // Update available points for UI
                        availablePoints -= maxRedeemablePoints;
                    } catch (pointsError) {
                        console.error('Error redeeming loyalty points:', pointsError);
                        // Continue with payment even if points redemption fails
                    }
                }
            }
            
            const paymentRef = await addDoc(collection(db, 'fnbpayment'), {
                name,
                email,
                amount: parseFloat(total),
                originalAmount: grandTotalBeforeDiscount,
                pointsUsed: pointsRedeemed,
                pointsDiscount: pointsDiscount,
                description: "Payment for cart items",
                status: 'paid',
                createdAt: new Date().toISOString(),
                items: items.map(item => ({
                    name: item.name,
                    price: item.basePrice,
                    quantity: item.quantity,
                    customerNote: item.customerNote || ''
                })),
                vendorId: vendorId,
                vendorName: vendorId ? $cart[vendorId]?.vendor?.businessName : '',
                eventId: eventId
            });

            const response = await fetch('/api/create-bill', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    name,
                    email,
                    amount: parseFloat(total),
                    description: "Payment for cart items",
                    callback_url: `${window.location.origin}/api/callback?payment_id=${paymentRef.id}`,
                    redirect_url: `${window.location.origin}/payment/confirmation?payment_id=${paymentRef.id}`
                })
            });

            if (!response.ok) {
                throw new Error('Failed to create bill');
            }

            const bill = await response.json();

            await updateDoc(paymentRef, {
                billplzId: bill.id,
                billplzUrl: bill.url
            });

            if (vendorId) {
                clearVendorCart(vendorId);
            }

            window.location.href = bill.url;
        } catch (err) {
            console.error('Payment error:', err);
            error = err instanceof Error ? err.message : 'Payment failed. Please try again.';
            isLoading = false;
            
            if (retryCount < maxRetries) {
                retryCount++;
                setTimeout(handleBillplzSubmit, 1000);
            } else {
                paymentError = 'Payment processing failed after multiple attempts. Please try a different method.';
            }
        }
    }

    async function handleCashSubmit() {
        if (!name || !email) {
            error = 'Please fill in all fields';
            return;
        }

        isLoading = true;
        error = '';
        paymentError = null;

        try {
            if (!vendorId) throw new Error("Vendor ID not found");
            
            const currentCart = $cart[vendorId];
            const items = currentCart?.items || [];
            const now = new Date().toISOString();
            
            // Redeem loyalty points if being used
            let pointsRedeemed = 0;
            if (usePoints && maxRedeemablePoints > 0) {
                const auth = get(authStore);
                if (auth?.user?.uid) {
                    try {
                        await redeemLoyaltyPoints(
                            auth.user.uid, 
                            maxRedeemablePoints, 
                            'temp-order-id', // Will be updated with actual order ID
                            `F&B Payment - ${currentCart?.vendor?.businessName || 'Vendor'}`
                        );
                        pointsRedeemed = maxRedeemablePoints;
                        // Update available points for UI
                        availablePoints -= maxRedeemablePoints;
                    } catch (pointsError) {
                        console.error('Error redeeming loyalty points:', pointsError);
                        // Continue with payment even if points redemption fails
                    }
                }
            }
            
            // Create payment document with consistent structure
            const paymentRef = await addDoc(collection(db, 'fnbpayment'), {
                amount: parseFloat(total),
                originalAmount: grandTotalBeforeDiscount,
                pointsUsed: pointsRedeemed,
                pointsDiscount: pointsDiscount,
                createdAt: now,
                updatedAt: now,
                description: "Cash payment for cart items",
                email: email,
                eventId: eventId,
                items: items.map(item => ({
                    name: item.name,
                    price: item.basePrice,
                    quantity: item.quantity
                })),
                name: name,
                paymentMethod: 'cash',
                paymentReference: `CASH-${Date.now().toString().slice(-8)}`,
                status: 'pending',
                vendorId: vendorId,
                vendorName: currentCart?.vendor?.businessName || ''
            });

            // Clear the cart
            clearVendorCart(vendorId);

            // Redirect with the Firestore document ID
            goto(`/payment/confirmation?payment_id=${paymentRef.id}&method=cash&event_id=${eventId}&vendor_id=${vendorId}`);
        } catch (err) {
            console.error('Payment confirmation error:', err);
            error = err instanceof Error ? err.message : 'Failed to confirm payment. Please try again.';
            isLoading = false;
            
            if (retryCount < maxRetries) {
                retryCount++;
                setTimeout(handleCashSubmit, 1000);
            } else {
                paymentError = 'Payment processing failed after multiple attempts. Please try a different method.';
            }
        }
    }
</script>

<div class="min-h-screen bg-gray-50 flex flex-col">
    <!-- Header -->
    <div class="sticky top-0 z-10 bg-white px-6 py-5 border-b border-gray-100 flex items-center justify-between">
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
            class="text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed" 
            aria-label="Back"
        >
            {#if isBackButtonLoading}
                <svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
            {:else}
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                </svg>
            {/if}
        </button>
        <h1 class="text-lg font-semibold text-gray-900">Payment</h1>
        <div class="w-5"></div>
    </div>

    {#if paymentSuccess}
        <div class="bg-green-50 border-l-4 border-green-400 p-4 mx-6 my-4">
            <div class="flex">
                <div class="flex-shrink-0">
                    <svg class="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
                    </svg>
                </div>
                <div class="ml-3">
                    <p class="text-sm text-green-700">
                        Order confirmed! Your order has been placed. Reference: {paymentReference}
                    </p>
                </div>
            </div>
        </div>
    {/if}
  
    <!-- Scrollable Content -->
    <main class="flex-1 overflow-y-auto pb-24">
        <!-- Vendor Info -->
        {#if vendorId && $cart[vendorId]?.vendor}
            <div class="px-6 py-5 border-b border-gray-100">
                <div class="flex items-center space-x-4">
                    {#if $cart[vendorId].vendor.logoUrl}
                        <img
                            src={$cart[vendorId].vendor.logoUrl}
                            alt={$cart[vendorId].vendor.businessName}
                            class="h-12 w-12 rounded-full object-cover"
                        />
                    {:else}
                        <div class="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center">
                            <svg class="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                            </svg>
                        </div>
                    {/if}
                    <div>
                        <h2 class="font-medium text-gray-900">{$cart[vendorId].vendor.businessName}</h2>
                        <p class="text-sm text-gray-600">{itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
                    </div>
                </div>
            </div>
        {/if}
  
        <!-- Order Summary -->
        <div class="px-6 py-5">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">Your Order</h2>
            
            <div class="space-y-4">
                {#if vendorId && $cart[vendorId]?.items}
                    {#each $cart[vendorId].items as item (item.id)}
                        <div class="flex justify-between items-start">
                            <div class="flex items-start space-x-4">
                                {#if item.imageUrl}
                                    <img src={item.imageUrl} alt={item.name} class="h-16 w-16 rounded-lg object-cover" />
                                {:else}
                                    <div class="h-16 w-16 rounded-lg bg-gray-100 flex items-center justify-center">
                                        <svg class="h-6 w-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                                        </svg>
                                    </div>
                                {/if}
                                <div>
                                    <p class="font-medium text-gray-900">{item.name}</p>
                                    <p class="text-sm text-gray-600 mt-1">Qty: {item.quantity}</p>
                                    {#if item.customerNote}
                                        <p class="text-xs text-gray-600 mt-1">Note: {item.customerNote}</p>
                                    {/if}
                                </div>
                            </div>
                            <p class="font-medium text-gray-900">RM{(item.basePrice * item.quantity).toFixed(2)}</p>
                        </div>
                    {/each}
                {:else}
                    <div class="text-center py-8">
                        <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <h3 class="mt-4 text-lg font-medium text-gray-900">No items in cart</h3>
                        <p class="mt-1 text-sm text-gray-600">Please add items to your cart first</p>
                        <button
                            on:click={() => {
                                if (eventId && vendorId) {
                                    goto(`/events/${eventId}/fnb-menu/${vendorId}`);
                                } else {
                                    goto('/fnb-menu');
                                }
                            }}
                            class="mt-6 rounded-full bg-gray-900 px-6 py-3 text-white font-medium hover:bg-gray-800 active:bg-gray-700 transition-colors"
                        >
                            Browse Menu
                        </button>
                    </div>
                {/if}
            </div>
  
            <!-- Loyalty Points Section -->
            {#if loyaltyLoading}
                <div class="mt-6 pt-6 border-t border-gray-200">
                    <div class="flex items-center justify-between mb-3">
                        <h3 class="text-md font-medium text-gray-900">Loyalty Points</h3>
                        <div class="animate-pulse bg-gray-200 h-4 w-20 rounded"></div>
                    </div>
                </div>
            {:else if availablePoints > 0 && vendorId && $cart[vendorId]?.items?.length > 0}
                <div class="mt-6 pt-6 border-t border-gray-200">
                    <div class="flex items-center justify-between mb-3">
                        <h3 class="text-md font-medium text-gray-900">Loyalty Points</h3>
                        <span class="text-sm text-gray-600">
                            {availablePoints} pts (RM{availablePointsValue.toFixed(2)})
                        </span>
                    </div>
                    
                    <div class="bg-green-50 rounded-lg p-4">
                        <label class="flex items-center justify-between cursor-pointer">
                            <div class="flex items-center space-x-3">
                                <div class="relative rounded-full w-10 h-5 transition-colors {usePoints ? 'bg-green-600' : 'bg-gray-300'}"
                                    class:bg-green-600={usePoints}
                                    class:bg-gray-300={!usePoints}>
                                    <input 
                                        type="checkbox" 
                                        bind:checked={usePoints}
                                        class="absolute opacity-0 w-0 h-0"
                                    >
                                    <span class="absolute left-0 top-0 bottom-0 w-5 h-5 rounded-full shadow-md transform transition-transform bg-white"
                                        class:translate-x-5={usePoints}
                                        class:translate-x-0={!usePoints}>
                                    </span>
                                </div>
                                <span class="font-medium text-gray-900">Use points</span>
                            </div>
                            {#if usePoints}
                                <span class="text-emerald-700 font-medium">
                                    -RM{pointsDiscount.toFixed(2)}
                                </span>
                            {/if}
                        </label>
                        
                        {#if usePoints && maxRedeemablePoints > 0}
                            <p class="mt-2 text-sm text-green-800">
                                Using {maxRedeemablePoints} of {availablePoints} available points
                            </p>
                        {:else if usePoints}
                            <p class="mt-2 text-sm text-yellow-600">
                                Not enough points for this purchase
                            </p>
                        {/if}
                    </div>
                </div>
            {/if}
  
            <!-- Order Totals -->
            {#if vendorId && $cart[vendorId]?.items?.length > 0}
                <div class="mt-6 pt-6 border-t border-gray-200 space-y-3">
                    <div class="flex justify-between">
                        <span class="text-gray-600">Subtotal</span>
                        <span class="text-gray-900">RM{subtotal.toFixed(2)}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-gray-600">Service Fee</span>
                        <span class="text-gray-900">RM{serviceFee.toFixed(2)}</span>
                    </div>
                    {#if usePoints}
                        <div class="flex justify-between text-emerald-700">
                            <span>Points Discount</span>
                            <span>-RM{pointsDiscount.toFixed(2)}</span>
                        </div>
                    {/if}
                    <div class="flex justify-between pt-3 border-t suyo-border-gray-200 mt-3 font-semibold">
                        <span class="text-gray-900">Total</span>
                        <span class="text-gray-900">RM{total}</span>
                    </div>
                </div>
            {/if}
        </div>

        <!-- Payment Methods Section -->
        {#if vendorId && $cart[vendorId]?.items?.length > 0}
            <div id="payment-section" class="px-6 py-5 border-t border-gray-200 {showPaymentSection ? '' : 'hidden'}">
                <h3 class="text-base font-medium mt-0 mb-4">Payment Method</h3>
                <div class="mt-4">
                    <button type="button" class={`p-3 border rounded-lg mb-3 cursor-pointer transition-all ${
                        selectedPaymentMethod === 'Card' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                    }`} on:click={() => selectPaymentMethod('Card')} aria-label="Select Credit/Debit Card as payment method">
                        <div class="flex items-center gap-3">
                            <img src="https://cdn-icons-png.flaticon.com/512/9063/9063313.png" alt="Billplz" class="w-8 h-8 rounded" />
                            <div>
                                <span class="font-medium">Credit/Debit Card</span>
                                <span class="block text-xs text-gray-600">Visa, Mastercard, etc.</span>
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
                                <span class="block text-xs text-gray-600">Alternative payment</span>
                            </div>
                        </div>
                    </button>

                    <button type="button" class={`p-3 border rounded-lg mb-3 cursor-pointer transition-all ${
                        selectedPaymentMethod === 'Cash' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                    }`} on:click={() => selectPaymentMethod('Cash')} aria-label="Select Cash as payment method">
                        <div class="flex items-center gap-3">
                            <img src="https://cdn-icons-png.flaticon.com/512/5220/5220037.png" alt="Cash" class="w-8 h-8 rounded" />
                            <div>
                                <span class="font-medium">Cash</span>
                                <span class="block text-xs text-gray-600">Physical payment</span>
                            </div>
                        </div>
                    </button>
                </div>

                <div class="mt-5 transition-all duration-300">
                    {#if showBillplzForm}
                        <div class="payment-form-container p-5 bg-gray-50 rounded-lg border border-gray-200 mb-5 animate-fade-in">
                            {#if paymentError}
                                <div class="text-red-500 mb-4 p-2.5 bg-red-50 rounded border border-red-200">
                                    {paymentError}
                                </div>
                            {:else if error}
                                <div class="text-red-500 mb-4 p-2.5 bg-red-50 rounded border border-red-200">
                                    {error}
                                </div>
                            {/if}
                            
                            <form on:submit|preventDefault={handleBillplzSubmit}>
                                <div class="mb-4">
                                    <label for="name" class="block text-sm mb-1">Full Name</label>
                                    <input type="text" id="name" bind:value={name} required 
                                        class="w-full p-2.5 border border-gray-300 rounded" />
                                </div>
                            
                                <div class="mb-4">
                                    <label for="email" class="block text-sm mb-1">Email</label>
                                    <input type="email" id="email" bind:value={email} required 
                                        class="w-full p-2.5 border border-gray-300 rounded" />
                                </div>
                            
                                <div class="mb-4">
                                    <label for="amount" class="block text-sm mb-1">Amount (MYR)</label>
                                    <input type="number" id="amount" bind:value={amount} min="1" step="0.01" readonly 
                                        class="w-full p-2.5 border border-gray-300 rounded bg-gray-100" />
                                </div>
                                <div class="mb-4">
                                    <label for="description" class="block text-sm mb-1">Description</label>
                                    <div id="description" class="w-full p-2.5 border border-gray-300 rounded bg-gray-100 min-h-20">
                                        Payment for {itemCount} {itemCount === 1 ? 'item' : 'items'}
                                    </div>
                                </div>
                            
                                <button type="submit" class="w-full py-3.5 rounded text-white font-medium bg-blue-600 disabled:bg-gray-400" 
                                    disabled={isLoading || parseFloat(total) <= 0}>
                                    {isLoading ? 'Processing...' : `Pay RM${total}`}
                                </button>
                            </form>
                        </div>
                    {/if}
                
                    {#if showSpayForm}
                        <div class="payment-form-container p-5 bg-gray-50 rounded-lg border border-gray-200 mb-5 animate-fade-in">
                            <h3 class="text-base font-medium mt-0 mb-4">Spay Payment</h3>
                            <div class="flex flex-col items-center gap-4">
                                <img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=SPAY-{amount}-{Date.now()}" 
                                     alt="Spay QR Code" class="w-48 h-48 border border-gray-300 p-2 bg-white" />
                                <p>Scan this QR code to complete your payment of RM {amount}</p>
                                <div class="bg-white p-4 rounded-lg border border-gray-200 mt-2 text-left">
                                    <p class="mb-2">1. Open Spay app on your phone</p>
                                    <p class="mb-2">2. Tap "Scan QR Code"</p>
                                    <p class="mb-0">3. Confirm the payment details</p>
                                </div>
                            </div>
                        </div>
                    {/if}

                    {#if showCashForm}
                        <div class="payment-form-container p-5 bg-gray-50 rounded-lg border border-gray-200 mb-5 animate-fade-in">
                            {#if paymentError}
                                <div class="text-red-500 mb-4 p-2.5 bg-red-50 rounded border border-red-200">
                                    {paymentError}
                                </div>
                            {:else if error}
                                <div class="text-red-500 mb-4 p-2.5 bg-red-50 rounded border border-red-200">
                                    {error}
                                </div>
                            {/if}
                            
                            <form on:submit|preventDefault={handleCashSubmit}>
                                <div class="mb-4">
                                    <label for="cash-name" class="block text-sm mb-1">Full Name</label>
                                    <input type="text" id="cash-name" bind:value={name} required 
                                        class="w-full p-2.5 border border-gray-300 rounded" />
                                </div>
                            
                                <div class="mb-4">
                                    <label for="cash-email" class="block text-sm mb-1">Email</label>
                                    <input type="email" id="cash-email" bind:value={email} required 
                                        class="w-full p-2.5 border border-gray-300 rounded" />
                                </div>
                            
                                <div class="mb-4">
                                    <label for="cash-amount" class="block text-sm mb-1">Amount (MYR)</label>
                                    <input type="number" id="cash-amount" bind:value={amount} min="1" step="0.01" readonly 
                                        class="w-full p-2.5 border border-gray-300 rounded bg-gray-100" />
                                </div>
                                <div class="mb-4">
                                    <label for="cash-description" class="block text-sm mb-1">Description</label>
                                    <div id="cash-description" class="w-full p-2.5 border border-gray-300 rounded bg-gray-100 min-h-20">
                                        Payment for {itemCount} {itemCount === 1 ? 'item' : 'items'}
                                    </div>
                                </div>
                            
                                <button type="submit" class="w-full py-3.5 rounded text-white font-medium bg-blue-600 disabled:bg-gray-400" 
                                    disabled={isLoading || parseFloat(total) <= 0}>
                                    {isLoading ? 'Processing...' : `Confirm Order RM${total}`}
                                </button>
                            </form>
                        </div>
                    {/if}
                </div>
            </div>
        {/if}
    </main>

    <!-- Sticky Payment Button -->
    {#if vendorId && $cart[vendorId]?.items?.length > 0 && !showPaymentSection}
        <div class="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 shadow-lg">
            <button 
                class="w-full py-3.5 rounded-lg text-white font-medium bg-blue-600 hover:bg-blue-700 transition-colors" 
                on:click={proceedToPayment}
                disabled={parseFloat(total) <= 0}>
                Pay RM{total}
            </button>
        </div>
    {/if}
</div>

<style>
    .hidden {
        display: none;
    }
    
    .animate-fade-in {
        animation: fadeIn 0.3s ease-in-out;
    }
    
    @keyframes fadeIn {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
    }
</style>