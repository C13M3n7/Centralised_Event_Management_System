<!-- My Tickets -->
 <script>
    import Receipt from '$features/shared/components/Receipt.svelte';
    import Invoice from '$features/shared/components/Invoice.svelte';
    import { tick } from 'svelte';
  
    let showReceipt = false;
    let showInvoice = false;
    let isGeneratingPDF = false;
  
    function openReceipt() {
      showReceipt = true;
      showInvoice = false;
    }
  
    function openInvoice() {
      showInvoice = true;
      showReceipt = false;
    }
  
    function goBack() {
      showReceipt = false;
    }
  
    async function downloadReceipt() {
      isGeneratingPDF = true;
      try {
        const html2pdf = (await import('html2pdf.js')).default;
        const options = {
          margin: 0.5,
          filename: 'order-receipt.pdf',
          image: { 
            type: 'jpeg', 
            quality: 0.98 
          },
          html2canvas: { 
            scale: 2,
            useCORS: true,
            allowTaint: true,
            logging: true,
            letterRendering: true
          },
          jsPDF: { 
            unit: 'in', 
            format: 'letter', 
            orientation: 'portrait' 
          }
        };
        
        await tick();
        
        const element = document.getElementById('receipt-content');
        if (element) {
          await html2pdf().set(options).from(element).save();
        } else {
          console.error('Receipt element not found');
          alert('Receipt content not found. Please try again.');
        }
      } catch (error) {
        console.error('Error generating PDF:', error);
        alert('Failed to generate PDF. Please try again.');
      } finally {
        isGeneratingPDF = false;
      }
    }
  
    function shareReceipt() {
      if (navigator.share) {
        navigator.share({
          title: 'Order Receipt',
          text: 'Here is your order receipt from Izakaya SDN. BHD.',
          url: window.location.href
        }).catch(err => console.error('Share failed:', err));
      } else {
        alert('Web Share API not supported on this browser.');
      }
    }
  </script>
  
  <div class="flex justify-center gap-5 my-5">
    <button 
      class="text-lg font-bold py-3 px-8 rounded-xl bg-gradient-to-r from-orange-500 to-pink-600 text-white shadow-lg transition-all duration-300 hover:translate-y-1 hover:shadow-2xl active:translate-y-0 active:shadow-sm" 
      on:click={openReceipt}
    >
      View Receipt
    </button>
    <button 
      class="text-lg font-bold py-3 px-8 rounded-xl bg-gradient-to-r from-orange-500 to-pink-600 text-white shadow-lg transition-all duration-300 hover:translate-y-1 hover:shadow-2xl active:translate-y-0 active:shadow-sm" 
      on:click={openInvoice}
    >
      Request E-Invoice
    </button>
  </div>
  
  {#if showReceipt}
    <Receipt 
      {goBack} 
      downloadReceipt={downloadReceipt} 
      {shareReceipt} 
    />
  {/if}
  
  {#if showInvoice}
    <Invoice />
  {/if}