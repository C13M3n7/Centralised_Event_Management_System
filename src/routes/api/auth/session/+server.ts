import { json } from '@sveltejs/kit';
import { createSessionCookie } from '$lib/firebase/server';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies }) => {
  console.log('[Session API] Starting session creation...');
  
  try {
    const { token } = await request.json();
    console.log('[Session API] Token received, length:', token?.length || 0);
    
    // Create Firebase session cookie
    console.log('[Session API] Creating Firebase session cookie...');
    const sessionCookie = await createSessionCookie(token);
    console.log('[Session API] Session cookie created successfully');
    
    // Set HTTP-only cookie
    cookies.set('__session', sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 5 // 5 days
    });

    console.log('[Session API] Cookie set successfully');
    return json({ success: true });
  } catch (error) {
    console.error('[Session API] Session creation failed:', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      env: {
        NODE_ENV: process.env.NODE_ENV,
        hasProjectId: !!process.env.VITE_FIREBASE_PROJECT_ID_ADMIN,
        hasClientEmail: !!process.env.VITE_FIREBASE_CLIENT_EMAIL,
        hasPrivateKey: !!process.env.VITE_FIREBASE_PRIVATE_KEY,
        privateKeyLength: process.env.VITE_FIREBASE_PRIVATE_KEY?.length || 0
      }
    });
    
    return json(
      { 
        success: false, 
        error: 'Failed to create session',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 401 }
    );
  }
};