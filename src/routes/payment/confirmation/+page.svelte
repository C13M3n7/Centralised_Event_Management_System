<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { doc, getDoc, updateDoc, db } from '$lib/firebase';
    import { onSnapshot } from 'firebase/firestore';
    import { goto } from '$app/navigation';
    import { authStore } from '$features/authentication/stores/authStore';
    import { awardLoyaltyPoints, calculatePointsEarnedDynamic } from '$features/profile/services/loyaltyPointsService';
    import { UserPromoService, type PromoEarnedNotification } from '$features/shared/services/userPromoService';
    import PromoEarnedNotificationComponent from '$features/shared/components/PromoEarnedNotification.svelte';
    import { get } from 'svelte/store';
    
    let paymentStatus: 'processing' | 'pending' | 'paid' | 'failed' = 'processing';
    let paymentId = $page.url.searchParams.get('payment_id') || '';
    let paymentMethod = $page.url.searchParams.get('method') || '';
    let billplzId = $page.url.searchParams.get('billplz[id]') || '';
    let isPaidParam = $page.url.searchParams.get('billplz[paid]') === 'true';
    let qrCodeUrl = '';
    let error: string | null = null;
    let retryCount = 0;
    const maxRetries = 5;
    const retryDelay = 2000;
    
    // Order details from Firestore
    let vendorName = '';
    let vendorId = '';
    let eventId = '';
    let items: { name: string, price: number, quantity: number, customerNote?: string }[] = [];
    let subtotal = 0;
    let serviceFee = 0;
    let pointsDiscount = 0;
    let total = '0.00';
    let itemCount = 0;
    let description = '';
    
    // Loyalty points tracking
    let pointsAlreadyAwarded = false;
    let isLoyaltyMember = false; // Track if user is a loyalty member

    // Promo earned notifications
    let earnedPromos: PromoEarnedNotification[] = [];
    let showPromoNotification = false;

    function redirectToVendorMenu() {
        console.log('Redirecting with vendorId:', vendorId, 'eventId:', eventId);
        if (eventId && vendorId) {
            goto(`/events/${eventId}/fnb-menu/${vendorId}`);
        } else {
            goto('/fnb-menu');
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

    async function checkPaymentStatus() {
        try {
            // Handle Billplz callback (non-cash payments)
            if (isPaidParam && billplzId) {
                paymentStatus = 'paid';
                qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${billplzId}`;
                await fetchOrderDetails();
                await awardPointsForPurchase();
                triggerConfetti();
                return () => {};
            }

            if (!paymentId) {
                throw new Error('Missing payment reference');
            }

            const docRef = doc(db, 'fnbpayment', paymentId);

            // For cash payments
            if (paymentMethod === 'cash') {
                const unsubscribe = onSnapshot(docRef, async (docSnap) => {
                    try {
                        if (!docSnap.exists()) {
                            paymentStatus = 'pending';
                            await fetchOrderDetails();
                            return;
                        }

                        const data = docSnap.data();
                        paymentStatus = data.status === 'completed' ? 'paid' : 'pending';

                        if (paymentStatus === 'paid') {
                            qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${data.paymentReference || paymentId}`;
                            await fetchOrderDetails();
                            await awardPointsForPurchase();
                            triggerConfetti();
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
            if (data.status === 'completed') {
                paymentStatus = 'paid';
                qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${data.paymentReference || paymentId}`;
                await fetchOrderDetails();
                await awardPointsForPurchase();
                triggerConfetti();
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
            paymentStatus = paymentMethod === 'cash' ? 'pending' : 'failed';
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
                vendorName = data.vendorName || 'Unknown Vendor';
                vendorId = data.vendorId || '';
                eventId = data.eventId || '';
                items = data.items || [];
                description = data.description || '';
                total = data.amount ? data.amount.toFixed(2) : '0.00';
                
                console.log('Extracted vendorId:', vendorId);
                console.log('Extracted eventId:', eventId);
                
                itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
                subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);
                serviceFee = subtotal * 0.05;
                pointsDiscount = data.pointsDiscount || 0;
            }
        } catch (err) {
            console.error('Failed to fetch order details:', err);
        }
    }

    async function awardPointsForPurchase() {
        try {
            const auth = get(authStore);
            if (!auth?.user?.uid) {
                console.log('No authenticated user, skipping point award');
                return;
            }

            // Check if user is a loyalty member
            const userDoc = await getDoc(doc(db, 'users', auth.user.uid));
            if (!userDoc.exists()) {
                console.log('User document not found');
                return;
            }
            
            const userData = userDoc.data();
            isLoyaltyMember = userData.loyaltyMember === true;
            
            if (!isLoyaltyMember) {
                console.log('User is not a loyalty member - skipping points awarding');
                return;
            }

            // Check if points were already awarded in this session
            if (pointsAlreadyAwarded) {
                console.log('Points already awarded in this session, skipping');
                return;
            }

            // Check if points were already awarded in database
            const paymentDoc = await getDoc(doc(db, 'fnbpayment', paymentId));
            if (paymentDoc.exists()) {
                const paymentData = paymentDoc.data();
                if (paymentData.pointsAwarded === true) {
                    console.log('Points already awarded in database, skipping');
                    pointsAlreadyAwarded = true;
                    return;
                }
            }

            // Users can still earn points even if they used points for discount
            // Award points based on dynamic calculation for amount spent (after service fee)
            const originalSubtotal = subtotal - serviceFee;
            if (originalSubtotal > 0) {
                const pointsToAward = await calculatePointsEarnedDynamic(originalSubtotal);
                await awardLoyaltyPoints(
                    auth.user.uid,
                    pointsToAward,
                    `F&B Purchase - ${vendorName}`,
                    paymentId,
                    eventId
                );
                
                // Mark points as awarded in both session and database
                pointsAlreadyAwarded = true;
                await updateDoc(doc(db, 'fnbpayment', paymentId), {
                    pointsAwarded: true,
                    loyaltyPointsEarned: pointsToAward,
                    updatedAt: new Date().toISOString()
                });
                
                console.log(`Awarded ${pointsToAward} points for purchase of RM${originalSubtotal.toFixed(2)}`);
            }

            // Check for earned next_purchase promos
            await checkEarnedPromos(auth.user.uid, originalSubtotal);
        } catch (error) {
            console.error('Error awarding loyalty points:', error);
            // Don't show error to user, just log it
        }
    }

    async function checkEarnedPromos(userId: string, orderValue: number) {
        try {
            // Check for next_purchase promos based on spending
            const newPromos = await UserPromoService.checkAndAwardNextPurchasePromos(
                userId,
                orderValue,
                { applicationType: 'fnb', eventId, vendorId }
            );

            if (newPromos.length > 0) {
                earnedPromos = newPromos;
                // Show notification after a slight delay for better UX
                setTimeout(() => {
                    showPromoNotification = true;
                }, 1500);
            }
        } catch (error) {
            console.error('Error checking earned promos:', error);
            // Don't show error to user, just log it
        }
    }
    
    function triggerConfetti() {
        // @ts-ignore
        if (typeof window.confetti === 'function') {
            // @ts-ignore
            window.confetti({
                particleCount: 100,
                spread: 70,
                origin: { y: 0.6 }
            });
        }
    }

    onMount(() => {
        let unsubscribe: () => void = () => {};
        
        checkPaymentStatus().then((cleanup) => {
            unsubscribe = cleanup;
        });
        
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/fm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
        script.async = true;
        document.body.appendChild(script);
        
        return () => {
            document.body.removeChild(script);
            unsubscribe();
        };
    });
</script>

<div class="min-h-screen bg-gray-50 flex flex-col">
    <main class="flex-1 max-w-md mx-auto w-full p-6">
        {#if error || paymentStatus === 'failed'}
            <!-- Error State -->
            <div class="bg-white rounded-xl shadow-md p-6 text-center">
                <div class="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </div>
                
                <h1 class="text-2xl font-bold text-gray-800 mb-2">Payment Failed</h1>
                <p class="text-gray-600 mb-6">{error || 'Your payment could not be processed'}</p>
                
                <button 
                    on:click={redirectToVendorMenu}
                    class="w-full bg-blue-600 text-white py-2.5 rounded-lg font-medium hover:bg-blue-700 transition-colors"
                >
                    Return to Menu
                </button>
            </div>
        
        {:else if paymentStatus === 'processing' || (paymentStatus === 'pending' && paymentMethod === 'cash')}
        <!-- Loading/Pending State for Cash -->
        <div class="bg-white rounded-xl shadow-md p-6 text-center">
            <div class="flex flex-col items-center justify-center">
                {#if paymentMethod === 'cash'}
                    <div class="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mb-4">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <h2 class="text-xl font-semibold mb-2">Waiting for Staff</h2>
                    <p class="text-gray-600 mb-4">Please wait for a staff member to collect your cash payment</p>
                    <div class="bg-blue-50 p-4 rounded-lg text-left w-full mb-4">
                        <p class="text-sm font-medium text-blue-800">Order Reference: {paymentId}</p>
                        <p class="text-sm text-blue-600 mt-1">Show this to the staff</p>
                    </div>
                    
                    <!-- Updated Return to Menu button -->
                    <button 
                        on:click={redirectToVendorMenu}
                        class="w-full py-2.5 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                        Return to Menu
                    </button>
                {:else}
                    <div class="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p>
                        {paymentStatus === 'processing' 
                            ? 'Processing your payment...' 
                            : `Verifying payment... (Attempt ${retryCount}/${maxRetries})`}
                    </p>
                {/if}
            </div>
        </div>
        
        {:else if paymentStatus === 'paid'}
            <!-- Success State -->
            <div class="bg-white rounded-xl shadow-md p-6">
                <div class="text-center">
                    <div class="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 mb-4">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
    
                    <h1 class="text-2xl font-bold text-gray-800 mb-2">Payment Successful!</h1>
                    <p class="text-gray-600 mb-2">{description}</p>
                    <p class="text-gray-600 mb-6">
                        Thank you for your purchase! Your order has been successfully processed. 
                        A confirmation email has been sent to your email.
                    </p>
                </div>
    
                <!-- Payment Summary -->
                <div class="bg-gray-50 rounded-lg p-5 mb-6">
                    <div class="mb-4">
                        <h1 class="font-medium text-gray-900 text-center"><strong>{vendorName}</strong></h1>
                    </div>

                    <h2 class="text-lg font-medium mb-4 text-center">Payment Summary</h2>
                    
                    {#each items as item (item.name)}
                        <div class="flex justify-between items-start mb-4">
                            <div>
                                <p class="font-medium text-gray-900">{item.name}</p>
                                <p class="text-sm text-gray-500">Qty: {item.quantity}</p>
                                {#if item.customerNote}
                                    <p class="text-xs text-gray-500">Note: {item.customerNote}</p>
                                {/if}
                            </div>
                            <p class="font-medium text-gray-900">RM{(item.price * item.quantity).toFixed(2)}</p>
                        </div>
                    {/each}
                    
                    <div class="mt-6 pt-3 border-t border-gray-200 space-y-3">
                        <div class="flex justify-between">
                            <span class="text-gray-600">Subtotal</span>
                            <span class="text-gray-900">RM{subtotal.toFixed(2)}</span>
                        </div>
                        <div class="flex justify-between">
                            <span class="text-gray-600">Service Fee</span>
                            <span class="text-gray-900">RM{serviceFee.toFixed(2)}</span>
                        </div>
                        {#if pointsDiscount > 0}
                            <div class="flex justify-between text-green-600">
                                <span>Points Discount</span>
                                <span>-RM{pointsDiscount.toFixed(2)}</span>
                            </div>
                        {/if}
                        <div class="flex justify-between pt-3 border-t border-gray-200 font-semibold">
                            <span class="text-gray-900">Total</span>
                            <span class="text-gray-900">RM{total}</span>
                        </div>
                    </div>
                </div>
                
                <!-- Action Buttons -->
                <div class="flex flex-col gap-3">
                    <button 
                        on:click={redirectToVendorMenu}
                        class="w-full py-2.5 text-blue-600 font-medium hover:text-blue-800 transition-colors"
                    >
                        Return to Vendor Menu
                    </button>
                </div>
            </div>
        {/if}
    </main>
</div>

<!-- Promo Earned Notification -->
<PromoEarnedNotificationComponent 
  bind:isVisible={showPromoNotification}
  notifications={earnedPromos}
  on:close={handlePromoNotificationClose}
  on:viewPromos={handleViewPromos}
/><style>
</style>