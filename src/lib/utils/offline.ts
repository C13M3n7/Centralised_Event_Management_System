// src/lib/utils/offline.ts
import { get } from 'svelte/store';
import { isOffline } from '$lib/stores/offline';

export class OfflineManager {
  private static instance: OfflineManager;
  private pendingOperations: Array<() => Promise<void>> = [];

  static getInstance(): OfflineManager {
    if (!OfflineManager.instance) {
      OfflineManager.instance = new OfflineManager();
    }
    return OfflineManager.instance;
  }

  private constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.processPendingOperations();
      });
    }
  }

  // Add operation to queue when offline
  addPendingOperation(operation: () => Promise<void>): void {
    this.pendingOperations.push(operation);
  }

  // Process all pending operations when back online
  private async processPendingOperations(): Promise<void> {
    console.log(`🔄 Processing ${this.pendingOperations.length} pending operations...`);
    
    const operations = [...this.pendingOperations];
    this.pendingOperations = [];

    for (const operation of operations) {
      try {
        await operation();
      } catch (error) {
        console.error('Failed to process pending operation:', error);
        // Re-add failed operation to queue
        this.pendingOperations.push(operation);
      }
    }
  }

  // Check if currently offline
  isCurrentlyOffline(): boolean {
    return get(isOffline);
  }

  // Get pending operations count
  getPendingCount(): number {
    return this.pendingOperations.length;
  }
}

// Utility functions
export const offlineManager = OfflineManager.getInstance();

export function executeWhenOnline(operation: () => Promise<void>): void {
  if (offlineManager.isCurrentlyOffline()) {
    offlineManager.addPendingOperation(operation);
  } else {
    operation().catch(error => {
      console.error('Operation failed while online:', error);
    });
  }
}

export function showOfflineToast(message: string = 'This action requires an internet connection'): void {
  // This can be connected to your notification system
  console.warn('⚠️ Offline:', message);
}