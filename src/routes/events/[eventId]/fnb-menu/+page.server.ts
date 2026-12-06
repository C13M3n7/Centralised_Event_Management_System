import { error, type ServerLoad } from '@sveltejs/kit';
import { getEventById } from '$features/events/services/eventService';
import { vendorCoreService } from '$features/fnb/services/vendors/vendorCoreService';
import { getVendorMenu } from '$features/fnb/services/menu/menuService';
import { Timestamp } from 'firebase/firestore';

// Helper function to convert Firestore data to serializable format
function serializeVendorData(data: any): any {
  if (data === null || typeof data !== 'object') {
    return data;
  }

  if (data instanceof Timestamp) {
    return data.toDate().toISOString();
  }

  if (Array.isArray(data)) {
    return data.map(serializeVendorData);
  }

  if (data instanceof Date) {
    return data.toISOString();
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    result[key] = serializeVendorData(value);
  }
  return result;
}

/*
 * DEPRECATED: Auto-category detection logic
 * Categories are now manually selected by vendors during profile setup
 * and stored in Firestore. This function is no longer used.
 */
// Smart category detection based on menu items
/*
function detectCategoriesFromMenu(menuItems: any[], vendorName: string = ''): string[] {
  const categoryKeywords = {
    'Alcohol': {
      primary: ['carlsberg', 'heineken', 'tiger beer', 'whiskey', 'vodka', 'rum', 'gin', 'brandy', 'wine bottle', 'beer bottle'],
      secondary: ['cocktail', 'lager', 'ale', 'stout', 'spirit', 'liquor', 'alcoholic', 'brewery'],
      exclusive: true // When strongly detected, exclude conflicting categories
    },
    'Asian': {
      primary: ['rice', 'noodle', 'curry', 'satay', 'rendang', 'laksa', 'mee', 'char kway', 'fried rice', 'asian', 'kantin'],
      secondary: ['dim sum', 'wonton', 'ramen', 'chow mein', 'teriyaki', 'soy sauce'],
      priority: 10 // Higher priority over fast food
    },
    'Western': {
      primary: ['burger', 'pizza', 'pasta', 'steak', 'sandwich', 'western'],
      secondary: ['salad', 'fries', 'wings', 'fish and chips', 'carbonara', 'aglio olio'],
      priority: 5
    },
    'Malaysian': {
      primary: ['nasi', 'mee', 'laksa', 'rendang', 'satay', 'rojak', 'char kway', 'malaysian'],
      secondary: ['cendol', 'teh tarik', 'roti canai', 'mamak'],
      priority: 8
    },
    'Fast Food': {
      primary: ['mcdonald', 'kfc', 'fast food', 'chubbs'],
      secondary: ['burger', 'fries', 'chicken', 'nuggets', 'wrap', 'sandwich', 'hot dog'],
      priority: 3 // Lower priority
    },
    'Beverages': {
      primary: ['juice', 'soda', 'water', 'beverage', 'drink', 'smoothie', 'milkshake'],
      secondary: ['tea', 'coffee', 'latte', 'cappuccino', 'americano', 'shake', 'fresh'],
      priority: 5
    },
    'Desserts': {
      primary: ['cake', 'ice cream', 'dessert', 'sweet', 'bakery', 'pastry'],
      secondary: ['cookie', 'brownie', 'cheesecake', 'pudding', 'tart', 'chocolate', 'candy'],
      priority: 2
    },
    'Seafood': {
      primary: ['fish', 'prawn', 'crab', 'lobster', 'salmon', 'seafood'],
      secondary: ['tuna', 'shrimp', 'oyster', 'squid'],
      priority: 6
    },
    'Snacks': {
      primary: ['chips', 'popcorn', 'snack', 'churros'],
      secondary: ['nuts', 'crackers', 'pretzel'],
      priority: 4
    }
  };

  const detectedCategories = new Map<string, number>();
  const vendorNameLower = vendorName.toLowerCase();
  
  // Check vendor name for strong indicators
  Object.entries(categoryKeywords).forEach(([category, keywords]) => {
    if (keywords.primary.some(keyword => vendorNameLower.includes(keyword))) {
      detectedCategories.set(category, 15); // Even higher score for vendor name match
    }
  });
  
  // Analyze menu items
  menuItems.forEach(item => {
    const itemName = (item.name || '').toLowerCase();
    const itemDescription = (item.description || '').toLowerCase();
    const searchText = `${itemName} ${itemDescription}`;
    
    Object.entries(categoryKeywords).forEach(([category, keywords]) => {
      const currentScore = detectedCategories.get(category) || 0;
      
      // Primary keywords get higher score
      const primaryMatches = keywords.primary.filter(keyword => searchText.includes(keyword)).length;
      const secondaryMatches = keywords.secondary.filter(keyword => searchText.includes(keyword)).length;
      
      if (primaryMatches > 0 || secondaryMatches > 0) {
        const baseScore = (primaryMatches * 3) + (secondaryMatches * 1);
        const priorityMultiplier = ((keywords as any).priority || 5) / 5; // Default priority 5
        const newScore = currentScore + (baseScore * priorityMultiplier);
        detectedCategories.set(category, newScore);
      }
    });
  });

  // Debug logging for specific vendors
  if (vendorNameLower.includes('carlsberg') || vendorNameLower.includes('kantin') || vendorNameLower.includes('chubbs')) {
    console.log(`${vendorName} detection scores:`, Object.fromEntries(detectedCategories));
  }

  // Check for exclusive categories (like Alcohol)
  const exclusiveCategories = Object.entries(categoryKeywords)
    .filter(([, keywords]) => (keywords as any).exclusive)
    .map(([category]) => category);
  
  const hasExclusiveCategory = exclusiveCategories.some(cat => 
    (detectedCategories.get(cat) || 0) >= 15
  );

  const filteredCategories = Array.from(detectedCategories.entries())
    .filter(([category, score]) => {
      // If we have an exclusive category with strong indication, only allow high-scoring categories
      if (hasExclusiveCategory) {
        // Keep the exclusive category
        if (exclusiveCategories.includes(category) && score >= 15) return true;
        // For non-exclusive categories, require very high score
        if (!exclusiveCategories.includes(category) && score >= 8) return true;
        return false;
      }
      
      // Normal filtering
      if (score >= 15) return true;
      return score >= 4;
    })
    .sort(([,a], [,b]) => b - a)
    .slice(0, 2)
    .map(([category]) => category);

  return filteredCategories.length > 0 ? filteredCategories : ['Food & Beverage'];
}
*/

