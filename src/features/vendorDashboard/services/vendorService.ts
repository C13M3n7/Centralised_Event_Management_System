import { db } from '$lib/firebase';
import { collection, doc, getDocs, addDoc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import type { MenuItem } from '$features/fnb/types/menu';
import { MenuServiceError } from '$features/fnb/services/shared/errors';

/**
 * Fetches all menu items for a specific vendor at an event.
 * @param eventId - The ID of the event.
 * @param vendorId - The ID of the vendor.
 * @returns A promise that resolves to an array of MenuItem objects.
 */
export const getVendorMenu = async (eventId: string, vendorId: string): Promise<MenuItem[]> => {
  try {
    const menuItemsRef = collection(db, 'events', eventId, 'vendors', vendorId, 'menuItems');
    const menuItemsSnapshot = await getDocs(menuItemsRef);

    if (menuItemsSnapshot.empty) return [];

    return menuItemsSnapshot.docs.map(doc => {
      const data = doc.data();

      return {
        id: doc.id,
        name: data.name || 'Unnamed Item',
        description: data.description || undefined,
        basePrice: Number(data.basePrice) || 0,
        category: data.category || 'Other',
        imageUrl: data.imageUrl || '/images/default-menu-item.jpg',
        vendorId,
        vendorBusinessName: data.vendorBusinessName || 'Unknown Vendor',
        dietaryTags: Array.isArray(data.dietaryTags) ? data.dietaryTags : [],
        variants: Array.isArray(data.variants)
          ? data.variants.map((v: any) => ({
              name: v.name || '',
              priceAdjustment: Number(v.priceAdjustment) || 0
            }))
          : undefined,
        preparationTimeMinutes: data.preparationTimeMinutes
          ? Number(data.preparationTimeMinutes)
          : undefined,
        isAvailable: data.isAvailable !== false,
        averageRating: data.averageRating ? Number(data.averageRating) : undefined,
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : undefined,
        updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : undefined
      } satisfies MenuItem;
    });
  } catch (error) {
    console.error(`Error fetching menu for vendor ${vendorId} at event ${eventId}:`, error);
    throw new MenuServiceError(
      'Failed to fetch vendor menu',
      error instanceof Error ? error.message : String(error)
    );
  }
};

/**
 * Adds a new menu item for a vendor at an event.
 * @param eventId - The ID of the event.
 * @param vendorId - The ID of the vendor.
 * @param item - The menu item data (without ID).
 * @returns A promise that resolves to the ID of the newly created menu item.
 */
export const addMenuItem = async (eventId: string, vendorId: string, item: Omit<MenuItem, 'id'>): Promise<string> => {
  try {
    const menuItemsRef = collection(db, 'events', eventId, 'vendors', vendorId, 'menuItems');
    const docRef = await addDoc(menuItemsRef, {
      name: item.name,
      description: item.description || null,
      basePrice: item.basePrice,
      category: item.category || 'Other',
      imageUrl: item.imageUrl || null,
      vendorId: item.vendorId,
      vendorBusinessName: item.vendorBusinessName || null,
      dietaryTags: item.dietaryTags || [],
      variants: item.variants || [],
      preparationTimeMinutes: item.preparationTimeMinutes || null,
      isAvailable: item.isAvailable !== false,
      averageRating: item.averageRating || null,
      createdAt: Timestamp.fromDate(item.createdAt || new Date()),
      updatedAt: Timestamp.fromDate(new Date())
    });

    return docRef.id;
  } catch (error) {
    console.error(`Error adding menu item for vendor ${vendorId} at event ${eventId}:`, error);
    throw new MenuServiceError(
      'Failed to add menu item',
      error instanceof Error ? error.message : String(error)
    );
  }
};

/**
 * Updates an existing menu item for a vendor at an event.
 * @param eventId - The ID of the event.
 * @param vendorId - The ID of the vendor.
 * @param itemId - The ID of the menu item to update.
 * @param itemData - The partial menu item data to update.
 * @returns A promise that resolves when the update is complete.
 */
export const updateMenuItem = async (
  eventId: string,
  vendorId: string,
  itemId: string,
  itemData: Partial<MenuItem>
): Promise<void> => {
  try {
    const menuItemRef = doc(db, 'events', eventId, 'vendors', vendorId, 'menuItems', itemId);

    const updateData: any = {
      updatedAt: Timestamp.fromDate(new Date())
    };

    if (itemData.name !== undefined) updateData.name = itemData.name;
    if (itemData.description !== undefined) updateData.description = itemData.description || null;
    if (itemData.basePrice !== undefined) updateData.basePrice = itemData.basePrice;
    if (itemData.category !== undefined) updateData.category = itemData.category || 'Other';
    if (itemData.imageUrl !== undefined) updateData.imageUrl = itemData.imageUrl || null;
    if (itemData.vendorId !== undefined) updateData.vendorId = itemData.vendorId;
    if (itemData.vendorBusinessName !== undefined) updateData.vendorBusinessName = itemData.vendorBusinessName || null;
    if (itemData.dietaryTags !== undefined) updateData.dietaryTags = itemData.dietaryTags || [];
    if (itemData.variants !== undefined) updateData.variants = itemData.variants || [];
    if (itemData.preparationTimeMinutes !== undefined)
      updateData.preparationTimeMinutes = itemData.preparationTimeMinutes || null;
    if (itemData.isAvailable !== undefined) updateData.isAvailable = itemData.isAvailable;
    if (itemData.averageRating !== undefined) updateData.averageRating = itemData.averageRating || null;
    if (itemData.createdAt !== undefined)
      updateData.createdAt = itemData.createdAt ? Timestamp.fromDate(itemData.createdAt) : null;

    await updateDoc(menuItemRef, updateData);
  } catch (error) {
    console.error(`Error updating menu item ${itemId} for vendor ${vendorId} at event ${eventId}:`, error);
    throw new MenuServiceError(
      'Failed to update menu item',
      error instanceof Error ? error.message : String(error)
    );
  }
};

/**
 * Deletes a menu item for a vendor at an event.
 * @param eventId - The ID of the event.
 * @param vendorId - The ID of the vendor.
 * @param itemId - The ID of the menu item to delete.
 * @returns A promise that resolves when the deletion is complete.
 */
export const deleteMenuItem = async (eventId: string, vendorId: string, itemId: string): Promise<void> => {
  try {
    const menuItemRef = doc(db, 'events', eventId, 'vendors', vendorId, 'menuItems', itemId);
    await deleteDoc(menuItemRef);
  } catch (error) {
    console.error(`Error deleting menu item ${itemId} for vendor ${vendorId} at event ${eventId}:`, error);
    throw new MenuServiceError(
      'Failed to delete menu item',
      error instanceof Error ? error.message : String(error)
    );
  }
}