import { getPastEvents } from '$features/events/services/eventService';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  const pastEvents = await getPastEvents();
  return { pastEvents };
};