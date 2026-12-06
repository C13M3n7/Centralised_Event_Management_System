<!-- src\routes\profile\orders\fnb\[orderId]\+page.svelte -->
<script lang="ts">
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { onMount } from 'svelte';
    import { doc, getDoc } from 'firebase/firestore';
    import { db } from '$lib/firebase';
    import ReceiptIcon from '$features/shared/icons/ReceiptIcon.svelte';
    import StarIcon from '$features/shared/icons/StarIcon.svelte';
    import FnbReceipt from '$features/fnb/components/FnbReceipt.svelte';
  
    // Get userId from page params
    const userId = $page.params.userId;
  
    // Define proper TypeScript interfaces
    interface Vendor {
      name: string;
      image?: string;
      rating: number;
      reviews: number;
    }
  
    interface OrderItem {
      id: string;
      name: string;
      price: number;
      quantity: number;
      note?: string;
    }
  
    interface PaymentDetails {
      method: string;
      transactionId: string;
      amount: number;
      serviceFee: number;
      pointsEarned: number;
      pointsUsed: number;
    }
  
    interface Order {
      id: string;
      vendor: Vendor;
      date: string;
      status: string;
      items: OrderItem[];
      payment: PaymentDetails;
    }
  
    // Mock data with proper typing
    const order: Order = {
      id: $page.params.orderId,
      vendor: {
        name: 'Burger House',
        image: '/images/vendors/burger-house.jpg',
        rating: 4.5,
        reviews: 124
      },
      date: '2023-05-15 14:30',
      status: 'completed',
      items: [
        {
          id: '1',
          name: 'Classic Burger',
          price: 12.90,
          quantity: 2,
          note: 'No onions'
        },
        {
          id: '2',
          name: 'French Fries',
          price: 5.90,
          quantity: 1
        }
      ],
      payment: {
        method: 'Spay',
        transactionId: 'TXN-1746203247482',
        amount: 31.70,
        serviceFee: 1.50,
        pointsEarned: 31,
        pointsUsed: 0
      }
    };
    
    // State for loading real order data
    let loading = true;
    let realOrder: any = null;
    let error: string | null = null;
    
    // Receipt modal state
    let showReceiptModal = false;
    
    // Load real order data
    onMount(async () => {
      try {
        const orderId = $page.params.orderId;
        const docRef = doc(db, 'fnbpayment', orderId);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          realOrder = {
            id: docSnap.id,
            ...docSnap.data()
          };
        } else {
          error = 'Order not found';
        }
      } catch (err) {
        console.error('Error loading order:', err);
        error = 'Failed to load order details';
      } finally {
        loading = false;
      }
    });
  
    function generateReceipt(): void {
      showReceiptModal = true;
    }
    
    function closeReceiptModal() {
      showReceiptModal = false;
    }
  </script>
  
  <div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="max-w-2xl mx-auto">
      {#if loading}
        <div class="flex justify-center items-center h-64">
          <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-500"></div>
        </div>
        <p class="text-center text-gray-500">Loading order details...</p>
      {:else if error}
        <div class="text-center py-8">
          <p class="text-red-500 mb-4">Error: {error}</p>
          <button on:click={() => window.location.reload()} class="px-4 py-2 bg-green-600 text-white rounded-lg">
            Try Again
          </button>
        </div>
      {:else}
        <!-- Back Button -->
        <div class="flex items-center mb-4">
        <button 
          on:click={() => goto(`/user-dashboard/${userId}/profile/orders/tickets`)}
          class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Back to My Tickets"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 class="text-xl font-bold text-gray-900 ml-1">Order Details</h1>
        </div>
      
      <!-- Vendor Card -->
      <div class="bg-white rounded-xl shadow-sm p-4 mb-6">
        <div class="flex items-center gap-4 mb-4">
          <div class="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-4m-4 0H9m-4 0H5m14 0v-5.586a1 1 0 00-.293-.707l-2.121-2.121A1 1 0 0016 10.586V7" />
            </svg>
          </div>
          <div>
            <h2 class="font-medium text-gray-900">{realOrder?.vendorName || 'Vendor'}</h2>
            <div class="flex items-center mt-1">
              <span class="text-sm text-gray-500 capitalize">{realOrder?.status || 'pending'}</span>
            </div>
          </div>
        </div>
        <div class="flex justify-between text-sm text-gray-500">
          <span>Order #{realOrder?.id}</span>
          <span>{realOrder?.createdAt ? new Date(realOrder.createdAt).toLocaleDateString() : ''}</span>
        </div>
      </div>
      
      <!-- Order Items -->
      <div class="bg-white rounded-xl shadow-sm p-6 mb-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Items</h2>
        <div class="space-y-4">
          {#each (realOrder?.items || []) as item, i}
            <div class="flex justify-between items-start">
              <div>
                <p class="font-medium text-gray-900">{item.name}</p>
                <p class="text-sm text-gray-500 mt-1">Qty: {item.quantity}</p>
                {#if item.customerNote}
                  <p class="text-xs text-gray-400 mt-1">Note: {item.customerNote}</p>
                {/if}
              </div>
              <p class="font-medium text-gray-900">RM{((item.price || 0) * (item.quantity || 0)).toFixed(2)}</p>
            </div>
          {/each}
        </div>
      </div>
      
      <!-- Payment Summary -->
      <div class="bg-white rounded-xl shadow-sm p-6 mb-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Payment Summary</h2>
        <div class="space-y-3">
          <div class="flex justify-between pt-3 border-t border-gray-200 font-semibold">
            <span class="text-gray-900">Total</span>
            <span class="text-gray-900">RM{(realOrder?.amount || 0).toFixed(2)}</span>
          </div>
          <div class="flex justify-between pt-3 text-sm">
            <span class="text-gray-500">Payment Method</span>
            <span class="text-gray-900">{realOrder?.paymentMethod || 'N/A'}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-gray-500">Transaction ID</span>
            <span class="text-gray-900 font-mono text-xs">{realOrder?.billplzId || realOrder?.paymentReference || 'N/A'}</span>
          </div>
        </div>
      </div>
      
      <!-- Actions -->
      <div class="bg-white rounded-xl shadow-sm p-6">        
        <div class="flex space-x-3">
          <button
            on:click={generateReceipt}
            class="flex-1 bg-green-600 text-white py-3 rounded-lg font-medium hover:bg-green-700 transition-colors flex items-center justify-center"
          >
            <ReceiptIcon className="w-5 h-5 mr-2" />
            View Receipt
          </button>
          <button
            class="flex-1 border border-gray-300 text-gray-900 py-3 rounded-lg font-medium hover:bg-gray-50 transition-colors flex items-center justify-center"
          >
            <StarIcon className="w-5 h-5 mr-2" />
            Rate Order
          </button>
        </div>
      </div>
      {/if}
    </div>
    </div>
  </div>

<!-- Receipt Modal -->
{#if showReceiptModal && realOrder}
  <FnbReceipt 
    order={realOrder} 
    isVisible={showReceiptModal} 
    onClose={closeReceiptModal} 
  />
{/if}