// src/features/shared/types/vendor.ts
import { Timestamp } from "firebase/firestore";

export interface VendorSocialLinks {
  facebook?: string;
  instagram?: string;
  twitter?: string;
  whatsapp?: string;
  tiktok?: string;
  youtube?: string;
  linkedin?: string;
  website?: string;
  
  // Allow any other platform
  [key: string]: string | undefined;
}

/**
 * Category structure for vendors
 * Stores the full category information including image
 */
export interface VendorCategory {
  id: string;
  name: string;
  image: string;
}

export interface VendorRequiredFields {
  id: string;
  userId: string;
  businessName: string;
  contactEmail: string;
  eventId: string;
  createdAt: Timestamp | string;
}

export interface VendorOptionalFields {
  contactPhone?: string;
  categories?: VendorCategory[]; // Updated to store full category objects
  features?: string[];
  description?: string;
  socialLinks?: VendorSocialLinks;
  logoUrl?: string;
  documentUrls?: string[];
  updatedAt?: Timestamp | string;
  status?: 'pending' | 'approved' | 'rejected' | string; // Add status field
  averageRating?: number; // Add average rating field
}

export type Vendor = VendorRequiredFields & VendorOptionalFields;

export interface VendorFormData {
  businessName: string;
  contactEmail: string;
  contactPhone: string;
  categories: VendorCategory[]; // Updated to use VendorCategory[]
  features: string[];
  description: string;
  socialLinks: VendorSocialLinks;
  logoUrl?: string;
  status?: 'pending' | 'approved' | 'rejected' | string; // Add status field if needed
  averageRating?: number; // Add average rating field
}