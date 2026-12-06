import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { getFirestore } from 'firebase-admin/firestore';

interface MessageData {
  feedback: string; // The actual message content
  email?: string;
  phone?: string;
  contactName?: string;
  category: 'contact' | 'support';
  page: string;
  userAgent: string;
  timestamp: string;
}

export const POST: RequestHandler = async ({ request }) => {
  try {
    const messageData: MessageData = await request.json();
    // Validate required fields
    if (!messageData.feedback?.trim()) {
      return json({ error: 'Message is required' }, { status: 400 });
    }

    // Add server-side data
    const enhancedMessage = {
      ...messageData,
      id: crypto.randomUUID(),
      serverTimestamp: new Date().toISOString(),
      resolved: false,
      notes: []
    };

    // Save to Firestore
    try {
      const db = getFirestore();
      await db.collection('messages').add(enhancedMessage);
    } catch (error) {
      console.error('Failed to save to Firestore:', error);
      return json({ error: 'Failed to save message' }, { status: 500 });
    }

    return json({ 
      success: true, 
      message: 'Message received successfully',
      id: enhancedMessage.id 
    });

  } catch (error) {
    console.error('Error processing message:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};

// GET handler for retrieving messages (for admin dashboard)
export const GET: RequestHandler = async ({ url }) => {
  try {
    const page = Number(url.searchParams.get('page')) || 1;
    const limit = Number(url.searchParams.get('limit')) || 50;
    const category = url.searchParams.get('category');

    // Query Firestore for messages
    const db = getFirestore();
    const snapshot = await db.collection('messages')
      .orderBy('serverTimestamp', 'desc')
      .limit(limit)
      .get();
    const feedback = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));

    const response = {
      feedback, // Keep the property name for backward compatibility
      pagination: {
        page,
        limit,
        total: feedback.length,
        totalPages: 1
      },
      filters: {
        category
      }
    };

    return json(response);
  } catch (error) {
    console.error('Error fetching messages:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};
