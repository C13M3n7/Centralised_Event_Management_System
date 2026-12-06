import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { decryptData } from '$features/shared/utils/encryption';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '$lib/firebase';

export const POST: RequestHandler = async ({ request }) => {
  try {
    const { qrData } = await request.json();

    // Debug: print the raw QR string and the decrypted payload
    console.log('[DEBUG] Received QR string:', qrData);
    console.log('[DEBUG] QR string length:', qrData?.length);
    console.log('[DEBUG] QR string type:', typeof qrData);
    
    const ticketInfo = decryptData(qrData);
    console.log('[DEBUG] Decrypted ticketInfo:', ticketInfo);
    console.log('[DEBUG] Decrypted type:', typeof ticketInfo);

    if (!ticketInfo) {
      console.log('[DEBUG] Failed to decrypt QR data');
      return json({ status: 'invalid', error: 'Failed to decrypt QR data' });
    }

    if (!ticketInfo?.paymentId) {
      console.log('[DEBUG] No paymentId found in decrypted data. Available keys:', Object.keys(ticketInfo || {}));
      return json({ status: 'invalid', error: 'No paymentId in QR data' });
    }

    console.log('[DEBUG] Looking for payment with ID:', ticketInfo.paymentId);
    const paymentRef = doc(db, 'payments', ticketInfo.paymentId);
    const paymentSnap = await getDoc(paymentRef);

    if (!paymentSnap.exists()) {
      console.log('[DEBUG] Payment not found in database:', ticketInfo.paymentId);
      return json({ status: 'invalid', error: 'Payment not found' });
    }

    const payment = paymentSnap.data();
    console.log('[DEBUG] Found payment data:', {
      status: payment.status,
      amount: payment.amount,
      event: payment.event,
      createdAt: payment.createdAt
    });

    if (payment.status === 'completed') {
      console.log('[DEBUG] Ticket already used');
      return json({ status: 'completed' });
    } else if (payment.status === 'pending' || payment.status === 'paid' || payment.status === 'free') {
      console.log('[DEBUG] Valid ticket, updating status to completed');
      await updateDoc(paymentRef, { 
        status: 'completed',
        completedAt: new Date().toISOString()
      });
      return json({ status: payment.status });
    } else {
      console.log('[DEBUG] Invalid payment status:', payment.status);
      return json({ status: 'invalid', error: `Invalid payment status: ${payment.status}` });
    }
  } catch (e) {
    console.log('[DEBUG] Verification error:', e);
    const errorMessage = e instanceof Error ? e.message : 'Unknown error';
    return json({ status: 'invalid', error: errorMessage });
  }
};