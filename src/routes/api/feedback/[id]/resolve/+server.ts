import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getFirestore } from 'firebase-admin/firestore';

export const PATCH: RequestHandler = async ({ params }) => {
  try {
    const db = getFirestore();
    await db.collection('messages').doc(params.id).update({
      resolved: true,
      resolvedAt: new Date().toISOString()
    });
    return json({ success: true });
  } catch (error) {
    console.error('Error resolving feedback:', error);
    return json({ error: 'Failed to resolve feedback' }, { status: 500 });
  }
};
