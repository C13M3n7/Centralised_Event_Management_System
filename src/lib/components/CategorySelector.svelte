<script lang="ts">
  import { CUISINE_CATEGORIES, GROUPED_CATEGORIES, MAX_CATEGORY_SELECTIONS, DEFAULT_CATEGORY_IMAGE, createCustomCategory, validateCategorySelection, type CuisineCategory } from '$lib/constants/cuisineCategories';
  import type { VendorCategory } from '$features/shared/types/vendor';
  
  export let selectedCategories: VendorCategory[] = [];
  export let error: string = '';
  
  let customCategoryName = '';
  let customCategories: VendorCategory[] = [];
  let showCustomInput = false;
  let customInputError = '';
  
  // Convert VendorCategory[] to Set<string> for easier checkbox handling
  $: selectedIds = new Set(selectedCategories.map(c => c.id));
  
  // Reactive validation
  $: {
    const allCategories = [...selectedCategories, ...customCategories];
    const validation = validateCategorySelection(allCategories);
    error = validation.error || '';
  }
  
  function toggleCategory(category: CuisineCategory) {
    const id = category.id;
    
    if (selectedIds.has(id)) {
      // Remove category
      selectedCategories = selectedCategories.filter(c => c.id !== id);
    } else {
      // Check if we've reached the maximum
      if (selectedCategories.length + customCategories.length >= MAX_CATEGORY_SELECTIONS) {
        error = `You can select a maximum of ${MAX_CATEGORY_SELECTIONS} categories`;
        return;
      }
      
      // Add category
      selectedCategories = [...selectedCategories, {
        id: category.id,
        name: category.name,
        image: category.image
      }];
    }
  }
  
  function addCustomCategory() {
    customInputError = '';
    
    if (!customCategoryName.trim()) {
      customInputError = 'Please enter a category name';
      return;
    }
    
    if (customCategoryName.trim().length > 30) {
      customInputError = 'Category name must be 30 characters or less';
      return;
    }
    
    if (selectedCategories.length + customCategories.length >= MAX_CATEGORY_SELECTIONS) {
      customInputError = `You can select a maximum of ${MAX_CATEGORY_SELECTIONS} categories`;
      return;
    }
    
    const customCat = createCustomCategory(customCategoryName.trim());
    
    // Check for duplicates
    if ([...selectedCategories, ...customCategories].some(c => c.id === customCat.id)) {
      customInputError = 'This category already exists';
      return;
    }
    
    customCategories = [...customCategories, customCat];
    selectedCategories = [...selectedCategories, customCat];
    customCategoryName = '';
    showCustomInput = false;
  }
  
  function removeCustomCategory(categoryId: string) {
    customCategories = customCategories.filter(c => c.id !== categoryId);
    selectedCategories = selectedCategories.filter(c => c.id !== categoryId);
  }
</script>

