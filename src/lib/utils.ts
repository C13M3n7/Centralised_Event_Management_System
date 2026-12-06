// src\lib\utils.ts

export function assertDefined<T>(value: T | undefined, message: string): asserts value is T {
    if (value === undefined) {
      throw new Error(message);
    }
  }

/**
 * Get Firebase Storage instance with SSR safety and error handling
 * @returns Promise<FirebaseStorage> - The storage instance
 * @throws Error if storage cannot be initialized
 */
export async function getStorageInstance(): Promise<import('firebase/storage').FirebaseStorage> {
  // Ensure we're in browser environment
  if (typeof window === "undefined") {
    throw new Error('Storage is only available in browser environment');
  }
  
  try {
    // First, try to use the pre-initialized storage from firebase.ts
    const firebaseModule = await import('$lib/firebase');
    
    if (firebaseModule.storage && firebaseModule.storage !== null) {
      console.log('✅ Using pre-initialized storage instance from firebase.ts');
      // Safe to assert non-null since we just checked it
      return firebaseModule.storage as import('firebase/storage').FirebaseStorage;
    }
    
    console.log('[Storage] Pre-initialized storage not available, creating new instance...');
    
    // Import Firebase modules
    const { getStorage } = await import('firebase/storage');
    const { initializeApp, getApps, getApp } = await import('firebase/app');
    
    // Get Firebase app - it should already be initialized
    const apps = getApps();
    if (apps.length === 0) {
      throw new Error('Firebase app not initialized');
    }
    
    const firebaseApp = apps[0]; // Use the first (and should be only) app
    
    console.log('[Storage] Attempting to create storage instance...');
    console.log('[Storage] App name:', firebaseApp.name);
    console.log('[Storage] Storage bucket:', firebaseApp.options.storageBucket);
    
    // Try without explicit bucket first
    try {
      const storageInstance = getStorage(firebaseApp);
      console.log('✅ Storage instance created successfully');
      return storageInstance;
    } catch (error: any) {
      console.log('[Storage] Default initialization failed:', error.message);
      
      // Try with explicit bucket URL
      const bucketUrl = `gs://${firebaseApp.options.storageBucket}`;
      console.log('[Storage] Trying with explicit bucket:', bucketUrl);
      const storageInstance = getStorage(firebaseApp, bucketUrl);
      console.log('✅ Storage instance created with explicit bucket');
      return storageInstance;
    }
    
  } catch (error) {
    console.error('❌ Failed to get storage instance:', error);
    
    // Provide a more helpful error message
    let errorMessage = 'Firebase Storage service is not available';
    if (error instanceof Error) {
      if (error.message.includes('Service storage is not available')) {
        errorMessage = 'Firebase Storage API is not enabled. Please enable it in Google Cloud Console:\n1. Go to https://console.cloud.google.com/apis/library/storage-api.googleapis.com\n2. Select your project "event-management-e606a"\n3. Click "Enable"';
      } else {
        errorMessage = `Storage initialization failed: ${error.message}`;
      }
    }
    
    throw new Error(errorMessage);
  }
}

/**
 * Upload a file to Firebase Storage
 * @param file - The file to upload
 * @param path - The storage path (folder/filename)
 * @returns Promise<string> - The download URL of the uploaded file
 */
