<script lang="ts">
  import { onMount } from 'svelte';
  import { doc, getDoc, collection, query, where, getDocs, addDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import QRCode from 'qrcode';
  
  let loading = true;
  let error: string | null = null;
  let ticketData: any = null;
  let eventData: any = null;
  let qrCodeDataUrl = '';
  let userId = '';
  let ticketId = '';
  let isBackButtonLoading = false;
  let isShareLoading = false;
  let isDownloadLoading = false;

  // Get params from URL
  $: {
    if ($page.params.userId) {
      userId = $page.params.userId;
    }
    if ($page.params.ticketId) {
      ticketId = $page.params.ticketId;
    }
  }

  onMount(async () => {
    try {
      if (!ticketId || !userId) return;

      // Fetch ticket data from payments collection
      const ticketDoc = await getDoc(doc(db, 'payments', ticketId));
      if (!ticketDoc.exists()) {
        throw new Error('Ticket not found');
      }

      ticketData = { id: ticketDoc.id, ...ticketDoc.data() };

      // Fetch event data from events collection based on event name
      if (ticketData.event) {
        const eventsQuery = query(
          collection(db, 'events'),
          where('title', '==', ticketData.event)
        );
        
        const eventsSnapshot = await getDocs(eventsQuery);
        if (!eventsSnapshot.empty) {
          // Get the first matching event
          eventData = { id: eventsSnapshot.docs[0].id, ...eventsSnapshot.docs[0].data() };
        } else {
          console.warn('No event found with name:', ticketData.event);
        }
      }

      // Only use the stored QR code URL from Firestore
      if (ticketData.qrCodeUrl) {
        qrCodeDataUrl = ticketData.qrCodeUrl;
      } else {
        qrCodeDataUrl = '';
      }

    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load ticket details';
    } finally {
      loading = false;
    }
  });

  function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  function formatTime(dateString: string): string {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }



  function getStatusDisplay(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': 'Upcoming',
      'completed': 'Completed',
      'cancelled': 'Cancelled',
      'used': 'Used',
      'upcoming': 'Upcoming'
    };
    return statusMap[status] || status.charAt(0).toUpperCase() + status.slice(1);
  }

  function getStatusClass(status: string): string {
    const statusClassMap: { [key: string]: string } = {
      'pending': 'bg-blue-100 text-blue-800',
      'upcoming': 'bg-blue-100 text-blue-800',
      'completed': 'bg-green-100 text-green-800',
      'cancelled': 'bg-red-100 text-red-800',
      'used': 'bg-gray-100 text-gray-800'
    };
    return statusClassMap[status] || 'bg-gray-100 text-gray-800';
  }

  // Helper: render ticket as PNG data URL using Canvas API (works offline)
  async function renderTicketImage(): Promise<string> {
    if (!ticketData) throw new Error('No ticket data');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported');

    // Canvas size
    canvas.width = 420;
    canvas.height = 640;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header
    const grad = ctx.createLinearGradient(0, 0, canvas.width, 90);
    grad.addColorStop(0, '#16a34a');
    grad.addColorStop(1, '#15803d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, 90);

    // Header text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'center';
    // Draw event title, wrap if too long
    const eventTitle = ticketData.event || 'Event';
    const maxWidth = canvas.width - 40; // 20px padding each side
    const words = eventTitle.split(' ');
    let line = '';
    let y = 32;
    const lineHeight = 22;
    let linesDrawn = 0;
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line.trim(), canvas.width / 2, y);
        line = words[n] + ' ';
        y += lineHeight;
        linesDrawn++;
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line.trim(), canvas.width / 2, y);
    linesDrawn++;

    // Draw location just below the last title line
    ctx.font = '12px Arial';
    ctx.fillStyle = '#e5f3e5';
    const location = eventData?.locationName || 'Location TBA';
    ctx.fillText(location.substring(0, 40), canvas.width / 2, y + lineHeight);

    // User ID
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6b7280';
    ctx.font = '12px Arial';
    ctx.fillText('User ID:', 20, 110);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 12px Arial';
    ctx.fillText(String(ticketData.userId || '').substring(0, 26), 20, 126);

    // QR (await load)
    await new Promise<void>((resolve) => {
      if (qrCodeDataUrl) {
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          ctx.drawImage(img, (canvas.width - 250) / 2, 130, 250, 250);
          resolve();
        };
        img.onerror = () => resolve(); // continue even if QR fails
        img.src = qrCodeDataUrl;
      } else {
        resolve();
      }
    });

    // Date card
    if (eventData?.startDate) {
      ctx.fillStyle = '#f3f4f6';
      ctx.fillRect(20, 400, canvas.width - 40, 68);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6b7280';
      ctx.font = '12px Arial';
      ctx.fillText('Start Date & Time', canvas.width / 2, 418);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 14px Arial';
      ctx.fillText(formatDate(eventData.startDate).substring(0, 28), canvas.width / 2, 438);
      ctx.font = '12px Arial';
      ctx.fillText(formatTime(eventData.startDate), canvas.width / 2, 454);
    }

    // Info rows
    let yRow = 490;
    const drawRow = (label: string, value: string) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#6b7280';
      ctx.font = '12px Arial';
      ctx.fillText(label, 20, yRow);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 12px Arial';
      ctx.fillText(value, canvas.width - 20, yRow);
      yRow += 26;
    };

    drawRow('Order ID:', String(ticketData.billplzId || ticketId || '').substring(0, 18));
    drawRow('Status:', getStatusDisplay(ticketData.status || 'completed'));
    drawRow('Amount:', `RM ${(ticketData.amount ?? 0).toFixed(2)}`);

    // Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9ca3af';
    ctx.font = '10px Arial';
    ctx.fillText('Present this ticket at event entrance', canvas.width / 2, canvas.height - 36);
    ctx.fillText('support@cityservicesevent.com', canvas.width / 2, canvas.height - 20);

    return canvas.toDataURL('image/png');
  }

  // Download ticket to device as PNG
  async function downloadTicket() {
    isDownloadLoading = true;
    try {
      const dataUrl = await renderTicketImage();
      const link = document.createElement('a');
      link.download = `ticket-${(ticketData?.event || ticketId || 'event').toString().replace(/[^a-z0-9]/gi, '_')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (e) {
      console.error('Download failed', e);
      alert('Download failed. Please try again.');
    } finally {
      isDownloadLoading = false;
    }
  }

  // Share ticket via Web Share API (with image if supported)
  async function shareTicket() {
    isShareLoading = true;
    try {
      const dataUrl = await renderTicketImage();
      const safeEvent = (ticketData?.event || ticketId || 'event')
        .toString()
        .normalize('NFKD')
        .replace(/[^\w]+/g, '_');
      const fileName = `ticket-${safeEvent}.png`;
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: 'image/png' });

      // Build ticket details
      const dateStr = eventData?.startDate ? `${formatDate(eventData.startDate)} ${formatTime(eventData.startDate)}` : 'N/A';
      const locationStr = eventData?.locationName ?? 'N/A';
      const orderIdStr = ticketData?.billplzId || ticketData?.id || ticketId || 'N/A';
      const statusStr = getStatusDisplay(ticketData?.status || '');
      const amountStr = `RM ${(ticketData?.amount ?? 0).toFixed(2)}`;
      const userStr = String(ticketData?.userId || userId || 'N/A');

      const shareSubject = `Ticket: ${ticketData?.event || 'Event'}`;
      const shareBody =
`Here are my ticket details:

Event: ${ticketData?.event || 'Event'}
Date/Time: ${dateStr}
Location: ${locationStr}
Order ID: ${orderIdStr}
Status: ${statusStr}
Amount: ${amountStr}
User ID: ${userStr}

View ticket: ${fileName}
`;

      // Try Web Share API with file
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await (navigator as any).share({
            title: shareSubject,
            text: shareBody,
            files: [file]
          });
          // Log share to Firebase
          try {
            await addDoc(collection(db, 'ticketShares'), {
              userId,
              ticketId,
              method: 'web-share',
              timestamp: new Date().toISOString()
            });
          } catch (firestoreErr) {
            console.error('Failed to log share to Firestore:', firestoreErr);
            alert('Sharing succeeded, but logging to database failed.');
          }
          return;
        } catch (err) {
          // User may have cancelled, or sharing failed
          console.warn('Web Share API failed:', err);
          // Continue to mailto fallback
        }
      }

      // Fallback: log to Firestore BEFORE opening mailto
      try {
        await addDoc(collection(db, 'ticketShares'), {
          userId,
          ticketId,
          method: 'mailto',
          timestamp: new Date().toISOString()
        });
      } catch (firestoreErr) {
        console.error('Failed to log mailto share to Firestore:', firestoreErr);
        alert('Could not log your share to the database.');
      }

      // Now open mailto
      const mailto = `mailto:?subject=${encodeURIComponent(shareSubject)}&body=${encodeURIComponent(shareBody)}`;
      window.location.href = mailto;
      alert("Ticket details added to email. Please attach the ticket image using the 'Download' button.");
    } catch (e) {
      console.error('Share failed', e);
      alert('Sharing failed. Please use the Download button instead.');
    } finally {
      isShareLoading = false;
    }
  }


  // Removed: saveTicketOffline()
</script>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header -->
  <div class="sticky top-0 z-10 px-4 sm:px-6 lg:px-12 xl:px-16 py-6 border-b border-gray-100">
    <div class="flex items-center justify-between">
    <div class="flex items-center">
    <button
      on:click={async () => {
        isBackButtonLoading = true;
        try {
          await goto(`/user-dashboard/${userId}/profile/orders/tickets`);
        } finally {
          isBackButtonLoading = false;
        }
      }}
      disabled={isBackButtonLoading}
      class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
      aria-label="Back to My Tickets"
    >
      {#if isBackButtonLoading}
        <svg class="animate-spin w-6 h-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      {:else}
        <svg class="w-6 h-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      {/if}
    </button>
    <h1 class="text-xl font-bold text-gray-900 ml-1">Ticket Details</h1>
    </div>
    <div class="w-6"></div>
    </div>
  </div>

  {#if loading}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="max-w-md mx-auto">
      <div class="flex justify-center items-center h-64">
        <div class="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-500"></div>
      </div>
    </div>
    </div>
  {:else if error}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="max-w-md mx-auto text-center">
      <p class="text-red-500 mb-4">{error}</p>
      <button 
        on:click={async () => {
          try {
            isBackButtonLoading = true;
            await goto(`/user-dashboard/${userId}/profile`);
          } finally {
            isBackButtonLoading = false;
          }
        }} 
        disabled={isBackButtonLoading}
        class="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
      >
        {#if isBackButtonLoading}
          <svg class="animate-spin h-5 w-5 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span class="ml-2">Loading...</span>
        {:else}
          Back to Profile
        {/if}
      </button>
    </div>
    </div>
  {:else if ticketData}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="max-w-md mx-auto">
      <!-- Ticket Card -->
      <div class="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-200">
        <!-- Event Header -->
        <div class="bg-gradient-to-r from-green-600 to-green-700 p-6 text-white">
          <h2 class="text-xl font-bold mb-2">{ticketData.event}</h2>
          {#if eventData && eventData.locationName}
            <p class="text-green-100">{eventData.locationName}</p>
          {:else}
            <p class="text-green-100">Location information not available</p>
          {/if}
        </div>

        <!-- Ticket Details -->
        <div class="p-6">
          <!-- User ID -->
          <div class="mb-4">
            <p class="text-sm text-gray-500">User ID</p>
            <p class="text-gray-900 font-medium">{ticketData.userId}</p>
          </div>

          <!-- QR Code -->
          <div class="flex justify-center mb-6">
            <img 
              src={qrCodeDataUrl} 
              alt="Ticket QR Code" 
              class="w-80 h-80 border-4 border-green-600 rounded-lg"
            />
          </div>

          <!-- Event Date & Time -->
          {#if eventData && eventData.startDate}
            <div class="bg-gray-50 rounded-lg p-4 mb-6">
              <div class="text-center">
                <p class="text-sm text-gray-500">Start Date & Time</p>
                <p class="text-lg font-semibold text-gray-900">
                  {formatDate(eventData.startDate)}
                </p>
                <p class="text-md text-gray-700">
                  {formatTime(eventData.startDate)}
                </p>
              </div>
            </div>
          {:else}
            <div class="bg-gray-50 rounded-lg p-4 mb-6 text-center">
              <p class="text-gray-500">Event date information not available</p>
            </div>
          {/if}

          <!-- Ticket Info -->
          <div class="space-y-3 mb-6">
            <div class="flex justify-between">
                <span class="text-gray-500">Order ID:</span>
                <span class="font-medium">{ticketData.billplzId}</span>
            </div>
            <div class="flex justify-between items-center">
                <span class="text-gray-500">Status:</span>
                <span class={`px-2.5 py-0.5 text-xs font-medium rounded-full ${getStatusClass(ticketData.status)}`}>
                {getStatusDisplay(ticketData.status)}
                </span>
            </div>
            <div class="flex justify-between">
                <span class="text-gray-500">Amount:</span>
                <span class="font-medium">RM {ticketData.amount?.toFixed(2)}</span>
            </div>
          </div>



          <!-- Share and Download buttons - Full width -->
          <div class="space-y-3">
            <button
              on:click={shareTicket}
              disabled={isShareLoading}
              class="w-full bg-emerald-600 text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Share ticket"
            >
              {#if isShareLoading}
                <svg class="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Sharing...
              {:else}
                <!-- Share icon -->
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                    d="M8.684 13.342a3 3 0 100 4.243 3 3 0 000-4.243zm6.632-2.121l-6.632 2.12m6.632-2.12a3 3 0 100-4.243 3 3 0 000 4.243zm0 0l-6.632-2.122" />
                </svg>
                Share
              {/if}
            </button>

            <button
              on:click={downloadTicket}
              disabled={isDownloadLoading}
              class="w-full bg-blue-600 text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Download ticket image"
            >
              {#if isDownloadLoading}
                <svg class="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Downloading...
              {:else}
                <!-- Download icon -->
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                    d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download
              {/if}
            </button>
          </div>
        </div>
      </div>
    </div>
    </div>
  {:else}
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="max-w-md mx-auto text-center">
      <p class="text-red-500 mb-4">Ticket data not found</p>
      <button 
        on:click={async () => {
          try {
            isBackButtonLoading = true;
            await goto(`/user-dashboard/${userId}/profile`);
          } finally {
            isBackButtonLoading = false;
          }
        }}
        disabled={isBackButtonLoading}
        class="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
      >
        {#if isBackButtonLoading}
          <svg class="animate-spin h-5 w-5 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span class="ml-2">Loading...</span>
        {:else}
          Back to Profile
        {/if}
      </button>
    </div>
    </div>
  {/if}
</div>