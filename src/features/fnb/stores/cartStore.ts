// src/features/fnb/stores/cartStore.ts
// Enhanced cart store with multi-vendor support and persistence
import { writable, type Writable } from 'svelte/store';
import type { Vendor } from '$features/shared/types/vendor';
import type { MenuItem } from '$features/fnb/types/menu';

export interface CartItem {
  id: string;
  originalId: string; // The original menu item ID
  name: string;
  basePrice: number;
  imageUrl?: string;
  quantity: number;
  customerNote?: string;
  dietaryTags?: string[];
  variants?: {
    name: string;
    priceAdjustment: number;
  }[];
}

export interface VendorCart {
  vendor: Pick<Vendor, 'id' | 'businessName' | 'logoUrl'>;
  items: CartItem[];
}

export interface MultiVendorCart {
  [vendorId: string]: VendorCart;
}

// Single vendor cart state
let currentVendorId: string | null = null;

let isLoading = true;

// Enhanced cart persistence with offline support
const getInitialCartState = (): MultiVendorCart => {
  if (typeof window !== 'undefined') {
    try {
      const savedCart = localStorage.getItem('cart');
      const backupCart = localStorage.getItem('cart_backup');
      isLoading = false;
      
      // Try primary cart first, fallback to backup
      if (savedCart) {
        const parsedCart = JSON.parse(savedCart);
        // Create backup if it doesn't exist
        if (!backupCart) {
          localStorage.setItem('cart_backup', savedCart);
        }
        return parsedCart;
      } else if (backupCart) {
        // Restore from backup if primary is missing
        const parsedBackup = JSON.parse(backupCart);
        localStorage.setItem('cart', backupCart);
        return parsedBackup;
      }
      
      return {};
    } catch (error) {
      console.error('Failed to load cart from localStorage', error);
      isLoading = false;
      return {};
    }
  }
  return {};
};

export const cart: Writable<MultiVendorCart> = writable<MultiVendorCart>(getInitialCartState());

// Enhanced cart persistence with backup strategy
if (typeof window !== 'undefined') {
  cart.subscribe((value: MultiVendorCart) => {
    try {
      const cartData = JSON.stringify(value);
      localStorage.setItem('cart', cartData);
      
      // Create backup every few saves to prevent data loss
      const timestamp = Date.now();
      const lastBackup = parseInt(localStorage.getItem('cart_backup_timestamp') || '0');
      
      // Backup every 5 minutes or on significant changes
      if (timestamp - lastBackup > 300000 || Object.keys(value).length !== Object.keys(JSON.parse(localStorage.getItem('cart_backup') || '{}')).length) {
        localStorage.setItem('cart_backup', cartData);
        localStorage.setItem('cart_backup_timestamp', timestamp.toString());
      }
    } catch (error) {
      console.error('Failed to save cart to localStorage', error);
      // Try to clear corrupted data and restart
      try {
        localStorage.removeItem('cart');
        localStorage.setItem('cart', JSON.stringify(value));
      } catch (retryError) {
        console.error('Failed to recover cart storage', retryError);
      }
    }
  });
}

