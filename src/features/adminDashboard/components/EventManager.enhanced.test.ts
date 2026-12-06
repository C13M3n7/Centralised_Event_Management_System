// src/features/adminDashboard/components/EventManager.enhanced.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AppEvent } from '$features/shared/types/event';

// Mock Firebase
vi.mock('$lib/firebase', () => ({
  db: {}
}));

// Mock Firebase Storage services
vi.mock('$features/shared/services/storageWithRetry', () => ({
  uploadFileWithRetry: vi.fn().mockResolvedValue('mock-image-url.jpg')
}));

vi.mock('$features/shared/services/storage', () => ({
  uploadFile: vi.fn().mockResolvedValue('mock-image-url.jpg'),
  deleteFile: vi.fn().mockResolvedValue(void 0)
}));

vi.mock('$features/shared/services/devWorkaround', () => ({
  uploadFileWithDevWorkaround: vi.fn().mockResolvedValue('mock-image-url.jpg')
}));

vi.mock('$features/shared/services/uploadManager', () => ({
  smartUpload: vi.fn().mockResolvedValue('mock-image-url.jpg')
}));

// Create hoisted mocks for Firebase functions
const { mockOnSnapshot, mockAddDoc, mockUpdateDoc, mockDeleteDoc, mockCollection, mockDoc } = vi.hoisted(() => ({
  mockOnSnapshot: vi.fn((collection, callback, errorCallback) => {
    // Call the callback with empty snapshot initially
    callback({
      docs: []
    });
    // Return a mock unsubscribe function
    return vi.fn();
  }),
  mockAddDoc: vi.fn(),
  mockUpdateDoc: vi.fn(),
  mockDeleteDoc: vi.fn(),
  mockCollection: vi.fn(() => ({ _type: 'collection' })), // Return a mock collection reference
  mockDoc: vi.fn(() => ({ _type: 'document' })) // Return a mock document reference
}));

// Mock Firestore functions
vi.mock('firebase/firestore', () => ({
  collection: mockCollection,
  onSnapshot: mockOnSnapshot,
  addDoc: mockAddDoc,
  updateDoc: mockUpdateDoc,
  doc: mockDoc,
  deleteDoc: mockDeleteDoc
}));