export async function uploadFileToStorage(file: File, path: string): Promise<string> {
  try {
    console.log(`[uploadFileToStorage] Attempting to upload file to: ${path}`);
    
    // Get storage instance with our robust error handling
    const storageInstance = await getStorageInstance();
    
    // Import Firebase Storage functions
    const { ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
    
    // Create a reference to the file
    const fileRef = ref(storageInstance, path);
    
    // Upload the file
    console.log(`[uploadFileToStorage] Starting upload...`);
    const snapshot = await uploadBytes(fileRef, file);
    
    // Get the download URL
    const downloadURL = await getDownloadURL(snapshot.ref);
    console.log(`[uploadFileToStorage] Successfully uploaded file to: ${path}`, downloadURL);
    
    return downloadURL;
  } catch (error) {
    console.error(`[uploadFileToStorage] Failed to upload file to: ${path}`, error);
    
    // Re-throw with a more user-friendly error message
    if (error instanceof Error) {
      if (error.message.includes('Firebase Storage service is currently unavailable')) {
        throw new Error('Upload service is temporarily unavailable. Please check your internet connection and try again.');
      } else if (error.message.includes('Storage is only available in browser')) {
        throw new Error('File upload is not available in this environment.');
      } else if (error.message.includes('Storage service is not available')) {
        throw new Error('Upload service is currently unavailable. Please refresh the page and try again.');
      }
    }
    
    throw error;
  }
}

/**
 * Process form data and upload any File objects to Firebase Storage
 * @param formData - The form data object that may contain File objects
 * @param basePath - The base storage path for uploads (e.g., 'vendor-documents/vendorId')
 * @returns Promise<object> - The processed form data with file URLs
 */
export async function processFormDataFiles(formData: any, basePath: string): Promise<any> {
  const processedData = { ...formData };
  
  for (const [key, value] of Object.entries(formData)) {
    if (value instanceof File) {
      console.log(`[processFormDataFiles] Processing file field: ${key}`);
      // Create a unique filename
      const timestamp = Date.now();
      const fileExtension = value.name.split('.').pop();
      const filename = `${key.replace(/\s+/g, '_')}_${timestamp}.${fileExtension}`;
      const filePath = `${basePath}/${filename}`;
      
      try {
        // Upload the file and get the download URL
        const downloadURL = await uploadFileToStorage(value, filePath);
        processedData[key] = downloadURL;
        console.log(`[processFormDataFiles] Successfully processed file: ${key} -> ${downloadURL}`);
      } catch (error) {
        console.error(`[processFormDataFiles] Failed to process file: ${key}`, error);
        // You might want to handle this differently based on your requirements
        // For now, we'll set it to null to indicate the upload failed
        processedData[key] = null;
      }
    } else if (Array.isArray(value)) {
      // Handle arrays that might contain files
      const processedArray = [];
      for (let i = 0; i < value.length; i++) {
        const item = value[i];
        if (item instanceof File) {
          console.log(`[processFormDataFiles] Processing file in array field: ${key}[${i}]`);
          const timestamp = Date.now();
          const fileExtension = item.name.split('.').pop();
          const filename = `${key.replace(/\s+/g, '_')}_${i}_${timestamp}.${fileExtension}`;
          const filePath = `${basePath}/${filename}`;
          
          try {
            const downloadURL = await uploadFileToStorage(item, filePath);
            processedArray.push(downloadURL);
          } catch (error) {
            console.error(`[processFormDataFiles] Failed to process file in array: ${key}[${i}]`, error);
            processedArray.push(null);
          }
        } else {
          processedArray.push(item);
        }
      }
      processedData[key] = processedArray;
    }
  }
  
  return processedData;
}

/**
 * Upload QR code to Firebase Storage using Cloud Function (server-side)
 * Client-side storage is not available, so we use a Cloud Function
 * @param qrDataUrl - The data URL of the QR code image
 * @param paymentId - The payment ID to use for the filename
 * @returns Promise<string> - The download URL of the uploaded image
 */
export async function uploadTicketQRToStorage(qrDataUrl: string, paymentId: string): Promise<string> {
  try {
    const storage = await getStorageInstance();
    
    // Import Firebase Storage functions
    const { ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
    
    // Create a reference to the QR code image
    const qrRef = ref(storage, `qr-codes/ticket-${paymentId}-${Date.now()}.png`);
    // Get the current user's auth token
    const { auth } = await import('$lib/firebase');
    const user = auth.currentUser;
    
    if (!user) {
      console.warn('[uploadTicketQRToStorage] No authenticated user, falling back to base64');
      return qrDataUrl;
    }
    
    // Get the ID token
    const idToken = await user.getIdToken();
    
    // Call Cloud Function directly via HTTP with auth token
    const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadQRToStorage';
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        data: {
          qrDataUrl,
          paymentId
        }
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    const data = result.result as { success: boolean; url: string };
    
    if (data && data.success && data.url) {
      console.log('[uploadTicketQRToStorage] Successfully uploaded QR code via Cloud Function:', data.url);
      return data.url;
    } else {
      throw new Error('Cloud Function returned unexpected response');
    }
  } catch (error) {
    console.error('[uploadTicketQRToStorage] Failed to upload QR code:', error);
    // Fallback: return the original data URL if storage upload fails
    return qrDataUrl;
  }
}

/**
 * Upload vendor documents to Firebase Storage using Cloud Function (server-side)
 * Client-side storage is not reliable, so we use a Cloud Function
 * @param files - Array of file objects with dataUrl, fileName, and fieldName
 * @param vendorId - The vendor ID
 * @param eventId - The event ID
 * @returns Promise<object> - The upload results
 */
export async function uploadVendorDocuments(files: Array<{dataUrl: string, fileName: string, fieldName: string}>, vendorId: string, eventId: string): Promise<any> {
  try {
    // Get the current user's auth token
    const { auth } = await import('$lib/firebase');
    const user = auth.currentUser;
    
    if (!user) {
      console.warn('[uploadVendorDocuments] No authenticated user');
      throw new Error('User must be authenticated to upload documents');
    }
    
    // Get the ID token
    const idToken = await user.getIdToken();
    
    // Call Cloud Function directly via HTTP with auth token
    const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadVendorDocuments';
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        data: {
          files,
          vendorId,
          eventId
        }
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    
    if (result.error) {
      throw new Error(result.error.message);
    }
    
    console.log('[uploadVendorDocuments] Successfully uploaded documents via Cloud Function:', result.result);
    return result.result;
    
  } catch (error) {
    console.error('[uploadVendorDocuments] Failed to upload documents:', error);
    throw error;
  }
}

/**
 * Process form data files using Cloud Function for vendor documents
 * Converts file objects to upload format and uploads via server
 * @param formData - The form data containing file objects  
 * @param vendorId - The vendor ID
 * @param eventId - The event ID
 * @returns Promise<any> - Processed form data with file URLs
 */
export async function processFormDataFilesViaCloudFunction(formData: any, vendorId: string, eventId: string): Promise<any> {
  const processedData = { ...formData };
  const filesToUpload: Array<{dataUrl: string, fileName: string, fieldName: string}> = [];
  
  // First pass: collect all files that need uploading
  for (const [key, value] of Object.entries(formData)) {
    if (value && typeof value === 'object') {
      // Handle File objects 
      if (value instanceof File || (typeof value === 'object' && 'name' in value && 'type' in value)) {
        console.log(`[processFormDataFilesViaCloudFunction] Found file field: ${key}`);
        const file = value as File;
        
        // Convert File to data URL
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        
        filesToUpload.push({
          dataUrl: dataUrl,
          fileName: file.name,
          fieldName: key
        });
        
        // Remove file object from processed data temporarily
        delete processedData[key];
      }
      // Handle arrays that might contain files
      else if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
          const item = value[i];
          if (item instanceof File || (typeof item === 'object' && 'name' in item && 'type' in item)) {
            console.log(`[processFormDataFilesViaCloudFunction] Found file in array field: ${key}[${i}]`);
            const file = item as File;
            
            // Convert File to data URL
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(file);
            });
            
            filesToUpload.push({
              dataUrl: dataUrl,
              fileName: file.name,
              fieldName: `${key}_${i}`
            });
          }
        }
        // Remove file objects from array, keep other items
        processedData[key] = value.filter(item => !(item instanceof File || (typeof item === 'object' && 'name' in item && 'type' in item)));
      }
    }
  }
  
  // Upload all files if any were found
  if (filesToUpload.length > 0) {
    console.log(`[processFormDataFilesViaCloudFunction] Uploading ${filesToUpload.length} files via Cloud Function`);
    
    const uploadResult = await uploadVendorDocuments(filesToUpload, vendorId, eventId);
    
    // Update processed data with file URLs
    if (uploadResult && uploadResult.results) {
      for (const result of uploadResult.results) {
        if (result.success && result.url) {
          // Handle array fields
          if (result.fieldName.includes('_') && /\d+$/.test(result.fieldName)) {
            const [fieldName, indexStr] = result.fieldName.split('_');
            const index = parseInt(indexStr);
            if (!processedData[fieldName]) {
              processedData[fieldName] = [];
            }
            processedData[fieldName][index] = result.url;
          } else {
            // Handle single fields
            processedData[result.fieldName] = result.url;
          }
          
          console.log(`[processFormDataFilesViaCloudFunction] Successfully processed file: ${result.fieldName} -> ${result.url}`);
        } else {
          console.warn(`[processFormDataFilesViaCloudFunction] Failed to upload file: ${result.fieldName}`, result.error);
        }
      }
    }
  }
  
  return processedData;
}

