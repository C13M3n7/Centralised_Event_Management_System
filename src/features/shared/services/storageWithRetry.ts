// Alternative upload service for development
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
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

export async function uploadFileWithRetry(file: File, path: string, maxRetries = 3): Promise<string> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            console.log(`Upload attempt ${attempt} for file: ${file.name}`);
            
            const storageInstance = getStorageInstance();
            const fileExtension = file.name.split('.').pop();
            const filename = `${path}/${uuidv4()}.${fileExtension}`;
            const storageRef = ref(storageInstance, filename);
            
            // Try upload with minimal metadata first
            const snapshot = await uploadBytes(storageRef, file, {
                contentType: file.type
            });
            
            const downloadURL = await getDownloadURL(snapshot.ref);
            console.log(`✅ Upload successful on attempt ${attempt}:`, downloadURL);
            
            return downloadURL;
        } catch (error) {
            console.error(`❌ Upload attempt ${attempt} failed:`, error);
            lastError = error as Error;
            
            // Wait before retry (exponential backoff)
            if (attempt < maxRetries) {
                const delay = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
                console.log(`⏳ Waiting ${delay}ms before retry...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
    
    throw new Error(`Upload failed after ${maxRetries} attempts. Last error: ${lastError?.message}`);
}

export async function uploadWithFallback(file: File, path: string): Promise<string> {
    // Validate file first
    const validImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    const validPdfTypes = ['application/pdf'];
    const allValidTypes = [...validImageTypes, ...validPdfTypes];
    
    if (!allValidTypes.includes(file.type)) {
        throw new Error(`Invalid file type: ${file.type}. Allowed types: ${allValidTypes.join(', ')}`);
    }
    
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
        throw new Error('File too large (max 10MB)');
    }
    
    try {
        // Try standard upload first
        return await uploadFileWithRetry(file, path);
    } catch (error) {
        console.error('Standard upload failed, trying fallback...', error);
        
        // If CORS error, suggest manual configuration
        if (error instanceof Error && error.message.toLowerCase().includes('cors')) {
            throw new Error('CORS error detected. Please configure Firebase Storage CORS settings in Google Cloud Console.');
        }
        
        throw error;
    }
}