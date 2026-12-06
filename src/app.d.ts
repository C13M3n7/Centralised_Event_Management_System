// Declare global types that will be available throughout your SvelteKit application
declare global {
  namespace App {
    interface Locals {
      user: {
        uid: string;
        email: string;
        role: string;
        id: string;
        vendorId?: string;
      } | null;

      getSession: () => Promise<{
        user: {
          uid: string;
          email: string;
          role: string;
          id: string;
        } | null;
      }>;
    }
  }
}
// Include SvelteKit's default type definitions
/// <reference types="@sveltejs/kit" />

// Extend Svelte's JSX namespace to add custom DOM attributes
declare namespace svelte.JSX {
  // Extend HTML attributes for all HTML elements
  interface HTMLAttributes<T> {
    /**
     * Custom directive for handling clicks outside an element
     * Used with Svelte's use:actions or custom event handlers
     * Example: <div onclick_outside={() => console.log('clicked outside')}>
     */
    onclick_outside?: () => void;
  }
}

// Declare a module for Svelte components in the $features directory
declare module '$features/*.svelte' {
  // Import base Svelte component type
  import type { SvelteComponentTyped } from 'svelte';
  
  /**
   * Declare that any Svelte component in $features/*.svelte
   * can be imported and will be of type SvelteComponentTyped
   * This enables TypeScript support for dynamic imports from this path
   */
  const component: SvelteComponentTyped;
  export default component;
}

// Empty export to mark this as a module file
export {};