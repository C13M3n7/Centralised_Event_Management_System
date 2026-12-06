<!-- src/features/adminDashboard/components/UserManager.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { auth } from '$lib/firebase';
  import { toast } from 'svelte-sonner';
  import { userService, type User, type UserStats } from '../services/userService';
  import ConfirmationDialog from './ConfirmationDialog.svelte';
  import DustbinManager from './DustbinManager.svelte';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';

  // State
  let users: User[] = [];
  let userStats: UserStats = {
    totalUsers: 0,
    superAdmins: 0,
    admins: 0,
    regularUsers: 0,
    activeUsers: 0,
    recentlyDeleted: 0
  };
  let loading = true;
  // let filter: 'all' | 'super-admin' | 'admin' | 'user' | 'active' | 'inactive' = 'all';
  let filter: 'all' | 'admin' | 'user' | 'active' | 'inactive' = 'all'; // Removed super-admin filter
  let searchTerm = '';
  let isEditMode = false;
  let selectedUserIds: Set<string> = new Set();
  let currentUserId = '';

  // Confirmation dialog state
  let showDeleteConfirmation = false;
  let showRoleChangeConfirmation = false;
  // let newRole: 'Super Admin' | 'Admin' | 'User' = 'User';
  let newRole: 'Admin' | 'User' = 'User'; // Removed Super Admin role option
  let isProcessing = false;

  // Dustbin
  let showDustbin = false;

  let unsubscribe: (() => void) | null = null;

  // Computed values
  $: filteredUsers = filterAndSearchUsers(users, filter, searchTerm);
  $: selectedUsers = users.filter(user => selectedUserIds.has(user.id));
  $: canChangeRoles = selectedUsers.length > 0 && 
    (selectedUsers.every(u => u.role === 'User') || 
     selectedUsers.every(u => u.role === 'Admin'));
     // Removed Super Admin condition since it's now the same as Admin
  $: allSelected = filteredUsers.length > 0 && filteredUsers.every(user => selectedUserIds.has(user.id));
  $: someSelected = selectedUserIds.size > 0;

  onMount(async () => {
    try {
      console.log('🚀 UserManager: Starting initialization...');
      
      // Get current user ID
      const user = auth.currentUser;
      if (user) {
        currentUserId = user.uid;
        console.log('👤 Current user ID:', currentUserId);
      } else {
        console.warn('⚠️ No authenticated user found');
      }

      // Load initial stats
      console.log('📊 Loading user statistics...');
      userStats = await userService.getUserStats();
      console.log('📊 User stats loaded:', userStats);

      // Subscribe to real-time user updates
      console.log('🔄 Subscribing to user updates...');
      unsubscribe = userService.subscribeToUsers((updatedUsers) => {
        console.log('🔄 Received user updates:', updatedUsers.length, 'users');
        users = updatedUsers;
        loading = false;
      });

      // Auto-cleanup old deleted users
      await userService.cleanupOldDeletedUsers();
    } catch (error) {
      console.error('❌ Error loading user data:', error);
      toast.error('Failed to load user data');
      loading = false;
    }
  });

  onDestroy(() => {
    if (unsubscribe) {
      unsubscribe();
    }
  });

  function filterAndSearchUsers(users: User[], filter: string, search: string): User[] {
    let filtered = userService.filterUsers(users, filter as any);
    
    if (search.trim()) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(user => 
        user.email.toLowerCase().includes(searchLower) ||
        `${user.firstName} ${user.lastName}`.toLowerCase().includes(searchLower) ||
        user.role.toLowerCase().includes(searchLower)
      );
    }
    
    return filtered;
  }

  function toggleUserSelection(userId: string) {
    if (selectedUserIds.has(userId)) {
      selectedUserIds.delete(userId);
    } else {
      selectedUserIds.add(userId);
    }
    selectedUserIds = selectedUserIds; // Trigger reactivity
  }

  function toggleSelectAll() {
    if (allSelected) {
      selectedUserIds.clear();
    } else {
      filteredUsers.forEach(user => selectedUserIds.add(user.id));
    }
    selectedUserIds = selectedUserIds; // Trigger reactivity
  }

  function enterEditMode() {
    isEditMode = true;
    selectedUserIds.clear();
    selectedUserIds = selectedUserIds;
  }

  function exitEditMode() {
    isEditMode = false;
    selectedUserIds.clear();
    selectedUserIds = selectedUserIds;
  }

  // function initiateRoleChange(role: 'Super Admin' | 'Admin' | 'User') {
  function initiateRoleChange(role: 'Admin' | 'User') { // Removed Super Admin parameter
    if (selectedUserIds.size === 0) return;
    newRole = role;
    showRoleChangeConfirmation = true;
  }

  async function confirmRoleChange() {
    try {
      isProcessing = true;
      await userService.updateUserRoles(Array.from(selectedUserIds), newRole, currentUserId);
      
      // Refresh stats
      userStats = await userService.getUserStats();
      
      showRoleChangeConfirmation = false;
      selectedUserIds.clear();
      selectedUserIds = selectedUserIds;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update user roles');
    } finally {
      isProcessing = false;
    }
  }

  function initiateDelete() {
    if (selectedUserIds.size === 0) return;
    showDeleteConfirmation = true;
  }

  async function confirmDelete() {
    try {
      isProcessing = true;
      await userService.deleteUsers(Array.from(selectedUserIds), currentUserId);
      
      // Refresh stats
      userStats = await userService.getUserStats();
      
      showDeleteConfirmation = false;
      selectedUserIds.clear();
      selectedUserIds = selectedUserIds;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete users');
    } finally {
      isProcessing = false;
    }
  }

  function getSelectedUsersList(): string {
    return selectedUsers.map(user => `• ${user.email} (${user.role})`).join('\n');
  }

  function getRoleColor(role: string): string {
    switch (role) {
      // case 'Super Admin': return 'bg-red-100 text-red-800'; // Commented out
      case 'Admin': return 'bg-blue-100 text-blue-800';
      case 'User': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  function getStatusColor(isActive: boolean): string {
    return isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  }

  function formatDate(dateValue: any): string {
    if (!dateValue) return 'Unknown';
    
    try {
      // Handle Firestore Timestamp
      if (dateValue && typeof dateValue.toDate === 'function') {
        return dateValue.toDate().toLocaleDateString();
      }
      // Handle JavaScript Date
      if (dateValue instanceof Date) {
        return dateValue.toLocaleDateString();
      }
      // Handle string dates
      if (typeof dateValue === 'string') {
        return new Date(dateValue).toLocaleDateString();
      }
      // Handle milliseconds timestamp
      if (typeof dateValue === 'number') {
        return new Date(dateValue).toLocaleDateString();
      }
      
      return 'Unknown';
    } catch (error) {
      console.warn('Error formatting date:', dateValue, error);
      return 'Unknown';
    }
  }
</script>

<div class="UserManager">
  <!-- Header -->
  <div class="mb-4">
    <h1 class="text-3xl font-bold text-gray-900">User Management</h1>
    <p class="text-gray-600 mt-1">Manage users, roles, and access permissions</p>
  </div>

  <!-- Sticky Action Buttons -->
  <div class="sticky top-16 z-10 bg-gray-50 py-3 mb-6 flex items-center justify-start gap-3 border-b border-gray-200">
      {#if !isEditMode}
        <button
          class="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          on:click={enterEditMode}
        >
          <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          Edit Users
        </button>
      {:else}
        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-600">{selectedUserIds.size} selected</span>
          
          <!-- Role change buttons -->
          {#if canChangeRoles && selectedUserIds.size > 0}
            <div class="flex gap-1">
              <button
                class="px-3 py-1 text-xs font-medium rounded bg-gray-100 text-gray-800 hover:bg-gray-200 transition-colors"
                on:click={() => initiateRoleChange('User')}
                disabled={isProcessing}
              >
                → User
              </button>
              <button
                class="px-3 py-1 text-xs font-medium rounded bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
                on:click={() => initiateRoleChange('Admin')}
                disabled={isProcessing}
              >
                → Admin
              </button>
              <!-- Super Admin button commented out -->
              <!-- <button
                class="px-3 py-1 text-xs font-medium rounded bg-red-100 text-red-800 hover:bg-red-200 transition-colors"
                on:click={() => initiateRoleChange('Super Admin')}
                disabled={isProcessing}
              >
                → Super Admin
              </button> -->
            </div>
          {/if}
          
          <!-- Delete button -->
          {#if selectedUserIds.size > 0}
            <button
              class="px-3 py-1 text-xs font-medium rounded bg-red-100 text-red-800 hover:bg-red-200 transition-colors"
              on:click={initiateDelete}
              disabled={isProcessing}
            >
              Delete
            </button>
          {/if}
          
          <!-- Exit edit mode -->
          <button
            class="px-3 py-2 text-sm font-medium rounded border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 transition-colors"
            on:click={exitEditMode}
            disabled={isProcessing}
          >
            Done
          </button>
        </div>
      {/if}
      
      <button
        class="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
        on:click={() => showDustbin = true}
      >
        <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2.001 2.001 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
        Dustbin ({userStats.recentlyDeleted})
      </button>
  </div>

  <!-- User Statistics -->
  <div class="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
    <!-- Total Users -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
      class:border-blue-500={filter === 'all'}
      class:bg-blue-50={filter === 'all'}
      class:border-gray-200={filter !== 'all'}
      on:click={() => filter = 'all'}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-blue-600 transition-colors">Total Users</p>
          <p class="text-2xl font-bold text-gray-900 group-hover:text-blue-700 transition-colors">{userStats.totalUsers}</p>
        </div>
        <div class="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center group-hover:bg-blue-100 transition-colors">
          <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        </div>
      </div>
      {#if filter === 'all'}
        <div class="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Super Admins Card Commented Out -->
    <!-- <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
      class:border-red-500={filter === 'super-admin'}
      class:bg-red-50={filter === 'super-admin'}
      class:border-gray-200={filter !== 'super-admin'}
      on:click={() => filter = 'super-admin'}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-red-600 transition-colors">Super Admins</p>
          <p class="text-2xl font-bold text-gray-900 group-hover:text-red-700 transition-colors">{userStats.superAdmins}</p>
        </div>
        <div class="w-8 h-8 bg-red-50 rounded-lg flex items-center justify-center group-hover:bg-red-100 transition-colors">
          <svg class="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        </div>
      </div>
      {#if filter === 'super-admin'}
        <div class="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button> -->

    <!-- Admins -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
      class:border-blue-500={filter === 'admin'}
      class:bg-blue-50={filter === 'admin'}
      class:border-gray-200={filter !== 'admin'}
      on:click={() => filter = 'admin'}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-blue-600 transition-colors">Admins</p>
          <p class="text-2xl font-bold text-gray-900 group-hover:text-blue-700 transition-colors">{userStats.admins}</p>
        </div>
        <div class="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center group-hover:bg-blue-100 transition-colors">
          <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>
      </div>
      {#if filter === 'admin'}
        <div class="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Regular Users -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
      class:border-gray-500={filter === 'user'}
      class:bg-gray-50={filter === 'user'}
      class:border-gray-200={filter !== 'user'}
      on:click={() => filter = 'user'}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-gray-700 transition-colors">Users</p>
          <p class="text-2xl font-bold text-gray-900 group-hover:text-gray-800 transition-colors">{userStats.regularUsers}</p>
        </div>
        <div class="w-8 h-8 bg-gray-50 rounded-lg flex items-center justify-center group-hover:bg-gray-100 transition-colors">
          <svg class="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
      </div>
      {#if filter === 'user'}
        <div class="absolute -top-1 -right-1 w-5 h-5 bg-gray-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Active Users -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
      class:border-green-500={filter === 'active'}
      class:bg-green-50={filter === 'active'}
      class:border-gray-200={filter !== 'active'}
      on:click={() => filter = 'active'}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-green-600 transition-colors">Active</p>
          <p class="text-2xl font-bold text-gray-900 group-hover:text-green-700 transition-colors">{userStats.activeUsers}</p>
        </div>
        <div class="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center group-hover:bg-green-100 transition-colors">
          <div class="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
        </div>
      </div>
      {#if filter === 'active'}
        <div class="absolute -top-1 -right-1 w-5 h-5 bg-green-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>

    <!-- Inactive Users -->
    <button 
      type="button"
      class="group relative bg-white rounded-xl shadow-sm border-2 p-4 hover:shadow-lg hover:scale-105 transition-all duration-200 cursor-pointer text-left"
      class:border-red-500={filter === 'inactive'}
      class:bg-red-50={filter === 'inactive'}
      class:border-gray-200={filter !== 'inactive'}
      on:click={() => filter = 'inactive'}
    >
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-gray-600 group-hover:text-red-600 transition-colors">Inactive</p>
          <p class="text-2xl font-bold text-gray-900 group-hover:text-red-700 transition-colors">{userStats.totalUsers - userStats.activeUsers}</p>
        </div>
        <div class="w-8 h-8 bg-red-50 rounded-lg flex items-center justify-center group-hover:bg-red-100 transition-colors">
          <div class="w-3 h-3 bg-red-500 rounded-full"></div>
        </div>
      </div>
      {#if filter === 'inactive'}
        <div class="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
          <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
          </svg>
        </div>
      {/if}
    </button>
  </div>

  <!-- Search Bar -->
  <div class="mb-6">
    <div class="relative">
      <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>
      <input
        type="text"
        bind:value={searchTerm}
        placeholder="Search users by email, name, or role..."
        class="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 text-gray-900 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
      />
    </div>
  </div>

  <!-- Filter Display -->
  <div class="mb-6 flex items-center justify-between">
    <div class="flex items-center gap-3">
      <h3 class="text-lg font-semibold text-gray-900">
        {#if filter === 'all'}All Users
        <!-- {:else if filter === 'super-admin'}Super Admins --> <!-- Commented out -->
        {:else if filter === 'admin'}Admins  
        {:else if filter === 'user'}Regular Users
        {:else if filter === 'active'}Active Users
        {:else if filter === 'inactive'}Inactive Users
        {/if}
      </h3>
      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
        {filteredUsers.length} {filteredUsers.length === 1 ? 'user' : 'users'}
      </span>
    </div>
  </div>

  <!-- Users List -->
  {#if loading}
    <div class="flex justify-center py-8">
      <LoadingSpinner size="md" />
    </div>
  {:else if filteredUsers.length === 0}
    <div class="bg-white rounded-xl shadow-sm p-8 text-center border border-gray-100">
      <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
      <h3 class="mt-2 text-lg font-medium text-gray-900">No users found</h3>
      <p class="mt-1 text-sm text-gray-500">
        {#if searchTerm}
          Try adjusting your search terms or filters.
        {:else}
          No users match the current filter.
        {/if}
      </p>
    </div>
  {:else}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <!-- Table Header -->
      <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
        <div class="flex items-center">
          {#if isEditMode}
            <div class="flex items-center mr-4">
              <input
                type="checkbox"
                checked={allSelected}
                on:change={toggleSelectAll}
                class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
            </div>
          {/if}
          <div class="grid grid-cols-12 gap-4 flex-1 text-xs font-medium text-gray-500 uppercase tracking-wider">
            <div class="col-span-4">User</div>
            <div class="col-span-2">Role</div>
            <div class="col-span-2">Status</div>
            <div class="col-span-2">Created</div>
            <div class="col-span-2">Last Login</div>
          </div>
        </div>
      </div>

      <!-- Table Body -->
      <div class="divide-y divide-gray-200">
        {#each filteredUsers as user (user.id)}
          <div class="px-6 py-4 hover:bg-gray-50 transition-colors">
            <div class="flex items-center">
              {#if isEditMode}
                <div class="flex items-center mr-4">
                  <input
                    type="checkbox"
                    checked={selectedUserIds.has(user.id)}
                    on:change={() => toggleUserSelection(user.id)}
                    class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </div>
              {/if}
              <div class="grid grid-cols-12 gap-4 flex-1">
                <!-- User Info -->
                <div class="col-span-4">
                  <div class="flex items-center">
                    <div class="flex-shrink-0 h-10 w-10">
                      <div class="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                        <span class="text-sm font-medium text-blue-800">
                          {user.firstName ? user.firstName.charAt(0).toUpperCase() : user.email.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    </div>
                    <div class="ml-4">
                      <div class="text-sm font-medium text-gray-900">
                        {user.firstName && user.lastName ? `${user.firstName} ${user.lastName}` : 'No name'}
                      </div>
                      <div class="text-sm text-gray-500">{user.email}</div>
                    </div>
                  </div>
                </div>

                <!-- Role -->
                <div class="col-span-2">
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium {getRoleColor(user.role)}">
                    {user.role}
                  </span>
                </div>

                <!-- Status -->
                <div class="col-span-2">
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium {getStatusColor(user.isActive !== false)}">
                    {user.isActive !== false ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <!-- Created Date -->
                <div class="col-span-2">
                  <div class="text-sm text-gray-900">
                    {formatDate(user.createdAt)}
                  </div>
                </div>

                <!-- Last Login -->
                <div class="col-span-2">
                  <div class="text-sm text-gray-900">
                    {user.lastLogin ? formatDate(user.lastLogin) : 'Never'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

<!-- Role Change Confirmation Dialog -->
<ConfirmationDialog
  bind:isOpen={showRoleChangeConfirmation}
  title="Change User Roles"
  message="You are about to change the role of the following users to <strong>{newRole}</strong>:<br><br><pre class='text-left text-xs bg-gray-100 p-2 rounded mt-2'>{getSelectedUsersList()}</pre><br>This action will immediately affect their access permissions."
  confirmText="CHANGE ROLES"
  confirmButtonText="Change Roles"
  variant="warning"
  on:confirm={confirmRoleChange}
  on:cancel={() => showRoleChangeConfirmation = false}
/>

<!-- Delete Confirmation Dialog -->
<ConfirmationDialog
  bind:isOpen={showDeleteConfirmation}
  title="Delete Users"
  message="You are about to delete the following users:<br><br><pre class='text-left text-xs bg-gray-100 p-2 rounded mt-2'>{getSelectedUsersList()}</pre><br><strong>This will move them to the dustbin for 7 days before permanent deletion.</strong>"
  confirmText="DELETE USERS"
  confirmButtonText="Delete Users"
  variant="danger"
  on:confirm={confirmDelete}
  on:cancel={() => showDeleteConfirmation = false}
/>

<!-- Dustbin Manager -->
<DustbinManager bind:isOpen={showDustbin} />