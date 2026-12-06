import { writable, derived } from 'svelte/store';
import type { TableQR } from '../types/tableQR';
import { TableQRService } from '../services/tableQRService';

interface TableQRState {
  tableQRs: TableQR[];
  loading: boolean;
  error: string | null;
  selectedEvent: string | null;
}

const initialState: TableQRState = {
  tableQRs: [],
  loading: false,
  error: null,
  selectedEvent: null
};

export const tableQRStore = writable<TableQRState>(initialState);

// Derived store for filtered table QRs based on selected event
export const filteredTableQRs = derived(
  tableQRStore,
  ($state) => {
    if (!$state.selectedEvent) {
      return $state.tableQRs;
    }
    return $state.tableQRs.filter(qr => qr.eventId === $state.selectedEvent);
  }
);

// Derived store for table QR statistics
export const tableQRStats = derived(
  filteredTableQRs,
  ($tableQRs) => ({
    total: $tableQRs.length,
    active: $tableQRs.filter(qr => qr.isActive).length,
    inactive: $tableQRs.filter(qr => !qr.isActive).length,
    totalScans: $tableQRs.reduce((sum, qr) => sum + (qr.scannedCount || 0), 0)
  })
);

export const tableQRActions = {
  // Set loading state
  setLoading: (loading: boolean) => {
    tableQRStore.update(state => ({
      ...state,
      loading
    }));
  },

  // Set error state
  setError: (error: string | null) => {
    tableQRStore.update(state => ({
      ...state,
      error,
      loading: false
    }));
  },

  // Set selected event filter
  setSelectedEvent: (eventId: string | null) => {
    tableQRStore.update(state => ({
      ...state,
      selectedEvent: eventId
    }));
  },

  // Load all table QRs
  loadAllTableQRs: async () => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      const tableQRs = await TableQRService.getAllTableQRs();
      
      tableQRStore.update(state => ({
        ...state,
        tableQRs,
        loading: false
      }));
    } catch (error) {
      console.error('Failed to load table QRs:', error);
      tableQRActions.setError('Failed to load table QR codes');
    }
  },

  // Load table QRs for specific event
  loadTableQRsByEvent: async (eventId: string) => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      const tableQRs = await TableQRService.getTableQRsByEvent(eventId);
      
      tableQRStore.update(state => ({
        ...state,
        tableQRs,
        selectedEvent: eventId,
        loading: false
      }));
    } catch (error) {
      console.error('Failed to load table QRs for event:', error);
      tableQRActions.setError('Failed to load table QR codes for event');
    }
  },

  // Create new table QR
  createTableQR: async (data: {
    tableNumber: string;
    eventId: string;
    eventName: string;
    createdBy: string;
  }) => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      const newId = await TableQRService.createTableQR(data);
      
      // Reload table QRs to get the new one
      if (data.eventId) {
        await tableQRActions.loadTableQRsByEvent(data.eventId);
      } else {
        await tableQRActions.loadAllTableQRs();
      }
      
      return newId;
    } catch (error) {
      console.error('Failed to create table QR:', error);
      tableQRActions.setError('Failed to create table QR code');
      throw error;
    }
  },

  // Update table QR
  updateTableQR: async (id: string, updates: Partial<TableQR>) => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      await TableQRService.updateTableQR(id, updates);
      
      // Update the local state
      tableQRStore.update(state => ({
        ...state,
        tableQRs: state.tableQRs.map(qr => 
          qr.id === id ? { ...qr, ...updates, updatedAt: new Date() } : qr
        ),
        loading: false
      }));
    } catch (error) {
      console.error('Failed to update table QR:', error);
      tableQRActions.setError('Failed to update table QR code');
    }
  },

  // Delete table QR
  deleteTableQR: async (id: string) => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      await TableQRService.deleteTableQR(id);
      
      // Remove from local state
      tableQRStore.update(state => ({
        ...state,
        tableQRs: state.tableQRs.filter(qr => qr.id !== id),
        loading: false
      }));
    } catch (error) {
      console.error('Failed to delete table QR:', error);
      tableQRActions.setError('Failed to delete table QR code');
    }
  },

  // Bulk create table QRs
  createBulkTableQRs: async (
    eventId: string,
    eventName: string,
    tableNumbers: string[],
    createdBy: string
  ) => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      await TableQRService.createBulkTableQRs(eventId, eventName, tableNumbers, createdBy);
      
      // Reload table QRs for the event
      await tableQRActions.loadTableQRsByEvent(eventId);
    } catch (error) {
      console.error('Failed to create bulk table QRs:', error);
      tableQRActions.setError('Failed to create bulk table QR codes');
      throw error;
    }
  },

  // Deactivate all table QRs for an event
  deactivateEventTableQRs: async (eventId: string) => {
    try {
      tableQRActions.setLoading(true);
      tableQRActions.setError(null);
      
      await TableQRService.deactivateEventTableQRs(eventId);
      
      // Update local state
      tableQRStore.update(state => ({
        ...state,
        tableQRs: state.tableQRs.map(qr => 
          qr.eventId === eventId ? { ...qr, isActive: false, updatedAt: new Date() } : qr
        ),
        loading: false
      }));
    } catch (error) {
      console.error('Failed to deactivate event table QRs:', error);
      tableQRActions.setError('Failed to deactivate event table QR codes');
    }
  },

  // Record QR scan (for analytics)
  recordScan: async (tableId: string) => {
    try {
      await TableQRService.recordScan(tableId);
      
      // Update local scan count if the QR is in current state
      tableQRStore.update(state => ({
        ...state,
        tableQRs: state.tableQRs.map(qr => 
          qr.tableNumber === tableId 
            ? { 
                ...qr, 
                scannedCount: (qr.scannedCount || 0) + 1, 
                lastScannedAt: new Date(),
                updatedAt: new Date()
              } 
            : qr
        )
      }));
    } catch (error) {
      // Don't throw error for scan recording as it shouldn't break user flow
      console.warn('Failed to record scan:', error);
    }
  },

  // Clear all state
  reset: () => {
    tableQRStore.set(initialState);
  }
};