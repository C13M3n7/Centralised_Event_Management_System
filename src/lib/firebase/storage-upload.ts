// src/lib/firebase/storage-upload.ts
import { auth } from '$lib/firebase';

/**
 * Upload user profile image via Firebase Function (HTTP)
 * @param dataUrl - Base64 data URL of the image
 * @param fileName - Original file name
 * @returns Promise with the uploaded image URL
 */
export async function uploadUserProfileImage(dataUrl: string, fileName: string): Promise<string> {
  try {
    console.log('[uploadUserProfileImage] Starting upload', { fileName });
    
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }

    // Get the auth token
    const token = await user.getIdToken();
    
    const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadUserProfileImage';
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        data: {
          dataUrl,
          fileName
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[uploadUserProfileImage] HTTP error:', response.status, errorText);
      throw new Error(`Upload failed: ${response.status} ${errorText}`);
    }

    const result = await response.json();
    console.log('[uploadUserProfileImage] Upload successful:', result);

    if (!result.result?.success || !result.result?.url) {
      throw new Error('Upload failed: No URL returned');
    }

    return result.result.url;
  } catch (error) {
    console.error('[uploadUserProfileImage] Upload failed:', error);
    throw error;
  }
}

/**
 * Upload vendor logo via Firebase Function (HTTP)
 * @param dataUrl - Base64 data URL of the image
 * @param fileName - Original file name
 * @param vendorId - Vendor ID
 * @returns Promise with the uploaded logo URL
 */
export async function uploadVendorLogo(dataUrl: string, fileName: string, vendorId: string): Promise<string> {
  try {
    console.log('[uploadVendorLogo] Starting upload', { fileName, vendorId });
    
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }

    // Get the auth token
    const token = await user.getIdToken();
    
    const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadVendorLogo';
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        data: {
          dataUrl,
          fileName,
          vendorId
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[uploadVendorLogo] HTTP error:', response.status, errorText);
      throw new Error(`Upload failed: ${response.status} ${errorText}`);
    }

    const result = await response.json();
    console.log('[uploadVendorLogo] Upload successful:', result);

    if (!result.result?.success || !result.result?.url) {
      throw new Error('Upload failed: No URL returned');
    }

    return result.result.url;
  } catch (error) {
    console.error('[uploadVendorLogo] Upload failed:', error);
    throw error;
  }
}

/**
 * Convert File to base64 data URL
 * @param file - File object to convert
 * @returns Promise with base64 data URL
 */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      if (e.target?.result) {
        resolve(e.target.result as string);
      } else {
        reject(new Error('Failed to read file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
