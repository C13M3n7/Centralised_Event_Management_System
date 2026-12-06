import type { LayoutServerLoad } from './$types';
import type { Vendor } from '$features/shared/types/vendor';

/**
 * Test Layout Server for Vendor Dashboard
 * This bypasses authentication and uses hardcoded vendor data for testing
 * Vendor ID: Ia61gVJMm9MWC7AJeUANqIwi4Os1
 */
export const load: LayoutServerLoad = async () => {
  // Hardcoded vendor data for testing
  const vendorData: Vendor = {
    id: 'Ia61gVJMm9MWC7AJeUANqIwi4Os1',
    userId: 'test-user-id',
    businessName: 'Test F&B Vendor',
    contactEmail: 'test@vendor.com',
    eventId: 'test-event-id',
    contactPhone: '+60123456789',
    categories: ['F&B', 'Food & Beverage'],
    features: ['Menu Management', 'Order Processing'],
    description: 'Test vendor for F&B menu integration testing',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'approved'
  };

  // Mock event data for testing
  const eventId = 'test-event-id';

  // Always return test data (bypassing authentication)
  return {
    vendorData,
    isAdmin: false,
    eventId,
    user: {
      uid: 'test-user-id',
      email: 'test@vendor.com'
    }
  };
};