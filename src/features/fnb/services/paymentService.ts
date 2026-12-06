// features/fnb/services/paymentService.ts
import { goto } from '$app/navigation';
import { cart } from '../stores/cartStore';
import type { CartItem, VendorCart, MultiVendorCart } from '../stores/cartStore';

type PaymentMethod = 'BillPlz' | 'Spay' | 'Cash';

interface PaymentResult {
    success: boolean;
    transactionId?: string;
    error?: string;
}

interface FnbTotals {
    subtotal: number;
    pointsDiscount: number;
    total: number;
    itemsCount: number;
}

export async function processFnbPayment(
    method: PaymentMethod,
    vendorId: string,
    pointsUsed: number = 0
): Promise<PaymentResult> {
    try {
        // Validate payment method
        if (!['BillPlz', 'Spay', 'Cash'].includes(method)) {
            throw new Error('Invalid payment method for F&B');
        }

        // Get current cart items for the specific vendor
        let vendorCartItems: CartItem[] = [];
        cart.update(currentCart => {
            vendorCartItems = currentCart[vendorId]?.items || [];
            return currentCart;
        });

        // Validate there are items to pay for
        if (vendorCartItems.length === 0) {
            throw new Error('No items in cart to process payment');
        }

        // Calculate totals
        const { total } = calculateFnbTotals(vendorCartItems, pointsUsed);

        // Validate minimum amount
        if (total <= 0) {
            throw new Error('Payment amount must be greater than 0');
        }

        // Simulate API call with proper typing
        const paymentResponse = await simulatePaymentApiCall(method, total);

        if (!paymentResponse.success) {
            throw new Error(paymentResponse.error || 'Payment failed');
        }

        // Clear vendor cart and redirect on success
        clearVendorCart(vendorId);
        goto('/payment-confirmation');

        return {
            success: true,
            transactionId: paymentResponse.transactionId
        };
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Payment processing failed'
        };
    }
}

export function calculateFnbTotals(items: CartItem[], points: number = 0): FnbTotals {
    // Calculate price including variants
    const calculateItemPrice = (item: CartItem) => {
        const variantsTotal = item.variants?.reduce((sum, variant) => sum + variant.priceAdjustment, 0) || 0;
        return (item.basePrice + variantsTotal) * item.quantity;
    };

    const subtotal = items.reduce((total, item) => total + calculateItemPrice(item), 0);
    const pointsDiscount = Math.min(points, subtotal);
    const total = Math.max(0, subtotal - pointsDiscount);

    return {
        subtotal,
        pointsDiscount,
        total,
        itemsCount: items.reduce((count, item) => count + item.quantity, 0)
    };
}

// Helper function for simulating payment API
async function simulatePaymentApiCall(
    method: PaymentMethod,
    amount: number
): Promise<{ success: boolean; transactionId?: string; error?: string }> {
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    // Simulate random failures for testing
    const shouldFail = Math.random() < 0.1; // 10% chance of failure
    if (shouldFail) {
        return {
            success: false,
            error: 'Payment processor unavailable'
        };
    }

    return {
        success: true,
        transactionId: `TXN-${Date.now()}-${method}`
    };
}

// Helper function to clear a specific vendor's cart
function clearVendorCart(vendorId: string) {
    cart.update(currentCart => {
        const updatedCart = { ...currentCart };
        delete updatedCart[vendorId];
        return updatedCart;
    });
}