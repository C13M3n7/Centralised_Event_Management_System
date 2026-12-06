<script lang="ts">
  import { cartService } from '../services/carts/cartService';
  import type { CartItem, DietaryRestriction } from '../types/cart';

  // Component props
  export let item: CartItem;
  export let index: number;

  // Modal state
  let showModal = false;

  // Form state initialized with current item values
  let editState = {
    quantity: item.quantity,
    note: item.note || '',
    variant: item.variant || '',
    dietaryRestrictions: item.dietaryRestrictions?.join(', ') || ''
  };

  /**
   * Validates and saves edited item details
   * - Ensures minimum quantity of 1
   * - Properly formats dietary restrictions array
   * - Preserves all existing item properties
   */
  const handleSave = () => {
    cartService.updateItem(index, {
      ...item, // Preserve all existing properties
      quantity: Math.max(1, editState.quantity), // Ensure quantity never below 1
      note: editState.note.trim() || undefined, // Convert empty string to undefined
      variant: editState.variant.trim() || undefined,
      dietaryRestrictions: editState.dietaryRestrictions
        ? editState.dietaryRestrictions
            .split(',')
            .map(s => s.trim() as DietaryRestriction) // Type assertion
            .filter(Boolean) // Remove empty strings
        : undefined
    });
    showModal = false;
  };

  /** Removes this item from the cart */
  const handleRemove = () => {
    cartService.removeItem(index);
  };

  /** Handles Escape key to close modal */
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      showModal = false;
    }
  };
</script>

<!-- Cart Item Display -->
<div class="flex gap-4 p-4 rounded-lg bg-white shadow-md">
  <!-- Item Image with Fallback -->
  <img 
    src={item.image} 
    alt={item.name}
    class="w-20 h-20 object-cover rounded"
    on:error={() => item.image = '/images/fallback-food.png'}
  />

  <!-- Item Details -->
  <div class="flex-1">
    <h3 class="font-medium">{item.name}</h3>
    
    <!-- Variant Display -->
    {#if item.variant}
      <p class="text-sm text-gray-600">Variant: {item.variant}</p>
    {/if}

    <!-- Price Calculation -->
    <p class="font-medium">RM{item.price.toFixed(2)} × {item.quantity}</p>
    <p class="font-semibold">RM{(item.price * item.quantity).toFixed(2)}</p>
    
    <!-- Special Instructions -->
    {#if item.note}
      <p class="text-sm text-gray-600">Note: {item.note}</p>
    {/if}
    
    <!-- Dietary Tags -->
    {#if item.dietaryRestrictions?.length}
      <div class="flex flex-wrap gap-1 mt-2">
        {#each item.dietaryRestrictions as tag}
          <span class="text-xs bg-gray-100 px-2 py-1 rounded-full">
            {tag}
          </span>
        {/each}
      </div>
    {/if}
  </div>

  <!-- Action Buttons -->
  <div class="flex flex-col gap-2">
    <button 
      on:click={() => showModal = true} 
      class="text-blue-500 text-sm p-1 hover:text-blue-700"
      aria-label="Edit item"
    >
      ✏️ Edit
    </button>
    <button 
      on:click={handleRemove} 
      class="text-red-500 text-sm p-1 hover:text-red-700"
      aria-label="Remove item"
    >
      🗑️ Remove
    </button>
  </div>

  <!-- Edit Modal -->
  {#if showModal}
    <div 
      role="dialog" 
      aria-modal="true"
      aria-labelledby="modal-title"
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-[1000]"
      on:click|self={() => showModal = false}
      on:keydown={handleKeyDown}
      tabindex="0"
    >
      <div class="bg-white p-6 rounded-lg w-[90%] max-w-md">
        <h2 id="modal-title" class="text-lg font-semibold mb-4">
          Edit {item.name}
        </h2>
        
        <!-- Quantity Input -->
        <label class="block mb-2">
          Quantity
          <input 
            type="number" 
            bind:value={editState.quantity}
            min="1"
            class="w-full p-2 border border-gray-300 rounded"
          />
        </label>
        
        <!-- Special Requests -->
        <label class="block mb-2">
          Special Requests
          <textarea 
            bind:value={editState.note}
            placeholder="No onions, extra spicy..."
            class="w-full p-2 border border-gray-300 rounded"
            rows={2}
          ></textarea>
        </label>
        
        <!-- Variant Selection -->
        <label class="block mb-2">
          Variant
          <input 
            bind:value={editState.variant}
            placeholder="E.g. Spicy, Less Sugar"
            class="w-full p-2 border border-gray-300 rounded"
          />
        </label>
        
        <!-- Dietary Restrictions with Suggestions -->
        <label class="block mb-4">
          Dietary Restrictions (comma separated)
          <input 
            bind:value={editState.dietaryRestrictions}
            placeholder="Halal, Vegan, Gluten-free"
            class="w-full p-2 border border-gray-300 rounded"
            list="dietary-options"
          />
          <datalist id="dietary-options">
            <option>Vegetarian</option>
            <option>Vegan</option>
            <option>Gluten-free</option>
            <option>Halal</option>
            <option>Kosher</option>
            <option>Nut-free</option>
            <option>Dairy-free</option>
          </datalist>
        </label>
        
        <!-- Action Buttons -->
        <div class="flex justify-end gap-2">
          <button 
            on:click={() => showModal = false} 
            class="px-4 py-2 border rounded hover:bg-gray-100"
          >
            Cancel
          </button>
          <button 
            on:click={handleSave}
            class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  /* Accessibility improvements */
  [role="dialog"]:focus-visible {
    outline: 2px solid var(--color-primary);
  }
  
  /* Better button feedback */
  button {
    transition: all 0.2s ease;
  }
</style>