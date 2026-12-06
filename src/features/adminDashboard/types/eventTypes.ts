/**
 * Admin Dashboard - Event Types
 * Defines types and interfaces for event management in the admin dashboard.
 */

// Pricing tier interface
export interface PricingTier {
  name: string;
  price: string;
}

// Event type and category enums
export type EventType = "free" | "paid";
export type EventCategory = "festival" | "concert" | "conference";

// Main event data interface
export interface EventData {
  // Basic event info
  id?: string;
  title: string;
  location: string; // Google Maps URL
  locationName: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  tagline: string;
  description: string;
  category: 'festival' | 'concert' | 'conference';
  
  // Pricing
  eventType: 'free' | 'paid';
  pricingTiers: PricingTier[];
  
  // Media
  imagePreview?: string;
  layoutImagePreview?: string;
  venueMap?: string;
  videoUrl?: string;
  eventBriefUrl?: string;
  
  // Additional info
  expectedAttendees?: string;
  termsAgreed: boolean;
  createdAt: string;
  
  // Conference-specific
  speakers?: { name: string; bio: string; photo: string }[];
  programSchedule?: { time: string; title: string; description: string }[];
  
  // Social media
  socialMedia?: SocialMedia;
}

// Social media interface
export interface SocialMedia {
  instagram?: string;
  facebook?: string;
  twitter?: string;
  youtube?: string;
  tiktok?: string;
  website?: string;
}

// Base event interface for EventDetail
export interface EventBase {
  id: string;
  title: string;
  category: string;
  startDate: string;
  endDate: string;
  location: string | { name: string; address?: string };
  imageUrl?: string;
  isFree?: boolean;
  socialMedia?: SocialMedia;
}

// Update the EventDetail interface
export interface EventDetail extends EventBase {
  soldOut?: boolean;
  venueMapUrl?: string;
  layoutImageUrl?: string;
  layoutUrl?: string;
  performers?: Array<{
    name: string;
    role?: string;
    imageUrl?: string;
    bio?: string;
    photoUrl?: string;
  }>;
  faqs?: Array<{
    question: string;
    answer: string;
  }>;
  genres?: string[];
  videoUrl?: string;
  description?: string;
  tagline?: string;
}