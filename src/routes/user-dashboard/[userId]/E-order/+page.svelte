<svelte:head>
  <title>City Services - E-Order</title>
</svelte:head>

<script lang="ts">
// filepath: c:\Users\ASUS\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\routes\user-dashboard\[userId]\E-order\+page.svelte
import { onMount, onDestroy } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/stores';
import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';

// Type definitions for QR Scanner
interface QrScannerType {
  new (videoElement: HTMLVideoElement, onScan: (result: any) => void, options?: any): {
    start: () => Promise<void>;
    stop: () => void;
    destroy: () => void;
  };
  scanImage: (file: File, options?: any) => Promise<any>;
}

let QrScanner: QrScannerType | null = null; // Will be dynamically loaded

let hasCamera = false;
let scanner: any = null;
let isScanning = false;
let cameraPermissionRequested = false;
let isMobile = false;
let showManualEntry = false;
let tableCode = '';
let isButtonPressed = false;
let videoElement: HTMLVideoElement | null = null;
let fileInput: HTMLInputElement | null = null;
let isBackButtonLoading = false;
let isManualEntryBackLoading = false;
let isSubmitManualEntryLoading = false;
let isCameraButtonLoading = false;
let isEnterManuallyLoading = false;
let isManualEntryFromScanLoading = false;
let isGalleryScanLoading = false;
let isStopScanningLoading = false;
let errorMessage = '';
let isProcessingQR = false; // Loading state for QR processing
let userId = ''; // Store userId for navigation

// Extract userId from URL
$: {
  if ($page.url.pathname.startsWith('/user-dashboard/')) {
    const pathParts = $page.url.pathname.split('/');
    if (pathParts.length > 2) {
      userId = pathParts[2];
      console.log('[E-Order] Extracted userId:', userId);
    }
  }
}

// Validate QR code URL and extract tableCode
function validateAndExtractTableCode(qrData: string): { success: boolean, tableCode?: string, message?: string } {
  console.log('validateAndExtractTableCode called with:', qrData);
  try {
    if (!qrData.startsWith('http')) {
      console.log('Scanned code is not a valid URL:', qrData);
      return {
        success: false,
        message: `The scanned code doesn't appear to be a valid URL. Scanned content: "${qrData}"`
      };
    }

    let url: URL;
    try {
      url = new URL(qrData);
    } catch (e) {
      console.log('Invalid URL format:', qrData);
      return {
        success: false,
        message: `Invalid URL format in QR code. Scanned content: "${qrData}"`
      };
    }

    const validDomains = ['grand-pastelito-cf8a63.netlify.app', 'qrcodes.pro', 'fnb-redirect.com', window.location.hostname];
    if (!validDomains.includes(url.hostname)) {
      console.log('Unrecognized domain:', url.hostname);
      return {
        success: false,
        message: `Unrecognized domain in QR code. Expected one of: ${validDomains.join(', ')}. Found: "${url.hostname}"`
      };
    }

    const pathParts = url.pathname.split('/').filter(part => part.length > 0);

    if (pathParts[0] === 'events' && pathParts.length >= 3 && pathParts[2] === 'fnb-menu') {
      const tableCode = url.searchParams.get('tableCode');
      console.log('Extracted tableCode:', tableCode);
      if (tableCode && tableCode.length === 6 && /^[A-Z0-9]{6}$/.test(tableCode)) {
        return {
          success: true,
          tableCode,
          message: `Valid table code found: ${tableCode}`
        };
      }
      console.log('Missing or invalid tableCode in QR code URL.');
      return {
        success: false,
        message: `Missing or invalid tableCode in QR code URL.`
      };
    }

    console.log('URL did not match expected patterns:', url.pathname, url.search);
    return {
      success: false,
      message: `URL didn't match expected patterns. Path: "${url.pathname}", Search: "${url.search}"`
    };

  } catch (e) {
    console.error('QR validation error:', e);
    return {
      success: false,
      message: `Error processing QR code: ${e instanceof Error ? e.message : String(e)}`
    };
  }
}

