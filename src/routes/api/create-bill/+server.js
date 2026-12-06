import { createBill } from '$lib/billplz';

export async function POST({ request }) {
  try {
    const paymentData = await request.json();
    
    // Log the payment data for debugging
    console.log('Creating bill with data:', {
      name: paymentData.name,
      email: paymentData.email,
      amount: paymentData.amount,
      description: paymentData.description?.substring(0, 50) + '...'
    });
    
    const bill = await createBill(paymentData);
    
    console.log('Bill created successfully:', bill.id);
    
    return new Response(JSON.stringify(bill), {
      status: 200,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  } catch (error) {
    console.error('Error creating bill:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return new Response(JSON.stringify({ 
      error: errorMessage,
      details: error instanceof Error ? error.stack : undefined 
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}