/**
 * Upload vendor logo to Firebase Storage using Cloud Function (server-side)
 * Client-side storage is not reliable, so we use a Cloud Function
 * @param file - The File object to upload
 * @param vendorId - The vendor ID
 * @returns Promise<string> - The download URL of the uploaded logo
 */
export async function uploadVendorLogoViaCloudFunction(file: File, vendorId: string): Promise<string> {
  try {
    // Get the current user's auth token
    const { auth } = await import('$lib/firebase');
    const user = auth.currentUser;
    
    if (!user) {
      console.warn('[uploadVendorLogoViaCloudFunction] No authenticated user');
      throw new Error('User must be authenticated to upload logo');
    }
    
    // Convert File to data URL
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    
    // Get the ID token
    const idToken = await user.getIdToken();
    
    // Call Cloud Function directly via HTTP with auth token
    const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadVendorLogo';
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        data: {
          dataUrl,
          fileName: file.name,
          vendorId
        }
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    
    if (result.error) {
      throw new Error(result.error.message);
    }
    
    console.log('[uploadVendorLogoViaCloudFunction] Successfully uploaded logo via Cloud Function:', result.result);
    return result.result.url;
    
  } catch (error) {
    console.error('[uploadVendorLogoViaCloudFunction] Failed to upload logo:', error);
    throw error;
  }
}