async function handleScanResult(result: string) {
  console.log('handleScanResult called with:', result);
  const validation = validateAndExtractTableCode(result);
  console.log('Validation result:', validation);

  if (validation.success && validation.tableCode) {
    isProcessingQR = true; // Show loading indicator immediately
    stopScanning();

    try {
      // Fetch table info from Firestore
      const tableInfo = await getTableInfoByCode(validation.tableCode);
      console.log('Fetched tableInfo:', tableInfo);

      if (!tableInfo) {
        isProcessingQR = false;
        alert('Table code not found. Please check your code or contact staff.');
        return;
      }

      // Navigate to F&B menu with userId included in path
      const url = userId 
        ? `/user-dashboard/${userId}/events/${tableInfo.eventId}/fnb-menu?tableCode=${validation.tableCode}&tableId=${tableInfo.tableId}&eventId=${tableInfo.eventId}`
        : `/events/${tableInfo.eventId}/fnb-menu?tableCode=${validation.tableCode}&tableId=${tableInfo.tableId}&eventId=${tableInfo.eventId}`;
      console.log('Navigating to:', url);
      goto(url);
    } catch (error) {
      console.error('Error processing QR code:', error);
      isProcessingQR = false;
      alert('Failed to process QR code. Please try again.');
    }
  } else {
    alert(`Invalid QR code: ${validation.message}`);
    stopScanning();
  }
}

onMount(async () => {
  isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  console.log('onMount: isMobile =', isMobile);
  
  // Dynamically import QrScanner only on client
  if (typeof window !== 'undefined') {
    try {
      const mod = await import('qr-scanner');
      QrScanner = (mod.default || mod) as QrScannerType;
      console.log('QrScanner loaded dynamically');
    } catch (e) {
      console.warn('QrScanner dynamic import failed', e);
      QrScanner = null;
    }
  }
  
  checkCameraAvailability();
});

onDestroy(() => {
  stopScanning();
});

async function checkCameraAvailability() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    hasCamera = devices.some(device => device.kind === 'videoinput');
    console.log('Camera availability:', hasCamera);
  } catch (error) {
    console.error('Camera check failed:', error);
  }
}

async function startScanning() {
  isCameraButtonLoading = true;
  isButtonPressed = true;
  setTimeout(() => {
    isButtonPressed = false;
    requestCameraAccess();
  }, 300);
}

async function requestCameraAccess() {
  try {
    cameraPermissionRequested = true;
    const stream = await navigator.mediaDevices.getUserMedia({ 
      video: { facingMode: 'environment' } 
    });

    isScanning = true;

    await new Promise(resolve => setTimeout(resolve, 100));

    if (!videoElement) {
      throw new Error('Video element not found');
    }

    if (!QrScanner) {
      throw new Error('QR scanner library not loaded');
    }

    scanner = new QrScanner(
      videoElement,
      (result: any) => handleScanResult(result.data),
      {
        highlightScanRegion: false,
        highlightCodeOutline: true,
        maxScansPerSecond: 5
      }
    );

    await scanner.start();
    console.log('QR scanner started');
    isCameraButtonLoading = false;
  } catch (error) {
    console.error('Camera access error:', error);
    alert(`Camera Error: ${error instanceof Error ? error.message : String(error)}`);
    cameraPermissionRequested = false;
    isScanning = false;
    isCameraButtonLoading = false;
    showManualEntry = true;
    if (scanner) {
      scanner.destroy();
      scanner = null;
    }
  }
}

