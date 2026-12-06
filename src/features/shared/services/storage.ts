// src/features/shared/services/storage.ts
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';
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
 * Uploads a file to Firebase Storage
 * @param file The file to upload
 * @param path The storage path (e.g., 'events/images')
 * @returns Promise<string> Download URL
 */
export async function uploadFile(file: File, path: string): Promise<string> {
    // Validate file type - be more flexible with image types
    const validImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    const validPdfTypes = ['application/pdf'];
    const allValidTypes = [...validImageTypes, ...validPdfTypes];
    
    if (!allValidTypes.includes(file.type)) {
      throw new Error(`Invalid file type: ${file.type}. Allowed types: ${allValidTypes.join(', ')}`);
    }
  
    // Validate file size (10MB max)
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      throw new Error('File too large (max 10MB)');
    }
  
    try {
      const storageInstance = getStorageInstance();
      const fileExtension = file.name.split('.').pop();
      const filename = `${path}/${uuidv4()}.${fileExtension}`;
      const storageRef = ref(storageInstance, filename);
      
      // Upload file with metadata to help with CORS
      const metadata = {
        contentType: file.type,
        cacheControl: 'public,max-age=3600',
        customMetadata: {
          'uploaded-by': 'admin-dashboard',
          'upload-timestamp': new Date().toISOString()
        }
      };
      
      const uploadTask = await uploadBytes(storageRef, file, metadata);
      const downloadURL = await getDownloadURL(storageRef);
      
      console.log('File uploaded successfully:', filename);
      return downloadURL;
    } catch (error) {
      console.error('Upload error details:', error);
      
      // Check if it's a CORS error and provide helpful message
      if (error instanceof Error && error.message.includes('CORS')) {
        throw new Error('Upload failed due to CORS policy. Please check Firebase Storage configuration.');
      }
      
      // Check if it's a permissions error
      if (error instanceof Error && error.message.includes('permission')) {
        throw new Error('Upload failed due to insufficient permissions. Please check Firebase Storage rules.');
      }
      
      throw error;
    }
  }
  
/**
 * Deletes a file from Firebase Storage
 * @param url The file URL to delete
 * @throws {Error} If URL is invalid or deletion fails
 */
export async function deleteFile(url: string): Promise<void> {
  if (!url || typeof url !== 'string') {
    throw new Error('Invalid URL provided for file deletion');
  }

  try {
    // Handle both full URLs and storage paths
    let path: string;
    
    if (url.startsWith('gs://')) {
      // Already a storage path
      path = url.replace('gs://', '');
    } else if (url.includes('firebasestorage.googleapis.com')) {
      // Full download URL
      const baseUrlPattern = /https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/(.+?)(?:\?|$)/;
      const match = url.match(baseUrlPattern);
      
      if (!match || !match[1]) {
        throw new Error('Invalid Firebase Storage URL format');
      }
      
      path = decodeURIComponent(match[1]);
    } else {
      // Assume it's already a storage path
      path = url;
    }

    const storageInstance = getStorageInstance();
    const fileRef = ref(storageInstance, path);
    await deleteObject(fileRef);
  } catch (error) {
    console.error('Error deleting file:', error);
    throw new Error(`Failed to delete file: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Extracts the file path from a Firebase Storage URL
 */
export function getFilePathFromUrl(url: string): string {
  const baseUrl = 'https://firebasestorage.googleapis.com/v0/b/';
  const startIdx = url.indexOf(baseUrl) + baseUrl.length;
  const endIdx = url.indexOf('?');
  return url.substring(startIdx, endIdx).replace(/%2F/g, '/');
}