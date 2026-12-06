import { json } from '@sveltejs/kit';
import { db } from '$lib/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';

interface Event {
  id: string;
  title: string;
  status: string;
  imageUrl: string;
}

interface Vendor {
  id: string;
  businessName: string;
  eventId: string;
  status: string;
  logoUrl: string;
  categories: string[];
}

interface MenuItem {
  id: string;
  vendorId: string;
  name: string;
  basePrice: number;
  category: string;
  isAvailable: boolean;
  imageUrl: string;
  dietaryTags: string[];
}

export async function GET() {
  try {
    const result: {
      events: Event[];
      vendors: Vendor[];
      menuItems: MenuItem[];
    } = {
      events: [],
      vendors: [],
      menuItems: []
    };

    // Get events
    const eventsRef = collection(db, 'events');
    const eventsSnapshot = await getDocs(eventsRef);
    
    eventsSnapshot.forEach((doc) => {
      const data = doc.data();
      result.events.push({
        id: doc.id,
        title: data.title,
        status: data.status,
        imageUrl: data.imageUrl
      });
    });

    // Get vendors
    const vendorsRef = collection(db, 'vendors');
    const vendorsSnapshot = await getDocs(vendorsRef);
    
    vendorsSnapshot.forEach((doc) => {
      const data = doc.data();
      result.vendors.push({
        id: doc.id,
        businessName: data.businessName,
        eventId: data.eventId,
        status: data.status,
        logoUrl: data.logoUrl,
        categories: data.categories
      });
    });

    // Get menu items
    const menuItemsRef = collection(db, 'menuItems');
    const menuItemsSnapshot = await getDocs(menuItemsRef);
    
    menuItemsSnapshot.forEach((doc) => {
      const data = doc.data();
      result.menuItems.push({
        id: doc.id,
        vendorId: data.vendorId,
        name: data.name,
        basePrice: data.basePrice,
        category: data.category,
        isAvailable: data.isAvailable !== false,
        imageUrl: data.imageUrl,
        dietaryTags: data.dietaryTags
      });
    });

    return json(result);
  } catch (error) {
    console.error('Error querying database:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return json({ error: errorMessage }, { status: 500 });
  }
}