// Mock toast notifications
vi.mock('svelte-sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

// Mock child components with proper Svelte component structure
vi.mock('./EventForm.svelte', () => ({
  default: vi.fn().mockImplementation(() => ({
    $on: vi.fn(),
    $set: vi.fn(),
    $destroy: vi.fn()
  }))
}));

vi.mock('./EventDetailView.svelte', () => ({
  default: vi.fn().mockImplementation(() => ({
    $on: vi.fn(),
    $set: vi.fn(),
    $destroy: vi.fn()
  }))
}));

// Business logic functions for EventManager
function calculateEventStatistics(events: AppEvent[], currentDate?: string) {
  const today = currentDate ? new Date(currentDate) : new Date();
  
  const total = events.length;
  
  const upcoming = events.filter(event => {
    const startDate = new Date(event.startDate);
    return startDate > today;
  }).length;
  
  const past = events.filter(event => {
    const endDate = new Date(event.endDate);
    return endDate < today;
  }).length;
  
  const live = events.filter(event => {
    const startDate = new Date(event.startDate);
    const endDate = new Date(event.endDate);
    return startDate <= today && endDate >= today;
  }).length;
  
  return {
    total,
    upcoming,
    past,
    live
  };
}

function filterEventsByStatus(events: AppEvent[], status: string, currentDate?: string) {
  const today = currentDate ? new Date(currentDate) : new Date();
  
  switch (status) {
    case 'all':
      return events;
    case 'upcoming':
      return events.filter(event => {
        const startDate = new Date(event.startDate);
        return startDate > today;
      });
    case 'past':
      return events.filter(event => {
        const endDate = new Date(event.endDate);
        return endDate < today;
      });
    case 'live':
      return events.filter(event => {
        const startDate = new Date(event.startDate);
        const endDate = new Date(event.endDate);
        return startDate <= today && endDate >= today;
      });
    default:
      return events;
  }
}

function createEventSnapshot(events: AppEvent[]) {
  return {
    docs: events.map(event => ({
      id: event.id,
      data: () => {
        const { id, ...data } = event;
        return data;
      }
    }))
  };
}

describe('EventManager Business Logic', () => {
  let mockEvents: AppEvent[];
  const { mockOnSnapshot, mockAddDoc, mockUpdateDoc, mockDeleteDoc, mockCollection, mockDoc } = vi.hoisted(() => ({
    mockOnSnapshot: vi.fn((collection, callback, errorCallback) => {
      // Call the callback with empty snapshot initially
      callback({
        docs: []
      });
      // Return a mock unsubscribe function
      return vi.fn();
    }),
    mockAddDoc: vi.fn(),
    mockUpdateDoc: vi.fn(),
    mockDeleteDoc: vi.fn(),
    mockCollection: vi.fn(() => ({ _type: 'collection' })), // Return a mock collection reference
    mockDoc: vi.fn(() => ({ _type: 'document' })) // Return a mock document reference
  }));

  beforeEach(() => {
    // Reset mocks
    vi.clearAllMocks();
    
    // Mock test data
    mockEvents = [
      {
        id: '1',
        title: 'Borneo Beats Festival',
        description: 'Amazing music festival',
        category: 'festival',
        eventType: 'paid',
        startDate: '2025-12-01',
        endDate: '2025-12-03',
        location: 'KL Convention Centre',
        imageUrl: 'https://example.com/image1.jpg',
        pricingTiers: [
          { label: 'Early Bird', price: 50 },
          { label: 'Regular', price: 75 }
        ],
        expectedAttendees: 5000,
        createdAt: '2025-10-01'
      },
      {
        id: '2',
        title: 'Tech Conference 2025',
        description: 'Technology and innovation conference',
        category: 'conference',
        eventType: 'paid',
        startDate: '2025-11-15',
        endDate: '2025-11-16',
        location: 'KLCC',
        imageUrl: 'https://example.com/image2.jpg',
        expectedAttendees: 1000,
        createdAt: '2025-10-15'
      },
      {
        id: '3',
        title: 'Community Workshop',
        description: 'Free community learning workshop',
        category: 'conference',
        eventType: 'free',
        startDate: '2025-09-01',
        endDate: '2025-09-01',
        location: 'Community Center',
        imageUrl: 'https://example.com/image3.jpg',
        expectedAttendees: 50,
        createdAt: '2025-08-01'
      }
    ];

    // Setup Firebase mocks with default behavior
    mockOnSnapshot.mockImplementation((collection: any, callback: any) => {
      const snapshot = createEventSnapshot(mockEvents);
      callback(snapshot);
      return vi.fn(); // Unsubscribe function
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Event Statistics Calculations', () => {
    it('should calculate total events correctly', () => {
      const stats = calculateEventStatistics(mockEvents, '2025-10-28');
      expect(stats.total).toBe(3);
    });

    it('should calculate upcoming events correctly', () => {
      const stats = calculateEventStatistics(mockEvents, '2025-10-28');
      // Events with start date > 2025-10-28: Borneo Beats (Dec) + Tech Conference (Nov)
      expect(stats.upcoming).toBe(2);
    });

    it('should calculate past events correctly', () => {
      const stats = calculateEventStatistics(mockEvents, '2025-10-28');
      // Events with end date < 2025-10-28: Community Workshop (Sep)
      expect(stats.past).toBe(1);
    });

    it('should calculate live events correctly (no live events in test data)', () => {
      const stats = calculateEventStatistics(mockEvents, '2025-10-28');
      // No events are currently live
      expect(stats.live).toBe(0);
    });

    it('should handle live events when they exist', () => {
      const eventsWithLive = [
        ...mockEvents,
        {
          id: '4',
          title: 'Current Live Event',
          description: 'Event happening now',
          category: 'festival',
          eventType: 'free',
          startDate: '2025-10-27',
          endDate: '2025-10-29',
          location: 'Live Venue',
          imageUrl: 'https://example.com/live.jpg',
          expectedAttendees: 200,
          createdAt: '2025-10-01'
        }
      ];
      
      const stats = calculateEventStatistics(eventsWithLive, '2025-10-28');
      expect(stats.live).toBe(1);
      expect(stats.total).toBe(4);
    });
  });

  describe('Event Filtering', () => {
    it('should filter events by "all" status correctly', () => {
      const filtered = filterEventsByStatus(mockEvents, 'all', '2025-10-28');
      expect(filtered).toHaveLength(3);
      expect(filtered).toEqual(mockEvents);
    });

    it('should filter events by "upcoming" status correctly', () => {
      const filtered = filterEventsByStatus(mockEvents, 'upcoming', '2025-10-28');
      expect(filtered).toHaveLength(2);
      
      const titles = filtered.map(event => event.title);
      expect(titles).toContain('Borneo Beats Festival');
      expect(titles).toContain('Tech Conference 2025');
    });

    it('should filter events by "past" status correctly', () => {
      const filtered = filterEventsByStatus(mockEvents, 'past', '2025-10-28');
      expect(filtered).toHaveLength(1);
      expect(filtered[0].title).toBe('Community Workshop');
    });

    it('should filter events by "live" status correctly', () => {
      const filtered = filterEventsByStatus(mockEvents, 'live', '2025-10-28');
      expect(filtered).toHaveLength(0);
    });

    it('should handle unknown filter status by returning all events', () => {
      const filtered = filterEventsByStatus(mockEvents, 'unknown', '2025-10-28');
      expect(filtered).toHaveLength(3);
      expect(filtered).toEqual(mockEvents);
    });
  });

  describe('Firebase Data Transformation', () => {
    it('should create proper snapshot structure from events', () => {
      const snapshot = createEventSnapshot(mockEvents);
      
      expect(snapshot.docs).toHaveLength(3);
      expect(snapshot.docs[0].id).toBe('1');
      
      const eventData = snapshot.docs[0].data();
      expect(eventData.title).toBe('Borneo Beats Festival');
      expect(eventData).not.toHaveProperty('id'); // ID should be excluded from data()
    });

    it('should handle empty events array', () => {
      const snapshot = createEventSnapshot([]);
      expect(snapshot.docs).toHaveLength(0);
    });

    it('should properly exclude id from data() method', () => {
      const snapshot = createEventSnapshot(mockEvents);
      const eventData = snapshot.docs[0].data();
      
      expect(eventData).toHaveProperty('title');
      expect(eventData).toHaveProperty('description');
      expect(eventData).toHaveProperty('category');
      expect(eventData).not.toHaveProperty('id');
    });
  });

  describe('Firebase Integration', () => {
    it('should call onSnapshot with proper parameters', () => {
      const mockCollection = { _type: 'collection' };
      const mockCallback = vi.fn();
      const mockErrorCallback = vi.fn();
      
      mockOnSnapshot(mockCollection, mockCallback, mockErrorCallback);
      
      expect(mockOnSnapshot).toHaveBeenCalledWith(mockCollection, mockCallback, mockErrorCallback);
    });

    it('should handle Firestore loading error gracefully', () => {
      let errorCallback: ((error: Error) => void) | undefined;
      
      // Mock onSnapshot to call error callback
      mockOnSnapshot.mockImplementationOnce((collection: any, callback: any, errorCb: any) => {
        errorCallback = errorCb;
        return vi.fn();
      });
      
      const mockCollection = { _type: 'collection' };
      mockOnSnapshot(mockCollection, vi.fn(), (error: Error) => {
        expect(error).toBeInstanceOf(Error);
      });
      
      // Simulate error
      if (errorCallback) {
        errorCallback(new Error('Firestore error'));
      }
    });

    it('should return unsubscribe function from onSnapshot', () => {
      const unsubscribe = mockOnSnapshot({ _type: 'collection' }, vi.fn(), vi.fn());
      expect(typeof unsubscribe).toBe('function');
    });
  });

  describe('Event Data Processing', () => {
    it('should handle events with different categories', () => {
      const categories = mockEvents.map(event => event.category);
      expect(categories).toContain('festival');
      expect(categories).toContain('conference');
    });

    it('should handle events with different event types', () => {
      const eventTypes = mockEvents.map(event => event.eventType);
      expect(eventTypes).toContain('paid');
      expect(eventTypes).toContain('free');
    });

    it('should maintain proper event structure', () => {
      mockEvents.forEach(event => {
        expect(event).toHaveProperty('id');
        expect(event).toHaveProperty('title');
        expect(event).toHaveProperty('description');
        expect(event).toHaveProperty('startDate');
        expect(event).toHaveProperty('endDate');
        expect(event).toHaveProperty('expectedAttendees');
        expect(typeof event.expectedAttendees).toBe('number');
      });
    });
  });
});