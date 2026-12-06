<!-- src/features/adminDashboard/components/VendorFlowInfoModal.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  
  const dispatch = createEventDispatcher();
  
  export let isOpen = false;
  
  // These variables are only used in HTML comments/documentation, not in actual template expressions
  let eventId: string;
  let vendorId: string;
  let userId: string;
  let appId: string;
  
  function closeModal() {
    isOpen = false;
    dispatch('close');
  }
</script>

{#if isOpen}
  <!-- Modal Backdrop -->
  <div class="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center p-4">
    <!-- Modal Content -->
    <div class="relative bg-white rounded-xl shadow-2xl max-w-4xl w-full mx-auto">
      <!-- Header -->
      <div class="flex items-start justify-between p-6 border-b border-gray-200 rounded-t-xl">
        <div class="flex items-center space-x-3">
          <div class="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
            <svg class="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <div>
            <h3 class="text-xl font-semibold text-gray-900">Vendor Management Flow Guide</h3>
            <p class="text-sm text-gray-500 mt-1">Understanding vendor lifecycle and admin actions</p>
          </div>
        </div>
        <button
          on:click={closeModal}
          class="text-gray-400 hover:text-gray-500 focus:outline-none focus:text-gray-500 transition ease-in-out duration-150"
          aria-label="Close modal"
        >
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      
      <!-- Body -->
      <div class="p-6 max-h-96 overflow-y-auto">
        <div class="space-y-6">
          <!-- Vendor Lifecycle Overview -->
          <div class="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <h4 class="text-lg font-semibold text-blue-900 mb-3">📋 Vendor Lifecycle Overview</h4>
            <div class="space-y-3">
              <div class="flex items-center space-x-3">
                <span class="w-8 h-8 bg-yellow-100 text-yellow-800 rounded-full flex items-center justify-center text-sm font-medium">1</span>
                <div>
                  <p class="font-medium text-gray-900">User Registers</p>
                  <p class="text-sm text-gray-600">User creates account with role: <code class="bg-gray-100 px-2 py-1 rounded">vendor-applicant</code></p>
                </div>
              </div>
              
              <div class="flex items-center space-x-3">
                <span class="w-8 h-8 bg-orange-100 text-orange-800 rounded-full flex items-center justify-center text-sm font-medium">2</span>
                <div>
                  <p class="font-medium text-gray-900">Submits Application</p>
                  <p class="text-sm text-gray-600">Applies for specific events, status: <code class="bg-yellow-100 px-2 py-1 rounded">pending</code></p>
                </div>
              </div>
              
              <div class="flex items-center space-x-3">
                <span class="w-8 h-8 bg-green-100 text-green-800 rounded-full flex items-center justify-center text-sm font-medium">3</span>
                <div>
                  <p class="font-medium text-gray-900">Admin Reviews</p>
                  <p class="text-sm text-gray-600">Admin can approve, reject, or suspend applications</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Admin Actions -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <!-- Approve Action -->
            <div class="bg-green-50 rounded-lg p-4 border border-green-200">
              <div class="flex items-center space-x-2 mb-3">
                <span class="text-green-600">✅</span>
                <h5 class="font-semibold text-green-900">Approve</h5>
              </div>
              <ul class="text-sm text-green-800 space-y-1">
                <li>• User role becomes <code class="bg-green-100 px-1 rounded">vendor</code></li>
                <li>• Creates vendor profile</li>
                <li>• Gains access to vendor dashboard</li>
                <li>• Can manage products/services</li>
                <li>• Receives welcome email</li>
              </ul>
            </div>

            <!-- Reject Action -->
            <div class="bg-red-50 rounded-lg p-4 border border-red-200">
              <div class="flex items-center space-x-2 mb-3">
                <span class="text-red-600">❌</span>
                <h5 class="font-semibold text-red-900">Reject</h5>
              </div>
              <ul class="text-sm text-red-800 space-y-1">
                <li>• User role stays <code class="bg-red-100 px-1 rounded">vendor-applicant</code></li>
                <li>• Can apply to other events</li>
                <li>• Can reapply to same event later</li>
                <li>• Receives feedback email</li>
                <li>• No vendor privileges granted</li>
              </ul>
            </div>

            <!-- Suspend Action -->
            <div class="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
              <div class="flex items-center space-x-2 mb-3">
                <span class="text-yellow-600">🚫</span>
                <h5 class="font-semibold text-yellow-900">Suspend</h5>
              </div>
              <ul class="text-sm text-yellow-800 space-y-1">
                <li>• Role reverted to <code class="bg-yellow-100 px-1 rounded">vendor-applicant</code></li>
                <li>• Loses vendor dashboard access</li>
                <li>• Event vendor status becomes <code class="bg-yellow-100 px-1 rounded">inactive</code></li>
                <li>• Can apply to other events</li>
                <li>• Profile marked as suspended</li>
                <li>• Receives suspension notice</li>
              </ul>
            </div>
          </div>

          <!-- Important Notes -->
          <div class="bg-amber-50 rounded-lg p-4 border border-amber-200">
            <h4 class="text-lg font-semibold text-amber-900 mb-3">⚠️ Important Notes</h4>
            <div class="space-y-2 text-sm text-amber-800">
              <p><strong>Application Status Management:</strong> Rejected or suspended vendors can be reinstated by admins using the "Reinstate" button in the Rejected/Suspended tab. This automatically restores their vendor access and reactivates their profile.</p>
              
              <p><strong>Role Management:</strong> User roles are automatically managed based on their application status across all events.</p>
              
              <p><strong>Event Vendor Documents:</strong> When suspended, vendor documents in <code>events/&#123;eventId&#125;/vendors/&#123;vendorId&#125;</code> are marked as <code>inactive</code> (not deleted) to preserve audit trail and allow potential reactivation.</p>
              
              <p><strong>Multiple Events:</strong> Users can apply to multiple events. Suspending from one event may affect their overall vendor status if they have no other approved applications.</p>
              
              <p><strong>Email Notifications:</strong> Always send emails when changing status to keep users informed about their application status and next steps.</p>
              
              <p><strong>Vendor Reinstatement:</strong> Suspended or rejected vendors can be reinstated by admins. This process automatically restores their vendor role, reactivates their profile, and updates event vendor documents without creating duplicates.</p>
            </div>
          </div>

          <!-- Vendor Reinstatement Process -->
          <div class="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <h4 class="text-lg font-semibold text-blue-900 mb-3">🔄 Vendor Reinstatement Process</h4>
            <div class="space-y-2 text-sm text-blue-800">
              <p><strong>When to Use:</strong> For suspended vendors who should regain access, or to reverse an incorrect rejection.</p>
              <p><strong>How to Reinstate:</strong> Go to "Rejected/Suspended" tab → Find the vendor → Click "✅ Reinstate" button</p>
              <p><strong>What Happens:</strong></p>
              <ul class="list-disc list-inside ml-4 space-y-1">
                <li>User role changes from "vendor-applicant" back to "vendor"</li>
                <li>Top-level vendor profile status changes to "active"</li>
                <li>Event vendor documents are reactivated (existing ones updated, no duplicates)</li>
                <li>Application status changes to "approved"</li>
                <li>All changes are tracked with reinstatement timestamps and admin info</li>
              </ul>
              <p><strong>Email Option:</strong> Choose whether to send a reinstatement notification email to the vendor.</p>
            </div>
          </div>

          <!-- User Experience Flow -->
          <div class="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h4 class="text-lg font-semibold text-gray-900 mb-3">👥 User Experience After Actions</h4>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h6 class="font-medium text-gray-900 mb-2">When Approved:</h6>
                <ul class="text-sm text-gray-700 space-y-1">
                  <li>• Redirected to vendor dashboard</li>
                  <li>• Can set up products/services</li>
                  <li>• Receives setup instructions</li>
                  <li>• Can manage orders</li>
                </ul>
              </div>
              
              <div>
                <h6 class="font-medium text-gray-900 mb-2">When Rejected/Suspended:</h6>
                <ul class="text-sm text-gray-700 space-y-1">
                  <li>• Redirected to application page</li>
                  <li>• Can see application history</li>
                  <li>• Can apply to other events</li>
                  <li>• Receives clear feedback</li>
                </ul>
              </div>
            </div>
          </div>

          <!-- Technical Details -->
          <div class="bg-slate-50 rounded-lg p-4 border border-slate-200">
            <h4 class="text-lg font-semibold text-slate-900 mb-3">🔧 Technical Implementation Details</h4>
            <div class="space-y-3">
              <div>
                <h6 class="font-medium text-slate-900 mb-2">Database Structure Changes:</h6>
                <div class="bg-slate-100 p-3 rounded text-xs font-mono text-slate-800">
                  <div class="mb-2"><strong>When Approved:</strong></div>
                  <div>• <code>users/&#123;userId&#125;.role</code> → "vendor"</div>
                  <div>• <code>vendors/&#123;userId&#125;</code> → Created/Updated</div>
                  <div>• <code>events/&#123;eventId&#125;/vendors/&#123;vendorId&#125;.status</code> → "active"</div>
                  
                  <div class="mt-3 mb-2"><strong>When Suspended:</strong></div>
                  <div>• <code>users/&#123;userId&#125;.role</code> → "vendor-applicant"</div>
                  <div>• <code>users/&#123;userId&#125;.vendorStatus</code> → "suspended"</div>
                  <div>• <code>vendors/&#123;userId&#125;.status</code> → "suspended"</div>
                  <div>• <code>events/&#123;eventId&#125;/vendors/&#123;vendorId&#125;.status</code> → "inactive"</div>
                  
                  <div class="mt-3 mb-2"><strong>When Rejected:</strong></div>
                  <div>• <code>users/&#123;userId&#125;.role</code> → "vendor-applicant" (if no other approved apps)</div>
                  <div>• <code>vendorApplications/&#123;appId&#125;.status</code> → "rejected"</div>
                  <div>• Event vendor documents remain unchanged</div>
                  
                  <div class="mt-3 mb-2"><strong>When Reinstated:</strong></div>
                  <div>• <code>users/&#123;userId&#125;.role</code> → "vendor"</div>
                  <div>• <code>users/&#123;userId&#125;.vendorStatus</code> → "active"</div>
                  <div>• <code>users/&#123;userId&#125;.reinstatedAt</code> → timestamp</div>
                  <div>• <code>vendors/&#123;userId&#125;.status</code> → "active"</div>
                  <div>• <code>events/&#123;eventId&#125;/vendors/&#123;vendorId&#125;.status</code> → "active"</div>
                  <div>• <code>vendorApplications/&#123;appId&#125;.status</code> → "approved"</div>
                </div>
              </div>

              <div>
                <h6 class="font-medium text-slate-900 mb-2">Status Values:</h6>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <p class="text-sm font-medium text-slate-700">Application Status:</p>
                    <ul class="text-xs text-slate-600 mt-1">
                      <li>• <code>pending</code> - Awaiting review</li>
                      <li>• <code>approved</code> - Accepted</li>
                      <li>• <code>rejected</code> - Declined</li>
                      <li>• <code>suspended</code> - Revoked</li>
                    </ul>
                  </div>
                  <div>
                    <p class="text-sm font-medium text-slate-700">Event Vendor Status:</p>
                    <ul class="text-xs text-slate-600 mt-1">
                      <li>• <code>active</code> - Can operate</li>
                      <li>• <code>inactive</code> - Suspended</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <!-- Footer -->
      <div class="flex items-center justify-end px-6 py-4 bg-gray-50 border-t border-gray-200 rounded-b-xl">
        <button
          on:click={closeModal}
          class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
        >
          Got it!
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  code {
    font-family: 'Courier New', monospace;
    font-size: 0.85em;
  }
</style>