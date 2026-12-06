// Smart upload manager that handles CORS issues gracefully
import { uploadFile } from './storage';
import { uploadFileWithDevWorkaround } from './devWorkaround';

export interface UploadOptions {
  timeout?: number;
  fallbackToDev?: boolean;
}

export async function smartUpload(
  file: File, 
  path: string, 
  options: UploadOptions = {}
): Promise<string> {
  const { timeout = 5000, fallbackToDev = true } = options;
  const isDevelopment = typeof window !== 'undefined' && window.location.hostname === 'localhost';
  
  console.log('🎯 Smart Upload: Starting upload...', {
    fileName: file.name,
    fileType: file.type,
    fileSize: file.size,
    path,
    isDevelopment,
    fallbackToDev,
    timeout
  });
  
  // In development, prioritize the development workaround for speed
  if (isDevelopment && fallbackToDev) {
    try {
      console.log('🚀 Smart upload: Attempting Firebase Storage upload...');
      
      // Create a timeout promise
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Upload timeout - likely CORS issue')), timeout);
      });
      
      // Race between upload and timeout
      const uploadPromise = uploadFile(file, path);
      const url = await Promise.race([uploadPromise, timeoutPromise]);
      
      console.log('✅ Firebase Storage upload successful');
      return url;
      
    } catch (error) {
      console.log('❌ Firebase Storage upload failed, analyzing error...', error);
      
      // Check for CORS-related errors
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isCorsRelated = 
        errorMessage.toLowerCase().includes('cors') ||
        errorMessage.includes('access control') ||
        errorMessage.includes('timeout') ||
        errorMessage.includes('XMLHttpRequest') ||
        errorMessage.includes('ERR_FAILED') ||
        errorMessage.includes('Network Error') ||
        errorMessage.includes('Failed to fetch');
      
      console.log('🔍 Error analysis:', {
        errorMessage,
        isCorsRelated,
        errorType: typeof error,
        errorName: error instanceof Error ? error.name : 'Unknown'
      });
      
      if (isCorsRelated) {
        console.log('🔧 Using development workaround due to CORS/network issue');
        return await uploadFileWithDevWorkaround(file, path);
      } else {
        // Re-throw other errors
        console.log('❌ Non-CORS error, re-throwing:', error);
        throw error;
      }
    }
  } else {
    // Production or no fallback - use regular upload
    return await uploadFile(file, path);
  }
}