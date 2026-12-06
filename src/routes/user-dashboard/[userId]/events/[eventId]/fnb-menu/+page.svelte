<script lang="ts">
// filepath: c:\Users\ASUS\Documents\GitHub\COS40005_Centralised_Event_Management_System\src\routes\user-dashboard\[userId]\events\[eventId]\fnb-menu\+page.svelte
import type { PageData } from './$types';
import VendorCard from '$features/fnb/components/VendorCard.svelte';
import PendingOrderNotification from '$features/fnb/components/PendingOrderNotification.svelte';
import AnimatedPageTitle from '$lib/components/AnimatedPageTitle.svelte';
import { goto } from '$app/navigation';
import type { Vendor, VendorCategory } from '$features/shared/types/vendor';
import { error } from '@sveltejs/kit';
import { page } from '$app/stores';
import { onMount } from 'svelte';
import { getTableInfoByCode } from '$features/adminDashboard/services/tableService';
import { storage } from '$lib/firebase';
import { ref, listAll, getDownloadURL } from 'firebase/storage';

export let data: PageData;

if (!data.event) {
  throw error(404, 'Event not found');
}

const event = data.event;
const vendors = data.vendors as Vendor[];
let isUserDashboard = false;
let userId = '';

// Table info state
let tableId = '';
let tableCode = '';
let isBackButtonLoading = false;

$: {
  if ($page.url.pathname.startsWith('/user-dashboard/')) {
    const pathParts = $page.url.pathname.split('/');
    if (pathParts.length > 2) {
      userId = pathParts[2];
      isUserDashboard = true;
    }
  }
  
  // Log for debugging
  console.log('[FNB Menu] isUserDashboard:', isUserDashboard, 'userId:', userId);
  console.log('[FNB Menu] Current pathname:', $page.url.pathname);
}

// Get tableCode from query params
let tableCodeParam = '';
$page.url.searchParams.forEach((value, key) => {
  if (key === 'tableCode') tableCodeParam = value;
});

onMount(async () => {
  if (tableCodeParam) {
    const tableInfo = await getTableInfoByCode(tableCodeParam);
    if (tableInfo) {
      tableId = tableInfo.tableId;
      tableCode = tableInfo.tableCode;
    }
  }
});

let searchQuery = '';
let selectedCategory = '';
let selectedCuisines: Set<string> = new Set(['all']);
let showCategoryDropdown = false;
let showFilterDropdown = false;
let selectedDietaryTags: Set<string> = new Set();
let loadingVendorId: string | null = null;

