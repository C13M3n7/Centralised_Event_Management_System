// src/features/profile/types/order.ts
export type OrderStatus = 'completed' | 'preparing' | 'cancelled' | 'delivered';

export interface Vendor {
  name: string;
  image?: string;
}

export interface Order {
  id: string | number;
  vendor: Vendor;
  status: OrderStatus;
  date: string;
  items: OrderItem[];
  subtotal: number;  // Add this property
  serviceFee: number;
  pointsUsed: number;
  pointsDiscount: number;
  total: number;
  paymentMethod: string;
  canReview?: boolean;
}


export interface OrderItem {
    id: string;
    name: string;
    price: number;
    quantity: number;
    image?: string;
    note?: string;
}

export interface OrderVendor {
    name: string;
    image?: string;
}