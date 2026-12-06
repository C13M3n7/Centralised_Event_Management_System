import { writable } from 'svelte/store';
import type { CartItem, CartState } from '../../types/cart';

// Initial empty cart state
const initialState: CartState = {
    items: [],
    lastUpdated: new Date(),
};

/**
 * Svelte store containing the cart state
 * 
 * Note: This is exported for direct store access when needed,
 * but most operations should use the cartService methods
 */
export const cart = writable<CartState>(initialState);

/**
 * Cart Service
 * 
 * Provides methods for managing shopping cart operations while
 * maintaining data integrity and business rules
 */
export const cartService = {
    /**
     * Adds an item to the cart or increments quantity if already exists
     * @param item - The item to add (quantity defaults to 1 if not specified)
     */
    addItem(item: Omit<CartItem, 'quantity'> & { quantity?: number }): void {
        cart.update(state => {
            // Check for existing item with same ID and variant
            const existingIndex = state.items.findIndex(i => 
                i.id === item.id && i.variant === item.variant
            );

            if (existingIndex >= 0) {
                // Update quantity if item exists
                const items = [...state.items];
                items[existingIndex] = {
                    ...items[existingIndex],
                    quantity: items[existingIndex].quantity + (item.quantity || 1)
                };
                return { ...state, items, lastUpdated: new Date() };
            }

            // Add new item with default quantity if not specified
            return {
                ...state,
                items: [...state.items, { ...item, quantity: item.quantity || 1 }],
                lastUpdated: new Date()
            };
        });
    },

    /**
     * Updates specific item properties
     * @param index - Index of item to update
     * @param updates - Partial item with properties to update
     */
    updateItem(index: number, updates: Partial<CartItem>): void {
        cart.update(state => {
            // Validate index range
            if (index < 0 || index >= state.items.length) return state;
            
            // Apply updates immutably
            const items = [...state.items];
            items[index] = { ...items[index], ...updates };
            
            return { 
                ...state, 
                items, 
                lastUpdated: new Date() 
            };
        });
    },

    /**
     * Removes an item from the cart
     * @param index - Index of item to remove
     */
    removeItem(index: number): void {
        cart.update(state => ({
            ...state,
            items: state.items.filter((_, i) => i !== index),
            lastUpdated: new Date()
        }));
    },

    /**
     * Clears all items from the cart while preserving vendor context
     */
    clearCart(): void {
        cart.update(state => ({
            ...initialState,
            vendorId: state.vendorId, // Preserve vendor context
            vendor: state.vendor      // Preserve vendor details if exists
        }));
    },

    /**
     * Sets the vendor context for the cart
     * @param vendorId - The vendor ID to associate with the cart
     */
    setVendor(vendorId: string): void {
        cart.update(state => ({ ...state, vendorId }));
    },

    /**
     * Calculates the subtotal for given items
     * @param items - Items to calculate (defaults to current cart items)
     * @returns The calculated subtotal
     */
    getSubtotal(items: CartItem[] = []): number {
        return items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    },

    /**
     * Gets the total count of items in the cart
     * (sum of all quantities)
     * @returns Total item count
     */
    getTotalItems(): number {
        let count = 0;
        cart.subscribe(state => {
            count = state.items.reduce((sum, item) => sum + item.quantity, 0);
        })();
        return count;
    }
};