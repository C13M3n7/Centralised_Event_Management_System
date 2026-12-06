// src/features/adminDashboard/utils/createTestUsers.ts
import { getFirestore, collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { toast } from 'svelte-sonner';

/**
 * Create test users for development - call this from the browser console
 */
export async function createTestUsersForDev() {
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    console.warn('Test users can only be created in development');
    return;
  }

  const db = getFirestore();

  try {
    const testUsers = [
      {
        email: 'admin@test.com',
        firstName: 'Super',
        lastName: 'Admin',
        admin: true,
        role: 'Super Admin',
        uid: 'test-super-admin',
        type: 'ADMIN',
        createdAt: serverTimestamp(),
        isActive: true
      },
      {
        email: 'john.admin@test.com',
        firstName: 'John',
        lastName: 'Admin',
        admin: true,
        role: 'Admin',
        uid: 'test-admin-1',
        type: 'ADMIN',
        createdAt: serverTimestamp(),
        isActive: true
      },
      {
        email: 'jane.user@test.com',
        firstName: 'Jane',
        lastName: 'Doe',
        admin: false,
        uid: 'test-user-1',
        type: 'LOYALTY_PROGRAM',
        points: 1500,
        tier: 'gold',
        loyaltyMember: true,
        createdAt: serverTimestamp(),
        isActive: true
      },
      {
        email: 'bob.event@test.com',
        firstName: 'Bob',
        lastName: 'Smith',
        admin: false,
        uid: 'test-user-2',
        type: 'EVENT_REGISTRATION',
        createdAt: serverTimestamp(),
        isActive: true
      }
    ];

    const batch = writeBatch(db);
    
    testUsers.forEach(user => {
      const userRef = doc(collection(db, 'users'));
      batch.set(userRef, user);
    });
    
    await batch.commit();
    console.log('✅ Test users created:', testUsers.map(u => u.email));
    
    if (typeof toast !== 'undefined') {
      toast.success('Test users created successfully');
    }
    
    return testUsers;
  } catch (error) {
    console.error('❌ Error creating test users:', error);
    throw error;
  }
}

// Make it available globally for console access
if (typeof window !== 'undefined') {
  (window as any).createTestUsers = createTestUsersForDev;
}