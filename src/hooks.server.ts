import type { Handle } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { verifySessionCookie } from '$lib/firebase/server';

// Define the exact shape expected by your application
interface AppUser {
  uid: string;
  email: string;
  role: string;
  id: string;
  vendorId?: string;
}

function clearSessionCookie(event: RequestEvent) {
  event.locals.user = null;
  event.cookies.set('__session', '', {
    path: '/',
    expires: new Date(0),
    secure: import.meta.env.PROD,
    sameSite: 'lax'
  });
  console.log('Session cookie cleared');
}

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.getSession = async () => {
    try {
      return {
        user: event.locals.user
          ? {
              uid: event.locals.user.uid,
              email: event.locals.user.email,
              role: event.locals.user.role,
              id: event.locals.user.id,
              vendorId: event.locals.user.vendorId
            }
          : null
      };
    } catch (error) {
      console.error('Error in getSession:', error);
      return { user: null };
    }
  };

  console.groupCollapsed(`[HOOKS] Handling request: ${event.url.pathname}`);
  console.log('[HOOKS] Request headers:', {
    cookie: event.request.headers.get('cookie'),
    origin: event.request.headers.get('origin')
  });

  // Your existing cookie check code with enhanced logging
  const sessionCookie = event.cookies.get('__session') ?? '';
  console.log('[HOOKS] Session cookie:', sessionCookie ? 'exists' : 'missing');

  if (sessionCookie) {
    try {
      console.log('[HOOKS] Verifying session cookie...');
      const decodedClaims = await verifySessionCookie(sessionCookie);
      
      if (decodedClaims) {
        console.log('[HOOKS] Session verified:', {
          uid: decodedClaims.uid,
          role: decodedClaims.role,
          email: decodedClaims.email?.substring(0, 3) + '...' // Partial email for privacy
        });
        
        event.locals.user = {
          uid: decodedClaims.uid,
          email: decodedClaims.email ?? '',
          role: decodedClaims.role ?? 'user',
          id: decodedClaims.uid,
          ...(decodedClaims.vendorId && { vendorId: decodedClaims.vendorId })
        };
      } else {
        console.warn('[HOOKS] Invalid session - clearing cookie');
        clearSessionCookie(event);
      }
    } catch (error) {
      console.error('[HOOKS] Session verification failed:', error);
      clearSessionCookie(event);
    }
  }

  const response = await resolve(event);
  
  console.log('[HOOKS] Response headers:', {
    'content-type': response.headers.get('content-type'),
    'set-cookie': response.headers.get('set-cookie')
  });
  
  console.groupEnd();
  return response;
};