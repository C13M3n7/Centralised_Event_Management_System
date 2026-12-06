import { writable, derived } from 'svelte/store';
import { browser } from '$app/environment';
import { goto } from '$app/navigation';
import { page } from '$app/stores';

// Current selected event ID
export const selectedEventId = writable<string | null>(null);

// Available events for the vendor
export const availableEvents = writable<Array<{id: string, title: string}>>([]);

// Current vendor ID
export const currentVendorId = writable<string | null>(null);

/**
 * Initialize event context from URL or localStorage
 */
export function initializeEventContext(vendorId: string, eventId: string | null, events: Array<{id: string, title: string}> = []) {
  if (!browser) return;
  
  currentVendorId.set(vendorId);
  availableEvents.set(events);
  
  // Check URL first
  const urlParams = new URLSearchParams(window.location.search);
  const urlEventId = urlParams.get('eventId');
  
  if (urlEventId && events.some(e => e.id === urlEventId)) {
    // Use URL parameter if valid
    selectedEventId.set(urlEventId);
    // Store in localStorage for persistence
    localStorage.setItem(`vendor_${vendorId}_selected_event`, urlEventId);
    console.log('DEBUG EventContext: Initialized from URL:', urlEventId);
    return;
  }
  
  // Check localStorage
  const storedEventId = localStorage.getItem(`vendor_${vendorId}_selected_event`);
  if (storedEventId && events.some(e => e.id === storedEventId)) {
    selectedEventId.set(storedEventId);
    console.log('DEBUG EventContext: Initialized from localStorage:', storedEventId);
    return;
  }
  
  // Fallback to provided eventId or first available event
  const fallbackEventId = eventId || events[0]?.id || null;
  selectedEventId.set(fallbackEventId);
  if (fallbackEventId) {
    localStorage.setItem(`vendor_${vendorId}_selected_event`, fallbackEventId);
    console.log('DEBUG EventContext: Initialized with fallback:', fallbackEventId);
  }
}

/**
 * Switch to a different event and update URL + localStorage
 */
export function switchToEvent(eventId: string, navigate: boolean = true) {
  if (!browser) return;
  
  selectedEventId.set(eventId);
  
  // Update localStorage
  const vendorId = getCurrentVendorId();
  if (vendorId) {
    localStorage.setItem(`vendor_${vendorId}_selected_event`, eventId);
  }
  
  // Update URL if requested
  if (navigate) {
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.set('eventId', eventId);
    goto(currentUrl.pathname + currentUrl.search, { replaceState: true });
  }
  
  console.log('DEBUG EventContext: Switched to event:', eventId, 'Navigate:', navigate);
}

/**
 * Get current vendor ID
 */
function getCurrentVendorId(): string | null {
  let vendorId: string | null = null;
  currentVendorId.subscribe(id => vendorId = id)();
  return vendorId;
}

/**
 * Get URL with current event parameter
 */
export function getUrlWithEventParam(basePath: string): string {
  if (!browser) return basePath;
  
  let eventId: string | null = null;
  selectedEventId.subscribe(id => eventId = id)();
  
  if (!eventId) return basePath;
  
  const url = new URL(basePath, window.location.origin);
  url.searchParams.set('eventId', eventId);
  return url.pathname + url.search;
}

/**
 * Navigate to a path while preserving event context
 */
export function navigateWithEventContext(path: string) {
  if (!browser) return;
  
  const urlWithEvent = getUrlWithEventParam(path);
  goto(urlWithEvent);
}

// Derived store to get current event details
export const currentEvent = derived(
  [selectedEventId, availableEvents],
  ([eventId, events]) => {
    return events.find(e => e.id === eventId) || null;
  }
);

// Subscribe to page changes to sync URL parameters
if (browser) {
  page.subscribe(($page) => {
    if (!$page?.url?.searchParams) return; // Safety check
    
    const urlEventId = $page.url.searchParams.get('eventId');
    if (urlEventId) {
      selectedEventId.subscribe(currentId => {
        if (currentId !== urlEventId) {
          selectedEventId.set(urlEventId);
        }
      })();
    }
  });
}