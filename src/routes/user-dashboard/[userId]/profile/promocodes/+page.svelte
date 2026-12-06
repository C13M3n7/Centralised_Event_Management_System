<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { authStore } from '$features/authentication/stores/authStore';
  import { PromoCodeService } from '$features/shared/services/promoCodeService';
  import { UserPromoService, type UserPromo } from '$features/shared/services/userPromoService';
  import type { PromoCode } from '$features/shared/types/promoCode';
  import { getAllEvents } from '$features/events/services/eventService';
  import type { AppEvent } from '$features/shared/types/event';
  import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
  import { db } from '$lib/firebase';

  let userIdFromUrl = '';
  $: {
    if ($page.url.pathname.startsWith('/user-dashboard/')) {
      const parts = $page.url.pathname.split('/');
      if (parts.length > 2) userIdFromUrl = parts[2];
    }
  }

  let promos: PromoCode[] = [];
  let userPromos: UserPromo[] = [];
  let loading = true;
  let error = '';
  let events: AppEvent[] = [];
  let eventsMap: Map<string, AppEvent> = new Map();

  // Tab management
  let activeTab: 'active' | 'used' = 'active';
  let allPromoCodes: PromoCode[] = [];
  let activePromoCodes: PromoCode[] = [];
  let usedPromoCodes: PromoCode[] = [];

  // UI controls
  let searchQuery = '';
  let filterType: 'all' | 'event_tickets' | 'fnb' = 'all';
  let copiedCode: string | null = null;
  let isNavigating = false;

  onMount(async () => {
    try {
      const uid = $authStore?.user?.uid || userIdFromUrl;
      if (!uid) {
        error = 'Please sign in to view promos';
        return;
      }
      loading = true;
      
      // Load events first to check end dates
      try {
        events = await getAllEvents();
        eventsMap = new Map(events.map(e => [e.id!, e]));
      } catch (e) {
        console.warn('Failed to load events:', e);
      }
      
      const [eventPromos, fnbPromos, userEventPromos, userFnbPromos] = await Promise.all([
        PromoCodeService.getUserAvailablePromos(uid, { applicationType: 'event_tickets' }),
        PromoCodeService.getUserAvailablePromos(uid, { applicationType: 'fnb' }),
        UserPromoService.getUserPromos(uid, { applicationType: 'event_tickets', includeUsed: true }),
        UserPromoService.getUserPromos(uid, { applicationType: 'fnb', includeUsed: true })
      ]);
      
      // Also fetch used promos from promocode_usage collection
      const usageQuery = query(
        collection(db, 'promocode_usage'),
        where('userId', '==', uid)
      );
      const usageSnapshot = await getDocs(usageQuery);
      const hasUsedAnyPromo = usageSnapshot.docs.length > 0; // Check if user has used any promo before
      
      // Fetch full promo details for used promos
      const usedPromoPromises = usageSnapshot.docs.map(async (usageDoc) => {
        const usage = usageDoc.data();
        try {
          const promoDoc = await getDoc(doc(db, 'promocodes', usage.promoCodeId));
          if (promoDoc.exists()) {
            const promoData = promoDoc.data() as PromoCode;
            return {
              id: promoDoc.id,
              ...promoData,
              isUsed: true, // Mark as used
              usedAt: usage.usedAt
            } as PromoCode;
          }
        } catch (error) {
          console.warn('Failed to fetch used promo:', usage.promoCodeId, error);
        }
        return null;
      });
      
      const usedPromosFromUsage = (await Promise.all(usedPromoPromises)).filter(p => p !== null) as PromoCode[];
      
      // Merge traditional promos and new user promos (DON'T filter by expiry here - let the tab logic handle it)
      // Filter out first_time promos if user has used any promo before
      const availableTraditionalPromos = [...eventPromos, ...fnbPromos].filter(p => {
        if ((p as any).promoKind === 'first_time' && hasUsedAnyPromo) return false;
        return true;
      });
      
      promos = [...availableTraditionalPromos, ...usedPromosFromUsage];
      
      userPromos = [...userEventPromos, ...userFnbPromos];
      
      // Convert user promos to PromoCode format for display
      const convertedUserPromos = userPromos.map(up => ({
        id: up.id,
        // Use the actual usable promo code (e.g., BANK15) not the campaign code (NEXT157299)
        code: up.promoCode,
        applicationType: up.promoType as 'event_tickets' | 'fnb' | 'both',
        discountType: up.discountType,
        discountValue: up.discountValue,
        description: up.description,
        expiryDate: up.expiryDate,
        isActive: up.isActive,
        isUsed: up.isUsed, // Pass through the isUsed flag
        eventId: up.eventId,
        eventTitle: up.eventTitle,
        vendorId: up.vendorId,
        promoKind: up.promoKind,
        bogoBuyQty: up.bogoBuyQty,
        bogoFreeQty: up.bogoFreeQty,
        maxDiscount: up.maxDiscount,
        minOrderValue: up.minOrderValue,
        flashStartAt: up.flashStartAt,
        flashEndAt: up.flashEndAt,
        isUniversal: up.isUniversal,
        // Add required PromoCode properties with defaults
        usedCount: 0,
        oneTimePerUser: false,
        createdBy: 'system',
        createdAt: up.createdAt,
        updatedAt: up.createdAt,
        // attach redeem code so the Copy button still copies the voucher the user will redeem
        redeemCode: up.promoCode
      } as PromoCode));
      
      // Collapse duplicates: if we have both a campaign-display card (code=originCampaignCode)
      // and a raw redeem card (code=SAVE...), keep the campaign-display one.
      const collapsedUserPromos: PromoCode[] = (() => {
        const groups = new Map<string, PromoCode[]>();
        for (const p of convertedUserPromos) {
          const key = (p as any).redeemCode || p.code;
          const arr = groups.get(key) || [];
          arr.push(p);
          groups.set(key, arr);
        }
        const result: PromoCode[] = [];
        for (const arr of groups.values()) {
          const preferred = arr.find(x => (x as any).redeemCode && !/^SAVE/i.test(x.code)) || arr[0];
          result.push(preferred);
        }
        return result;
      })();
      
      // Merge all promos, prioritizing user promos (newer system)
      const allPromos = [...collapsedUserPromos, ...promos];
      
      // Remove duplicates first
      const seen = new Set<string>();
      allPromoCodes = allPromos.filter(promo => {
        if (seen.has(promo.code)) return false;
        seen.add(promo.code);
        return true;
      });
      
      // Separate active and used/expired promo codes
      const now = new Date();
      activePromoCodes = allPromoCodes.filter(promo => {
        // Must be active
        if (!promo.isActive) return false;
        
        // Must not be used (for user_promos)
        if ((promo as any).isUsed === true) return false;
        
        // Must not be expired
        if (promo.expiryDate && new Date(promo.expiryDate) < now) return false;
        
        // If promo is tied to an event, check if event has ended
        if (promo.eventId && eventsMap.has(promo.eventId)) {
          const event = eventsMap.get(promo.eventId)!;
          if (event.endDate && new Date(event.endDate) < now) {
            return false; // Event has ended, promo is expired
          }
        }
        
        // Flash sales must be within valid time window
        const promoKind = (promo as any).promoKind;
        if (promoKind === 'flash') {
          const flashStart = (promo as any).flashStartAt;
          const flashEnd = (promo as any).flashEndAt;
          if (flashStart && new Date(flashStart) > now) return false;
          if (flashEnd && new Date(flashEnd) < now) return false;
        }
        
        return true;
      });
      
      usedPromoCodes = allPromoCodes.filter(promo => {
        // Already used promos (from user_promos)
        if ((promo as any).isUsed === true) return true;
        
        // Inactive promos
        if (!promo.isActive) return true;
        
        // Expired promos
        if (promo.expiryDate && new Date(promo.expiryDate) < now) return true;
        
        // Event has ended
        if (promo.eventId && eventsMap.has(promo.eventId)) {
          const event = eventsMap.get(promo.eventId)!;
          if (event.endDate && new Date(event.endDate) < now) {
            return true;
          }
        }
        
        // Flash sales that ended
        const promoKind = (promo as any).promoKind;
        if (promoKind === 'flash') {
          const flashEnd = (promo as any).flashEndAt;
          if (flashEnd && new Date(flashEnd) < now) return true;
        }
        
        return false;
      });
      
      // Set initial display based on active tab
      promos = activeTab === 'active' ? activePromoCodes : usedPromoCodes;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to load promos';
    } finally {
      loading = false;
    }
  });

  function formatDiscount(p: PromoCode) {
    const kind = (p as any).promoKind as string | undefined;
    if (kind === 'bogo') return `Buy ${(p as any).bogoBuyQty || 1} Free ${(p as any).bogoFreeQty || 1}`;
    if (kind === 'flash') return 'Flash Sale';
    if (kind === 'vvip') return 'VVIP';
    if (p.discountType === 'percentage') return `${p.discountValue}%`;
    return `RM${p.discountValue}`;
  }

  async function backToProfile() {
    isNavigating = true;
    const uid = $authStore?.user?.uid || userIdFromUrl;
    if (uid) {
      await goto(`/user-dashboard/${uid}/profile`);
    } else {
      await goto('/');
    }
    isNavigating = false;
  }

  function handleKeyDown(event: KeyboardEvent, action: () => void): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  }

  function kindBadge(p: PromoCode) {
    const kind = (p as any).promoKind as string | undefined;
    if (kind === 'bogo') return { label: 'BOGO', cls: 'bg-purple-100 text-purple-700' };
    if (kind === 'flash') return { label: 'Flash', cls: 'bg-red-100 text-red-700' };
    if (kind === 'vvip') return { label: 'VVIP', cls: 'bg-yellow-100 text-yellow-700' };
    if (p.discountType === 'percentage') return { label: `${p.discountValue}%`, cls: 'bg-blue-100 text-blue-700' };
    return { label: `RM${p.discountValue}`, cls: 'bg-green-100 text-green-700' };
  }

  function expiresIn(p: PromoCode) {
    if (!p.expiryDate) return '';
    const now = new Date().getTime();
    const end = new Date(p.expiryDate).getTime();
    const diff = end - now;
    if (diff <= 0) return 'Expired';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days > 0) return `${days} day${days === 1 ? '' : 's'} left`;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours > 0) return `${hours} hour${hours === 1 ? '' : 's'} left`;
    const mins = Math.floor(diff / (1000 * 60));
    return `${mins} min left`;
  }

  async function copyCode(code: string) {
    await navigator.clipboard.writeText(code);
    copiedCode = code;
    setTimeout(() => { if (copiedCode === code) copiedCode = null; }, 1200);
  }

  // Update displayed promo codes when tab changes
  $: if (activeTab) {
    promos = activeTab === 'active' ? activePromoCodes : usedPromoCodes;
  }

  // Derived list per UI state (with recommended sorting by default)
  $: displayPromos = promos
    .filter(p => filterType === 'all' || p.applicationType === filterType)
    .filter(p => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return [p.code, p.description, p.eventTitle || '', p.vendorName || '']
        .some(x => (x || '').toLowerCase().includes(q));
    })
    .slice() // copy before sort
    .sort((a, b) => {
      // Recommended sort: one-time first, then expiring soon, then percent higher
      const aOne = a.oneTimePerUser ? 1 : 0;
      const bOne = b.oneTimePerUser ? 1 : 0;
      if (bOne !== aOne) return bOne - aOne;
      const aExp = a.expiryDate ? new Date(a.expiryDate).getTime() : Infinity;
      const bExp = b.expiryDate ? new Date(b.expiryDate).getTime() : Infinity;
      if (aExp !== bExp) return aExp - bExp;
      const aPct = a.discountType === 'percentage' ? a.discountValue : 0;
      const bPct = b.discountType === 'percentage' ? b.discountValue : 0;
      return bPct - aPct;
    });
