// Dummy Event Service for Test Environment
// Provides consistent dummy data for admin dashboard testing without Firebase dependency

import type { AppEvent } from '$features/shared/types/event';
import type { Vendor } from '$features/shared/types/vendor';

export interface DummyEventStats {
  totalEvents: number;
  ongoingEvents: number;
  upcomingEvents: number;
  pastEvents: number;
  concertEvents: number;
}

// Dummy vendors to match with events (defined first to use in events)
export const DUMMY_VENDORS: Vendor[] = [
  {
    id: 'vendor-1',
    userId: 'user-1',
    businessName: 'TechBite Catering',
    contactEmail: 'contact@techbite.com',
    eventId: 'dummy-event-1',
    createdAt: new Date(2024, 9, 1).toISOString(),
    categories: ['F&B', 'Catering'],
    status: 'approved'
  },
  {
    id: 'vendor-2',
    userId: 'user-2',
    businessName: 'Digital Donuts',
    contactEmail: 'orders@digitaldonuts.com',
    eventId: 'dummy-event-1',
    createdAt: new Date(2024, 9, 1).toISOString(),
    categories: ['F&B', 'Desserts'],
    status: 'approved'
  },
  {
    id: 'vendor-3',
    userId: 'user-3',
    businessName: 'Nasi Lemak Express',
    contactEmail: 'hello@nasilemakexpress.my',
    eventId: 'dummy-event-2',
    createdAt: new Date(2024, 8, 15).toISOString(),
    categories: ['F&B', 'Malaysian Cuisine'],
    status: 'approved'
  },
  {
    id: 'vendor-4',
    userId: 'user-4',
    businessName: 'Satay Station',
    contactEmail: 'info@sataystation.com',
    eventId: 'dummy-event-2',
    createdAt: new Date(2024, 8, 15).toISOString(),
    categories: ['F&B', 'Grilled Food'],
    status: 'approved'
  },
  {
    id: 'vendor-5',
    userId: 'user-5',
    businessName: 'Teh Tarik Corner',
    contactEmail: 'orders@tehtarikcorner.my',
    eventId: 'dummy-event-2',
    createdAt: new Date(2024, 8, 15).toISOString(),
    categories: ['F&B', 'Beverages'],
    status: 'approved'
  }
];

// Predefined dummy events for consistent testing (exactly 5 unique events)
export const DUMMY_EVENTS: AppEvent[] = [
  {
    id: 'dummy-event-1',
    title: 'Tech Innovation Summit 2025',
    description: 'A comprehensive technology conference featuring the latest innovations in AI, blockchain, and sustainable tech solutions.',
    category: 'conference',
    eventType: 'paid',
    startDate: new Date(2025, 11, 15).toISOString(), // December 15, 2025
    endDate: new Date(2025, 11, 17).toISOString(),   // December 17, 2025
    location: 'Kuala Lumpur Convention Centre',
    organizer: 'Tech Malaysia Association',
    expectedAttendees: 2500,
    pricingTiers: [
      { label: 'Early Bird', price: 299 },
      { label: 'Standard', price: 399 },
      { label: 'VIP', price: 699 }
    ],
    imageUrl: '',
    createdAt: new Date(2024, 9, 1).toISOString(),
    tags: ['technology', 'innovation', 'networking', 'conference'],
    vendors: [
      DUMMY_VENDORS.find(v => v.id === 'vendor-1')!,
      DUMMY_VENDORS.find(v => v.id === 'vendor-2')!
    ]
  },
  {
    id: 'dummy-event-2',
    title: 'Malaysia Food Festival 2025',
    description: 'Celebrate the rich culinary heritage of Malaysia with over 100 food vendors, cooking demonstrations, and cultural performances.',
    category: 'festival',
    eventType: 'paid',
    startDate: new Date(2025, 0, 20).toISOString(), // January 20, 2025
    endDate: new Date(2025, 0, 22).toISOString(),   // January 22, 2025
    location: 'Dataran Merdeka, Kuala Lumpur',
    organizer: 'Malaysian Culinary Association',
    expectedAttendees: 5000,
    pricingTiers: [
      { label: 'Single Day', price: 25 },
      { label: 'Weekend Pass', price: 40 },
      { label: 'Food Lover VIP', price: 80 }
    ],
    imageUrl: '',
    createdAt: new Date(2024, 8, 15).toISOString(),
    tags: ['food', 'culture', 'festival', 'malaysia'],
    vendors: [
      DUMMY_VENDORS.find(v => v.id === 'vendor-3')!,
      DUMMY_VENDORS.find(v => v.id === 'vendor-4')!,
      DUMMY_VENDORS.find(v => v.id === 'vendor-5')!
    ]
  },
  {
    id: 'dummy-event-3',
    title: 'Rock Legends Concert 2025',
    description: 'An epic rock concert featuring international and local rock bands. Get ready for an unforgettable night of music!',
    category: 'concert',
    eventType: 'paid',
    startDate: new Date(2024, 11, 31).toISOString(), // December 31, 2024 (ongoing)
    endDate: new Date(2025, 0, 1).toISOString(),     // January 1, 2025
    location: 'Stadium Bukit Jalil',
    organizer: 'Rock Entertainment Sdn Bhd',
    expectedAttendees: 50000,
    pricingTiers: [
      { label: 'General Admission', price: 150 },
      { label: 'Premium', price: 300 },
      { label: 'VIP Package', price: 600 }
    ],
    imageUrl: '',
    createdAt: new Date(2024, 6, 1).toISOString(),
    tags: ['concert', 'rock', 'music', 'entertainment'],
    vendors: []
  },
  {
    id: 'dummy-event-4',
    title: 'Startup Pitch Competition 2025',
    description: 'Watch innovative startups pitch their ideas to top investors and venture capitalists in Malaysia.',
    category: 'conference',
    eventType: 'paid',
    startDate: new Date(2025, 1, 14).toISOString(), // February 14, 2025
    endDate: new Date(2025, 1, 14).toISOString(),   // Same day event
    location: 'Menara TM, Kuala Lumpur',
    organizer: 'Malaysia Digital Economy Corporation',
    expectedAttendees: 300,
    pricingTiers: [
      { label: 'Startup Team', price: 50 },
      { label: 'Investor', price: 200 },
      { label: 'General Public', price: 100 }
    ],
    imageUrl: '',
    createdAt: new Date(2024, 10, 1).toISOString(),
    tags: ['startup', 'business', 'investment', 'pitch'],
    vendors: []
  },
  {
    id: 'dummy-event-5',
    title: 'Classical Music Gala 2024',
    description: 'An elegant evening of classical music performed by the Malaysian Philharmonic Orchestra.',
    category: 'concert',
    eventType: 'paid',
    startDate: new Date(2024, 9, 15).toISOString(), // October 15, 2024 (past event)
    endDate: new Date(2024, 9, 15).toISOString(),   // Same day event
    location: 'Dewan Filharmonik Petronas',
    organizer: 'Malaysian Philharmonic Orchestra',
    expectedAttendees: 856,
    pricingTiers: [
      { label: 'Balcony', price: 80 },
      { label: 'Stalls', price: 120 },
      { label: 'Box Seats', price: 250 }
    ],
    imageUrl: '',
    createdAt: new Date(2024, 7, 1).toISOString(),
    tags: ['classical', 'music', 'orchestra', 'gala'],
    vendors: []
  }
];

