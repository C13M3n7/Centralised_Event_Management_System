// src/features/events/types/card.ts
import type { AppEvent } from "$features/shared/types/event";

export type EventCardData = Pick<
  AppEvent,
  'id' | 'title' | 'startDate' | 'location' | 'imageUrl' | 'category' | 'shortDescription'
>;
