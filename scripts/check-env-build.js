// Build-time environment variable check
console.log('=== BUILD TIME ENVIRONMENT CHECK ===');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('Total env vars:', Object.keys(process.env).length);
console.log('Has NETLIFY var:', !!process.env.NETLIFY);
console.log('Has any FIREBASE vars:', Object.keys(process.env).some(k => k.includes('FIREBASE')));

// List all environment variables (first 20)
const allKeys = Object.keys(process.env);
console.log('First 20 env vars:', allKeys.slice(0, 20));

// Check specifically for Firebase vars
const firebaseKeys = allKeys.filter(k => k.includes('FIREBASE'));
console.log('Firebase keys found:', firebaseKeys);

// Check for VITE vars
const viteKeys = allKeys.filter(k => k.startsWith('VITE_'));
console.log('VITE keys found:', viteKeys);

// Check for Netlify vars
const netlifyKeys = allKeys.filter(k => k.includes('NETLIFY'));
console.log('Netlify keys found:', netlifyKeys);

console.log('=== END BUILD TIME CHECK ===');