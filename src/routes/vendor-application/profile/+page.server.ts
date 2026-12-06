import { redirect } from '@sveltejs/kit';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '$lib/firebase';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  console.log('[Profile Load] Starting load function');
  console.log('[Profile Load] locals.user:', locals.user ? { uid: locals.user.uid, email: locals.user.email, role: locals.user.role } : 'null');
  
  // Check if user is authenticated
  if (!locals.user) {
    console.error('[Profile Load] No user in locals, redirecting to login');
    throw redirect(302, '/auth/login');
  }

  // Fetch user document to check role
  try {
    console.log('[Profile Load] Fetching user document for UID:', locals.user.uid);
    const userDocRef = doc(db, 'users', locals.user.uid);
    const userDocSnap = await getDoc(userDocRef);
    
    if (!userDocSnap.exists()) {
      console.error('[Profile Load] User document not found for UID:', locals.user.uid);
      throw redirect(302, '/');
    }
    
    const userData = userDocSnap.data();
    console.log('[Profile Load] User document data:', { role: userData.role, email: userData.email });
    
    // Check if user has vendor-applicant role
    if (userData.role !== 'vendor-applicant') {
      console.error('[Profile Load] Access denied: User role is', userData.role, 'but vendor-applicant required');
      throw redirect(302, '/');
    }

    // Convert Firestore timestamps to serializable format
    // We need to handle ALL potential Timestamp fields
    const serializedUserData: any = {};
    
    for (const [key, value] of Object.entries(userData)) {
      // Check if value has a toDate method (it's a Firestore Timestamp)
      if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
        serializedUserData[key] = value.toDate().toISOString();
      } else {
        serializedUserData[key] = value;
      }
    }

    console.log('[Profile Load] Successfully loaded profile data for vendor-applicant');
    return {
      user: locals.user,
      userDoc: serializedUserData
    };
  } catch (error) {
    console.error('[Profile Load] Error fetching user document:', error);
    // If it's already a redirect, rethrow it
    if (error && typeof error === 'object' && 'status' in error && error.status === 302) {
      throw error;
    }
    // Otherwise, redirect to home
    throw redirect(302, '/');
  }
};