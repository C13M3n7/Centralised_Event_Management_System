// src/features/fnb/services/menu/menuService.ts
import { db } from '$lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import type { MenuItem } from '$features/fnb/types/menu';
import { MenuServiceError } from '../shared/errors';

export const getVendorMenu = async (eventId: string, vendorId: string): Promise<MenuItem[]> => {
  try {
    const menuItemsRef = collection(db, 'events', eventId, 'vendors', vendorId, 'menuItems');
    const menuItemsSnapshot = await getDocs(menuItemsRef);

    if (menuItemsSnapshot.empty) return [];

    return menuItemsSnapshot.docs.map(doc => {
      const data = doc.data();
      
      return {
        id: doc.id,
        name: data.name || data.title || 'Unnamed Item',
        description: data.description,
        basePrice: Number(data.basePrice) || Number(data.price) || 0,
        category: data.category || 'Other',
        imageUrl: data.imageUrl || data.image || '/images/default-menu-item.jpg',
        vendorId,
        vendorBusinessName: data.vendorBusinessName || data.businessName || 'Unknown Vendor',
        dietaryTags: data.dietaryTags || [],
        variants: data.variants?.map((v: any) => ({
          name: v.name,
          priceAdjustment: Number(v.priceAdjustment) || 0
        })),
        preparationTimeMinutes: data.preparationTimeMinutes ? 
          Number(data.preparationTimeMinutes) : 
          (data.preparationTime ? Number(data.preparationTime) : undefined),
        isAvailable: data.isAvailable !== false,
        averageRating: data.averageRating ? Number(data.averageRating) : undefined,
        createdAt: data.createdAt?.toDate?.(),
        updatedAt: data.updatedAt?.toDate?.()
      };
    });
  } catch (error) {
    console.error(`Error fetching menu for vendor ${vendorId}:`, error);
    throw new MenuServiceError(
      'Failed to fetch vendor menu', 
      error instanceof Error ? error.message : String(error)
    );
  }
};