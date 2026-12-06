// src/features/adminDashboard/services/userService.ts
import { 
  getFirestore, 
  collection, 
  getDocs, 
  doc, 
  updateDoc, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  onSnapshot,
  serverTimestamp,
  writeBatch,
  getDoc
} from 'firebase/firestore';
import { toast } from 'svelte-sonner';

export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  admin?: boolean;
  role: 'Super Admin' | 'Admin' | 'User';
  uid: string;
  createdAt?: any;
  lastLogin?: any;
  isActive?: boolean;
  deletedAt?: any; // For soft delete
  userType?: string; // Original user type from authentication
}

export interface UserStats {
  totalUsers: number;
  superAdmins: number;
  admins: number;
  regularUsers: number;
  activeUsers: number;
  recentlyDeleted: number;
}

export interface DeletedUser extends User {
  deletedAt: any;
  deletedBy: string;
  deleteReason?: string;
}

class UserService {
  private db = getFirestore();

  /**
   * Get comprehensive user statistics
   */
  async getUserStats(): Promise<UserStats> {
    try {
      console.log('📊 Fetching user statistics...');
      
      const usersSnapshot = await getDocs(collection(this.db, 'users'));
      console.log(`📊 Found ${usersSnapshot.docs.length} total users for stats`);
      
      // Try to get deleted users, but don't fail if collection doesn't exist
      let deletedUsersSnapshot;
      try {
        deletedUsersSnapshot = await getDocs(collection(this.db, 'deletedUsers'));
        console.log(`🗑️ Found ${deletedUsersSnapshot.docs.length} deleted users`);
      } catch (deletedError) {
        console.log('ℹ️ No deletedUsers collection found (this is normal)');
        deletedUsersSnapshot = null;
      }
      
      let totalUsers = 0;
      let superAdmins = 0;
      let admins = 0;
      let regularUsers = 0;
      let activeUsers = 0;

      usersSnapshot.docs.forEach(doc => {
        const userData = doc.data();
        totalUsers++;
        
        if (userData.isActive !== false) {
          activeUsers++;
        }
        
        if (userData.admin === true) {
          if (userData.role === 'Super Admin') {
            superAdmins++;
          } else {
            admins++;
          }
        } else {
          regularUsers++;  
        }
      });

      // Count recently deleted users (within 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      let recentlyDeleted = 0;
      if (deletedUsersSnapshot) {
        deletedUsersSnapshot.docs.forEach(doc => {
          const deletedData = doc.data();
          if (deletedData.deletedAt && deletedData.deletedAt.toDate() > sevenDaysAgo) {
            recentlyDeleted++;
          }
        });
      }

      const stats = {
        totalUsers,
        superAdmins,
        admins,
        regularUsers,
        activeUsers,
        recentlyDeleted
      };
      
      console.log('📊 User statistics calculated:', stats);
      return stats;
    } catch (error) {
      console.error('❌ Error fetching user stats:', error);
      throw error;
    }
  }

  /**
   * Get all active users with real-time updates
   */
  subscribeToUsers(callback: (users: User[]) => void) {
    // Use a simpler query to avoid potential index issues
    const usersQuery = collection(this.db, 'users');

    return onSnapshot(usersQuery, (snapshot) => {
      console.log(`📊 Found ${snapshot.docs.length} users in database`);
      
      if (snapshot.docs.length === 0) {
        console.log('⚠️ No users found in the database. This might indicate:');
        console.log('   1. Empty users collection');
        console.log('   2. Firestore permissions issue');
        console.log('   3. Query filtering out all results');
        callback([]);
        return;
      }
      
      const users: User[] = snapshot.docs.map(doc => {
        const data = doc.data();
        console.log(`👤 Processing user ${doc.id}:`, {
          email: data.email,
          admin: data.admin,
          role: data.role,
          type: data.type,
          hasEmail: !!data.email
        });
        
        // Determine user role based on admin status and role field
        let role: 'Super Admin' | 'Admin' | 'User' = 'User';
        
        if (data.admin === true) {
          // User is an admin - check if they're super admin
          role = data.role === 'Super Admin' ? 'Super Admin' : 'Admin';
        } else {
          // Regular user - could be EVENT_REGISTRATION or LOYALTY_PROGRAM
          role = 'User';
        }
        
        const user = {
          id: doc.id,
          email: data.email || '',
          firstName: data.firstName || '',  
          lastName: data.lastName || '',
          admin: data.admin || false,
          role: role,
          uid: data.uid || doc.id,
          createdAt: data.createdAt,
          lastLogin: data.lastLogin,
          isActive: data.isActive !== false,
          deletedAt: data.deletedAt,
          userType: data.type || 'Unknown' // Add the original user type for reference
        } as User;
        
        console.log(`👤 User ${doc.id}:`, { 
          email: user.email, 
          role: user.role, 
          admin: data.admin, 
          type: data.type,
          createdAt: typeof data.createdAt,
          hasToDate: data.createdAt && typeof data.createdAt.toDate === 'function'
        });
        return user;
      });
      
      // Sort users by email client-side
      users.sort((a, b) => a.email.localeCompare(b.email));
      
      console.log(`✅ Processed ${users.length} users, calling callback`);
      callback(users);
    }, (error) => {
      console.error('❌ Error subscribing to users:', error);
      console.error('❌ Error details:', {
        code: error.code,
        message: error.message
      });
      toast.error('Failed to load users: ' + error.message);
      callback([]); // Return empty array on error
    });
  }

