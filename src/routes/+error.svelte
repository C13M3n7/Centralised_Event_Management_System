<script lang="ts">
  export let error;
  export let status;
</script>

<div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/90">
  <div class="text-4xl font-bold text-red-600 mb-4">{status || 500} Error</div>
  <div class="text-lg text-gray-800 mb-2">{error?.message || 'An unexpected error occurred.'}</div>
  <div class="text-base text-gray-500 mb-4">Please try refreshing the page or <a href="/support/contact" class="text-blue-600 hover:text-blue-800 underline font-medium">contact support</a> if the problem persists.</div>
  <div class="flex gap-4 mt-2">
    <a href="/" class="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 transition-colors">Go Home</a>
    <a href="/support/contact" class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">Contact Support</a>
  </div>
</div>

<style>
  div {
    font-family: 'Inter', sans-serif;
  }
</style>
