<script lang="ts">
  import { createEventDispatcher, tick } from 'svelte';
  import { v4 as uuidv4 } from 'uuid';
  import type { MenuItem } from '$features/fnb/types/menu';
  import { uploadMenuImage, validateMenuImage, fileToBase64 } from '$lib/services/menuImageService';

  export let item: MenuItem | null = null;
  export let menuItems: MenuItem[] = [];
  export let vendorId: string;
  export let eventId: string;
  
  const dispatch = createEventDispatcher();

  // Form data with all MenuItem fields (removed averageRating)
  let formData = {
    name: '',
    description: '',
    basePrice: 0,
    category: '',
    preparationTimeMinutes: 15,
    dietaryTags: [] as string[],
    imageUrl: '',
    imageFile: null as File | null,
    isAvailable: true,
    variants: [] as Array<{ name: string; priceAdjustment: number }>
  };

  // Track if form has been submitted
  let formSubmitted = false;
  
  // Loading states for buttons
  let isSubmitting = false;
  let isDeleting = false;
  let isClosing = false;
  let isUploadingImage = false;
  let imageUploadError = '';
  
  // Real-time validation errors
  let validationErrors = {
    name: '',
    description: '',
    basePrice: '',
    category: '',
    preparationTimeMinutes: '',
    variants: [] as string[]
  };
  
  // Available categories - now includes existing categories from menuItems
  let categories = [
    'Main Course',
    'Snacks and Sides',
    'Beverages',
    'Desserts',
    'Specials'
  ];

  // Extract existing categories from menu items and add to the list
  $: {
    const existingCategories = [...new Set(menuItems.map(item => item.category).filter(Boolean))];
    const allCategories = [...new Set([...categories, ...existingCategories])];
    categories = allCategories.sort();
  }

  // Custom category input
  let showCustomCategory = false;
  let customCategory = '';
  let showManageCategories = false;

  // Dietary options
  const dietaryOptions = [
    { id: 'halal', label: 'Halal' },
    { id: 'vegetarian', label: 'Vegetarian' },
    { id: 'vegan', label: 'Vegan' },
    { id: 'glutenFree', label: 'Gluten Free' }
  ];

  // Initialize form with all MenuItem fields (removed averageRating)
  $: if (item) {
    formData = {
      name: item.name,
      description: item.description || '',
      basePrice: item.basePrice,
      category: item.category || categories[0],
      preparationTimeMinutes: item.preparationTimeMinutes || 15,
      dietaryTags: item.dietaryTags ? [...item.dietaryTags] : [],
      imageFile: null,
      imageUrl: item.imageUrl || '',
      isAvailable: item.isAvailable ?? true,
      variants: item.variants ? [...item.variants] : []
    };
  }
  
  // Track if form has been initialized to prevent reset
  let formInitialized = false;
  
  // Initialize defaults only once when creating new item
  if (!item && !formInitialized) {
    formData = {
      name: '',
      description: '',
      basePrice: 0,
      category: categories[0] || '',
      preparationTimeMinutes: 15,
      dietaryTags: [],
      imageFile: null,
      imageUrl: '',
      isAvailable: true,
      variants: []
    };
    formInitialized = true;
  }

  // Handle image upload
  async function handleImageUpload(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    
    // Clear previous error
    imageUploadError = '';
    
    // Validate image
    const validationError = validateMenuImage(file);
    if (validationError) {
      imageUploadError = validationError;
      return;
    }
    
    try {
      isUploadingImage = true;
      
      // Convert file to base64
      const base64Data = await fileToBase64(file);
      
      // Upload to Firebase using Cloud Function
      const imageUrl = await uploadMenuImage(
        base64Data,
        vendorId,
        eventId,
        item?.id // Include item ID if editing
      );
      
      // Update form data with the uploaded image URL
      formData.imageUrl = imageUrl;
      formData.imageFile = file;
      
    } catch (error: any) {
      console.error('Error uploading image:', error);
      imageUploadError = error.message || 'Failed to upload image. Please try again.';
      // Clear the file input
      (event.target as HTMLInputElement).value = '';
    } finally {
      isUploadingImage = false;
    }
  }

  // Check for duplicate menu item names
  function isDuplicate(name: string, currentId?: string): boolean {
    return menuItems.some(
      menuItem => menuItem.name.toLowerCase() === name.toLowerCase() && 
                 menuItem.id !== currentId
    );
  }

  // Comprehensive validation functions
  function validateName(name: string): string {
    if (!name || name.trim().length === 0) {
      return 'Item name is required';
    }
    if (name.trim().length < 2) {
      return 'Item name must be at least 2 characters long';
    }
    if (name.trim().length > 100) {
      return 'Item name must be less than 100 characters';
    }
    if (isDuplicate(name.trim(), item?.id)) {
      return 'An item with this name already exists';
    }
    return '';
  }

  function validateDescription(description: string): string {
    if (description && description.length > 500) {
      return 'Description must be less than 500 characters';
    }
    return '';
  }

  function validateBasePrice(price: number): string {
    if (price === null || price === undefined || isNaN(price)) {
      return 'Price is required';
    }
    if (price < 0) {
      return 'Price cannot be negative';
    }
    if (price === 0) {
      return 'Price must be greater than RM 0';
    }
    if (price > 10000) {
      return 'Price cannot exceed RM 10,000 per item';
    }
    if (!/^\d+(\.\d{1,2})?$/.test(price.toString())) {
      return 'Price must have at most 2 decimal places';
    }
    return '';
  }

  function validateCategory(category: string): string {
    if (!category || category.trim().length === 0) {
      return 'Category is required';
    }
    return '';
  }

  function validatePreparationTime(time: number): string {
    if (time === null || time === undefined || isNaN(time)) {
      return 'Preparation time is required';
    }
    if (time < 1) {
      return 'Preparation time must be at least 1 minute';
    }
    if (time > 480) {
      return 'Preparation time cannot exceed 8 hours (480 minutes)';
    }
    if (!Number.isInteger(time)) {
      return 'Preparation time must be a whole number';
    }
    return '';
  }

  function validateVariant(variant: { name: string; priceAdjustment: number }, index: number): string {
    if (!variant.name || variant.name.trim().length === 0) {
      return 'Variant name is required';
    }
    if (variant.name.trim().length < 2) {
      return 'Variant name must be at least 2 characters';
    }
    if (variant.name.trim().length > 50) {
      return 'Variant name must be less than 50 characters';
    }
    if (variant.priceAdjustment === null || variant.priceAdjustment === undefined || isNaN(variant.priceAdjustment)) {
      return 'Price adjustment is required';
    }
    if (variant.priceAdjustment < 0) {
      return 'Price adjustment cannot be negative';
    }
    if (variant.priceAdjustment > 1000) {
      return 'Price adjustment cannot exceed RM 1,000';
    }
    if (!/^\d+(\.\d{1,2})?$/.test(variant.priceAdjustment.toString())) {
      return 'Price adjustment must have at most 2 decimal places';
    }
    // Check for duplicate variant names
    const duplicateIndex = formData.variants.findIndex((v, i) => 
      i !== index && v.name.toLowerCase().trim() === variant.name.toLowerCase().trim()
    );
    if (duplicateIndex !== -1) {
      return 'Variant name must be unique';
    }
    return '';
  }

  // Real-time validation functions
  function validateFieldRealTime(field: string, value: any) {
    switch (field) {
      case 'name':
        validationErrors.name = validateName(value);
        break;
      case 'description':
        validationErrors.description = validateDescription(value);
        break;
      case 'basePrice':
        validationErrors.basePrice = validateBasePrice(value);
        break;
      case 'category':
        validationErrors.category = validateCategory(value);
        break;
      case 'preparationTimeMinutes':
        validationErrors.preparationTimeMinutes = validatePreparationTime(value);
        break;
    }
    validationErrors = { ...validationErrors }; // Trigger reactivity
  }

  function validateAllVariants() {
    validationErrors.variants = formData.variants.map((variant, index) => 
      validateVariant(variant, index)
    );
    validationErrors = { ...validationErrors }; // Trigger reactivity
  }

  // Check if form is valid
  function isFormValid(): boolean {
    return !validationErrors.name &&
           !validationErrors.description &&
           !validationErrors.basePrice &&
           !validationErrors.category &&
           !validationErrors.preparationTimeMinutes &&
           validationErrors.variants.every(error => !error);
  }

  // Toggle dietary tag
  function toggleDietaryTag(tag: string) {
    if (formData.dietaryTags.includes(tag)) {
      formData.dietaryTags = formData.dietaryTags.filter(t => t !== tag);
    } else {
      formData.dietaryTags = [...formData.dietaryTags, tag];
    }
  }

  // Handle adding custom category
  function addCustomCategory() {
    if (customCategory.trim()) {
      const newCategory = customCategory.trim();
      if (!categories.includes(newCategory)) {
        categories = [...categories, newCategory].sort();
      }
      formData.category = newCategory;
      customCategory = '';
      showCustomCategory = false;
    }
  }

  // Check if a category is in use by any menu items
  function isCategoryInUse(category: string): boolean {
    return menuItems.some(item => item.category === category);
  }

  // Get the default categories that shouldn't be deleted
  const defaultCategories = [
    'Main Course',
    'Snacks and Sides',
    'Beverages',
    'Desserts',
    'Specials'
  ];

  // Handle removing a category
  function removeCategory(categoryToRemove: string) {
    // Don't allow removing if it's in use
    if (isCategoryInUse(categoryToRemove)) {
      alert(`Cannot remove "${categoryToRemove}" because it is currently being used by menu items.`);
      return;
    }
    
    // Remove the category
    categories = categories.filter(cat => cat !== categoryToRemove);
    
    // If the current form category was removed, reset to first available
    if (formData.category === categoryToRemove) {
      formData.category = categories[0] || '';
    }
  }

  // Handle category selection change
  function handleCategoryChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    if (target.value === '__custom__') {
      showCustomCategory = true;
      showManageCategories = false;
      customCategory = '';
    } else {
      formData.category = target.value;
      showCustomCategory = false;
      showManageCategories = false;
      validateFieldRealTime('category', target.value);
    }
  }

  // Handle form submission with comprehensive validation
  function handleSubmit() {
    isSubmitting = true;
    formSubmitted = true;
    
    // Brief loading feedback
    setTimeout(() => {
      // Run all validations
      validateFieldRealTime('name', formData.name);
      validateFieldRealTime('description', formData.description);
      validateFieldRealTime('basePrice', formData.basePrice);
      validateFieldRealTime('category', formData.category);
      validateFieldRealTime('preparationTimeMinutes', formData.preparationTimeMinutes);
      validateAllVariants();

      // Check if form is valid
      if (!isFormValid()) {
        isSubmitting = false;
        return;
      }

      // Create the complete menu item object (removed averageRating)
      const menuItem: MenuItem = {
        id: item?.id || uuidv4(),
        name: formData.name.trim(),
        description: formData.description.trim(),
        basePrice: parseFloat(formData.basePrice.toString()),
        category: formData.category,
        preparationTimeMinutes: formData.preparationTimeMinutes,
        dietaryTags: formData.dietaryTags,
        imageUrl: formData.imageUrl,
        isAvailable: formData.isAvailable,
        variants: formData.variants.filter(v => v.name.trim() !== ''),
        vendorId: item?.vendorId || '', // Should be set by parent component
        vendorBusinessName: item?.vendorBusinessName || '', // Should be set by parent component
        createdAt: item?.createdAt || new Date(),
        updatedAt: new Date()
      };

      if (item) {
        dispatch('update', menuItem);
      } else {
        dispatch('create', menuItem);
      }
      
      dispatch('close');
      isSubmitting = false;
    }, 150);
  }

  // Handle delete - dispatch to parent to use custom modal
  function handleDelete() {
    if (item) {
      isDeleting = true;
      
      // Brief loading feedback before dispatching
      setTimeout(() => {
        dispatch('delete', item);
        isDeleting = false;
      }, 150);
    }
  }
  
  // Handle close with loading feedback
  function handleClose() {
    isClosing = true;
    
    setTimeout(() => {
      dispatch('close');
      isClosing = false;
    }, 150);
  }
