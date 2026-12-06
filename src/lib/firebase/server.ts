import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getFirebaseConfigFallback } from './config-fallback.js'

// Secure Firebase Admin initialization using environment variables
function getFirebaseConfig() {
  console.log('[DEBUG] Checking environment variables...');
  console.log('[DEBUG] Environment type:', typeof process !== 'undefined' ? 'Node.js' : 'Browser');
  console.log('[DEBUG] NODE_ENV:', process?.env?.NODE_ENV || 'undefined');
  
  // Check total environment variables available
  const totalEnvVars = typeof process !== 'undefined' && process.env ? Object.keys(process.env).length : 0;
  console.log('[DEBUG] Total environment variables available:', totalEnvVars);
  
  // If we have zero environment variables, use fallback immediately
  if (totalEnvVars === 0) {
    console.log('[DEBUG] Zero environment variables detected, using fallback configuration');
    const fallbackConfig = getFirebaseConfigFallback();
    
    if (fallbackConfig.projectId && fallbackConfig.clientEmail && fallbackConfig.privateKey) {
      console.log('[DEBUG] Using fallback Firebase configuration');
      return {
        credential: cert({
          projectId: fallbackConfig.projectId,
          clientEmail: fallbackConfig.clientEmail,
          privateKey: fallbackConfig.privateKey
        }),
        projectId: fallbackConfig.projectId
      };
    } else {
      console.error('[DEBUG] Fallback configuration is incomplete');
    }
  }
  
  // In serverless/production environment, use process.env only
  const getEnvVar = (key: string) => {
    let value: string | undefined;
    
    // Only use process.env (works in serverless)
    if (typeof process !== 'undefined' && process.env) {
      value = process.env[key] || process.env[key.replace('VITE_', '')];
    }
    
    console.log(`[DEBUG] ${key}:`, value ? 'SET' : 'NOT SET', value ? `(length: ${value.length})` : '');
    return value;
  };
  
  const projectIdAdmin = getEnvVar('VITE_FIREBASE_PROJECT_ID_ADMIN') || getEnvVar('FIREBASE_PROJECT_ID_ADMIN');
  const clientEmail = getEnvVar('VITE_FIREBASE_CLIENT_EMAIL') || getEnvVar('FIREBASE_CLIENT_EMAIL');
  const privateKeyRaw = getEnvVar('VITE_FIREBASE_PRIVATE_KEY') || getEnvVar('FIREBASE_PRIVATE_KEY');
  
  // Debug: Log all environment variables that contain 'FIREBASE'
  console.log('[DEBUG] All FIREBASE environment variables:');
  if (typeof process !== 'undefined' && process.env) {
    Object.keys(process.env).filter(key => key.includes('FIREBASE')).forEach(key => {
      const value = process.env[key];
      console.log(`[DEBUG] process.env.${key}:`, value ? `SET (${value.length} chars)` : 'NOT SET');
    });
  }
  
  // Check for new secure environment variables first
  if (projectIdAdmin && clientEmail && privateKeyRaw) {
    console.log('Using secure environment variables');

    let privateKey = privateKeyRaw;
    
    try {
      // Handle newline escaping in environment variables
      if (privateKey.includes('\\n')) {
        privateKey = privateKey.replace(/\\n/g, '\n');
        console.log('[DEBUG] Converted \\n to actual newlines');
      }
      
      // Clean up the private key format
      privateKey = privateKey.trim();
      
      // Remove any quotes that might be wrapping the key
      if ((privateKey.startsWith('"') && privateKey.endsWith('"')) || 
          (privateKey.startsWith("'") && privateKey.endsWith("'"))) {
        privateKey = privateKey.slice(1, -1);
        console.log('[DEBUG] Removed surrounding quotes');
      }
      
      // Ensure proper BEGIN/END markers
      if (!privateKey.startsWith('-----BEGIN PRIVATE KEY-----')) {
        console.error('[DEBUG] Private key missing BEGIN marker. Starts with:', privateKey.substring(0, 50));
        throw new Error('Invalid private key format: missing BEGIN marker');
      }
      if (!privateKey.endsWith('-----END PRIVATE KEY-----')) {
        console.error('[DEBUG] Private key missing END marker. Ends with:', privateKey.substring(privateKey.length - 50));
        throw new Error('Invalid private key format: missing END marker');
      }

      console.log("[DEBUG] Using secure Firebase config");
      console.log("[DEBUG] Private key length:", privateKey.length);
      console.log("[DEBUG] Private key preview:", privateKey.substring(0, 50) + "...");

      return {
        credential: cert({
          projectId: projectIdAdmin,
          clientEmail: clientEmail,
          privateKey: privateKey
        }),
        projectId: projectIdAdmin
      };
    } catch (keyError) {
      console.error('[DEBUG] Private key processing error:', keyError);
      const errorMessage = keyError instanceof Error ? keyError.message : String(keyError);
      console.log('[DEBUG] Falling back to fallback configuration due to key error');
      
      // Try fallback configuration
      const fallbackConfig = getFirebaseConfigFallback();
      if (fallbackConfig.projectId && fallbackConfig.clientEmail && fallbackConfig.privateKey) {
        console.log('[DEBUG] Using fallback Firebase configuration after env var error');
        return {
          credential: cert({
            projectId: fallbackConfig.projectId,
            clientEmail: fallbackConfig.clientEmail,
            privateKey: fallbackConfig.privateKey
          }),
          projectId: fallbackConfig.projectId
        };
      }
      
      throw new Error(`Firebase private key error: ${errorMessage}`);
    }
  }
  
  // Fallback to original VITE variables (legacy - for web app config)
  const legacyProjectId = getEnvVar('VITE_FIREBASE_PROJECT_ID');
  const legacyClientEmail = getEnvVar('VITE_FIREBASE_CLIENT_EMAIL');
  const legacyPrivateKey = getEnvVar('VITE_FIREBASE_PRIVATE_KEY');
  
  if (legacyProjectId && legacyClientEmail && legacyPrivateKey) {
    console.log('WARNING: Using legacy VITE environment variables - update to VITE_FIREBASE_*_ADMIN variables');

    let privateKey = legacyPrivateKey;
    
    try {
      if (privateKey.includes('\\n')) {
        privateKey = privateKey.replace(/\\n/g, '\n');
      }
      
      // Clean up the private key format
      privateKey = privateKey.trim();
      
      // Remove any quotes that might be wrapping the key
      if ((privateKey.startsWith('"') && privateKey.endsWith('"')) || 
          (privateKey.startsWith("'") && privateKey.endsWith("'"))) {
        privateKey = privateKey.slice(1, -1);
      }
      
      // Ensure proper BEGIN/END markers
      if (!privateKey.startsWith('-----BEGIN PRIVATE KEY-----')) {
        throw new Error('Invalid private key format: missing BEGIN marker');
      }
      if (!privateKey.endsWith('-----END PRIVATE KEY-----')) {
        throw new Error('Invalid private key format: missing END marker');
      }

      return {
        credential: cert({
          projectId: legacyProjectId,
          clientEmail: legacyClientEmail,
          privateKey: privateKey
        }),
        projectId: legacyProjectId
      };
    } catch (keyError) {
      console.error('[DEBUG] Private key processing error:', keyError);
      const errorMessage = keyError instanceof Error ? keyError.message : String(keyError);
      throw new Error(`Firebase private key error: ${errorMessage}`);
    }
  }
  
  console.error('[DEBUG] Available environment variables:');
  if (typeof process !== 'undefined') {
    Object.keys(process.env).filter(key => key.includes('FIREBASE')).forEach(key => {
      console.error(`[DEBUG] process.env.${key}:`, process.env[key] ? 'SET' : 'NOT SET');
    });
  }
  
  throw new Error('Missing Firebase configuration environment variables. Please set VITE_FIREBASE_PROJECT_ID_ADMIN, VITE_FIREBASE_CLIENT_EMAIL, and VITE_FIREBASE_PRIVATE_KEY');
}

