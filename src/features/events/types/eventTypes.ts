// src/features/events/types/eventTypes.ts
export interface EventBase {
  id: string;
  eventId?: string;
  title: string;
  category: string;
  startDate: string;
  endDate: string;
  location: string | { name: string; address?: string };
  imageUrl?: string;
  isFree?: boolean;
  socialMedia?: SocialMedia;
  price?: number;
  organizer?: string;
  description?: string;
  shortDescription?: string;
  vendors?: any[];
}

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
  
  speakers?: Array<{
    name: string;
    bio?: string;
    photo?: string;
    imageUrl?: string;
    role?: string;
    photoUrl?: string;
  }>;
  
  schedule?: Array<{
    dayTitle: string;
    slots: Array<{
      time: string;
      title: string;
      description?: string;
    }>;
  }>;
  
  programSchedule?: Array<{
    time: string;
    title: string;
    description?: string;
  }>;
  
  faqs?: Array<{
    question: string;
    answer: string;
  }>;
  genres?: string[];
  videoUrl?: string;
  tagline?: string;
}

export interface EventCardData {
  id: string;
  eventId: string;
  title: string;
  date: string;
  rawDate: string;
  locationName: string;
  imageUrl?: string;
  shortDescription: string;
  category: string;
  price: number;
  isFree: boolean;
  description?: string;
  startDate: string;
  endDate: string;
  location: string | { name: string; address?: string };
}

export interface SocialMedia {
  instagram?: string;
  facebook?: string;
  twitter?: string;
  youtube?: string;
  tiktok?: string;
  website?: string;
}

export type EventTab = 'about' | 'program' | 'vendors' | 'map' | 'tickets' | 'speakers';