// Dynamically build cuisine types from vendor categories
$: cuisineTypes = (() => {
  const allCategoriesMap = new Map<string, VendorCategory>();
  
  // Collect all unique categories from vendors
  vendors?.forEach(vendor => {
    vendor.categories?.forEach(cat => {
      if (!allCategoriesMap.has(cat.id)) {
        allCategoriesMap.set(cat.id, cat);
      }
    });
  });
  
  // Convert to array and add 'All' at the beginning
  const categories = Array.from(allCategoriesMap.values());
  
  return [
    { id: 'all', name: 'All', image: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/vendor_icons%2Fall.png?alt=media&token=6584c67b-2833-4811-b792-c2c93f750696' },
    ...categories
  ];
})();

// Get all unique dietary tags from all vendors' menu items
$: allDietaryTags = Array.from(new Set(
  vendors?.flatMap(vendor => {
    const vendorWithMenu = vendor as any;
    return vendorWithMenu.menuItems?.flatMap((item: any) => item.dietaryTags || []) || [];
  }) || []
)).sort();

$: allCategories = Array.from(new Map(
  vendors?.flatMap(vendor => vendor.categories ?? []).map(cat => [cat.id, cat.name]) || []
).values()).sort();

$: filteredVendors = vendors?.filter((vendor: Vendor) => {
  const query = searchQuery.toLowerCase();
  const matchesCategory = selectedCategory ? 
    (vendor.categories ?? []).some(cat => 
      cat.name.toLowerCase().includes(selectedCategory.toLowerCase())
    ) : true;
  
  // If 'all' is selected or no cuisines selected, show all
  const matchesCuisine = selectedCuisines.has('all') || selectedCuisines.size === 0 ? true :
    (vendor.categories ?? []).some(cat => 
      selectedCuisines.has(cat.id)
    );
  
  // Check if vendor has menu items matching selected dietary tags
  const matchesDietaryTags = selectedDietaryTags.size === 0 ? true :
    ((vendor as any).menuItems ?? []).some((item: any) => 
      (item.dietaryTags ?? []).some((tag: string) => selectedDietaryTags.has(tag))
    );
  
  return (
    vendor.businessName.toLowerCase().includes(query) || 
    (vendor.description?.toLowerCase() ?? '').includes(query)
  ) && matchesCategory && matchesCuisine && matchesDietaryTags;
}) || [];

function getVendorLink(vendorId: string): string {
  const baseLink = isUserDashboard 
    ? `/user-dashboard/${userId}/events/${event.id}/fnb-menu/${vendorId}`
    : `/events/${event.id}/fnb-menu/${vendorId}`;
  
  // Preserve table parameters
  if (tableCodeParam) {
    const params = new URLSearchParams();
    params.set('tableCode', tableCodeParam);
    if (tableId) params.set('tableId', tableId);
    return `${baseLink}?${params.toString()}`;
  }
  
  return baseLink;
}

async function handleBack() {
  isBackButtonLoading = true;
  try {
    if (isUserDashboard) {
      await goto(`/user-dashboard/${userId}/E-order`);
    } else {
      await goto('/E-order');
    }
  } finally {
    isBackButtonLoading = false;
  }
}
</script>

<div class="min-h-screen bg-gray-50">
  <!-- iOS-style Header with Back Button -->
  <header class="sticky top-0 z-20 bg-white border-b border-gray-200 px-4 py-3">
    <div class="flex items-center">
      <button 
        on:click={async () => {
          isBackButtonLoading = true;
          try {
            if (isUserDashboard) {
              await goto(`/user-dashboard/${userId}/events`);
            } else {
              await goto(`/events/${event.id}/fnb-menu`);
            }
          } finally {
            isBackButtonLoading = false;
          }
        }}
        disabled={isBackButtonLoading}
        class="p-2 -ml-2 rounded-full active:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
        aria-label="Go back"
      >
        {#if isBackButtonLoading}
          <svg class="animate-spin h-5 w-5 text-gray-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        {/if}
      </button>
      <h1 class="text-xl font-semibold ml-2">
        {#if isBackButtonLoading}
          Going Back...
        {:else}
          Vendors Listing
        {/if}
      </h1>
    </div>
  </header>

  <!-- Hero Section with Title -->
  <div class="bg-gray-50 py-16">
    <div class="max-w-7xl mx-auto px-4">
      <h1 class="text-6xl md:text-7xl lg:text-8xl font-black text-center mb-4 tracking-tight">
        VENDORS
      </h1>
      <p class="text-center text-gray-600 text-lg uppercase tracking-wider">
        Discover Food & Beverage Options
      </p>
      
      <!-- Show Table Number if available -->
      {#if tableId}
        <div class="flex justify-center mt-6">
          <div class="px-6 py-2 bg-lime-500 text-white rounded-lg">
            <span class="text-xs uppercase tracking-widest font-medium opacity-90">Table</span>
            <span class="ml-2 text-xl font-bold">{tableId}</span>
          </div>
        </div>
      {/if}
    </div>
  </div>

  <!-- Image-based Cuisine Filter -->
  <div class="px-4 mt-2">
    <!-- Scrollable Container -->
    <div class="cuisine-scroll-container">
      {#each cuisineTypes as cuisine}
        <button
          on:click={() => {
            if (cuisine.id === 'all') {
              selectedCuisines = new Set(['all']);
              selectedCategory = '';
            } else {
              const newSelection = new Set(selectedCuisines);
              if (newSelection.has(cuisine.id)) {
                newSelection.delete(cuisine.id);
                if (newSelection.size === 0) {
                  selectedCuisines = new Set(['all']);
                } else {
                  newSelection.delete('all');
                  selectedCuisines = newSelection;
                }
              } else {
                newSelection.delete('all');
                newSelection.add(cuisine.id);
                selectedCuisines = newSelection;
              }
            }
          }}
          class="flex-shrink-0 inline-block text-center transition-all duration-300 hover:scale-105"
        >
          <div class="w-16 h-16 rounded-full overflow-hidden shadow-md bg-white {selectedCuisines.has(cuisine.id) ? 'shadow-lime-400/50 shadow-lg' : ''}">
            <img 
              src={cuisine.image} 
              alt={cuisine.name}
              class="w-full h-full object-cover {selectedCuisines.has(cuisine.id) ? 'opacity-90' : ''}"
            />
          </div>
          <span class="text-[9px] font-bold uppercase tracking-wider block mt-1.5 transition-all duration-200 {selectedCuisines.has(cuisine.id) ? 'text-lime-600 scale-110' : 'text-gray-500'} max-w-[64px] leading-tight">
            {cuisine.name}
          </span>
        </button>
      {/each}
    </div>
  </div>

  <!-- Search and Filter Section -->
  <div class="px-4 mt-6 space-y-4">
    <!-- Search Bar with Filter Button -->
    <div class="flex gap-2">
      <div class="relative flex-1">
        <input
          type="text"
          bind:value={searchQuery}
          placeholder="Search vendors..."
          class="w-full px-4 py-3 pl-10 rounded-lg bg-white border border-gray-200 text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
        />
        <svg class="absolute left-3 top-3.5 h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>
      
      <!-- Filter Button -->
      <button
        on:click={() => showFilterDropdown = !showFilterDropdown}
        class="px-4 py-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors relative"
      >
        <svg class="w-5 h-5 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
        </svg>
        {#if selectedDietaryTags.size > 0}
          <span class="absolute -top-1 -right-1 w-5 h-5 bg-lime-500 text-white text-xs rounded-full flex items-center justify-center">
            {selectedDietaryTags.size}
          </span>
        {/if}
      </button>
    </div>
    
    <!-- Dietary Filter Modal -->
    {#if showFilterDropdown}
      <div class="fixed inset-0 bg-black/50 z-50 flex items-end" role="dialog" tabindex="0" aria-label="Filter options" on:click|self={() => showFilterDropdown = false} on:keydown={(e) => { if (e.key === 'Escape') showFilterDropdown = false; }}>
        <div class="bg-white rounded-t-2xl w-full max-h-[85vh] flex flex-col animate-slide-up pb-safe">
          <!-- Header -->
          <div class="flex-shrink-0 flex justify-between items-center p-5 border-b border-gray-100">
            <h3 class="text-lg font-semibold text-gray-900">Dietary Filters</h3>
            <button on:click={() => showFilterDropdown = false} class="text-gray-500 hover:text-gray-700" aria-label="Close filter">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <!-- Scrollable Content -->
          <div class="flex-1 overflow-y-auto p-5 min-h-0">
            <div>
              <h4 class="text-sm font-medium text-gray-700 mb-3">Select Dietary Tags ({allDietaryTags.length} available)</h4>
              <div class="grid grid-cols-2 gap-2">
                {#each allDietaryTags as tag}
                  <button
                    on:click={() => {
                      const newTags = new Set(selectedDietaryTags);
                      if (newTags.has(tag)) {
                        newTags.delete(tag);
                      } else {
                        newTags.add(tag);
                      }
                      selectedDietaryTags = newTags;
                    }}
                    class="px-4 py-3 rounded-lg text-sm font-medium transition-all {
                      selectedDietaryTags.has(tag)
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }"
                  >
                    {tag}
                  </button>
                {/each}
                {#if allDietaryTags.length === 0}
                  <p class="text-gray-500 text-xs col-span-2 text-center py-4">No dietary tags available</p>
                {/if}
              </div>
            </div>
          </div>
          
          <!-- Sticky Bottom Buttons -->
          <div class="flex-shrink-0 p-5 border-t border-gray-100 bg-white sticky bottom-0">
            <div class="flex gap-2">
              <button 
                on:click={() => {
                  selectedDietaryTags = new Set();
                }}
                class="flex-1 py-4 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-all"
              >
                Clear All
              </button>
              <button 
                on:click={() => showFilterDropdown = false}
                class="flex-1 py-4 bg-gray-900 text-white rounded-lg font-medium hover:bg-gray-800 transition-all"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      </div>
    {/if}

    <!-- Category Filter Dropdown -->
    <div class="relative">
      <button 
        on:click={() => showCategoryDropdown = !showCategoryDropdown}
        class="w-full flex items-center justify-between px-4 py-3 bg-white rounded-lg border border-gray-200"
      >
        <span class="text-gray-800">{selectedCategory || 'All Categories'}</span>
        <svg 
          class={`h-5 w-5 text-gray-500 transition-transform ${showCategoryDropdown ? 'rotate-180' : ''}`}
          fill="none" 
          viewBox="0 0 24 24" 
          stroke="currentColor"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      
      {#if showCategoryDropdown}
        <div class="absolute z-20 mt-1 w-full bg-white rounded-lg shadow-lg border border-gray-200">
          <div class="py-1 max-h-60 overflow-auto">
            <button 
              on:click={() => { selectedCategory = ''; showCategoryDropdown = false; }}
              class={`w-full text-left px-4 py-2 ${!selectedCategory ? 'bg-gray-100 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}`}
            >
              All Categories
            </button>
            {#each allCategories as category}
              <button 
                on:click={() => { selectedCategory = category; showCategoryDropdown = false; }}
                class={`w-full text-left px-4 py-2 ${selectedCategory === category ? 'bg-gray-100 text-gray-900' : 'text-gray-700 hover:bg-gray-50'}`}
              >
                {category}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>

  <!-- Vendor Grid Section -->
  <main class="p-4">
    {#if vendors.length === 0}
      <div class="text-center py-16">
        <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 class="mt-4 text-lg font-medium text-gray-900">No food vendors available</h3>
        <p class="mt-1 text-sm text-gray-500">Check back later or contact the event organizer</p>
      </div>
    {:else}
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {#each filteredVendors as vendor (vendor.id)}
          <button 
            on:click={async () => {
              loadingVendorId = vendor.id;
              try {
                await goto(getVendorLink(vendor.id));
              } finally {
                loadingVendorId = null;
              }
            }}
            disabled={loadingVendorId === vendor.id}
            class="block active:scale-[0.98] transition-transform w-full text-left disabled:opacity-75 disabled:cursor-not-allowed"
          >
            <VendorCard 
              vendor={vendor}
              isLoading={loadingVendorId === vendor.id}
            />
          </button>
        {/each}
      </div>
    {/if}
  </main>
</div>

<!-- Pending Orders Notification -->
<PendingOrderNotification />

<style>
  .cuisine-scroll-container {
    display: flex;
    overflow-x: auto;
    overflow-y: hidden;
    white-space: nowrap;
    gap: 1rem;
    padding-bottom: 0.5rem;
    scroll-behavior: smooth;
    -webkit-overflow-scrolling: touch;
  }
  
  .cuisine-scroll-container::-webkit-scrollbar {
    display: none;
  }
  
  .cuisine-scroll-container {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
  
  .animate-slide-up {
    animation: slideUp 0.3s ease-out forwards;
  }
  
  @keyframes slideUp {
    from {
      transform: translateY(100%);
    }
    to {
      transform: translateY(0);
    }
  }
</style>