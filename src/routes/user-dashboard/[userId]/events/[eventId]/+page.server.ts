// src/routes/user-dashboard/[userId]/events/[eventId]/+page.server.ts
import { error } from '@sveltejs/kit';
import { getEventById } from '$features/events/services/eventService';
import { vendorCoreService } from '$features/fnb/services/vendors/vendorCoreService';
import { Timestamp } from 'firebase/firestore';
import { getStorage, ref, getDownloadURL } from 'firebase/storage';
import { app } from '$lib/firebase';
import type { PageServerLoad } from './$types';

function serializeFirestoreData(data: any): any {
  if (data === null || typeof data !== 'object') return data;
  if (data instanceof Timestamp) return data.toDate().toISOString();
  if (Array.isArray(data)) return data.map(serializeFirestoreData);
  if (data instanceof Date) return data.toISOString();

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    result[key] = serializeFirestoreData(value);
  }
  return result;
}

async function getPublicUrl(storagePath: string): Promise<string> {
  try {
    const storage = getStorage(app);
    const storageRef = ref(storage, storagePath);
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.error('Failed to get public URL:', err);
    return '';
  }
}

// Add the transformEventData function from the main events page
function transformEventData(eventData: any): any {
  if (!eventData) return null;

  const transformed = { ...eventData };
  
  // Ensure eventId exists
  if (!transformed.eventId && transformed.id) {
    transformed.eventId = transformed.id;
  }
  
  // Handle location data
  if (typeof transformed.location === 'string') {
    transformed.location = {
      name: transformed.locationName || transformed.location,
      address: transformed.location,
      coordinates: transformed.coordinates
    };
  } else if (transformed.location && typeof transformed.location === 'object') {
    // Ensure location has name
    if (!transformed.location.name && transformed.locationName) {
      transformed.location.name = transformed.locationName;
    }
  }
  
  // Handle pricing
  transformed.isFree = transformed.eventType === 'free' || transformed.price === 0;
  if (transformed.pricingTiers && Array.isArray(transformed.pricingTiers)) {
    transformed.ticketTiers = transformed.pricingTiers.map((tier: any) => ({
      name: tier.name,
      price: typeof tier.price === 'string' ? parseFloat(tier.price) : tier.price,
      type: tier.type,
      benefits: tier.benefits || []
    }));
  }
  
  // Handle speakers/performers
  if (transformed.speakers && Array.isArray(transformed.speakers)) {
    transformed.performers = transformed.speakers.map((speaker: any) => ({
      name: speaker.name,
      bio: speaker.bio,
      imageUrl: speaker.photo || speaker.imageUrl,
      role: speaker.role || 'Speaker',
      photoUrl: speaker.photo || speaker.imageUrl
    }));
  }
  
  // Handle program schedule
  if (transformed.programSchedule && Array.isArray(transformed.programSchedule)) {
    transformed.schedule = [{
      dayTitle: "Event Schedule",
      slots: transformed.programSchedule.map((item: any) => ({
        time: item.time,
        title: item.title,
        description: item.description || ''
      }))
    }];
  }
  
  // Handle image URLs
  if (transformed.imagePreview && !transformed.imageUrl) {
    transformed.imageUrl = transformed.imagePreview;
  }
  
  if (transformed.layoutImagePreview && !transformed.layoutUrl) {
    transformed.layoutUrl = transformed.layoutImagePreview;
  }
  
  if (transformed.venueMap && !transformed.venueMapUrl) {
    transformed.venueMapUrl = transformed.venueMap;
  }
  
  // Ensure socialMedia exists
  if (!transformed.socialMedia) {
    transformed.socialMedia = {};
  }
  
  return transformed;
}

export const load: PageServerLoad = async ({ params }) => {
  console.log('[SERVER] Loading event:', params.eventId);
  
  try {
    const event = await getEventById(params.eventId);
    console.log('[SERVER] Event found:', event ? 'Yes' : 'No');
    
    if (!event) {
      console.log('[SERVER] Event not found, throwing 404');
      throw error(404, 'Event not found');
    }

    // Transform the event data first
    const transformedEvent = transformEventData(event);
    
    console.log('[SERVER] Transformed event data structure:', {
      id: transformedEvent.eventId,
      title: transformedEvent.title,
      category: transformedEvent.category,
      hasSpeakers: !!(transformedEvent.performers?.length),
      hasProgram: !!(transformedEvent.schedule?.length)
    });

    // Get vendors
    const vendors = await vendorCoreService.getVendorsByEvent(params.eventId);
    const serializedVendors = vendors.map((vendor: any) => serializeFirestoreData(vendor));

    const enhancedEvent = {
      ...transformedEvent,
      vendors: serializedVendors.map((v: any) => ({
        id: v.vendorId || v.id,
        name: v.businessName || v.name,
        businessName: v.businessName || v.name,
        description: v.description,
        category: v.categories?.[0] || v.features?.[0] || 'Other',
        categories: v.categories || [],
        imageUrl: v.logoUrl || v.imageUrl,
        logoUrl: v.logoUrl || v.imageUrl,
        contactPhone: v.contactPhone || '',
        socialLinks: v.socialLinks || {}
      }))
    };

    return { 
      event: serializeFirestoreData(enhancedEvent),
      fullVendors: serializedVendors 
    };
  } catch (err) {
    console.error('[SERVER] Error loading event:', err);
    throw error(500, 'Failed to load event data');
  }
};