/**
 * Dummy Event Service - Provides consistent test data without Firebase
 */
export class DummyEventService {
  private events: AppEvent[] = [...DUMMY_EVENTS];
  private eventChangeListeners: ((events: AppEvent[]) => void)[] = [];

  /**
   * Get all dummy events
   */
  getAllEvents(): AppEvent[] {
    return [...this.events];
  }

  /**
   * Get events by category
   */
  getEventsByCategory(category: string): AppEvent[] {
    return this.events.filter(event => 
      event.category.toLowerCase() === category.toLowerCase()
    );
  }

  /**
   * Get concert events specifically (for testing concert filter)
   */
  getConcertEvents(): AppEvent[] {
    return this.getEventsByCategory('Concert');
  }

  /**
   * Get event statistics
   */
  getEventStats(): DummyEventStats {
    const now = new Date();
    
    const ongoing = this.events.filter(event => {
      const start = new Date(event.startDate);
      const end = new Date(event.endDate);
      return start <= now && end >= now;
    });
    
    const upcoming = this.events.filter(event => {
      const start = new Date(event.startDate);
      return start > now;
    });
    
    const past = this.events.filter(event => {
      const end = new Date(event.endDate);
      return end < now;
    });

    const concerts = this.getConcertEvents();

    return {
      totalEvents: this.events.length,
      ongoingEvents: ongoing.length,
      upcomingEvents: upcoming.length,
      pastEvents: past.length,
      concertEvents: concerts.length
    };
  }

  /**
   * Get event by ID
   */
  getEventById(id: string): AppEvent | null {
    return this.events.find(event => event.id === id) || null;
  }

  /**
   * Add a new dummy event (for testing create functionality)
   */
  addEvent(event: Omit<AppEvent, 'id'>): AppEvent {
    const newEvent: AppEvent = {
      ...event,
      id: `dummy-event-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    
    this.events.push(newEvent);
    this.notifyListeners();
    return newEvent;
  }

  /**
   * Update an existing dummy event
   */
  updateEvent(id: string, updates: Partial<AppEvent>): AppEvent | null {
    const eventIndex = this.events.findIndex(event => event.id === id);
    if (eventIndex === -1) return null;

    this.events[eventIndex] = {
      ...this.events[eventIndex],
      ...updates
    };

    this.notifyListeners();
    return this.events[eventIndex];
  }

  /**
   * Delete a dummy event
   */
  deleteEvent(id: string): boolean {
    const eventIndex = this.events.findIndex(event => event.id === id);
    if (eventIndex === -1) return false;

    this.events.splice(eventIndex, 1);
    this.notifyListeners();
    return true;
  }

  /**
   * Subscribe to event changes (simulates Firestore onSnapshot)
   */
  onEventsChange(callback: (events: AppEvent[]) => void): () => void {
    this.eventChangeListeners.push(callback);
    
    // Immediately call with current data
    callback([...this.events]);
    
    // Return unsubscribe function
    return () => {
      const index = this.eventChangeListeners.indexOf(callback);
      if (index > -1) {
        this.eventChangeListeners.splice(index, 1);
      }
    };
  }

  /**
   * Notify all listeners of changes
   */
  private notifyListeners(): void {
    this.eventChangeListeners.forEach(listener => {
      listener([...this.events]);
    });
  }

  /**
   * Reset events to original dummy data (useful for test cleanup)
   */
  resetToDefaults(): void {
    this.events = [...DUMMY_EVENTS];
    this.notifyListeners();
  }

  /**
   * Simulate network delay (for realistic testing)
   */
  async withDelay<T>(operation: () => T, delay: number = 500): Promise<T> {
    await new Promise(resolve => setTimeout(resolve, delay));
    return operation();
  }
}

// Singleton instance for consistent state across components
export const dummyEventService = new DummyEventService();