async function scanFromGallery() {
  if (fileInput && fileInput.files && fileInput.files.length > 0) {
    isGalleryScanLoading = true;
    try {
      const file = fileInput.files[0];
      console.log('Scanning image from gallery:', file);
      const result = await QrScanner!.scanImage(file, { returnDetailedScanResult: true });
      await handleScanResult(result.data);
    } catch (error) {
      console.error('Gallery scan error:', error);
      alert(`Gallery Scan Error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      if (fileInput) {
        fileInput.value = '';
      }
      // Add minimum delay to ensure loading indicator is visible
      setTimeout(() => {
        isGalleryScanLoading = false;
      }, 300);
    }
  }
}

function triggerGalleryScan() {
  if (fileInput) {
    console.log('Triggering gallery scan');
    fileInput.click();
  }
}

function stopScanning() {
  isStopScanningLoading = true;
  isScanning = false;
  if (scanner) {
    scanner.stop();
    scanner.destroy();
    scanner = null;
    console.log('QR scanner stopped');
  }
  setTimeout(() => {
    isStopScanningLoading = false;
  }, 200);
}

async function submitManualEntry() {
  isSubmitManualEntryLoading = true;
  errorMessage = ''; // Clear previous errors
  
  // Add minimum delay to ensure loading indicator is visible
  const minDelay = new Promise(resolve => setTimeout(resolve, 500));
  
  try {
    const code = tableCode.trim().toUpperCase();
    console.log('Manual entry submitted:', code);
    if (code.length === 6 && /^[A-Z0-9]{6}$/.test(code)) {
      // Fetch table info from Firestore
      const tableInfo = await getTableInfoByCode(code);
      console.log('Fetched tableInfo (manual):', tableInfo);

      if (!tableInfo) {
        await minDelay; // Ensure loading indicator shows
        errorMessage = 'Table code not found. Please check your code or contact staff.';
        return;
      }

      // Navigate to F&B menu with userId included in path
      const url = userId 
        ? `/user-dashboard/${userId}/events/${tableInfo.eventId}/fnb-menu?tableCode=${code}&tableId=${tableInfo.tableId}&eventId=${tableInfo.eventId}`
        : `/events/${tableInfo.eventId}/fnb-menu?tableCode=${code}&tableId=${tableInfo.tableId}&eventId=${tableInfo.eventId}`;
      console.log('Navigating to (manual):', url);
      await goto(url);
    } else {
      await minDelay; // Ensure loading indicator shows
      errorMessage = 'Please enter a valid 6-digit table code';
    }
  } catch (error) {
    await minDelay; // Ensure loading indicator shows
    console.error('Error submitting manual entry:', error);
    errorMessage = 'An error occurred. Please try again.';
  } finally {
    isSubmitManualEntryLoading = false;
  }
}

async function goBack() {
  try {
    isBackButtonLoading = true;
    console.log('Go back button clicked');
    const userId = $page.params.userId;
    await goto(`/user-dashboard/${userId}`);
  } finally {
    isBackButtonLoading = false;
  }
}
</script>

<div class="h-screen bg-neutral-50 flex flex-col relative overflow-hidden">
  <!-- Global Processing QR Code Overlay (shows over entire page) -->
  {#if isProcessingQR && !isScanning}
    <div class="fixed inset-0 bg-gradient-to-br from-neutral-50 to-neutral-100 z-50 flex flex-col items-center justify-center">
      <div class="text-center">
        <div class="mb-6">
          <svg class="animate-spin h-20 w-20 text-lime-500 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        </div>
        <h2 class="text-2xl font-bold text-gray-900 mb-2">QR Code Scanned!</h2>
        <p class="text-lg text-gray-600 mb-1">Redirecting to F&B Menu...</p>
        <p class="text-sm text-gray-500">Please wait a moment</p>
      </div>
    </div>
  {/if}

  <!-- Header with back button -->
    <button 
      on:click={goBack} 
      disabled={isBackButtonLoading}
      class="p-1 -ml-2 rounded-full hover:bg-lime-500 hover:text-white transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed" 
      aria-label="Go back"
    >
      {#if isBackButtonLoading}
        <svg class="animate-spin w-6 h-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      {:else}
        <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      {/if}
    </button>
  
  <!-- Ticker -->
  <div class="bg-lime-500 top-12 text-neutral-900 py-2 overflow-hidden relative z-20">
    <div class="ticker-track">
      <div class="ticker-content">
        {#each Array(12) as _, i}
          <span class="font-normal text-sm flex items-center gap-1.5">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="black" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            SCAN TO E-ORDER
          </span>
        {/each}
      </div>
      <div class="ticker-content" aria-hidden="true">
        {#each Array(12) as _, i}
          <span class="font-normal text-sm flex items-center gap-1.5">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="black" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            SCAN TO E-ORDER
          </span>
        {/each}
      </div>
    </div>
  </div>

  <div class="flex-1 flex flex-col items-center justify-center px-6 py-8">
    {#if !isScanning && !showManualEntry}
      <!-- Welcome Screen -->
      <div class="text-center max-w-lg mx-auto relative">
        <button 
          on:click={goBack} 
          disabled={isBackButtonLoading}
          class="absolute -left-12 top-0 p-2 rounded-full hover:bg-lime-500 hover:text-white transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed" 
          aria-label="Go back"
        >
          {#if isBackButtonLoading}
            <svg class="animate-spin w-6 h-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
        </button>
        <h2 class="text-3xl md:text-4xl font-black text-neutral-900 mb-3 leading-tight">Welcome to City Services</h2>
        <h3 class="text-lg md:text-xl font-extrabold text-lime-500 mb-8">Mobile Order to Table</h3>
        <p class="text-base md:text-lg text-neutral-600 mb-12 leading-relaxed">
          Scan your table QR code or enter the 6-digit table code to start your order.
        </p>

        <!-- Camera Button -->
        <button 
          on:click={startScanning}
          disabled={isCameraButtonLoading}
          class={`bg-lime-500 hover:bg-lime-600 text-neutral-900 rounded-full p-6 shadow-xl transition-all duration-300 ${isButtonPressed ? 'scale-90' : 'scale-100 hover:scale-105'} mb-6 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center w-24 h-24 mx-auto`}
          aria-label="Start scanning QR code"
        >
          {#if isCameraButtonLoading}
            <svg class="animate-spin h-12 w-12" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          {/if}
        </button>
        <p class="mt-6 text-base md:text-lg text-neutral-600">
          Tap to scan QR code or
          <button
            type="button"
            on:click={() => {
              isEnterManuallyLoading = true;
              setTimeout(() => {
                showManualEntry = true;
                isEnterManuallyLoading = false;
              }, 200);
            }}
            disabled={isEnterManuallyLoading}
            class="underline cursor-pointer text-lime-500 hover:text-lime-600 font-extrabold bg-transparent border-none p-0 m-0 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
            aria-label="Enter code manually"
          >
            {#if isEnterManuallyLoading}
              <svg class="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {/if}
            <span>enter code manually</span>
          </button>
        </p>
      </div>

    {:else if isScanning}
      <!-- Full-screen Scanning Screen -->
      <div class="fixed inset-0 bg-black z-30 flex flex-col">
        <!-- Processing QR Code Overlay -->
        {#if isProcessingQR}
          <div class="absolute inset-0 bg-black bg-opacity-80 z-50 flex flex-col items-center justify-center">
            <svg class="animate-spin h-16 w-16 text-lime-500 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <p class="text-white text-xl font-medium">Processing QR Code...</p>
            <p class="text-gray-300 text-sm mt-2">Please wait while we verify your table</p>
          </div>
        {/if}
        
        <div class="relative flex-1">
          <div class="absolute inset-0 bg-black bg-opacity-70"
               style="clip-path: polygon(0% 0%, 0% 100%, 
                                       calc(50% - 40%) 100%, 
                                       calc(50% - 40%) calc(50% - 40%),
                                       calc(50% + 40%) calc(50% - 40%),
                                       calc(50% + 40%) calc(50% + 40%),
                                       calc(50% - 40%) calc(50% + 40%),
                                       calc(50% - 40%) 100%,
                                       100% 100%,
                                       100% 0%)">
          </div>
          <video bind:this={videoElement} class="absolute inset-0 w-full h-full object-cover" muted playsinline></video>
          <div class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 
                      w-[80vw] h-[80vw] max-w-[400px] max-h-[400px] border-4 border-lime-500 rounded-lg 
                      pointer-events-none">
            <div class="absolute top-0 left-0 right-0 h-1 bg-lime-500 animate-scan"></div>
          </div>
          <div class="absolute bottom-20 left-0 right-0 text-center text-white text-lg">
            <p>Align QR code within frame</p>
          </div>
        </div>
        <div class="p-6 bg-black bg-opacity-50 flex justify-center space-x-8">
          <button 
            on:click={() => { 
              isManualEntryFromScanLoading = true;
              setTimeout(() => {
                stopScanning(); 
                showManualEntry = true; 
                isManualEntryFromScanLoading = false;
              }, 200);
            }}
            disabled={isManualEntryFromScanLoading}
            class="rounded-full p-4 bg-gray-500 bg-opacity-50 hover:bg-opacity-70 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Enter code manually"
          >
            {#if isManualEntryFromScanLoading}
              <svg class="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            {/if}
          </button>
          <button 
            on:click={triggerGalleryScan}
            disabled={isGalleryScanLoading}
            class="rounded-full p-4 bg-lime-500 bg-opacity-70 hover:bg-lime-600 hover:bg-opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Scan QR code from gallery"
          >
            {#if isGalleryScanLoading}
              <svg class="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            {/if}
          </button>
          <input
            id="fileInput"
            type="file"
            accept="image/*"
            bind:this={fileInput}
            on:change={scanFromGallery}
            class="hidden"
          />
          <button 
            on:click={stopScanning}
            disabled={isStopScanningLoading}
            class="rounded-full p-4 bg-red-700 bg-opacity-50 hover:bg-opacity-70 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Return to welcome screen"
          >
            {#if isStopScanningLoading}
              <svg class="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            {/if}
          </button>
        </div>
      </div>

    {:else if showManualEntry}
      <!-- Manual Entry Screen -->
      <div class="w-full max-w-md bg-white rounded-2xl p-8 relative">
        <button 
          on:click={() => {
            isManualEntryBackLoading = true;
            showManualEntry = false;
            setTimeout(() => isManualEntryBackLoading = false, 100);
          }}
          disabled={isManualEntryBackLoading}
          class="mb-6 text-neutral-600 hover:text-neutral-900 flex items-center gap-2 font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          aria-label="Back to scanning screen"
        >
          {#if isManualEntryBackLoading}
            <svg class="animate-spin h-5 w-5 mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          {/if}
          Back to Scanner
        </button>

        <h3 class="text-2xl md:text-3xl font-black text-neutral-900 mb-8 leading-tight">Enter Table Code</h3>

        <div class="mb-6">
          <label for="tableCode" class="block text-neutral-700 text-base font-bold mb-3">Table Code</label>
          <input
            id="tableCode"
            type="text"
            bind:value={tableCode}
            on:input={() => errorMessage = ''}
            maxlength="6"
            class="w-full px-5 py-4 text-lg font-bold border-2 rounded-xl focus:outline-none focus:ring-2 uppercase tracking-widest text-center {errorMessage ? 'border-red-500 focus:ring-red-500' : 'border-neutral-300 focus:ring-lime-500 focus:border-lime-500'} transition-all"
            placeholder="ABC123"
          />
          {#if errorMessage}
            <p class="mt-2 text-sm text-red-600 flex items-start">
              <svg class="h-5 w-5 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd" />
              </svg>
              <span>{errorMessage}</span>
            </p>
          {/if}
        </div>

        <button 
          on:click={submitManualEntry}
          disabled={isSubmitManualEntryLoading}
          class="w-full bg-lime-500 hover:bg-lime-600 active:bg-lime-700 text-neutral-900 py-4 px-6 rounded-xl text-lg font-extrabold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center shadow-lg hover:shadow-xl hover:scale-[1.02]"
        >
          {#if isSubmitManualEntryLoading}
            <svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-neutral-900" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Confirming...
          {:else}
            Confirm Table
          {/if}
        </button>
      </div>
    {/if}
  </div>
</div>

<style>
  .animate-scan {
    animation: scan 2s linear infinite;
  }

  @keyframes scan {
    0% { top: 20%; opacity: 1; }
    50% { top: 80%; opacity: 0.5; }
    100% { top: 20%; opacity: 1; }
  }

  /* Ticker Animation */
  .ticker-track {
    position: relative;
    display: flex;
    gap: 3rem;
    width: 200%;
    overflow: hidden;
  }

  .ticker-content {
    display: inline-flex;
    gap: 3rem;
    white-space: nowrap;
    animation: marquee 20s linear infinite;
  }

  @keyframes marquee {
    from { transform: translateX(0); }
    to { transform: translateX(-50%); }
  }
</style>