  /**
   * Filter users based on role and active status
   */
  filterUsers(users: User[], filter: 'all' | 'super-admin' | 'admin' | 'user' | 'active' | 'inactive'): User[] {
    return users.filter(user => {
      switch (filter) {
        case 'super-admin':
          return user.role === 'Super Admin';
        case 'admin':
          return user.role === 'Admin';
        case 'user':
          return user.role === 'User';
        case 'active':
          return user.isActive !== false;
        case 'inactive':
          return user.isActive === false;
        case 'all':
        default:
          return true;
      }
    });
  }

  /**
   * Update user role in batch
   */
  async updateUserRoles(userIds: string[], newRole: 'Super Admin' | 'Admin' | 'User', currentUserId: string): Promise<void> {
    try {
      const batch = writeBatch(this.db);
      
      for (const userId of userIds) {
        // Don't allow changing own role
        if (userId === currentUserId) {
          throw new Error('You cannot change your own role');
        }
        
        const userRef = doc(this.db, 'users', userId);
        const isAdmin = newRole === 'Super Admin' || newRole === 'Admin';
        
        batch.update(userRef, {
          admin: isAdmin,
          role: newRole,
          updatedAt: serverTimestamp()
        });
      }
      
      await batch.commit();
      toast.success(`Successfully updated ${userIds.length} user(s) to ${newRole}`);
    } catch (error) {
      console.error('Error updating user roles:', error);
      throw error;
    }
  }

  /**
   * Soft delete users (move to deletedUsers collection)
   */
  async deleteUsers(userIds: string[], currentUserId: string, deleteReason?: string): Promise<void> {
    try {
      const batch = writeBatch(this.db);
      const deletedUsers: DeletedUser[] = [];
      
      for (const userId of userIds) {
        // Don't allow deleting own account
        if (userId === currentUserId) {
          throw new Error('You cannot delete your own account');
        }
        
        // Get user data before deletion
        const userDoc = await getDoc(doc(this.db, 'users', userId));
        if (userDoc.exists()) {
          const userData = userDoc.data() as User;
          
          // Create deleted user record
          const deletedUser: DeletedUser = {
            ...userData,
            id: userId,
            deletedAt: serverTimestamp(),
            deletedBy: currentUserId,
            deleteReason: deleteReason || 'No reason provided'
          };
          
          deletedUsers.push(deletedUser);
          
          // Add to deletedUsers collection
          const deletedUserRef = doc(collection(this.db, 'deletedUsers'));
          batch.set(deletedUserRef, deletedUser);
          
          // Remove from users collection
          batch.delete(doc(this.db, 'users', userId));
        }
      }
      
      await batch.commit();
      toast.success(`Successfully deleted ${userIds.length} user(s)`);
    } catch (error) {
      console.error('Error deleting users:', error);
      throw error;
    }
  }

  /**
   * Get recently deleted users (dustbin)
   */
  async getDeletedUsers(): Promise<DeletedUser[]> {
    try {
      const deletedUsersQuery = query(
        collection(this.db, 'deletedUsers'),
        orderBy('deletedAt', 'desc')
      );
      
      const snapshot = await getDocs(deletedUsersQuery);
      return snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      }) as DeletedUser);
    } catch (error) {
      console.error('Error fetching deleted users:', error);
      throw error;
    }
  }

  /**
   * Restore deleted user
   */
  async restoreUser(deletedUserId: string): Promise<void> {
    try {
      const deletedUserDoc = await getDoc(doc(this.db, 'deletedUsers', deletedUserId));
      
      if (!deletedUserDoc.exists()) {
        throw new Error('Deleted user not found');
      }
      
      const deletedUserData = deletedUserDoc.data() as DeletedUser;
      
      // Remove deletion metadata
      const { deletedAt, deletedBy, deleteReason, ...userData } = deletedUserData;
      
      const batch = writeBatch(this.db);
      
      // Add back to users collection
      const userRef = doc(collection(this.db, 'users'));
      batch.set(userRef, {
        ...userData,
        restoredAt: serverTimestamp()
      });
      
      // Remove from deletedUsers collection
      batch.delete(doc(this.db, 'deletedUsers', deletedUserId));
      
      await batch.commit();
      toast.success('User restored successfully');
    } catch (error) {
      console.error('Error restoring user:', error);
      throw error;
    }
  }

  /**
   * Permanently delete old users (auto-cleanup after 7 days)
   */
  async cleanupOldDeletedUsers(): Promise<void> {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      const oldDeletedUsersQuery = query(
        collection(this.db, 'deletedUsers'),
        where('deletedAt', '<=', sevenDaysAgo)
      );
      
      const snapshot = await getDocs(oldDeletedUsersQuery);
      const batch = writeBatch(this.db);
      
      snapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
      });
      
      if (snapshot.docs.length > 0) {
        await batch.commit();
        console.log(`Permanently deleted ${snapshot.docs.length} old user(s)`);
      }
    } catch (error) {
      console.error('Error cleaning up old deleted users:', error);
    }
  }
}

export const userService = new UserService();