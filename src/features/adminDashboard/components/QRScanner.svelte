<script lang="ts">
  import { onMount, onDestroy } from 'svelte';

  let scanner: any = null;
  let scanResult: string | null = null;
  let message: string | null = null;
  let error: string | null = null;

  async function verifyTicket(qrData: string) {
    try {
      const res = await fetch('/api/verify-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrData })
      });
      const result = await res.json();
      if (result.status === 'completed') {
        message = 'This ticket has already been scanned!';
      } else if (result.status === 'pending' || result.status === 'paid') {
        message = 'Enjoy your event! Your ticket is now marked as completed.';
      } else {
        message = 'Invalid ticket!';
      }
    } catch (e) {
      error = 'Verification failed.';
    }
  }

  onMount(() => {
    let isMounted = true;
    import('html5-qrcode').then(({ Html5Qrcode }) => {
      scanner = new Html5Qrcode("qr-reader");
      scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 250 },
        (decodedText: string) => {
          if (isMounted && !scanResult) {
            scanResult = decodedText;
            scanner.stop();
            verifyTicket(decodedText);
          }
        }
      ).catch(() => {
        error = 'Camera error';
      });
    });

    onDestroy(() => {
      isMounted = false;
      if (scanner) {
        scanner.stop().catch(() => {});
      }
    });
  });
</script>

<div>
  <h2 class="text-lg font-bold mb-2">QR Code Scanner</h2>
  <div id="qr-reader" style="width:300px;height:300px;"></div>
  {#if message}
    <div class="mt-4 p-2 bg-green-100 rounded">{message}</div>
  {/if}
  {#if error}
    <div class="mt-2 p-2 bg-red-100 rounded text-red-700">{error}</div>
  {/if}
</div>