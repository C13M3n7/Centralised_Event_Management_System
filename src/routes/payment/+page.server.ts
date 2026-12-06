import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { vendorCoreService } from '$features/fnb/services/vendors/vendorCoreService';
import { Timestamp } from 'firebase/firestore';

function serializeVendorData(data: any): any {
  if (data === null || typeof data !== 'object') {
    return data;
  }

  if (data instanceof Timestamp) {
    return data.toDate().toISOString();
  }

  if (Array.isArray(data)) {
    return data.map(serializeVendorData);
  }

  if (data instanceof Date) {
    return data.toISOString();
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    result[key] = serializeVendorData(value);
  }
  return result;
}


export const load: PageServerLoad = async ({ url }) => {
  const vendorId = url.searchParams.get('vendorId');
  
  if (!vendorId) {
    return {};
  }

  // You may need to obtain eventId from the URL or another source
  const eventId = url.searchParams.get('eventId');
  if (!eventId) {
    return {};
  }

  try {
    const vendor = await vendorCoreService._getVendorDoc(eventId, vendorId);
    return {
      vendor: serializeVendorData(vendor)
    };
  } catch (err) {
    console.error('Error loading vendor:', err);
    return {};
  }
};