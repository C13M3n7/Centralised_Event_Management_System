import { json, type RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
  console.log('[Firebase Auth Test] Testing actual Firebase authentication');
  
  try {
    // Import Firebase server functions
    const { firebaseAdmin, auth, db, createSessionCookie } = await import('$lib/firebase/server');
    
    const testResult: any = {
      timestamp: new Date().toISOString(),
      firebaseTest: {
        canImportFirebase: true,
        initializationTest: null,
        configurationUsed: null,
        errorDetails: null
      },
      environmentInfo: {
        totalEnvVars: Object.keys(process.env).length,
        nodeEnv: process.env.NODE_ENV,
        platform: process.platform,
        hasFirebaseVars: Object.keys(process.env).filter(k => k.includes('FIREBASE')).length > 0
      }
    };
    
    // Test Firebase app initialization
    try {
      console.log('[Firebase Auth Test] Checking Firebase admin app...');
      
      testResult.firebaseTest.initializationTest = {
        success: true,
        hasFirebaseAdmin: !!firebaseAdmin,
        hasAuth: !!auth,
        hasDb: !!db,
        firebaseAdminName: firebaseAdmin?.name || 'N/A',
        projectId: firebaseAdmin?.options?.projectId || 'N/A'
      };
      
      console.log('[Firebase Auth Test] Firebase admin checked successfully');
      
    } catch (initError) {
      console.error('[Firebase Auth Test] Firebase initialization error:', initError);
      testResult.firebaseTest.initializationTest = {
        success: false,
        error: initError instanceof Error ? initError.message : String(initError)
      };
    }
    
    // Test session cookie creation function availability
    try {
      console.log('[Firebase Auth Test] Testing session cookie creation function availability...');
      
      testResult.firebaseTest.sessionCookieTest = {
        functionAvailable: typeof createSessionCookie === 'function',
        authAvailable: !!auth,
        note: 'Function exists - actual session creation requires valid ID token'
      };
      
    } catch (sessionError) {
      console.error('[Firebase Auth Test] Session cookie test error:', sessionError);
      testResult.firebaseTest.sessionCookieTest = {
        functionAvailable: false,
        error: sessionError instanceof Error ? sessionError.message : String(sessionError)
      };
    }
    
    return json(testResult);
    
  } catch (importError) {
    console.error('[Firebase Auth Test] Import error:', importError);
    
    return json({
      timestamp: new Date().toISOString(),
      firebaseTest: {
        canImportFirebase: false,
        error: importError instanceof Error ? importError.message : String(importError),
        errorDetails: importError
      },
      environmentInfo: {
        totalEnvVars: Object.keys(process.env).length,
        nodeEnv: process.env.NODE_ENV
      }
    });
  }
};