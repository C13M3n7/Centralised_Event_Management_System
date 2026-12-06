<!-- src/routes/admin-dashboard/qr-scanner/+page.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';

  let scanner: any = null;
  let scanResult: string | null = null;
  let message: string | null = null;
  let error: string | null = null;
  let isScanning = false;
  let cameraReady = false;
  let verificationResults: Array<{
    qrData: string;
    timestamp: Date;
    status: string;
    message: string;
  }> = [];

  async function verifyTicket(qrData: string) {
    try {
      console.log('[QR Scanner] Raw QR data received:', qrData);
      console.log('[QR Scanner] QR data length:', qrData.length);
      console.log('[QR Scanner] QR data type:', typeof qrData);
      
      const res = await fetch('/api/verify-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrData })
      });
      const result = await res.json();
      
      console.log('[QR Scanner] Verification API response:', result);
      
      let status = 'unknown';
      let message = '';
      
      if (result.error) {
        status = 'invalid';
        message = `Invalid ticket! (${result.error})`;
      } else if (result.status === 'completed') {
        status = 'already_used';
        message = 'This ticket has already been scanned!';
      } else if (result.status === 'pending' || result.status === 'paid') {
        status = 'valid';
        message = 'Valid paid ticket! Entry granted.';
      } else if (result.status === 'free') {
        status = 'valid';
        message = 'Valid free ticket! Entry granted.';
      } else {
        status = 'invalid';
        message = 'Invalid ticket!';
      }

      // Add to verification results
      verificationResults = [{
        qrData,
        timestamp: new Date(),
        status,
        message
      }, ...verificationResults].slice(0, 10); // Keep last 10 results
      
    } catch (e) {
      error = 'Verification failed. Please try again.';
      verificationResults = [{
        qrData,
        timestamp: new Date(),
        status: 'error',
        message: 'Verification failed'
      }, ...verificationResults].slice(0, 10);
    }
  }

  async function startScanning() {
    if (scanner && !isScanning) {
      try {
        isScanning = true;
        error = null;
        scanResult = null;
        cameraReady = false;
        
        await scanner.start(
          { facingMode: "environment" },
          { 
            fps: 10, 
            qrbox: { width: 300, height: 300 },
            aspectRatio: 1.0
          },
          (decodedText: string) => {
            if (!scanResult) {
              scanResult = decodedText;
              verifyTicket(decodedText);
              stopScanning();
            }
          }
        );
        cameraReady = true;
      } catch (err) {
        error = 'Failed to start camera. Please check permissions.';
        isScanning = false;
        cameraReady = false;
      }
    }
  }

  async function stopScanning() {
    if (scanner && isScanning) {
      try {
        await scanner.stop();
        isScanning = false;
        cameraReady = false;
      } catch (err) {
        console.error('Error stopping scanner:', err);
      }
    }
  }

  function resetScanner() {
    scanResult = null;
    message = null;
    error = null;
    startScanning();
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'valid': return 'text-green-600 bg-green-50 border-green-200';
      case 'already_used': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'invalid': return 'text-red-600 bg-red-50 border-red-200';
      case 'error': return 'text-gray-600 bg-gray-50 border-gray-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'valid': return '✅';
      case 'already_used': return '⚠️';
      case 'invalid': return '❌';
      case 'error': return '🔧';
      default: return '❓';
    }
  }

  onMount(async () => {
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      scanner = new Html5Qrcode("qr-reader");
      startScanning();
    } catch (err) {
      error = 'Failed to initialize QR scanner';
    }
  });

  onDestroy(() => {
    if (scanner) {
      scanner.stop().catch(() => {});
    }
  });
</script>

