<script lang="ts">
	import { onMount } from 'svelte';
	import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
	let showLoading = true;
	onMount(() => {
		setTimeout(() => showLoading = false, 600);
	});
</script>

{#if showLoading}
	<div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
		<LoadingSpinner size="lg" />
		<div class="mt-6 text-lg font-medium text-gray-700 animate-pulse">Loading Dashboard...</div>
	</div>
{/if}