// Safe Firebase initialization that handles build-time errors
let firebaseAdmin: any = null;
let auth: any = null;
let db: any = null;

try {
  const config = getFirebaseConfig();
  firebaseAdmin = getApps()[0] || initializeApp(config);
  auth = getAuth(firebaseAdmin);
  db = getFirestore(firebaseAdmin);
} catch (error) {
  console.warn('[Firebase] Initialization failed (likely during build):', error instanceof Error ? error.message : String(error));
  // Create mock objects for build time
  firebaseAdmin = null;
  auth = null;
  db = null;
}

export { firebaseAdmin, auth, db }

interface UserClaims {
  uid: string;
  email?: string;
  role?: string;
  vendorId?: string;
  [key: string]: any;
}

export async function createSessionCookie(idToken: string) {
  if (!auth) {
    throw new Error('Firebase Auth not initialized');
  }
  const expiresIn = 60 * 60 * 24 * 5 * 1000; // 5 days
  const sessionCookie = await auth.createSessionCookie(idToken, { expiresIn });
  return sessionCookie;
}

export const verifySessionCookie = async (sessionCookie: string): Promise<UserClaims | null> => {
  if (!auth || !db) {
    throw new Error('Firebase not initialized');
  }
  
  console.log('[verifySessionCookie] Starting verification');
  try {
    console.log('[verifySessionCookie] Verifying session cookie...');
    const decodedClaims = await auth.verifySessionCookie(sessionCookie, true);
    
    console.log('[verifySessionCookie] Token verification successful', {
      uid: decodedClaims.uid,
      issuedAt: new Date(decodedClaims.iat * 1000),
      expiresAt: new Date(decodedClaims.exp * 1000),
      currentTime: new Date(),
      valid: decodedClaims.exp * 1000 > Date.now()
    });

    // Fetch user document for additional data
    console.log('[verifySessionCookie] Fetching user document for:', decodedClaims.uid);
    const userDoc = await db.collection('users').doc(decodedClaims.uid).get();
    
    if (!userDoc.exists) {
      console.error('[verifySessionCookie] User document not found');
      return null;
    }

    const userData = userDoc.data();
    console.log('[verifySessionCookie] User document data:', userData);
    
    // For vendors, try to find vendor document if not in claims
    let vendorId = decodedClaims.vendorId;
    if ((userData?.role === 'vendor' || decodedClaims.vendor) && !vendorId) {
      console.log('[verifySessionCookie] Looking up vendor document for user');
      try {
        const vendorsQuery = db.collectionGroup('vendors')
          .where('userId', '==', decodedClaims.uid)
          .limit(1);
        const vendorSnapshot = await vendorsQuery.get();
        
        if (!vendorSnapshot.empty) {
          vendorId = vendorSnapshot.docs[0].id;
          console.log('[verifySessionCookie] Found vendor document:', vendorId);
        }
      } catch (vendorError) {
        console.error('[verifySessionCookie] Vendor lookup error:', vendorError);
      }
    }

    return {
      email: decodedClaims.email || userData?.email || '',
      role: userData?.role || decodedClaims.role || 'user',
      vendorId: vendorId,
      ...decodedClaims,
      ...userData
    };
  } catch (error) {
    if (error instanceof Error) {
      console.error('[verifySessionCookie] Verification failed:', {
        error: error.message,
        stack: error.stack
      });
    } else {
      console.error('[verifySessionCookie] Verification failed:', error);
    }
    return null;
  }
};