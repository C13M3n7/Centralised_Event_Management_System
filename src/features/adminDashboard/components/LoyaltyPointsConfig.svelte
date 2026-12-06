<script lang="ts">
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { 
    LoyaltyPointsConfigService,
    type LoyaltyPointsConfig 
  } from '../services/loyaltyConfigService';
  import { authStore } from '$features/authentication/stores/authStore';
  import { get } from 'svelte/store';
  import LoyaltyConfigPreview from './LoyaltyConfigPreview.svelte';

  let config: LoyaltyPointsConfig | null = null;
  let originalConfig: LoyaltyPointsConfig | null = null;
  let isLoading = true;
  let isSaving = false;
  let error: string | null = null;
  let showResetConfirmation = false;
  let showPreview = false;

  // Form state
  let formData = {
    // Earning settings
    earningRate: 1,
    minimumSpend: 1,
    earningEnabled: true,
    
    // Spending settings
    redemptionRate: 100,
    minimumRedemption: 100,
    maxRedemptionPercentage: 50,
    redemptionEnabled: true,
    
    // Tier settings
    bronzeThreshold: 0,
    silverThreshold: 1000,
    goldThreshold: 5000,
    platinumThreshold: 10000,
    
    // System settings
    pointsExpiry: 0,
    bonusMultiplier: 1,
    isActive: true
  };

  onMount(async () => {
    await loadConfig();
  });

  async function loadConfig() {
    try {
      isLoading = true;
      config = await LoyaltyPointsConfigService.getConfig();
      
      // Store original config for comparison
      originalConfig = { ...config };
      
      // Populate form with current config
      formData = {
        earningRate: config.earningRate,
        minimumSpend: config.minimumSpend,
        earningEnabled: config.earningEnabled,
        redemptionRate: config.redemptionRate,
        minimumRedemption: config.minimumRedemption,
        maxRedemptionPercentage: config.maxRedemptionPercentage,
        redemptionEnabled: config.redemptionEnabled,
        bronzeThreshold: config.bronzeThreshold,
        silverThreshold: config.silverThreshold,
        goldThreshold: config.goldThreshold,
        platinumThreshold: config.platinumThreshold,
        pointsExpiry: config.pointsExpiry,
        bonusMultiplier: config.bonusMultiplier,
        isActive: config.isActive
      };
      
      error = null;
    } catch (err) {
      console.error('Error loading loyalty config:', err);
      error = err instanceof Error ? err.message : 'Failed to load configuration';
    } finally {
      isLoading = false;
    }
  }

  async function saveConfig() {
    // If there are changes, show preview first
    if (hasChanges && originalConfig) {
      showPreview = true;
      return;
    }
    
    // If no changes, just show a message
    if (!hasChanges) {
      toast.info('No changes to save');
      return;
    }
  }

  async function actualSave() {
    try {
      isSaving = true;
      const auth = get(authStore);
      const modifiedBy = auth?.user?.email || 'admin';
      
      await LoyaltyPointsConfigService.updateConfig(formData, modifiedBy);
      await loadConfig(); // Reload to get updated timestamps
      
      toast.success('Loyalty points configuration updated successfully!');
    } catch (err) {
      console.error('Error saving config:', err);
      toast.error('Failed to save configuration');
    } finally {
      isSaving = false;
    }
  }



  function closePreview() {
    showPreview = false;
  }

  async function confirmPreviewChanges() {
    showPreview = false;
    await actualSave();
  }

  // Check if there are any changes from original config
  $: hasChanges = originalConfig && Object.keys(formData).some(key => 
    formData[key as keyof typeof formData] !== originalConfig![key as keyof LoyaltyPointsConfig]
  );

  async function resetToDefaults() {
    try {
      isSaving = true;
      const auth = get(authStore);
      const modifiedBy = auth?.user?.email || 'admin';
      
      await LoyaltyPointsConfigService.resetToDefaults(modifiedBy);
      await loadConfig();
      
      toast.success('Configuration reset to defaults');
      showResetConfirmation = false;
    } catch (err) {
      console.error('Error resetting config:', err);
      toast.error('Failed to reset configuration');
    } finally {
      isSaving = false;
    }
  }

  // Calculated examples based on current form values
  $: exampleEarning = LoyaltyPointsConfigService.calculatePointsEarned(50, {
    ...formData,
    id: 'temp',
    createdAt: new Date(),
    updatedAt: new Date(),
    lastModifiedBy: 'temp'
  } as LoyaltyPointsConfig);

  $: exampleRedemption = LoyaltyPointsConfigService.calculateCashValue(1000, {
    ...formData,
    id: 'temp',
    createdAt: new Date(),
    updatedAt: new Date(),
    lastModifiedBy: 'temp'
  } as LoyaltyPointsConfig);
