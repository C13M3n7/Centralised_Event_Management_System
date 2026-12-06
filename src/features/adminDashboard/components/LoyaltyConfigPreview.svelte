<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { LoyaltyPointsConfig } from '../services/loyaltyConfigService';
  import { LoyaltyPointsConfigService } from '../services/loyaltyConfigService';

  export let originalConfig: LoyaltyPointsConfig;
  export let newConfig: Partial<Omit<LoyaltyPointsConfig, 'id' | 'createdAt' | 'updatedAt' | 'lastModifiedBy'>>;
  export let show = false;

  const dispatch = createEventDispatcher();

  // Create a merged config for calculations
  $: mergedConfig = {
    ...originalConfig,
    ...newConfig
  } as LoyaltyPointsConfig;

  // Calculate differences
  $: changes = getConfigChanges(originalConfig, newConfig);
  $: hasChanges = changes.length > 0;

  function getConfigChanges(original: LoyaltyPointsConfig, updated: Partial<LoyaltyPointsConfig>) {
    const changes: Array<{
      field: string;
      label: string;
      oldValue: any;
      newValue: any;
      category: string;
    }> = [];

    const fieldMap = {
      // System Settings
      isActive: { label: 'System Active', category: 'System Settings' },
      
      // Earning Settings
      earningEnabled: { label: 'Points Earning Enabled', category: 'Points Earning' },
      earningRate: { label: 'Earning Rate (Points per RM)', category: 'Points Earning' },
      minimumSpend: { label: 'Minimum Spend (RM)', category: 'Points Earning' },
      
      // Redemption Settings
      redemptionEnabled: { label: 'Points Redemption Enabled', category: 'Points Redemption' },
      redemptionRate: { label: 'Redemption Rate (Points per RM)', category: 'Points Redemption' },
      minimumRedemption: { label: 'Minimum Redemption (Points)', category: 'Points Redemption' },
      maxRedemptionPercentage: { label: 'Max Redemption (% of bill)', category: 'Points Redemption' },
      
      // Tier Settings
      bronzeThreshold: { label: 'Bronze Tier (Points)', category: 'Tier Thresholds' },
      silverThreshold: { label: 'Silver Tier (Points)', category: 'Tier Thresholds' },
      goldThreshold: { label: 'Gold Tier (Points)', category: 'Tier Thresholds' },
      platinumThreshold: { label: 'Platinum Tier (Points)', category: 'Tier Thresholds' },
      
      // System Settings
      pointsExpiry: { label: 'Points Expiry (Days)', category: 'System Settings' },
      bonusMultiplier: { label: 'Bonus Multiplier', category: 'System Settings' }
    };

    for (const [field, config] of Object.entries(fieldMap)) {
      if (field in updated && original[field as keyof LoyaltyPointsConfig] !== updated[field as keyof typeof updated]) {
        changes.push({
          field,
          label: config.label,
          oldValue: original[field as keyof LoyaltyPointsConfig],
          newValue: updated[field as keyof typeof updated],
          category: config.category
        });
      }
    }

    return changes;
  }

  function formatValue(value: any, field: string): string {
    if (typeof value === 'boolean') {
      return value ? 'Enabled' : 'Disabled';
    }
    if (field === 'pointsExpiry' && value === 0) {
      return 'Never expire';
    }
    if (field.includes('Percentage')) {
      return `${value}%`;
    }
    if (field.includes('Rate') && field.includes('RM')) {
      return `${value} points`;
    }
    if (field.includes('RM')) {
      return `RM${value}`;
    }
    if (field.includes('Points')) {
      return `${value} points`;
    }
    return String(value);
  }

  function getChangeColor(category: string): string {
    const colors: Record<string, string> = {
      'System Settings': 'bg-purple-50 border-purple-200 text-purple-800',
      'Points Earning': 'bg-green-50 border-green-200 text-green-800',
      'Points Redemption': 'bg-blue-50 border-blue-200 text-blue-800',
      'Tier Thresholds': 'bg-yellow-50 border-yellow-200 text-yellow-800'
    };
    return colors[category] || 'bg-gray-50 border-gray-200 text-gray-800';
  }

  function getCategoryIcon(category: string): string {
    const icons: Record<string, string> = {
      'System Settings': 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
      'Points Earning': 'M12 6v6m0 0v6m0-6h6m-6 0H6',
      'Points Redemption': 'M20 12H4',
      'Tier Thresholds': 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z'
    };
    return icons[category] || 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z';
  }

  // Group changes by category
  $: changesByCategory = changes.reduce((acc, change) => {
    if (!acc[change.category]) {
      acc[change.category] = [];
    }
    acc[change.category].push(change);
    return acc;
  }, {} as Record<string, typeof changes>);

  function closePreview() {
    dispatch('close');
  }

  function confirmChanges() {
    dispatch('confirm');
  }

  // Calculate example scenarios with new config
  $: exampleEarningOld = LoyaltyPointsConfigService.calculatePointsEarned(50, originalConfig);
  $: exampleEarningNew = LoyaltyPointsConfigService.calculatePointsEarned(50, mergedConfig);
  
  $: exampleRedemptionOld = LoyaltyPointsConfigService.calculateCashValue(1000, originalConfig);
  $: exampleRedemptionNew = LoyaltyPointsConfigService.calculateCashValue(1000, mergedConfig);

  $: tierExampleOld = LoyaltyPointsConfigService.getUserTier(3000, originalConfig);
  $: tierExampleNew = LoyaltyPointsConfigService.getUserTier(3000, mergedConfig);
