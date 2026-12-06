import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const { vendorData, isAdmin, eventId } = await parent();

  // Debug log
  console.log('DEBUG: +page.server.ts eventId:', eventId, 'vendorId:', vendorData?.id);

  return {
    vendorData,
    isAdmin,
    eventId
  };
};