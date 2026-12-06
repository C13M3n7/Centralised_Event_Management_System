// Direct Firebase configuration for production deployment.
//
// ⚠️ SECURITY: This file is committed to version control. Never hardcode a real
// private key here. Credentials must be supplied via environment variables
// (VITE_FIREBASE_PROJECT_ID_ADMIN, VITE_FIREBASE_CLIENT_EMAIL,
// VITE_FIREBASE_PRIVATE_KEY). The placeholder values below are build-time
// fallbacks only and must not be used for real authentication.

function readEnv(key: string): string {
  if (typeof process === 'undefined' || !process.env) return '';
  return process.env[key] || process.env[key.replace('VITE_', '')] || '';
}

function formatPrivateKey(key: string): string {
  return key.trim().replace(/\\n/g, '\n');
}

const PLACEHOLDER_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\nYOUR_PRIVATE_KEY\n-----END PRIVATE KEY-----';

export const FIREBASE_CONFIG_PROD = {
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID_ADMIN') || 'YOUR_PROJECT_ID',
  clientEmail: readEnv('VITE_FIREBASE_CLIENT_EMAIL') || 'YOUR_CLIENT_EMAIL',
  privateKey: formatPrivateKey(readEnv('VITE_FIREBASE_PRIVATE_KEY')) || PLACEHOLDER_PRIVATE_KEY,

  isComplete(): boolean {
    return !!(this.projectId && this.clientEmail && this.privateKey);
  },

  validatePrivateKey(): boolean {
    return (
      this.privateKey.startsWith('-----BEGIN PRIVATE KEY-----') &&
      this.privateKey.endsWith('-----END PRIVATE KEY-----')
    );
  }
};

// Fallback helper — reads from environment variables when available.
export function getFirebaseConfigFallback() {
  return {
    projectId: FIREBASE_CONFIG_PROD.projectId,
    clientEmail: FIREBASE_CONFIG_PROD.clientEmail,
    privateKey: FIREBASE_CONFIG_PROD.privateKey
  };
}
