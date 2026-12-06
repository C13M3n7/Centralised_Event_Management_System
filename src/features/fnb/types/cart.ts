/**
 * FOOD & BEVERAGE CART TYPES
 * Defines the structure for cart items and cart state
 */

/**
 * Standard dietary restriction options with support for custom restrictions
 * 
 * Note: The string fallback allows for custom restrictions while maintaining
 * type safety for common dietary needs
 */
export type DietaryRestriction =
  | 'vegetarian'
  | 'vegan'
  | 'gluten-free'
  | 'halal'
  | 'kosher'
  | 'nut-free'
  | 'dairy-free'
  | string; // Allows custom restrictions while maintaining type safety

/**
 * Represents a single item in the shopping cart
 * 
 * @property id - Unique identifier (usually matches menu item ID)
 * @property name - Display name of the item
 * @property price - Current price (including any variant adjustments)
 * @property quantity - Number of this item in cart (minimum 1)
 * @property image - URL of the item's image
 * @property note - Optional special instructions
 * @property variant - Selected variant name if applicable
 * @property dietaryRestrictions - Array of dietary tags
 * @property preparationTime - Estimated prep time in minutes (optional)
 */
export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  note?: string;
  variant?: string;
  dietaryRestrictions?: DietaryRestriction[];
  preparationTime?: number;
}

/**
 * Represents the complete state of the shopping cart
 * 
 * @property vendor - Vendor information (if items are from single vendor)
 * @property items - Array of cart items
 * @property vendorId - Optional vendor reference (redundant if vendor exists)
 * @property tableNumber - Table/seat number for dine-in (string or number)
 * @property lastUpdated - Timestamp of last modification
 * @property serviceType - Service mode (dine-in/takeaway/delivery)
 */
export interface CartState {
  vendor?: {
    id: string;
    name: string;
    image: string;
  };
  items: CartItem[];
  vendorId?: string;
  tableNumber?: string | number;
  lastUpdated: Date;
  serviceType?: 'dine-in' | 'takeaway' | 'delivery';
}

/**
 * Cart persistence options
 * 
 * Defines where the cart state should be stored:
 * - 'session': Browser session storage (cleared when tab closes)
 * - 'local': Browser local storage (persists until cleared)
 * - 'memory': In-memory only (cleared on page refresh)
 */
export type CartPersistence = 'session' | 'local' | 'memory';