</script>

<div class="bg-white rounded-lg shadow-sm border border-gray-200">
  <!-- Header -->
  <div class="px-6 py-4 border-b border-gray-200">
    <div class="flex items-center justify-between">
        <div>
          {#if config}
            <p class="text-xs text-gray-500">
              Last updated: {config.updatedAt.toLocaleString()} by {config.lastModifiedBy}
            </p>
          {/if}
        </div>
        
        {#if hasChanges}
          <div class="flex items-center space-x-2 text-sm">
            <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span class="text-blue-700 font-medium">Click "Save Configuration" to review changes before applying</span>
          </div>
        {/if}
      </div>
    </div>

    <!-- System-Wide Loyalty Points Toggle -->
    {#if !isLoading && !error}
      <div class="px-6 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-3">
            <div class="flex-shrink-0">
              {#if formData.isActive}
                <div class="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
              {:else}
                <div class="w-3 h-3 bg-red-500 rounded-full"></div>
              {/if}
            </div>
            <div>
              <h3 class="text-lg font-semibold text-gray-900">
                Loyalty Points System
              </h3>
              <p class="text-sm text-gray-600">
                {#if formData.isActive}
                  <span class="text-green-700 font-medium">Active</span> - Users can earn and spend loyalty points
                {:else}
                  <span class="text-red-700 font-medium">Disabled</span> - Loyalty points are completely disabled
                {/if}
              </p>
            </div>
          </div>
          
          <!-- Toggle Switch -->
          <div class="flex items-center space-x-3">
            <span class="text-sm font-medium text-gray-700">
              {formData.isActive ? 'ON' : 'OFF'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={formData.isActive}
              aria-label="Toggle loyalty points system"
              on:click={() => formData.isActive = !formData.isActive}
              class="{formData.isActive 
                ? 'bg-blue-600 focus:ring-blue-500' 
                : 'bg-gray-200 focus:ring-gray-300'
              } relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-2"
            >
              <span
                aria-hidden="true"
                class="{formData.isActive ? 'translate-x-5' : 'translate-x-0'} pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out"
              ></span>
            </button>
          </div>
        </div>
        
        {#if !formData.isActive}
          <div class="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
            <div class="flex items-start">
              <svg class="flex-shrink-0 w-5 h-5 text-yellow-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
              <div class="ml-3">
                <h4 class="text-sm font-medium text-yellow-800">Warning</h4>
                <p class="text-sm text-yellow-700 mt-1">
                  When disabled, users won't be able to earn or spend loyalty points. Existing points will remain but be unusable until re-enabled.
                </p>
              </div>
            </div>
          </div>
        {/if}
      </div>
    {/if}

    <!-- Quick Changes Summary -->
    {#if !isLoading && !error && hasChanges}
      <div class="px-6 py-4 bg-gradient-to-r from-orange-50 to-amber-50 border-b border-orange-200">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-3">
            <div class="flex-shrink-0">
              <div class="w-3 h-3 bg-orange-500 rounded-full animate-pulse"></div>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-orange-900">
                Pending Changes Detected
              </h3>
              <p class="text-xs text-orange-700">
                You have unsaved modifications. Click "Save Configuration" to review and apply changes.
              </p>
            </div>
          </div>
          
          <button
            on:click={saveConfig}
            disabled={isSaving}
            class="px-3 py-1.5 bg-orange-600 text-white text-sm rounded-md hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 flex items-center space-x-2"
          >
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            <span>Save Changes</span>
          </button>
        </div>
      </div>
    {/if}

    {#if isLoading}
      <div class="px-6 py-8 text-center">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
        <p class="text-gray-600 mt-2">Loading configuration...</p>
      </div>
    {:else if error}
      <div class="px-6 py-4">
        <div class="bg-red-50 border border-red-200 rounded-md p-4">
          <p class="text-red-600">Error: {error}</p>
          <button 
            on:click={loadConfig}
            class="mt-2 px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    {:else}
      <div class="px-6 py-6 space-y-8">
        
        <!-- Points Earning Section -->
        <div class="space-y-4">
          <h3 class="text-lg font-medium text-gray-900 flex items-center">
            <svg class="w-5 h-5 text-green-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            Points Earning Settings
          </h3>
          
          <div class="bg-green-50 rounded-lg p-4 space-y-4">
            <div class="flex items-center space-x-4">
              <label class="flex items-center">
                <input 
                  type="checkbox" 
                  bind:checked={formData.earningEnabled}
                  class="rounded border-gray-300 text-green-600 focus:ring-green-500"
                />
                <span class="ml-2 text-sm font-medium text-gray-900">Enable Points Earning</span>
              </label>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label for="earningRate" class="block text-sm font-medium text-gray-700 mb-1">
                  Earning Rate (Points per RM)
                </label>
                <input 
                  id="earningRate"
                  type="number" 
                  step="0.1"
                  min="0"
                  bind:value={formData.earningRate}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-green-500"
                  placeholder="1"
                />
                <p class="text-xs text-gray-500 mt-1">How many points earned per RM spent</p>
              </div>

              <div>
                <label for="minimumSpend" class="block text-sm font-medium text-gray-700 mb-1">
                  Minimum Spend (RM)
                </label>
                <input 
                  id="minimumSpend"
                  type="number" 
                  step="0.01"
                  min="0"
                  bind:value={formData.minimumSpend}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-green-500"
                  placeholder="1"
                />
                <p class="text-xs text-gray-500 mt-1">Minimum amount to earn points</p>
              </div>
            </div>

            <div class="bg-white rounded border p-3">
              <p class="text-sm text-gray-600">
                <strong>Example:</strong> Spending RM50 would earn <strong>{exampleEarning} points</strong>
              </p>
            </div>
          </div>
        </div>

        <!-- Points Spending Section -->
        <div class="space-y-4">
          <h3 class="text-lg font-medium text-gray-900 flex items-center">
            <svg class="w-5 h-5 text-blue-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
            </svg>
            Points Redemption Settings
          </h3>

          <div class="bg-blue-50 rounded-lg p-4 space-y-4">
            <div class="flex items-center space-x-4">
              <label class="flex items-center">
                <input 
                  type="checkbox" 
                  bind:checked={formData.redemptionEnabled}
                  class="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span class="ml-2 text-sm font-medium text-gray-900">Enable Points Redemption</span>
              </label>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label for="redemptionRate" class="block text-sm font-medium text-gray-700 mb-1">
                  Redemption Rate (Points per RM)
                </label>
                <input 
                  id="redemptionRate"
                  type="number" 
                  min="1"
                  bind:value={formData.redemptionRate}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="100"
                />
                <p class="text-xs text-gray-500 mt-1">Points needed for RM1 discount</p>
              </div>

              <div>
                <label for="minimumRedemption" class="block text-sm font-medium text-gray-700 mb-1">
                  Minimum Redemption (Points)
                </label>
                <input 
                  id="minimumRedemption"
                  type="number" 
                  min="1"
                  bind:value={formData.minimumRedemption}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="100"
                />
                <p class="text-xs text-gray-500 mt-1">Minimum points to redeem</p>
              </div>

              <div>
                <label for="maxRedemptionPercentage" class="block text-sm font-medium text-gray-700 mb-1">
                  Max Redemption (% of bill)
                </label>
                <input 
                  id="maxRedemptionPercentage"
                  type="number" 
                  min="1"
                  max="100"
                  bind:value={formData.maxRedemptionPercentage}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="50"
                />
                <p class="text-xs text-gray-500 mt-1">Max % of bill payable with points</p>
              </div>
            </div>

            <div class="bg-white rounded border p-3">
              <p class="text-sm text-gray-600">
                <strong>Example:</strong> 1000 points can be redeemed for <strong>RM{exampleRedemption.toFixed(2)}</strong>
              </p>
            </div>
          </div>
        </div>

        <!-- Tier Thresholds Section -->
        <div class="space-y-4">
          <h3 class="text-lg font-medium text-gray-900 flex items-center">
            <svg class="w-5 h-5 text-yellow-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Tier Thresholds
          </h3>

          <div class="bg-yellow-50 rounded-lg p-4">
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label for="bronzeThreshold" class="block text-sm font-medium text-gray-700 mb-1">Bronze (Points)</label>
                <input 
                  id="bronzeThreshold"
                  type="number" 
                  min="0"
                  bind:value={formData.bronzeThreshold}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-yellow-500"
                  readonly
                />
              </div>
              <div>
                <label for="silverThreshold" class="block text-sm font-medium text-gray-700 mb-1">Silver (Points)</label>
                <input 
                  id="silverThreshold"
                  type="number" 
                  min="0"
                  bind:value={formData.silverThreshold}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-yellow-500"
                />
              </div>
              <div>
                <label for="goldThreshold" class="block text-sm font-medium text-gray-700 mb-1">Gold (Points)</label>
                <input 
                  id="goldThreshold"
                  type="number" 
                  min="0"
                  bind:value={formData.goldThreshold}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-yellow-500"
                />
              </div>
              <div>
                <label for="platinumThreshold" class="block text-sm font-medium text-gray-700 mb-1">Platinum (Points)</label>
                <input 
                  id="platinumThreshold"
                  type="number" 
                  min="0"
                  bind:value={formData.platinumThreshold}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-yellow-500"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- System Settings Section -->
        <div class="space-y-4">
          <h3 class="text-lg font-medium text-gray-900 flex items-center">
            <svg class="w-5 h-5 text-gray-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            System Settings
          </h3>

          <div class="bg-gray-50 rounded-lg p-4 space-y-4">
            <div class="flex items-center space-x-4">
              <label class="flex items-center">
                <input 
                  type="checkbox" 
                  bind:checked={formData.isActive}
                  class="rounded border-gray-300 text-gray-600 focus:ring-gray-500"
                />
                <span class="ml-2 text-sm font-medium text-gray-900">System Active</span>
              </label>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label for="pointsExpiry" class="block text-sm font-medium text-gray-700 mb-1">
                  Points Expiry (Days)
                </label>
                <input 
                  id="pointsExpiry"
                  type="number" 
                  min="0"
                  bind:value={formData.pointsExpiry}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-500"
                  placeholder="0"
                />
                <p class="text-xs text-gray-500 mt-1">0 = Points never expire</p>
              </div>

              <div>
                <label for="bonusMultiplier" class="block text-sm font-medium text-gray-700 mb-1">
                  Bonus Multiplier
                </label>
                <input 
                  id="bonusMultiplier"
                  type="number" 
                  step="0.1"
                  min="0.1"
                  max="10"
                  bind:value={formData.bonusMultiplier}
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-gray-500"
                  placeholder="1"
                />
                <p class="text-xs text-gray-500 mt-1">Special event points multiplier</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="flex justify-between items-center pt-6 border-t border-gray-200">
          <button
            on:click={() => showResetConfirmation = true}
            class="px-4 py-2 border border-red-300 text-red-700 rounded-md hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
            disabled={isSaving}
          >
            Reset to Defaults
          </button>

          <div class="flex items-center space-x-3">
            {#if hasChanges}
              <div class="flex items-center space-x-2 mr-2">
                <div class="w-2 h-2 bg-orange-500 rounded-full animate-pulse"></div>
                <span class="text-sm text-orange-700 font-medium">Unsaved changes</span>
              </div>
            {/if}
            
            <button
              on:click={loadConfig}
              class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500"
              disabled={isSaving}
            >
              Revert changes
            </button>


            
            <button
              on:click={saveConfig}
              disabled={isSaving || !hasChanges}
              class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : hasChanges ? 'Save Configuration' : 'No Changes to Save'}
            </button>
          </div>
        </div>
      </div>
    {/if}
  </div>

  <!-- Reset Confirmation Modal -->
  {#if showResetConfirmation}
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
        <h3 class="text-lg font-medium text-gray-900 mb-2">Reset to Defaults</h3>
        <p class="text-sm text-gray-600 mb-4">
          This will reset all loyalty points settings to their default values. This action cannot be undone.
        </p>
        <div class="flex justify-end space-x-3">
          <button
            on:click={() => showResetConfirmation = false}
            class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            on:click={resetToDefaults}
            disabled={isSaving}
            class="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
          >
            {isSaving ? 'Resetting...' : 'Reset to Defaults'}
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Preview Modal -->
  {#if originalConfig}
    <LoyaltyConfigPreview 
      {originalConfig} 
      newConfig={formData} 
      show={showPreview}
      on:close={closePreview}
      on:confirm={confirmPreviewChanges}
    />
  {/if}
