// src/routes/auth/session/+server.ts
// Client side getSession function
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
  try {
    const session = await locals.getSession();
    return json(session);
  } catch (error) {
    return json({ user: null });
  }
};