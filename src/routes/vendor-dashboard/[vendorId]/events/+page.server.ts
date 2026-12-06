// src/routes/vendor-dashboard/[vendorId]/events/+page.server.ts
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, parent }) => {
  try {
    // Get vendor data from parent layout instead of re-fetching
    const { vendorData, isAdmin, eventId, user } = await parent();
    
    // Simply return the data from parent - no additional verification needed
    // since the parent layout already handles vendor verification
    return {
      vendorData,
      isAdmin,
      eventId,
      user
    };
  } catch (error) {
    console.error('Vendor events page error:', error);
    throw redirect(303, '/auth/login?error=verification_failed');
  }
};