import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

// Import the already initialized Firebase app and services
import { app, db, auth } from '$lib/firebase';

// Disable SSR to prevent flash of unauthenticated content
export const ssr = false;

export const load: PageLoad = async ({ params, parent }) => {
  // Get userId from URL
  const userId = params.userId;

  // Wait for auth to be ready
  await new Promise<void>((resolve) => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      unsubscribe();
      resolve();
    });
  });

  // Get current user (from parent layout or auth)
  let user = auth.currentUser;
  if (!user) {
    // Not logged in, redirect to login
    throw redirect(302, '/auth/login');
  }

  // Fetch user doc from Firestore
  const userRef = doc(db, 'users', userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    throw redirect(302, '/auth/login');
  }
  const userData = userSnap.data();

  // Only redirect to /auth/register-loyalty if user is a loyalty user and profile is incomplete
  if (userData.type === 'LOYALTY_PROGRAM' && !userData.profileComplete) {
    throw redirect(302, `/auth/register-loyalty?email=${encodeURIComponent(userData.email)}`);
  }

  // Return user data for use in the component
  return {
    userData
  };
};
