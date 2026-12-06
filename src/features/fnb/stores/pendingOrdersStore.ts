import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export interface PendingOrder {
  paymentId: string;
  vendorName: string;
  totalAmount: number;
  orderTime: string;
  tableCode?: string;
  tableId?: string;
  eventId?: string;
  userId?: string;
  vendorId?: string;
  method: 'Cash' | 'Spay';
}

function createPendingOrdersStore() {
  const STORAGE_KEY = 'fnb_pending_orders';

  // Load from localStorage
  const loadFromStorage = (): PendingOrder[] => {
    if (!browser) return [];
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Failed to load pending orders:', error);
      return [];
    }
  };

  const { subscribe, set, update } = writable<PendingOrder[]>(loadFromStorage());

  // Save to localStorage whenever the store updates
  subscribe(orders => {
    if (browser) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
      } catch (error) {
        console.error('Failed to save pending orders:', error);
      }
    }
  });

  return {
    subscribe,
    
    // Add a pending order
    addOrder: (order: PendingOrder) => {
      update(orders => {
        // Check if order already exists
        const exists = orders.some(o => o.paymentId === order.paymentId);
        if (!exists) {
          return [...orders, order];
        }
        return orders;
      });
    },

    // Remove a pending order (when payment is completed)
    removeOrder: (paymentId: string) => {
      update(orders => orders.filter(o => o.paymentId !== paymentId));
    },

    // Clear all pending orders
    clearAll: () => {
      set([]);
    },

    // Get count of pending orders
    getCount: (orders: PendingOrder[]): number => {
      return orders.length;
    }
  };
}

export const pendingOrders = createPendingOrdersStore();