</script>

<div class="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans pt-20">
  <!-- Header -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
    <div class="flex items-center justify-center relative">
      <button 
        on:click={backToProfile}
        disabled={isNavigating}
        class="absolute left-0 p-2 -ml-2 rounded-full bg-gray-100 hover:bg-lime-100 active:bg-lime-200 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Back to Profile"
      >
        {#if isNavigating}
          <svg class="animate-spin h-6 w-6 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg class="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-3xl md:text-4xl font-black text-neutral-900">My Promocodes</h1>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 pb-8">

    <!-- Tab Navigation -->
    <div class="mb-6">
      <div class="bg-white border border-gray-200 rounded-xl p-2 inline-flex gap-2 shadow-sm">
        <button
          class="px-6 py-2.5 rounded-lg text-sm font-medium transition-all duration-200"
          class:bg-gradient-to-r={activeTab === 'active'}
          class:from-lime-500={activeTab === 'active'}
          class:to-lime-600={activeTab === 'active'}
          class:text-white={activeTab === 'active'}
          class:shadow-md={activeTab === 'active'}
          class:text-gray-600={activeTab !== 'active'}
          class:hover:bg-gray-50={activeTab !== 'active'}
          on:click={() => activeTab = 'active'}
        >
          Active ({activePromoCodes.length})
        </button>
        <button
          class="px-6 py-2.5 rounded-lg text-sm font-medium transition-all duration-200"
          class:bg-gradient-to-r={activeTab === 'used'}
          class:from-red-500={activeTab === 'used'}
          class:to-red-600={activeTab === 'used'}
          class:text-white={activeTab === 'used'}
          class:shadow-md={activeTab === 'used'}
          class:text-gray-600={activeTab !== 'used'}
          class:hover:bg-gray-50={activeTab !== 'used'}
          on:click={() => activeTab = 'used'}
        >
          Used/Expired ({usedPromoCodes.length})
        </button>
      </div>
    </div>

    <!-- Controls -->
    <div class="bg-white border border-gray-200 rounded-xl p-4 md:p-5 mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between shadow-sm hover:shadow-md transition-shadow">
      <div class="flex items-center gap-2">
        <button class="px-4 py-2.5 text-sm md:text-base rounded-lg font-medium shadow-sm hover:shadow transition-all"
          class:bg-gradient-to-r={filterType==='all'}
          class:from-lime-500={filterType==='all'}
          class:to-lime-600={filterType==='all'}
          class:text-white={filterType==='all'}
          class:shadow-md={filterType==='all'}
          class:text-gray-600={filterType!=='all'}
          class:border={filterType!=='all'}
          class:hover:bg-gray-50={filterType!=='all'}
          on:click={() => filterType = 'all'}>All</button>
        <button class="px-4 py-2.5 text-sm md:text-base rounded-lg font-medium shadow-sm hover:shadow transition-all"
          class:bg-gradient-to-r={filterType==='event_tickets'}
          class:from-indigo-600={filterType==='event_tickets'}
          class:to-indigo-700={filterType==='event_tickets'}
          class:text-white={filterType==='event_tickets'}
          class:shadow-md={filterType==='event_tickets'}
          class:text-gray-600={filterType!=='event_tickets'}
          class:border={filterType!=='event_tickets'}
          class:hover:bg-gray-50={filterType!=='event_tickets'}
          on:click={() => filterType = 'event_tickets'}>Event</button>
        <button class="px-4 py-2.5 text-sm md:text-base rounded-lg font-medium shadow-sm hover:shadow transition-all"
          class:bg-gradient-to-r={filterType==='fnb'}
          class:from-teal-600={filterType==='fnb'}
          class:to-teal-700={filterType==='fnb'}
          class:text-white={filterType==='fnb'}
          class:shadow-md={filterType==='fnb'}
          class:text-gray-600={filterType!=='fnb'}
          class:border={filterType!=='fnb'}
          class:hover:bg-gray-50={filterType!=='fnb'}
          on:click={() => filterType = 'fnb'}>F&B</button>
      </div>
      <div class="flex items-center gap-3 w-full md:w-auto">
        <input
          placeholder="Search code, event, vendor..."
          bind:value={searchQuery}
          class="flex-1 md:flex-none md:w-96 h-11 px-4 py-2.5 text-base border rounded-lg focus:outline-none focus:ring-2 focus:ring-lime-500 shadow-sm" />
      </div>
    </div>

    {#if loading}
      <div class="text-gray-500 text-center py-8">
        <div class="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-lime-500"></div>
        <p class="mt-2">Loading...</p>
      </div>
    {:else if error}
      <div class="bg-red-50 border border-red-200 text-red-600 rounded-xl p-4 shadow-sm">{error}</div>
    {:else if displayPromos.length === 0}
      <div class="bg-white border border-gray-200 rounded-xl p-8 text-center shadow-sm">
        <svg class="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
        <p class="text-gray-600 text-lg">
          {#if activeTab === 'active'}
            No active promos right now. Check back later!
          {:else}
            No used or expired promos yet.
          {/if}
        </p>
      </div>
    {:else}
      <div class="grid grid-cols-1 gap-4">
        {#each displayPromos as p}
          {#key p.id}
          {@const isExpired = p.expiryDate && new Date(p.expiryDate) < new Date()}
          {@const isInactive = !p.isActive}
          {@const isUsed = (p as any).isUsed === true}
          {@const flashEnded = (p as any).promoKind === 'flash' && (p as any).flashEndAt && new Date((p as any).flashEndAt) < new Date()}
          {@const eventEnded = p.eventId && eventsMap.has(p.eventId) && eventsMap.get(p.eventId)!.endDate && new Date(eventsMap.get(p.eventId)!.endDate!) < new Date()}
          {@const isUsedOrExpired = activeTab === 'used'}
          <div class="bg-white border border-gray-200 rounded-xl p-5 md:p-6 flex items-start justify-between shadow-md hover:shadow-xl transition-all duration-300 hover:scale-[1.01] relative overflow-hidden group"
               class:opacity-60={isUsedOrExpired}
               class:grayscale={isUsedOrExpired}>
            <!-- Decorative gradient accent -->
            <div class="absolute top-0 left-0 w-1 h-full bg-gradient-to-b transition-opacity"
                 class:from-lime-400={!isUsedOrExpired}
                 class:via-lime-500={!isUsedOrExpired}
                 class:to-lime-600={!isUsedOrExpired}
                 class:from-red-400={isUsedOrExpired}
                 class:via-red-500={isUsedOrExpired}
                 class:to-red-600={isUsedOrExpired}
                 class:opacity-0={!isUsedOrExpired}
                 class:group-hover:opacity-100={!isUsedOrExpired}
                 class:opacity-30={isUsedOrExpired}></div>
            
            <!-- Status badge for used/expired -->
            {#if isUsedOrExpired}
              <div class="absolute top-3 right-3">
                {#if isUsed}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-green-100 text-green-700 border border-green-300 font-medium">Used</span>
                {:else if isInactive}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-red-100 text-red-700 border border-red-300 font-medium">Inactive</span>
                {:else if eventEnded}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-purple-100 text-purple-700 border border-purple-300 font-medium">Event Ended</span>
                {:else if flashEnded}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-orange-100 text-orange-700 border border-orange-300 font-medium">Flash Ended</span>
                {:else if isExpired}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-gray-100 text-gray-700 border border-gray-300 font-medium">Expired</span>
                {/if}
              </div>
            {/if}
            
            <div class="pr-3 flex-1">
              <div class="flex items-center gap-3 mb-2 flex-wrap">
                <span class="text-gray-900 font-bold text-lg md:text-xl tracking-wide bg-gradient-to-r from-gray-900 to-gray-700 bg-clip-text">{p.code}</span>
                {#if p.oneTimePerUser}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-gradient-to-r from-gray-100 to-gray-200 text-gray-700 border border-gray-300 shadow-sm font-medium">One-time</span>
                {/if}
                {#if p.applicationType === 'event_tickets'}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-gradient-to-r from-indigo-100 to-indigo-200 text-indigo-700 border border-indigo-300 shadow-sm font-medium">Event</span>
                {:else if p.applicationType === 'fnb'}
                  <span class="px-2.5 py-1 text-xs rounded-full bg-gradient-to-r from-teal-100 to-teal-200 text-teal-700 border border-teal-300 shadow-sm font-medium">F&B</span>
                {/if}
                {#if (p as any).promoKind}
                  {#await Promise.resolve(kindBadge(p)) then b}
                    <span class={`px-2.5 py-1 text-xs rounded-full ${b.cls} border shadow-sm font-medium`}>{b.label}</span>
                  {/await}
                {/if}
              </div>
              <div class="text-base text-gray-700 mb-3 leading-relaxed">{p.description}</div>
              <div class="text-sm text-gray-500 flex flex-wrap items-center gap-3">
                <span class="font-semibold text-lime-600">{formatDiscount(p)}{(p as any).promoKind ? '' : ' off'}</span>
                {#if p.eventTitle}
                  <span class="flex items-center gap-1">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    {p.eventTitle}
                  </span>
                {/if}
                {#if p.vendorName}
                  <span class="flex items-center gap-1">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    {p.vendorName}
                  </span>
                {/if}
                {#if p.expiryDate}
                  <span class="flex items-center gap-1 text-orange-600 font-medium">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {expiresIn(p)}
                  </span>
                {/if}
              </div>
            </div>
            <div class="flex flex-col items-end gap-2">
              <button
                class="text-sm px-5 py-2.5 text-white rounded-lg shadow-md transition-all duration-200 font-medium"
                class:bg-gradient-to-r={!isUsedOrExpired}
                class:from-lime-500={!isUsedOrExpired}
                class:to-lime-600={!isUsedOrExpired}
                class:hover:from-lime-600={!isUsedOrExpired}
                class:hover:to-lime-700={!isUsedOrExpired}
                class:hover:shadow-lg={!isUsedOrExpired}
                class:active:scale-95={!isUsedOrExpired}
                class:bg-red-400={isUsedOrExpired}
                class:cursor-not-allowed={isUsedOrExpired}
                disabled={isUsedOrExpired}
                on:click={() => !isUsedOrExpired && copyCode((p as any).redeemCode || p.code)}
              >
                {#if copiedCode === ((p as any).redeemCode || p.code)}
                  <span class="flex items-center gap-1">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    Copied!
                  </span>
                {:else}
                  <span class="flex items-center gap-1">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    {isUsedOrExpired ? 'Unavailable' : 'Copy'}
                  </span>
                {/if}
              </button>
            </div>
          </div>
          {/key}
        {/each}
      </div>
    {/if}
  </div>
</div>