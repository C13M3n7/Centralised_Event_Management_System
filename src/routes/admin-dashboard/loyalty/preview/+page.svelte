<script>
  import LoyaltyConfigPreview from '$features/adminDashboard/components/LoyaltyConfigPreview.svelte';
  
  // Example original configuration
  const originalConfig = {
    id: 'main',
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
    isActive: true,
    
    // Metadata
    createdAt: new Date(),
    updatedAt: new Date(),
    lastModifiedBy: 'admin@example.com'
  };

  // Example new configuration with changes
  const newConfig = {
    earningRate: 2,           // Changed: 1 → 2
    minimumSpend: 5,          // Changed: 1 → 5  
    redemptionRate: 80,       // Changed: 100 → 80
    silverThreshold: 800,     // Changed: 1000 → 800
    goldThreshold: 4000,      // Changed: 5000 → 4000
    bonusMultiplier: 1.5      // Changed: 1 → 1.5
  };

  let showPreview = false;

  function openDemo() {
    showPreview = true;
  }

  function closeDemo() {
    showPreview = false;
  }

  function confirmDemo() {
    showPreview = false;
    alert('Demo: Changes would be applied in real system!');
  }
</script>

<svelte:head>
  <title>City Services - Loyalty Configuration Preview</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 p-8">
  <div class="max-w-4xl mx-auto">
    <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <h1 class="text-2xl font-bold text-gray-900 mb-4">
        Loyalty Configuration Preview Demo
      </h1>
      
      <p class="text-gray-600 mb-6">
        This demo shows how the loyalty configuration preview system works. 
        Click the button below to see a preview of sample changes.
      </p>

      <div class="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
        <h3 class="font-medium text-blue-900 mb-2">Demo Changes:</h3>
        <ul class="text-sm text-blue-800 space-y-1">
          <li>• Earning Rate: 1 → 2 points per RM</li>
          <li>• Minimum Spend: RM1 → RM5</li>  
          <li>• Redemption Rate: 100 → 80 points per RM</li>
          <li>• Silver Tier: 1000 → 800 points</li>
          <li>• Gold Tier: 5000 → 4000 points</li>
          <li>• Bonus Multiplier: 1x → 1.5x</li>
        </ul>
      </div>

      <button
        on:click={openDemo}
        class="px-6 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium flex items-center space-x-2"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
        <span>Open Preview Demo</span>
      </button>
    </div>
  </div>
</div>

<!-- Preview Component -->
<LoyaltyConfigPreview 
  {originalConfig} 
  {newConfig} 
  show={showPreview}
  on:close={closeDemo}
  on:confirm={confirmDemo}
/>