<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  export let label: string = '';
  export let value: string = '';
  export let options: { value: string; label: string }[] = [];
  export let disabled: boolean = false;
  export let placeholder: string = 'Select';

  const dispatch = createEventDispatcher();
  let isOpen = false;

  function toggleDropdown() {
    if (!disabled) {
      isOpen = !isOpen;
    }
  }

  function selectOption(optionValue: string) {
    value = optionValue;
    isOpen = false;
    dispatch('change', value);
  }

  function getSelectedLabel(): string {
    const selected = options.find(opt => opt.value === value);
    return selected ? selected.label : placeholder;
  }

  // Close dropdown when clicking outside
  function handleClickOutside(event: MouseEvent) {
    if (isOpen) {
      isOpen = false;
    }
  }
</script>

<svelte:window on:click|capture={handleClickOutside} />

<div class="custom-dropdown-wrapper">
  {#if label}
    <div class="block text-sm font-semibold text-gray-800 mb-2">
      {label}
    </div>
  {/if}

  <div class="relative">
    <button
      type="button"
      class="w-full px-4 py-3 text-left bg-gray-100 text-gray-700 rounded-2xl border-0 shadow-sm hover:bg-gray-150 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all duration-200 flex items-center justify-between {disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}"
      on:click|stopPropagation={toggleDropdown}
      {disabled}
    >
      <span class="text-base font-normal {value ? 'text-gray-900' : 'text-gray-500'}">
        {getSelectedLabel()}
      </span>
      <svg 
        class="w-5 h-5 text-gray-600 transition-transform duration-200 {isOpen ? 'rotate-180' : ''}"
        fill="none" 
        stroke="currentColor" 
        viewBox="0 0 24 24"
      >
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
      </svg>
    </button>

    {#if isOpen}
      <div 
        class="absolute z-50 w-full mt-2 bg-white rounded-2xl shadow-lg overflow-hidden"
        role="listbox"
        tabindex="-1"
        on:click|stopPropagation
        on:keydown={(e) => { if (e.key === 'Escape') isOpen = false; }}
      >
        <div class="p-2 space-y-1">
          {#each options as option}
            <button
              type="button"
              role="option"
              aria-selected={value === option.value}
              class="w-full px-4 py-3 text-left text-gray-800 bg-transparent hover:bg-blue-50 transition-colors duration-150 border-0 cursor-pointer text-base font-normal rounded-lg"
              on:click={() => selectOption(option.value)}
            >
              {option.label}
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .custom-dropdown-wrapper {
    position: relative;
  }
</style>
