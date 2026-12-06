<!-- src/routes/vendor-application/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { auth, db } from '$lib/firebase';
  import { goto } from '$app/navigation';
  import { doc, getDoc, collection, query, where, getDocs, onSnapshot, orderBy } from 'firebase/firestore';
  import VendorRegistrationFlow from '$features/vendor-auth/components/VendorRegistrationFlow.svelte';
  import { toast } from 'svelte-sonner';

  let user: any = null;
  let userData: any = null;
  let allApplications: any[] = [];
  let pendingApplications: any[] = [];
  let approvedApplications: any[] = [];
  let rejectedApplications: any[] = [];
  let eventsData: Record<string, any> = {};
  let isLoading = true;
  let showApplicationInterface = false;
  let authChecked = false;
  let applicationsListener: (() => void) | null = null;
  let userRoleListener: (() => void) | null = null;
  let applyingForEvent = false;
  let expandedApplications: Set<string> = new Set(); // Track which applications have expanded details

  onMount(() => {
    // Ensure page starts at top for consistent header appearance
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    
    const unsubscribe = auth.onAuthStateChanged(async (u) => {
      user = u;
      authChecked = true;
      
      if (!u) {
        // Not logged in, redirect to login
        goto('/auth/login');
        return;
      }

      try {
        // Get user data
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        if (!userDoc.exists()) {
          toast.error('User data not found');
          goto('/auth/login');
          return;
        }

        userData = userDoc.data();
        
        // Check if user is vendor-applicant
        if (userData.role !== 'vendor-applicant') {
          if (userData.role === 'vendor') {
            // Redirect vendors to their dashboard
            goto('/vendor-dashboard/' + u.uid);
            return;
          } else {
            // Other roles go to their respective dashboards
            goto('/user-dashboard/' + u.uid);
            return;
          }
        }

        // Check for existing applications and start real-time listener
        await setupApplicationsListener();
        
        // Start monitoring user role changes
        setupUserRoleListener();
        
      } catch (error) {
        console.error('Error loading user data:', error);
        toast.error('Failed to load user information');
      } finally {
        isLoading = false;
      }
    });

    return () => {
      unsubscribe();
      if (applicationsListener) {
        applicationsListener();
      }
      if (userRoleListener) {
        userRoleListener();
      }
    };
  });

  async function setupApplicationsListener() {
    try {
      // Set up real-time listener for all applications by this user
      const applicationsQuery = query(
        collection(db, 'vendorApplications'),
        where('userId', '==', user.uid),
        orderBy('submittedAt', 'desc')
      );
      
      applicationsListener = onSnapshot(applicationsQuery, async (snapshot) => {
        allApplications = snapshot.docs.map(docSnapshot => ({
          id: docSnapshot.id,
          ...docSnapshot.data()
        }));

        // Categorize applications by status
        pendingApplications = allApplications.filter(app => app.status === 'pending');
        approvedApplications = allApplications.filter(app => app.status === 'approved');
        rejectedApplications = allApplications.filter(app => app.status === 'rejected');

        console.log('Applications updated:', { 
          total: allApplications.length,
          pending: pendingApplications.length, 
          approved: approvedApplications.length,
          rejected: rejectedApplications.length
        });

        // Load event details for all applications
        await loadEventDetails();

        // Check if user should be notified about approvals
        if (approvedApplications.length > 0) {
          // Show approval notification
          setTimeout(() => {
            checkForApprovals();
          }, 1000);
        }

        // Don't automatically open the modal - let the user decide when to apply
      }, (error) => {
        console.error('Error listening to applications:', error);
        // If there's a permission error, try to load applications manually
        if (error.code === 'permission-denied') {
          console.log('Permission denied for real-time listener, trying manual fetch...');
          loadApplicationsManually();
        }
      });
      
    } catch (error) {
      console.error('Error setting up applications listener:', error);
      // Fallback to manual loading
      await loadApplicationsManually();
    }
  }

  async function loadApplicationsManually() {
    try {
      const applicationsQuery = query(
        collection(db, 'vendorApplications'),
        where('userId', '==', user.uid),
        orderBy('submittedAt', 'desc')
      );
      
      const snapshot = await getDocs(applicationsQuery);
      allApplications = snapshot.docs.map(docSnapshot => ({
        id: docSnapshot.id,
        ...docSnapshot.data()
      }));

      // Categorize applications by status
      pendingApplications = allApplications.filter(app => app.status === 'pending');
      approvedApplications = allApplications.filter(app => app.status === 'approved');
      rejectedApplications = allApplications.filter(app => app.status === 'rejected');

      console.log('Applications loaded manually:', { 
        total: allApplications.length,
        pending: pendingApplications.length, 
        approved: approvedApplications.length,
        rejected: rejectedApplications.length
      });

      // Load event details
      await loadEventDetails();

      // Don't automatically show application interface - let user click the button
      
    } catch (error) {
      console.error('Error loading applications manually:', error);
      toast.error('Failed to load applications. Please refresh the page.');
    }
  }

  async function loadEventDetails() {
    try {
      // Get unique event IDs from all applications
      const eventIds = [...new Set(allApplications.map(app => app.eventId))];
      
      // Load event details for each unique event ID
      for (const eventId of eventIds) {
        if (!eventsData[eventId]) {
          const eventDoc = await getDoc(doc(db, 'events', eventId));
          if (eventDoc.exists()) {
            eventsData[eventId] = eventDoc.data();
          }
        }
      }
      
      // Trigger reactivity
      eventsData = { ...eventsData };
    } catch (error) {
      console.error('Error loading event details:', error);
    }
  }

  function checkForApprovals() {
    if (approvedApplications.length > 0) {
      // Show toast notification for approved applications
      approvedApplications.forEach(app => {
        const eventName = eventsData[app.eventId]?.name || `Event ${app.eventId}`;
        toast.success(`🎉 Your application for "${eventName}" has been approved!`, {
          duration: 8000
        });
      });
    }
  }

  async function handleClose() {
    // Close the modal
    showApplicationInterface = false;
    
    // Reload applications to ensure they're up to date
    console.log('🔄 Reloading applications after modal close...');
    await new Promise(resolve => setTimeout(resolve, 500));
    await loadApplicationsManually();
    
    console.log('✅ Modal closed, applications count:', allApplications.length);
  }

  async function handleSubmitted(event: CustomEvent) {
    console.log('🎉 Application submitted event received:', event.detail);
    
    const { eventId, applicationId } = event.detail;
    
    // Immediately add a placeholder application to show in the UI
    // This avoids waiting for Firestore and prevents the empty state
    const placeholderApp = {
      id: applicationId || 'temp-' + Date.now(),
      eventId: eventId,
      userId: user?.uid,
      status: 'pending',
      submittedAt: new Date(),
      vendorData: {} // Will be populated when we reload from Firestore
    };
    
    // Add to applications list immediately
    allApplications = [placeholderApp, ...allApplications];
    pendingApplications = [placeholderApp, ...pendingApplications];
    
    console.log('✅ Placeholder application added to local state');
    
    // Load the full application data from Firestore in the background
    setTimeout(async () => {
      await loadApplicationsManually();
      console.log('✅ Applications reloaded from Firestore');
    }, 2000);
  }

  function proceedToNewApplication() {
    applyingForEvent = true;
    setTimeout(() => {
      showApplicationInterface = true;
      applyingForEvent = false;
    }, 800);
  }

  function toggleApplicationDetails(applicationId: string) {
    if (expandedApplications.has(applicationId)) {
      expandedApplications.delete(applicationId);
    } else {
      expandedApplications.add(applicationId);
    }
    expandedApplications = expandedApplications; // Trigger reactivity
  }

  function handleLogoutAndReenter() {
    // Redirect to logout API to clear session
    window.location.href = '/api/auth/logout';
  }

  function handleAccessVendorDashboard() {
    // Try to access vendor dashboard directly first
    if (user && user.uid) {
      // Check if user's role has been updated to vendor
      checkUserRoleAndRedirect();
    }
  }

  async function checkUserRoleAndRedirect() {
    try {
      console.log('🔍 Checking user role for vendor dashboard access...');
      
      // Re-fetch user data to check for role updates
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const freshUserData = userDoc.data();
        
        if (freshUserData.role === 'vendor') {
          console.log('✅ User role confirmed as vendor, checking vendor document...');
          
          // Verify vendor document exists
          const vendorDoc = await getDoc(doc(db, 'vendors', user.uid));
          if (vendorDoc.exists()) {
            console.log('✅ Vendor document found, attempting direct redirect...');
            
            toast.success('🎉 Redirecting to your vendor dashboard...', {
              duration: 3000
            });
            
            try {
              // Method 1: Try to refresh the Firebase Auth token first
              console.log('🔄 Refreshing authentication token...');
              const freshToken = await user.getIdToken(true); // Force token refresh
              
              // Method 2: Try to update session cookie by calling our session endpoint
              console.log('🔄 Updating session cookie...');
              const response = await fetch('/api/auth/session', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({ token: freshToken })
              });
              
              if (response.ok) {
                console.log('✅ Session updated successfully, redirecting...');
                // Use window.location.href for full page refresh to update session
                setTimeout(() => {
                  window.location.href = `/vendor-dashboard/${user.uid}`;
                }, 1000);
                return;
              } else {
                console.warn('⚠️ Session update failed:', response.status);
                throw new Error('Session update failed');
              }
              
            } catch (directRedirectError) {
              console.warn('⚠️ Direct redirect failed:', directRedirectError);
              
              // Fallback: Use logout/login flow
              console.log('🔄 Falling back to logout/login flow...');
              toast.info('Please log out and log back in to access your vendor dashboard. We\'ll redirect you automatically!', {
                duration: 6000
              });
              
              // Store the intended redirect
              sessionStorage.setItem('postLoginRedirect', `/vendor-dashboard/${user.uid}`);
              
              // Provide automated logout option
              setTimeout(() => {
                const proceed = confirm('Ready to access your vendor dashboard?\n\nClick OK to log out and log back in automatically.');
                if (proceed) {
                  window.location.href = '/api/auth/logout';
                }
              }, 2000);
            }
            
            return;
          } else {
            console.warn('⚠️ Vendor document not found, may still be creating...');
            toast.info('Your vendor profile is being set up. Please wait a moment and try again...', {
              duration: 4000
            });
            return;
          }
        } else if (freshUserData.role === 'vendor-applicant') {
          toast.info('Your application is still pending approval. Please wait for admin approval.');
          return;
        }
      }
      
      // If role hasn't been updated yet, show a message
      toast.error('Your role is being updated. Please wait a moment and try again.');
      
    } catch (error) {
      console.error('Error checking user role:', error);
      toast.error('Unable to verify your account status. Please try refreshing the page.');
    }
  }

  function setupUserRoleListener() {
    if (!user?.uid) return;
    
    try {
      // Listen for changes to user document to detect role updates
      const userDocRef = doc(db, 'users', user.uid);
      userRoleListener = onSnapshot(userDocRef, (userDocSnapshot) => {
        if (userDocSnapshot.exists()) {
          const updatedUserData = userDocSnapshot.data();
          
          // If user's role changed from vendor-applicant to vendor
          if (userData?.role === 'vendor-applicant' && updatedUserData.role === 'vendor') {
            console.log('🎉 User role updated to vendor in real-time!');
            
            // Show success message
            toast.success('🎉 Congratulations! Your vendor application has been approved!', {
              duration: 5000
            });
            
            // Update local user data
            userData = updatedUserData;
            
            // Try direct redirect to vendor dashboard
            setTimeout(async () => {
              console.log('🎉 User approved! Attempting direct redirect...');
              
              try {
                // Get fresh token for the API call
                const freshToken = await user.getIdToken(true); // Force token refresh
                
                // Verify vendor document exists
                const vendorDoc = await getDoc(doc(db, 'vendors', user.uid));
                if (vendorDoc.exists()) {
                  console.log('✅ Vendor document found, trying direct access...');
                  
                  // Get the vendor data
                  const vendorData = vendorDoc.data();
                  
                  // Try to update session
                  const response = await fetch('/api/auth/session', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ token: freshToken })
                  });
                  
                  if (response.ok) {
                    console.log('✅ Session refreshed, redirecting directly...');
                    toast.success('🎉 Welcome to your vendor dashboard!', { duration: 3000 });
                    
                    // Force a page refresh to update the header/session state
                    setTimeout(() => {
                      window.location.href = `/vendor-dashboard/${user.uid}`;
                    }, 1500);
                  } else {
                    throw new Error('Session refresh failed');
                  }
                } else {
                  console.warn('⚠️ Vendor document not found yet, will show button instead');
                }
              } catch (error) {
                console.warn('⚠️ Direct redirect failed, will show manual button:', error);
                // The "Access Vendor Dashboard" button will handle the fallback
              }
            }, 3000);
          }
        }
      }, (error) => {
        console.error('Error listening to user role changes:', error);
      });
    } catch (error) {
      console.error('Error setting up user role listener:', error);
    }
  }

  function getStatusColor(status: string): string {
    switch (status) {
      case 'pending': return 'yellow';
      case 'approved': return 'green';
      case 'rejected': return 'red';
      default: return 'gray';
    }
  }

  function getStatusIcon(status: string): string {
    switch (status) {
      case 'pending': return 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z';
      case 'approved': return 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z';
      case 'rejected': return 'M6 18L18 6M6 6l12 12';
      default: return 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z';
    }
  }

  function getStatusClasses(status: string): string {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'approved':
        return 'bg-lime-100 text-lime-800';
      case 'rejected':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  }

  /**
   * Get all form fields with their titles for display
   */
  function getAllFormFields(vendorData: any): Array<{ label: string; value: string }> {
    if (!vendorData) return [];
    
    const fields: Array<{ label: string; value: string }> = [];
    const processedKeys = new Set<string>();
    
    Object.entries(vendorData).forEach(([key, value]) => {
      // Skip title fields and already processed keys
      if (key.endsWith('_title') || processedKeys.has(key)) return;
      
      // Skip empty values and non-displayable types
      if (!value || typeof value === 'object' || typeof value === 'function') return;
      
      const stringValue = String(value).trim();
      if (!stringValue) return;
      
      // Get the title for this field
      const titleKey = `${key}_title`;
      let label = vendorData[titleKey] || key;
      
      // Clean up the label
      label = label
        .replace(/^question\d+$/i, 'Field ' + key.replace(/\D/g, ''))
        .replace(/_/g, ' ')
        .replace(/([A-Z])/g, ' $1')
        .trim();
      
      // Capitalize first letter
      label = label.charAt(0).toUpperCase() + label.slice(1);
      
      fields.push({ label, value: stringValue });
      processedKeys.add(key);
    });
    
    return fields;
  }

  /**
   * Extract application details from vendorData regardless of field naming convention
   * Returns null for fields that weren't filled in
   */
  function extractApplicationDetails(vendorData: any, userId?: string) {
    if (!vendorData) return { business: null, contact: null, email: null, category: null, phone: null };

    let business: string | null = null;
    let contact: string | null = null;
    let email: string | null = null;
    let category: string | null = null;
    let phone: string | null = null;

    // PRIORITY 1: Search using _title fields (most reliable)
    // This ensures we match based on what the question actually asks, not the field name
    Object.entries(vendorData).forEach(([key, value]) => {
      // Skip title fields themselves and empty values
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) return;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      const keyLower = key.toLowerCase();
      
      // Match email by title FIRST (avoid field name confusion)
      if (!email && title && (
        title.includes('email') || title.includes('e-mail') || title.includes('e mail')
      )) {
        // Validate it's actually an email
        if (value.includes('@') && value.includes('.')) {
          email = value;
        }
      }
      
      // Match phone by title FIRST
      if (!phone && title && (
        title.includes('phone') || title.includes('mobile') || 
        title.includes('whatsapp') || title.includes('contact number')
      )) {
        // Validate it looks like a phone number (not an email!)
        const cleanValue = value.replace(/[\s\-\(\)]/g, '');
        if (/^\+?\d{8,15}$/.test(cleanValue) && !value.includes('@')) {
          phone = value;
        }
      }
      
      // Match business name by title
      if (!business && title && (
        title.includes('business') || title.includes('brand') || 
        title.includes('company') || title.includes('shop')
      )) {
        business = value;
      }
      
      // Match contact person by title
      if (!contact && title && (
        title.includes('contact person') || title.includes('contact name') || 
        title.includes('representative') || title.includes('pic name') ||
        title.includes('person in charge')
      )) {
        contact = value;
      }
      
      // Match category/type by title
      if (!category && title && (
        title.includes('category') || title.includes('vendor type') || 
        title.includes('type of business') || title.includes('business type')
      )) {
        category = value;
      }
    });

    // PRIORITY 2: Check semantic field names (for forms without _title fields)
    if (!business) business = vendorData.businessName || vendorData.brandName || vendorData.companyName;
    if (!contact) contact = vendorData.contactPerson || vendorData.contactName;
    if (!phone) phone = vendorData.contactPhone || vendorData.phone || vendorData.phoneNumber || vendorData.mobile;
    if (!category) category = vendorData.category || vendorData.businessCategory || vendorData.vendorCategory || vendorData.businessType;
    
    // For email, only use semantic field names if they contain actual email addresses
    if (!email) {
      const emailCandidate = vendorData.contactEmail || vendorData.businessEmail || vendorData.email;
      if (emailCandidate && emailCandidate.includes('@') && emailCandidate.includes('.')) {
        email = emailCandidate;
      }
    }

    // PRIORITY 3: Fallback to user profile data for email
    if (!email && userData) {
      email = userData.email;
    }

    // PRIORITY 4: Last resort - find any field that looks like an email
    if (!email) {
      email = Object.values(vendorData).find((value: any) => 
        typeof value === 'string' && value.includes('@') && value.includes('.')
      ) as string;
    }

    // Return null for empty fields instead of 'N/A'
    return {
      business: business && business.trim() ? business : null,
      contact: contact && contact.trim() ? contact : null, 
      email: email && email.trim() ? email : null,
      category: category && category.trim() ? category : null,
      phone: phone && phone.trim() ? phone : null
    };
  }

  /**
   * Resolve an event title from possible field names and shapes.
   * Falls back to a safe `Event <id>` string when nothing found.
   */
  function getEventTitle(eventData: any, fallbackId: string) {
    if (!eventData) return `Event ${fallbackId}`;
    // Common variants used across codebase
    if (typeof eventData.title === 'string' && eventData.title.trim()) return eventData.title;
    if (eventData.title && typeof eventData.title === 'object' && eventData.title.rendered) return eventData.title.rendered;
    if (typeof eventData.name === 'string' && eventData.name.trim()) return eventData.name;
    if (typeof eventData.eventTitle === 'string' && eventData.eventTitle.trim()) return eventData.eventTitle;
    // Last resort: return fallback
    return `Event ${fallbackId}`;
  }

  /**
   * Format event date from several possible fields (startDate, date, start, etc.).
   * Returns human friendly date string or 'TBD'.
   */
  function formatEventDate(eventData: any) {
    if (!eventData) return 'TBD';

    const pickDate = (val: any) => {
      if (!val) return null;
      // Firestore timestamp
      if (val.seconds) return new Date(val.seconds * 1000);
      // ISO string or Date
      const d = new Date(val);
      return isNaN(d.getTime()) ? null : d;
    };

    // Try start/end range
    const startCandidates = [eventData.startDate, eventData.start_date, eventData.start, eventData.date, eventData.startTimestamp, eventData.startAt];
    const endCandidates = [eventData.endDate, eventData.end_date, eventData.end, eventData.endTimestamp, eventData.endAt];

    const start = startCandidates.map(pickDate).find(Boolean) || null;
    const end = endCandidates.map(pickDate).find(Boolean) || null;

    if (start && end) {
      const sameDay = start.toDateString() === end.toDateString();
      if (sameDay) return start.toLocaleDateString();
      return `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`;
    }

    if (start) return start.toLocaleDateString();

    // Some events use a single readable string field
    if (eventData.humanDate && typeof eventData.humanDate === 'string') return eventData.humanDate;
    if (eventData.when && typeof eventData.when === 'string') return eventData.when;

    return 'TBD';
  }

  /**
   * Detect if a string is a URL to avoid rendering giant raw links.
   */
  function isUrlString(value: any): boolean {
    if (typeof value !== 'string') return false;
    try {
      // new URL throws if not a valid URL
      const u = new URL(value);
      return !!u.protocol && !!u.host;
    } catch (_) {
      return false;
    }
  }
