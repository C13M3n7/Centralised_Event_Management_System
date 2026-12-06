<script lang="ts">
  import { onMount } from 'svelte';
  import { tableQRActions } from '../stores/tableQRStore';
  import { toast } from 'svelte-sonner';
  import { saveTableCodeToFirestore, getTableCodesByEvent } from '$features/adminDashboard/services/tableService';
  import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
  import { getStorageInstance } from '$lib/utils';
  import { downloadTableQR, downloadTableQRAsBlob } from '$lib/utils/downloadQR';
  // @ts-ignore - JSZip types
  import JSZip from 'jszip';

  // Props
  export let eventId: string;

  interface QRCodeEntry {
    tableId: string;
    tableCode: string;
    qrValue: string;
    qrDataUrl: string;
  }

  let generatedQRCodes: QRCodeEntry[] = [];
  let allQRHistory: QRCodeEntry[] = [];
  let newTableId = '';
  let bulkStart = '';
  let bulkEnd = '';
  let isGenerating = false;
  let qrToDelete: string | null = null;
  let deleteConfirmation = '';
  let showBulkMode = false;
  let showHistory = false;
  let bulkGeneratedTables: string[] = [];
  let showDownloadModal = false;
  let downloadRanges: Array<{start: string, end: string, id: number}> = [{start: '', end: '', id: 1}];
  let nextRangeId = 2;
  let bulkProgress = 0;
  let bulkTotal = 0;
  let rangeErrors: {[key: number]: string} = {};
  
  // Loading states
  let isLoadingHistory = false;
  let isDownloadingAll = false;
  let isDownloadingCustom = false;
  let downloadingQRs: Set<string> = new Set();
  
  // Duplicate QR modal
  let showDuplicateModal = false;
  let duplicateTableId = '';
    
  // Pagination
  let currentPage = 1;
  let itemsPerPage = 12;
    
  // Filtering
  let filterStart = '';
  let filterEnd = '';

  const baseUrl = import.meta.env.VITE_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '');

  // Computed values - simple search filter
  $: filteredHistory = allQRHistory.filter(qr => {
    if (!filterStart) return true;
    return qr.tableId.includes(filterStart);
  }).sort((a, b) => parseInt(a.tableId) - parseInt(b.tableId));

  // Highlight newly generated QR codes
  $: isNewlyGenerated = (tableId: string) => bulkGeneratedTables.includes(tableId);

  $: totalPages = Math.ceil(filteredHistory.length / itemsPerPage);
  $: paginatedHistory = filteredHistory.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Reset to page 1 when filter changes
  $: if (filterStart) {
    currentPage = 1;
  }

  onMount(async () => {
    await loadQRHistory();
  });

  async function loadQRHistory() {
    try {
      isLoadingHistory = true;
      const tableCodes = await getTableCodesByEvent(eventId);
      allQRHistory = tableCodes.map(tc => ({
        tableId: tc.tableId,
        tableCode: tc.tableCode,
        qrValue: `${baseUrl}/events/${eventId}/fnb-menu?tableCode=${tc.tableCode}`,
        qrDataUrl: tc.qrImageUrl || `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`${baseUrl}/events/${eventId}/fnb-menu?tableCode=${tc.tableCode}`)}`
      }));
      
      console.log(`📊 Loaded ${allQRHistory.length} QR codes from history`);
    } catch (error) {
      console.error('Error loading QR history:', error);
      toast.error('Failed to load QR code history');
    } finally {
      isLoadingHistory = false;
    }
  }

  function generateRandomCode(length = 6) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < length; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  // Function to convert QR code URL to blob and upload to Firebase Storage using REST API
  async function uploadQRToFirebaseStorage(qrDataUrl: string, tableId: string, tableCode: string): Promise<string> {
    try {
      console.log('[QR Upload] Attempting to upload using Firebase Storage REST API...');
      
      // Fetch the QR code image as blob
      console.log('[QR Upload] Fetching QR code image...');
      const response = await fetch(qrDataUrl);
      const blob = await response.blob();
      console.log('[QR Upload] ✅ Got blob, size:', blob.size);
      
      // Get auth token
      const { auth } = await import('$lib/firebase');
      const user = auth.currentUser;
      
      if (!user) {
        throw new Error('User must be authenticated to upload to Firebase Storage');
      }
      
      const token = await user.getIdToken();
      
      // Upload using Firebase Storage REST API
      const fileName = `table-${tableId}-${tableCode}.png`;
      const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/table_qr%2F${fileName}?uploadType=media`;
      
      console.log('[QR Upload] Uploading to Firebase Storage via REST API...');
      const uploadResponse = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'image/png',
          'Authorization': `Bearer ${token}`
        },
        body: blob
      });

      if (!uploadResponse.ok) {
        const errorText = await uploadResponse.text();
        throw new Error(`Upload failed: ${uploadResponse.status} - ${errorText}`);
      }
      
      const uploadData = await uploadResponse.json();
      console.log('[QR Upload] ✅ Upload complete');
      console.log('[QR Upload] Upload data:', uploadData);
      
      // Get the download token from the upload response
      const downloadToken = uploadData.downloadTokens || uploadData.metadata?.downloadTokens;
      
      // Construct download URL with token for public access
      let downloadURL;
      if (downloadToken) {
        downloadURL = `https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/table_qr%2F${fileName}?alt=media&token=${downloadToken}`;
      } else {
        // Fallback: Use the URL without token (requires authentication)
        downloadURL = `https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/table_qr%2F${fileName}?alt=media`;
      }
      
      console.log('✅ QR code uploaded to Firebase Storage:', downloadURL);
      return downloadURL;
    } catch (error) {
      console.error('❌ Error uploading QR code to Firebase Storage:', error);
      throw error;
    }
  }

  async function generateQR() {
    if (!newTableId.trim()) {
      toast.error('Please enter a table number');
      return;
    }

    // Validate that input contains only numbers
    const numbersOnly = /^\d+$/;
    if (!numbersOnly.test(newTableId.trim())) {
      toast.error('Table number must contain only numbers (e.g., 1, 2, 12)');
      return;
    }

    const sanitizedTableId = newTableId.trim();

    // Check for duplicates in history
    const existingQR = allQRHistory.find(qr => qr.tableId === sanitizedTableId);
    if (existingQR) {
      // Show custom modal instead of browser confirm
      duplicateTableId = sanitizedTableId;
      showDuplicateModal = true;
      return;
    }

    try {
      isGenerating = true;
      const tableCode = generateRandomCode();
      const qrValue = `${baseUrl}/events/${eventId}/fnb-menu?tableCode=${tableCode}`;
      // Generate QR code image using API
      const qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrValue)}`;

      let finalQRUrl = qrDataUrl;
      let storageMethod = 'External API';
      
      // Try to upload to Firebase Storage using REST API, but fallback to direct URL if it fails
      try {
        finalQRUrl = await uploadQRToFirebaseStorage(qrDataUrl, sanitizedTableId, tableCode);
        storageMethod = 'Firebase Storage';
        console.log('✅ Successfully uploaded to Firebase Storage');
      } catch (storageError) {
        console.warn('Firebase Storage upload failed, using direct QR API URL:', storageError);
        // Use the API URL directly as fallback - this works perfectly fine!
        finalQRUrl = qrDataUrl;
        storageMethod = 'External API';
        
        // Show a helpful info message (not an error, since the fallback works)
        if (storageError instanceof Error && storageError.message.includes('Storage API is not enabled')) {
          console.info('💡 To store QR codes in Firebase Storage instead of using external API, please enable Cloud Storage API in Google Cloud Console.');
        }
      }
      
      // Save to Firestore with the QR URL (either Firebase Storage or API URL)
      await saveTableCodeToFirestore(eventId, sanitizedTableId, tableCode, finalQRUrl);

      const existingIndex = generatedQRCodes.findIndex(qr => qr.tableId === sanitizedTableId);
      const qrEntry: QRCodeEntry = { 
        tableId: sanitizedTableId, 
        tableCode, 
        qrValue, 
        qrDataUrl: finalQRUrl
      };

      if (existingIndex >= 0) {
        generatedQRCodes[existingIndex] = qrEntry;
        toast.success(`Updated QR for table ${sanitizedTableId} (${storageMethod})`);
      } else {
        generatedQRCodes = [...generatedQRCodes, qrEntry];
        toast.success(`Generated QR for table ${sanitizedTableId} (${storageMethod})`);
      }
      
      // Reload history
      await loadQRHistory();
      newTableId = '';
    } catch (error) {
      console.error('QR Generation Error:', error);
      
      // Provide more helpful error messages
      if (error instanceof Error) {
        if (error.message.includes('Storage')) {
          toast.error('Failed to save QR code. Please check your internet connection and try again.');
        } else if (error.message.includes('permission')) {
          toast.error('You do not have permission to upload QR codes. Please contact support.');
        } else {
          toast.error(`Failed to generate QR code: ${error.message}`);
        }
      } else {
        toast.error('Failed to generate QR code. Please try again.');
      }
    } finally {
      isGenerating = false;
    }
  }

  async function generateBulkQR() {
    if (!bulkStart || !bulkEnd) {
      toast.error('Please enter both start and end table numbers');
      return;
    }

    const start = parseInt(bulkStart.toString());
    const end = parseInt(bulkEnd.toString());

    if (isNaN(start) || isNaN(end)) {
      toast.error('Please enter valid numbers');
      return;
    }

    if (start > end) {
      toast.error('Start number must be less than or equal to end number');
      return;
    }

    if (end - start > 100) {
      const confirmLarge = confirm(`You're about to generate ${end - start + 1} QR codes. This may take a while. Continue?`);
      if (!confirmLarge) return;
    }

    // Check for existing duplicates
    const existingTables: number[] = [];
    for (let i = start; i <= end; i++) {
      if (allQRHistory.find(qr => qr.tableId === i.toString())) {
        existingTables.push(i);
      }
    }

    if (existingTables.length > 0) {
      const confirmOverwrite = confirm(
        `The following table numbers already have QR codes:\n${existingTables.join(', ')}\n\nDo you want to skip these and only generate new ones?\n\nClick OK to skip existing, or Cancel to stop.`
      );
      if (!confirmOverwrite) return;
    }

    try {
      isGenerating = true;
      bulkGeneratedTables = [];
      let generated = 0;
      let skipped = 0;
      
      bulkTotal = end - start + 1 - existingTables.length;
      bulkProgress = 0;

      for (let i = start; i <= end; i++) {
        const tableId = i.toString();
        
        // Skip if already exists
        if (allQRHistory.find(qr => qr.tableId === tableId)) {
          skipped++;
          continue;
        }

        const tableCode = generateRandomCode();
        const qrValue = `${baseUrl}/events/${eventId}/fnb-menu?tableCode=${tableCode}`;
        const qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrValue)}`;

        let finalQRUrl = qrDataUrl;
        
        try {
          finalQRUrl = await uploadQRToFirebaseStorage(qrDataUrl, tableId, tableCode);
        } catch (storageError) {
          console.warn(`Storage upload failed for table ${tableId}, using API URL`);
        }
        
        await saveTableCodeToFirestore(eventId, tableId, tableCode, finalQRUrl);
        bulkGeneratedTables.push(tableId);
        generated++;
        bulkProgress++;
      }

      await loadQRHistory();
      toast.success(`Bulk generation complete! Generated: ${generated}, Skipped: ${skipped}`);
      bulkStart = '';
      bulkEnd = '';
      showBulkMode = false;
      bulkProgress = 0;
      bulkTotal = 0;
      
      // Show the newly generated QRs
      if (bulkGeneratedTables.length > 0) {
        showHistory = true;
        filterStart = '';
        toast.info(`View the ${bulkGeneratedTables.length} newly generated QR codes below`);
      }
    } catch (error) {
      console.error('Bulk generation error:', error);
      toast.error('Bulk generation failed. Some QR codes may have been created.');
    } finally {
      isGenerating = false;
      bulkProgress = 0;
      bulkTotal = 0;
    }
  }

  function confirmDeleteQR(tableId: string) {
    qrToDelete = tableId;
    deleteConfirmation = '';
  }

  async function deleteQR() {
    if (!qrToDelete || deleteConfirmation !== 'DELETE') return;

    try {
      // Find the QR code to get its details
      const qrToDeleteObj = generatedQRCodes.find(qr => qr.tableId === qrToDelete);
      
      // If QR is stored in Firebase Storage, try to delete it
      if (qrToDeleteObj && qrToDeleteObj.qrDataUrl.includes('firebasestorage.googleapis.com')) {
        try {
          // Get storage instance safely
          const storage = await getStorageInstance();
          
          // Import deleteObject for Firebase Storage deletion
          const qrRef = ref(storage, `table_qr/table-${qrToDelete}-${qrToDeleteObj.tableCode}.png`);
          await deleteObject(qrRef);
          console.log('QR code deleted from Firebase Storage');
        } catch (storageError) {
          console.warn('Failed to delete QR from Firebase Storage:', storageError);
          // Continue with local deletion even if storage deletion fails
        }
      }

      generatedQRCodes = generatedQRCodes.filter(qr => qr.tableId !== qrToDelete);
      await loadQRHistory();
      toast.success(`Deleted QR for table ${qrToDelete}`);
      qrToDelete = null;
      deleteConfirmation = '';
    } catch (error) {
      console.error('Error deleting QR code:', error);
      toast.error('Failed to delete QR code');
    }
  }

  async function downloadQR(qrDataUrl: string, tableId: string) {
    downloadingQRs.add(tableId);
    downloadingQRs = downloadingQRs; // Trigger reactivity
    
    try {
      const success = await downloadTableQR(qrDataUrl, tableId);
      
      if (success) {
        toast.success(`Downloaded QR code for table ${tableId}`);
      } else {
        toast.error(`Failed to download QR code for table ${tableId}`);
      }
    } catch (error) {
      console.error('Download error:', error);
      toast.error(`Failed to download QR code for table ${tableId}`);
    } finally {
      downloadingQRs.delete(tableId);
      downloadingQRs = downloadingQRs; // Trigger reactivity
    }
  }

  async function downloadBulkQR() {
    if (filteredHistory.length === 0) {
      toast.error('No QR codes to download');
      return;
    }

    // Show download options modal
    showDownloadModal = true;
  }

  async function downloadQRAsZip(qrList: QRCodeEntry[]) {
    if (qrList.length === 0) {
      toast.error('No QR codes to download');
      return;
    }

    try {
      toast.info(`Preparing ${qrList.length} QR codes for download...`);
      
      const zip = new JSZip();
      const qrFolder = zip.folder('table-qr-codes');

      // Add each QR code to the zip
      for (const qr of qrList) {
        try {
          const result = await downloadTableQRAsBlob(qr.qrDataUrl);
          if (result) {
            qrFolder?.file(result.fileName, result.blob);
          } else {
            console.error(`Failed to download table ${qr.tableId}`);
          }
        } catch (error) {
          console.error(`Failed to add table ${qr.tableId} to zip:`, error);
        }
      }

      // Generate and download the zip file
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipUrl = URL.createObjectURL(zipBlob);
      
      const link = document.createElement('a');
      link.href = zipUrl;
      link.download = `table-qr-codes-${new Date().getTime()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      setTimeout(() => URL.revokeObjectURL(zipUrl), 100);
      
      toast.success(`Downloaded ${qrList.length} QR codes as ZIP`);
      showDownloadModal = false;
      downloadRanges = [{start: '', end: '', id: 1}];
      nextRangeId = 2;
      rangeErrors = {};
    } catch (error) {
      console.error('ZIP download error:', error);
      toast.error('Failed to create ZIP file');
    }
  }

  async function handleDownloadAll() {
    isDownloadingAll = true;
    try {
      await downloadQRAsZip(filteredHistory);
    } finally {
      isDownloadingAll = false;
    }
  }

  function addDownloadRange() {
    downloadRanges = [...downloadRanges, {start: '', end: '', id: nextRangeId}];
    nextRangeId++;
  }

  function removeDownloadRange(id: number) {
    downloadRanges = downloadRanges.filter(r => r.id !== id);
    delete rangeErrors[id];
  }

  function validateRange(rangeId: number, start: string, end: string): string | null {
    if (!start || !end) {
      return 'Both start and end table numbers are required';
    }

    const startNum = parseInt(start);
    const endNum = parseInt(end);

    if (isNaN(startNum) || isNaN(endNum)) {
      return 'Please enter valid numbers';
    }

    if (startNum > endNum) {
      return 'Start number must be less than or equal to end number';
    }

    // Check if any QR codes exist in this range
    const rangeQRs = allQRHistory.filter(qr => {
      const tableNum = parseInt(qr.tableId);
      return tableNum >= startNum && tableNum <= endNum;
    });

    if (rangeQRs.length === 0) {
      return `No QR codes found for tables ${startNum} to ${endNum}`;
    }

    return null;
  }

  function validateAllRanges(): boolean {
    rangeErrors = {};
    let hasErrors = false;

    downloadRanges.forEach(range => {
      const error = validateRange(range.id, range.start, range.end);
      if (error) {
        rangeErrors[range.id] = error;
        hasErrors = true;
      }
    });

    rangeErrors = {...rangeErrors}; // Trigger reactivity
    return !hasErrors;
  }

  async function handleDownloadRange() {
    if (!validateAllRanges()) {
      toast.error('Please fix the errors before downloading');
      return;
    }

    isDownloadingCustom = true;
    try {
      // Collect all QR codes from all ranges
      const allRangeQRs: QRCodeEntry[] = [];
      const addedTableIds = new Set<string>();

      downloadRanges.forEach(range => {
        const start = parseInt(range.start);
        const end = parseInt(range.end);

        const rangeQRs = allQRHistory.filter(qr => {
          const tableNum = parseInt(qr.tableId);
          return tableNum >= start && tableNum <= end && !addedTableIds.has(qr.tableId);
        });

        rangeQRs.forEach(qr => {
          allRangeQRs.push(qr);
          addedTableIds.add(qr.tableId);
        });
      });

      if (allRangeQRs.length === 0) {
        toast.error('No QR codes found in the specified ranges');
        return;
      }

      await downloadQRAsZip(allRangeQRs);
    } finally {
      isDownloadingCustom = false;
    }
  }

  // Function to allow only numeric input
  function handleInput(event: Event) {
    const input = event.target as HTMLInputElement;
    // Remove any non-numeric characters
    input.value = input.value.replace(/[^0-9]/g, '');
    newTableId = input.value;
  }

  // Function to prevent non-numeric key presses
  function handleKeyPress(event: KeyboardEvent) {
    const char = event.key;
    // Allow: backspace, delete, tab, escape, enter, arrows
    if (
      event.key === 'Backspace' ||
      event.key === 'Delete' ||
      event.key === 'Tab' ||
      event.key === 'Escape' ||
      event.key === 'Enter' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      return;
    }

    // Prevent if not a number
    if (!/[0-9]/.test(char)) {
      event.preventDefault();
    }
  }

  function handleViewExisting() {
    showDuplicateModal = false;
    showHistory = true;
    filterStart = duplicateTableId;
    toast.info(`Showing existing QR code for table ${duplicateTableId}`);
  }

  async function handleGenerateNew() {
    showDuplicateModal = false;
    const sanitizedTableId = duplicateTableId;
    
    try {
      isGenerating = true;
      const tableCode = generateRandomCode();
      const qrValue = `${baseUrl}/events/${eventId}/fnb-menu?tableCode=${tableCode}`;
      const qrDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrValue)}`;

      let finalQRUrl = qrDataUrl;
      let storageMethod = 'External API';
      
      try {
        finalQRUrl = await uploadQRToFirebaseStorage(qrDataUrl, sanitizedTableId, tableCode);
        storageMethod = 'Firebase Storage';
      } catch (storageError) {
        console.warn('Firebase Storage upload failed, using direct QR API URL:', storageError);
        finalQRUrl = qrDataUrl;
        storageMethod = 'External API';
      }
      
      await saveTableCodeToFirestore(eventId, sanitizedTableId, tableCode, finalQRUrl);

      const existingIndex = generatedQRCodes.findIndex(qr => qr.tableId === sanitizedTableId);
      const qrEntry: QRCodeEntry = { 
        tableId: sanitizedTableId, 
        tableCode, 
        qrValue, 
        qrDataUrl: finalQRUrl
      };

      if (existingIndex >= 0) {
        generatedQRCodes[existingIndex] = qrEntry;
        toast.success(`Updated QR for table ${sanitizedTableId} (${storageMethod})`);
      } else {
        generatedQRCodes = [...generatedQRCodes, qrEntry];
        toast.success(`Generated QR for table ${sanitizedTableId} (${storageMethod})`);
      }
      
      await loadQRHistory();
      newTableId = '';
    } catch (error) {
      console.error('QR Generation Error:', error);
      if (error instanceof Error) {
        if (error.message.includes('Storage')) {
          toast.error('Failed to save QR code. Please check your internet connection and try again.');
        } else if (error.message.includes('permission')) {
          toast.error('You do not have permission to upload QR codes. Please contact support.');
        } else {
          toast.error(`Failed to generate QR code: ${error.message}`);
        }
      } else {
        toast.error('Failed to generate QR code. Please try again.');
      }
    } finally {
      isGenerating = false;
    }
  }
</script>

<div class="space-y-6">
  <div class="flex justify-between items-center">
    <h3 class="text-xl font-semibold text-gray-900">Table QR Generator</h3>
    <div class="flex gap-2">
      <button
        on:click={() => { showBulkMode = !showBulkMode; showHistory = false; }}
        disabled={isGenerating}
        class="px-4 py-2 {showBulkMode ? 'bg-indigo-600' : 'bg-indigo-500'} text-white rounded-lg hover:bg-indigo-600 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {showBulkMode ? '✓ Bulk Mode' : 'Bulk Generate'}
      </button>
      <button
        on:click={() => { showHistory = !showHistory; showBulkMode = false; bulkGeneratedTables = []; }}
        disabled={isLoadingHistory}
        class="px-4 py-2 {showHistory ? 'bg-blue-600' : 'bg-blue-500'} text-white rounded-lg hover:bg-blue-600 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
      >
        {#if isLoadingHistory}
          <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {/if}
        {showHistory ? '✓ View History' : 'View History'} ({allQRHistory.length})
      </button>
    </div>
  </div>

  <!-- Single QR Generation -->
  {#if !showBulkMode && !showHistory}
    <div class="flex flex-col sm:flex-row gap-4 mb-8">
      <div class="flex-1">
        <label for="tableId" class="sr-only">Table Number</label>
        <input
          type="text"
          id="tableId"
          bind:value={newTableId}
          pattern="[0-9]*"
          inputmode="numeric"
          class="w-full px-4 py-3 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all placeholder-gray-400"
          placeholder="Enter table number (e.g. 1, 2, 12) - Numbers only"
          on:input={handleInput}
          on:keydown={handleKeyPress}
        />
      </div>
      <button
        on:click={generateQR}
        class="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 transition-colors shadow-sm"
        disabled={isGenerating}
      >
        {isGenerating ? 'Generating...' : 'Generate QR'}
      </button>
    </div>
  {/if}

  <!-- Bulk Generation Mode -->
  {#if showBulkMode}
    <div class="bg-indigo-50 border border-indigo-200 rounded-lg p-6 mb-8">
      <h4 class="text-lg font-semibold text-indigo-900 mb-4">Bulk QR Code Generation</h4>
      <p class="text-sm text-indigo-700 mb-4">Generate QR codes for a range of table numbers at once.</p>
      
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label for="bulkStart" class="block text-sm font-medium text-indigo-900 mb-1">Start Table #</label>
          <input
            type="number"
            id="bulkStart"
            bind:value={bulkStart}
            min="1"
            class="w-full px-4 py-2 rounded-lg border border-indigo-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            placeholder="e.g. 1"
          />
        </div>
        <div>
          <label for="bulkEnd" class="block text-sm font-medium text-indigo-900 mb-1">End Table #</label>
          <input
            type="number"
            id="bulkEnd"
            bind:value={bulkEnd}
            min="1"
            class="w-full px-4 py-2 rounded-lg border border-indigo-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            placeholder="e.g. 50"
          />
        </div>
        <div class="flex items-end">
          <button
            on:click={generateBulkQR}
            disabled={isGenerating}
            class="w-full px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors font-medium"
          >
            {isGenerating ? 'Generating...' : 'Generate Bulk'}
          </button>
        </div>
      </div>
      
      {#if isGenerating && bulkTotal > 0}
        <div class="mt-4">
          <div class="flex justify-between text-sm text-indigo-700 mb-1">
            <span>Generating QR codes...</span>
            <span>{bulkProgress} / {bulkTotal}</span>
          </div>
          <div class="w-full bg-indigo-200 rounded-full h-2">
            <div class="bg-indigo-600 h-2 rounded-full transition-all duration-300" style="width: {(bulkProgress / bulkTotal) * 100}%"></div>
          </div>
          <p class="text-xs text-indigo-600 mt-2">Please wait... This process may take a moment as each QR code is generated individually.</p>
        </div>
      {/if}
      
      <p class="text-xs text-indigo-600 mt-3">Existing table numbers will be skipped automatically.</p>
    </div>
  {/if}

  <!-- History View -->
  {#if showHistory}
    <div class="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-8">
      <div class="flex justify-between items-center mb-4">
        <div class="flex items-center gap-3">
          <button
            on:click={() => { showHistory = false; filterStart = ''; bulkGeneratedTables = []; }}
            class="px-3 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors text-sm font-medium flex items-center gap-2"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </button>
          <h4 class="text-lg font-semibold text-blue-900">QR Code History</h4>
        </div>
        <button
          on:click={downloadBulkQR}
          class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          disabled={filteredHistory.length === 0}
        >
          {#if isDownloadingAll || isDownloadingCustom}
            <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {/if}
          Download as ZIP ({filteredHistory.length})
        </button>
      </div>
      
      {#if bulkGeneratedTables.length > 0}
        <div class="bg-green-100 border border-green-300 rounded-lg p-3 mb-4">
          <p class="text-sm text-green-800 font-medium">
            ✓ Successfully generated {bulkGeneratedTables.length} QR code{bulkGeneratedTables.length > 1 ? 's' : ''} (highlighted in green below)
          </p>
        </div>
      {/if}
      
      <!-- Search Filter -->
      <div class="mb-4">
        <label for="tableSearch" class="block text-sm font-medium text-blue-900 mb-1">Search Table Number</label>
        <input
          type="text"
          id="tableSearch"
          bind:value={filterStart}
          class="w-full px-4 py-2 rounded-lg border border-blue-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
          placeholder="Enter table number to search..."
        />
      </div>

      <!-- History Grid -->
      {#if paginatedHistory.length > 0}
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-4">
          {#each paginatedHistory as qr}
            <div class="p-4 rounded-lg bg-white shadow-sm hover:shadow-md transition-shadow border {isNewlyGenerated(qr.tableId) ? 'border-green-400 bg-green-50' : 'border-blue-200'}">
              <div class="flex flex-col items-center space-y-3">
                {#if isNewlyGenerated(qr.tableId)}
                  <div class="text-xs bg-green-600 text-white px-2 py-1 rounded-full font-medium">New</div>
                {/if}
                <div class="text-sm font-semibold text-gray-900">Table {qr.tableId}</div>
                <div class="text-xs text-gray-600 font-mono">{qr.tableCode}</div>
                <div class="w-32 h-32 flex items-center justify-center bg-white p-2 rounded">
                  <img 
                    src={qr.qrDataUrl} 
                    alt="QR Code for Table {qr.tableId}"
                    class="w-full h-full object-contain" 
                  />
                </div>
                <button
                  on:click={() => downloadQR(qr.qrDataUrl, qr.tableId)}
                  disabled={downloadingQRs.has(qr.tableId)}
                  class="w-full py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1"
                >
                  {#if downloadingQRs.has(qr.tableId)}
                    <svg class="animate-spin h-3 w-3 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  {/if}
                  Download
                </button>
              </div>
            </div>
          {/each}
        </div>

        <!-- Pagination -->
        {#if totalPages > 1}
          <div class="flex justify-center items-center space-x-2 mt-6">
            <button
              on:click={() => currentPage = Math.max(1, currentPage - 1)}
              disabled={currentPage === 1}
              class="px-3 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              Previous
            </button>
            
            <span class="text-sm text-blue-900 font-medium">
              Page {currentPage} of {totalPages}
            </span>
            
            <button
              on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
              disabled={currentPage === totalPages}
              class="px-3 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              Next
            </button>
          </div>
        {/if}
      {:else}
        <div class="text-center py-8 text-blue-700">
          <p>No QR codes found.</p>
        </div>
      {/if}
    </div>
  {/if}

  <!-- Recently Generated QR Codes -->
  {#if generatedQRCodes.length > 0 && !showHistory}
    <div class="space-y-4">
      <h4 class="text-lg font-medium text-gray-900">Recently Generated QR Codes</h4>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {#each generatedQRCodes as { tableId, tableCode, qrValue, qrDataUrl }}
          <div class="p-5 rounded-xl bg-white shadow-sm hover:shadow-md transition-shadow relative group">
            <button
              on:click={() => confirmDeleteQR(tableId)}
              class="absolute top-3 right-3 p-1.5 text-gray-400 hover:text-red-500 rounded-full hover:bg-gray-100 transition-colors opacity-0 group-hover:opacity-100"
              title="Delete QR"
              aria-label="Delete QR code for table"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
            </button>
            <div class="flex flex-col items-center space-y-4">
              <div class="text-lg font-medium text-gray-900">Table {tableId}</div>
              <div class="text-sm text-gray-600">Table Code: <span class="font-mono font-bold">{tableCode}</span></div>
              <div class="p-3 bg-white rounded-lg">
                <div class="w-40 h-40 flex items-center justify-center">
                  <img 
                    src={qrDataUrl} 
                    alt={`QR Code for Table ${tableId}`}
                    class="w-full h-full object-contain" 
                  />
                </div>
              </div>
              <button
                on:click={() => downloadQR(qrDataUrl, tableId)}
                class="w-full py-2 bg-transparent border border-gray-200 text-blue-500 rounded-lg hover:bg-blue-50 hover:border-blue-300 transition-colors"
              >
                Download
              </button>
            </div>
          </div>
        {/each}
      </div>
    </div>
  {:else if !showHistory && !showBulkMode}
    <div class="text-center py-12 rounded-xl bg-gray-50">
      <h3 class="text-lg font-medium text-gray-900">No QR codes yet</h3>
      <p class="mt-1 text-sm text-gray-500">
        Generate your first QR code by entering a table number above.
      </p>
      <p class="mt-2 text-xs text-gray-500">
        Or use <strong>Bulk Generate</strong> to create multiple codes at once.
      </p>
    </div>
  {/if}

  <!-- Delete Confirmation Modal -->
  {#if qrToDelete}
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg p-6 max-w-md w-full">
        <h3 class="text-lg font-bold mb-4">Confirm Deletion</h3>
        <p class="mb-4">This will delete the QR code for table <strong>{qrToDelete}</strong>. Type <strong>DELETE</strong> to confirm:</p>
        <input 
          type="text" 
          bind:value={deleteConfirmation}
          class="w-full p-2 border border-gray-300 rounded mb-4"
          placeholder="Type DELETE"
        />
        <div class="flex justify-end space-x-3">
          <button 
            on:click={() => qrToDelete = null}
            class="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
          >
            Cancel
          </button>
          <button 
            on:click={deleteQR}
            disabled={deleteConfirmation !== 'DELETE'}
            class="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Duplicate QR Modal -->
  {#if showDuplicateModal}
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-lg p-6 max-w-md w-full shadow-xl">
        <div class="flex items-start mb-4">
          <div class="flex-shrink-0">
            <svg class="h-6 w-6 text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div class="ml-3 flex-1">
            <h3 class="text-lg font-semibold text-gray-900">A QR code for table {duplicateTableId} already exists!</h3>
          </div>
        </div>
        
        <p class="text-sm text-gray-600 mb-6">
          Do you want to view/download the existing QR code instead of generating a new one?
        </p>
        
        <div class="flex flex-col sm:flex-row gap-3">
          <button 
            on:click={handleViewExisting}
            class="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
          >
            OK - View Existing
          </button>
          <button 
            on:click={handleGenerateNew}
            class="flex-1 px-4 py-2.5 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium text-sm"
          >
            Cancel - Generate New
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Download Options Modal -->
  {#if showDownloadModal}
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <h3 class="text-lg font-bold mb-4">Download QR Codes as ZIP</h3>
        <p class="text-sm text-gray-600 mb-4">Choose which QR codes to download:</p>
        
        <div class="space-y-4">
          <!-- Download All Option -->
          <button
            on:click={handleDownloadAll}
            disabled={isDownloadingAll}
            class="w-full p-4 border-2 border-blue-300 rounded-lg hover:bg-blue-50 transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {#if isDownloadingAll}
              <div class="flex items-center gap-2 mb-1">
                <svg class="animate-spin h-5 w-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <div class="font-medium text-gray-900">Downloading...</div>
              </div>
            {:else}
              <div class="font-medium text-gray-900">Download All ({filteredHistory.length} QR codes)</div>
            {/if}
            <div class="text-sm text-gray-600 mt-1">Download all QR codes currently shown in the list</div>
          </button>

          <!-- Download Custom Ranges Option -->
          <div class="p-4 border-2 border-blue-300 rounded-lg">
            <div class="flex justify-between items-center mb-3">
              <div class="font-medium text-gray-900">Download Custom Ranges</div>
              <button
                on:click={addDownloadRange}
                class="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                + Add Another Range
              </button>
            </div>
            
            <div class="space-y-3">
              {#each downloadRanges as range, index (range.id)}
                <div class="bg-gray-50 p-3 rounded-lg">
                  <div class="flex items-start gap-3">
                    <div class="flex-1 grid grid-cols-2 gap-3">
                      <div>
                        <label for="downloadStart{range.id}" class="block text-xs text-gray-600 mb-1">
                          Start Table #
                        </label>
                        <input
                          id="downloadStart{range.id}"
                          type="number"
                          bind:value={range.start}
                          on:input={() => {
                            const error = validateRange(range.id, range.start, range.end);
                            if (error) {
                              rangeErrors[range.id] = error;
                            } else {
                              delete rangeErrors[range.id];
                            }
                            rangeErrors = {...rangeErrors};
                          }}
                          min="1"
                          class="w-full px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
                          placeholder="e.g. 1"
                        />
                      </div>
                      <div>
                        <label for="downloadEnd{range.id}" class="block text-xs text-gray-600 mb-1">
                          End Table #
                        </label>
                        <input
                          id="downloadEnd{range.id}"
                          type="number"
                          bind:value={range.end}
                          on:input={() => {
                            const error = validateRange(range.id, range.start, range.end);
                            if (error) {
                              rangeErrors[range.id] = error;
                            } else {
                              delete rangeErrors[range.id];
                            }
                            rangeErrors = {...rangeErrors};
                          }}
                          min="1"
                          class="w-full px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
                          placeholder="e.g. 50"
                        />
                      </div>
                    </div>
                    {#if downloadRanges.length > 1}
                      <button
                        on:click={() => removeDownloadRange(range.id)}
                        class="mt-6 p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                        title="Remove this range"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                          <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
                        </svg>
                      </button>
                    {/if}
                  </div>
                  {#if rangeErrors[range.id]}
                    <div class="mt-2 text-xs text-red-600 flex items-start gap-1">
                      <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mt-0.5 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                      </svg>
                      <span>{rangeErrors[range.id]}</span>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
            
            <button
              on:click={handleDownloadRange}
              disabled={isDownloadingCustom}
              class="w-full mt-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {#if isDownloadingCustom}
                <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {/if}
              Download Selected Ranges
            </button>
            
            <p class="text-xs text-gray-500 mt-2">
              Tip: You can add multiple ranges like 5-10, 20-25, etc. Overlapping ranges will be automatically deduplicated.
            </p>
          </div>
        </div>

        <div class="flex justify-end mt-4">
          <button 
            on:click={() => { 
              showDownloadModal = false; 
              downloadRanges = [{start: '', end: '', id: 1}]; 
              nextRangeId = 2;
              rangeErrors = {};
            }}
            disabled={isDownloadingAll || isDownloadingCustom}
            class="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>