// src/features/authentication/services/socialAuthService.ts
import { auth } from '$lib/firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';

const googleProvider = new GoogleAuthProvider();

export const socialSignIn = async () => {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
};