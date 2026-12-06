// Temporary CORS workaround for development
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

export async function uploadFileWithDevWorkaround(file: File, path: string): Promise<string> {
    console.log('🔧 Dev Workaround: Starting file upload...', {
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        path
    });
    
    // Validate file first
    const validImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    const validPdfTypes = ['application/pdf'];
    const allValidTypes = [...validImageTypes, ...validPdfTypes];
    
    console.log('🔍 Dev Workaround: Validating file type...', {
        fileType: file.type,
        isValid: allValidTypes.includes(file.type),
        validTypes: allValidTypes
    });
    
    if (!allValidTypes.includes(file.type)) {
        console.log('❌ Dev Workaround: Invalid file type');
        throw new Error(`Invalid file type: ${file.type}. Allowed types: ${allValidTypes.join(', ')}`);
    }
    
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
        throw new Error('File too large (max 10MB)');
    }
    
    try {
        console.log('📄 Dev Workaround: Converting file to base64...');
        // Convert file to base64 and store as a data URL temporarily
        const base64 = await fileToBase64(file);
        
        console.log('✅ Dev Workaround: Base64 conversion successful', {
            base64Length: base64.length,
            base64Preview: base64.substring(0, 50) + '...'
        });
        
        // For development, we'll return a mock URL that can be used
        // This won't actually store the file but allows the UI to work
        const mockUrl = `data:${file.type};base64,${base64.split(',')[1]}`;
        
        console.log('✅ Dev Workaround: Data URL created successfully');
        console.log('⚠️ Development workaround: File converted to data URL');
        console.log('🚨 Remember to configure CORS for production uploads!');
        
        return mockUrl;
    } catch (error) {
        console.error('❌ Dev Workaround: Failed:', error);
        throw new Error('File upload failed. Please configure Firebase Storage CORS.');
    }
}

function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
}