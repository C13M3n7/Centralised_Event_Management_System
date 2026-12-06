// Shared event type for both Admin Dashboard & Frontend

import type { Vendor } from './vendor'; // <-- Import Vendor type

export type EventCategory = 'festival' | 'concert' | 'conference';
export type EventType = 'free' | 'paid';

export interface PricingTier {
  name: string;
  price: number; // Always stored as number in DB
}

export interface SocialMedia {
  instagram?: string;
  facebook?: string;
  twitter?: string;
  youtube?: string;
  tiktok?: string;
  website?: string;
}

export interface Speaker {
  name: string;
  bio?: string;
  photo?: string;
  photoUrl?: string;
  imageUrl?: string;
  role?: string;
}

export interface ScheduleItem {
  dayTitle?: string;
  slots: Array<{ time: string; title: string; description?: string }>;
}

export interface FAQ {
  question: string;
  answer: string;
}

export interface Performer {
  name: string;
  role?: string;
  imageUrl?: string;
  photo?: string;
  photoUrl?: string;
  bio?: string;
}

export interface AppEvent {
  // Core Identity
  id: string;                    // Firestore document ID
  title: string;
  tagline?: string;
  description: string;
  shortDescription?: string;

  // Categorization
  category: 'conference' | 'sports' | 'art' | 'festival' | 'concert' | string;
  eventType: 'free' | 'paid' | string;

  // Dates & Times
  startDate: string;             // ISO string
  endDate: string;               // ISO string
  startTime?: string;
  endTime?: string;

  // Location
  location?: string;
  locationName?: string;

  // Media
  imageUrl: string;
  layoutImageUrl?: string;
  venueMapUrl?: string;
  videoUrl?: string;
  eventBriefUrl?: string;

  // Pricing
  price?: number;
  pricingTiers?: Array<{ label?: string; price: number | string }>;

  // Meta
  expectedAttendees?: number;
  organizer?: string;
  tags?: string[];
  isFeatured?: boolean;
  termsAgreed?: boolean;

  // Content
  speakers?: Speaker[];
  performers?: Performer[];
  schedule?: ScheduleItem[];
  faqs?: FAQ[];

  // Concert-specific
  ageRestriction?: string;
  genres?: string[];

  // Vendors (added for consistency with code)
  vendors?: Vendor[]; // <-- ADD THIS LINE

  // System
  createdAt?: string;

  // Social Links
  socialMedia?: SocialMedia;

  // PDF Attachments (optional, for viewer)
  pdfAttachments?: Array<{ title: string; url: string; description?: string }>;
}