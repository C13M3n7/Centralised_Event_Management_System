// Dummy Menu Service for Vendor Test Environment
// Provides consistent dummy data for F&B vendor testing without Firebase dependency

export interface DummyMenuItem {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  category: 'Main Dishes' | 'Beverages' | 'Desserts' | 'Appetizers';
  available: boolean;
  preparationTime: number;
  dietaryTags: string[];
  rating: number;
  image?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DummyVendorData {
  id: string;
  businessName: string;
  logoUrl?: string;
  contactEmail: string;
  status: 'approved' | 'pending' | 'rejected';
}

export interface DummyEventData {
  id: string;
  title: string;
  hasMenu: boolean;
  itemCount: number;
}

export interface DummyOrderActivity {
  type: 'new_order' | 'status_change';
  orderId: string;
  status: 'paid' | 'preparing' | 'ready' | 'completed';
  previousStatus?: 'paid' | 'preparing' | 'ready' | 'completed';
  timestamp: Date;
  customerName: string;
  amount: number;
  eventName: string;
}

export interface DummyDashboardStats {
  ordersToday: number;
  pendingOrders: number;
  revenueToday: number;
  totalMenuItems: number;
  availableItems: number;
}

// Predefined dummy menu items for consistent testing
export const DUMMY_MENU_ITEMS: DummyMenuItem[] = [
  {
    id: 'menu-item-1',
    name: 'Nasi Lemak Special',
    description: 'Traditional Malaysian coconut rice served with sambal, anchovies, peanuts, and cucumber',
    basePrice: 12.50,
    category: 'Main Dishes',
    available: true,
    preparationTime: 15,
    dietaryTags: ['Halal', 'Local Cuisine'],
    rating: 4.8,
    image: '',
    createdAt: new Date(2024, 9, 1).toISOString(),
    updatedAt: new Date(2024, 10, 15).toISOString()
  },
  {
    id: 'menu-item-2', 
    name: 'Char Kway Teow',
    description: 'Stir-fried flat rice noodles with prawns, lap cheong, eggs, and bean sprouts',
    basePrice: 15.00,
    category: 'Main Dishes',
    available: false, // Set as sold out for testing
    preparationTime: 20,
    dietaryTags: ['Halal', 'Spicy'],
    rating: 4.6,
    image: '',
    createdAt: new Date(2024, 9, 5).toISOString(),
    updatedAt: new Date(2024, 10, 20).toISOString()
  },
  {
    id: 'menu-item-3',
    name: 'Teh Tarik',
    description: 'Traditional Malaysian pulled tea with condensed milk, served hot or cold',
    basePrice: 3.50,
    category: 'Beverages',
    available: true,
    preparationTime: 5,
    dietaryTags: ['Halal', 'Traditional'],
    rating: 4.5,
    image: '',
    createdAt: new Date(2024, 9, 8).toISOString(),
    updatedAt: new Date(2024, 10, 18).toISOString()
  },
  {
    id: 'menu-item-4',
    name: 'Satay Ayam',
    description: 'Grilled chicken skewers served with peanut sauce, ketupat, and fresh cucumber',
    basePrice: 8.50,
    category: 'Appetizers', 
    available: true,
    preparationTime: 12,
    dietaryTags: ['Halal', 'Grilled'],
    rating: 4.7,
    image: '',
    createdAt: new Date(2024, 9, 10).toISOString(),
    updatedAt: new Date(2024, 10, 22).toISOString()
  },
  {
    id: 'menu-item-5',
    name: 'Cendol',
    description: 'Traditional Malaysian dessert with pandan jelly, coconut milk, and palm sugar',
    basePrice: 4.00,
    category: 'Desserts',
    available: true,
    preparationTime: 8,
    dietaryTags: ['Halal', 'Vegetarian', 'Refreshing'],
    rating: 4.3,
    image: '',
    createdAt: new Date(2024, 9, 12).toISOString(),
    updatedAt: new Date(2024, 10, 25).toISOString()
  },
  {
    id: 'menu-item-6',
    name: 'Milo Dinosaur',
    description: 'Iced Milo with extra Milo powder on top - a Malaysian favorite',
    basePrice: 5.00,
    category: 'Beverages',
    available: true,
    preparationTime: 3,
    dietaryTags: ['Halal', 'Cold Drink'],
    rating: 4.4,
    image: '',
    createdAt: new Date(2024, 9, 15).toISOString(),
    updatedAt: new Date(2024, 10, 28).toISOString()
  }
];

// Dummy vendor data for testing
export const DUMMY_VENDOR: DummyVendorData = {
  id: 'test-vendor-123',
  businessName: 'Malaysian Heritage Kitchen',
  logoUrl: '',
  contactEmail: 'test@malaysianheritagekitchen.com',
  status: 'approved'
};

// Dummy event for testing
export const DUMMY_EVENT: DummyEventData = {
  id: 'test-event-id',
  title: 'Test Event for Menu Integration',
  hasMenu: true,
  itemCount: DUMMY_MENU_ITEMS.length
};

// Dummy recent activities for dashboard
export const DUMMY_RECENT_ACTIVITIES: DummyOrderActivity[] = [
  {
    type: 'new_order',
    orderId: 'test-order-1',
    status: 'paid',
    timestamp: new Date(Date.now() - 10 * 60 * 1000), // 10 minutes ago
    customerName: 'John Doe',
    amount: 28.50,
    eventName: 'Test Event for Menu Integration'
  },
  {
    type: 'status_change',
    orderId: 'test-order-2', 
    status: 'preparing',
    previousStatus: 'paid',
    timestamp: new Date(Date.now() - 25 * 60 * 1000), // 25 minutes ago
    customerName: 'Jane Smith',
    amount: 15.00,
    eventName: 'Test Event for Menu Integration'
  },
  {
    type: 'new_order',
    orderId: 'test-order-3',
    status: 'paid',
    timestamp: new Date(Date.now() - 45 * 60 * 1000), // 45 minutes ago
    customerName: 'Bob Wilson',
    amount: 19.50,
    eventName: 'Test Event for Menu Integration'
  }
];

/**
 * Dummy Menu Service - Provides consistent test data for vendor dashboard
 */
export class DummyMenuService {
  private menuItems: DummyMenuItem[] = [...DUMMY_MENU_ITEMS];
  private menuChangeListeners: ((items: DummyMenuItem[]) => void)[] = [];

