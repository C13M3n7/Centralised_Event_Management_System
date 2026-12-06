<script lang="ts">
  import { offlineStore } from '$features/shared/stores/offlineStore';
  import { showNotificationToast } from '$features/shared/stores/notificationToast';
  import { onMount } from 'svelte';

  let hasShownNotification = false;

  $: if ($offlineStore.showOfflineBanner && !hasShownNotification) {
    // Show notification when going offline (only once)
    showNotificationToast('You are now offline. Some features may not work properly.', '📶', 'network_warning', 6000);
    hasShownNotification = true;
  }

  $: if ($offlineStore.isOnline) {
    // Reset notification flag when back online
    hasShownNotification = false;
  }
</script>

<!-- This component is now handled in the main layout -->