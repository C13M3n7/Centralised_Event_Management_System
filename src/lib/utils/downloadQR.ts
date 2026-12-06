/**
 * Utility functions for downloading QR codes from Firebase Storage
 * Uses Cloud Functions to bypass CORS restrictions in production
 */

const CLOUD_FUNCTION_URL = 'https://us-central1-event-management-e606a.cloudfunctions.net/downloadTableQR';

/**
 * Extract the file name from a Firebase Storage URL
 * @param url - The full Firebase Storage URL
 * @returns The file name or null if not found
 */
export function extractFileNameFromUrl(url: string): string | null {
  try {
    // Match pattern: table_qr%2F{fileName}
    const match = url.match(/table_qr%2F([^?]+)/);
    if (match) {
      return decodeURIComponent(match[1]);
    }
    return null;
  } catch (error) {
    console.error('Error extracting fileName:', error);
    return null;
  }
}

/**
 * Download a single QR code file using Cloud Function
 * @param qrDataUrl - The Firebase Storage URL of the QR code
 * @param tableId - The table ID for naming the download
 * @returns Promise<boolean> - Success status
 */
export async function downloadTableQR(qrDataUrl: string, tableId: string): Promise<boolean> {
  try {
    const fileName = extractFileNameFromUrl(qrDataUrl);
    if (!fileName) {
      throw new Error('Invalid QR URL format');
    }

    // Call Cloud Function to download the file
    const response = await fetch(
      `${CLOUD_FUNCTION_URL}?fileName=${encodeURIComponent(fileName)}`
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || 'Failed to download QR code');
    }

    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);

    const downloadLink = document.createElement('a');
    downloadLink.download = fileName;
    downloadLink.href = blobUrl;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);

    // Clean up the blob URL
    setTimeout(() => URL.revokeObjectURL(blobUrl), 100);

    return true;
  } catch (error) {
    console.error('Download error:', error);
    return false;
  }
}

/**
 * Download QR code as blob (useful for zipping)
 * @param qrDataUrl - The Firebase Storage URL of the QR code
 * @returns Promise<{blob: Blob, fileName: string} | null>
 */
export async function downloadTableQRAsBlob(qrDataUrl: string): Promise<{blob: Blob, fileName: string} | null> {
  try {
    const fileName = extractFileNameFromUrl(qrDataUrl);
    if (!fileName) {
      throw new Error('Invalid QR URL format');
    }

    // Call Cloud Function to download the file
    const response = await fetch(
      `${CLOUD_FUNCTION_URL}?fileName=${encodeURIComponent(fileName)}`
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || 'Failed to download QR code');
    }

    const blob = await response.blob();
    return { blob, fileName };
  } catch (error) {
    console.error('Download blob error:', error);
    return null;
  }
}
