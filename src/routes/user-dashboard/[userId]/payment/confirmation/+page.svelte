<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { doc, getDoc, updateDoc, db } from '$lib/firebase';
    import { onSnapshot } from 'firebase/firestore';
    import { goto } from '$app/navigation';
    import { EmailService } from '../../../../../features/authentication/services/emailService';
    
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
    
    // Rating and feedback
    let rating = 0;
    let feedback = '';
    let isSubmittingFeedback = false;
    let feedbackSubmitted = false;
    let userIdFromUrl = '';
    
    // Email sending state
    let emailSent = false;
    let emailError = '';
    let userEmail = '';
    let userName = '';
  
    // Subscribe to page store to get current URL
    $: {
      if ($page.url.pathname.startsWith('/user-dashboard/')) {
        const pathParts = $page.url.pathname.split('/');
        if (pathParts.length > 2) {
          userIdFromUrl = pathParts[2];
        }
      }
    }

    function redirectToVendorMenu() {
        console.log('Redirecting with vendorId:', vendorId, 'eventId:', eventId);
        if (userIdFromUrl && eventId && vendorId) {
            goto(`/user-dashboard/${userIdFromUrl}/events/${eventId}/fnb-menu/${vendorId}`);
        } else {
            goto('/fnb-menu');
        }
    }

    async function checkPaymentStatus() {
        try {
            // Handle Billplz callback (non-cash payments)
            if (isPaidParam && billplzId) {
                paymentStatus = 'paid';
                qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${billplzId}`;
                await fetchOrderDetails();
                triggerConfetti();
                // Send confirmation email automatically
                await sendPaymentConfirmationEmail();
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
                            console.log('[DEBUG] Document does not exist, setting status to pending');
                            paymentStatus = 'pending';
                            await fetchOrderDetails();
                            return;
                        }

                        const data = docSnap.data();
                        console.log('[DEBUG] Firestore data received:', { 
                            status: data.status, 
                            paymentId, 
                            currentPaymentStatus: paymentStatus 
                        });
                        
                        // For cash payments, switch to payment confirmation when status becomes 'paid'
                        // Also handle 'completed' for backward compatibility
                        paymentStatus = (data.status === 'paid' || data.status === 'completed') ? 'paid' : 'pending';
                        
                        console.log('[DEBUG] Updated paymentStatus to:', paymentStatus);

                        if (paymentStatus === 'paid') {
                            qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${data.paymentReference || paymentId}`;
                            await fetchOrderDetails();
                            triggerConfetti();
                            console.log('[DEBUG] Payment confirmed! Showing success page');
                        } else {
                            await fetchOrderDetails();
                            console.log('[DEBUG] Still waiting for payment confirmation');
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
                triggerConfetti();
                // Send confirmation email automatically
                await sendPaymentConfirmationEmail();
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
                userEmail = data.userEmail || data.email || '';
                userName = data.userName || data.customerName || 'Customer';
                
                // Fallback: try to get user info from users collection if missing
                if (!userEmail && userIdFromUrl) {
                    try {
                        const userDocRef = doc(db, 'users', userIdFromUrl);
                        const userDocSnap = await getDoc(userDocRef);
                        if (userDocSnap.exists()) {
                            const userData = userDocSnap.data();
                            userEmail = userEmail || userData.email || '';
                            userName = userName === 'Customer' ? (userData.name || userData.fullName || 'Customer') : userName;
                        }
                    } catch (userErr) {
                        console.error('Failed to fetch user details:', userErr);
                    }
                }
                
                console.log('Extracted vendorId:', vendorId);
                console.log('Extracted eventId:', eventId);
                console.log('User email:', userEmail);
                console.log('User name:', userName);
                
                itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
                subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);
                serviceFee = subtotal * 0.05;
                pointsDiscount = data.pointsDiscount || 0;
            }
        } catch (err) {
            console.error('Failed to fetch order details:', err);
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
    
    async function sendPaymentConfirmationEmail() {
        if (!userEmail || !paymentId || emailSent) return;
        
        try {
            console.log('Sending payment confirmation email to:', userEmail);
            
            await EmailService.sendFnbPaymentConfirmation({
                email: userEmail,
                userName: userName,
                orderId: paymentId,
                orderDetails: {
                    vendor: vendorName,
                    total: parseFloat(total),
                    date: new Date().toISOString(),
                    items: items.map(item => ({
                        name: item.name,
                        quantity: item.quantity,
                        price: item.price
                    })),
                    subtotal: subtotal,
                    serviceFee: serviceFee,
                    pointsDiscount: pointsDiscount
                }
            });
            
            emailSent = true;
            console.log('Payment confirmation email sent successfully');
            
        } catch (err) {
            console.error('Failed to send payment confirmation email:', err);
            emailError = 'Failed to send confirmation email';
        }
    }
    
    async function submitFeedback() {
        if (!rating) {
            error = 'Please select a rating';
            return;
        }
        
        isSubmittingFeedback = true;
        error = null;
        
        try {
            if (paymentId) {
                const docRef = doc(db, 'fnbpayment', paymentId);
                await updateDoc(docRef, {
                    rating,
                    feedback,
                    feedbackSubmitted: true
                });
            }
            feedbackSubmitted = true;
        } catch (err) {
            error = 'Failed to submit feedback. Please try again.';
        } finally {
            isSubmittingFeedback = false;
        }
    }
    
    onMount(() => {
        let unsubscribe: () => void = () => {};
        
        checkPaymentStatus().then((cleanup) => {
            unsubscribe = cleanup;
        });
        
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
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
                    <p class="text-gray-600 mb-4">Please wait for a staff member to collect your cash payment and confirm it in the system</p>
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
                    <p class="text-gray-600 mb-4">
                        Thank you for your purchase! Your order has been successfully processed.
                    </p>
                    
                    <!-- Email Status Indicator -->
                    {#if emailSent}
                        <div class="bg-green-50 border border-green-200 rounded-lg p-3 mb-4">
                            <div class="flex items-center">
                                <svg class="w-5 h-5 text-green-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                                </svg>
                                <p class="text-sm text-green-700">✅ Confirmation email sent to {userEmail}</p>
                            </div>
                        </div>
                    {:else if emailError}
                        <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
                            <div class="flex items-center">
                                <svg class="w-5 h-5 text-yellow-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 15.5c-.77.833.192 2.5 1.732 2.5z"></path>
                                </svg>
                                <p class="text-sm text-yellow-700">⚠️ Email notification pending</p>
                            </div>
                        </div>
                    {:else if userEmail}
                        <div class="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
                            <div class="flex items-center">
                                <svg class="w-5 h-5 text-blue-600 mr-2 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                    <path class="opacity-75" fill="currentColor" d="m4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                <p class="text-sm text-blue-700">📧 Sending confirmation email to {userEmail}...</p>
                            </div>
                        </div>
                    {/if}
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
               
                <!-- Star Rating -->
                {#if !feedbackSubmitted}
                    <div class="mb-6">
                        <h2 class="text-lg font-medium mb-4 text-center">Rate Your Experience</h2>
                        <div class="flex justify-center gap-2 mb-4">
                            {#each [1, 2, 3, 4, 5] as star}
                                <button
                                    on:click={() => rating = star}
                                    class="focus:outline-none"
                                    aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                                >
                                    <svg
                                        class="w-8 h-8"
                                        fill={star <= rating ? '#FBBF24' : 'none'}
                                        stroke={star <= rating ? '#FBBF24' : '#D1D5DB'}
                                        viewBox="0 0 24 24"
                                        xmlns="http://www.w3.org/2000/svg"
                                    >
                                        <path
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            stroke-width="2"
                                            d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.783-.57-.38-1.81.588-1.81h4.915a1 1 0 00.95-.69l1.519-4.674z"
                                        />
                                    </svg>
                                </button>
                            {/each}
                        </div>
                        
                        <!-- Feedback Form -->
                        <div class="bg-gray-50 rounded-lg p-5">
                            <label for="feedback" class="block text-sm font-medium text-gray-700 mb-2">
                                Your Feedback (Optional)
                            </label>
                            <textarea
                                id="feedback"
                                bind:value={feedback}
                                rows="4"
                                class="w-full p-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                                placeholder="Share your experience..."
                            ></textarea>
                            
                            {#if error}
                                <p class="text-red-500 text-sm mt-2">{error}</p>
                            {/if}
                            
                            <button
                                on:click={submitFeedback}
                                class="w-full mt-4 bg-blue-600 text-white py-2.5 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:bg-gray-400"
                                disabled={isSubmittingFeedback}
                            >
                                {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                            </button>
                        </div>
                    </div>
                {:else}
                    <div class="bg-green-50 rounded-lg p-4 mb-6 text-center">
                        <p class="text-green-700">Thank you for your feedback!</p>
                    </div>
                {/if}
                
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

<style>
</style>