</script>

{#if show}
  <!-- Backdrop -->
  <div 
    class="fixed top-16 left-0 right-0 bottom-0 bg-black bg-opacity-50 z-40" 
    role="button" 
    tabindex="0"
    aria-label="Close preview"
    on:click={closePreview} 
    on:keydown={(e) => { if (e.key === 'Escape') closePreview(); }}
  ></div>
  
  <!-- Preview Modal -->
  <div class="fixed top-28 left-4 right-4 bottom-4 md:top-32 md:left-8 md:right-8 md:bottom-8 lg:top-36 lg:left-16 lg:right-16 lg:bottom-16 bg-white rounded-lg shadow-2xl z-50 flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50">
      <div>
        <h2 class="text-2xl font-bold text-gray-900">Configuration Changes Preview</h2>
        <p class="text-sm text-gray-600 mt-1">
          Review your changes before applying them to the loyalty system
        </p>
      </div>
      <button
        on:click={closePreview}
        class="p-2 hover:bg-white rounded-lg transition-colors"
        aria-label="Close preview modal"
      >
        <svg class="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-auto p-6">
      {#if !hasChanges}
        <div class="text-center py-12">
          <svg class="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h3 class="text-lg font-medium text-gray-900 mb-2">No Changes Detected</h3>
          <p class="text-gray-600">The current configuration matches the saved configuration.</p>
        </div>
      {:else}
        <div class="space-y-8">
          <!-- Summary Stats -->
          <div class="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-6">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">Change Summary</h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
              {#each Object.entries(changesByCategory) as [category, categoryChanges]}
                <div class="text-center">
                  <div class="text-2xl font-bold text-indigo-600">{categoryChanges.length}</div>
                  <div class="text-sm text-gray-600">{category}</div>
                </div>
              {/each}
            </div>
          </div>

          <!-- Detailed Changes -->
          <div class="space-y-6">
            <h3 class="text-lg font-semibold text-gray-900">Detailed Changes</h3>
            
            {#each Object.entries(changesByCategory) as [category, categoryChanges]}
              <div class="border border-gray-200 rounded-lg overflow-hidden">
                <div class="bg-gray-50 px-4 py-3 border-b border-gray-200">
                  <h4 class="font-medium text-gray-900 flex items-center">
                    <svg class="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="{getCategoryIcon(category)}" />
                    </svg>
                    {category}
                    <span class="ml-2 text-xs bg-gray-200 text-gray-700 px-2 py-1 rounded-full">
                      {categoryChanges.length} {categoryChanges.length === 1 ? 'change' : 'changes'}
                    </span>
                  </h4>
                </div>
                
                <div class="divide-y divide-gray-200">
                  {#each categoryChanges as change}
                    <div class="p-4 hover:bg-gray-50">
                      <div class="flex items-center justify-between">
                        <div class="flex-1">
                          <h5 class="font-medium text-gray-900">{change.label}</h5>
                          <div class="mt-2 flex items-center space-x-4 text-sm">
                            <div class="flex items-center space-x-2">
                              <span class="text-gray-500">From:</span>
                              <span class="px-2 py-1 bg-red-100 text-red-800 rounded text-xs font-medium">
                                {formatValue(change.oldValue, change.field)}
                              </span>
                            </div>
                            <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                            </svg>
                            <div class="flex items-center space-x-2">
                              <span class="text-gray-500">To:</span>
                              <span class="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium">
                                {formatValue(change.newValue, change.field)}
                              </span>
                            </div>
                          </div>
                        </div>
                        
                        <div class="ml-4">
                          <span class="{getChangeColor(change.category)} px-2 py-1 rounded text-xs font-medium border">
                            Modified
                          </span>
                        </div>
                      </div>
                    </div>
                  {/each}
                </div>
              </div>
            {/each}
          </div>

          <!-- Impact Examples -->
          <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
            <h3 class="text-lg font-semibold text-gray-900 mb-4 flex items-center">
              <svg class="w-5 h-5 text-yellow-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Impact Examples
            </h3>
            
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
              <!-- Earning Example -->
              {#if exampleEarningOld !== exampleEarningNew}
                <div class="bg-white rounded border p-4">
                  <h4 class="font-medium text-gray-900 mb-3">Points Earning (RM50 purchase)</h4>
                  <div class="space-y-2">
                    <div class="flex justify-between">
                      <span class="text-gray-600">Current:</span>
                      <span class="font-medium text-red-600">{exampleEarningOld} points</span>
                    </div>
                    <div class="flex justify-between">
                      <span class="text-gray-600">New:</span>
                      <span class="font-medium text-green-600">{exampleEarningNew} points</span>
                    </div>
                    <div class="border-t pt-2">
                      <div class="flex justify-between text-sm">
                        <span class="text-gray-500">Difference:</span>
                        <span class="font-medium {exampleEarningNew > exampleEarningOld ? 'text-green-600' : 'text-red-600'}">
                          {exampleEarningNew > exampleEarningOld ? '+' : ''}{exampleEarningNew - exampleEarningOld} points
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              {/if}

              <!-- Redemption Example -->
              {#if exampleRedemptionOld !== exampleRedemptionNew}
                <div class="bg-white rounded border p-4">
                  <h4 class="font-medium text-gray-900 mb-3">Points Redemption (1000 points)</h4>
                  <div class="space-y-2">
                    <div class="flex justify-between">
                      <span class="text-gray-600">Current:</span>
                      <span class="font-medium text-red-600">RM{exampleRedemptionOld.toFixed(2)}</span>
                    </div>
                    <div class="flex justify-between">
                      <span class="text-gray-600">New:</span>
                      <span class="font-medium text-green-600">RM{exampleRedemptionNew.toFixed(2)}</span>
                    </div>
                    <div class="border-t pt-2">
                      <div class="flex justify-between text-sm">
                        <span class="text-gray-500">Difference:</span>
                        <span class="font-medium {exampleRedemptionNew > exampleRedemptionOld ? 'text-green-600' : 'text-red-600'}">
                          {exampleRedemptionNew > exampleRedemptionOld ? '+' : ''}RM{(exampleRedemptionNew - exampleRedemptionOld).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              {/if}

              <!-- Tier Example -->
              {#if tierExampleOld !== tierExampleNew}
                <div class="bg-white rounded border p-4">
                  <h4 class="font-medium text-gray-900 mb-3">User Tier (3000 points)</h4>
                  <div class="space-y-2">
                    <div class="flex justify-between">
                      <span class="text-gray-600">Current:</span>
                      <span class="font-medium text-red-600 capitalize">{tierExampleOld}</span>
                    </div>
                    <div class="flex justify-between">
                      <span class="text-gray-600">New:</span>
                      <span class="font-medium text-green-600 capitalize">{tierExampleNew}</span>
                    </div>
                    <div class="border-t pt-2">
                      <div class="text-sm text-gray-500">
                        Tier change detected
                      </div>
                    </div>
                  </div>
                </div>
              {/if}
            </div>
          </div>

          <!-- System Impact Warning -->
          {#if changes.some(change => change.field === 'isActive' && !change.newValue)}
            <div class="bg-red-50 border border-red-200 rounded-lg p-6">
              <div class="flex items-start">
                <svg class="w-6 h-6 text-red-600 mt-0.5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                <div>
                  <h4 class="text-lg font-medium text-red-800 mb-2">System Deactivation Warning</h4>
                  <p class="text-red-700">
                    You are about to disable the entire loyalty points system. This will prevent users from earning or spending points until re-enabled. 
                    Existing points will remain but be unusable.
                  </p>
                </div>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Footer -->
    <div class="border-t border-gray-200 px-6 py-4 bg-gray-50">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <span class="text-sm text-gray-600">
            {changes.length} {changes.length === 1 ? 'change' : 'changes'} detected
          </span>
          {#if hasChanges}
            <div class="flex items-center space-x-2">
              <div class="w-2 h-2 bg-green-500 rounded-full"></div>
              <span class="text-xs text-green-700 font-medium">Ready to apply</span>
            </div>
          {/if}
        </div>
        
        <div class="flex items-center space-x-3">
          <button
            on:click={closePreview}
            class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500"
          >
            Cancel
          </button>
          
          {#if hasChanges}
            <button
              on:click={confirmChanges}
              class="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            >
              Apply Changes
            </button>
          {:else}
            <button
              on:click={closePreview}
              class="px-6 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 font-medium"
            >
              Close
            </button>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}