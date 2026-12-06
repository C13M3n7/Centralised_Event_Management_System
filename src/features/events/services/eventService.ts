// src\features\events\services\eventService.ts
// src\features\events\services\eventService.ts
import { collection, doc, getDoc, getDocs, query, limit, Timestamp, where, orderBy} from 'firebase/firestore';
import { db } from '$lib/firebase';
import type { AppEvent } from "$features/shared/types/event";

function toIso(val: any): string {
  return val instanceof Timestamp ? val.toDate().toISOString() : val || '';
}

function calculateMinPrice(pricingTiers?: Array<{ price: number | string }>, eventType?: string): number {
  if (!pricingTiers || pricingTiers.length === 0) return eventType === 'free' ? 0 : 0;

  const prices = pricingTiers
    .map(tier =>
      typeof tier.price === 'string'
        ? parseFloat(tier.price.replace(/[^\d.]/g, ''))
        : tier.price
    )
    .filter(price => !isNaN(price) && price > 0);

  return prices.length > 0 ? Math.min(...prices) : 0;
}

function fromFirestore(data: any, id: string): AppEvent {
  return {
    id,
    title: data.title ?? 'Untitled Event',
    tagline: data.tagline,
    description: data.description ?? '',
    shortDescription: data.shortDescription ?? data.tagline ?? '',

    category: data.category ?? 'festival',
    eventType: data.eventType ?? 'free',

    startDate: toIso(data.startDate),
    endDate: toIso(data.endDate),
    startTime: data.startTime ?? '',
    endTime: data.endTime ?? '',

    location:
      typeof data.location === 'string'
        ? data.location
        : data.location?.name ?? 'Unknown Location',
    locationName: data.locationName,

    imageUrl: data.imageUrl ?? data.imagePreview ?? 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/default_img.jpg?alt=media&token=93d1e35b-c9b6-4561-b8dd-78421be5638b',
    layoutImageUrl: data.layoutImageUrl,
    venueMapUrl: data.venueMapUrl,
    videoUrl: data.videoUrl,
    eventBriefUrl: data.eventBriefUrl,

    pricingTiers: data.pricingTiers,
    expectedAttendees: data.expectedAttendees,
    organizer: data.organizer,
    tags: data.tags ?? [],
    isFeatured: data.isFeatured ?? false,

    speakers: data.speakers,
    schedule: data.schedule ?? data.programSchedule ?? [],
    performers: data.performers ?? data.speakers ?? data.artists ?? [],
    faqs: data.faqs ?? [],

    createdAt: toIso(data.createdAt),
    termsAgreed: data.termsAgreed ?? false,
    socialMedia: data.socialMedia,
    
    // Include link field for pastEvents
    ...(data.link && { link: data.link })
  };
}

export async function getAllEvents(): Promise<AppEvent[]> {
  try {
    const snapshot = await getDocs(collection(db, 'events'));
    return snapshot.docs.map(doc => fromFirestore(doc.data(), doc.id));
  } catch (error) {
    console.error('Error fetching all events:', error);
    return [];
  }
}

/** Fetch first N events in events collection for homepage/featured. */
export async function getFeaturedEvents(limitNum: number = 3): Promise<AppEvent[]> {
  try {
    // Get all events
    const allEvents = await getAllEvents();
    
    // Filter out completed events (where endDate is in the past)
    const currentDate = new Date();
    const activeEvents = allEvents.filter(event => {
      if (!event.endDate) return false;
      try {
        const endDate = new Date(event.endDate);
        return endDate >= currentDate;
      } catch (error) {
        return false;
      }
    });
    
    // Sort by createdAt (most recently created first)
    activeEvents.sort((a, b) => {
      try {
        const dateA = new Date(a.createdAt || '');
        const dateB = new Date(b.createdAt || '');
        return dateB.getTime() - dateA.getTime(); // Descending order (newest first)
      } catch (error) {
        return 0;
      }
    });
    
    // Return the top N events
    return activeEvents.slice(0, limitNum);
  } catch (error) {
    console.error('Error fetching featured events:', error);
    return [];
  }
}

