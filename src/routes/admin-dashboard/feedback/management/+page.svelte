<!-- src\routes\admin-dashboard\feedback\management\+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';

  // Simple types
  interface ContactMessage {
    id: string;
    rating: number;
    category: string;
    urgency: 'low' | 'medium' | 'high' | 'critical';
    feedback: string;
    timestamp: string;
    page: string;
    email?: string;
    phone?: string;
    contactName?: string;
    resolved: boolean;
  }

  interface SimpleStats {
    totalMessages: number;
    contactMessages: number;
    supportMessages: number;
    unresolvedCount: number;
  }

  // Simple state
  let messages: ContactMessage[] = [];
  let stats: SimpleStats = {
    totalMessages: 0,
    contactMessages: 0,
    supportMessages: 0,
    unresolvedCount: 0
  };
  let loading = true;
  let filter = 'all'; // 'all', 'contact', 'support', 'unresolved'

  // Load data
  onMount(async () => {
    await loadMessages();
  });

  async function loadMessages() {
    try {
      loading = true;
      const response = await fetch('/api/feedback');
      
      if (response.ok) {
        const data = await response.json();
        messages = data.feedback || [];
        calculateStats();
      }
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      loading = false;
    }
  }

  function calculateStats() {
    stats.totalMessages = messages.length;
    stats.contactMessages = messages.filter(item => item.category === 'contact').length;
    stats.supportMessages = messages.filter(item => item.category === 'support').length;
    stats.unresolvedCount = messages.filter(item => !item.resolved).length;
  }

  // Simple filtering
  $: filteredMessages = (() => {
    switch (filter) {
      case 'contact':
        return messages.filter(item => item.category === 'contact');
      case 'support':
        return messages.filter(item => item.category === 'support');
      case 'unresolved':
        return messages.filter(item => !item.resolved);
      default:
        return messages;
    }
  })();

  // Mark as resolved
  async function markResolved(id: string) {
    // Update locally first for instant feedback
    messages = messages.map(item => 
      item.id === id ? { ...item, resolved: true } : item
    );
    calculateStats();
    
    // Then send to server
    try {
      await fetch(`/api/feedback/${id}/resolve`, { method: 'PATCH' });
    } catch (error) {
      console.error('Error marking as resolved:', error);
      // Revert on error
      await loadMessages();
    }
  }

  // Export simple CSV
  function exportData() {
    const csv = [
      'ID,Date,Category,Name,Email,Message,Status',
      ...filteredMessages.map(item => 
        `${item.id},${item.timestamp},${item.category},${item.contactName || 'N/A'},${item.email || 'N/A'},"${item.feedback.replace(/"/g, '""')}",${item.resolved ? 'Resolved' : 'Open'}`
      )
    ].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'contact-messages-export.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function formatDate(timestamp: string): string {
    return new Date(timestamp).toLocaleDateString() + ' ' + 
           new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
</script>

<svelte:head>
  <title>City Services - Message Management</title>
</svelte:head>

<div class="bg-gray-50 min-h-screen">
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-10 pt-28">
    <!-- Header -->
    <div class="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">Message Management</h1>
        <p class="text-gray-600 mt-1">Track and manage contact messages and support requests</p>
      </div>
      
      <div class="flex items-center gap-3">
        <button
          class="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          on:click={loadMessages}
        >
          <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
        
        <button
          class="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          on:click={exportData}
          disabled={filteredMessages.length === 0}
        >
          <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Export CSV
        </button>
      </div>
    </div>

    <!-- Contact & Support Statistics -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
      <!-- Total Messages -->
      <button 
        type="button"
        class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
        class:border-gray-500={filter === 'all'}
        class:bg-gray-50={filter === 'all'}
        class:border-gray-200={filter !== 'all'}
        on:click={() => filter = 'all'}
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-medium text-gray-600 group-hover:text-gray-700 transition-colors">Total Messages</p>
            <p class="text-2xl font-bold text-gray-900 group-hover:text-gray-800 transition-colors">{stats.totalMessages}</p>
          </div>
          <div class="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center group-hover:bg-gray-200 transition-colors">
            <svg class="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-3.582 8-8 8a8.955 8.955 0 01-4.126-.98L3 20l1.98-5.874A8.955 8.955 0 013 12c0-4.418 3.582-8 8-8s8 3.582 8 8z" />
            </svg>
          </div>
        </div>
        {#if filter === 'all'}
          <div class="absolute -top-1 -right-1 w-5 h-5 bg-gray-500 rounded-full flex items-center justify-center">
            <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        {/if}
      </button>

      <!-- Contact Messages -->
      <button 
        type="button"
        class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
        class:border-blue-500={filter === 'contact'}
        class:bg-blue-50={filter === 'contact'}
        class:border-gray-200={filter !== 'contact'}
        on:click={() => filter = 'contact'}
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-medium text-gray-600 group-hover:text-blue-600 transition-colors">Contact Messages</p>
            <p class="text-2xl font-bold text-gray-900 group-hover:text-blue-700 transition-colors">{stats.contactMessages}</p>
          </div>
          <div class="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center group-hover:bg-blue-100 transition-colors">
            <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
        </div>
        {#if filter === 'contact'}
          <div class="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
            <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        {/if}
      </button>

      <!-- Support Requests -->
      <button 
        type="button"
        class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
        class:border-purple-500={filter === 'support'}
        class:bg-purple-50={filter === 'support'}
        class:border-gray-200={filter !== 'support'}
        on:click={() => filter = 'support'}
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-medium text-gray-600 group-hover:text-purple-600 transition-colors">Support Requests</p>
            <p class="text-2xl font-bold text-gray-900 group-hover:text-purple-700 transition-colors">{stats.supportMessages}</p>
          </div>
          <div class="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center group-hover:bg-purple-100 transition-colors">
            <svg class="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
        </div>
        {#if filter === 'support'}
          <div class="absolute -top-1 -right-1 w-5 h-5 bg-purple-500 rounded-full flex items-center justify-center">
            <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        {/if}
      </button>


      <!-- Unresolved Count -->
      <button 
        type="button"
        class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
        class:border-yellow-500={filter === 'unresolved'}
        class:bg-yellow-50={filter === 'unresolved'}
        class:border-gray-200={filter !== 'unresolved'}
        on:click={() => filter = 'unresolved'}
      >
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-medium text-gray-600 group-hover:text-yellow-600 transition-colors">Unresolved</p>
            <p class="text-2xl font-bold text-gray-900 group-hover:text-yellow-700 transition-colors">{stats.unresolvedCount}</p>
          </div>
          <div class="w-8 h-8 bg-yellow-50 rounded-lg flex items-center justify-center group-hover:bg-yellow-100 transition-colors">
            <svg class="w-4 h-4 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
        {#if filter === 'unresolved'}
          <div class="absolute -top-1 -right-1 w-5 h-5 bg-yellow-500 rounded-full flex items-center justify-center">
            <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        {/if}
      </button>
    </div>

    <!-- Filter Display -->
    <div class="mb-6 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <h3 class="text-lg font-semibold text-gray-900">
          {#if filter === 'all'}All Messages
          {:else if filter === 'contact'}Contact Messages
          {:else if filter === 'support'}Support Requests
          {:else if filter === 'unresolved'}Unresolved Messages
          {/if}
        </h3>
        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
          {filteredMessages.length} {filteredMessages.length === 1 ? 'item' : 'items'}
        </span>
      </div>
    </div>

    <!-- Messages List -->
    {#if loading}
      <div class="flex justify-center py-8">
        <div class="inline-block w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <div class="ml-3 text-gray-600">Loading messages...</div>
      </div>
    {:else if filteredMessages.length === 0}
      <div class="bg-white rounded-xl shadow-sm p-8 text-center border border-gray-100">
        <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-3.582 8-8 8a8.955 8.955 0 01-4.126-.98L3 20l1.98-5.874A8.955 8.955 0 013 12c0-4.418 3.582-8 8-8s8 3.582 8 8z" />
        </svg>
        <h3 class="mt-2 text-lg font-medium text-gray-900">No messages found</h3>
        <p class="mt-1 text-sm text-gray-500">
          {#if filter !== 'all'}
            Try adjusting your filter or check back later.
          {:else}
            No messages have been submitted yet.
          {/if}
        </p>
      </div>
    {:else}
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <!-- Table Header -->
        <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
          <div class="grid grid-cols-12 gap-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
            <div class="col-span-4">Message & Email</div>
            <div class="col-span-2">Name</div>
            <div class="col-span-2">Category</div>
            <div class="col-span-2">Date</div>
            <div class="col-span-2">Status & Actions</div>
          </div>
        </div>

        <!-- Table Body -->
        <div class="divide-y divide-gray-200">
          {#each filteredMessages as item (item.id)}
            <div class="px-6 py-4 hover:bg-gray-50 transition-colors">
              <div class="grid grid-cols-12 gap-4">
                <!-- Message & Email -->
                <div class="col-span-4">
                  <div class="text-sm font-medium text-gray-900 mb-1">
                    {item.feedback.length > 100 ? item.feedback.substring(0, 100) + '...' : item.feedback}
                  </div>
                  {#if item.email}
                    <div class="text-xs text-gray-500">{item.email}</div>
                  {/if}
                  {#if item.phone}
                    <div class="text-xs text-gray-500">📞 {item.phone}</div>
                  {/if}
                </div>

                <!-- Name -->
                <div class="col-span-2">
                  <div class="text-sm text-gray-900">
                    {item.contactName || 'Anonymous'}
                  </div>
                </div>

                <!-- Category -->
                <div class="col-span-2">
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize {item.category === 'contact' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}">
                    {item.category}
                  </span>
                </div>

                <!-- Date -->
                <div class="col-span-2">
                  <div class="text-sm text-gray-900">
                    {formatDate(item.timestamp)}
                  </div>
                </div>

                <!-- Status & Actions -->
                <div class="col-span-2">
                  <div class="flex items-center gap-2">
                    {#if item.resolved}
                      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        ✓ Resolved
                      </span>
                    {:else}
                      <button 
                        on:click={() => markResolved(item.id)}
                        class="inline-flex items-center px-2.5 py-1 border border-transparent text-xs font-medium rounded text-pink-700 bg-pink-100 hover:bg-pink-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-pink-500 transition-colors"
                      >
                        Resolve
                      </button>
                    {/if}
                  </div>
                </div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

  </div>
</div>
