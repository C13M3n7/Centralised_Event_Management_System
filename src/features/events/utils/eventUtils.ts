import type { AppEvent } from "$features/shared/types/event";
import { formatDate } from '../services/eventService';

export function eventToCard(event: AppEvent) {
  return {
    id: event.id,
    title: event.title,
    date: formatDate(event.startDate),
    location: typeof event.location === 'string'
      ? event.location
      : event.location ?? 'Location not available',
    locationName: event.locationName ?? '', // <-- Added locationName
    image: event.imageUrl,
    description: event.shortDescription || event.description?.slice(0, 100) + '...' || '',
    category: event.category,
    price: event.price ?? 0,
    isFree: event.eventType === 'free' || (event.price !== undefined && event.price === 0),
  };
}