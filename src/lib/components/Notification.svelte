<script lang="ts">
    import { notifications, removeNotification } from '$lib/stores/notification';
    import type { NotificationType } from '$lib/stores/notification';

    // Map notification types to Tailwind classes
    const typeClasses: Record<NotificationType, string> = {
        success: 'bg-green-500 border-green-600',
        error: 'bg-red-500 border-red-600',
        warning: 'bg-yellow-500 border-yellow-600',
        info: 'bg-blue-500 border-blue-600'
    };

    const typeIcons: Record<NotificationType, string> = {
        success: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
        error: 'M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z',
        warning: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
        info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
    };
</script>

<div class="fixed top-4 right-4 z-50 space-y-2 w-80">
    {#each $notifications as notification (notification.id)}
        <div 
            class="flex items-start p-4 rounded-lg shadow-lg text-white border-l-4 {typeClasses[notification.type]} transition-all duration-300 animate-in slide-in-from-right"
            role="alert"
        >
            <svg class="w-6 h-6 flex-shrink-0 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="{typeIcons[notification.type]}" />
            </svg>
            
            <div class="flex-1">
                <p class="text-sm font-medium">{notification.message}</p>
            </div>
            
            <button 
                on:click={() => removeNotification(notification.id!)}
                class="ml-4 flex-shrink-0 text-white hover:text-gray-200 focus:outline-none"
                aria-label="Close notification"
            >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
            </button>
        </div>
    {/each}
</div>

<style>
    .animate-in {
        animation-duration: 0.3s;
        animation-fill-mode: both;
    }
    
    .slide-in-from-right {
        animation-name: slideInFromRight;
    }
    
    @keyframes slideInFromRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
</style>