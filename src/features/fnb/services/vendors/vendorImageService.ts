import { uploadOptimizedImage } from '../shared/imageService';
import { VendorServiceError } from '../shared/errors';
import type { VendorFormData } from '$features/shared/types/vendor';
import { vendorCoreService } from './vendorCoreService';

const VENDOR_IMAGE_PREFIX = 'vendors';

/**
 * Uploads and optimizes vendor logo
 * @param file - Image file to upload
 * @returns Promise resolving to storage URL
 */
export const uploadVendorImage = async (file: File): Promise<string> => {
  try {
    return await uploadOptimizedImage(file, VENDOR_IMAGE_PREFIX);
  } catch (error) {
    throw new VendorServiceError(
      'Failed to upload vendor image',
      'IMAGE_UPLOAD_ERROR',
      error
    );
  }
};

/**
 * Handles complete vendor creation with image processing
 * @param formData - Vendor form data
 * @param eventId - ID of the event this vendor belongs to
 * @param userId - ID of the user creating this vendor
 * @param imageFile - Optional image file
 * @returns Promise resolving to new vendor ID
 */
export const registerVendor = async (
  formData: VendorFormData,
  eventId: string,
  userId: string,
  imageFile?: File
): Promise<string> => {
  try {
    let logoUrl = formData.logoUrl || '';
    
    if (imageFile) {
      logoUrl = await uploadVendorImage(imageFile);
    }

    return await vendorCoreService.createVendor(
      {
        ...formData,
        logoUrl: logoUrl
      },
      eventId,
      userId
    );
  } catch (error) {
    throw error; // Re-throw for the caller to handle
  }
};