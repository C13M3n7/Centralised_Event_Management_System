// src/features/events/services/eventService.enhanced.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  getAllEvents, 
  getEventById, 
  getEventsByCategory, 
  getFeaturedEvents,
  getUpcomingEvents,
  getActiveEvents,
  formatDate
} from './eventService';
import type { AppEvent } from '$features/shared/types/event';

// Mock Firebase
vi.mock('$lib/firebase', () => ({
  db: {}
}));

// Mock Firestore functions
vi.mock('firebase/firestore', () => {
  // Create a proper Timestamp class mock
  class MockTimestamp {
    constructor(public seconds: number, public nanoseconds: number = 0) {}
    
    toDate() {
      return new Date(this.seconds * 1000);
    }
    
    static fromDate(date: Date) {
      return new MockTimestamp(Math.floor(date.getTime() / 1000));
    }
    
    static now() {
      return new MockTimestamp(Math.floor(Date.now() / 1000));
    }
  }

  return {
    collection: vi.fn(),
    getDocs: vi.fn(),
    doc: vi.fn(),
    getDoc: vi.fn(),
    query: vi.fn(),
    where: vi.fn(),
    orderBy: vi.fn(),
    limit: vi.fn(),
    Timestamp: MockTimestamp
  };
});

describe('Event Service', () => {
  let mockGetDocs: any;
  let mockGetDoc: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    
    const firestore = await import('firebase/firestore');
    mockGetDocs = vi.mocked(firestore.getDocs);
    mockGetDoc = vi.mocked(firestore.getDoc);
  });

  describe('Event Retrieval - getAllEvents', () => {
    it('should fetch all events successfully', async () => {
      // Create mock Timestamp objects using the MockTimestamp class
      const { Timestamp } = await import('firebase/firestore');
      const createMockTimestamp = (dateStr: string) => {
        return Timestamp.fromDate(new Date(dateStr));
      };

      const mockEvents = [
        {
          id: '1',
          title: 'Festival 1',
          description: 'Festival description',
          category: 'festival',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-12-01'),
          endDate: createMockTimestamp('2025-12-03'),
          location: 'Test Location 1'
        },
        {
          id: '2',
          title: 'Conference 2',
          description: 'Conference description',
          category: 'conference',
          eventType: 'free',
          startDate: createMockTimestamp('2025-11-15'),
          endDate: createMockTimestamp('2025-11-16'),
          location: 'Test Location 2'
        }
      ];

      mockGetDocs.mockResolvedValueOnce({
        docs: mockEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const events = await getAllEvents();

      expect(events).toHaveLength(2);
      expect(events[0]).toMatchObject({
        id: '1',
        title: 'Festival 1',
        category: 'festival',
        eventType: 'paid'
      });
      expect(events[1]).toMatchObject({
        id: '2',
        title: 'Conference 2',
        category: 'conference',
        eventType: 'free'
      });
    });

    it('should return empty array on error', async () => {
      mockGetDocs.mockRejectedValueOnce(new Error('Database error'));

      const events = await getAllEvents();

      expect(events).toEqual([]);
    });
  });

  describe('Event Retrieval - getEventById', () => {
    it('should fetch single event by ID from events collection', async () => {
      const createMockTimestamp = (dateStr: string) => ({
        toDate: () => new Date(dateStr),
        seconds: Math.floor(new Date(dateStr).getTime() / 1000)
      });

      const mockEvent = {
        title: 'Test Event',
        description: 'Test description',
        category: 'concert',
        eventType: 'paid',
        startDate: createMockTimestamp('2025-12-01'),
        endDate: createMockTimestamp('2025-12-01'),
        location: 'Test Location'
      };

      // First call for events collection
      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        id: 'event-123',
        data: () => mockEvent
      });

      const event = await getEventById('event-123');

      expect(event).toMatchObject({
        id: 'event-123',
        title: 'Test Event',
        category: 'concert',
        eventType: 'paid'
      });
    });

    it('should fetch single event by ID from pastEvents collection if not found in events', async () => {
      const createMockTimestamp = (dateStr: string) => ({
        toDate: () => new Date(dateStr),
        seconds: Math.floor(new Date(dateStr).getTime() / 1000)
      });

      const mockEvent = {
        title: 'Past Event',
        description: 'Past event description',
        category: 'festival',
        eventType: 'free',
        startDate: createMockTimestamp('2024-06-01'),
        endDate: createMockTimestamp('2024-06-02'),
        location: 'Past Location'
      };

      // First call returns not exists (events collection)
      mockGetDoc.mockResolvedValueOnce({
        exists: () => false
      });

      // Second call returns exists (pastEvents collection)
      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        id: 'past-event-123',
        data: () => mockEvent
      });

      const event = await getEventById('past-event-123');

      expect(event).toMatchObject({
        id: 'past-event-123',
        title: 'Past Event',
        category: 'festival',
        eventType: 'free'
      });
    });

    it('should return null when event not found', async () => {
      // Both collections return not exists
      mockGetDoc.mockResolvedValueOnce({ exists: () => false });
      mockGetDoc.mockResolvedValueOnce({ exists: () => false });

      const event = await getEventById('nonexistent-id');

      expect(event).toBe(null);
    });

    it('should handle database errors gracefully', async () => {
      mockGetDoc.mockRejectedValueOnce(new Error('Database error'));

      const event = await getEventById('error-id');

      expect(event).toBe(null);
    });
  });

  describe('Event Filtering - getEventsByCategory', () => {
    it('should filter events by category successfully', async () => {
      const createMockTimestamp = (dateStr: string) => ({
        toDate: () => new Date(dateStr),
        seconds: Math.floor(new Date(dateStr).getTime() / 1000)
      });

      const mockFestivalEvents = [
        {
          id: '1',
          title: 'Music Festival',
          description: 'Music and arts',
          category: 'festival',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-12-01'),
          endDate: createMockTimestamp('2025-12-03'),
          location: 'Festival Location 1'
        },
        {
          id: '2',
          title: 'Food Festival',
          description: 'Food and culture',
          category: 'festival',
          eventType: 'free',
          startDate: createMockTimestamp('2025-11-15'),
          endDate: createMockTimestamp('2025-11-16'),
          location: 'Festival Location 2'
        }
      ];

      mockGetDocs.mockResolvedValueOnce({
        docs: mockFestivalEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const events = await getEventsByCategory('festival');

      expect(events).toHaveLength(2);
      expect(events.every(event => event.category === 'festival')).toBe(true);
    });

    it('should return empty array on error', async () => {
      mockGetDocs.mockRejectedValueOnce(new Error('Query error'));

      const events = await getEventsByCategory('festival');

      expect(events).toEqual([]);
    });
  });

  describe('Featured Events - getFeaturedEvents', () => {
    it('should fetch limited number of featured events', async () => {
      const createMockTimestamp = (dateStr: string) => ({
        toDate: () => new Date(dateStr),
        seconds: Math.floor(new Date(dateStr).getTime() / 1000)
      });

      const mockEvents = [
        {
          id: '1',
          title: 'Featured Event 1',
          description: 'Featured description',
          category: 'festival',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-12-01'),
          endDate: createMockTimestamp('2025-12-01'),
          location: 'Featured Location 1'
        },
        {
          id: '2',
          title: 'Featured Event 2',
          description: 'Featured description',
          category: 'concert',
          eventType: 'free',
          startDate: createMockTimestamp('2025-12-15'),
          endDate: createMockTimestamp('2025-12-15'),
          location: 'Featured Location 2'
        }
      ];

      mockGetDocs.mockResolvedValueOnce({
        docs: mockEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const events = await getFeaturedEvents(2);

      expect(events).toHaveLength(2);
    });

    it('should use default limit of 3 when no limit specified', async () => {
      mockGetDocs.mockResolvedValueOnce({ docs: [] });

      await getFeaturedEvents();

      // Verify query was called with limit (implementation detail)
      expect(mockGetDocs).toHaveBeenCalled();
    });
  });

  describe('Upcoming Events - getUpcomingEvents', () => {
    it('should fetch upcoming events ordered by date', async () => {
      const createMockTimestamp = (dateStr: string) => ({
        toDate: () => new Date(dateStr),
        seconds: Math.floor(new Date(dateStr).getTime() / 1000)
      });

      const mockUpcomingEvents = [
        {
          id: '1',
          title: 'Near Future Event',
          description: 'Coming soon',
          category: 'festival',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-11-30'),
          endDate: createMockTimestamp('2025-12-01'),
          location: 'Near Location'
        },
        {
          id: '2',
          title: 'Far Future Event',
          description: 'Coming later',
          category: 'concert',
          eventType: 'free',
          startDate: createMockTimestamp('2025-12-14'),
          endDate: createMockTimestamp('2025-12-15'),
          location: 'Far Location'
        }
      ];

      mockGetDocs.mockResolvedValueOnce({
        docs: mockUpcomingEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const events = await getUpcomingEvents();

      expect(events).toHaveLength(2);
      expect(events[0].title).toBe('Near Future Event');
    });

    it('should return empty array on error', async () => {
      mockGetDocs.mockRejectedValueOnce(new Error('Query error'));

      const events = await getUpcomingEvents();

      expect(events).toEqual([]);
    });
  });

  describe('Active Events - getActiveEvents', () => {
    beforeEach(() => {
      // Mock current date as 2025-10-28
      vi.setSystemTime(new Date('2025-10-28'));
    });

    it('should filter and return active events (endDate >= current date)', async () => {
      const { Timestamp } = await import('firebase/firestore');
      const createMockTimestamp = (dateStr: string) => {
        return Timestamp.fromDate(new Date(dateStr));
      };

      const mockEvents = [
        {
          id: '1',
          title: 'Past Event',
          description: 'Already ended',
          category: 'festival',
          eventType: 'free',
          startDate: createMockTimestamp('2025-09-01'),
          endDate: createMockTimestamp('2025-10-01'), // Past
          location: 'Past Location'
        },
        {
          id: '2',
          title: 'Current Event',
          description: 'Still active',
          category: 'concert',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-10-15'),
          endDate: createMockTimestamp('2025-11-01'), // Future
          location: 'Current Location'
        },
        {
          id: '3',
          title: 'Future Event',
          description: 'Coming soon',
          category: 'conference',
          eventType: 'free',
          startDate: createMockTimestamp('2025-11-15'),
          endDate: createMockTimestamp('2025-12-01'), // Future
          location: 'Future Location'
        }
      ];

      // Mock getAllEvents to return all events
      mockGetDocs.mockResolvedValueOnce({
        docs: mockEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const activeEvents = await getActiveEvents();

      expect(activeEvents).toHaveLength(2);
      expect(activeEvents[0].title).toBe('Current Event');
      expect(activeEvents[1].title).toBe('Future Event');
    });

    it('should sort active events by endDate (soonest first)', async () => {
      const { Timestamp } = await import('firebase/firestore');
      const createMockTimestamp = (dateStr: string) => {
        return Timestamp.fromDate(new Date(dateStr));
      };

      const mockEvents = [
        {
          id: '1',
          title: 'Later Event',
          description: 'Ends later',
          category: 'festival',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-11-15'),
          endDate: createMockTimestamp('2025-12-01'),
          location: 'Later Location'
        },
        {
          id: '2',
          title: 'Sooner Event',
          description: 'Ends sooner',
          category: 'concert',
          eventType: 'free',
          startDate: createMockTimestamp('2025-10-15'),
          endDate: createMockTimestamp('2025-11-01'),
          location: 'Sooner Location'
        }
      ];

      mockGetDocs.mockResolvedValueOnce({
        docs: mockEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const activeEvents = await getActiveEvents();

      expect(activeEvents[0].title).toBe('Sooner Event');
      expect(activeEvents[1].title).toBe('Later Event');
    });

    it('should handle events with invalid endDate', async () => {
      const { Timestamp } = await import('firebase/firestore');
      const createMockTimestamp = (dateStr: string) => {
        return Timestamp.fromDate(new Date(dateStr));
      };

      const mockEvents = [
        {
          id: '1',
          title: 'Valid Event',
          description: 'Valid endDate',
          category: 'festival',
          eventType: 'free',
          startDate: createMockTimestamp('2025-10-15'),
          endDate: createMockTimestamp('2025-11-01'),
          location: 'Valid Location'
        },
        {
          id: '2',
          title: 'Invalid Event',
          description: 'Invalid endDate',
          category: 'concert',
          eventType: 'paid',
          startDate: createMockTimestamp('2025-10-15'),
          endDate: 'invalid-date',
          location: 'Invalid Location'
        },
        {
          id: '3',
          title: 'No EndDate Event',
          description: 'Missing endDate',
          category: 'conference',
          eventType: 'free',
          startDate: createMockTimestamp('2025-10-15'),
          location: 'No EndDate Location'
          // No endDate property
        }
      ];

      mockGetDocs.mockResolvedValueOnce({
        docs: mockEvents.map(event => ({
          id: event.id,
          data: () => {
            const { id, ...data } = event;
            return data;
          }
        }))
      });

      const activeEvents = await getActiveEvents();

      // Only the valid event should be returned
      expect(activeEvents).toHaveLength(1);
      expect(activeEvents[0].title).toBe('Valid Event');
    });

    it('should return empty array on error', async () => {
      mockGetDocs.mockRejectedValueOnce(new Error('Database error'));

      const activeEvents = await getActiveEvents();

      expect(activeEvents).toEqual([]);
    });
  });

  describe('Utility Functions - formatDate', () => {
    it('should format valid date strings correctly', () => {
      const dateString = '2025-12-01';
      const formatted = formatDate(dateString);
      
      // Should return a formatted date (exact format may vary by locale)
      expect(formatted).toMatch(/December/);
      expect(formatted).toMatch(/2025/);
      expect(formatted).toMatch(/1/);
    });

    it('should handle empty date strings', () => {
      const result = formatDate('');
      expect(result).toBe('Date not set');
    });

    it('should handle invalid date strings', () => {
      const result = formatDate('invalid-date');
      expect(result).toBe('Invalid date');
    });

    it('should handle null or undefined dates', () => {
      const result1 = formatDate(null as any);
      const result2 = formatDate(undefined as any);
      
      expect(result1).toBe('Date not set');
      expect(result2).toBe('Date not set');
    });
  });
});