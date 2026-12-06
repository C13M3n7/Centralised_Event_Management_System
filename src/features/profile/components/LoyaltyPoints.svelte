<!-- Loyalty/Rewards Balance & Usage -->
 <script lang="ts">
  import { onMount } from 'svelte';
  import { authStore } from '$features/authentication/stores/authStore';
  import { 
    getLoyaltyBalance, 
    getLoyaltyTransactions,
    pointsToMoneyDynamic,
    getClosestExpiringPoints,
    getDaysUntilExpiry,
    type LoyaltyPointsAccount,
    type LoyaltyTransaction
  } from '../services/loyaltyPointsService';
  import { LoyaltyPointsConfigService } from '$features/adminDashboard/services/loyaltyConfigService';
  import { get } from 'svelte/store';

  let isLoading = true;
  let activeTab: 'all' | 'earned' | 'redeemed' = 'all';
  let pointsHistory: LoyaltyTransaction[] = [];
  let loyaltyAccount: LoyaltyPointsAccount | null = null;
  let groupedHistory = new Map<string, LoyaltyTransaction[]>();
  let error: string | null = null;
  let pointsValue = 0;
  let systemActive = true;
  let expiringPoints = 0;
  let expiryDate: Date | null = null;
  let daysUntilExpiry = -1;

  // Pagination
  let currentPage = 1;
  const itemsPerPage = 2;
  $: totalPages = Math.ceil(Array.from(groupedHistory.entries()).length / itemsPerPage);
  $: paginatedHistory = Array.from(groupedHistory.entries()).slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  function nextPage() {
    if (currentPage < totalPages) currentPage++;
  }

  function prevPage() {
    if (currentPage > 1) currentPage--;
  }

  function goToPage(page: number) {
    currentPage = page;
  }

  // Reset to page 1 when tab changes
  $: if (activeTab) {
    currentPage = 1;
  }

  onMount(async () => {
    try {
      const auth = get(authStore);
      if (!auth?.user?.uid) {
        error = 'User not authenticated';
        isLoading = false;
        return;
      }

      // Check if loyalty system is active
      const config = await LoyaltyPointsConfigService.getConfig();
      systemActive = config.isActive;

      if (!systemActive) {
        isLoading = false;
        return;
      }

      // Load account balance, transaction history, and closest expiring points
      const [account, transactions, expiring] = await Promise.all([
        getLoyaltyBalance(auth.user.uid),
        getLoyaltyTransactions(auth.user.uid),
        getClosestExpiringPoints(auth.user.uid)
      ]);

      loyaltyAccount = account;
      pointsHistory = transactions;
      expiringPoints = expiring.expiringPoints;
      expiryDate = expiring.expiryDate;
      daysUntilExpiry = expiring.daysUntilExpiry;
      
      groupByDate();
      
      // Calculate points value using dynamic configuration
      if (loyaltyAccount) {
        pointsValue = await pointsToMoneyDynamic(loyaltyAccount.availablePoints);
      }
      
      isLoading = false;
    } catch (err) {
      console.error('Error loading loyalty data:', err);
      error = err instanceof Error ? err.message : 'Failed to load loyalty data';
      isLoading = false;
    }
  });

  function formatDate(date: Date): string {
    return date.toLocaleDateString('en-GB', {
      weekday: 'short',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  function formatTime(date: Date): string {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function groupByDate() {
    groupedHistory = new Map();

    // Apply tab filter
    const filteredTransactions = pointsHistory.filter(tx => {
      if (activeTab === 'earned') return tx.type === 'earned' || tx.type === 'bonus';
      if (activeTab === 'redeemed') return tx.type === 'redeemed';
      return true;
    });

    // Sort by date (newest first)
    const sorted = [...filteredTransactions].sort((a, b) => {
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    for (const tx of sorted) {
      const key = formatDate(tx.createdAt);
      if (!groupedHistory.has(key)) {
        groupedHistory.set(key, []);
      }
      groupedHistory.get(key)?.push(tx);
    }
  }

  function setTab(tab: typeof activeTab) {
    activeTab = tab;
    groupByDate();
  }

  function formatExpiryDate(date: Date): string {
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${day}/${month}`;
  }
</script>

<div class="space-y-6">
  <!-- System Disabled Notice -->
  {#if !systemActive && !isLoading}
    <div class="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
      <div class="flex flex-col items-center space-y-3">
        <div class="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
          <svg class="w-6 h-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
        </div>
        <div>
          <h3 class="text-lg font-medium text-gray-900">Loyalty Points Temporarily Disabled</h3>
          <p class="text-sm text-gray-600 mt-1">
            The loyalty points system is currently disabled by the administrator. 
            Your existing points are safe and will be available when the system is re-enabled.
          </p>
        </div>
      </div>
    </div>
  {:else if !systemActive}
    <!-- Loading state when system is disabled -->
    <div class="text-center py-4">
      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-300 mx-auto"></div>
    </div>
  {/if}

  <!-- Simple Points Display -->
  {#if loyaltyAccount && !isLoading && systemActive}
    <div class="text-center py-4 px-6">
      <p class="text-lg font-semibold text-gray-900">Available Points: {loyaltyAccount.availablePoints}</p>
      <p class="text-sm text-gray-600">Worth RM{pointsValue.toFixed(2)}</p>
      
      <!-- Points Expiry Information -->
      {#if expiringPoints > 0 && daysUntilExpiry >= 0}
        <div class="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <div class="flex items-center justify-center text-amber-800">
            <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <span class="text-sm font-medium">Points Expiring Soon</span>
          </div>
          <p class="text-sm text-amber-700 mt-1">
            {#if daysUntilExpiry === 0}
              <span class="font-semibold">{expiringPoints} points</span> expire today!
            {:else if daysUntilExpiry === 1}
              <span class="font-semibold">{expiringPoints} points</span> expire tomorrow
            {:else}
              <span class="font-semibold">{expiringPoints} points</span> expire in {daysUntilExpiry} days
            {/if}
          </p>
          {#if expiryDate}
            <p class="text-xs text-amber-600 mt-1">
              Expires on: {formatExpiryDate(expiryDate)}
            </p>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  <!-- Tab Navigation -->
  {#if systemActive}
  <div class="border-b border-gray-200">
    <div class="px-4 sm:px-6 grid grid-cols-3 w-full gap-1">
      <button
        class={`w-full text-center px-2 sm:px-4 py-3 font-medium text-xs sm:text-sm focus:outline-none transition-colors ${activeTab === 'all' ? 'text-yellow-600 border-b-2 border-yellow-600 bg-yellow-50/30' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
        on:click={() => setTab('all')}
      >
        All
      </button>
      <button
        class={`w-full text-center px-2 sm:px-4 py-3 font-medium text-xs sm:text-sm focus:outline-none transition-colors ${activeTab === 'earned' ? 'text-yellow-600 border-b-2 border-yellow-600 bg-yellow-50/30' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
        on:click={() => setTab('earned')}
      >
        Received
      </button>
      <button
        class={`w-full text-center px-2 sm:px-4 py-3 font-medium text-xs sm:text-sm focus:outline-none transition-colors ${activeTab === 'redeemed' ? 'text-yellow-600 border-b-2 border-yellow-600 bg-yellow-50/30' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
        on:click={() => setTab('redeemed')}
      >
        Spent
      </button>
    </div>
  </div>

  <!-- Transactions -->
  {#if !isLoading && !error && pointsHistory.length > 0}
  <div class="space-y-8">
    {#each paginatedHistory as [dateStr, transactions]}
      <div>
        <!-- Date section with consistent padding -->
        <div class="bg-gray-200 py-2">
          <h3 class="text-md font-semibold text-gray-700 px-6">
            {formatDate(new Date(dateStr))}
          </h3>
        </div>
        
        
        
        <!-- Transaction list for each date -->
        <div class="space-y-2">
          {#each transactions as tx (tx.id)}
            <div class="flex items-center justify-between px-6 py-2">
              <div class="flex flex-col gap-1">
                <div class="text-sm text-gray-600">{formatTime(tx.createdAt)}</div>
                <div class="font-medium text-gray-800">{tx.description}</div>
                <div class="text-xs text-gray-400">
                  {#if tx.type === 'earned' || tx.type === 'bonus'}
                    Points Earned
                  {:else if tx.type === 'redeemed'}
                    Points Redeemed
                  {:else}
                    {tx.type}
                  {/if}
                </div>
              </div>
              <div class="text-right font-semibold text-lg ml-4">
                <span class={tx.points > 0 ? 'text-green-600' : 'text-red-600'}>
                  {tx.points > 0 ? '+' : ''}{tx.points}p
                </span>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/each}
    
    <!-- Pagination Controls -->
    {#if totalPages > 1}
      <div class="flex items-center justify-center gap-2 py-4 px-6">
        <button
          on:click={prevPage}
          disabled={currentPage === 1}
          class="px-3 py-1 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Previous
        </button>
        
        <div class="flex gap-1">
          {#each Array(totalPages) as _, i}
            <button
              on:click={() => goToPage(i + 1)}
              class="w-8 h-8 text-sm font-medium rounded-md {currentPage === i + 1 
                ? 'bg-yellow-600 text-white' 
                : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'}"
            >
              {i + 1}
            </button>
          {/each}
        </div>
        
        <button
          on:click={nextPage}
          disabled={currentPage === totalPages}
          class="px-3 py-1 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    {/if}
  </div>
{:else if isLoading}
  <p class="text-sm text-gray-500 px-6 py-4">Loading...</p>
{:else if error}
  <p class="text-sm text-red-600 px-6 py-4">Error: {error}</p>
{:else}
  <p class="text-sm text-gray-500 px-6 py-4">No transaction history found.</p>
{/if}
{/if}

</div>