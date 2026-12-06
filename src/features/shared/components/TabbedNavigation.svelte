<script lang="ts">
  export let tabs: Array<{id: string; label: string; count?: number}> = [];
  export let activeTab: string = tabs[0]?.id || '';
  export let onTabChange: (tabId: string) => void = () => {};
  
  function handleTabClick(tabId: string) {
    activeTab = tabId;
    onTabChange(tabId);
  }
</script>

<div class="border-b border-gray-200 dark:border-gray-700">
  <nav class="-mb-px flex space-x-8" aria-label="Tabs">
    {#each tabs as tab}
      <button
        on:click={() => handleTabClick(tab.id)}
        class={`
          whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-all duration-200
          ${activeTab === tab.id
            ? 'border-lime-500 text-lime-600 dark:text-lime-400'
            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
          }
        `}
        aria-current={activeTab === tab.id ? 'page' : undefined}
      >
        {tab.label}
        {#if tab.count !== undefined}
          <span 
            class={`
              ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium
              ${activeTab === tab.id
                ? 'bg-lime-100 text-lime-600 dark:bg-lime-900 dark:text-lime-300'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
              }
            `}
          >
            {tab.count}
          </span>
        {/if}
      </button>
    {/each}
  </nav>
</div>

<style>
  button {
    -webkit-tap-highlight-color: transparent;
  }
</style>
