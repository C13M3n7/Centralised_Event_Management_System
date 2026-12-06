import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

export const POST: RequestHandler = async ({ params, request }) => {
  try {
    const { note } = await request.json();
    const db = getFirestore();
    
    await db.collection('messages').doc(params.id).update({
      notes: FieldValue.arrayUnion({
        timestamp: new Date().toISOString(),
        content: note
      })
    });
    
    return json({ success: true });
  } catch (error) {
    console.error('Error adding note:', error);
    return json({ error: 'Failed to add note' }, { status: 500 });
  }
};
