import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { createSessionCookie } from '$lib/firebase/server';

export const POST: RequestHandler = async ({ request, cookies }) => {
  console.log('[LOGIN_ENDPOINT] Request received');
  
  try {
    const { idToken } = await request.json();
    console.log('[LOGIN_ENDPOINT] Received idToken:', idToken ? '***' : 'none');

    const sessionCookie = await createSessionCookie(idToken);
    console.log('[LOGIN_ENDPOINT] Session cookie created');

    const cookieOptions = {
      path: '/',
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: 'lax' as const,
      maxAge: 60 * 60 * 24 * 5, // 5 days
      // For Netlify, we don't need to set a custom domain for cookies
      // as they'll work on the *.netlify.app domain by default
    };

    cookies.set('__session', sessionCookie, cookieOptions);
    console.log('[LOGIN_ENDPOINT] Cookie set with options:', cookieOptions);

    return json({ success: true }, {
      headers: {
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Origin': request.headers.get('origin') || 
          (import.meta.env.DEV ? 'http://localhost:5173' : 'https://grand-pastelito-cf8a63.netlify.app')
      }
    });

  } catch (error) {
    console.error('[LOGIN_ENDPOINT] Error:', error);
    return json({ success: false, error: error instanceof Error ? error.message : 'Login failed' }, { 
      status: 401,
      headers: {
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Origin': request.headers.get('origin') || 
          (import.meta.env.DEV ? 'http://localhost:5173' : 'https://grand-pastelito-cf8a63.netlify.app')
      }
    });
  }
};