// Helper function to generate unique cart item ID
function generateCartItemId(menuItemId: string, variants?: any[]): string {
  if (!variants || variants.length === 0) {
    return menuItemId;
  }
  // Sort variants by name for consistent ordering and create a simple hash
  const sortedVariants = variants.sort((a, b) => a.name.localeCompare(b.name));
  const variantString = JSON.stringify(sortedVariants);
  // Create a simple hash by converting each character to its char code
  let hash = 0;
  for (let i = 0; i < variantString.length; i++) {
    const char = variantString.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return `${menuItemId}-${Math.abs(hash).toString(36)}`;
}

export function updateCartItem(
  vendorId: string,
  vendorInfo: Pick<Vendor, 'id' | 'businessName' | 'logoUrl'>,
  menuItem: Pick<MenuItem, 'id' | 'name' | 'basePrice' | 'imageUrl' | 'dietaryTags' | 'variants'>,
  quantityChange: number
) {
  cart.update((currentCart: MultiVendorCart) => {
    // Generate unique cart item ID based on menu item and variants
    const cartItemId = generateCartItemId(menuItem.id, menuItem.variants);
    
    // Multi-vendor support: Allow items from different vendors in the same cart
    // No longer clear cart when switching vendors
    console.log(`Adding item to vendor ${vendorId}`);
    
    // Update current vendor tracking (for UI purposes)
    currentVendorId = vendorId;

    const updatedCart = { ...currentCart };

    if (!updatedCart[vendorId]) {
      updatedCart[vendorId] = {
        vendor: {
          id: vendorInfo.id,
          businessName: vendorInfo.businessName,
          logoUrl: vendorInfo.logoUrl
        },
        items: []
      };
    }

    const vendorCart = updatedCart[vendorId];
    const existingItemIndex = vendorCart.items.findIndex((item: CartItem) => 
      item.id === cartItemId
    );

    if (existingItemIndex >= 0) {
      const newQuantity = vendorCart.items[existingItemIndex].quantity + quantityChange;
      
      if (newQuantity <= 0) {
        // Create new array without the item
        vendorCart.items = vendorCart.items.filter((_, index) => index !== existingItemIndex);
      } else {
        // Create new array with updated item
        vendorCart.items = vendorCart.items.map((item, index) => 
          index === existingItemIndex 
            ? { ...item, quantity: newQuantity }
            : item
        );
      }
    } else if (quantityChange > 0) {
      // Create new array with new item
      vendorCart.items = [
        ...vendorCart.items,
        {
          id: cartItemId,
          originalId: menuItem.id,
          name: menuItem.name,
          basePrice: menuItem.basePrice,
          imageUrl: menuItem.imageUrl,
          quantity: quantityChange,
          dietaryTags: menuItem.dietaryTags,
          variants: menuItem.variants
        }
      ];
    }

    if (vendorCart.items.length === 0) {
      delete updatedCart[vendorId];
      currentVendorId = null;
    }

    return updatedCart;
  });
}

export function updateCartItemNote(
  vendorId: string,
  itemId: string,
  note: string
) {
  cart.update((currentCart: MultiVendorCart) => {
    if (!currentCart[vendorId]) return currentCart;

    const updatedCart = { ...currentCart };
    const itemIndex = updatedCart[vendorId].items.findIndex((item: CartItem) => item.id === itemId);

    if (itemIndex >= 0) {
      updatedCart[vendorId].items[itemIndex] = {
        ...updatedCart[vendorId].items[itemIndex],
        customerNote: note.trim()
      };
    }

    return updatedCart;
  });
}

export function removeCartItem(vendorId: string, itemId: string) {
  cart.update((currentCart: MultiVendorCart) => {
    if (!currentCart[vendorId]) return currentCart;

    const updatedCart = { ...currentCart };
    updatedCart[vendorId].items = updatedCart[vendorId].items.filter(
      (item: CartItem) => item.id !== itemId
    );

    if (updatedCart[vendorId].items.length === 0) {
      delete updatedCart[vendorId];
    }

    return updatedCart;
  });
}

export function clearVendorCart(vendorId: string) {
  cart.update((currentCart: MultiVendorCart) => {
    const updatedCart = { ...currentCart };
    delete updatedCart[vendorId];
    if (currentVendorId === vendorId) {
      currentVendorId = null;
    }
    return updatedCart;
  });
}

export function clearAllCarts() {
  currentVendorId = null;
  cart.set({});
}

export function getCartItemQuantity(
  cart: MultiVendorCart,
  vendorId: string,
  itemId: string,
  variants?: any[]
): number {
  if (!cart[vendorId]) return 0;
  const cartItemId = generateCartItemId(itemId, variants);
  const item = cart[vendorId].items.find(item => item.id === cartItemId);
  return item ? item.quantity : 0;
}

export function getVendorItemCount(cart: MultiVendorCart, vendorId: string): number {
  if (!cart[vendorId]) return 0;
  return cart[vendorId].items.reduce((total, item) => total + item.quantity, 0);
}

export function getVendorCartSubtotal(cart: MultiVendorCart, vendorId: string): number {
  if (!cart[vendorId]) return 0;
  return cart[vendorId].items.reduce(
    (sum, item) => {
      // Calculate total price including variant adjustments
      const variantAdjustment = item.variants?.reduce((adj, variant) => adj + variant.priceAdjustment, 0) || 0;
      const totalPrice = item.basePrice + variantAdjustment;
      return sum + (totalPrice * item.quantity);
    },
    0
  );
}

export function getCurrentVendorId(): string | null {
  return currentVendorId;
}

export function switchVendor(newVendorId: string) {
  // Multi-vendor support: No need to clear cart when switching vendors
  // Just update the current vendor tracking
  currentVendorId = newVendorId;
  return true;
}

// Offline/recovery functions
export function syncCartFromBackup() {
  if (typeof window !== 'undefined') {
    try {
      const backupCart = localStorage.getItem('cart_backup');
      if (backupCart) {
        const parsedBackup = JSON.parse(backupCart);
        cart.set(parsedBackup);
        localStorage.setItem('cart', backupCart);
        return true;
      }
    } catch (error) {
      console.error('Failed to sync cart from backup', error);
    }
  }
  return false;
}

export function exportCartData(): string | null {
  if (typeof window !== 'undefined') {
    try {
      return localStorage.getItem('cart');
    } catch (error) {
      console.error('Failed to export cart data', error);
    }
  }
  return null;
}

export function importCartData(cartData: string): boolean {
  if (typeof window !== 'undefined') {
    try {
      const parsedCart = JSON.parse(cartData);
      cart.set(parsedCart);
      return true;
    } catch (error) {
      console.error('Failed to import cart data', error);
    }
  }
  return false;
}