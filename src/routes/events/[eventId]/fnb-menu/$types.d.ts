// src/routes/events/[eventId]/fnb-menu/$types.d.ts
import type { Event } from '$features/events/types/event';
import type { Vendor } from '$features/shared/types/vendor';

export interface PageData {
  event: Event;
  vendors: Vendor[];
}