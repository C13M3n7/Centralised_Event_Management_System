// src/features/vendorDashboard/services/orderService.ts
import { getFirestore, doc, updateDoc, getDoc } from 'firebase/firestore';
import type { OrderStatus } from '$features/fnb/types/order';

export async function updateOrderStatus(orderId: string, newStatus: OrderStatus): Promise<void> {
  const db = getFirestore();
  const orderRef = doc(db, 'fnbpayment', orderId);
  
  // Get current order data to check if visibleToVendor is already set
  const orderSnap = await getDoc(orderRef);
  const orderData = orderSnap.data();
  
  const updateData: any = {
    status: newStatus,
    updatedAt: new Date().toISOString()
  };
  
  // If order is being marked as paid and visibleToVendor is not set, set it to true
  // This handles the case where vendor manually confirms cash payments
  if (newStatus === 'paid' && !orderData?.visibleToVendor) {
    updateData.visibleToVendor = true;
    updateData.vendorConfirmedAt = new Date().toISOString();
  }
  
  await updateDoc(orderRef, updateData);
}