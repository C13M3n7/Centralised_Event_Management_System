import { auth } from '$lib/firebase';

/**
 * Upload menu item image using Firebase Cloud Function (HTTP)
 * @param imageData - Base64 encoded image data (data:image/jpeg;base64,...)
 * @param vendorId - Vendor ID
 * @param eventId - Event ID
 * @param itemId - Optional menu item ID (for existing items)
 * @returns Promise with image URL
 */
export async function uploadMenuImage(
  imageData: string,
  vendorId: string,
  eventId: string,
  itemId?: string
): Promise<string> {
  try {
    console.log('[uploadMenuImage] Starting upload', { vendorId, eventId, itemId });
    
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }

    // Get the auth token
    const token = await user.getIdToken();
    
    const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadMenuImage';
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        data: {
          imageData,
          vendorId,
          eventId,
          itemId
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[uploadMenuImage] HTTP error:', response.status, errorText);
      throw new Error(`Upload failed: ${response.status} ${errorText}`);
    }

    const result = await response.json();
    console.log('[uploadMenuImage] Upload successful:', result);

    if (!result.result?.success || !result.result?.imageUrl) {
      throw new Error('Upload failed: No URL returned');
    }

    return result.result.imageUrl;
  } catch (error: any) {
    console.error('[uploadMenuImage] Upload failed:', error);
    
    // Handle specific error messages
    if (error.message?.includes('unauthenticated')) {
      throw new Error('You must be logged in to upload images');
    } else if (error.message?.includes('permission-denied')) {
      throw new Error('You do not have permission to upload images for this vendor');
    } else if (error.message?.includes('invalid-argument')) {
      throw new Error(error.message || 'Invalid image data');
    }
    
    throw new Error(error.message || 'Failed to upload menu image');
  }
}

/**
 * Validate image file before upload
 * @param file - File object
 * @returns Error message if invalid, null if valid
 */
export function validateMenuImage(file: File): string | null {
  // Check file type
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    return 'Please upload a valid image file (JPEG, PNG, or WebP)';
  }

  // Check file size (5MB limit)
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    return 'Image size must be less than 5MB';
  }

  return null;
}

/**
 * Convert File to base64 data URL
 * @param file - File object
 * @returns Promise with base64 data URL
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = () => {
      resolve(reader.result as string);
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsDataURL(file);
  });
}
