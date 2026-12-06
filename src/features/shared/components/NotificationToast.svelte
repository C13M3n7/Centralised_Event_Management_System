
<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToastType } from '$features/shared/stores/notificationToast';
  
  export let message = '';
  export let icon = '🔔';
  export let type = 'status_change' as ToastType;
  export let duration = 4000;
  export let index = 0;
  export let onClose = () => {};
  
  let toastElement: HTMLDivElement;
  let timeoutId: number;
  let isClosing = false;
  
  // Get CSS classes based on toast type
  $: toastClasses = getToastClasses(type, isClosing);
  
  function getToastClasses(toastType: ToastType, closing: boolean): string {
    const baseClass = closing ? 'toast toast-closing' : 'toast';
    switch (toastType) {
      case 'network_success':
        return `${baseClass} toast-success`;
      case 'network_warning':
        return `${baseClass} toast-warning`;
      case 'network_error':
        return `${baseClass} toast-error`;
      default:
        return `${baseClass} toast-default`;
    }
  }
  
  function startCloseAnimation() {
    isClosing = true;
    // Wait for animation to complete before calling onClose
    setTimeout(() => {
      onClose();
    }, 300); // Match the animation duration
  }

  onMount(() => {
    // Auto-dismiss after duration (only for toasts with duration set)
    if (duration && duration > 0) {
      timeoutId = window.setTimeout(() => {
        startCloseAnimation();
      }, duration);
    }

    // Cleanup timeout on unmount
    return () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  });

  // Manual close clears the timeout and starts animation
  function handleClose() {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    startCloseAnimation();
  }
</script>

<div class={toastClasses} bind:this={toastElement} style="top: {2 + (index * 5.5)}rem;">
  <span class="icon">{icon}</span>
  <span class="msg">{message}</span>
  <button class="close-btn" aria-label="Dismiss notification" on:click={handleClose}>&times;</button>
</div>

<style>
.toast {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  border-radius: 1.25rem;
  box-shadow: 0 6px 32px 0 rgba(0,0,0,0.15);
  padding: 1.25rem 1.75rem;
  font-size: 1rem;
  font-weight: 600;
  position: fixed;
  right: 2rem;
  z-index: 9999;
  min-width: 300px;
  max-width: 500px;
  animation: slideInBounce 0.5s cubic-bezier(.4,0,.2,1);
  transition: all 0.3s ease;
  border-left: 5px solid;
}

/* Default toast styling */
.toast-default {
  background: #fff;
  color: #222;
  border-left-color: #6b7280;
}

/* Success toast - bright green */
.toast-success {
  background: linear-gradient(135deg, #10b981 0%, #065f46 100%);
  color: white;
  border-left-color: #34d399;
  box-shadow: 0 8px 40px 0 rgba(16, 185, 129, 0.4);
}

/* Warning toast - bright orange/yellow */
.toast-warning {
  background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
  color: white;
  border-left-color: #fbbf24;
  box-shadow: 0 8px 40px 0 rgba(245, 158, 11, 0.4);
}

/* Error toast - bright red */
.toast-error {
  background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
  color: white;
  border-left-color: #f87171;
  box-shadow: 0 8px 40px 0 rgba(239, 68, 68, 0.4);
}

.icon {
  font-size: 1.75rem;
  font-weight: bold;
}

.msg {
  flex: 1;
  line-height: 1.5;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  font-size: 1.75rem;
  margin-left: 0.75rem;
  cursor: pointer;
  transition: all 0.2s;
  opacity: 0.8;
  font-weight: bold;
}

.toast-default .close-btn {
  color: #888;
}

.toast-default .close-btn:hover {
  color: #222;
}

.toast-success .close-btn,
.toast-warning .close-btn,
.toast-error .close-btn {
  color: white;
}

.toast-success .close-btn:hover,
.toast-warning .close-btn:hover,
.toast-error .close-btn:hover {
  opacity: 1;
  transform: scale(1.1);
}

@keyframes slideInBounce {
  0% { 
    opacity: 0; 
    transform: translateX(100%) scale(0.8);
  }
  60% { 
    opacity: 1; 
    transform: translateX(-10px) scale(1.05);
  }
  100% { 
    opacity: 1; 
    transform: translateX(0) scale(1);
  }
}

/* Enhanced animations for network toasts */
.toast-success,
.toast-warning,
.toast-error {
  animation: slideInBounce 0.6s cubic-bezier(.4,0,.2,1);
}

/* Pulse effect for important notifications */
.toast-warning,
.toast-error {
  animation: slideInBounce 0.6s cubic-bezier(.4,0,.2,1), pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { 
    box-shadow: 0 8px 40px 0 rgba(245, 158, 11, 0.4);
  }
  50% { 
    box-shadow: 0 8px 40px 0 rgba(245, 158, 11, 0.7);
  }
}

.toast-error {
  animation: slideInBounce 0.6s cubic-bezier(.4,0,.2,1), pulse-error 2s infinite;
}

@keyframes pulse-error {
  0%, 100% { 
    box-shadow: 0 8px 40px 0 rgba(239, 68, 68, 0.4);
  }
  50% { 
    box-shadow: 0 8px 40px 0 rgba(239, 68, 68, 0.7);
  }
}

/* Closing animation */
.toast-closing {
  animation: slideOutSmooth 0.3s cubic-bezier(.4,0,.2,1) forwards !important;
}

@keyframes slideOutSmooth {
  0% { 
    opacity: 1; 
    transform: translateX(0) scale(1);
  }
  100% { 
    opacity: 0; 
    transform: translateX(100%) scale(0.8);
  }
}

/* Alternative: Fade and shrink out */
@keyframes fadeOutShrink {
  0% { 
    opacity: 1; 
    transform: scale(1);
    max-height: 200px;
  }
  100% { 
    opacity: 0; 
    transform: scale(0.8);
    max-height: 0;
    padding: 0;
    margin: 0;
  }
}
</style>
