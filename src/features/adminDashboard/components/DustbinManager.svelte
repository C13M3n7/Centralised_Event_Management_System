<!-- src/features/adminDashboard/components/DustbinManager.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { userService, type DeletedUser } from '../services/userService';
  import ConfirmationDialog from './ConfirmationDialog.svelte';
  import LoadingSpinner from '$features/shared/components/LoadingSpinner.svelte';

  export let isOpen = false;

  let deletedUsers: DeletedUser[] = [];
  let loading = true;
  let selectedUserIds: Set<string> = new Set();
  let showRestoreConfirmation = false;
  let showPermanentDeleteConfirmation = false;
  let isProcessing = false;

  $: selectedUsers = deletedUsers.filter(user => selectedUserIds.has(user.id));
  $: allSelected = deletedUsers.length > 0 && deletedUsers.every(user => selectedUserIds.has(user.id));

  onMount(async () => {
    if (isOpen) {
      await loadDeletedUsers();
    }
  });

  $: if (isOpen) {
    loadDeletedUsers();
  }

  async function loadDeletedUsers() {
    try {
      loading = true;
      deletedUsers = await userService.getDeletedUsers();
    } catch (error) {
      console.error('Error loading deleted users:', error);
      toast.error('Failed to load deleted users');
    } finally {
      loading = false;
    }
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
      deletedUsers.forEach(user => selectedUserIds.add(user.id));
    }
    selectedUserIds = selectedUserIds; // Trigger reactivity
  }

  function initiateRestore() {
    if (selectedUserIds.size === 0) return;
    showRestoreConfirmation = true;
  }

  async function confirmRestore() {
    try {
      isProcessing = true;
      
      for (const userId of selectedUserIds) {
        await userService.restoreUser(userId);
      }
      
      selectedUserIds.clear();
      selectedUserIds = selectedUserIds;
      showRestoreConfirmation = false;
      
      // Reload deleted users
      await loadDeletedUsers();
      
      toast.success(`Successfully restored ${selectedUserIds.size} user(s)`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to restore users');
    } finally {
      isProcessing = false;
    }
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

  function formatTime(dateValue: any): string {
    if (!dateValue) return '';
    
    try {
      // Handle Firestore Timestamp
      if (dateValue && typeof dateValue.toDate === 'function') {
        return dateValue.toDate().toLocaleTimeString();
      }
      // Handle JavaScript Date
      if (dateValue instanceof Date) {
        return dateValue.toLocaleTimeString();
      }
      // Handle string dates
      if (typeof dateValue === 'string') {
        return new Date(dateValue).toLocaleTimeString();
      }
      // Handle milliseconds timestamp
      if (typeof dateValue === 'number') {
        return new Date(dateValue).toLocaleTimeString();
      }
      
      return '';
    } catch (error) {
      console.warn('Error formatting time:', dateValue, error);
      return '';
    }
  }

  function getDaysRemaining(deletedAt: any): number {
    try {
      let deletedDate: Date;
      
      // Handle Firestore Timestamp
      if (deletedAt && typeof deletedAt.toDate === 'function') {
        deletedDate = deletedAt.toDate();
      } 
      // Handle JavaScript Date
      else if (deletedAt instanceof Date) {
        deletedDate = deletedAt;
      }
      // Handle string dates
      else if (typeof deletedAt === 'string') {
        deletedDate = new Date(deletedAt);
      }
      // Handle milliseconds timestamp
      else if (typeof deletedAt === 'number') {
        deletedDate = new Date(deletedAt);
      }
      else {
        return 0;
      }
      
      const now = new Date();
      const sevenDaysFromDeletion = new Date(deletedDate.getTime() + (7 * 24 * 60 * 60 * 1000));
      const diffTime = sevenDaysFromDeletion.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return Math.max(0, diffDays);
    } catch (error) {
      console.warn('Error calculating days remaining:', deletedAt, error);
      return 0;
    }
  }

  function getSelectedUsersList(): string {
    return selectedUsers.map(user => 
      `• ${user.email} (${user.role}) - Deleted ${formatDate(user.deletedAt)}`
    ).join('\n');
  }

  function getRoleColor(role: string): string {
    switch (role) {
      case 'Super Admin': return 'bg-red-100 text-red-800';
      case 'Admin': return 'bg-blue-100 text-blue-800';
      case 'User': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  function close() {
    isOpen = false;
    selectedUserIds.clear();
    selectedUserIds = selectedUserIds;
  }
</script>

{#if isOpen}
  <div class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
    <div class="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden">
      <!-- Header -->
      <div class="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h3 class="text-lg font-semibold text-gray-900">Recently Deleted Users</h3>
          <p class="text-sm text-gray-600 mt-1">
            Users deleted within the last 7 days. They will be permanently deleted automatically.
          </p>
        </div>
        <div class="flex items-center gap-3">
          {#if selectedUserIds.size > 0}
            <button
              class="px-3 py-1 text-sm font-medium rounded bg-green-100 text-green-800 hover:bg-green-200 transition-colors"
              on:click={initiateRestore}
              disabled={isProcessing}
            >
              Restore ({selectedUserIds.size})
            </button>
          {/if}
          <button
            class="text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-100 transition-colors"
            on:click={close}
            aria-label="Close dialog"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Content -->
      <div class="p-6 overflow-y-auto max-h-[70vh]">
        {#if loading}
          <div class="flex justify-center py-8">
            <LoadingSpinner size="md" />
          </div>
        {:else if deletedUsers.length === 0}
          <div class="text-center py-12">
            <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2.001 2.001 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            <h3 class="mt-2 text-lg font-medium text-gray-900">No deleted users</h3>
            <p class="mt-1 text-sm text-gray-500">
              No users have been deleted recently.
            </p>
          </div>
        {:else}
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <!-- Table Header -->
            <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
              <div class="flex items-center">
                <div class="flex items-center mr-4">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    on:change={toggleSelectAll}
                    class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </div>
                <div class="grid grid-cols-12 gap-4 flex-1 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <div class="col-span-3">User</div>
                  <div class="col-span-2">Role</div>
                  <div class="col-span-2">Deleted Date</div>
                  <div class="col-span-2">Deleted By</div>
                  <div class="col-span-2">Days Left</div>
                  <div class="col-span-1">Action</div>
                </div>
              </div>
            </div>

            <!-- Table Body -->
            <div class="divide-y divide-gray-200">
              {#each deletedUsers as user (user.id)}
                <div class="px-6 py-4 hover:bg-gray-50 transition-colors">
                  <div class="flex items-center">
                    <div class="flex items-center mr-4">
                      <input
                        type="checkbox"
                        checked={selectedUserIds.has(user.id)}
                        on:change={() => toggleUserSelection(user.id)}
                        class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                    </div>
                    <div class="grid grid-cols-12 gap-4 flex-1">
                      <!-- User Info -->
                      <div class="col-span-3">
                        <div class="flex items-center">
                          <div class="flex-shrink-0 h-10 w-10">
                            <div class="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center">
                              <span class="text-sm font-medium text-gray-600">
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

                      <!-- Deleted Date -->
                      <div class="col-span-2">
                        <div class="text-sm text-gray-900">
                          {formatDate(user.deletedAt)}
                        </div>
                        <div class="text-xs text-gray-500">
                          {formatTime(user.deletedAt)}
                        </div>
                      </div>

                      <!-- Deleted By -->
                      <div class="col-span-2">
                        <div class="text-sm text-gray-900">
                          {user.deletedBy || 'System'}
                        </div>
                        {#if user.deleteReason}
                          <div class="text-xs text-gray-500 truncate" title={user.deleteReason}>
                            {user.deleteReason}
                          </div>
                        {/if}
                      </div>

                      <!-- Days Left -->
                      <div class="col-span-2">
                        {#if user.deletedAt}
                          {@const daysLeft = getDaysRemaining(user.deletedAt)}
                          <div class="text-sm font-medium" class:text-red-600={daysLeft <= 2} class:text-orange-600={daysLeft <= 5 && daysLeft > 2} class:text-gray-900={daysLeft > 5}>
                            {daysLeft} day{daysLeft === 1 ? '' : 's'}
                          </div>
                          <div class="text-xs text-gray-500">
                            until permanent deletion
                          </div>
                        {:else}
                          <div class="text-sm text-gray-500">Unknown</div>
                        {/if}
                      </div>

                      <!-- Quick Action -->
                      <div class="col-span-1">
                        <button
                          class="text-blue-600 hover:text-blue-800 text-sm font-medium"
                          on:click={() => {
                            selectedUserIds.clear();
                            selectedUserIds.add(user.id);
                            selectedUserIds = selectedUserIds;
                            initiateRestore();
                          }}
                          disabled={isProcessing}
                        >
                          Restore
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Restore Confirmation Dialog -->
<ConfirmationDialog
  bind:isOpen={showRestoreConfirmation}
  title="Restore Users"
  message="You are about to restore the following users:<br><br><pre class='text-left text-xs bg-gray-100 p-2 rounded mt-2'>{getSelectedUsersList()}</pre><br>They will be moved back to the active users list and regain their access."
  confirmText="RESTORE USERS"
  confirmButtonText="Restore Users"
  variant="info"
  on:confirm={confirmRestore}
  on:cancel={() => showRestoreConfirmation = false}
/>