export const load: ServerLoad = async ({ params }) => {
  const eventId = params.eventId;

  if (!eventId) {
    throw error(400, 'Event ID is required');
  }

  try {
    const event = await getEventById(eventId);
    if (!event) throw error(404, 'Event not found');

    let vendors = [];
    try {
      const rawVendors = await vendorCoreService.getVendorsByEvent(eventId);
      
      // Fetch menu preview for each vendor (first 3 items) and detect categories
      const vendorsWithMenuPreview = await Promise.all(
        rawVendors.map(async (vendor) => {
          try {
            const menuItems = await getVendorMenu(eventId, vendor.id);
            const menuPreview = menuItems
              .filter(item => item.isAvailable !== false)
              .slice(0, 3)
              .map(item => ({
                id: item.id,
                name: item.name,
                basePrice: item.basePrice,
                imageUrl: item.imageUrl
              }));
            
            // Use vendor-stored categories instead of auto-detection
            return {
              ...serializeVendorData(vendor),
              menuPreview,
              categories: vendor.categories || [] // Use stored categories
            };
          } catch (err) {
            console.error(`Error fetching menu preview for vendor ${vendor.id}:`, err);
            return {
              ...serializeVendorData(vendor),
              menuPreview: [],
              categories: vendor.categories || [] // Use stored categories or empty array
            };
          }
        })
      );
      
      vendors = vendorsWithMenuPreview;
    } catch (err) {
      console.error('Error loading vendors:', err);
    }

    return {
      event: {
        id: eventId,
        title: event.title || 'Untitled Event',
        tagline: event.tagline || '',
        imageUrl: event.imageUrl || '/default-event.jpg'
      },
      vendors
    };
  } catch (err) {
    console.error('FnB Menu Load Error:', err);
    throw error(500, 'Failed to load F&B menu data');
  }
};