<div class="space-y-6">
  <!-- Header -->
  <div>
    <h3 class="text-lg font-semibold text-gray-900 mb-2">Cuisine Categories *</h3>
    <p class="text-sm text-gray-600">
      Select up to {MAX_CATEGORY_SELECTIONS} categories that best describe your food offerings
      ({selectedCategories.length + customCategories.length}/{MAX_CATEGORY_SELECTIONS} selected)
    </p>
  </div>

  <!-- Category Groups -->
  <div class="space-y-6">
    <!-- Asian -->
    {#if GROUPED_CATEGORIES.asian.length > 0}
      <div>
        <h4 class="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-orange-500"></span>
          Asian Cuisine
        </h4>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {#each GROUPED_CATEGORIES.asian as category}
            <button
              type="button"
              on:click={() => toggleCategory(category)}
              class="flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all hover:shadow-md
                {selectedIds.has(category.id) 
                  ? 'border-[#024a72] bg-blue-50' 
                  : 'border-gray-200 hover:border-gray-300 bg-white'}"
            >
              <div class="relative w-16 h-16">
                <img 
                  src={category.image} 
                  alt={category.name}
                  class="w-full h-full object-contain rounded-lg"
                />
                {#if selectedIds.has(category.id)}
                  <div class="absolute -top-1 -right-1 w-5 h-5 bg-[#024a72] rounded-full flex items-center justify-center">
                    <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                {/if}
              </div>
              <span class="text-xs font-medium text-gray-900 text-center">{category.name}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Western -->
    {#if GROUPED_CATEGORIES.western.length > 0}
      <div>
        <h4 class="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-amber-600"></span>
          Western Cuisine
        </h4>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {#each GROUPED_CATEGORIES.western as category}
            <button
              type="button"
              on:click={() => toggleCategory(category)}
              class="flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all hover:shadow-md
                {selectedIds.has(category.id) 
                  ? 'border-[#024a72] bg-blue-50' 
                  : 'border-gray-200 hover:border-gray-300 bg-white'}"
            >
              <div class="relative w-16 h-16">
                <img 
                  src={category.image} 
                  alt={category.name}
                  class="w-full h-full object-contain rounded-lg"
                />
                {#if selectedIds.has(category.id)}
                  <div class="absolute -top-1 -right-1 w-5 h-5 bg-[#024a72] rounded-full flex items-center justify-center">
                    <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                {/if}
              </div>
              <span class="text-xs font-medium text-gray-900 text-center">{category.name}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Desserts -->
    {#if GROUPED_CATEGORIES.dessert.length > 0}
      <div>
        <h4 class="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-pink-500"></span>
          Desserts & Sweets
        </h4>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {#each GROUPED_CATEGORIES.dessert as category}
            <button
              type="button"
              on:click={() => toggleCategory(category)}
              class="flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all hover:shadow-md
                {selectedIds.has(category.id) 
                  ? 'border-[#024a72] bg-blue-50' 
                  : 'border-gray-200 hover:border-gray-300 bg-white'}"
            >
              <div class="relative w-16 h-16">
                <img 
                  src={category.image} 
                  alt={category.name}
                  class="w-full h-full object-contain rounded-lg"
                />
                {#if selectedIds.has(category.id)}
                  <div class="absolute -top-1 -right-1 w-5 h-5 bg-[#024a72] rounded-full flex items-center justify-center">
                    <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                {/if}
              </div>
              <span class="text-xs font-medium text-gray-900 text-center">{category.name}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Drinks -->
    {#if GROUPED_CATEGORIES.drinks.length > 0}
      <div>
        <h4 class="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-blue-500"></span>
          Beverages & Drinks
        </h4>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {#each GROUPED_CATEGORIES.drinks as category}
            <button
              type="button"
              on:click={() => toggleCategory(category)}
              class="flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all hover:shadow-md
                {selectedIds.has(category.id) 
                  ? 'border-[#024a72] bg-blue-50' 
                  : 'border-gray-200 hover:border-gray-300 bg-white'}"
            >
              <div class="relative w-16 h-16">
                <img 
                  src={category.image} 
                  alt={category.name}
                  class="w-full h-full object-contain rounded-lg"
                />
                {#if selectedIds.has(category.id)}
                  <div class="absolute -top-1 -right-1 w-5 h-5 bg-[#024a72] rounded-full flex items-center justify-center">
                    <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                {/if}
              </div>
              <span class="text-xs font-medium text-gray-900 text-center">{category.name}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Other -->
    {#if GROUPED_CATEGORIES.other.length > 0}
      <div>
        <h4 class="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-gray-500"></span>
          Other Categories
        </h4>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {#each GROUPED_CATEGORIES.other as category}
            <button
              type="button"
              on:click={() => toggleCategory(category)}
              class="flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all hover:shadow-md
                {selectedIds.has(category.id) 
                  ? 'border-[#024a72] bg-blue-50' 
                  : 'border-gray-200 hover:border-gray-300 bg-white'}"
            >
              <div class="relative w-16 h-16">
                <img 
                  src={category.image} 
                  alt={category.name}
                  class="w-full h-full object-contain rounded-lg"
                />
                {#if selectedIds.has(category.id)}
                  <div class="absolute -top-1 -right-1 w-5 h-5 bg-[#024a72] rounded-full flex items-center justify-center">
                    <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                {/if}
              </div>
              <span class="text-xs font-medium text-gray-900 text-center">{category.name}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <!-- Custom Categories Section -->
  <div class="border-t pt-6">
    <div class="mb-3">
      <h4 class="text-sm font-medium text-gray-700 mb-1">Add Custom Category</h4>
      <p class="text-xs text-gray-500">Can't find your category? Add a custom one!</p>
    </div>

    <!-- Custom Categories List -->
    {#if customCategories.length > 0}
      <div class="flex flex-wrap gap-2 mb-3">
        {#each customCategories as customCat}
          <div class="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg border border-gray-300">
            <img src={customCat.image} alt={customCat.name} class="w-6 h-6 object-contain" />
            <span class="text-sm font-medium text-gray-900">{customCat.name}</span>
            <button
              type="button"
              on:click={() => removeCustomCategory(customCat.id)}
              class="ml-2 text-red-600 hover:text-red-700"
              aria-label="Remove {customCat.name}"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        {/each}
      </div>
    {/if}

    <!-- Custom Category Input -->
    {#if !showCustomInput}
      <button
        type="button"
        on:click={() => showCustomInput = true}
        disabled={selectedCategories.length + customCategories.length >= MAX_CATEGORY_SELECTIONS}
        class="w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-[#024a72] hover:text-[#024a72] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <svg class="w-5 h-5 mx-auto mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        <span class="text-sm font-medium">Add Custom Category</span>
      </button>
    {:else}
      <div class="flex gap-2">
        <input
          type="text"
          bind:value={customCategoryName}
          on:keydown={(e) => e.key === 'Enter' && addCustomCategory()}
          placeholder="e.g., Hotdog Stall, Bubble Tea"
          maxlength={30}
          class="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#024a72] focus:border-[#024a72]"
          class:border-red-500={customInputError}
        />
        <button
          type="button"
          on:click={addCustomCategory}
          class="px-4 py-2 bg-[#024a72] text-white rounded-lg hover:bg-[#023556] transition-colors"
        >
          Add
        </button>
        <button
          type="button"
          on:click={() => { showCustomInput = false; customCategoryName = ''; customInputError = ''; }}
          class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
        >
          Cancel
        </button>
      </div>
      {#if customInputError}
        <p class="mt-1 text-sm text-red-600">{customInputError}</p>
      {/if}
    {/if}
  </div>

  <!-- Error Message -->
  {#if error}
    <p class="text-sm text-red-600 font-medium">{error}</p>
  {/if}
</div>
