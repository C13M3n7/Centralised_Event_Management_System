<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';
    import { page } from '$app/stores';
    import { notificationToasts, dismissToast } from '$features/shared/stores/notificationToast';
    import type { Toast } from '$features/shared/stores/notificationToast';
    import NotificationToast from '$features/shared/components/NotificationToast.svelte';
    import { auth } from '$lib/firebase';

    let vendorId: string | null = null;
    let loading = true;
    let error: string | null = null;

    // Track dismissed order IDs in localStorage so they never pop up again
    function getDismissedOrderIds(): Set<string> {
        if (typeof window === 'undefined') return new Set();
        try {
            const raw = window.localStorage.getItem('dismissedOrderIds');
            const arr: string[] = raw ? JSON.parse(raw) : [];
            const set: Set<string> = new Set(arr);
            console.log('[DEBUG] getDismissedOrderIds:', Array.from(set));
            return set;
        } catch {
            return new Set<string>();
        }
    }
    
    function addDismissedOrderId(orderId: string) {
        if (typeof window === 'undefined') return;
        const ids = getDismissedOrderIds();
        ids.add(orderId);
        window.localStorage.setItem('dismissedOrderIds', JSON.stringify(Array.from(ids)));
        console.log('[DEBUG] addDismissedOrderId:', orderId, '->', Array.from(ids));
    }

    // Helper to filter out duplicate toasts for the same orderId
    function getUniqueToasts(toasts: Toast[]): Toast[] {
        const seen = new Set<string>();
        const result: Toast[] = [];
        for (const toast of toasts) {
            if (toast.type === 'new_order') {
                if (seen.has(toast.id)) continue;
                seen.add(toast.id);
            }
            result.push(toast);
        }
        return result;
    }

    // Get vendorId from URL
    function extractVendorId() {
        const path = window.location.pathname;
        const match = path.match(/\/vendor-dashboard\/(\w+)/);
        vendorId = match ? match[1] : null;
    }

    onMount(() => {
        extractVendorId();
        if (typeof window !== 'undefined') {
            // On mount, proactively clear any toasts for dismissed orderIds
            const dismissedOrderIds = getDismissedOrderIds();
            notificationToasts.update((toasts) =>
                toasts.filter((t) => {
                    if (t.type === 'new_order') {
                        if (dismissedOrderIds.has(t.id)) return false;
                    }
                    return true;
                })
            );
            
            loading = false;
            window.addEventListener('popstate', extractVendorId);
        }
    });

    onDestroy(() => {
        if (typeof window !== 'undefined') {
            window.removeEventListener('popstate', extractVendorId);
        }
    });
</script>

<main>
    {#if loading}
        <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
            <LoadingSpinner size="lg" />
        </div>
    {:else if error}
        <div class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/80">
            <div class="text-red-600 text-lg font-semibold">{error}</div>
        </div>
    {:else}
        <slot></slot>
        {#each getUniqueToasts($notificationToasts).filter(toast => {
            if (toast.type === 'new_order') {
                // Use toast.id directly (orderId)
                return !getDismissedOrderIds().has(toast.id);
            }
            // Always show other types (status_change, etc.)
            return true;
        }) as toast, index (toast.id)}
            <NotificationToast
                message={toast.message}
                icon={toast.icon}
                duration={toast.duration}
                index={index}
                onClose={() => {
                    if (toast.type === 'new_order') {
                        addDismissedOrderId(toast.id);
                    }
                    dismissToast(toast.id);
                }}
            />
        {/each}
    {/if}
</main>

<style>
    /* Only include styles if you have matching elements */
</style>