export async function getEventById(id: string): Promise<AppEvent | null> {
  try {
    const ref = doc(db, 'events', id);
    const snap = await getDoc(ref);
    if (snap.exists()) return fromFirestore(snap.data(), snap.id);

    const pastRef = doc(db, 'pastEvents', id);
    const pastSnap = await getDoc(pastRef);
    if (pastSnap.exists()) return fromFirestore(pastSnap.data(), pastSnap.id);

    return null;
  } catch (error) {
    console.error(`Error fetching event ${id}:`, error);
    return null;
  }
}

export async function getEventsByCategory(category: AppEvent['category']): Promise<AppEvent[]> {
  try {
    const q = query(collection(db, 'events'), where('category', '==', category));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => fromFirestore(doc.data(), doc.id));
  } catch (error) {
    console.error(`Error fetching ${category} events:`, error);
    return [];
  }
}

export async function getFeaturedEvents_old(): Promise<AppEvent[]> {
  // Deprecated: use getFeaturedEvents(limitNum) instead.
  return getFeaturedEvents(3);
}

export async function getPastEvents(): Promise<AppEvent[]> {
  try {
    const snapshot = await getDocs(collection(db, 'pastEvents'));
    return snapshot.docs.map(doc => {
      const data = doc.data();
      
      console.log('Raw past event data:', doc.id, data);
      
      // Use shortDescription if available, otherwise fallback to description or tagline
      const shortDesc = data.shortDescription || data.description || data.tagline || '';
      
      // Map pastEvents collection fields to AppEvent structure
      const mappedData = {
        ...data,
        // Handle both 'date' field (legacy) and endDate field (from auto-archiving)
        startDate: data.startDate || data.date,
        endDate: data.endDate || data.date,
        // Use 'image' or 'imageUrl' field
        imageUrl: data.imageUrl || data.image,
        // Ensure description is available
        description: shortDesc,
        shortDescription: shortDesc,
        // Preserve location from archive
        location: data.location || data.locationName,
        // Map attendees to expectedAttendees
        expectedAttendees: data.expectedAttendees || data.attendees,
        // Preserve link field for external links (e.g., Facebook recap)
        link: data.link,
        // Preserve social media links
        socialMedia: data.socialMedia
      };
      
      console.log('Mapped past event data:', doc.id, mappedData);
      
      const result = fromFirestore(mappedData, doc.id);
      
      console.log('Final past event after fromFirestore:', doc.id, result);
      
      return result;
    });
  } catch (error) {
    console.error('Error fetching past events:', error);
    return [];
  }
}

export function formatDate(dateString: string): string {
  if (!dateString) return 'Date not set';
  const dateObj = new Date(dateString);
  if (isNaN(dateObj.getTime())) return 'Invalid date';
  return dateObj.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}
export const eventService = {
  getAllEvents
};
export async function getActiveEvents(): Promise<AppEvent[]> {
  try {
    console.log('Fetching all events to filter active ones...');
    
    // First, get all events
    const allEvents = await getAllEvents();
    console.log('Total events found:', allEvents.length);
    
    // Filter events where endDate is in the future
    const currentDate = new Date();
    const activeEvents = allEvents.filter(event => {
      if (!event.endDate) return false;
      
      try {
        const endDate = new Date(event.endDate);
        return endDate >= currentDate;
      } catch (error) {
        console.warn('Invalid endDate for event:', event.id, event.endDate);
        return false;
      }
    });
    
    console.log('Active events after filtering:', activeEvents.length);
    
    // Sort by endDate (soonest first)
    activeEvents.sort((a, b) => {
      try {
        const dateA = new Date(a.endDate || '');
        const dateB = new Date(b.endDate || '');
        return dateA.getTime() - dateB.getTime();
      } catch (error) {
        return 0;
      }
    });
    
    return activeEvents;
  } catch (error) {
    console.error('Error in getActiveEvents:', error);
    return [];
  }
}

export async function getUpcomingEvents(): Promise<AppEvent[]> {
  try {
    const currentDate = new Date().toISOString();
    
    const q = query(
      collection(db, 'events'), 
      where('endDate', '>=', currentDate),
      orderBy('endDate', 'asc')
    );
    
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => fromFirestore(doc.data(), doc.id));
  } catch (error) {
    console.error('Error fetching upcoming events:', error);
    return [];
  }
}