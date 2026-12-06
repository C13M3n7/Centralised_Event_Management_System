// src/features/authentication/types/auth.types.ts
export type UserType = 'EVENT_REGISTRATION' | 'LOYALTY_PROGRAM';
export type AuthMethod = 'email' | 'google'; // Removed 'phone' and 'facebook'
export type TierLevel = 'bronze' | 'silver' | 'gold';

export interface BaseUser {
  id: string;
  uid: string;
  type: UserType;
  createdAt: Date;
  verified: boolean;
  authMethod: AuthMethod;
  lastLogin?: Date;
}

export interface EventUser extends BaseUser {
  type: 'EVENT_REGISTRATION';
  email?: string;
}

export interface LoyaltyUser extends BaseUser {
  type: 'LOYALTY_PROGRAM';
  email: string;
  firstName: string;
  lastName: string;
  birthDate?: string;
  interests?: string[];
  points: number;
  tier: TierLevel;
  profileComplete: boolean;
  loyaltyMember: boolean;
}

export type User = EventUser | LoyaltyUser;

export interface OTPData {
  otp: string;
  createdAt: Date;
  expiresAt: Date;
  verified: boolean;
  attempts: number;
  verifiedAt?: Date;
}

export interface OTPEmailParams {
  email: string;
  otp: string;
  expirationMinutes?: number;
  userName?: string;
}

interface AuthStoreState {
  user: AuthStoreUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

export interface AuthStoreUser {
  uid: string;
  email: string | null;
  role: string;
  isAdmin: boolean;
}

export type AuthError = 
  | 'invalid-credentials'
  | 'otp-expired'
  | 'account-exists'
  | 'invalid-otp'
  | 'account-not-found'
  | 'unauthorized'
  | 'too-many-requests'
  | 'network-error';

export interface SocialProviderData {
  providerId: string;
  uid: string;
  displayName?: string;
  email?: string;
  photoURL?: string;
}