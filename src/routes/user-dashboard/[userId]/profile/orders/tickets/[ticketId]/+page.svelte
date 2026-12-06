<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    
    // Sample data - replace with actual data loading
    const ticket = {
      id: $page.params.ticketId,
      orderNumber: 'TKT-789456',
      event: {
        name: 'Harvest Fusion Festival 2025',
        date: 'November 15, 2025',
        time: '6:00 PM - 11:00 PM',
        venue: 'Central Park Pavilion',
        address: '123 Park Avenue, New York',
        image: '/images/events/harvest-festival.jpg'
      },
      type: 'General Admission',
      price: 45.00,
      quantity: 2,
      total: 90.00,
      purchasedOn: 'October 10, 2025',
      status: 'Confirmed',
      qrCode: '/images/qr-code-sample.png'
    };
  
    function downloadTicket() {
      // Implement download logic
      alert('Ticket downloaded successfully!');
    }
  
    function submitFeedback() {
      goto(`/profile/tickets/${ticket.id}/feedback`);
    }
  </script>
  
  <div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
    <!-- Header -->
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex items-center">
      <button 
        on:click={() => goto('/profile/tickets')}
        class="p-2 -ml-2 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Back to My Tickets">
        <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
      <h1 class="text-xl font-bold text-gray-900 ml-1">My Tickets</h1>
      </div>
    </div>
  
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">
      <!-- Event Card -->
      <div class="bg-white rounded-xl shadow-sm overflow-hidden mb-6">
        <div class="relative h-48">
          <img 
            src={ticket.event.image} 
            alt={ticket.event.name}
            class="w-full h-full object-cover"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent"></div>
          <div class="absolute bottom-0 left-0 right-0 p-4">
            <h2 class="text-xl font-bold text-white">{ticket.event.name}</h2>
            <p class="text-white/90 text-sm">{ticket.event.date} • {ticket.event.time}</p>
          </div>
        </div>
        
        <!-- Ticket Info -->
        <div class="p-5">
          <div class="flex justify-between items-start mb-4">
            <div>
              <h3 class="font-medium text-gray-900">{ticket.type}</h3>
              <p class="text-gray-500 text-sm">Order #{ticket.orderNumber}</p>
            </div>
            <span class="text-xs font-medium bg-green-100 text-green-800 px-2 py-1 rounded-full">
              {ticket.status}
            </span>
          </div>
          
          <!-- QR Code -->
          <div class="border border-gray-100 rounded-lg p-4 mb-5 flex flex-col items-center">
            <img 
              src={ticket.qrCode} 
              alt="Ticket QR Code"
              class="w-40 h-40 mb-3"
            />
            <p class="text-xs text-gray-500 text-center">Scan this code at entry</p>
          </div>
          
          <!-- Details -->
          <div class="space-y-4">
            <div>
              <h4 class="text-xs font-medium text-gray-500 mb-1">VENUE</h4>
              <p class="text-gray-900">{ticket.event.venue}</p>
              <p class="text-gray-500 text-sm">{ticket.event.address}</p>
            </div>
            
            <div class="grid grid-cols-2 gap-4">
              <div>
                <h4 class="text-xs font-medium text-gray-500 mb-1">DATE & TIME</h4>
                <p class="text-gray-900">{ticket.event.date}</p>
                <p class="text-gray-500 text-sm">{ticket.event.time}</p>
              </div>
              
              <div>
                <h4 class="text-xs font-medium text-gray-500 mb-1">ORDER DETAILS</h4>
                <p class="text-gray-900">{ticket.quantity} × ${ticket.price.toFixed(2)}</p>
                <p class="text-gray-500 text-sm">Purchased on {ticket.purchasedOn}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
  
      <!-- Actions -->
      <div class="space-y-3">
        <button 
          on:click={downloadTicket}
          class="w-full py-3 bg-gray-900 text-white rounded-lg font-medium hover:bg-gray-800 transition-colors"
        >
          Download Ticket
        </button>
        <button 
          on:click={submitFeedback}
          class="w-full py-3 bg-white border border-gray-200 text-gray-900 rounded-lg font-medium hover:bg-gray-50 transition-colors"
        >
          Share Feedback
        </button>
      </div>
    </div>
  </div>