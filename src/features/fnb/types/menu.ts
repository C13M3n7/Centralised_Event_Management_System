// src/features/fnb/types/menu.ts
export interface MenuItem {
    id: string;
    name: string;                  // Changed from 'title' to 'name'
    imageUrl: string;              // Changed from 'image' to 'imageUrl'
    category: string;
    basePrice: number;            // Changed from 'price' to 'basePrice'
    vendorId: string;
    vendorBusinessName: string;   // Changed from 'vendorName' to 'vendorBusinessName'

    description?: string;
    variants?: {
        name: string;
        priceAdjustment: number;
    }[];

    dietaryTags?: string[];
    preparationTimeMinutes?: number; // Added 'Minutes' for clarity
    isAvailable?: boolean;         // Changed from 'available' to 'isAvailable'
    averageRating?: number;        // Changed from 'rating' to 'averageRating'
    createdAt?: Date;
    updatedAt?: Date;
}