<svelte:head>
  <title>City Services - QR Scanner</title>
  <style>
    /* Ensure QR scanner video fills container properly */
    #qr-reader video {
      border-radius: 0.5rem;
      object-fit: cover;
    }
    
    /* Hide any default HTML5-QRCode UI elements that might overlap */
    #qr-reader__dashboard_section {
      display: none !important;
    }
    
    #qr-reader__camera_selection {
      display: none !important;
    }
    
    /* Ensure proper canvas sizing */
    #qr-reader canvas {
      border-radius: 0.5rem;
    }
    
    /* Remove any extra margins or padding from QR reader */
    #qr-reader {
      margin: 0 !important;
      padding: 0 !important;
    }
  </style>
</svelte:head>

<div class="min-h-screen bg-gray-50 pt-20">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Header -->
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Ticket QR Code Scanner</h1>
      <p class="text-gray-600 mt-1">Scan and verify event tickets in real-time</p>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-8">
      <!-- Scanner Section - Takes up more space -->
      <div class="xl:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div class="text-center">
          <h2 class="text-xl font-semibold text-gray-900 mb-6">Live Scanner</h2>
          
          <!-- Status Messages Above Scanner -->
          {#if isScanning && !cameraReady}
            <div class="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div class="flex items-center gap-2 text-blue-700">
                <LoadingSpinner size="sm" />
                <span class="text-sm font-medium">Starting camera...</span>
              </div>
            </div>
          {:else if error}
            <div class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <div class="flex items-center gap-2 text-red-700">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span class="text-sm font-medium">{error}</span>
              </div>
            </div>
          {:else if isScanning && cameraReady}
            <div class="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
              <div class="flex items-center gap-2 text-green-700">
                <div class="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span class="text-sm font-medium">Camera ready - Point at QR code</span>
              </div>
            </div>
          {/if}
          
          <!-- Scanner Container - Larger and cleaner -->
          <div class="relative mx-auto w-fit">
            <div id="qr-reader" class="rounded-lg overflow-hidden bg-gray-900" style="width:480px;height:480px;"></div>
          </div>

          <!-- Scanner Controls -->
          <div class="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            {#if !isScanning}
              <button 
                on:click={startScanning}
                class="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 justify-center"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h1m4 0h1m-7-7h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Start Scanning
              </button>
            {:else}
              <button 
                on:click={stopScanning}
                class="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2 justify-center"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 9l6 6m0-6l-6 6" />
                </svg>
                Stop Scanning
              </button>
            {/if}
            
            {#if scanResult}
              <button 
                on:click={resetScanner}
                class="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 justify-center"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Scan Next
              </button>
            {/if}
          </div>

          <!-- Current Scan Result -->
          {#if scanResult}
            <div class="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h3 class="font-medium text-blue-900 mb-2">Latest Scan</h3>
              <p class="text-sm text-blue-700 font-mono break-all">{scanResult}</p>
              {#if verificationResults[0]}
                <div class="mt-3 p-3 rounded {getStatusColor(verificationResults[0].status)} border">
                  <div class="flex items-center gap-2">
                    <span class="text-lg">{getStatusIcon(verificationResults[0].status)}</span>
                    <span class="font-medium">{verificationResults[0].message}</span>
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      </div>

      <!-- Verification History -->
      <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 class="text-xl font-semibold text-gray-900 mb-4">Verification History</h2>
        
        {#if verificationResults.length === 0}
          <div class="text-center py-8">
            <svg class="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
            <h3 class="text-lg font-medium text-gray-900 mb-2">No scans yet</h3>
            <p class="text-gray-500">Start scanning QR codes to see verification results here</p>
          </div>
        {:else}
          <div class="space-y-3 max-h-96 overflow-y-auto">
            {#each verificationResults as result}
              <div class="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-2">
                      <span class="text-lg">{getStatusIcon(result.status)}</span>
                      <span class="font-medium text-gray-900">{result.message}</span>
                    </div>
                    <p class="text-sm text-gray-500 font-mono truncate" title={result.qrData}>
                      {result.qrData}
                    </p>
                  </div>
                  <div class="text-right flex-shrink-0">
                    <p class="text-xs text-gray-500">
                      {result.timestamp.toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>