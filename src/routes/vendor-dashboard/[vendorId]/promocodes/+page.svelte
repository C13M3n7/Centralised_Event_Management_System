<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { PromoCodeService as FnbPromoService } from '$features/fnb/services/promoCodeService';
  import type { PromoCode } from '$features/fnb/types/promoCode';
  import { PromoCodeService as SharedPromoService } from '$features/shared/services/promoCodeService';
  import { UserPromoService } from '$features/shared/services/userPromoService';
  import type { PromoGenerationConfig, PromoCodeSuggestion } from '$features/shared/types/promoCode';
  import { db } from '$lib/firebase';
  import { doc, getDoc, collection, query, where, getDocs, updateDoc, deleteDoc } from 'firebase/firestore';
  import { getAllEvents } from '$features/events/services/eventService';
  import type { AppEvent } from '$features/shared/types/event';

  let vendorId: string;
  $: vendorId = $page.params.vendorId;
  let promos: PromoCode[] = [];
  let loading = true;
  let error: string | null = null;
  let vendorName: string = '';
  let events: AppEvent[] = [];
  let vendorApprovedEvents: string[] = [];
  let selectedEvent: AppEvent | null = null;
  let loadingEvents = false;
  // UI state for suggestion panels
  let showCodePanel = false;
  let showDescriptionPanel = false;
  let showCreateModal = false;
  let editingPromo: PromoCode | null = null;
  // Delete modal state
  let showDeleteModal = false;
  let promoToDelete: PromoCode | null = null;
  let deleting = false;
  let isCreating = false;
  let isTogglingActive: { [key: string]: boolean } = {};
  
  // Loading states for buttons
  let isOpeningCreateModal = false;
  let isClosingModal = false;
  
  // Tab management
  let activeTab: 'active' | 'used' = 'active';
  let allPromoCodes: PromoCode[] = [];
  let activePromoCodes: PromoCode[] = [];
  let usedPromoCodes: PromoCode[] = [];

  // Create form state
  let form = {
    code: '',
    description: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: 0,
    maxDiscount: undefined as number | undefined,
    minOrderValue: undefined as number | undefined,
    expiryDate: '',
    usageLimit: undefined as number | undefined,
    oneTimePerUser: false,
    isActive: true,
    // Event selection
    eventId: '' as string,
    eventTitle: '' as string,
    // Vendor UX parity: promo kind + extras
    promoKind: '' as '' | 'percentage' | 'fixed' | 'bogo' | 'flash' | 'first_time',
    bogoBuyQty: 1 as number | undefined,
    bogoFreeQty: 1 as number | undefined,
    flashStartAt: '' as string,
    flashEndAt: '' as string
  };

  const resetForm = () => {
    form = {
      code: '',
      description: '',
      discountType: 'percentage',
      discountValue: 0,
      maxDiscount: undefined,
      minOrderValue: undefined,
      expiryDate: '',
      usageLimit: undefined,
      oneTimePerUser: false,
      isActive: true,
      eventId: '',
      eventTitle: '',
      promoKind: '',
      bogoBuyQty: 1,
      bogoFreeQty: 1,
      flashStartAt: '',
      flashEndAt: ''
    };
    selectedEvent = null;
    showCodePanel = false;
    showDescriptionPanel = false;
    editingPromo = null;
    // Clear all validation errors
    validationErrors = {};
  };

  // Suggestion state (admin-parity UX)
  let codeSuggestions: string[] = [];
  let descriptionSuggestions: string[] = [];
  
  // Real-time validation errors
  let validationErrors: {
    code?: string;
    description?: string;
    discountValue?: string;
    eventId?: string;
    promoKind?: string;
    bogoBuyQty?: string;
    bogoFreeQty?: string;
    expiryDate?: string;
    flashStartAt?: string;
    flashEndAt?: string;
  } = {};

  // Real-time validation functions
  function validateCode() {
    if (!form.code) {
      validationErrors.code = undefined;
    } else if (form.code.trim().length < 3) {
      validationErrors.code = 'Code must be at least 3 characters';
    } else if (!/^[A-Z0-9_-]+$/i.test(form.code)) {
      validationErrors.code = 'Code can only contain letters, numbers, - and _';
    } else {
      validationErrors.code = undefined;
    }
  }

  function validateDescription() {
    if (!form.description) {
      validationErrors.description = undefined;
    } else if (form.description.trim().length < 6) {
      validationErrors.description = 'Description must be at least 6 characters';
    } else {
      validationErrors.description = undefined;
    }
  }

  function validateDiscountValue() {
    if (form.promoKind === 'bogo') {
      validationErrors.discountValue = undefined;
      return;
    }
    
    if (!form.discountValue || form.discountValue <= 0) {
      validationErrors.discountValue = 'Discount value must be greater than 0';
    } else if ((form.discountType === 'percentage' || form.promoKind === 'percentage') && form.discountValue > 100) {
      validationErrors.discountValue = 'Percentage cannot exceed 100%';
    } else {
      validationErrors.discountValue = undefined;
    }
  }

  function validateEventId() {
    if (!form.eventId) {
      validationErrors.eventId = 'Please select an event';
    } else {
      validationErrors.eventId = undefined;
    }
  }

  function validatePromoKind() {
    if (!form.promoKind) {
      validationErrors.promoKind = 'Please select a promo type';
    } else {
      validationErrors.promoKind = undefined;
    }
  }

  function validateBogo() {
    if (form.promoKind === 'bogo') {
      if (!form.bogoBuyQty || form.bogoBuyQty <= 0) {
        validationErrors.bogoBuyQty = 'Buy quantity must be at least 1';
      } else {
        validationErrors.bogoBuyQty = undefined;
      }

      if (!form.bogoFreeQty || form.bogoFreeQty <= 0) {
        validationErrors.bogoFreeQty = 'Free quantity must be at least 1';
      } else {
        validationErrors.bogoFreeQty = undefined;
      }
    } else {
      validationErrors.bogoBuyQty = undefined;
      validationErrors.bogoFreeQty = undefined;
    }
  }

  function validateExpiryDate() {
    if (form.expiryDate && new Date(form.expiryDate) < new Date()) {
      validationErrors.expiryDate = 'Expiry date must be in the future';
    } else {
      validationErrors.expiryDate = undefined;
    }
  }

  function validateFlashDates() {
    if (form.promoKind === 'flash') {
      if (!form.flashStartAt) {
        validationErrors.flashStartAt = 'Start date is required for flash sale';
      } else {
        validationErrors.flashStartAt = undefined;
      }

      if (!form.flashEndAt) {
        validationErrors.flashEndAt = 'End date is required for flash sale';
      } else if (form.flashStartAt && new Date(form.flashEndAt) <= new Date(form.flashStartAt)) {
        validationErrors.flashEndAt = 'End date must be after start date';
      } else {
        validationErrors.flashEndAt = undefined;
      }
    } else {
      validationErrors.flashStartAt = undefined;
      validationErrors.flashEndAt = undefined;
    }
  }

  function buildGenConfig(): PromoGenerationConfig {
    const base = form;
    return {
      applicationType: 'fnb',
      discountType: base.discountType,
      discountValue: Number(base.discountValue || 0),
      maxDiscount: base.maxDiscount ? Number(base.maxDiscount) : undefined,
      usageLimit: base.usageLimit ? Number(base.usageLimit) : undefined,
      expiryDate: base.expiryDate || undefined,
      vendorId,
      vendorName,
      eventId: base.eventId || undefined,
      eventTitle: base.eventTitle || selectedEvent?.title || undefined,
      promoKind: (base as any).promoKind || undefined,
      bogoBuyQty: (base as any).bogoBuyQty,
      bogoFreeQty: (base as any).bogoFreeQty
    };
  }

  function refreshCodeSuggestions() {
    const cfg = buildGenConfig();
    const list = SharedPromoService.generateSuggestions(cfg);
    codeSuggestions = list.map(x => x.code.toUpperCase());
  }

  function refreshDescriptionSuggestions() {
    const cfg = buildGenConfig();
    descriptionSuggestions = SharedPromoService.generateDescriptionSuggestions(cfg);
  }

  

  function onPromoKindChange() {
    if (form.promoKind === 'percentage') form.discountType = 'percentage';
    if (form.promoKind === 'fixed') form.discountType = 'fixed';
    if (form.promoKind === 'bogo') form.discountValue = 0;
    refreshCodeSuggestions();
    refreshDescriptionSuggestions();
  }

  // Utility: remove undefined fields (Firestore rejects undefined values)
  function withoutUndefined<T extends Record<string, any>>(obj: T): T {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) out[k] = v;
    }
    return out as T;
  }

  

  onMount(async () => {
    await load();
    try {
      if ($page?.params?.vendorId) {
        const vRef = doc(db, 'vendors', $page.params.vendorId);
        const vSnap = await getDoc(vRef);
        if (vSnap.exists()) {
          const data: any = vSnap.data();
          vendorName = data.businessName || data.name || '';
          vendorApprovedEvents = data.approvedEvents || [];
        }
      }
    } catch (e) {
      console.warn('Unable to load vendor name for suggestions');
    }
    await loadVendorEvents();
    refreshCodeSuggestions();
    refreshDescriptionSuggestions();
  });

  async function loadVendorEvents() {
    try {
      loadingEvents = true;
      
      // Get all events first
      const allEvents = await getAllEvents();
      
      // Filter out past events (events where endDate has passed)
      const now = new Date();
      const upcomingEvents = allEvents?.filter(event => {
        const eventEndDate = new Date(event.endDate);
        return eventEndDate >= now; // Only show events that haven't ended yet
      }) || [];
      
      if (vendorApprovedEvents.length > 0) {
        // Filter to only show events this vendor is approved for (and not ended)
        events = upcomingEvents.filter(event => vendorApprovedEvents.includes(event.id));
        console.log('Loaded vendor approved events (upcoming/ongoing):', events.length);
      } else {
        // Fallback: try to get vendor applications to find approved events
        try {
          const applicationsQuery = query(
            collection(db, 'vendorApplications'),
            where('userId', '==', vendorId),
            where('status', '==', 'approved')
          );
          
          const applicationsSnapshot = await getDocs(applicationsQuery);
          const approvedEventIds = applicationsSnapshot.docs.map(doc => doc.data().eventId).filter(Boolean);
          
          events = upcomingEvents.filter(event => approvedEventIds.includes(event.id));
          console.log('Loaded events from applications (upcoming/ongoing):', events.length);
        } catch (appError) {
          console.warn('Could not load vendor applications:', appError);
          events = [];
        }
      }
      
      // Filter out completed events (past endDate)
      // Note: now is already declared above
      events = events.filter(event => {
        // Keep events that haven't ended yet
        if (event.endDate) {
          return new Date(event.endDate) >= now;
        }
        // If no endDate, keep the event
        return true;
      });
      
      // Sort events by start date
      events.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    } catch (error) {
      console.error('Error loading vendor events:', error);
      events = [];
    } finally {
      loadingEvents = false;
    }
  }

  function onEventSelect() {
    if (form.eventId) {
      const event = events.find(e => e.id === form.eventId);
      selectedEvent = event || null;
      form.eventTitle = event?.title || '';
    } else {
      selectedEvent = null;
      form.eventTitle = '';
    }
    refreshCodeSuggestions();
    refreshDescriptionSuggestions();
  }

  // Admin-parity: auto-fill descriptions when user hasn't typed their own
  let isManualDescription = false;
  let lastAutoDescription = '';
  function maybeAutoFillDescription() {
    if (isManualDescription) return;
    const next = descriptionSuggestions?.[0] || '';
    if (!next) return;
    if (!form.description || form.description === lastAutoDescription) {
      form.description = next;
      lastAutoDescription = next;
    }
  }

  // Update displayed promo codes when tab changes
  $: if (activeTab) {
    promos = activeTab === 'active' ? activePromoCodes : usedPromoCodes;
  }

  // Refresh suggestions reactively on key changes
  $: (function () {
    // Create form
    const deps = [form.promoKind, form.discountType, form.discountValue, form.maxDiscount, form.minOrderValue, form.expiryDate, form.usageLimit, form.bogoBuyQty, form.bogoFreeQty, form.eventId, form.eventTitle, vendorName, selectedEvent];
    deps; // touch
    refreshDescriptionSuggestions();
    maybeAutoFillDescription();
  })();

  async function load() {
    try {
      loading = true;
      if (!vendorId) return;
      
      // Get only this vendor's F&B promos using vendor-scoped query
      const all = await FnbPromoService.getVendorPromoCodes(vendorId);
      allPromoCodes = all.filter(p => (p.applicationType === 'fnb' || p.applicationType === 'both'));
      
      // Separate active and used/expired promo codes
      const now = new Date();
      activePromoCodes = allPromoCodes.filter(promo => {
        const isActive = promo.isActive;
        const notExpired = !promo.expiryDate || new Date(promo.expiryDate) >= now;
        const notExhausted = !promo.usageLimit || (promo.usedCount || 0) < promo.usageLimit;
        
        // Flash sale validation
        let flashValid = true;
        if ((promo as any).promoKind === 'flash') {
          if ((promo as any).flashStartAt && new Date((promo as any).flashStartAt) > now) {
            flashValid = false; // Flash sale not started
          }
          if ((promo as any).flashEndAt && new Date((promo as any).flashEndAt) < now) {
            flashValid = false; // Flash sale ended
          }
        }
        
        return isActive && notExpired && notExhausted && flashValid;
      });
      
      usedPromoCodes = allPromoCodes.filter(promo => {
        const isInactive = !promo.isActive;
        const isExpired = promo.expiryDate && new Date(promo.expiryDate) < now;
        const isExhausted = promo.usageLimit && (promo.usedCount || 0) >= promo.usageLimit;
        
        // Flash sale ended
        let flashEnded = false;
        if ((promo as any).promoKind === 'flash') {
          if ((promo as any).flashEndAt && new Date((promo as any).flashEndAt) < now) {
            flashEnded = true;
          }
        }
        
        return isInactive || isExpired || isExhausted || flashEnded;
      });
      
      // For display purposes, use the filtered list based on active tab
      promos = activeTab === 'active' ? activePromoCodes : usedPromoCodes;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to load promos';
      allPromoCodes = [];
      activePromoCodes = [];
      usedPromoCodes = [];
      promos = [];
    } finally {
      loading = false;
    }
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString();
  }

  async function createPromo() {
    // Run all validations first
    validateCode();
    validateDescription();
    validateDiscountValue();
    validateEventId();
    validatePromoKind();
    validateBogo();
    validateExpiryDate();
    validateFlashDates();

    // Check if form is valid using inline validation
    const hasErrors = validationErrors.code ||
                     validationErrors.description ||
                     validationErrors.discountValue ||
                     validationErrors.eventId ||
                     validationErrors.promoKind ||
                     validationErrors.bogoBuyQty ||
                     validationErrors.bogoFreeQty ||
                     validationErrors.expiryDate ||
                     validationErrors.flashStartAt ||
                     validationErrors.flashEndAt;

    if (hasErrors) {
      // Don't proceed if there are validation errors
      return;
    }
    
    try {
      isCreating = true;
      let payload: any = {
        code: form.code.toUpperCase(),
        description: form.description,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : undefined,
        minOrderValue: form.minOrderValue ? Number(form.minOrderValue) : undefined,
        isActive: !!form.isActive,
        expiryDate: form.expiryDate || undefined,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : undefined,
        oneTimePerUser: form.oneTimePerUser,
        createdBy: vendorId,
        applicationType: 'fnb',
        vendorId,
        vendorName: vendorName || undefined,
        eventId: form.eventId || undefined,
        eventTitle: form.eventTitle || undefined,
        audience: 'all',
        // Promo kind extras
        promoKind: form.promoKind || undefined,
        bogoBuyQty: form.promoKind === 'bogo' ? Number(form.bogoBuyQty || 1) : undefined,
        bogoFreeQty: form.promoKind === 'bogo' ? Number(form.bogoFreeQty || 1) : undefined,
        flashStartAt: form.promoKind === 'flash' && form.flashStartAt ? form.flashStartAt : undefined,
        flashEndAt: form.promoKind === 'flash' && form.flashEndAt ? form.flashEndAt : undefined
  };
      payload = withoutUndefined(payload);

      if (editingPromo?.id) {
        // Update existing promo
        await FnbPromoService.updatePromoCode(editingPromo.id, payload);
        
        // If promo was updated to be active, distribute it to loyalty members
        if (payload.isActive) {
          try {
            const updatedPromo = {
              id: editingPromo.id,
              ...payload
            } as any; // Cast to any to avoid type conflicts between fnb and shared PromoCode types
            await UserPromoService.distributePromoToAllUsers(updatedPromo);
            console.log(`Distributed updated promo ${payload.code} to loyalty members`);
          } catch (distErr) {
            console.warn('Failed to distribute updated promo:', distErr);
          }
        }
      } else {
        // Ensure code is available when creating new
        const isAvailable = await FnbPromoService.isCodeAvailable(form.code.toUpperCase());
        if (!isAvailable) {
          alert('This promo code is already taken. Please choose another.');
          return;
        }
        const promoId = await FnbPromoService.createPromoCode(payload);
        
        // Distribute promo to all loyalty members immediately
        try {
          const createdPromo = { 
            id: promoId,
            ...payload
          } as any; // Cast to any to avoid type conflicts between fnb and shared PromoCode types
          await UserPromoService.distributePromoToAllUsers(createdPromo);
          console.log(`Distributed new promo ${payload.code} to loyalty members`);
        } catch (distErr) {
          console.warn('Failed to distribute new promo:', distErr);
        }
      }
      await load();
      showCreateModal = false;
      resetForm();
    } catch (e) {
      alert(e instanceof Error ? e.message : (editingPromo?.id ? 'Failed to update promo' : 'Failed to create promo'));
    } finally {
      isCreating = false;
    }
  }

  async function toggleActive(p: PromoCode, active: boolean) {
    try {
      isTogglingActive[p.id!] = true;
      isTogglingActive = { ...isTogglingActive }; // Trigger reactivity
      
      // Restrict: only this vendor's promos
      if (p.vendorId !== vendorId) return alert('Not allowed');
      await FnbPromoService.updatePromoCode(p.id!, { isActive: active });
      
      // Sync the status to all user_promos with this promoCodeId
      if (p.id) {
        const userPromosQuery = query(
          collection(db, 'user_promos'),
          where('promoCodeId', '==', p.id)
        );
        const userPromosSnapshot = await getDocs(userPromosQuery);
        
        const updatePromises = userPromosSnapshot.docs.map(doc => 
          updateDoc(doc.ref, { isActive: active })
        );
        
        await Promise.all(updatePromises);
        const action = active ? 'Activated' : 'Deactivated';
        console.log(`${action} ${userPromosSnapshot.size} user_promos for promo ${p.code}`);
      }
      
      await load();
    } catch (e) {
      alert('Failed to update');
    } finally {
      delete isTogglingActive[p.id!];
      isTogglingActive = { ...isTogglingActive }; // Trigger reactivity
    }
  }

  async function remove(p: PromoCode) {
    // Open custom confirmation modal
    promoToDelete = p;
    showDeleteModal = true;
  }

  async function confirmDelete() {
    if (!promoToDelete) return;
    try {
      deleting = true;
      if (promoToDelete.vendorId !== vendorId) {
        alert('Not allowed');
        return;
      }
      
      const promoId = promoToDelete.id!;
      const promoCode = promoToDelete.code;
      
      // Delete all user_promos with this promoCodeId first
      const userPromosQuery = query(
        collection(db, 'user_promos'),
        where('promoCodeId', '==', promoId)
      );
      const userPromosSnapshot = await getDocs(userPromosQuery);
      
      const deletePromises = userPromosSnapshot.docs.map(doc => 
        deleteDoc(doc.ref)
      );
      
      await Promise.all(deletePromises);
      console.log(`Deleted ${userPromosSnapshot.size} user_promos for promo ${promoCode}`);
      
      // Then delete the main promo code
      await FnbPromoService.deletePromoCode(promoId);
      
      await load();
      showDeleteModal = false;
      promoToDelete = null;
    } catch (e) {
      alert('Failed to delete');
    } finally {
      deleting = false;
    }
  }

  function openCreateModal() {
    isOpeningCreateModal = true;
    
    // Brief loading feedback
    setTimeout(() => {
      resetForm();
      editingPromo = null;
      showCreateModal = true;
      isOpeningCreateModal = false;
    }, 150);
  }

  function closeCreateModal() {
    isClosingModal = true;
    
    // Brief loading feedback
    setTimeout(() => {
      showCreateModal = false;
      resetForm();
      isClosingModal = false;
    }, 150);
  }

  function openEditModal(p: PromoCode) {
    editingPromo = p;
    form = {
      code: p.code || '',
      description: p.description || '',
      discountType: p.discountType,
      discountValue: p.discountValue,
      maxDiscount: p.maxDiscount,
      minOrderValue: p.minOrderValue,
      expiryDate: p.expiryDate || '',
      usageLimit: p.usageLimit,
      oneTimePerUser: p.oneTimePerUser,
      isActive: p.isActive,
      eventId: p.eventId || '',
      eventTitle: p.eventTitle || '',
      promoKind: (p as any).promoKind || '',
      bogoBuyQty: (p as any).promoKind === 'bogo' ? (p as any).bogoBuyQty || 1 : 1,
      bogoFreeQty: (p as any).promoKind === 'bogo' ? (p as any).bogoFreeQty || 1 : 1,
      flashStartAt: (p as any).flashStartAt || '',
      flashEndAt: (p as any).flashEndAt || ''
    };
    
    // Set selected event if event ID is provided
    if (form.eventId) {
      selectedEvent = events.find(e => e.id === form.eventId) || null;
    } else {
      selectedEvent = null;
    }
    
    showCodePanel = false;
    showDescriptionPanel = false;
    showCreateModal = true;
  }

  
