<script lang="ts">
  import { onMount } from 'svelte';
  import { writable } from 'svelte/store';
  
  export const isOffline = writable(false);
  const show = writable(true);
  
  onMount(() => {
    const updateStatus = () => {
      isOffline.set(!navigator.onLine);
      if (navigator.onLine) show.set(true); // auto-show when back online
    };
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    updateStatus();
    return () => {
      window.removeEventListener('online', updateStatus);
      window.removeEventListener('offline', updateStatus);
    };
  });
</script>

{#if $isOffline && $show}
  <div class="offline-fallback">
    <div class="offline-fallback__content">
      <button class="offline-fallback__close" aria-label="Close offline message" on:click={() => show.set(false)}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M6 6l8 8M6 14L14 6" stroke="#888" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
      <div class="offline-fallback__svg-container">
        <svg width="48" height="48" fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17.657 16.657A8 8 0 1 0 7.05 6.05a5.5 5.5 0 1 1 7.778 7.778" stroke="#888" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M16 16v2a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2z" fill="#888"/>
        </svg>
      </div>
      <h2>You are offline</h2>
      <p>Some features may be unavailable. Please check your connection.</p>
    </div>
  </div>
{/if}

{#if $isOffline && !$show}
  <button class="offline-fallback__fab" aria-label="Show offline message" on:click={() => show.set(true)}>
    <svg width="28" height="28" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.657 16.657A8 8 0 1 0 7.05 6.05a5.5 5.5 0 1 1 7.778 7.778" stroke="#888" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 16v2a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2z" fill="#888"/>
    </svg>
  </button>
{/if}
<style>
.offline-fallback {
  position: fixed;
  z-index: 10000;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(255,255,255,0.95);
  display: flex;
  align-items: center;
  justify-content: center;
}
.offline-fallback__content {
  text-align: center;
  color: #444;
  background: #fff;
  border-radius: 1rem;
  box-shadow: 0 2px 16px rgba(0,0,0,0.08);
  padding: 2rem 3rem;
  position: relative;
  min-width: 320px;
}
.offline-fallback__svg-container {
  display: flex;
  justify-content: center;
  align-items: center;
  margin-bottom: 1rem;
}
.offline-fallback__close {
  background: none;
  border: none;
  position: absolute;
  top: 1rem;
  right: 1rem;
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 50%;
  transition: background 0.2s;
}
.offline-fallback__close:hover {
  background: #f0f0f0;
}
.offline-fallback__fab {
  position: fixed;
  bottom: 1.5rem;
  left: 1.5rem;
  z-index: 10001;
  background: #fff;
  color: #888;
  border: 2px solid #888;
  border-radius: 50%;
  width: 3.5rem;
  height: 3.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0,0,0,0.08);
  cursor: pointer;
  transition: background 0.2s;
}
.offline-fallback__fab:hover {
  background: #f0f0f0;
}
</style>