</script>

<!-- Main Modal - Updated for full-screen mobile/tablet -->
<div class="fixed inset-0 z-[1000] overflow-y-auto bg-white">
  <div class="flex flex-col h-full">
    <!-- Modal Header -->
    <div class="sticky top-0 z-10 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
      <h2 class="text-xl font-semibold">
        {item ? 'Edit Menu Item' : 'Add New Menu Item'}
      </h2>
      <button
        on:click={handleClose}
        class="p-1 rounded-full text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 flex items-center justify-center"
        aria-label="Close"
        disabled={isClosing}
      >
        {#if isClosing}
          <div class="w-6 h-6 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        {/if}
      </button>
    </div>

    <!-- Modal Content - Scrollable area -->
    <div class="flex-1 overflow-y-auto p-4">
      <form on:submit|preventDefault={handleSubmit}>
        <!-- Name -->
        <div class="mb-4">
          <label for="name" class="block text-sm font-medium text-gray-700 mb-1">
            Item Name *
          </label>
          <input
            id="name"
            type="text"
            bind:value={formData.name}
            on:input={() => validateFieldRealTime('name', formData.name)}
            on:blur={() => validateFieldRealTime('name', formData.name)}
            class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            class:border-red-300={validationErrors.name}
            placeholder="Enter item name (2-100 characters)"
          />
          {#if validationErrors.name}
            <p class="mt-1 text-sm text-red-600">{validationErrors.name}</p>
          {/if}
        </div>

        <!-- Description -->
        <div class="mb-4">
          <div class="flex justify-between items-center mb-1">
            <label for="description" class="block text-sm font-medium text-gray-700">
              Description
            </label>
            <span class="text-xs {(formData.description?.length || 0) > 450 ? 'text-red-500' : 'text-gray-500'}">
              {500 - (formData.description?.length || 0)} chars remaining
            </span>
          </div>
          <textarea
            id="description"
            bind:value={formData.description}
            on:input={() => validateFieldRealTime('description', formData.description)}
            on:blur={() => validateFieldRealTime('description', formData.description)}
            rows={3}
            maxlength="500"
            placeholder="Describe your menu item (max 500 characters)"
            class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 resize-none"
            class:border-red-300={validationErrors.description}
          ></textarea>
          {#if validationErrors.description}
            <p class="mt-1 text-sm text-red-600">{validationErrors.description}</p>
          {/if}
        </div>

        <!-- Price -->
        <div class="mb-4">
          <label for="basePrice" class="block text-sm font-medium text-gray-700 mb-1">
            Price *
          </label>
          <div class="relative rounded-md shadow-sm">
            <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <span class="text-gray-500 sm:text-sm">RM</span>
            </div>
            <input
              id="basePrice"
              type="number"
              min="0.01"
              max="10000"
              step="0.01"
              bind:value={formData.basePrice}
              on:input={() => validateFieldRealTime('basePrice', formData.basePrice)}
              on:blur={() => validateFieldRealTime('basePrice', formData.basePrice)}
              class="pl-10 w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              class:border-red-300={validationErrors.basePrice}
              placeholder="0.01 - 10,000.00"
            />
          </div>
          {#if validationErrors.basePrice}
            <p class="mt-1 text-sm text-red-600">{validationErrors.basePrice}</p>
          {/if}
        </div>

        <!-- Category -->
        <div class="mb-4">
          <div class="flex items-center justify-between mb-1">
            <label for="category" class="block text-sm font-medium text-gray-700">
              Category *
            </label>
            {#if !showCustomCategory && !showManageCategories}
              <button
                type="button"
                on:click={() => showManageCategories = true}
                class="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                Manage Categories
              </button>
            {/if}
          </div>
          
          {#if showManageCategories}
            <!-- Manage Categories View -->
            <div class="bg-gray-50 rounded-md p-3 space-y-2">
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-medium text-gray-700">Your Categories</span>
                <button
                  type="button"
                  on:click={() => showManageCategories = false}
                  class="text-sm text-gray-600 hover:text-gray-700"
                >
                  Done
                </button>
              </div>
              <div class="space-y-1 max-h-48 overflow-y-auto">
                {#each categories as category}
                  <div class="flex items-center justify-between bg-white px-3 py-2 rounded border border-gray-200">
                    <span class="text-sm">{category}</span>
                    <div class="flex items-center gap-2">
                      {#if isCategoryInUse(category)}
                        <span class="text-xs text-gray-500 italic">In use</span>
                      {/if}
                      {#if !defaultCategories.includes(category)}
                        <button
                          type="button"
                          on:click={() => removeCategory(category)}
                          disabled={isCategoryInUse(category)}
                          class="text-red-600 hover:text-red-700 disabled:text-gray-400 disabled:cursor-not-allowed"
                          title={isCategoryInUse(category) ? 'Category is in use by menu items' : 'Remove category'}
                        >
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      {:else}
                        <span class="text-xs text-gray-400 italic">Default</span>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
              <p class="text-xs text-gray-500 mt-2">
                Note: Default categories and categories in use cannot be removed.
              </p>
            </div>
          {:else if !showCustomCategory}
            <div class="flex space-x-2">
              <select
                id="category"
                value={formData.category}
                on:change={handleCategoryChange}
                class="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                class:border-red-300={validationErrors.category}
              >
                <option value="">Select a category</option>
                {#each categories as category}
                  <option value={category}>{category}</option>
                {/each}
                <option value="__custom__">+ Create new category</option>
              </select>
            </div>
          {:else}
            <div class="space-y-2">
              <!-- Mobile/Tablet Layout (up to 1023px) -->
              <div class="flex flex-col lg:hidden space-y-2">
                <input
                  type="text"
                  bind:value={customCategory}
                  placeholder="Enter new category name"
                  class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  on:keydown={(e) => e.key === 'Enter' && addCustomCategory()}
                />
                <div class="flex space-x-2">
                  <button
                    type="button"
                    on:click={addCustomCategory}
                    class="flex-1 px-3 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 font-medium"
                  >
                    Add Category
                  </button>
                  <button
                    type="button"
                    on:click={() => { showCustomCategory = false; customCategory = ''; }}
                    class="flex-1 px-3 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-500 font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </div>
              
              <!-- Desktop Layout (1024px and above) -->
              <div class="hidden lg:flex space-x-2">
                <input
                  type="text"
                  bind:value={customCategory}
                  placeholder="Enter new category name"
                  class="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  on:keydown={(e) => e.key === 'Enter' && addCustomCategory()}
                />
                <button
                  type="button"
                  on:click={addCustomCategory}
                  class="px-4 py-2 bg-lime-500 text-neutral-900 rounded-md hover:bg-lime-600 focus:outline-none focus:ring-2 focus:ring-lime-500 font-medium whitespace-nowrap"
                >
                  Add Category
                </button>
                <button
                  type="button"
                  on:click={() => { showCustomCategory = false; customCategory = ''; }}
                  class="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-500 font-medium"
                >
                  Cancel
                </button>
              </div>
              
              <p class="text-sm text-gray-500">
                Press Enter or click Add Category to create the new category
              </p>
            </div>
          {/if}
          {#if validationErrors.category}
            <p class="mt-1 text-sm text-red-600">{validationErrors.category}</p>
          {/if}
        </div>

        <!-- Preparation Time -->
        <div class="mb-4">
          <label for="preparationTimeMinutes" class="block text-sm font-medium text-gray-700 mb-1">
            Preparation Time (minutes) *
          </label>
          <input
            id="preparationTimeMinutes"
            type="number"
            min="1"
            max="480"
            step="1"
            bind:value={formData.preparationTimeMinutes}
            on:input={() => validateFieldRealTime('preparationTimeMinutes', formData.preparationTimeMinutes)}
            on:blur={() => validateFieldRealTime('preparationTimeMinutes', formData.preparationTimeMinutes)}
            class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            class:border-red-300={validationErrors.preparationTimeMinutes}
            placeholder="1 - 480 minutes"
          />
          {#if validationErrors.preparationTimeMinutes}
            <p class="mt-1 text-sm text-red-600">{validationErrors.preparationTimeMinutes}</p>
          {/if}
        </div>

        <!-- Availability -->
        <div class="mb-4">
          <label for="isAvailable" class="block text-sm font-medium text-gray-700 mb-1">
            Availability
          </label>
          <div class="flex items-center">
            <input
              id="isAvailable"
              type="checkbox"
              bind:checked={formData.isAvailable}
              class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <label for="isAvailable" class="ml-2 block text-sm text-gray-700">
              Available for order
            </label>
          </div>
        </div>

        <!-- Dietary Info -->
        <div class="mb-4">
          <label for="dietary-info" class="block text-sm font-medium text-gray-700 mb-2">
            Dietary Information
          </label>
          <div class="space-y-2">
            {#each dietaryOptions as option}
              <div class="flex items-center">
                <input
                  id={option.id}
                  type="checkbox"
                  checked={formData.dietaryTags.includes(option.id)}
                  on:change={() => toggleDietaryTag(option.id)}
                  class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label for={option.id} class="ml-2 block text-sm text-gray-700">
                  {option.label}
                </label>
              </div>
            {/each}
          </div>
        </div>

        <!-- Variants Section -->
        <div class="mb-4">
          <div class="flex items-center justify-between mb-2">
            <span class="block text-sm font-medium text-gray-700">
              Variants (Optional)
              {#if formData.variants.length > 0}
                <span class="text-xs text-gray-500 ml-1">({formData.variants.length} variant{formData.variants.length !== 1 ? 's' : ''})</span>
              {/if}
            </span>
            <button
              type="button"
              on:click={async () => {
                formData.variants = [...formData.variants, { name: '', priceAdjustment: 0 }];
                validateAllVariants();
                // Focus the new input after it's rendered
                await tick();
                const inputs = document.querySelectorAll('input[placeholder*="Variant name"]');
                const lastInput = inputs[inputs.length - 1] as HTMLInputElement;
                if (lastInput) lastInput.focus();
              }}
              class="text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center space-x-1"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              <span>Add Variant</span>
            </button>
          </div>
          
          {#if formData.variants.length > 0}
            <!-- Scrollable variants container with max height -->
            <div class="bg-gray-50 rounded-md p-3">
              <div class="space-y-2 max-h-64 overflow-y-auto">
                {#each formData.variants as variant, index}
                  <div class="bg-white rounded-md border border-gray-200 p-3">
                    <div class="flex gap-2 items-start">
                      <div class="flex-1 space-y-2">
                        <div>
                          <input
                            type="text"
                            bind:value={variant.name}
                            on:input={() => {
                              validationErrors.variants[index] = validateVariant(variant, index);
                              validationErrors = { ...validationErrors };
                            }}
                            on:blur={() => {
                              validationErrors.variants[index] = validateVariant(variant, index);
                              validationErrors = { ...validationErrors };
                            }}
                            on:keydown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                // Move to price adjustment field
                                const priceInput = e.currentTarget.closest('.bg-white')?.querySelector('input[type="number"]');
                                if (priceInput instanceof HTMLInputElement) {
                                  priceInput.focus();
                                }
                              }
                            }}
                            placeholder="Variant name (e.g., Small, Medium, Large)"
                            class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                            class:border-red-300={validationErrors.variants[index]}
                          />
                        </div>
                        <div class="relative">
                          <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500 text-sm">+RM</span>
                          <input
                            type="number"
                            min="0"
                            max="1000"
                            step="0.01"
                            bind:value={variant.priceAdjustment}
                            on:input={() => {
                              validationErrors.variants[index] = validateVariant(variant, index);
                              validationErrors = { ...validationErrors };
                            }}
                            on:blur={() => {
                              validationErrors.variants[index] = validateVariant(variant, index);
                              validationErrors = { ...validationErrors };
                            }}
                            on:keydown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                // Add a new variant if current one is valid
                                if (variant.name.trim() && !validationErrors.variants[index]) {
                                  formData.variants = [...formData.variants, { name: '', priceAdjustment: 0 }];
                                  validateAllVariants();
                                  // Focus will be handled by the Add Variant button's click handler
                                  setTimeout(async () => {
                                    await tick();
                                    const inputs = document.querySelectorAll('input[placeholder*="Variant name"]');
                                    const lastInput = inputs[inputs.length - 1] as HTMLInputElement;
                                    if (lastInput) lastInput.focus();
                                  }, 50);
                                }
                              }
                            }}
                            placeholder="Price adjustment (0.00)"
                            class="w-full pl-12 pr-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                            class:border-red-300={validationErrors.variants[index]}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        on:click={() => {
                          formData.variants = formData.variants.filter((_, i) => i !== index);
                          validateAllVariants();
                        }}
                        class="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors flex-shrink-0"
                        title="Remove variant"
                      >
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                    {#if validationErrors.variants[index]}
                      <p class="mt-2 text-sm text-red-600">{validationErrors.variants[index]}</p>
                    {/if}
                  </div>
                {/each}
              </div>
              <p class="text-xs text-gray-500 mt-2">
                Scroll to view all variants. Press Enter to move between fields or add new variant.
              </p>
            </div>
          {:else}
            <p class="text-sm text-gray-500 italic">
              No variants added. Click "Add Variant" to create size options or variations (e.g., Small, Medium, Large).
            </p>
          {/if}
        </div>

        <!-- Image Upload -->
        <div class="mb-6">
          <label for="image-upload" class="block text-sm font-medium text-gray-700 mb-2">
            Item Image
          </label>
          <div class="flex items-center">
            {#if formData.imageUrl}
              <img
                src={formData.imageUrl}
                alt="Preview"
                class="h-20 w-20 object-cover rounded-md mr-4"
              />
            {:else}
              <div class="h-20 w-20 bg-gray-200 rounded-md flex items-center justify-center text-gray-400 mr-4">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="h-8 w-8"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </div>
            {/if}
            <div>
              <input
                id="image-upload"
                type="file"
                accept="image/*"
                on:change={handleImageUpload}
                class="hidden"
              />
              <label
                for="image-upload"
                class="cursor-pointer bg-white py-2 px-3 border border-gray-300 rounded-md shadow-sm text-sm leading-4 font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 flex items-center space-x-2"
                class:opacity-50={isUploadingImage}
                class:cursor-not-allowed={isUploadingImage}
              >
                {#if isUploadingImage}
                  <div class="w-4 h-4 border-2 border-gray-700 border-t-transparent rounded-full animate-spin"></div>
                  <span>Uploading...</span>
                {:else}
                  <span>{formData.imageUrl ? 'Change Image' : 'Upload Image'}</span>
                {/if}
              </label>
              <p class="mt-1 text-xs text-gray-500">
                JPG, PNG, WebP up to 5MB
              </p>
              {#if imageUploadError}
                <p class="mt-1 text-xs text-red-600">{imageUploadError}</p>
              {/if}
            </div>
          </div>
        </div>
      </form>
    </div>

    <!-- Modal Footer - Sticky at bottom -->
    <div class="sticky bottom-0 bg-white border-t border-gray-200 p-4">
      <div class="flex space-x-3">
        <!-- Delete Button -->
        {#if item}
          <button
            type="button"
            on:click={handleDelete}
            class="flex-1 inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-red-600 text-base font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isDeleting || isSubmitting}
          >
            {#if isDeleting}
              <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
              <span>Loading...</span>
            {:else}
              <span>Delete Item</span>
            {/if}
          </button>
        {/if}
        <!-- Cancel Button -->
        <button
          type="button"
          on:click={handleClose}
          class="flex-1 inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isClosing || isSubmitting}
        >
          {#if isClosing}
            <div class="w-5 h-5 border-2 border-gray-700 border-t-transparent rounded-full animate-spin mr-2"></div>
            <span>Loading...</span>
          {:else}
            <span>Cancel</span>
          {/if}
        </button>
        <!-- Submit Button -->
        <button
          type="submit"
          on:click={handleSubmit}
          class="flex-1 inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isSubmitting || isClosing}
        >
          {#if isSubmitting}
            <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
            <span>Saving...</span>
          {:else}
            <span>{item ? 'Update' : 'Add'}</span>
          {/if}
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  /* Ensure modal takes full height on mobile */
  @media (max-width: 1023px) {
    .fixed {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      z-index: 1000;
    }
    
    .flex-col {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    
    .overflow-y-auto {
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
    }
    
    .sticky {
      position: sticky;
      z-index: 10;
    }
  }

  button, [type="button"] {
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.1s, background-color 0.2s;
  }
  button:active {
    transform: scale(0.98);
  }
</style>