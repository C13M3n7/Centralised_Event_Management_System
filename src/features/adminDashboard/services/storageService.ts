import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid'; // For generating unique filenames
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

export async function uploadImage(file: File, folder: string = 'events/banners'): Promise<string> {
  try {
    const storageInstance = getStorageInstance();
    // Generate a unique filename with original extension
    const fileExtension = file.name.split('.').pop();
    const fileName = `${uuidv4()}.${fileExtension}`;
    
    // Create storage reference
    const storageRef = ref(storageInstance, `${folder}/${fileName}`);
    
    // Upload file
    const snapshot = await uploadBytes(storageRef, file);
    
    // Get download URL
    const downloadURL = await getDownloadURL(snapshot.ref);
    
    return downloadURL;
  } catch (error) {
    console.error('Error uploading image:', error);
    throw error;
  }
}