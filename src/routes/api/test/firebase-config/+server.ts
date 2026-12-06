import { json, type RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
  console.log('[Test Firebase] Testing Firebase configuration manually');
  
  // Manual test with hardcoded values to see if Firebase works
  const testConfig = {
    projectId: 'city-services-event',
    clientEmail: 'firebase-adminsdk-xxx@city-services-event.iam.gserviceaccount.com',
    // This is just a test - we'll use a placeholder
    privateKey: '-----BEGIN PRIVATE KEY-----\nTEST_KEY_PLACEHOLDER\n-----END PRIVATE KEY-----'
  };
  
  const testResult: any = {
    timestamp: new Date().toISOString(),
    configTest: {
      hasProjectId: !!testConfig.projectId,
      hasClientEmail: !!testConfig.clientEmail,
      hasPrivateKey: !!testConfig.privateKey,
      privateKeyFormat: {
        startsCorrectly: testConfig.privateKey.startsWith('-----BEGIN PRIVATE KEY-----'),
        endsCorrectly: testConfig.privateKey.endsWith('-----END PRIVATE KEY-----'),
        hasNewlines: testConfig.privateKey.includes('\n')
      }
    },
    environmentCheck: {
      totalEnvVars: Object.keys(process.env).length,
      sampleKeys: Object.keys(process.env).slice(0, 10),
      netlifyVars: Object.keys(process.env).filter(k => k.includes('NETLIFY')),
      buildVars: Object.keys(process.env).filter(k => k.includes('BUILD')),
      hasNodeEnv: !!process.env.NODE_ENV,
      nodeEnv: process.env.NODE_ENV
    },
    recommendedAction: 'If env vars are still 0, try manual Firebase config injection'
  };
  
  // Try to simulate what Firebase admin would need
  try {
    const firebaseConfigFormat = {
      type: 'service_account',
      project_id: testConfig.projectId,
      client_email: testConfig.clientEmail,
      private_key: testConfig.privateKey,
      auth_uri: 'https://accounts.google.com/o/oauth2/auth',
      token_uri: 'https://accounts.google.com/o/oauth2/token'
    };
    
    testResult.firebaseConfigTest = {
      canCreateConfig: true,
      configKeys: Object.keys(firebaseConfigFormat),
      configSample: {
        project_id: firebaseConfigFormat.project_id,
        client_email: firebaseConfigFormat.client_email,
        private_key_length: firebaseConfigFormat.private_key.length
      }
    };
  } catch (error) {
    testResult.firebaseConfigTest = {
      canCreateConfig: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
  
  console.log('[Test Firebase] Test result:', testResult);
  
  return json(testResult);
};