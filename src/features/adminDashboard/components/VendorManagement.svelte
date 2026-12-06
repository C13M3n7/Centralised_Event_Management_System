<!-- src/features/adminDashboard/components/VendorManagement.svelte -->
<script lang="ts">
  import { onMount, createEventDispatcher } from 'svelte';
  import { vendorFormBuilderService } from '../services/vendorFormService';
  import { eventService } from '$features/events/services/eventService';
  import { VendorEmailService } from '../services/vendorEmailService';
  import { unifiedVendorService } from '$features/shared/services/unifiedVendorService';
  import { toast } from 'svelte-sonner';
  import type { VendorRegistrationForm, VendorApplication } from '../types/vendorForm';
  import type { AppEvent } from '$features/shared/types/event';
  import VendorFormBuilder from './VendorFormBuilder.svelte';
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import VendorStatusChangeDialog from './VendorStatusChangeDialog.svelte';
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import EmailConfirmationDialog from './EmailConfirmationDialog.svelte';
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import VendorFlowInfoModal from './VendorFlowInfoModal.svelte';
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import VendorApplicationViewer from './VendorApplicationViewer.svelte';
  import { db, doc, getDoc } from '$lib/firebase';

  const dispatch = createEventDispatcher();

  // Main tab state
  let activeTab: 'vendors' | 'applications' | 'rejected' | 'forms' = 'vendors';
  
  // Data
  let events: AppEvent[] = [];
  let applications: VendorApplication[] = [];
  let forms: VendorRegistrationForm[] = [];
  let stats: {
    totalApplications: number;
    pendingApplications: number;
    approvedApplications: number;
    rejectedApplications: number;
    suspendedApplications: number;
    totalVendors: number;
    recentApplications: VendorApplication[];
  } = {
    totalApplications: 0,
    pendingApplications: 0,
    approvedApplications: 0,
    rejectedApplications: 0,
    suspendedApplications: 0,
    totalVendors: 0,
    recentApplications: []
  };

  // Loading states
  let loading = false;
  let isEventDropdownLoading = false;
  
  // State
  let isLoading = true;
  let selectedEventId = '';
  let applicationFilter: 'all' | 'pending' | 'approved' | 'rejected' = 'pending';
  let showFormBuilder = false;
  
  // Pagination
  let currentPage = 1;
  let pageSize = 10;

  onMount(async () => {
    await loadData();
  });

  async function loadData() {
    isLoading = true;
    try {
      await Promise.all([
        loadEvents(),
        loadApplicationStats(),
        loadRecentApplications()
      ]);
    } catch (error) {
      console.error('Error loading vendor management data:', error);
      toast.error('Failed to load vendor data');
    } finally {
      isLoading = false;
    }
  }

  async function loadEvents() {
    events = await eventService.getAllEvents();
  }

  async function loadApplicationStats() {
    stats = await vendorFormBuilderService.getVendorApplicationStats();
  }

  async function loadRecentApplications() {
    if (selectedEventId) {
      applications = await vendorFormBuilderService.getApplicationsByEvent(selectedEventId);
    } else {
      // Load all applications when no specific event is selected
      applications = await vendorFormBuilderService.getAllApplications();
    }
  }

  async function loadEventForms() {
    if (selectedEventId) {
      forms = await vendorFormBuilderService.getFormsByEvent(selectedEventId);
    }
  }

  async function handleApplicationStatusUpdate(applicationId: string, newStatus: 'pending' | 'approved' | 'rejected' | 'suspended', notes?: string, sendEmail: boolean = false) {
    try {
      const result = await vendorFormBuilderService.updateApplicationStatus(applicationId, newStatus, notes);
      if (result.success) {
        toast.success(`Application ${newStatus} successfully`);
        
        // Send email if requested and we have the application data
        if (sendEmail && statusChangeDialog.application) {
          const emailStatus = newStatus === 'suspended' ? 'suspended' : newStatus === 'approved' ? 'approved' : 'rejected';
          await sendStatusEmail(statusChangeDialog.application, emailStatus, notes);
        }
        
        // Force refresh all data to show updated status
        await loadData();
        
        // Update the local applications array immediately for UI responsiveness
        applications = applications.map(app => 
          app.id === applicationId 
            ? { ...app, status: newStatus, reviewedAt: new Date(), notes }
            : app
        );

        console.log(`✅ Application ${applicationId} status updated to ${newStatus}`);
      } else {
        toast.error('Failed to update application status');
      }
    } catch (error) {
      console.error('Error updating application status:', error);
      toast.error('Error updating application status');
    }
  }

  /**
   * Handle vendor reinstatement (different from regular approval)
   */
  async function handleVendorReinstatement(application: VendorApplication, sendEmail: boolean = false) {
    try {
      console.log(`🔄 Starting reinstatement for vendor ${application.vendorData?.businessName}`);
      
      // Use the unified vendor service reinstatement function
      const result = await unifiedVendorService.reinstateVendor(application.userId, application.id);
      
      if (result.success) {
        toast.success(`Vendor ${application.vendorData?.businessName} reinstated successfully`);
        
        // Send email if requested
        if (sendEmail) {
          await sendStatusEmail(application, 'approved', 'Vendor has been reinstated after suspension.');
        }
        
        // Force refresh all data to show updated status
        await loadData();
        
        console.log(`✅ Vendor ${application.userId} successfully reinstated`);
      } else {
        toast.error('Failed to reinstate vendor');
      }
    } catch (error) {
      console.error('Error reinstating vendor:', error);
      toast.error('Error reinstating vendor');
    }
  }  async function sendStatusEmail(application: VendorApplication, status: 'approved' | 'rejected' | 'suspended', notes?: string) {
    try {
      const event = events.find(e => e.id === application.eventId);
      if (!event) {
        toast.error('Event information not found for email');
        return;
      }

      const emailData = {
        vendorEmail: await getVendorEmail(application),
        vendorName: getVendorName(application.vendorData) || 'Vendor',
        businessName: getVendorBusinessName(application.vendorData) || 'Business',
        eventName: event.title,
        eventId: application.eventId,
        applicationId: application.id,
        adminNotes: notes,
        contactPerson: getVendorName(application.vendorData) || 'Contact Person'
      };

      if (!emailData.vendorEmail) {
        toast.error('Vendor email address not found');
        return;
      }

      let emailResult;
      switch (status) {
        case 'approved':
          emailResult = await VendorEmailService.sendApprovalEmail(emailData);
          break;
        case 'rejected':
          emailResult = await VendorEmailService.sendRejectionEmail(emailData);
          break;
        case 'suspended':
          emailResult = await VendorEmailService.sendSuspensionEmail(emailData);
          break;
        default:
          toast.error('Invalid email status type');
          return;
      }

      if (emailResult && emailResult.success) {
        toast.success(`${status.charAt(0).toUpperCase() + status.slice(1)} email sent successfully`);
      } else {
        toast.error(`Failed to send ${status} email: ${emailResult?.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error(`Error sending ${status} email:`, error);
      toast.error(`Failed to send ${status} email`);
    }
  }

  function openStatusChangeDialog(application: VendorApplication, action: 'approve' | 'reject' | 'suspend') {
    const event = events.find(e => e.id === application.eventId);
    const isReinstatement = action === 'approve' && (application.status === 'suspended' || application.status === 'rejected');
    
    statusChangeDialog = {
      isOpen: true,
      action,
      application,
      vendorName: application.vendorData?.contactPerson || application.vendorData?.businessName || 'Vendor',
      businessName: application.vendorData?.businessName || 'Unknown Business',
      eventName: event?.title || 'Unknown Event',
      isReinstatement
    };
  }

  async function handleStatusChangeConfirm(event: CustomEvent) {
    const { action, sendEmail, notes } = event.detail;
    const application = statusChangeDialog.application;
    
    if (!application) return;
    
    // Check if this is a reinstatement (approving a suspended vendor)
    if (action === 'approve' && (application.status === 'suspended' || application.status === 'rejected')) {
      console.log(`🔄 Detected reinstatement request for ${application.vendorData?.businessName}`);
      await handleVendorReinstatement(application, sendEmail);
    } else {
      // Regular status update flow
      const newStatus = action === 'approve' ? 'approved' : 
                        action === 'suspend' ? 'suspended' : 'rejected';
      
      await handleApplicationStatusUpdate(application.id, newStatus, notes, sendEmail);
    }
    
    statusChangeDialog.isOpen = false;
  }

  function handleStatusChangeCancel() {
    statusChangeDialog.isOpen = false;
  }

  async function confirmEmailSend(application: VendorApplication, emailType: 'approval' | 'rejection' | 'suspension') {
    const event = events.find(e => e.id === application.eventId);
    if (!event) {
      toast.error('Event information not found');
      return;
    }

    // Check if email was already sent to determine if this is a resend
    const emailStatus = await VendorEmailService.checkEmailStatus(application.id, emailType);
    
    emailConfirmationDialog = {
      isOpen: true,
      emailType,
      application,
      vendorName: application.vendorData?.contactPerson || application.vendorData?.businessName || 'Vendor',
      businessName: application.vendorData?.businessName || 'Unknown Business',
      eventName: event.title,
      isResend: emailStatus.sent
    };
  }

  async function handleEmailConfirm(event: CustomEvent) {
    const { emailType } = event.detail;
    const application = emailConfirmationDialog.application;
    
    if (!application) return;
    
    emailConfirmationDialog.isOpen = false;
    await sendManualEmail(application, emailType);
  }

  function handleEmailCancel() {
    emailConfirmationDialog.isOpen = false;
  }

  function viewFullApplication(application: VendorApplication) {
    const event = events.find(e => e.id === application.eventId);
    applicationViewer = {
      isOpen: true,
      application,
      event: event || null
    };
  }

  function closeApplicationViewer() {
    applicationViewer.isOpen = false;
    applicationViewer.application = null;
    applicationViewer.event = null;
  }

  async function sendManualEmail(application: VendorApplication, emailType: 'approval' | 'rejection' | 'suspension') {
    const event = events.find(e => e.id === application.eventId);
    if (!event) {
      toast.error('Event information not found');
      return;
    }

    // Check if email was already sent
    const emailStatus = await VendorEmailService.checkEmailStatus(application.id, emailType);
    if (emailStatus.sent) {
      if (!confirm(`${emailType.charAt(0).toUpperCase() + emailType.slice(1)} email was already sent on ${new Date(emailStatus.timestamp!).toLocaleDateString()}. Send again?`)) {
        return;
      }
    }

    // Map email types to the correct service method calls
    try {
      const emailData = {
        vendorEmail: await getVendorEmail(application),
        vendorName: getVendorName(application.vendorData) || 'Vendor',
        businessName: getVendorBusinessName(application.vendorData) || 'Business',
        eventName: event.title,
        eventId: application.eventId,
        applicationId: application.id,
        adminNotes: application.notes,
        contactPerson: getVendorName(application.vendorData) || 'Contact Person'
      };

      let emailResult;
      switch (emailType) {
        case 'approval':
          emailResult = await VendorEmailService.sendApprovalEmail(emailData);
          break;
        case 'rejection':
          emailResult = await VendorEmailService.sendRejectionEmail(emailData);
          break;
        case 'suspension':
          emailResult = await VendorEmailService.sendSuspensionEmail(emailData);
          break;
        default:
          toast.error('Invalid email type');
          return;
      }

      console.log(`Email result for ${emailType}:`, emailResult);

      if (emailResult && emailResult.success) {
        toast.success(`${emailType.charAt(0).toUpperCase() + emailType.slice(1)} email sent successfully`);
        // Refresh data to show updated email status
        await loadRecentApplications();
      } else {
        const errorMessage = emailResult?.error || 'Unknown error occurred';
        toast.error(`Failed to send ${emailType} email: ${errorMessage}`);
      }
    } catch (error) {
      console.error(`Error sending ${emailType} email:`, error);
      toast.error(`Failed to send ${emailType} email: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Function specifically for approved vendors to send approval email
  async function sendApprovalEmailForVendor(application: VendorApplication) {
    try {
      await sendManualEmail(application, 'approval');
    } catch (error) {
      console.error('Error sending approval email for vendor:', error);
      toast.error('Failed to send approval email');
    }
  }

  async function getEmailStatus(applicationId: string, emailType: 'approval' | 'rejection' | 'suspension') {
    return await VendorEmailService.checkEmailStatus(applicationId, emailType);
  }

  // Helper functions to get correct field values from vendorData
  // Returns null if field is not available/filled
  // PRIORITY: Use _title fields to determine what data actually represents
  
  function getVendorPhone(vendorData: any): string | null {
    if (!vendorData) return null;
    
    // PRIORITY 1: Search using _title fields (most reliable)
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match phone by title
      if (title && (title.includes('phone') || title.includes('mobile') || 
                   title.includes('whatsapp') || title.includes('contact number'))) {
        // Validate it looks like a phone number (not an email!)
        const cleanValue = (value as string).replace(/[\s\-\(\)]/g, '');
        if (/^\+?\d{8,15}$/.test(cleanValue) && !(value as string).includes('@')) {
          return (value as string).trim();
        }
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const phone = vendorData.phone || vendorData.contactPhone || 
                 vendorData.phoneNumber || vendorData.mobile || vendorData.mobileNumber;
    
    return phone && typeof phone === 'string' && phone.trim() ? phone.trim() : null;
  }

  function getVendorBusinessType(vendorData: any): string | null {
    if (!vendorData) return null;
    
    // PRIORITY 1: Search using _title fields
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match category/type by title
      if (title && (title.includes('category') || title.includes('vendor type') || 
                   title.includes('type of business') || title.includes('business type'))) {
        return (value as string).trim();
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const type = vendorData.businessType || vendorData.category || vendorData.type;
    
    return type && typeof type === 'string' && type.trim() ? type.trim() : null;
  }

  function getVendorBusinessName(vendorData: any): string | null {
    if (!vendorData) return null;
    
    // PRIORITY 1: Booth Signage Name (what the vendor will be called at the event)
    if (vendorData.boothSignageName && typeof vendorData.boothSignageName === 'string' && vendorData.boothSignageName.trim()) {
      return vendorData.boothSignageName.trim();
    }
    
    // PRIORITY 2: Check direct semantic field names (company name)
    if (vendorData.companyNameAndRegNumber && typeof vendorData.companyNameAndRegNumber === 'string' && vendorData.companyNameAndRegNumber.trim() && !vendorData.companyNameAndRegNumber.includes('http')) {
      return vendorData.companyNameAndRegNumber.trim();
    }
    if (vendorData.businessName && typeof vendorData.businessName === 'string' && vendorData.businessName.trim() && !vendorData.businessName.includes('http')) {
      return vendorData.businessName.trim();
    }
    if (vendorData.companyName && typeof vendorData.companyName === 'string' && vendorData.companyName.trim() && !vendorData.companyName.includes('http')) {
      return vendorData.companyName.trim();
    }
    
    // PRIORITY 3: Search using _title fields (be very specific, exclude URLs)
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim() || value.includes('http')) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match business name by title - be specific, exclude website/social media
      if (title && (title.includes('booth signage') || title.includes('company name and registration') || 
                   (title.includes('company name') && !title.includes('website') && !title.includes('social')))) {
        return (value as string).trim();
      }
    }
    
    return null;
  }

  function getVendorName(vendorData: any): string | null {
    if (!vendorData) return null;
    
    // PRIORITY 1: Search using _title fields
    for (const [key, value] of Object.entries(vendorData)) {
      if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
      
      const title = vendorData[`${key}_title`]?.toLowerCase() || '';
      
      // Match contact person by title
      if (title && (title.includes('contact person') || title.includes('contact name') || 
                   title.includes('representative') || title.includes('pic name') ||
                   title.includes('person in charge'))) {
        return (value as string).trim();
      }
    }
    
    // PRIORITY 2: Check semantic field names
    const name = vendorData.contactPerson || vendorData.contactName || 
                vendorData.ownerName || vendorData.name;
    
    return name && typeof name === 'string' && name.trim() ? name.trim() : null;
  }

  // Function to get vendor email - should come from vendors collection contactEmail field
  async function getVendorEmail(application: VendorApplication): Promise<string> {
    try {
      // PRIORITY 1: Search using _title fields in form data
      if (application.vendorData) {
        for (const [key, value] of Object.entries(application.vendorData)) {
          if (key.endsWith('_title') || typeof value !== 'string' || !value.trim()) continue;
          
          const title = application.vendorData[`${key}_title`]?.toLowerCase() || '';
          
          // Match email by title
          if (title && (title.includes('email') || title.includes('e-mail') || title.includes('e mail'))) {
            // Validate it's actually an email
            if ((value as string).includes('@') && (value as string).includes('.')) {
              return (value as string).trim();
            }
          }
        }
      }
      
      // PRIORITY 2: Check semantic field names that are actually emails
      if (application.vendorData?.email && 
          application.vendorData.email.includes('@') && 
          application.vendorData.email.includes('.')) {
        return application.vendorData.email;
      }
      if (application.vendorData?.contactEmail) {
        return application.vendorData.contactEmail;
      }
      
      // PRIORITY 3: Get email from vendors collection using userId
      if (application.userId) {
        const vendorDoc = await getDoc(doc(db, 'vendors', application.userId));
        if (vendorDoc.exists()) {
          const vendorData = vendorDoc.data();
          return vendorData?.contactEmail || vendorData?.email || 'No email available';
        }
      }
      
      return 'No email available';
    } catch (error) {
      console.error('Error getting vendor email:', error);
      return 'No email available';
    }
  }

  // Synchronous helper for display that uses a default
  function getVendorEmailSync(application: VendorApplication): string {
    // Check cache first, then form data, then placeholder
    return vendorEmails[application.id] || 
           application.vendorData?.email || 
           'Loading email...';
  }

  // Helper to get display email (synchronous)
  function getDisplayEmail(application: VendorApplication): string {
    return getVendorEmailSync(application);
  }

  function getEventName(eventId: string): string {
    const event = events.find(e => e.id === eventId);
    return event?.title || 'Unknown Event';
  }

  function getJoinedDate(application: any): string {
    try {
      // Use reviewedAt for approved applications (when they actually "joined")
      // Use submittedAt for others
      if (application.status === 'approved' && application.reviewedAt) {
        const date = application.reviewedAt.toDate ? application.reviewedAt.toDate() : new Date(application.reviewedAt);
        return date.toLocaleDateString();
      } else if (application.status === 'rejected' && application.reviewedAt) {
        const date = application.reviewedAt.toDate ? application.reviewedAt.toDate() : new Date(application.reviewedAt);
        return date.toLocaleDateString();
      } else if (application.submittedAt) {
        const date = application.submittedAt.toDate ? application.submittedAt.toDate() : new Date(application.submittedAt);
        return date.toLocaleDateString();
      }
      return 'Not available';
    } catch (error) {
      console.warn('Error formatting date:', error);
      return 'Invalid date';
    }
  }

  function getSubmittedDate(application: any): string {
    try {
      if (application.submittedAt) {
        const date = application.submittedAt.toDate ? application.submittedAt.toDate() : new Date(application.submittedAt);
        return date.toLocaleDateString();
      }
      return 'Not available';
    } catch (error) {
      console.warn('Error formatting submitted date:', error);
      return 'Invalid date';
    }
  }

  function getReviewedDate(application: any): string {
    try {
      if (application.reviewedAt) {
        const date = application.reviewedAt.toDate ? application.reviewedAt.toDate() : new Date(application.reviewedAt);
        return date.toLocaleDateString();
      }
      return 'Not reviewed';
    } catch (error) {
      console.warn('Error formatting reviewed date:', error);
      return 'Invalid date';
    }
  }

  function getSubmittedTime(application: any): string {
    try {
      if (application.submittedAt) {
        const date = application.submittedAt.toDate ? application.submittedAt.toDate() : new Date(application.submittedAt);
        return date.toLocaleTimeString();
      }
      return '';
    } catch (error) {
      return '';
    }
  }

  function getReviewedTime(application: any): string {
    try {
      if (application.reviewedAt) {
        const date = application.reviewedAt.toDate ? application.reviewedAt.toDate() : new Date(application.reviewedAt);
        return date.toLocaleTimeString();
      }
      return '';
    } catch (error) {
      return '';
    }
  }

  async function handleFormToggle(formId: string, eventId: string, currentActive: boolean) {
    try {
      if (currentActive) {
        // Deactivating current form
        const result = await vendorFormBuilderService.updateFormTemplate(formId, { isActive: false });
        if (result.success) {
          toast.success('Form deactivated');
          await loadEventForms();
        }
      } else {
        // Activating form (and deactivating others)
        const result = await vendorFormBuilderService.setFormAsOnlyActive(formId, eventId);
        if (result.success) {
          toast.success('Form activated (other forms for this event have been deactivated)');
          await loadEventForms();
        }
      }
    } catch (error) {
      console.error('Error toggling form status:', error);
      toast.error('Error updating form status');
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'approved': return 'bg-green-100 text-green-800 border-green-200';
      case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
      case 'suspended': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'pending': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  }

  function getStatCardColor(type: string) {
    switch (type) {
      case 'total': return 'bg-blue-500';
      case 'pending': return 'bg-yellow-500';
      case 'approved': return 'bg-green-500';
      case 'rejected': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  }

  // Vendor management functions
  function toggleVendorSelection(vendorId: string) {
    if (selectedVendors.includes(vendorId)) {
      selectedVendors = selectedVendors.filter(id => id !== vendorId);
    } else {
      selectedVendors = [...selectedVendors, vendorId];
    }
  }

  function selectAllVendors() {
    selectedVendors = paginatedApplications.map(app => app.id);
  }

  function clearVendorSelection() {
    selectedVendors = [];
  }

  function toggleVendorDetails(vendorId: string) {
    showVendorDetails = showVendorDetails === vendorId ? null : vendorId;
  }

  async function handleBulkAction(action: 'approve' | 'reject' | 'suspend') {
    if (selectedVendors.length === 0) {
      toast.error('Please select vendors first');
      return;
    }

    const confirmMessage = `Are you sure you want to ${action} ${selectedVendors.length} vendor(s)?`;
    if (!confirm(confirmMessage)) return;

    try {
      for (const vendorId of selectedVendors) {
        await handleApplicationStatusUpdate(vendorId, action === 'approve' ? 'approved' : 'rejected');
      }
      toast.success(`Successfully ${action}ed ${selectedVendors.length} vendor(s)`);
      selectedVendors = [];
      await loadData();
    } catch (error) {
      console.error(`Error ${action}ing vendors:`, error);
      toast.error(`Failed to ${action} vendors`);
    }
  }

  // State for vendor management
  let selectedVendors: string[] = [];
  let showVendorDetails: string | null = null;
  
  // Email cache for async loading
  let vendorEmails: { [applicationId: string]: string } = {};
  
  // Load vendor emails for all applications
  async function loadVendorEmails() {
    for (const application of applications) {
      if (!vendorEmails[application.id]) {
        vendorEmails[application.id] = await getVendorEmail(application);
      }
    }
    // Force reactivity update
    vendorEmails = { ...vendorEmails };
  }
  
  // Dialog state
  let statusChangeDialog = {
    isOpen: false,
    action: 'approve' as 'approve' | 'reject' | 'suspend',
    application: null as VendorApplication | null,
    vendorName: '',
    businessName: '',
    eventName: '',
    isReinstatement: false
  };
  
  let emailConfirmationDialog = {
    isOpen: false,
    emailType: 'approval' as 'approval' | 'rejection' | 'suspension',
    application: null as VendorApplication | null,
    vendorName: '',
    businessName: '',
    eventName: '',
    isResend: false
  };

  // Info modal state
  let showInfoModal = false;
  
  // Application viewer state
  let applicationViewer = {
    isOpen: false,
    application: null as VendorApplication | null,
    event: null as AppEvent | null
  };

  // Reactive filters
  $: filteredApplications = applications.filter(app => {
    // Event filter
    if (selectedEventId && app.eventId !== selectedEventId) return false;
    
    // Status filter based on active tab
    if (activeTab === 'vendors') {
      // For vendors tab, only show currently approved vendors (not suspended)
      return app.status === 'approved';
    } else if (activeTab === 'applications') {
      // For applications tab, only show pending
      return app.status === 'pending';
    } else if (activeTab === 'rejected') {
      // For rejected/suspended tab, show rejected and suspended vendors
      return app.status === 'rejected' || app.status === 'suspended';
    }
    
    // For other tabs (forms), show all
    return true;
  });

  // Event selection handler with loading state
  async function handleEventChange(eventId: string) {
    isEventDropdownLoading = true;
    selectedEventId = eventId;
    
    try {
      await Promise.all([
        loadRecentApplications(),
        loadEventForms()
      ]);
    } catch (error) {
      console.error('Error loading event data:', error);
      toast.error('Failed to load event data');
    } finally {
      // Minimum delay to show loading indicator
      setTimeout(() => {
        isEventDropdownLoading = false;
      }, 300);
    }
  }

  // Load emails when applications change
  $: if (applications.length > 0) {
    loadVendorEmails();
  }

  // Pagination
  $: paginatedApplications = filteredApplications.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  $: totalPages = Math.ceil(filteredApplications.length / pageSize);
</script>

<div class="space-y-6">
  <!-- Header -->
  <div class="mb-8">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">Vendor Management</h1>
        <p class="text-gray-600 mt-1">Manage vendor applications, forms, and settings across all events</p>
      </div>
      <button
        on:click={() => showInfoModal = true}
        class="flex items-center space-x-2 px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
        title="View vendor management flow guide"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
        </svg>
        <span class="hidden sm:inline">Process Guide</span>
      </button>
    </div>
  </div>

  <!-- Compact Analytics Cards - iOS Style -->
  <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-6">
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <!-- Total Vendors Card -->
      <button
        on:click={() => activeTab = 'vendors'}
        class="group flex items-center p-3 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
      >
        <div class="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center mr-3 group-hover:bg-blue-200 transition-colors">
          <svg class="w-4 h-4 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
            <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z"/>
          </svg>
        </div>
        <div>
          <p class="text-xl font-bold text-gray-900">{stats.totalVendors}</p>
          <p class="text-xs text-gray-500 font-medium">Total Vendors</p>
        </div>
      </button>

      <!-- Pending Review Card -->
      <button
        on:click={() => activeTab = 'applications'}
        class="group flex items-center p-6 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 {stats.pendingApplications > 0 ? 'bg-orange-50' : ''}"
      >
        <div class="w-8 h-8 bg-orange-100 rounded-full flex items-center justify-center mr-3 group-hover:bg-orange-200 transition-colors relative">
          <svg class="w-4 h-4 text-orange-600" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
          </svg>
          {#if stats.pendingApplications > 0}
            <span class="absolute -top-1 -right-1 w-3 h-3 bg-orange-500 rounded-full animate-pulse"></span>
          {/if}
        </div>
        <div>
          <p class="text-xl font-bold text-gray-900">{stats.pendingApplications}</p>
          <p class="text-xs text-gray-500 font-medium">Pending</p>
        </div>
      </button>

      <!-- Approved Card -->
      <button
        on:click={() => { activeTab = 'vendors'; applicationFilter = 'approved'; }}
        class="group flex items-center p-6 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
      >
        <div class="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center mr-3 group-hover:bg-green-200 transition-colors">
          <svg class="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/>
          </svg>
        </div>
        <div>
          <p class="text-xl font-bold text-gray-900">{stats.approvedApplications}</p>
          <p class="text-xs text-gray-500 font-medium">Approved</p>
        </div>
      </button>

      <!-- Rejected/Suspended Card -->
      <button
        on:click={() => activeTab = 'rejected'}
        class="group flex items-center p-6 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
      >
        <div class="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center mr-3 group-hover:bg-red-200 transition-colors">
          <svg class="w-4 h-4 text-red-600" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
          </svg>
        </div>
        <div>
          <p class="text-xl font-bold text-gray-900">{stats.rejectedApplications + stats.suspendedApplications}</p>
          <p class="text-xs text-gray-500 font-medium">Rejected/Suspended</p>
        </div>
      </button>

      <!-- Registration Forms Card -->
      <button
        on:click={() => activeTab = 'forms'}
        class="group flex items-center p-6 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
      >
        <div class="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center mr-3 group-hover:bg-purple-200 transition-colors">
          <svg class="w-4 h-4 text-purple-600" fill="currentColor" viewBox="0 0 20 20">
            <path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z"/>
            <path fill-rule="evenodd" d="M4 5a2 2 0 012-2v1a1 1 0 001 1h6a1 1 0 001-1V3a2 2 0 012 2v6.5a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 2a1 1 0 00-1 1v1a1 1 0 002 0V8a1 1 0 00-1-1zm3 0a1 1 0 00-1 1v1a1 1 0 002 0V8a1 1 0 00-1-1zm3 0a1 1 0 00-1 1v1a1 1 0 002 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/>
          </svg>
        </div>
        <div>
          <p class="text-xl font-bold text-gray-900">{forms.length || 0}</p>
          <p class="text-xs text-gray-500 font-medium">Forms</p>
        </div>
      </button>
    </div>
  </div>

  <!-- Navigation Tabs -->
  <div class="mb-6">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex gap-2">
        <button
          class={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'vendors' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'}`}
          on:click={() => activeTab = 'vendors'}>
          All Vendors
        </button>
        <button
          class={`px-4 py-2 rounded-md text-sm font-medium transition-colors relative ${activeTab === 'applications' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'}`}
          on:click={() => activeTab = 'applications'}>
          Pending Applications
          {#if stats.pendingApplications > 0}
            <span class="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
              {stats.pendingApplications}
            </span>
          {/if}
        </button>
        <button
          class={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'rejected' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'}`}
          on:click={() => activeTab = 'rejected'}>
          Rejected/Suspended
        </button>
        <button
          class={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'forms' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'}`}
          on:click={() => activeTab = 'forms'}>
          Registration Forms
        </button>
      </div>
    </div>
  </div>

  <!-- Tab Content -->
  <div class="min-h-[600px]">
    {#if activeTab === 'vendors'}
      <!-- Approved Vendors Tab -->
      <div class="space-y-6">
        <!-- Filters and Actions -->
        <div class="bg-white p-6 rounded-lg shadow">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
            <div class="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4">
              <div class="relative">
                <select
                  value={selectedEventId}
                  on:change={(e) => handleEventChange(e.currentTarget.value)}
                  disabled={isEventDropdownLoading}
                  class="appearance-none px-3 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed min-w-[200px]"
                >
                  <option value="">All Events</option>
                  {#each events as event}
                    <option value={event.id}>{event.title}</option>
                  {/each}
                </select>
                <div class="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                  {#if isEventDropdownLoading}
                    <svg class="animate-spin h-5 w-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  {:else}
                    <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  {/if}
                </div>
              </div>
              
              <!-- Bulk Actions -->
              {#if selectedVendors.length > 0}
                <div class="flex space-x-2">
                  <button
                    on:click={() => handleBulkAction('suspend')}
                    class="px-3 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 transition-colors text-sm"
                  >
                    🚫 Suspend ({selectedVendors.length})
                  </button>
                  <button
                    on:click={clearVendorSelection}
                    class="px-3 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 transition-colors text-sm"
                  >
                    ✖️ Clear
                  </button>
                </div>
              {/if}
            </div>
            
            <div class="flex items-center space-x-4">
              {#if filteredApplications.length > 0}
                <button
                  on:click={selectedVendors.length === paginatedApplications.length ? clearVendorSelection : selectAllVendors}
                  class="text-sm text-blue-600 hover:text-blue-800 transition-colors"
                >
                  {selectedVendors.length === paginatedApplications.length ? 'Deselect All' : 'Select All'}
                </button>
              {/if}
              <div class="text-sm text-gray-500">
                {filteredApplications.length} approved vendors
              </div>
            </div>
          </div>
        </div>

        <!-- Approved Vendors List -->
        <div class="bg-white shadow rounded-lg overflow-hidden">
          {#if paginatedApplications.length === 0}
            <div class="text-center py-12">
              <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <h3 class="mt-4 text-lg font-medium text-gray-900">No approved vendors found</h3>
              <p class="mt-2 text-sm text-gray-500">No vendors have been approved yet, or try adjusting your event filter.</p>
            </div>
          {:else}
            <!-- Table Header -->
            <div class="bg-gray-50 px-6 py-3 border-b border-gray-200">
              <div class="flex items-center">
                <div class="flex items-center mr-4">
                  <input
                    type="checkbox"
                    checked={selectedVendors.length === paginatedApplications.length && paginatedApplications.length > 0}
                    on:change={() => selectedVendors.length === paginatedApplications.length ? clearVendorSelection() : selectAllVendors()}
                    class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </div>
                <div class="grid grid-cols-4 gap-4 flex-1 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <div>Vendor Details</div>
                  <div>Business Info</div>
                  <div>Event & Status</div>
                  <div class="text-right">Actions</div>
                </div>
              </div>
            </div>

            <!-- Vendor Rows -->
            <div class="divide-y divide-gray-200">
              {#each paginatedApplications as application}
                <div class="hover:bg-gray-50 transition-colors">
                  <!-- Main Row -->
                  <div class="px-6 py-4">
                    <div class="flex items-center">
                      <!-- Checkbox -->
                      <div class="flex items-center mr-4">
                        <input
                          type="checkbox"
                          checked={selectedVendors.includes(application.id)}
                          on:change={() => toggleVendorSelection(application.id)}
                          class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                      </div>

                      <!-- Content -->
                      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 flex-1">
                        <!-- Info Grid -->
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
                          <!-- Vendor Details -->
                          <div class="space-y-1">
                            <div class="flex items-center space-x-2">
                              <div class="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                                <svg class="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z"/>
                                </svg>
                              </div>
                              <h4 class="font-medium text-gray-900 text-sm">
                                {getVendorBusinessName(application.vendorData) || 'Business Name Not Provided'}
                              </h4>
                            </div>
                            {#key application.id}
                              {@const email = getDisplayEmail(application)}
                              {@const phone = getVendorPhone(application.vendorData)}
                              
                              {#if email && email !== 'Loading email...' && email !== 'No email available'}
                                <p class="text-xs text-gray-600">📧 {email}</p>
                              {/if}
                              {#if phone}
                                <p class="text-xs text-gray-600">📱 {phone}</p>
                              {/if}
                            {/key}
                          </div>

                          <!-- Business Info -->
                          <div class="space-y-1">
                            {#key application.id}
                              {@const businessType = getVendorBusinessType(application.vendorData)}
                              {@const contactName = getVendorName(application.vendorData)}
                              
                              {#if businessType}
                                <p class="text-sm font-medium text-gray-900">{businessType}</p>
                              {/if}
                              {#if contactName}
                                <p class="text-xs text-gray-600">👤 {contactName}</p>
                              {/if}
                              {#if application.vendorData?.website}
                                <p class="text-xs">
                                  <a href={application.vendorData.website} target="_blank" class="text-blue-600 hover:underline">
                                    🌐 Website
                                  </a>
                                </p>
                              {/if}
                            {/key}
                          </div>

                          <!-- Event & Status -->
                          <div class="space-y-1">
                            <p class="text-sm font-medium text-gray-900">
                              {events.find(e => e.id === application.eventId)?.title || 'Unknown Event'}
                            </p>
                            <div class="flex items-center space-x-2">
                              <span class="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800 border border-green-200">
                                ✅ Approved
                              </span>
                            </div>
                            <p class="text-xs text-gray-500">
                              Joined: {getJoinedDate(application)}
                            </p>
                          </div>
                        </div>

                        <!-- Actions -->
                        <div class="flex flex-wrap justify-start lg:justify-end gap-2 lg:flex-shrink-0">
                          <button
                            on:click={() => viewFullApplication(application)}
                            class="px-3 py-1.5 bg-indigo-100 text-indigo-700 text-xs rounded-md hover:bg-indigo-200 transition-colors font-medium whitespace-nowrap"
                          >
                            📋 View Full
                          </button>
                          
                          <!-- Email Status/Action -->
                          {#await getEmailStatus(application.id, 'approval') then approvalEmailStatus}
                            {#if approvalEmailStatus.sent}
                              <span
                                class="px-3 py-1.5 bg-green-100 text-green-700 text-xs rounded-md font-medium whitespace-nowrap"
                                title="Approval email sent on {approvalEmailStatus.timestamp ? new Date(approvalEmailStatus.timestamp).toLocaleDateString() : 'Unknown date'}"
                              >
                                📧 ✅ Email Sent
                              </span>
                            {:else}
                              <button
                                on:click={() => sendApprovalEmailForVendor(application)}
                                class="px-3 py-1.5 bg-orange-100 text-orange-700 text-xs rounded-md hover:bg-orange-200 transition-colors font-medium whitespace-nowrap"
                                title="Click to send approval email"
                              >
                                📧 ⚠️ Send Email
                              </button>
                            {/if}
                          {/await}
                          
                          <button
                            on:click={() => openStatusChangeDialog(application, 'suspend')}
                            class="px-3 py-1.5 bg-yellow-100 text-yellow-700 text-xs rounded-md hover:bg-yellow-200 transition-colors font-medium whitespace-nowrap"
                          >
                            🚫 Suspend
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Expanded Details -->
                  {#if showVendorDetails === application.id}
                    <div class="px-6 pb-4 bg-gray-50 border-t border-gray-200">
                      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
                        <!-- Complete Contact Information -->
                        <div class="space-y-3">
                          <h5 class="font-medium text-gray-900 text-sm border-b border-gray-300 pb-1">📞 Contact Information</h5>
                          {#key application.id}
                            {@const email = getDisplayEmail(application)}
                            {@const phone = getVendorPhone(application.vendorData)}
                            {@const contactPerson = getVendorName(application.vendorData)}
                            
                            <div class="space-y-2 text-xs">
                              {#if email && email !== 'Loading email...' && email !== 'No email available'}
                                <p><span class="font-medium">Email:</span> {email}</p>
                              {/if}
                              {#if phone}
                                <p><span class="font-medium">Phone:</span> {phone}</p>
                              {/if}
                              {#if contactPerson}
                                <p><span class="font-medium">Contact Person:</span> {contactPerson}</p>
                              {/if}
                              {#if application.vendorData?.website}
                                <p><span class="font-medium">Website:</span> 
                                  <a href={application.vendorData.website} target="_blank" class="text-blue-600 hover:underline ml-1">
                                    {application.vendorData.website}
                                  </a>
                                </p>
                              {/if}
                              
                              {#if !email && !phone && !contactPerson && !application.vendorData?.website}
                                <p class="text-gray-500 italic text-xs">No contact information provided</p>
                              {/if}
                            </div>
                          {/key}
                        </div>

                        <!-- Business Details -->
                        <div class="space-y-3">
                          <h5 class="font-medium text-gray-900 text-sm border-b border-gray-300 pb-1">🏢 Business Details</h5>
                          {#key application.id}
                            {@const businessType = getVendorBusinessType(application.vendorData)}
                            
                            <div class="space-y-2 text-xs">
                              {#if businessType}
                                <p><span class="font-medium">Type:</span> {businessType}</p>
                              {/if}
                              {#if application.vendorData?.description}
                                <p><span class="font-medium">Description:</span></p>
                                <p class="text-gray-600 bg-white p-2 rounded border text-xs">
                                  {application.vendorData.description}
                                </p>
                              {/if}
                              
                              {#if !businessType && !application.vendorData?.description}
                                <p class="text-gray-500 italic text-xs">No business details provided</p>
                              {/if}
                            </div>
                          {/key}
                        </div>

                        <!-- Application History -->
                        <div class="space-y-3">
                          <h5 class="font-medium text-gray-900 text-sm border-b border-gray-300 pb-1">📋 Application History</h5>
                          <div class="space-y-2 text-xs">
                            <p><span class="font-medium">Application ID:</span> {application.id}</p>
                            <p><span class="font-medium">Submitted:</span> {getSubmittedDate(application)} {getSubmittedTime(application)}</p>
                            <p><span class="font-medium">Status:</span> 
                              <span class="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium">Approved</span>
                            </p>
                            {#if application.reviewedAt}
                              <p><span class="font-medium">Approved:</span> {getReviewedDate(application)} {getReviewedTime(application)}</p>
                            {/if}
                            {#if application.notes}
                              <p><span class="font-medium">Notes:</span></p>
                              <p class="text-gray-600 bg-white p-2 rounded border text-xs">{application.notes}</p>
                            {/if}
                          </div>
                        </div>
                      </div>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Pagination -->
        {#if totalPages > 1}
          <div class="bg-white px-6 py-3 rounded-lg shadow flex items-center justify-between">
            <div class="text-sm text-gray-500">
              Page {currentPage} of {totalPages}
            </div>
            <div class="flex space-x-2">
              <button
                on:click={() => currentPage = Math.max(1, currentPage - 1)}
                disabled={currentPage === 1}
                class="px-3 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
                disabled={currentPage === totalPages}
                class="px-3 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        {/if}
      </div>

    {:else if activeTab === 'applications'}
      <!-- Pending Applications Tab -->
      <div class="space-y-6">
        <!-- Filters for Applications -->
        <div class="bg-white p-6 rounded-lg shadow">
          <div class="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
            <div class="flex space-x-4">
              <div class="relative">
                <select
                  value={selectedEventId}
                  on:change={(e) => handleEventChange(e.currentTarget.value)}
                  disabled={isEventDropdownLoading}
                  class="appearance-none px-3 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed min-w-[200px]"
                >
                  <option value="">All Events</option>
                  {#each events as event}
                    <option value={event.id}>{event.title}</option>
                  {/each}
                </select>
                <div class="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                  {#if isEventDropdownLoading}
                    <svg class="animate-spin h-5 w-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  {:else}
                    <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  {/if}
                </div>
              </div>
              
              <select
                class="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Sort by: Newest First</option>
                <option value="oldest">Sort by: Oldest First</option>
                <option value="business">Sort by: Business Name</option>
              </select>
            </div>
            
            <div class="text-sm text-gray-500">
              {applications.filter(app => app.status === 'pending').length} pending applications
            </div>
          </div>
        </div>

        <!-- Pending Applications List -->
        <div class="space-y-4">
          {#if applications.filter(app => app.status === 'pending' && (!selectedEventId || app.eventId === selectedEventId)).length === 0}
            <div class="bg-white rounded-lg shadow p-12 text-center">
              <svg class="mx-auto h-16 w-16 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <h3 class="mt-4 text-xl font-medium text-gray-900">No Pending Applications</h3>
              <p class="mt-2 text-gray-500">All caught up! No vendor applications awaiting review.</p>
            </div>
          {:else}
            {#each applications.filter(app => app.status === 'pending' && (!selectedEventId || app.eventId === selectedEventId)) as application}
              <div class="bg-white rounded-lg shadow hover:shadow-md transition-shadow overflow-hidden">
                <div class="p-6">
                  <div class="flex items-start justify-between">
                    <div class="flex-1">
                      <!-- Header Info -->
                      <div class="flex items-center space-x-3 mb-4">
                        <div class="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                          <svg class="w-6 h-6 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z"/>
                          </svg>
                        </div>
                        <div>
                          <h3 class="text-xl font-semibold text-gray-900">
                            {getVendorBusinessName(application.vendorData)}
                          </h3>
                          <p class="text-sm text-gray-500">
                            Applied {getSubmittedDate(application)} • 
                            {events.find(e => e.id === application.eventId)?.title || 'Unknown Event'}
                          </p>
                        </div>
                      </div>

                      <!-- Application Details Grid -->
                      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
                        {#key application.id}
                          {@const email = getDisplayEmail(application)}
                          {@const phone = getVendorPhone(application.vendorData)}
                          {@const contactName = getVendorName(application.vendorData)}
                          {@const businessType = getVendorBusinessType(application.vendorData)}
                          
                          <div class="space-y-2">
                            <h4 class="font-medium text-gray-900">Contact Information</h4>
                            {#if email && email !== 'Loading email...' && email !== 'No email available'}
                              <p class="text-sm text-gray-600">📧 {email}</p>
                            {/if}
                            {#if phone}
                              <p class="text-sm text-gray-600">📱 {phone}</p>
                            {/if}
                            {#if contactName}
                              <p class="text-sm text-gray-600">👤 {contactName}</p>
                            {/if}
                            {#if !email && !phone && !contactName}
                              <p class="text-sm text-gray-500 italic">No contact information</p>
                            {/if}
                          </div>
                          
                          <div class="space-y-2">
                            <h4 class="font-medium text-gray-900">Business Details</h4>
                            {#if businessType}
                              <p class="text-sm text-gray-600">🏢 {businessType}</p>
                            {/if}
                            {#if application.vendorData?.description}
                              <p class="text-sm text-gray-600">📝 {application.vendorData.description.slice(0, 60)}...</p>
                            {/if}
                            {#if application.vendorData?.website}
                              <p class="text-sm text-gray-600">🌐 <a href={application.vendorData.website} target="_blank" class="text-blue-600 hover:underline">Website</a></p>
                            {/if}
                            {#if !businessType && !application.vendorData?.description && !application.vendorData?.website}
                              <p class="text-sm text-gray-500 italic">No business details</p>
                            {/if}
                          </div>
                        {/key}
                        
                        <div class="space-y-2">
                          <h4 class="font-medium text-gray-900">Additional Info</h4>
                          <p class="text-sm text-gray-600">🆔 Application ID: {application.id.slice(-8)}</p>
                          <p class="text-sm text-gray-600">⏰ Time: {getSubmittedTime(application)}</p>
                          <p class="text-sm text-gray-600">📋 Form: {application.formId?.slice(-6) || 'Standard'}</p>
                        </div>
                      </div>

                      <!-- Action Buttons -->
                      <div class="flex items-center space-x-3 pt-4 border-t border-gray-200">
                        <button
                          on:click={() => viewFullApplication(application)}
                          class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-medium"
                        >
                          📋 View Full Application
                        </button>
                        <button
                          on:click={() => openStatusChangeDialog(application, 'approve')}
                          class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors font-medium"
                        >
                          ✅ Approve
                        </button>
                        <button
                          on:click={() => openStatusChangeDialog(application, 'reject')}
                          class="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors font-medium"
                        >
                          ❌ Reject
                        </button>
                      </div>
                    </div>
                    
                    <!-- Priority Badge -->
                    <div class="ml-6">
                      <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-yellow-100 text-yellow-800">
                        🔔 Pending Review
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            {/each}
          {/if}
        </div>
      </div>

    {:else if activeTab === 'rejected'}
      <!-- Rejected/Suspended Vendors Tab -->
      <div class="space-y-6">
        <!-- Filters and Actions -->
        <div class="bg-white p-6 rounded-lg shadow">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
            <div class="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4">
              <div class="relative">
                <select
                  value={selectedEventId}
                  on:change={(e) => handleEventChange(e.currentTarget.value)}
                  disabled={isEventDropdownLoading}
                  class="appearance-none px-3 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed min-w-[200px]"
                >
                  <option value="">All Events</option>
                  {#each events as event}
                    <option value={event.id}>{event.title}</option>
                  {/each}
                </select>
                <div class="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                  {#if isEventDropdownLoading}
                    <svg class="animate-spin h-5 w-5 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  {:else}
                    <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  {/if}
                </div>
              </div>
            </div>
            
            <div class="flex items-center space-x-4">
              <div class="text-sm text-gray-500">
                {filteredApplications.length} rejected/suspended vendors
              </div>
            </div>
          </div>
        </div>

        <!-- Rejected/Suspended Vendors List -->
        <div class="space-y-4">
          {#if loading}
            <div class="text-center py-8">
              <div class="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p class="mt-2 text-gray-600">Loading vendors...</p>
            </div>
          {:else if filteredApplications.length === 0}
            <div class="text-center py-12">
              <div class="w-24 h-24 mx-auto mb-4 text-gray-300">
                <svg fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
              </div>
              <h3 class="text-lg font-medium text-gray-900 mb-2">No Rejected/Suspended Vendors</h3>
              <p class="text-gray-600">No rejected or suspended vendors for the selected filters.</p>
            </div>
          {:else}
            {#each paginatedApplications as application (application.id)}
              <div class="bg-white rounded-lg shadow border border-gray-200">
                <div class="p-6">
                  <div class="flex items-start justify-between">
                    <div class="flex items-start space-x-4">
                      <!-- Status Badge -->
                      <div class="flex-shrink-0">
                        {#if application.status === 'rejected'}
                          <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-red-100 text-red-800">
                            ❌ Rejected
                          </span>
                        {:else if application.status === 'suspended'}
                          <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-yellow-100 text-yellow-800">
                            🚫 Suspended
                          </span>
                        {/if}
                      </div>

                      <!-- Vendor Info -->
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center space-x-3">
                          <h3 class="text-lg font-semibold text-gray-900 truncate">
                            {getVendorBusinessName(application.vendorData)}
                          </h3>
                          <span class="text-sm text-gray-500">
                            by {getVendorName(application.vendorData)}
                          </span>
                        </div>
                        
                        <div class="mt-2 flex items-center space-x-4 text-sm text-gray-600">
                          <span>📧 {getDisplayEmail(application)}</span>
                          <span>🎪 {getEventName(application.eventId)}</span>
                          <span>📅 {getSubmittedDate(application)}</span>
                          {#if application.reviewedAt}
                            <span>⏰ {application.status === 'rejected' ? 'Rejected' : 'Suspended'} on {getReviewedDate(application)}</span>
                          {/if}
                        </div>

                        <!-- Reason Display -->
                        {#if application.rejectionReason}
                          <div class="mt-3 p-3 bg-red-50 rounded-lg border border-red-200">
                            <h4 class="text-sm font-medium text-red-800 mb-1">Rejection Reason:</h4>
                            <p class="text-sm text-red-700">{application.rejectionReason}</p>
                          </div>
                        {/if}
                        
                        {#if application.suspensionReason}
                          <div class="mt-3 p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                            <h4 class="text-sm font-medium text-yellow-800 mb-1">Suspension Reason:</h4>
                            <p class="text-sm text-yellow-700">{application.suspensionReason}</p>
                          </div>
                        {/if}

                        <!-- Action Buttons -->
                        <div class="mt-4 flex items-center space-x-3">
                          {#if application.status === 'suspended'}
                            <button
                              on:click={() => openStatusChangeDialog(application, 'approve')}
                              class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors font-medium text-sm"
                            >
                              ✅ Reinstate
                            </button>
                          {:else if application.status === 'rejected'}
                            <button
                              on:click={() => openStatusChangeDialog(application, 'approve')}
                              class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors font-medium text-sm"
                            >
                              ✅ Approve
                            </button>
                          {/if}
                          
                          <button
                            on:click={() => viewFullApplication(application)}
                            class="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors font-medium text-sm"
                          >
                            📋 View Full Application
                          </button>
                          
                          <button
                            on:click={() => toggleVendorDetails(application.id)}
                            class="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors font-medium text-sm"
                          >
                            {showVendorDetails === application.id ? '📄 Hide Details' : '📋 Quick Info'}
                          </button>

                          <!-- Email Status Indicators -->
                          <div class="flex items-center space-x-2">
                            {#if application.status === 'rejected'}
                              {#await getEmailStatus(application.id, 'rejection') then emailStatus}
                                {#if emailStatus.sent}
                                  <span
                                    class="px-2 py-1 bg-red-100 text-red-700 text-xs rounded-md font-medium"
                                    title="Rejection email sent on {emailStatus.timestamp ? new Date(emailStatus.timestamp).toLocaleDateString() : 'Unknown date'}"
                                  >
                                    📧 ✅ Email Sent
                                  </span>
                                {:else}
                                  <span
                                    class="px-2 py-1 bg-orange-100 text-orange-700 text-xs rounded-md font-medium"
                                    title="Rejection email not sent"
                                  >
                                    📧 ⚠️ No Email
                                  </span>
                                {/if}
                              {/await}
                            {:else if application.status === 'suspended'}
                              {#await getEmailStatus(application.id, 'suspension') then emailStatus}
                                {#if emailStatus.sent}
                                  <span
                                    class="px-2 py-1 bg-yellow-100 text-yellow-700 text-xs rounded-md font-medium"
                                    title="Suspension email sent on {emailStatus.timestamp ? new Date(emailStatus.timestamp).toLocaleDateString() : 'Unknown date'}"
                                  >
                                    📧 ✅ Email Sent
                                  </span>
                                {:else}
                                  <span
                                    class="px-2 py-1 bg-orange-100 text-orange-700 text-xs rounded-md font-medium"
                                    title="Suspension email not sent"
                                  >
                                    📧 ⚠️ No Email
                                  </span>
                                {/if}
                              {/await}
                            {/if}
                          </div>
                        </div>

                        <!-- Expanded Details -->
                        {#if showVendorDetails === application.id}
                          <div class="mt-6 pt-6 border-t border-gray-200">
                            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              <div class="space-y-2">
                                <h4 class="font-medium text-gray-900">Contact Information</h4>
                                <p class="text-sm text-gray-600">📧 {getDisplayEmail(application)}</p>
                                <p class="text-sm text-gray-600">📱 {getVendorPhone(application.vendorData)}</p>
                                <p class="text-sm text-gray-600">👤 {getVendorName(application.vendorData)}</p>
                              </div>
                              
                              <div class="space-y-2">
                                <h4 class="font-medium text-gray-900">Business Details</h4>
                                <p class="text-sm text-gray-600">🏢 {getVendorBusinessType(application.vendorData)}</p>
                                <p class="text-sm text-gray-600">📝 {application.vendorData?.description?.slice(0, 60)}...</p>
                                {#if application.vendorData?.website}
                                  <p class="text-sm text-gray-600">🌐 <a href={application.vendorData.website} target="_blank" class="text-blue-600 hover:underline">Website</a></p>
                                {/if}
                              </div>
                              
                              <div class="space-y-2">
                                <h4 class="font-medium text-gray-900">Status History</h4>
                                <p class="text-sm text-gray-600">🆔 Application ID: {application.id.slice(-8)}</p>
                                <p class="text-sm text-gray-600">📅 Submitted: {getSubmittedDate(application)} {getSubmittedTime(application)}</p>
                                {#if application.reviewedAt}
                                  <p class="text-sm text-gray-600">⏰ {application.status === 'rejected' ? 'Rejected' : 'Suspended'}: {getReviewedDate(application)} {getReviewedTime(application)}</p>
                                {/if}
                              </div>
                            </div>

                            <!-- Email Status Section -->
                            <div class="mt-6 pt-4 border-t border-gray-200">
                              <h4 class="text-sm font-medium text-gray-700 mb-3">📧 Email Communications</h4>
                              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <!-- Status-specific Email Status -->
                                {#if application.status === 'rejected'}
                                  {#await getEmailStatus(application.id, 'rejection') then emailStatus}
                                    <div class="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-200">
                                      <div class="flex items-center space-x-2">
                                        <span class="text-red-600">❌</span>
                                        <span class="text-sm font-medium text-red-800">Rejection Email</span>
                                      </div>
                                      {#if emailStatus.sent}
                                        <div class="text-right">
                                          <span class="text-xs text-red-600 bg-red-100 px-2 py-1 rounded font-medium">
                                            ✓ Sent
                                          </span>
                                          <p class="text-xs text-red-600 mt-1">
                                            {emailStatus.timestamp ? new Date(emailStatus.timestamp).toLocaleDateString() : 'Unknown date'}
                                          </p>
                                        </div>
                                      {:else}
                                        <span class="text-xs text-red-500 font-medium">Not sent</span>
                                      {/if}
                                    </div>
                                  {/await}
                                {:else if application.status === 'suspended'}
                                  {#await getEmailStatus(application.id, 'suspension') then emailStatus}
                                    <div class="flex items-center justify-between p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                                      <div class="flex items-center space-x-2">
                                        <span class="text-yellow-600">🚫</span>
                                        <span class="text-sm font-medium text-yellow-800">Suspension Email</span>
                                      </div>
                                      {#if emailStatus.sent}
                                        <div class="text-right">
                                          <span class="text-xs text-yellow-600 bg-yellow-100 px-2 py-1 rounded font-medium">
                                            ✓ Sent
                                          </span>
                                          <p class="text-xs text-yellow-600 mt-1">
                                            {emailStatus.timestamp ? new Date(emailStatus.timestamp).toLocaleDateString() : 'Unknown date'}
                                          </p>
                                        </div>
                                      {:else}
                                        <span class="text-xs text-yellow-500 font-medium">Not sent</span>
                                      {/if}
                                    </div>
                                  {/await}
                                {/if}
                              </div>
                            </div>
                          </div>
                        {/if}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            {/each}
          {/if}
        </div>

        <!-- Pagination -->
        {#if totalPages > 1}
          <div class="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-lg shadow border border-gray-200">
            <div class="flex flex-1 justify-between sm:hidden">
              <button
                disabled={currentPage === 1}
                on:click={() => currentPage = Math.max(1, currentPage - 1)}
                class="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                disabled={currentPage === totalPages}
                on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
                class="relative ml-3 inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
            <div class="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
              <div>
                <p class="text-sm text-gray-700">
                  Showing <span class="font-medium">{(currentPage - 1) * pageSize + 1}</span>
                  to <span class="font-medium">{Math.min(currentPage * pageSize, filteredApplications.length)}</span>
                  of <span class="font-medium">{filteredApplications.length}</span>
                  results
                </p>
              </div>
              <div>
                <nav class="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                  <button
                    disabled={currentPage === 1}
                    on:click={() => currentPage = Math.max(1, currentPage - 1)}
                    class="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span class="sr-only">Previous</span>
                    <svg class="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fill-rule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clip-rule="evenodd" />
                    </svg>
                  </button>
                  
                  {#each Array(totalPages) as _, i}
                    <button
                      on:click={() => currentPage = i + 1}
                      class={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                        currentPage === i + 1
                          ? 'z-10 bg-blue-50 border-blue-500 text-blue-600'
                          : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      {i + 1}
                    </button>
                  {/each}
                  
                  <button
                    disabled={currentPage === totalPages}
                    on:click={() => currentPage = Math.min(totalPages, currentPage + 1)}
                    class="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span class="sr-only">Next</span>
                    <svg class="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd" />
                    </svg>
                  </button>
                </nav>
              </div>
            </div>
          </div>
        {/if}
      </div>

    {:else if activeTab === 'forms'}
      <!-- Registration Forms Tab - Integrated VendorFormBuilder -->
      <div class="space-y-6">
        <VendorFormBuilder
          eventId={selectedEventId}
          showEventSelector={true}
          compactMode={false}
          on:saved={() => {
            loadEventForms();
            toast.success('Form saved successfully');
          }}
        />
      </div>

    {/if}
  </div>
</div>

<!-- Status Change Dialog -->
{#key statusChangeDialog.action}
<VendorStatusChangeDialog
  bind:isOpen={statusChangeDialog.isOpen}
  action={statusChangeDialog.action}
  vendorName={statusChangeDialog.vendorName}
  businessName={statusChangeDialog.businessName}
  eventName={statusChangeDialog.eventName}
  isReinstatement={statusChangeDialog.isReinstatement}
  on:confirm={handleStatusChangeConfirm}
  on:cancel={handleStatusChangeCancel}
/>
{/key}

<!-- Email Confirmation Dialog -->
<EmailConfirmationDialog
  bind:isOpen={emailConfirmationDialog.isOpen}
  emailType={emailConfirmationDialog.emailType}
  vendorName={emailConfirmationDialog.vendorName}
  businessName={emailConfirmationDialog.businessName}
  eventName={emailConfirmationDialog.eventName}
  isResend={emailConfirmationDialog.isResend}
  on:confirm={handleEmailConfirm}
  on:cancel={handleEmailCancel}
/>

<!-- Vendor Flow Info Modal -->
<VendorFlowInfoModal
  bind:isOpen={showInfoModal}
  on:close={() => showInfoModal = false}
/>

<!-- Vendor Application Viewer Modal -->
<VendorApplicationViewer
  bind:isOpen={applicationViewer.isOpen}
  application={applicationViewer.application}
  event={applicationViewer.event}
  on:close={closeApplicationViewer}
/>

<style>
  /* Custom scrollbar for better UX */
  :global(.overflow-y-auto::-webkit-scrollbar) {
    width: 6px;
  }
  
  :global(.overflow-y-auto::-webkit-scrollbar-track) {
    background: #f1f1f1;
    border-radius: 3px;
  }
  
  :global(.overflow-y-auto::-webkit-scrollbar-thumb) {
    background: #c1c1c1;
    border-radius: 3px;
  }
  
  :global(.overflow-y-auto::-webkit-scrollbar-thumb:hover) {
    background: #a8a8a8;
  }
</style>