// src/features/adminDashboard/types/userTypes.ts

export interface BaseUser {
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
}

export interface User extends BaseUser {
  deletedAt?: any; // For soft delete tracking
  userType?: string; // Original user type from authentication (EVENT_REGISTRATION, LOYALTY_PROGRAM, etc.)
}

export interface DeletedUser extends BaseUser {
  deletedAt: any;
  deletedBy: string;
  deleteReason?: string;
}

export interface UserStats {
  totalUsers: number;
  superAdmins: number;
  admins: number;
  regularUsers: number;
  activeUsers: number;
  recentlyDeleted: number;
}

export type UserFilter = 'all' | 'super-admin' | 'admin' | 'user' | 'active' | 'inactive';

export interface UserSearchOptions {
  filter: UserFilter;
  searchTerm: string;
  sortBy?: 'email' | 'role' | 'createdAt' | 'lastLogin';
  sortOrder?: 'asc' | 'desc';
}

export interface BulkUserOperation {
  userIds: string[];
  operation: 'changeRole' | 'delete' | 'activate' | 'deactivate';
  newRole?: 'Super Admin' | 'Admin' | 'User';
  reason?: string;
}