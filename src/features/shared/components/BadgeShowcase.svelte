<script lang="ts">
  import { fly, scale } from 'svelte/transition';
  
  export let userStats: {
    eventsAttended: number;
    ordersPlaced: number;
    loyaltyPoints: number;
    upcomingEvents: number;
  };
  
  interface Badge {
    id: string;
    name: string;
    description: string;
    icon: string;
    condition: (stats: typeof userStats) => boolean;
    tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  }
  
  // Define available badges
  const allBadges: Badge[] = [
    {
      id: 'first-timer',
      name: 'First Timer',
      description: 'Attended your first event',
      icon: '🎉',
      condition: (stats) => stats.eventsAttended >= 1,
      tier: 'bronze'
    },
    {
      id: 'regular',
      name: 'Regular',
      description: 'Attended 5 events',
      icon: '🎪',
      condition: (stats) => stats.eventsAttended >= 5,
      tier: 'silver'
    },
    {
      id: 'vip',
      name: 'VIP',
      description: 'Attended 10 events',
      icon: '👑',
      condition: (stats) => stats.eventsAttended >= 10,
      tier: 'gold'
    },
    {
      id: 'legend',
      name: 'Legend',
      description: 'Attended 25+ events',
      icon: '🏆',
      condition: (stats) => stats.eventsAttended >= 25,
      tier: 'platinum'
    },
    {
      id: 'foodie',
      name: 'Foodie',
      description: 'Placed 10+ F&B orders',
      icon: '🍔',
      condition: (stats) => stats.ordersPlaced >= 10,
      tier: 'gold'
    },
    {
      id: 'early-bird',
      name: 'Early Bird',
      description: 'Has 3+ upcoming events',
      icon: '🐦',
      condition: (stats) => stats.upcomingEvents >= 3,
      tier: 'silver'
    },
    {
      id: 'loyalty-master',
      name: 'Loyalty Master',
      description: 'Earned 1000+ loyalty points',
      icon: '💎',
      condition: (stats) => stats.loyaltyPoints >= 1000,
      tier: 'platinum'
    },
    {
      id: 'supporter',
      name: 'Supporter',
      description: 'Earned 100+ loyalty points',
      icon: '⭐',
      condition: (stats) => stats.loyaltyPoints >= 100,
      tier: 'bronze'
    }
  ];
  
  // Calculate earned badges
  $: earnedBadges = allBadges.filter(badge => badge.condition(userStats));
  $: lockedBadges = allBadges.filter(badge => !badge.condition(userStats));
  
  // Tier colors
  const tierColors: Record<string, string> = {
    bronze: 'from-amber-600 to-amber-800',
    silver: 'from-slate-400 to-slate-600',
    gold: 'from-yellow-400 to-yellow-600',
    platinum: 'from-cyan-400 to-blue-600'
  };
  
  const tierBorders: Record<string, string> = {
    bronze: 'border-amber-600',
    silver: 'border-slate-400',
    gold: 'border-yellow-400',
    platinum: 'border-cyan-400'
  };
  
  let selectedBadge: Badge | null = null;
  
  function openBadgeDetails(badge: Badge) {
    selectedBadge = badge;
  }
  
  function closeBadgeDetails() {
    selectedBadge = null;
  }
</script>

<div class="space-y-8">
  <!-- Earned Badges -->
  {#if earnedBadges.length > 0}
    <div>
      <h3 class="text-xl font-bold mb-4 text-white flex items-center gap-2">
        <span>🏅</span>
        <span>Your Achievements ({earnedBadges.length}/{allBadges.length})</span>
      </h3>
      
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
        {#each earnedBadges as badge, i}
          <button
            on:click={() => openBadgeDetails(badge)}
            class={`relative p-4 rounded-xl bg-gradient-to-br ${tierColors[badge.tier]} text-white hover:scale-105 transition-all duration-300 border-2 ${tierBorders[badge.tier]} shadow-lg hover:shadow-xl cursor-pointer`}
            in:scale={{ delay: i * 100, duration: 400 }}
          >
            <div class="text-4xl mb-2">{badge.icon}</div>
            <div class="text-sm font-bold">{badge.name}</div>
            
            <!-- Shine effect -->
            <div class="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-300 rounded-xl"></div>
          </button>
        {/each}
      </div>
    </div>
  {/if}
  
  <!-- Locked Badges -->
  {#if lockedBadges.length > 0}
    <div>
      <h3 class="text-lg font-semibold mb-4 text-white/70">
        Locked Achievements
      </h3>
      
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
        {#each lockedBadges as badge}
          <button
            on:click={() => openBadgeDetails(badge)}
            class="relative p-4 rounded-xl bg-white/5 backdrop-blur-sm border-2 border-white/10 text-white/40 hover:bg-white/10 hover:text-white/60 transition-all duration-300 cursor-pointer grayscale"
          >
            <div class="text-4xl mb-2 opacity-50">{badge.icon}</div>
            <div class="text-sm font-bold">{badge.name}</div>
            
            <!-- Lock icon overlay -->
            <div class="absolute top-2 right-2 text-white/30">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clip-rule="evenodd"/>
              </svg>
            </div>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<!-- Badge Details Modal -->
{#if selectedBadge}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    transition:fly={{ y: 50, duration: 300 }}
    on:click={closeBadgeDetails}
    on:keydown={(e) => e.key === 'Escape' && closeBadgeDetails()}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div
      class="bg-neutral-900 rounded-2xl p-8 max-w-md w-full border-2 {tierBorders[selectedBadge.tier]} shadow-2xl"
      on:click|stopPropagation
      on:keydown={(e) => e.key === 'Enter' && e.stopPropagation()}
      role="presentation"
      transition:scale={{ duration: 300 }}
    >
      <!-- Close button -->
      <button
        on:click={closeBadgeDetails}
        class="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all"
        aria-label="Close"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
      
      <!-- Badge details -->
      <div class="text-center">
        <div class={`inline-block p-6 rounded-2xl bg-gradient-to-br ${tierColors[selectedBadge.tier]} mb-4`}>
          <div class="text-6xl">{selectedBadge.icon}</div>
        </div>
        
        <h3 class="text-2xl font-bold text-white mb-2">{selectedBadge.name}</h3>
        <p class="text-white/70 mb-4">{selectedBadge.description}</p>
        
        {#if selectedBadge.condition(userStats)}
          <div class="bg-lime-500/20 border border-lime-500/50 rounded-lg p-3 text-lime-400 text-sm font-semibold">
            ✓ Achievement Unlocked!
          </div>
        {:else}
          <div class="bg-white/5 border border-white/10 rounded-lg p-3 text-white/60 text-sm">
            🔒 Keep going to unlock this badge!
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  @keyframes shine {
    to {
      transform: translateX(100%);
    }
  }
</style>
