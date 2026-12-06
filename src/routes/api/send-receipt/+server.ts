import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { EmailService } from '../../../features/authentication/services/emailService';

export const POST: RequestHandler = async ({ request }) => {
  try {
    const { name, email, receiptImage, orderId, orderDetails } = await request.json();

    if (!name || !email || !receiptImage || !orderId) {
      return json({ error: 'Missing required fields' }, { status: 400 });
    }

    console.log('[API] Receipt send request received:', {
      name,
      email,
      orderId,
      orderDetails: {
        vendor: orderDetails?.vendor,
        total: orderDetails?.total,
        itemCount: orderDetails?.items?.length || 0
      }
    });

    console.log('[API] About to call EmailService.sendFnbReceipt...');

    // Use EmailService to send F&B receipt (manual share)
    await EmailService.sendFnbReceipt({
      email: email,
      userName: name,
      receiptImage: receiptImage,
      orderId: orderId,
      orderDetails: orderDetails,
      isManualShare: true // Mark as manual share to bypass duplicate checks
    });

    console.log('[API] EmailService.sendFnbReceipt completed successfully');

    return json({ 
      success: true, 
      message: `Receipt sent successfully to ${email}` 
    });

  } catch (error) {
    console.error('Error sending receipt:', error);
    
    const errorMessage = error instanceof Error ? error.message : 'Failed to send receipt';
    
    return json({ 
      error: 'Failed to send receipt', 
      details: errorMessage 
    }, { status: 500 });
  }
};