</script>

<svelte:head>
  <title>City Services - Promo Codes</title>
</svelte:head>

<main class="min-h-screen bg-gray-50 pt-20">
  <!-- Header -->
  <div class="bg-white border-b border-gray-100">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">Promo Codes</h1>
        <p class="text-gray-600 mt-1">Create and manage promotional codes for your events</p>
      </div>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    <!-- Tab Navigation and Create Button -->
    <div class="flex justify-between items-center mb-6">
      <div class="flex space-x-1 bg-gray-100 p-1 rounded-lg">
        <button
          on:click={() => activeTab = 'active'}
          class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'active' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}"
        >
          Active ({activePromoCodes.length})
        </button>
        <button
          on:click={() => activeTab = 'used'}
          class="px-4 py-2 text-sm font-medium rounded-md transition-colors {activeTab === 'used' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}"
        >
          Used/Expired ({usedPromoCodes.length})
        </button>
      </div>

      <button
        on:click={openCreateModal}
        disabled={isOpeningCreateModal}
        class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
      >
        {#if isOpeningCreateModal}
          <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          <span>Loading...</span>
        {:else}
          <span>Create Promo Code</span>
        {/if}
      </button>
    </div>

    {#if error}
      <div class="border px-4 py-3 rounded-lg mb-4 bg-red-50 border-red-200 text-red-600">
        <div class="font-medium">{error}</div>
      </div>
    {/if}

    {#if loading}
      <div class="flex justify-center py-8">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    {:else}
      <!-- Desktop View -->
      <div class="bg-white rounded-lg shadow hidden lg:block">
        {#if promos.length === 0}
          <div class="text-center py-12">
            <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
            </svg>
            <h3 class="mt-2 text-sm font-medium text-gray-900">No promo codes</h3>
            <p class="mt-1 text-sm text-gray-500">
              {#if activeTab === 'active'}
                You don't have any active promo codes yet.
              {:else}
                You don't have any used or expired promo codes.
              {/if}
            </p>
            {#if activeTab === 'active'}
              <div class="mt-6">
                <button
                  on:click={openCreateModal}
                  disabled={isOpeningCreateModal}
                  class="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed space-x-2"
                >
                  {#if isOpeningCreateModal}
                    <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Loading...</span>
                  {:else}
                    <span>Create your first promo code</span>
                  {/if}
                </button>
              </div>
            {/if}
          </div>
        {:else}
          <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Code</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Event/Type</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Discount</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Usage</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Expiry</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            {#each promos as promo}
              <tr>
                <td class="px-4 py-4 whitespace-nowrap">
                  <div class="flex items-center">
                    <span class="text-sm font-medium text-gray-900">{promo.code}</span>
                  </div>
                </td>
                <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                  {#if promo.eventTitle}
                    <div class="font-medium text-gray-900 truncate max-w-32">{promo.eventTitle}</div>
                    <div class="text-xs text-gray-500 capitalize">F&B</div>
                  {:else}
                    <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 capitalize">
                      General F&B
                    </span>
                  {/if}
                </td>
                <td class="px-4 py-4 text-sm text-gray-500 max-w-48">
                  <div class="truncate" title={promo.description}>
                    {promo.description.length > 50 ? promo.description.substring(0, 50) + '...' : promo.description}
                  </div>
                </td>
                <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                  {#if (promo as any).promoKind === 'bogo'}
                    <div>Buy {(promo as any).bogoBuyQty || 1} Free {(promo as any).bogoFreeQty || 1}</div>
                  {:else if promo.discountType === 'percentage'}
                    {promo.discountValue}%
                    {#if promo.maxDiscount}
                      <div class="text-xs">(max RM{promo.maxDiscount})</div>
                    {/if}
                  {:else}
                    RM{promo.discountValue}
                  {/if}
                </td>
                <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                  {promo.usedCount}/{promo.usageLimit || '∞'}
                </td>
                <td class="px-4 py-4 whitespace-nowrap">
                  {#if activeTab === 'used'}
                    <!-- Show the reason why this promo is in the used/expired tab -->
                    {#if !promo.isActive}
                      <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">
                        Inactive
                      </span>
                    {:else if promo.expiryDate && new Date(promo.expiryDate) < new Date()}
                      <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                        Expired
                      </span>
                    {:else if promo.usageLimit && (promo.usedCount || 0) >= promo.usageLimit}
                      <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-orange-100 text-orange-800">
                        Used Up
                      </span>
                    {:else if (promo as any).promoKind === 'flash' && (promo as any).flashEndAt && new Date((promo as any).flashEndAt) < new Date()}
                      <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-purple-100 text-purple-800">
                        Flash Ended
                      </span>
                    {:else}
                      <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-lime-100 text-lime-800">
                        Active
                      </span>
                    {/if}
                  {:else}
                    <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full {promo.isActive ? 'bg-lime-100 text-lime-800' : 'bg-red-100 text-red-800'}">
                      {promo.isActive ? 'Active' : 'Inactive'}
                    </span>
                  {/if}
                </td>
                <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                  {promo.expiryDate ? formatDate(promo.expiryDate) : 'No expiry'}
                </td>
                <td class="px-4 py-4 whitespace-nowrap text-sm font-medium">
                  <div class="flex flex-row gap-2 items-center">
                    <button
                      on:click={() => openEditModal(promo)}
                      class="text-blue-600 hover:text-blue-900 text-xs"
                    >
                      Edit
                    </button>
                    <button
                      on:click={() => toggleActive(promo, !promo.isActive)}
                      disabled={isTogglingActive[promo.id!]}
                      class="text-yellow-600 hover:text-yellow-900 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {#if isTogglingActive[promo.id!]}
                        <span class="inline-flex items-center">
                          <svg class="animate-spin h-3 w-3 mr-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          ...
                        </span>
                      {:else}
                        {promo.isActive ? 'Deactivate' : 'Activate'}
                      {/if}
                    </button>
                    <button
                      on:click={() => remove(promo)}
                      class="text-red-600 hover:text-red-900 text-xs"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        {/if}
      </div>
      
      <!-- Mobile View -->
      <div class="bg-white rounded-lg shadow lg:hidden">
        {#if promos.length === 0}
          <div class="text-center py-12">
            <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
            </svg>
            <h3 class="mt-2 text-sm font-medium text-gray-900">No promo codes</h3>
            <p class="mt-1 text-sm text-gray-500">
              {#if activeTab === 'active'}
                You don't have any active promo codes yet.
              {:else}
                You don't have any used or expired promo codes.
              {/if}
            </p>
            {#if activeTab === 'active'}
              <div class="mt-6">
                <button
                  on:click={openCreateModal}
                  disabled={isOpeningCreateModal}
                  class="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed space-x-2"
                >
                  {#if isOpeningCreateModal}
                    <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Loading...</span>
                  {:else}
                    <span>Create your first promo code</span>
                  {/if}
                </button>
              </div>
            {/if}
          </div>
        {:else}
        <div class="divide-y divide-gray-200">
          {#each promos as promo}
            <div class="p-4 space-y-3">
              <!-- Header Row -->
              <div class="flex justify-between items-start">
                <div>
                  <span class="text-sm font-medium text-gray-900">{promo.code}</span>
                  {#if activeTab === 'used'}
                    <!-- Show the reason why this promo is in the used/expired tab -->
                    {#if !promo.isActive}
                      <span class="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">
                        Inactive
                      </span>
                    {:else if promo.expiryDate && new Date(promo.expiryDate) < new Date()}
                      <span class="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                        Expired
                      </span>
                    {:else if promo.usageLimit && (promo.usedCount || 0) >= promo.usageLimit}
                      <span class="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-orange-100 text-orange-800">
                        Used Up
                      </span>
                    {:else if (promo as any).promoKind === 'flash' && (promo as any).flashEndAt && new Date((promo as any).flashEndAt) < new Date()}
                      <span class="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-purple-100 text-purple-800">
                        Flash Ended
                      </span>
                    {:else}
                      <span class="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-lime-100 text-lime-800">
                        Active
                      </span>
                    {/if}
                  {:else}
                    <span class="ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full {promo.isActive ? 'bg-lime-100 text-lime-800' : 'bg-red-100 text-red-800'}">
                      {promo.isActive ? 'Active' : 'Inactive'}
                    </span>
                  {/if}
                </div>
                <div class="text-sm font-medium text-gray-900">
                  {#if (promo as any).promoKind === 'bogo'}
                    Buy {(promo as any).bogoBuyQty || 1} Free {(promo as any).bogoFreeQty || 1}
                  {:else if promo.discountType === 'percentage'}
                    {promo.discountValue}%
                  {:else}
                    RM{promo.discountValue}
                  {/if}
                </div>
              </div>
              
              <!-- Event/Type -->
              {#if promo.eventTitle}
                <div class="text-sm text-gray-600 truncate">{promo.eventTitle}</div>
              {:else}
                <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 capitalize">
                  General F&B
                </span>
              {/if}
              
              <!-- Description -->
              <div class="text-sm text-gray-500">
                {promo.description.length > 80 ? promo.description.substring(0, 80) + '...' : promo.description}
              </div>
              
              <!-- Details Row -->
              <div class="flex justify-between items-center text-xs text-gray-500">
                <span>Usage: {promo.usedCount}/{promo.usageLimit || '∞'}</span>
                <span>{promo.expiryDate ? formatDate(promo.expiryDate) : 'No expiry'}</span>
              </div>
              
              <!-- Actions -->
              <div class="flex justify-end space-x-3">
                <button
                  on:click={() => openEditModal(promo)}
                  class="text-blue-600 hover:text-blue-900 text-sm"
                >
                  Edit
                </button>
                <button
                  on:click={() => toggleActive(promo, !promo.isActive)}
                  class="text-yellow-600 hover:text-yellow-900 text-sm"
                >
                  {promo.isActive ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  on:click={() => remove(promo)}
                  class="text-red-600 hover:text-red-900 text-sm"
                >
                  Delete
                </button>
              </div>
            </div>
          {/each}
        </div>
        {/if}
      </div>
    {/if}

    {#if showCreateModal}
      <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div class="bg-white rounded-lg p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto">
          <h2 class="text-xl font-bold mb-4">{editingPromo ? 'Edit Promo Code' : 'Create Promo Code'}</h2>

          <form on:submit|preventDefault={createPromo} novalidate class="space-y-4">
            <!-- Promo Code Target (informational) -->
            <div class="p-3 bg-lime-50 border border-lime-200 rounded-lg">
              <div class="flex items-center gap-2 mb-1">
                <svg class="w-4 h-4 text-lime-600" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" /></svg>
                <span class="text-sm font-medium text-lime-800">Promo Code Target</span>
              </div>
              <p class="text-sm text-lime-700">This promo code will be valid for <strong>F&amp;B Only</strong></p>
              <p class="text-xs text-lime-600 mt-1">Admin dashboard creates event ticket promo codes. For F&amp;B promotions, vendors manage their own codes.</p>
            </div>

            <!-- Promo Type -->
            <div>
              <label for="promo-kind" class="block text-sm font-medium text-gray-700 mb-1">Promo Type <span class="text-red-500">*</span></label>
              <select id="promo-kind" bind:value={form.promoKind} on:change={() => { onPromoKindChange(); validatePromoKind(); }} on:blur={validatePromoKind} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 {validationErrors.promoKind ? 'border-red-500' : ''}">
                <option value="">Select promo type...</option>
                <option value="percentage">Percentage discount</option>
                <option value="fixed">Fixed amount discount</option>
                <option value="bogo">Buy X Get Y</option>
                <option value="flash">Flash sale (time window)</option>
                <option value="first_time">First-time user only</option>
              </select>
              {#if validationErrors.promoKind}
                <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.promoKind}</p>
              {/if}
              <p class="text-xs text-gray-500 mt-1">Choose the type of promotion you want to create.</p>
            </div>

            <!-- Event Selection -->
            <div>
              <label for="event-select" class="block text-sm font-medium text-gray-700 mb-1">Target Event <span class="text-red-500">*</span></label>
              {#if loadingEvents}
                <div class="w-full p-2 border border-gray-300 rounded bg-gray-50 text-gray-500">
                  Loading your approved events...
                </div>
              {:else if events.length === 0}
                <div class="w-full p-2 border border-gray-300 rounded bg-red-50 text-red-600">
                  No approved events found. You need to be approved for events to create promo codes.
                </div>
              {:else}
                <select id="event-select" bind:value={form.eventId} on:change={() => { onEventSelect(); validateEventId(); }} on:blur={validateEventId} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 {validationErrors.eventId ? 'border-red-500' : ''}">
                  <option value="">Select an event...</option>
                  {#each events as event}
                    <option value={event.id}>{event.title}</option>
                  {/each}
                </select>
                {#if validationErrors.eventId}
                  <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.eventId}</p>
                {/if}
              {/if}
              <p class="text-xs text-gray-500 mt-1">Choose which event this promo code applies to. Only events you're approved for are shown.</p>
            </div>

            <!-- Discount Configuration (conditional) -->
            {#if form.promoKind !== 'bogo' && form.promoKind !== 'fixed'}
              <div class="grid grid-cols-2 gap-4">
                {#if form.promoKind !== 'percentage'}
                  <div>
                    <label for="discount-type" class="block text-sm font-medium text-gray-700 mb-1">Discount Type <span class="text-red-500">*</span></label>
                    <select id="discount-type" bind:value={form.discountType} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500">
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (RM)</option>
                    </select>
                  </div>
                {/if}
                <div class={form.promoKind === 'percentage' ? 'col-span-2' : ''}>
                  <label for="discount-value" class="block text-sm font-medium text-gray-700 mb-1">{form.promoKind === 'percentage' || form.discountType === 'percentage' ? 'Percentage (%)' : 'Amount (RM)'} <span class="text-red-500">*</span></label>
                  <input id="discount-value" type="number" bind:value={form.discountValue} on:input={validateDiscountValue} on:blur={validateDiscountValue} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 {validationErrors.discountValue ? 'border-red-500' : ''}" />
                  {#if validationErrors.discountValue}
                    <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.discountValue}</p>
                  {/if}
                </div>
              </div>
            {:else if form.promoKind === 'fixed'}
              <div>
                <label for="discount-value" class="block text-sm font-medium text-gray-700 mb-1">Discount Amount (RM) <span class="text-red-500">*</span></label>
                <input id="discount-value" type="number" bind:value={form.discountValue} on:input={validateDiscountValue} on:blur={validateDiscountValue} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 {validationErrors.discountValue ? 'border-red-500' : ''}" />
                {#if validationErrors.discountValue}
                  <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.discountValue}</p>
                {/if}
              </div>
            {/if}

            {#if form.promoKind === 'bogo'}
              <div class="grid grid-cols-2 gap-4">
                <div>
                  <label for="bogo-buy" class="block text-sm font-medium text-gray-700 mb-1">Buy Quantity <span class="text-red-500">*</span></label>
                  <input id="bogo-buy" type="number" bind:value={form.bogoBuyQty} on:input={validateBogo} on:blur={validateBogo} class="w-full p-2 border rounded {validationErrors.bogoBuyQty ? 'border-red-500' : ''}" />
                  {#if validationErrors.bogoBuyQty}
                    <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.bogoBuyQty}</p>
                  {/if}
                </div>
                <div>
                  <label for="bogo-free" class="block text-sm font-medium text-gray-700 mb-1">Free Quantity <span class="text-red-500">*</span></label>
                  <input id="bogo-free" type="number" bind:value={form.bogoFreeQty} on:input={validateBogo} on:blur={validateBogo} class="w-full p-2 border rounded {validationErrors.bogoFreeQty ? 'border-red-500' : ''}" />
                  {#if validationErrors.bogoFreeQty}
                    <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.bogoFreeQty}</p>
                  {/if}
                </div>
              </div>
              <p class="text-xs text-gray-500">Discount is applied at checkout based on cart items.</p>
            {/if}

            {#if form.promoKind === 'flash'}
              <div class="grid grid-cols-2 gap-4">
                <div>
                  <label for="flash-start" class="block text-sm font-medium text-gray-700 mb-1">Start <span class="text-red-500">*</span></label>
                  <input id="flash-start" type="datetime-local" bind:value={form.flashStartAt} on:change={validateFlashDates} on:blur={validateFlashDates} class="w-full p-2 border rounded {validationErrors.flashStartAt ? 'border-red-500' : ''}" />
                  {#if validationErrors.flashStartAt}
                    <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.flashStartAt}</p>
                  {/if}
                </div>
                <div>
                  <label for="flash-end" class="block text-sm font-medium text-gray-700 mb-1">End <span class="text-red-500">*</span></label>
                  <input id="flash-end" type="datetime-local" bind:value={form.flashEndAt} on:change={validateFlashDates} on:blur={validateFlashDates} class="w-full p-2 border rounded {validationErrors.flashEndAt ? 'border-red-500' : ''}" />
                  {#if validationErrors.flashEndAt}
                    <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.flashEndAt}</p>
                  {/if}
                </div>
              </div>
            {/if}

            <!-- Promo Code field with Smart Suggestions -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label for="promo-code" class="block text-sm font-medium text-gray-700">Promo Code <span class="text-red-500">*</span></label>
                <div class="flex gap-2">
                  <button type="button" on:click={() => { showCodePanel = true; refreshCodeSuggestions(); }} class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded hover:bg-blue-200">Smart Suggestions</button>
                </div>
              </div>
              <input id="promo-code" type="text" bind:value={form.code} on:input={(e) => { form.code = (e.currentTarget as HTMLInputElement).value.toUpperCase(); validateCode(); }} on:blur={validateCode} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 uppercase {validationErrors.code ? 'border-red-500' : ''}" placeholder="MUSICFEST25" />
              {#if validationErrors.code}
                <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.code}</p>
              {/if}
              <p class="text-xs text-gray-500 mt-1">💡 Select promo type and set discount first, then use Smart Suggestions for auto-generation</p>
              {#if showCodePanel && codeSuggestions.length > 0}
                <div class="p-4 bg-blue-50 border border-blue-200 rounded-lg mt-2">
                  <h4 class="font-medium text-blue-900 mb-2">🎯 Smart Code Suggestions</h4>
                  <p class="text-xs text-blue-700 mb-3">Click on any code to use it:</p>
                  <div class="grid grid-cols-2 gap-2">
                    {#each codeSuggestions as suggestion}
                      <button type="button" on:click={() => { form.code = suggestion; showCodePanel = false; }} class="p-2 text-sm bg-white border border-blue-300 rounded hover:bg-blue-100 text-center font-mono transition-colors duration-200">{suggestion}</button>
                    {/each}
                  </div>
                  <div class="flex justify-between items-center mt-3">
                    <button type="button" on:click={() => showCodePanel = false} class="text-xs text-blue-600 hover:text-blue-800 underline">Close suggestions</button>
                    <button type="button" on:click={refreshCodeSuggestions} class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded hover:bg-blue-200">Generate More</button>
                  </div>
                </div>
              {/if}
            </div>

            <!-- Description with Smart Suggestion -->
            <div>
              <label for="promo-description" class="block text-sm font-medium text-gray-700 mb-1">Description
                <button type="button" on:click={() => { showDescriptionPanel = true; refreshDescriptionSuggestions(); }} class="ml-2 text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded hover:bg-purple-200">Smart Suggestion</button>
              </label>
              <textarea id="promo-description" bind:value={form.description} on:input={() => { isManualDescription = true; validateDescription(); }} on:blur={validateDescription} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 {validationErrors.description ? 'border-red-500' : ''}" placeholder="Description will be auto-generated based on your settings" rows="2"></textarea>
              {#if validationErrors.description}
                <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.description}</p>
              {/if}
              <p class="text-xs text-gray-500 mt-1">This description will be shown to users when they apply the promo code.</p>
              {#if showDescriptionPanel && descriptionSuggestions.length > 0}
                <div class="p-4 bg-purple-50 border border-purple-200 rounded-lg mt-2">
                  <h4 class="font-medium text-purple-900 mb-2">📝 Smart Description Suggestions</h4>
                  <p class="text-xs text-purple-700 mb-3">Click on any suggestion to use it as your description:</p>
                  <div class="space-y-2">
                    {#each descriptionSuggestions as suggestion, index}
                      <button type="button" on:click={() => { form.description = suggestion; isManualDescription = true; showDescriptionPanel = false; }} class="w-full p-3 text-sm bg-white border border-purple-300 rounded-lg hover:bg-purple-100 hover:border-purple-400 text-left transition-colors duration-200 flex items-start gap-2">
                        <span class="inline-flex items-center justify-center w-5 h-5 text-xs font-medium text-purple-600 bg-purple-200 rounded-full flex-shrink-0 mt-0.5">{index + 1}</span>
                        <span class="flex-1">{suggestion}</span>
                      </button>
                    {/each}
                  </div>
                  <div class="flex justify-between items-center mt-3">
                    <button type="button" on:click={() => showDescriptionPanel = false} class="text-xs text-purple-600 hover:text-purple-800 underline">Close suggestions</button>
                    <button type="button" on:click={refreshDescriptionSuggestions} class="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded hover:bg-purple-200">Generate More</button>
                  </div>
                </div>
              {/if}
            </div>

            {#if (form.discountType === 'percentage' || form.promoKind === 'percentage') && form.promoKind !== 'bogo'}
              <div>
                <label for="max-discount" class="block text-sm font-medium text-gray-700 mb-1">Max Discount (RM)</label>
                <input id="max-discount" type="number" bind:value={form.maxDiscount} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500" placeholder="Optional" />
              </div>
            {/if}

            <div>
              <label for="min-order" class="block text-sm font-medium text-gray-700 mb-1">Min Order Value (RM)</label>
              <input id="min-order" type="number" bind:value={form.minOrderValue} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500" placeholder="Optional" />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label for="usage-limit" class="block text-sm font-medium text-gray-700 mb-1">Usage Limit</label>
                <input id="usage-limit" type="number" bind:value={form.usageLimit} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500" placeholder="Unlimited" />
              </div>
              <div>
                <label for="expiry-date" class="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
                <input id="expiry-date" type="date" bind:value={form.expiryDate} on:change={validateExpiryDate} on:blur={validateExpiryDate} class="w-full p-2 border border-gray-300 rounded focus:ring-blue-500 focus:border-blue-500 {validationErrors.expiryDate ? 'border-red-500' : ''}" />
                {#if validationErrors.expiryDate}
                  <p class="text-xs text-red-600 mt-1">⚠️ {validationErrors.expiryDate}</p>
                {/if}
              </div>
            </div>

            <div class="flex items-center space-x-4">
              <label class="flex items-center"><input type="checkbox" bind:checked={form.isActive} class="rounded border-gray-300 text-blue-600 focus:ring-blue-500" /><span class="ml-2 text-sm text-gray-700">Active</span></label>
              <label class="flex items-center"><input type="checkbox" bind:checked={form.oneTimePerUser} class="rounded border-gray-300 text-blue-600 focus:ring-blue-500" /><span class="ml-2 text-sm text-gray-700">One time per user</span></label>
            </div>

            <div class="flex justify-end space-x-2 pt-2">
              <button 
                type="button" 
                on:click={closeCreateModal}
                disabled={isCreating || isClosingModal}
                class="px-4 py-2 text-gray-600 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
              >
                {#if isClosingModal}
                  <div class="w-4 h-4 border-2 border-gray-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>Loading...</span>
                {:else}
                  <span>Cancel</span>
                {/if}
              </button>
              <button 
                type="submit" 
                disabled={isCreating || isClosingModal}
                class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
              >
                {#if isCreating}
                  <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{editingPromo ? 'Saving...' : 'Creating...'}</span>
                {:else}
                  <span>{editingPromo ? 'Save' : 'Create'}</span>
                {/if}
              </button>
            </div>
          </form>
        </div>
      </div>
    {/if}

    {#if showDeleteModal}
      <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div class="bg-white rounded-lg w-full max-w-md p-6 shadow-xl">
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <svg class="h-6 w-6 text-red-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4m0 4h.01"/><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
          </div>
          <h3 class="mt-4 text-lg font-semibold text-gray-900 text-center">Delete Promo Code</h3>
          <p class="mt-2 text-sm text-gray-600 text-center">
            Are you sure you want to delete promo code
            {#if promoToDelete}
              <span class="font-semibold text-red-600"> "{promoToDelete.code}"</span>
            {/if}?
            This action cannot be undone and will remove the promo code for all users.
          </p>
          <div class="mt-6 flex justify-end gap-3">
            <button type="button" class="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50" on:click={() => { showDeleteModal = false; promoToDelete = null; }}>
              Cancel
            </button>
            <button type="button" class="px-4 py-2 rounded-md text-white bg-red-600 hover:bg-red-700 disabled:opacity-60" disabled={deleting} on:click={confirmDelete}>
              {deleting ? 'Deleting…' : 'Delete Promo Code'}
            </button>
          </div>
        </div>
      </div>
    {/if}
  </div>
</main>

<style>
</style>