  /**
   * Get all menu items
   */
  getAllMenuItems(): DummyMenuItem[] {
    return [...this.menuItems];
  }

  /**
   * Get items by category
   */
  getItemsByCategory(category: DummyMenuItem['category']): DummyMenuItem[] {
    return this.menuItems.filter(item => item.category === category);
  }

  /**
   * Get available items only
   */
  getAvailableItems(): DummyMenuItem[] {
    return this.menuItems.filter(item => item.available);
  }

  /**
   * Search items by name or description
   */
  searchItems(query: string): DummyMenuItem[] {
    const searchTerm = query.toLowerCase();
    return this.menuItems.filter(item =>
      item.name.toLowerCase().includes(searchTerm) ||
      item.description.toLowerCase().includes(searchTerm)
    );
  }

  /**
   * Get menu item by ID
   */
  getItemById(id: string): DummyMenuItem | null {
    return this.menuItems.find(item => item.id === id) || null;
  }

  /**
   * Add new menu item
   */
  addMenuItem(item: Omit<DummyMenuItem, 'id' | 'createdAt' | 'updatedAt'>): DummyMenuItem {
    const newItem: DummyMenuItem = {
      ...item,
      id: `menu-item-${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.menuItems.push(newItem);
    this.notifyListeners();
    return newItem;
  }

  /**
   * Update menu item
   */
  updateMenuItem(id: string, updates: Partial<DummyMenuItem>): DummyMenuItem | null {
    const itemIndex = this.menuItems.findIndex(item => item.id === id);
    if (itemIndex === -1) return null;

    this.menuItems[itemIndex] = {
      ...this.menuItems[itemIndex],
      ...updates,
      updatedAt: new Date().toISOString()
    };

    this.notifyListeners();
    return this.menuItems[itemIndex];
  }

  /**
   * Delete menu item
   */
  deleteMenuItem(id: string): boolean {
    const itemIndex = this.menuItems.findIndex(item => item.id === id);
    if (itemIndex === -1) return false;

    this.menuItems.splice(itemIndex, 1);
    this.notifyListeners();
    return true;
  }

  /**
   * Toggle item availability
   */
  toggleAvailability(id: string): DummyMenuItem | null {
    const itemIndex = this.menuItems.findIndex(item => item.id === id);
    if (itemIndex === -1) return null;

    this.menuItems[itemIndex].available = !this.menuItems[itemIndex].available;
    this.menuItems[itemIndex].updatedAt = new Date().toISOString();

    this.notifyListeners();
    return this.menuItems[itemIndex];
  }

  /**
   * Get dashboard statistics
   */
  getDashboardStats(): DummyDashboardStats {
    const availableItems = this.getAvailableItems();
    
    return {
      ordersToday: 12,
      pendingOrders: 3,
      revenueToday: 256.50,
      totalMenuItems: this.menuItems.length,
      availableItems: availableItems.length
    };
  }

  /**
   * Subscribe to menu changes
   */
  onMenuChange(callback: (items: DummyMenuItem[]) => void): () => void {
    this.menuChangeListeners.push(callback);
    
    // Immediately call with current data
    callback([...this.menuItems]);
    
    // Return unsubscribe function
    return () => {
      const index = this.menuChangeListeners.indexOf(callback);
      if (index > -1) {
        this.menuChangeListeners.splice(index, 1);
      }
    };
  }

  /**
   * Notify all listeners of changes
   */
  private notifyListeners(): void {
    this.menuChangeListeners.forEach(listener => {
      listener([...this.menuItems]);
    });
  }

  /**
   * Reset to original dummy data
   */
  resetToDefaults(): void {
    this.menuItems = [...DUMMY_MENU_ITEMS];
    this.notifyListeners();
  }

  /**
   * Simulate network delay
   */
  async withDelay<T>(operation: () => T, delay: number = 300): Promise<T> {
    await new Promise(resolve => setTimeout(resolve, delay));
    return operation();
  }

  /**
   * Get vendor data
   */
  getVendorData(): DummyVendorData {
    return { ...DUMMY_VENDOR };
  }

  /**
   * Get event data
   */
  getEventData(): DummyEventData {
    return { ...DUMMY_EVENT };
  }

  /**
   * Get recent activities
   */
  getRecentActivities(): DummyOrderActivity[] {
    return [...DUMMY_RECENT_ACTIVITIES];
  }
}

// Singleton instance for consistent state
export const dummyMenuService = new DummyMenuService();