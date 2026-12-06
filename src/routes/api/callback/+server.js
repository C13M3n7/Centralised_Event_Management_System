import { verifySignature } from '$lib/billplz';
import { db, updateDoc, doc } from '$lib/firebase';

export async function POST({ request, url }) {
  try {
    const formData = await request.formData();
    const billData = Object.fromEntries(formData);
    
    // Get payment ID from URL parameters
    const paymentId = url.searchParams.get('payment_id');
    
    console.log('Billplz callback received:', {
      billId: billData.id,
      paymentId: paymentId,
      paid: billData.paid,
      amount: billData.amount
    });
    
    // Verify the signature
    if (!verifySignature(billData, billData.x_signature)) {
      console.error('Invalid Billplz signature');
      return new Response('Invalid signature', { status: 401 });
    }
    
    if (!paymentId) {
      console.error('No payment_id provided in callback URL');
      return new Response('No payment ID provided', { status: 400 });
    }
    
    // Update payment in Firestore fnbpayment collection
    const paymentRef = doc(db, 'fnbpayment', paymentId);
    await updateDoc(paymentRef, {
      status: billData.paid === 'true' ? 'paid' : 'failed',
      paidAt: billData.paid === 'true' ? new Date().toISOString() : null,
      billplzData: billData,
      updatedAt: new Date().toISOString()
    });
    
    console.log(`Payment ${paymentId} updated to status: ${billData.paid === 'true' ? 'paid' : 'failed'}`);
    
    return new Response('OK', { status: 200 });
  } catch (error) {
    console.error('Callback error:', error);
    return new Response('Error processing callback', { status: 500 });
  }
}