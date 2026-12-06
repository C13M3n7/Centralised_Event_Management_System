// Helper to request notification permission, get FCM token, and save to Firestore
export async function requestNotificationPermissionAndSaveToken(vendorId: string) {
  if (!messaging) return;
  const vapidKey = '';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      // Use the FCM service worker specifically for messaging
      const swReg = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js') || 
                    await navigator.serviceWorker.ready;
      const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: swReg });
      await setDoc(doc(db, 'vendors', vendorId), { fcmToken: token }, { merge: true });
      return token;
    }
  } catch (err) {
    console.error('FCM permission/token error', err);
  }
}

// Helper to request notification permission and save FCM token for users
export async function requestUserNotificationPermissionAndSaveToken(userId: string) {
  if (!messaging) return;
  const vapidKey = '';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      // Use the FCM service worker specifically for messaging
      const swReg = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js') || 
                    await navigator.serviceWorker.ready;
      const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: swReg });
      await setDoc(doc(db, 'users', userId), { fcmToken: token }, { merge: true });
      return token;
    }
  } catch (err) {
    console.error('User FCM permission/token error', err);
  }
}

// src/lib/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, setPersistence, browserLocalPersistence, signInWithPopup, signOut, GoogleAuthProvider, type User as FirebaseUser } from "firebase/auth";
import { getFirestore, collection, addDoc, updateDoc, setDoc, doc, getDoc, query, where, getDocs, deleteDoc, type DocumentData, serverTimestamp } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { getFunctions } from "firebase/functions";
import { getAnalytics } from "firebase/analytics";
import { getMessaging, getToken } from "firebase/messaging";
import { authStore } from '$features/authentication/stores/authStore';


export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  databaseURL: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
  measurementId: ""
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);


let analytics: ReturnType<typeof getAnalytics> | null = null;
let messaging: ReturnType<typeof getMessaging> | null = null;
let storage: ReturnType<typeof getStorage> | null = null;
let functions: ReturnType<typeof getFunctions> | null = null;

if (typeof window !== "undefined") {
  // Initialize services that work on your machine
  try {
    analytics = getAnalytics(app);
  } catch (e) {
    analytics = null;
  }
  
  try {
    messaging = getMessaging(app);
  } catch (e) {
    messaging = null;
  }
  
  try {
    // Initialize storage - needed for images
    storage = getStorage(app);
    console.log('✅ Firebase Storage initialized successfully');
  } catch (e) {
    // Silently handle storage initialization failure - it's optional
    storage = null;
  }
  
  // Note: Functions intentionally not initialized - using HTTP fallback in otpService.ts
}

export const auth = getAuth(app);

// Global error handler for permission errors
if (typeof window !== 'undefined') {
  // Track which permission errors we've already logged to avoid spam
  const loggedPermissionErrors = new Set();
  
  // Override console.error to filter out permission denied errors
  const originalConsoleError = console.error;
  console.error = (...args) => {
    const message = args.join(' ');
    
    // Filter out permission denied errors to reduce noise
    if (message.includes('permission-denied') && message.includes('FirebaseError')) {
      const errorKey = `permission-denied-${Date.now()}`;
      if (!loggedPermissionErrors.has('permission-denied-general')) {
        console.warn('⚠️ Firebase permission errors detected - this is normal during role transitions');
        loggedPermissionErrors.add('permission-denied-general');
      }
      return;
    }
    
    // Let other errors through
    originalConsoleError.apply(console, args);
  };
}

auth.onAuthStateChanged((user) => {
  console.log('Firebase auth state changed:', user?.email);
  if (user) {
    authStore.set({
      isAuthenticated: true,
      loading: false,
      error: null,
      user: {
        uid: user.uid,
        email: user.email,
        role: 'user',
      },
    });
  } else {
    authStore.set({
      isAuthenticated: false,
      loading: false,
      error: null,
      user: null,
    });
  }
});

const db = getFirestore(app);

import { browserSessionPersistence } from "firebase/auth";

// Robust persistence: try local, fallback to session
setPersistence(auth, browserLocalPersistence).catch(async (err) => {
  console.warn('Local persistence failed, falling back to session persistence:', err);
  await setPersistence(auth, browserSessionPersistence);
});

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const socialSignIn = async () => {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
};

const logout = () => signOut(auth);


// Vendor-related constants and functions
export const VENDOR_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended'
} as const;

export const vendorsCollection = collection(db, 'vendors');

export async function getVendorsByStatus(status: string) {
  try {
    const q = query(vendorsCollection, where('status', '==', status));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('Error getting vendors by status:', error);
    throw error;
  }
}

export async function updateVendorStatus(vendorId: string, status: string) {
  try {
    const vendorRef = doc(db, 'vendors', vendorId);
    await updateDoc(vendorRef, { status, updatedAt: serverTimestamp() });
    return { success: true };
  } catch (error) {
    console.error('Error updating vendor status:', error);
    throw error;
  }
}

export {
  app,
  db,
  functions,
  storage,
  logout,
  socialSignIn,
  googleProvider,
  analytics,
  messaging,
  collection,
  addDoc,
  updateDoc,
  setDoc,
  doc,
  getDoc,
  query,
  where,
  getDocs,
  deleteDoc,
  serverTimestamp,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
};

export type { FirebaseUser, DocumentData };