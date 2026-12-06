import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import imageCompression from 'browser-image-compression';
import { ImageServiceError } from './errors';
import { app } from '$lib/firebase';

// Lazy initialization of storage to avoid SSR issues
let storage: ReturnType<typeof getStorage> | null = null;

function getStorageInstance() {
  if (!storage && typeof window !== 'undefined') {
    storage = getStorage(app);
  }
  if (!storage) {
    throw new Error('Firebase Storage is not available. Make sure you are running in a browser environment.');
  }
  return storage;
}

/**
 * Gets a URL for an image from storage path or URL
 * @param imagePath - Storage path or existing URL
 * @param fallbackImage - Fallback image path
 * @returns Promise resolving to image URL
 */
export async function getImageUrl(
  imagePath: string, 
  fallbackImage: string = '/images/fallback-image.png'
): Promise<string> {
  try {
    if (!imagePath) return fallbackImage;
    if (imagePath.startsWith('http')) return imagePath;
    const storageInstance = getStorageInstance();
    return await getDownloadURL(ref(storageInstance, imagePath));
  } catch (error) {
    console.error('Error getting image URL:', error);
    return fallbackImage;
  }
}

/**
 * Validates storage path format
 * @param path - Path to validate
 * @param prefix - Required path prefix
 * @throws ImageServiceError if invalid
 */
export function validateStoragePath(path: string, prefix: string): void {
  if (!path.startsWith(`${prefix}/`)) {
    throw new ImageServiceError(
      `Storage path must start with '${prefix}/'`,
      'INVALID_STORAGE_PATH'
    );
  }
}

/**
 * Uploads optimized image to storage
 * @param file - Image file to upload
 * @param pathPrefix - Storage path prefix
 * @param maxSizeMB - Max file size in MB
 * @returns Promise resolving to download URL
 */
export async function uploadOptimizedImage(
  file: File,
  pathPrefix: string,
  maxSizeMB: number = 1
): Promise<string> {
  try {
    // Compression options
    const options = {
      maxSizeMB,
      maxWidthOrHeight: 1920,
      useWebWorker: true
    };
    
    // Compress image
    const compressedFile = await imageCompression(file, options);
    
    // Generate unique path
    const storagePath = `${pathPrefix}/${Date.now()}-${file.name}`;
    validateStoragePath(storagePath, pathPrefix);
    
    // Upload to storage
    const storageInstance = getStorageInstance();
    const storageRef = ref(storageInstance, storagePath);
    await uploadBytes(storageRef, compressedFile, {
      cacheControl: 'public, max-age=31536000'
    });
    
    return await getDownloadURL(storageRef);
  } catch (error) {
    console.error('Image upload error:', error);
    throw new ImageServiceError(
      'Failed to upload image',
      'IMAGE_UPLOAD_ERROR',
      error
    );
  }
}