</script>

<svelte:head>
  <title>City Services - Vendor Application</title>
</svelte:head>

{#if isLoading}
  <div class="min-h-screen bg-gray-50 flex items-center justify-center">
    <div class="text-center">
      <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
      <p class="text-gray-600">Loading your application status...</p>
    </div>
  </div>
{:else if approvedApplications.length > 0 && !showApplicationInterface}
  <!-- Approved Applications - Prompt to logout -->
  <div class="min-h-screen bg-gradient-to-br from-lime-50 to-blue-50 flex items-center justify-center p-3 sm:p-4 pt-16 sm:pt-20">
    <div class="bg-white rounded-xl sm:rounded-2xl shadow-xl p-4 sm:p-6 md:p-8 max-w-2xl w-full mx-2 sm:mx-4">
      <!-- Success Icon -->
      <div class="w-16 h-16 sm:w-20 sm:h-20 bg-lime-100 rounded-full flex items-center justify-center mx-auto mb-4 sm:mb-6">
        <svg class="w-8 h-8 sm:w-10 sm:h-10 text-lime-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>

      <!-- Title -->
      <h1 class="text-2xl sm:text-3xl font-bold text-gray-900 text-center mb-3 sm:mb-4 px-2">
        🎉 Application Approved!
      </h1>

      <p class="text-sm sm:text-base text-gray-600 text-center mb-6 sm:mb-8 px-2 leading-relaxed">
        Congratulations! Your vendor application has been approved. You now have access to the vendor dashboard.
      </p>

      <!-- Approved Applications List -->
      <div class="space-y-3 sm:space-y-4 mb-6 sm:mb-8">
        {#each approvedApplications as application}
          <div class="bg-lime-50 border border-lime-200 rounded-lg sm:rounded-xl p-3 sm:p-5">
            <div class="flex items-start justify-between">
              <div class="flex-1">
                <h3 class="font-semibold text-gray-900 mb-1 sm:mb-2 text-sm sm:text-base leading-tight break-words">
                  {getEventTitle(eventsData[application.eventId], application.eventId)}
                </h3>
                <p class="text-gray-600 text-xs sm:text-sm mb-3">
                  Approved on {application.submittedAt ? new Date(application.submittedAt.seconds * 1000).toLocaleDateString('en-US', { 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric'
                  }) : 'Unknown date'}
                </p>
                <div class="flex items-center">
                  <span class="inline-flex items-center px-2 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-medium bg-lime-100 text-lime-800">
                    <svg class="w-3 h-3 sm:w-4 sm:h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Approved
                  </span>
                </div>
              </div>
            </div>
          </div>
        {/each}
      </div>

      <!-- Action to access vendor dashboard -->
      <div class="bg-blue-50 border border-blue-200 rounded-lg sm:rounded-xl p-3 sm:p-4 mb-6 sm:mb-8">
        <div class="flex items-start">
          <svg class="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 mt-0.5 mr-2 sm:mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div class="text-blue-700">
            <h4 class="font-semibold mb-2 text-sm sm:text-base">Access Your Vendor Dashboard</h4>
            <p class="text-xs sm:text-sm leading-relaxed">
              To access your new vendor dashboard, please log out and log back in. This will update your account permissions and give you access to vendor features.
            </p>
          </div>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="flex flex-col gap-3 sm:gap-4 justify-center">
        <button
          on:click={handleAccessVendorDashboard}
          class="w-full px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-r from-lime-600 to-blue-600 text-white rounded-lg hover:from-lime-700 hover:to-blue-700 transition-all font-medium text-base sm:text-lg"
        >
          <svg class="w-5 h-5 sm:w-6 sm:h-6 inline-block mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          <span class="hidden sm:inline">Access Vendor Dashboard</span>
          <span class="sm:hidden">Access Dashboard</span>
        </button>
        
        {#if pendingApplications.length > 0 || allApplications.length === 0}
          <button
            on:click={proceedToNewApplication}
            class="w-full px-4 sm:px-6 py-2.5 sm:py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium text-sm sm:text-base"
          >
            Apply for More Events
          </button>
        {/if}
      </div>
    </div>
  </div>
{:else if allApplications.length > 0 && !showApplicationInterface}
  <!-- Applications Status Dashboard -->
  <div class="min-h-screen bg-gradient-to-br from-blue-50 to-lime-50 p-3 sm:p-4 pt-16 sm:pt-20 overflow-x-hidden">
    <div class="max-w-4xl mx-auto py-4 sm:py-8">
      <!-- Header -->
      <div class="text-center mb-6 sm:mb-8 px-2">
        <h1 class="text-2xl sm:text-3xl font-bold text-gray-900 mb-3 sm:mb-4">
          My Vendor Applications
        </h1>
        <p class="text-sm sm:text-base text-gray-600 leading-relaxed">
          Track the status of your vendor applications and apply for more events.
        </p>
      </div>

  <!-- Applications Grid -->
  <div class="grid gap-3 sm:gap-4 mb-5 sm:mb-6 max-w-3xl mx-auto">
        {#each allApplications as application}
          {@const eventData = eventsData[application.eventId]}
          {@const statusClasses = getStatusClasses(application.status)}
          
          <div class="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-3 sm:p-4 w-full">
            <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between mb-2 sm:mb-3 gap-2 sm:gap-3">
              <div class="flex-1">
                <h3 class="text-sm sm:text-base font-semibold text-gray-900 mb-1 leading-tight break-words">
                  {getEventTitle(eventData, application.eventId)}
                </h3>
                
                {#if eventData}
                  <div class="text-xs text-gray-600 mb-2 space-y-0.5 break-words">
                    <p class="break-words"><strong>Date:</strong> {formatEventDate(eventData)}</p>
                    <p class="break-words">
                      <strong>Location:</strong>
                      {#if isUrlString(eventData.location)}
                        <a href={eventData.location} target="_blank" rel="noopener" class="text-blue-600 hover:underline break-all">Open map</a>
                      {:else}
                        <span class="break-words">{eventData.location}</span>
                      {/if}
                    </p>
                    {#if eventData.description}
                      <p class="break-words"><strong>Description:</strong> {eventData.description.substring(0, 80)}...</p>
                    {/if}
                  </div>
                {/if}
                
                <p class="text-xs text-gray-500 mb-2">
                  Applied on {application.submittedAt ? 
                    (application.submittedAt.seconds ? 
                      new Date(application.submittedAt.seconds * 1000).toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'short', 
                        day: 'numeric'
                      }) : 
                      new Date(application.submittedAt).toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'short', 
                        day: 'numeric'
                      })
                    ) : 'Unknown date'}
                </p>
              </div>
              
              <div class="sm:ml-3 self-start sm:self-auto">
                <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium {statusClasses}">
                  <svg class="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="{getStatusIcon(application.status)}" />
                  </svg>
                  {application.status.charAt(0).toUpperCase() + application.status.slice(1)}
                </span>
              </div>
            </div>
            
            <!-- Application Details -->
            {#if application.vendorData}
              {@const details = extractApplicationDetails(application.vendorData, application.userId)}
              {@const allFields = getAllFormFields(application.vendorData)}
              {@const hasKeyInfo = details.business || details.contact || details.email || details.phone || details.category}
              
              <!-- Key Details Summary - Only show if there's at least one key field -->
              {#if hasKeyInfo}
                <div class="bg-gray-50 rounded-lg p-2 sm:p-3 text-xs mb-2">
                  <h4 class="font-medium text-gray-900 mb-1.5 text-xs sm:text-sm">Key Information:</h4>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 text-gray-600">
                    {#if details.business}
                      <p class="break-words"><strong>Business:</strong> {details.business}</p>
                    {/if}
                    {#if details.contact}
                      <p class="break-words"><strong>Contact:</strong> {details.contact}</p>
                    {/if}
                    {#if details.email}
                      <p class="break-words"><strong>Email:</strong> {details.email}</p>
                    {/if}
                    {#if details.phone}
                      <p class="break-words"><strong>Phone:</strong> {details.phone}</p>
                    {/if}
                    {#if details.category}
                      <p class="break-words {details.business && details.contact ? 'sm:col-span-2' : ''}"><strong>Category:</strong> {details.category}</p>
                    {/if}
                  </div>
                </div>
              {/if}
              
              <!-- Full Application Form Data - Only show if there are fields -->
              {#if allFields.length > 0}
                <div class="bg-blue-50 rounded-lg p-2 sm:p-3 text-xs">
                  <div class="flex justify-between items-center mb-1.5">
                    <h4 class="font-medium text-gray-900 text-xs sm:text-sm">Application Form Details:</h4>
                    <button
                      on:click={() => toggleApplicationDetails(application.id)}
                      class="text-blue-600 hover:text-blue-800 text-xs font-medium flex items-center gap-1 transition-colors"
                      aria-label={expandedApplications.has(application.id) ? 'Hide details' : 'Show details'}
                    >
                      {expandedApplications.has(application.id) ? 'Show Less' : 'Show More'}
                      <svg 
                        class="w-4 h-4 transition-transform duration-200 {expandedApplications.has(application.id) ? 'rotate-180' : ''}"
                        fill="none" 
                        stroke="currentColor" 
                        viewBox="0 0 24 24"
                      >
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  </div>
                  
                  {#if expandedApplications.has(application.id)}
                    <div class="space-y-1.5 text-gray-700">
                      {#each allFields as field}
                        <div class="border-b border-blue-100 pb-1.5 last:border-0">
                          <p class="text-xs font-medium text-gray-800 mb-0.5">{field.label}:</p>
                          <p class="text-xs text-gray-600 break-words">{field.value}</p>
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/if}
              
              <!-- Show message if no data is available -->
              {#if !hasKeyInfo && allFields.length === 0}
                <div class="bg-gray-50 rounded-lg p-3 text-xs text-gray-500 italic text-center">
                  No application details available
                </div>
              {/if}
            {/if}
          </div>
        {/each}
      </div>

      <!-- Action Buttons -->
      <div class="text-center px-2">
        <button
          on:click={proceedToNewApplication}
          class="px-6 sm:px-8 py-3 sm:py-4 bg-gradient-to-r from-blue-600 to-lime-600 text-white rounded-lg hover:from-blue-700 hover:to-lime-700 transition-all font-medium text-base sm:text-lg shadow-lg w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={applyingForEvent}
        >
          {#if applyingForEvent}
            <div class="flex items-center justify-center">
              <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
              Loading Events...
            </div>
          {:else}
            <svg class="w-5 h-5 sm:w-6 sm:h-6 inline-block mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            <span class="hidden sm:inline">Apply for Another Event</span>
            <span class="sm:hidden">Apply for Another Event</span>
          {/if}
        </button>
      </div>

      <!-- Information Panel -->
      <div class="bg-blue-50 border border-blue-200 rounded-xl p-3 sm:p-4 mt-6 sm:mt-8 max-w-3xl mx-auto">
        <div class="flex items-start">
          <svg class="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 mt-0.5 mr-2 sm:mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div class="text-blue-700">
            <h4 class="font-semibold mb-2 text-sm sm:text-base">Application Status Guide</h4>
            <ul class="text-xs sm:text-sm space-y-1 leading-relaxed">
              <li>• <strong>Pending:</strong> Your application is under review (3-5 business days)</li>
              <li>• <strong>Approved:</strong> Congratulations! You can now access vendor features</li>
              <li>• <strong>Rejected:</strong> Application was not approved. You can apply for other events</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
{:else if showApplicationInterface}
  <!-- Show Application Interface -->
  <VendorRegistrationFlow
    appliedEventIds={[...new Set(allApplications.map((a) => a.eventId))]}
    on:close={handleClose}
  on:submitted={handleSubmitted} />
{:else}
  <!-- Default Vendor-Applicant Dashboard -->
  <div class="min-h-screen bg-gradient-to-br from-blue-50 to-lime-50 flex items-center justify-center p-3 sm:p-4 pt-16 sm:pt-20">
    <div class="bg-white rounded-xl sm:rounded-2xl shadow-xl p-4 sm:p-6 md:p-8 max-w-2xl w-full mx-2 sm:mx-4">
      <!-- Welcome Icon -->
      <div class="w-16 h-16 sm:w-20 sm:h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 sm:mb-6">
        <svg class="w-8 h-8 sm:w-10 sm:h-10 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-4m-5 0H9m0 0H5m5 0v-4a1 1 0 011-1h2a1 1 0 011 1v4m-5 0h10m-10 0V9a1 1 0 011-1h2a1 1 0 011 1v10" />
        </svg>
      </div>

      <!-- Title -->
      <h1 class="text-2xl sm:text-3xl font-bold text-gray-900 text-center mb-3 sm:mb-4 px-2">
        Vendor Application Center
      </h1>
      
      <p class="text-sm sm:text-base text-gray-600 text-center mb-6 sm:mb-8 px-2 leading-relaxed">
        Welcome to your vendor application dashboard. Here you can apply to become a vendor for various events.
      </p>

      <!-- Action Buttons -->
      <div class="flex flex-col gap-4">
        <button
          on:click={proceedToNewApplication}
          class="w-full px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-r from-blue-600 to-lime-600 text-white rounded-lg hover:from-blue-700 hover:to-lime-700 transition-all font-medium text-base sm:text-lg disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={applyingForEvent}
        >
          {#if applyingForEvent}
            <div class="flex items-center justify-center">
              <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
              Loading Events...
            </div>
          {:else}
            <svg class="w-5 h-5 sm:w-6 sm:h-6 inline-block mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            <span class="hidden sm:inline">Apply for Event Vendor</span>
            <span class="sm:hidden">Apply for Event</span>
          {/if}
        </button>
      </div>

      <!-- Information -->
      <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 sm:p-6 mt-6 sm:mt-8">
        <div class="flex items-start">
          <svg class="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 mt-0.5 mr-2 sm:mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div class="text-blue-700">
            <h4 class="font-semibold mb-2 text-sm sm:text-base">How it works</h4>
            <ul class="text-xs sm:text-sm space-y-1 leading-relaxed">
              <li>• Select an event you'd like to become a vendor for</li>
              <li>• Fill out the vendor application form</li>
              <li>• Wait for admin approval (3-5 business days)</li>
              <li>• Once approved, access your vendor dashboard</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}