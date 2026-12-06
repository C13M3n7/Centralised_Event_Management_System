// src/lib/constants/cuisineCategories.ts
/**
 * Centralized cuisine category definitions with images
 * Used across vendor profile setup, vendor dashboard, and FNB menus
 */

export interface CuisineCategory {
  id: string;
  name: string;
  image: string;
  group?: 'asian' | 'western' | 'dessert' | 'drinks' | 'other';
}

export const DEFAULT_CATEGORY_IMAGE = 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fdefault%20category.png?alt=media&token=626e3a47-ace9-4a41-958b-f4f10ce00404';

/**
 * All available cuisine categories
 * These categories are used for vendor classification
 */
export const CUISINE_CATEGORIES: CuisineCategory[] = [
  // Asian
  { id: 'chinese', name: 'Chinese', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fdumplings.png?alt=media&token=8c7e2d11-b389-4f3d-a633-c102e9e6a7f9', group: 'asian' },
  { id: 'japanese', name: 'Japanese', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fjapanese.png?alt=media&token=00b0c6e7-8e60-4339-947c-96dfd55fe2b3', group: 'asian' },
  { id: 'korean', name: 'Korean', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fkorean.png?alt=media&token=3bf4b33a-3665-4436-a498-a23fa756d943', group: 'asian' },
  { id: 'thai', name: 'Thai', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fthai.png?alt=media&token=8945de57-576b-4edd-9cc3-f68e76ce52f9', group: 'asian' },
  { id: 'vietnamese', name: 'Vietnamese', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fvietnamese.png?alt=media&token=299c9b71-7d6a-4bda-8edc-067fff79ba16', group: 'asian' },
  { id: 'indian', name: 'Indian', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Findian.png?alt=media&token=e0c02480-41b3-4692-84b2-2401d9204e0f', group: 'asian' },
  { id: 'local', name: 'Local', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Flocal.png?alt=media&token=01f0d3b7-4dc5-46d1-b969-27a7125ccac1', group: 'asian' },
  { id: 'nasi-lemak', name: 'Nasi Lemak', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fnasi%20lemak.png?alt=media&token=df389e29-a05d-4471-b648-599bcdbe6f69', group: 'asian' },
  
  // Western
  { id: 'western', name: 'Western', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fwestern.png?alt=media&token=be81f70d-14df-4e77-907c-dcd6b2751941', group: 'western' },
  { id: 'mexican', name: 'Mexican', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fmexican.png?alt=media&token=69f6d0ff-95b1-47e3-b61d-67bcc02191d0', group: 'western' },
  { id: 'sandwiches', name: 'Sandwiches', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fsandwiches.png?alt=media&token=b0f69a22-eb67-47f5-94f6-f829f517dcee', group: 'western' },
  
  // Specific Foods
  { id: 'chicken', name: 'Chicken', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fchicken.png?alt=media&token=47b0b47e-40b6-4372-845a-c6f6965e3c45', group: 'other' },
  { id: 'seafood', name: 'Seafood', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fseafood.png?alt=media&token=62dfe1e0-367d-477c-a03f-a7f90fcb3599', group: 'other' },
  { id: 'noodles', name: 'Noodles', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fnoodles.png?alt=media&token=cb1783bf-e5e6-439a-8097-a0c74f3279d6', group: 'other' },
  { id: 'rice', name: 'Rice', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Frice.png?alt=media&token=5e6f37c0-6fa2-48e7-b545-9d762b8db9ff', group: 'other' },
  { id: 'satay', name: 'Satay', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fsatay.png?alt=media&token=dcbf1213-d664-45c9-a86f-53613651cb2f', group: 'other' },
  { id: 'dumplings', name: 'Dumplings', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fdumplings.png?alt=media&token=8c7e2d11-b389-4f3d-a633-c102e9e6a7f9', group: 'other' },
  
  // Desserts
  { id: 'dessert', name: 'Dessert', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fdessert.png?alt=media&token=2a8f449d-8789-423d-a7be-29523b914a9e', group: 'dessert' },
  { id: 'ice', name: 'Ice Cream', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fice.png?alt=media&token=ad56614b-cd79-42a1-b645-6151d39566fd', group: 'dessert' },
  { id: 'mochi', name: 'Mochi', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fmochi.png?alt=media&token=3d6b4d95-4ff9-42b6-b168-2868ee39dd55', group: 'dessert' },
  
  // Drinks
  { id: 'beverages', name: 'Beverages', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fbeverages.png?alt=media&token=048b9588-0af0-4500-8491-7e6b4babb110', group: 'drinks' },
  { id: 'coffee', name: 'Coffee', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fcoffee.png?alt=media&token=6677f627-6dad-4c2e-9129-ff6edccece74', group: 'drinks' },
  { id: 'alcohol', name: 'Alcohol', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Falcohol.png?alt=media&token=cd351ae7-c669-45c9-918a-60ba723db7c8', group: 'drinks' },
  
  // Snacks
  { id: 'snacks', name: 'Snacks', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fsnacks.png?alt=media&token=354c9c4f-cf8a-47bd-8d94-dc5ae7b63cd4', group: 'other' },
];

/**
 * Categories grouped by type for better UI organization
 */
export const GROUPED_CATEGORIES = {
  asian: CUISINE_CATEGORIES.filter(c => c.group === 'asian'),
  western: CUISINE_CATEGORIES.filter(c => c.group === 'western'),
  dessert: CUISINE_CATEGORIES.filter(c => c.group === 'dessert'),
  drinks: CUISINE_CATEGORIES.filter(c => c.group === 'drinks'),
  other: CUISINE_CATEGORIES.filter(c => c.group === 'other'),
};

/**
 * Maximum number of categories a vendor can select
 */
export const MAX_CATEGORY_SELECTIONS = 5;

/**
 * Helper function to get category by ID
 */
export function getCategoryById(id: string): CuisineCategory | undefined {
  return CUISINE_CATEGORIES.find(c => c.id === id);
}

/**
 * Helper function to validate category selection
 */
export function validateCategorySelection(categories: CuisineCategory[]): { isValid: boolean; error?: string } {
  if (categories.length === 0) {
    return { isValid: false, error: 'Please select at least one category' };
  }
  
  if (categories.length > MAX_CATEGORY_SELECTIONS) {
    return { isValid: false, error: `You can select a maximum of ${MAX_CATEGORY_SELECTIONS} categories` };
  }
  
  return { isValid: true };
}

/**
 * Create an "other" category with custom name
 */
export function createCustomCategory(customName: string): CuisineCategory {
  return {
    id: `other-${customName.toLowerCase().replace(/\s+/g, '-')}`,
    name: customName,
    image: DEFAULT_CATEGORY_IMAGE,
    group: 'other'
  };
}
