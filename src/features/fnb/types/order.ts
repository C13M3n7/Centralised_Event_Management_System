// src/features/fnb/types/order.ts
import { Timestamp } from "firebase/firestore";

export type OrderStatus = 'processing' | 'pending' | 'paid' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'failed';

export interface OrderItemVariant {
  name: string;
  priceAdjustment: number;
}

export interface OrderItem {
  name: string;
  price: number;
  quantity: number;
  customerNote?: string;
  variants?: OrderItemVariant[];
}

export interface Order {
  id: string;                   // This will be the fnbpayment document ID
  amount: number;
  billplzId: string;
  billplzUrl: string;
  createdAt: string | Timestamp;
  description: string;
  email: string;
  eventId: string;
  items: OrderItem[];
  name: string;                 // Customer name
  status: OrderStatus;
  vendorId: string;
  vendorName: string;
  customerNote?: string;        // General order note
}