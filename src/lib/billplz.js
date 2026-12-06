const BILLPLZ_API_URL = '';
const BILLPLZ_API_KEY = '';
const BILLPLZ_COLLECTION_ID = '';
const BILLPLZ_X_SIGNATURE_KEY = ''; // Get this from Billplz dashboard

/**
 * Create Billplz bill with both callback and redirect URLs
 */
export async function createBill(paymentData) {
  // Validate required fields
  if (!paymentData.name || !paymentData.email || !paymentData.amount) {
    const missingFields = [];
    if (!paymentData.name) missingFields.push('name');
    if (!paymentData.email) missingFields.push('email');
    if (!paymentData.amount) missingFields.push('amount');
    throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
  }

  // Validate email format
  const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(paymentData.email)) {
    throw new Error('Invalid email format. Please provide a valid email address.');
  }

  // Validate amount (must be positive and reasonable)
  if (paymentData.amount <= 0) {
    throw new Error('Amount must be greater than RM 0.00');
  }

  // Convert amount to cents (Billplz requires amount in cents)
  const amountInCents = Math.round(paymentData.amount * 100);
  
  // Validate amount is within reasonable limits (e.g., max RM 100,000)
  if (amountInCents > 10000000) { // 100,000 RM in cents
    throw new Error(`Amount too large: RM ${paymentData.amount.toFixed(2)}. Maximum is RM 100,000.00`);
  }

  const formData = new FormData();
  formData.append('collection_id', BILLPLZ_COLLECTION_ID);
  formData.append('email', paymentData.email);
  formData.append('name', paymentData.name);
  formData.append('amount', amountInCents.toString());
  formData.append('callback_url', paymentData.callback_url);
  formData.append('redirect_url', paymentData.redirect_url); // Add redirect URL
  formData.append('description', paymentData.description || 'Payment');

  console.log('Creating Billplz bill:', {
    name: paymentData.name,
    email: paymentData.email,
    amountRM: paymentData.amount,
    amountCents: amountInCents,
    description: paymentData.description?.substring(0, 50)
  });

  try {
    const response = await fetch(BILLPLZ_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${btoa(BILLPLZ_API_KEY + ':')}`
      },
      body: formData
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Billplz API Error:', {
        status: response.status,
        statusText: response.statusText,
        body: errorText
      });
      
      // Provide more specific error messages based on response
      let errorMessage = 'Failed to create payment bill. ';
      if (response.status === 400) {
        errorMessage += 'Invalid payment information. Please check your email and amount.';
      } else if (response.status === 401) {
        errorMessage += 'Payment service authentication failed. Please contact support.';
      } else if (response.status === 422) {
        errorMessage += 'Payment data validation failed. ' + errorText;
      } else if (response.status === 500) {
        errorMessage += 'Payment service error. Please try again later.';
      } else {
        errorMessage += `Error ${response.status}: ${errorText}`;
      }
      
      throw new Error(errorMessage);
    }

    return await response.json();
  } catch (error) {
    // If it's already our formatted error, rethrow it
    if (error instanceof Error && error.message.includes('Failed to create payment bill')) {
      throw error;
    }
    // Network or other errors
    throw new Error('Network error: Unable to connect to payment service. Please check your internet connection.');
  }
}

/**
 * Verify X-Signature for callback
 */
export function verifySignature(data, signature) {
  try {
    // Use dynamic import for Node.js crypto in SvelteKit environment
    if (typeof window === 'undefined') {
      // Server-side
      const crypto = require('crypto');
      const keys = Object.keys(data)
        .filter(key => key !== 'x_signature')
        .sort();
      
      const message = keys.map(key => `${key}${data[key]}`).join('|');
      const computedSignature = crypto
        .createHmac('sha256', BILLPLZ_X_SIGNATURE_KEY)
        .update(message)
        .digest('hex');
        
      return computedSignature === signature;
    } else {
      // Client-side - skip verification
      console.warn('Signature verification skipped on client-side');
      return true;
    }
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
}