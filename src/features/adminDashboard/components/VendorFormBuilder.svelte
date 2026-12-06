<!-- src/features/adminDashboard/components/VendorFormBuilder.svelte -->
<script lang="ts">
  import { onMount, onDestroy, createEventDispatcher, tick } from 'svelte';
  import { vendorFormBuilderService } from '../services/vendorFormService';
  import { eventService } from '$features/events/services/eventService';
  import { toast } from 'svelte-sonner';
  import { auth } from '$lib/firebase';
  import type { VendorRegistrationForm, FormSubmission } from '../types/vendorForm';
  import type { AppEvent } from '$features/shared/types/event';

  const dispatch = createEventDispatcher();

  export let eventId: string = '';
  export let showEventSelector: boolean = true;
  export let compactMode: boolean = false;

  let events: AppEvent[] = [];
  let selectedEventId = eventId;
  let formTemplates: VendorRegistrationForm[] = [];
  let activeTemplate: VendorRegistrationForm | null = null;
  let isEditing = false;
  let isLoading = false;
  let previewMode = false;
  let previewTemplate: VendorRegistrationForm | null = null;
  let showPreviewModal = false;
  let fullscreenMode = false;



  // Form configuration fields
  let formAvailableDate: string = '';
  let autoCloseDate: Date | null = null;
  let formCloseDate: string = ''; // User-editable close date

  // Control body overflow when modal or editor is open
  $: {
    if (typeof document !== 'undefined') {
      if (showPreviewModal || (isEditing && fullscreenMode)) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    }
  }

  // Auto-close forms that have reached their closing date
  function checkAndAutoCloseForms() {
    const now = new Date();
    
    formTemplates.forEach(async (template) => {
      if (template.isActive && 
          template.autoCloseEnabled !== false && 
          template.registrationClosesAt) {
        
        let closeDate: Date;
        
        // Handle different date formats
        if (template.registrationClosesAt && typeof template.registrationClosesAt === 'object' && 'seconds' in template.registrationClosesAt) {
          closeDate = new Date((template.registrationClosesAt as any).seconds * 1000);
        } else if (template.registrationClosesAt instanceof Date) {
          closeDate = template.registrationClosesAt;
        } else if (typeof template.registrationClosesAt === 'string') {
          closeDate = new Date(template.registrationClosesAt);
        } else {
          return; // Skip if date format is unknown
        }
        
        if (now >= closeDate) {
          try {
            console.log(`Auto-closing form "${template.title}" - closing date reached`);
            await vendorFormBuilderService.updateFormTemplate(template.id, { 
              isActive: false,
              updatedAt: new Date()
            });
            
            // Refresh form templates to reflect the change
            await loadFormTemplates();
            
            toast.info(`Form "${template.title}" automatically closed due to registration deadline`);
          } catch (error) {
            console.error('Error auto-closing form:', error);
          }
        }
      }
    });
  }

  // Run auto-close check every minute
  let autoCloseInterval: NodeJS.Timeout;
  
  $: if (formTemplates.length > 0) {
    // Clear existing interval
    if (autoCloseInterval) {
      clearInterval(autoCloseInterval);
    }
    
    // Check immediately
    checkAndAutoCloseForms();
    
    // Set up recurring check every minute
    autoCloseInterval = setInterval(checkAndAutoCloseForms, 60000);
  }

  // Helper function to format dates properly (handles Firestore Timestamps and regular dates)
  function formatDate(date: any): string {
    if (!date) return 'Date unavailable';
    
    try {
      let jsDate: Date;
      
      // Handle Firestore Timestamp
      if (date && typeof date === 'object' && date.seconds) {
        jsDate = new Date(date.seconds * 1000);
      }
      // Handle regular Date object
      else if (date instanceof Date) {
        jsDate = date;
      }
      // Handle ISO string
      else if (typeof date === 'string') {
        jsDate = new Date(date);
      }
      // Handle numeric timestamp
      else if (typeof date === 'number') {
        jsDate = new Date(date);
      }
      else {
        return 'Invalid date';
      }
      
      return jsDate.toLocaleDateString() + ' ' + jsDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (error) {
      console.error('Date formatting error:', error);
      return 'Date unavailable';
    }
  }

  // Survey Creator Instance
  let creator: any = null; // SurveyCreator type loaded dynamically
  let surveyModel: any = null; // Model type loaded dynamically
  let creatorContainer: HTMLDivElement;
  let surveyContainer: HTMLDivElement;

  // Default survey JSON
  const defaultSurveyJson = {
    title: 'Vendor Registration Form',
    description: 'Please complete this form to apply as a vendor',
    logoPosition: "right",
    pages: [{
      name: "page1",
      elements: [{
        type: "text",
        name: "businessName",
        title: "Business Name",
        isRequired: true,
        maxLength: 100
      }, {
        type: "text",
        name: "contactPerson",
        title: "Contact Person",
        isRequired: true
      }, {
        type: "text",
        name: "email",
        title: "Email Address",
        isRequired: true,
        inputType: "email"
      }]
    }]
  };

  onMount(async () => {
    await loadEvents();
    if (eventId) {
      await loadFormTemplates();
    }
  });

  onDestroy(() => {
    // Restore body overflow when component is destroyed
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
    
    // Clean up auto-close interval
    if (autoCloseInterval) {
      clearInterval(autoCloseInterval);
    }
  });

  // Survey rendering is handled manually in respective functions

  async function initializeSurveyCreator() {
    if (!creatorContainer) {
      console.warn('Creator container not available');
      return;
    }

    try {
      // Dynamically import survey modules to avoid loading issues
      const [{ SurveyCreator }, surveyCore, surveyCreatorCore] = await Promise.all([
        import('survey-creator-js'),
        import('survey-core/survey-core.min.css'),
        import('survey-creator-core/survey-creator-core.min.css')
      ]);
      
      // Clear any existing content
      creatorContainer.innerHTML = '';
      
      // Survey Creator Configuration
      const options = {
        showLogicTab: true,
        showTranslationTab: false,
        showThemeTab: true,
        showEmbededSurveyTab: false
      };
      
      // Initialize creator
      creator = new SurveyCreator(options);
      
      // If you have a license key, set it here:
      // creator.setLicenseKey("YOUR_LICENSE_KEY");
      
      creator.text = JSON.stringify(defaultSurveyJson);
      creator.isAutoSave = false; // Disable auto-save to prevent conflicts
      
      // Render the creator
      creator.render(creatorContainer);
      
      console.log('✅ Survey Creator initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Survey Creator:', error);
      toast.error('Failed to initialize form builder. Please refresh the page.');
    }
  }

  async function loadEvents() {
    isLoading = true;
    try {
      events = await eventService.getAllEvents();
    } catch (error) {
      toast.error('Failed to load events');
      console.error('Error loading events:', error);
    } finally {
      isLoading = false;
    }
  }

  async function loadFormTemplates() {
    if (!selectedEventId) return;
    
    isLoading = true;
    try {
      formTemplates = await vendorFormBuilderService.getFormsByEvent(selectedEventId);
    } catch (error) {
      toast.error('Failed to load form templates');
      console.error('Error loading form templates:', error);
    } finally {
      isLoading = false;
    }
  }

  $: if (selectedEventId) {
    loadFormTemplates();
  }

  async function createNewForm() {
    activeTemplate = null;
    isEditing = true;
    fullscreenMode = true;
    
    // Initialize form configuration fields for new form
    formAvailableDate = new Date().toISOString().slice(0, 16); // Default to now
    autoCloseDate = null; // Will be calculated when event is selected
    formCloseDate = ''; // Will be set when auto close date is calculated
    
    // Calculate auto close date for the selected event
    if (selectedEventId) {
      const calculatedDate = await calculateAutoCloseDate(selectedEventId);
      autoCloseDate = calculatedDate;
      if (calculatedDate) {
        formCloseDate = calculatedDate.toISOString().slice(0, 16);
        console.log('📅 Default close date set to:', formCloseDate, '(48h before event)');
      }
    }
    
    // Initialize creator on next tick to ensure DOM is ready
    setTimeout(() => {
      if (creator) {
        creator.text = JSON.stringify(defaultSurveyJson);
      } else {
        initializeSurveyCreator();
      }
    }, 0);
  }

  function editForm(template: VendorRegistrationForm) {
    console.log('🔧 Editing form:', template.title, template.id);
    
    if (!template || !template.schema) {
      toast.error('Invalid template data');
      return;
    }
    
    // Close preview modal if open
    showPreviewModal = false;
    previewTemplate = null;
    previewMode = false;
    
    // Set state for editing
    activeTemplate = template;
    isEditing = true;
    fullscreenMode = true;
    
    // Load form configuration fields
    if (template.availableFrom) {
      try {
        // Convert to datetime-local format
        const date = template.availableFrom instanceof Date 
          ? template.availableFrom 
          : new Date(template.availableFrom);
        
        // Check if the date is valid
        if (!isNaN(date.getTime())) {
          formAvailableDate = date.toISOString().slice(0, 16);
        } else {
          // Invalid date, default to current time
          formAvailableDate = new Date().toISOString().slice(0, 16);
        }
      } catch (error) {
        console.error('Error parsing available date:', error);
        formAvailableDate = new Date().toISOString().slice(0, 16);
      }
    } else {
      // Default to current time if no available date is set
      formAvailableDate = new Date().toISOString().slice(0, 16);
    }
    
    // Update auto close date for display
    if (template.registrationClosesAt) {
      try {
        const closeDate = template.registrationClosesAt instanceof Date 
          ? template.registrationClosesAt 
          : new Date(template.registrationClosesAt);
        
        // Check if the date is valid
        if (!isNaN(closeDate.getTime())) {
          autoCloseDate = closeDate;
          formCloseDate = closeDate.toISOString().slice(0, 16);
        } else {
          // Invalid date, calculate default
          autoCloseDate = null;
          formCloseDate = '';
        }
      } catch (error) {
        console.error('Error parsing registration close date:', error);
        autoCloseDate = null;
        formCloseDate = '';
      }
    } else {
      autoCloseDate = null;
      formCloseDate = '';
    }
    
    // Ensure creator is properly initialized with the template data
    setTimeout(async () => {
      await tick(); // Wait for DOM updates
      
      try {
        // Destroy existing creator if it exists
        if (creator) {
          creator = null;
        }
        
        // Initialize fresh creator
        initializeSurveyCreator();
        
        // Wait a bit more for creator to be ready
        setTimeout(() => {
          if (creator && template.schema) {
            console.log('📝 Loading template schema into creator');
            creator.text = JSON.stringify(template.schema);
          } else {
            console.error('❌ Creator or schema not available');
          }
        }, 200);
        
      } catch (error) {
        console.error('Error initializing form editor:', error);
        toast.error('Failed to initialize form editor');
      }
    }, 50);
  }

  function cancelEdit() {
    console.log('🔄 Canceling edit mode');
    
    // Reset all editor states
    isEditing = false;
    previewMode = false;
    fullscreenMode = false;
    activeTemplate = null;
    showPreviewModal = false;
    previewTemplate = null;
    
    // Clean up creator instance
    if (creator) {
      creator = null;
    }
    
    // Clear survey model
    if (surveyModel) {
      surveyModel = null;
    }
    
    dispatch('close');
  }

  async function togglePreview() {
    if (previewMode) {
      previewMode = false;
    } else {
      if (creator) {
        try {
          const { Model } = await import('survey-core');
          const surveyJson = JSON.parse(creator.text);
          surveyModel = new Model(surveyJson);
          previewMode = true;
          await tick(); // Wait for DOM update
          if (surveyContainer && surveyModel) {
            surveyContainer.innerHTML = '';
            surveyModel.render(surveyContainer);
          }
        } catch (error) {
          toast.error('Invalid form configuration');
          console.error('Preview error:', error);
        }
      }
    }
  }

  // Calculate automatic registration closing date based on event schedule
  async function calculateAutoCloseDate(eventId: string): Promise<Date | null> {
    try {
      const selectedEvent = events.find(event => event.id === eventId);
      if (!selectedEvent || !selectedEvent.startDate) {
        return null;
      }
      
      // Set registration to close 48 hours before event starts
      const eventStartDate = new Date(selectedEvent.startDate);
      const closeDate = new Date(eventStartDate.getTime() - (48 * 60 * 60 * 1000)); // 48 hours before
      
      // Ensure close date is not in the past
      const now = new Date();
      if (closeDate <= now) {
        // If calculated date is in the past, set it to 24 hours from now
        return new Date(now.getTime() + (24 * 60 * 60 * 1000));
      }
      
      return closeDate;
    } catch (error) {
      console.error('Error calculating auto close date:', error);
      return null;
    }
  }

  async function saveForm() {
    console.log('💾 Save Form - Starting validation', {
      selectedEventId,
      formAvailableDate,
      formCloseDate,
      hasCreator: !!creator
    });

    if (!selectedEventId) {
      toast.error('Please select an event');
      console.error('❌ No event selected');
      return;
    }

    if (!creator) {
      toast.error('Form creator not initialized');
      console.error('❌ Creator not initialized');
      return;
    }

    // Validate required fields
    if (!formAvailableDate) {
      toast.error('Please set the Available Date for the form');
      console.error('❌ No available date set');
      return;
    }

    const availableDate = new Date(formAvailableDate);
    console.log('📅 Available date:', availableDate);

    // Validate close date if provided
    let closeDateToSave: Date | undefined;
    if (formCloseDate) {
      closeDateToSave = new Date(formCloseDate);
      if (closeDateToSave <= availableDate) {
        toast.error('Registration Close Date must be after the Available Date');
        return;
      }
    } else {
      // If no close date provided, calculate default (48 hours before event)
      const calculatedCloseDate = await calculateAutoCloseDate(selectedEventId);
      closeDateToSave = calculatedCloseDate || undefined;
    }

    isLoading = true;
    
    try {
      const surveyJson = JSON.parse(creator.text);
      
      // Deep sanitization using JSON parse/stringify to remove non-serializable data
      // This removes functions, undefined values, and handles circular references
      const sanitizedSchema = JSON.parse(JSON.stringify(surveyJson));
      
      // Check for large base64 images that would exceed Firestore limits (1MB document size)
      const schemaString = JSON.stringify(sanitizedSchema);
      const schemaSizeKB = new Blob([schemaString]).size / 1024;
      
      if (schemaSizeKB > 900) { // Firestore limit is 1MB, leaving buffer for other fields
        toast.error(`Form is too large to save (${Math.round(schemaSizeKB)}KB). Please use image URLs instead of uploading images directly, or reduce the number of images.`);
        console.error('❌ Form exceeds Firestore size limit:', {
          sizeKB: Math.round(schemaSizeKB),
          limit: '1MB'
        });
        isLoading = false;
        return;
      }
      
      if (schemaSizeKB > 500) {
        console.warn('⚠️ Form is getting large:', Math.round(schemaSizeKB), 'KB');
      }
      
      // Create complete form data with all required properties
      const formData: Omit<VendorRegistrationForm, 'id' | 'createdAt' | 'updatedAt'> = {
        eventId: selectedEventId,
        title: surveyJson.title || 'Vendor Registration Form',
        description: surveyJson.description || '',
        schema: sanitizedSchema,
        settings: {
          showProgressBar: true,
          showQuestionNumbers: true,
          requiredText: '*',
          completedHtml: '<h3>Thank you for your application!</h3><p>We will review your submission and contact you shortly.</p>'
        },
        isActive: true,
        availableFrom: new Date(formAvailableDate),
        registrationClosesAt: closeDateToSave,
        autoCloseEnabled: true,
        createdBy: auth.currentUser?.uid || 'anonymous',
        disclaimer: '',
        eventDetails: {
          name: '',
          dates: '',
          time: '',
          venue: '',
          theme: ''
        },
        categoriesAccepted: [],
        totalBooths: 0,
        boothPackages: [],
        rentalPrices: [],
        termsConditions: [],
        paymentInfo: '',
        formDueDate: '',
        paymentDueDate: '',
        contactInfo: '',
        sections: [],
        fields: []
      };

      let result;
      if (activeTemplate && activeTemplate.id) {
        // For update, use Partial<VendorRegistrationForm> and ensure eventId is included
        const updateData: Partial<VendorRegistrationForm> = {
          title: surveyJson.title || 'Vendor Registration Form',
          description: surveyJson.description || '',
          schema: sanitizedSchema,
          settings: {
            showProgressBar: true,
            showQuestionNumbers: true,
            requiredText: '*',
            completedHtml: '<h3>Thank you for your application!</h3><p>We will review your submission and contact you shortly.</p>'
          },
          eventId: selectedEventId,
          availableFrom: new Date(formAvailableDate),
          registrationClosesAt: closeDateToSave
        };
        console.log('Updating form with ID:', activeTemplate.id);
        result = await vendorFormBuilderService.updateFormTemplate(activeTemplate.id, updateData);
      } else {
        console.log('Creating new form');
        result = await vendorFormBuilderService.createFormTemplate(formData);
      }

      if (result.success) {
        const action = (activeTemplate && activeTemplate.id) ? 'updated' : 'created';
        toast.success(`Form ${action} successfully`);
        await loadFormTemplates();
        if (compactMode) {
          dispatch('saved', { formId: result.id || activeTemplate?.id });
        }
        cancelEdit();
      } else {
        const action = (activeTemplate && activeTemplate.id) ? 'update' : 'create';
        toast.error(`Failed to ${action} form: ${result.error || 'Unknown error'}`);
        console.error('Save operation failed:', result);
      }
    } catch (error) {
      toast.error('Error saving form');
      console.error('Save error:', error);
    } finally {
      isLoading = false;
    }
  }

  async function toggleFormActive(template: VendorRegistrationForm) {
    // If deactivating an active form, allow it directly
    if (template.isActive) {
      await deactivateForm(template);
      return;
    }
    
    // If activating a form, check for existing active forms
    const activeForms = formTemplates.filter(t => t.isActive && t.id !== template.id);
    
    if (activeForms.length > 0) {
      // There's already an active form - prevent activation and show message
      toast.error(`Please deactivate "${activeForms[0].title}" first before activating this form. Only one form can be active at a time.`);
      return;
    } else {
      // No active forms, safe to activate
      await activateForm(template);
    }
  }

  async function activateForm(template: VendorRegistrationForm) {
    try {
      const result = await vendorFormBuilderService.updateFormTemplate(template.id, { 
        isActive: true,
        updatedAt: new Date()
      });
      
      if (result.success) {
        toast.success(`Form "${template.title}" activated`);
        await loadFormTemplates();
      } else {
        toast.error('Failed to activate form');
      }
    } catch (error) {
      toast.error('Error activating form');
      console.error('Activate form error:', error);
    }
  }

  async function deactivateForm(template: VendorRegistrationForm) {
    try {
      const result = await vendorFormBuilderService.updateFormTemplate(template.id, { 
        isActive: false,
        updatedAt: new Date()
      });
      
      if (result.success) {
        toast.success(`Form "${template.title}" deactivated`);
        await loadFormTemplates();
      } else {
        toast.error('Failed to deactivate form');
      }
    } catch (error) {
      toast.error('Error deactivating form');
      console.error('Deactivate form error:', error);
    }
  }



  async function deleteForm(template: VendorRegistrationForm) {
    if (!confirm('Are you sure you want to delete this form? This action cannot be undone.')) {
      return;
    }

    try {
      const result = await vendorFormBuilderService.deleteFormTemplate(template.id);
      
      if (result.success) {
        toast.success('Form deleted successfully');
        await loadFormTemplates();
      } else {
        toast.error('Failed to delete form');
      }
    } catch (error) {
      toast.error('Error deleting form');
      console.error('Delete error:', error);
    }
  }

  function duplicateForm(template: VendorRegistrationForm) {
    activeTemplate = null;
    isEditing = true;
    fullscreenMode = true;
    // Initialize creator on next tick to ensure DOM is ready
    setTimeout(() => {
      if (creator) {
        const duplicatedSchema = {
          ...template.schema,
          title: `${template.title} (Copy)`
        };
        creator.text = JSON.stringify(duplicatedSchema);
      } else {
        initializeSurveyCreator();
      }
    }, 0);
  }

  async function previewForm(template: VendorRegistrationForm) {
    previewTemplate = template;
    showPreviewModal = true;
    try {
      const { Model } = await import('survey-core');
      surveyModel = new Model(template.schema);
      await tick(); // Wait for DOM update
      if (surveyContainer && surveyModel) {
        surveyContainer.innerHTML = '';
        surveyModel.render(surveyContainer);
      }
    } catch (error) {
      toast.error('Invalid form configuration');
      console.error('Preview error:', error);
    }
  }

  function closePreview() {
    showPreviewModal = false;
    previewTemplate = null;
    surveyModel = null;
    // Don't reset activeTemplate here - it should only be reset in cancelEdit
  }

  function editFromPreview() {
    if (previewTemplate) {
      // Store template reference before closing preview
      const templateToEdit = previewTemplate;
      
      // Close preview modal
      showPreviewModal = false;
      surveyModel = null;
      
      // Set active template and edit
      activeTemplate = templateToEdit;
      previewTemplate = null;
      
      // Edit the stored template
      editForm(templateToEdit);
    }
  }

  function enterFullscreen() {
    fullscreenMode = true;
  }

  function exitFullscreen() {
    fullscreenMode = false;
    if (!showPreviewModal) {
      cancelEdit();
    }
  }
</script>

<div class="space-y-6">
  <!-- Compact Mode -->
  {#if compactMode && !isEditing}
    <div class="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h3 class="text-lg font-semibold text-gray-900">Vendor Registration Forms</h3>
          <!-- Current Status Summary -->
          {#if formTemplates.length > 0}
            {@const activeForms = formTemplates.filter(t => t.isActive)}
            <div class="flex items-center mt-1 text-sm">
              {#if activeForms.length === 1}
                <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 mr-2">
                  <span class="w-2 h-2 bg-green-400 rounded-full mr-1"></span>
                  1 Active
                </span>
                <span class="text-gray-600">"{activeForms[0].title}" is currently live for vendors</span>
              {:else if activeForms.length === 0}
                <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-800 mr-2">
                  <span class="w-2 h-2 bg-orange-400 rounded-full mr-1"></span>
                  No Active Forms
                </span>
                <span class="text-gray-600">Vendors cannot register yet - activate a form to start accepting applications</span>
              {:else}
                <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800 mr-2">
                  <span class="w-2 h-2 bg-red-400 rounded-full mr-1"></span>
                  {activeForms.length} Active (Issue)
                </span>
                <span class="text-red-600">Multiple active forms detected - please keep only one active</span>
              {/if}
            </div>
          {/if}
        </div>
        <button
          on:click={createNewForm}
          class="px-4 py-2 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors text-sm font-medium"
        >
          + New Form
        </button>
      </div>
      
      {#if formTemplates.length > 0}
        <!-- Policy Information Banner -->
        <div class="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div class="flex items-start">
            <div class="flex-shrink-0">
              <svg class="w-5 h-5 text-blue-400 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
              </svg>
            </div>
            <div class="ml-3 flex-1">
              <h3 class="text-sm font-medium text-blue-800">
                Single Active Form Policy
              </h3>
              <div class="mt-2 text-sm text-blue-700">
                <p>Only <strong>one vendor registration form</strong> can be active per event at a time. This ensures:</p>
                <ul class="mt-2 ml-4 list-disc list-inside space-y-1">
                  <li>Vendors see a consistent, unified registration process</li>
                  <li>No confusion about which form to use</li>
                  <li>Clear data collection and management</li>
                </ul>
                <p class="mt-2 text-blue-600 font-medium">
                  💡 When you activate a form, any other active form will be automatically deactivated.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {#each formTemplates as template}
            <div class="border rounded-lg p-4 transition-colors cursor-pointer group {template.isActive ? 'border-green-300 bg-green-50 shadow-sm' : 'border-gray-200 hover:border-[#10b982]'}">
              <!-- Active Form Crown Icon -->
              {#if template.isActive}
                <div class="flex items-center justify-center w-6 h-6 bg-green-500 rounded-full absolute -mt-6 -ml-2">
                  <svg class="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                </div>
              {/if}
              
              <div class="flex items-center justify-between mb-2">
                <h4 class="font-medium text-gray-900 truncate">{template.title}</h4>
                <div class="flex items-center space-x-2">
                  <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium {template.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                    {#if template.isActive}
                      ✓ Active
                    {:else}
                      Draft
                    {/if}
                  </span>
                  {#if template.isActive}
                    <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-green-600 text-white" title="This form is currently visible to vendors">
                      LIVE
                    </span>
                  {/if}
                </div>
              </div>
              <p class="text-sm text-gray-600 mb-2">
                {#if template.description}
                  {template.description}
                {:else}
                  No description
                {/if}
              </p>
              <p class="text-xs text-gray-500">Last updated: {template.updatedAt ? new Date(template.updatedAt).toLocaleDateString() : 'Date unavailable'}</p>
              {#if template.availableFrom}
                <p class="text-xs text-blue-600">
                  📅 Available: {formatDate(template.availableFrom)}
                </p>
              {/if}
              {#if template.registrationClosesAt}
                <p class="text-xs {template.isActive ? 'text-orange-600' : 'text-gray-500'}">
                  ⏰ Closes: {formatDate(template.registrationClosesAt)}
                  {#if template.autoCloseEnabled !== false}
                    <span class="text-blue-600">(auto)</span>
                  {/if}
                </p>
              {/if}
              <div class="flex space-x-2 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <button on:click|preventDefault={() => editForm(template)} class="text-xs text-blue-600 hover:text-blue-800">
                  Edit
                </button>
                <button on:click|preventDefault={() => duplicateForm(template)} class="text-xs text-gray-600 hover:text-gray-800">
                  Duplicate
                </button>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="text-center py-8 text-gray-500">
          <svg class="w-12 h-12 mx-auto text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p class="mt-2">No forms created yet</p>
          <button on:click={createNewForm} class="mt-2 text-[#10b982] hover:text-[#0da271] text-sm font-medium">
            Create your first form
          </button>
        </div>
      {/if}
    </div>

  <!-- Full Mode -->
  {:else}
    <!-- Header -->

    <!-- Event Selection -->
    {#if showEventSelector}
      <div class="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
        <label for="event-select" class="block text-sm font-medium text-gray-700 mb-3">Select Event</label>
        <div class="relative">
          <select
            id="event-select"
            bind:value={selectedEventId}
            class="w-full px-4 py-3 pr-10 border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-[#10b982] focus:border-transparent transition-all appearance-none cursor-pointer"
            disabled={isLoading}
          >
            <option value="">Choose an event...</option>
            {#each events as event}
              <option value={event.id}>{event.title}</option>
            {/each}
          </select>
          <div class="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
            {#if isLoading}
              <svg class="animate-spin h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            {:else}
              <svg class="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd" />
              </svg>
            {/if}
          </div>
        </div>
      </div>
    {/if}

    {#if selectedEventId}
      <!-- Form Builder Interface -->
      {#if isEditing}
        <div class="fixed inset-0 z-50 bg-white overflow-hidden">
          <!-- Builder Header -->
          <div class="p-6 border-b border-gray-100 flex items-center justify-between">
            <div class="flex justify-between items-center w-full">
              <div class="flex items-center space-x-4">
                <h3 class="text-lg font-semibold text-gray-900">
                  {activeTemplate ? 'Editing: ' + activeTemplate.title : 'Creating New Form'}
                </h3>
                <button
                  on:click={togglePreview}
                  class="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 transition-colors"
                  class:bg-blue-50={previewMode}
                  class:border-blue-200={previewMode}
                  class:text-blue-700={previewMode}
                >
                  {previewMode ? 'Back to Editor' : 'Preview Form'}
                </button>
                {#if fullscreenMode}
                  <button
                    on:click={exitFullscreen}
                    class="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 transition-colors"
                    title="Exit Fullscreen"
                    aria-label="Exit Fullscreen"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                {/if}
              </div>
              <div class="flex space-x-3">
                <button
                  on:click={cancelEdit}
                  class="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                >
                  {fullscreenMode ? 'Exit' : 'Cancel'}
                </button>
                <button
                  on:click={saveForm}
                  disabled={isLoading}
                  class="px-4 py-2 bg-gradient-to-r from-[#024a72] to-[#10b982] text-white rounded-lg hover:opacity-90 transition-colors font-medium disabled:opacity-50"
                >
                  {isLoading ? 'Saving...' : 'Save Form'}
                </button>
              </div>
            </div>
          </div>

          <!-- Form Builder Content -->
          <div class="overflow-y-auto p-6" style="height: calc(100vh - 140px);">
            {#if !previewMode}
              <!-- Form Configuration Fields -->
              <div class="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
                <h4 class="text-sm font-semibold text-gray-900 mb-3">Form Configuration</h4>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <!-- Available Date Field -->
                  <div>
                    <label for="availableDate" class="block text-sm font-medium text-gray-700 mb-1">
                      Available Date <span class="text-red-500">*</span>
                    </label>
                    <input
                      id="availableDate"
                      type="datetime-local"
                      bind:value={formAvailableDate}
                      class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      required
                    />
                    <p class="text-xs text-gray-500 mt-1">You can customize when this form becomes available to vendors</p>
                  </div>
                  
                  <!-- Registration Closes Date (User-editable with default) -->
                  <div>
                    <label for="registrationCloses" class="block text-sm font-medium text-gray-700 mb-1">
                      Registration Closes <span class="text-gray-400">(Customizable)</span>
                    </label>
                    <input
                      id="registrationCloses"
                      type="datetime-local"
                      bind:value={formCloseDate}
                      class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <p class="text-xs text-gray-500 mt-1">
                      {#if formCloseDate}
                        Default: 48 hours before event starts. Customize as needed.
                      {:else}
                        Will auto-set to 48 hours before event starts
                      {/if}
                    </p>
                  </div>
                </div>
              </div>
              
              <!-- SurveyJS Creator -->
              <div 
                class="survey-creator" 
                style="height: {fullscreenMode ? 'calc(100vh - 400px)' : '600px'};"
                bind:this={creatorContainer}
              >
                {#if creator}
                  <!-- Creator will be rendered here -->
                {/if}
              </div>
            {:else}
              <!-- Preview Mode -->
              <div class="h-full overflow-y-auto">
                <div class="bg-white border-2 border-gray-200 rounded-lg p-8">
                  <h3 class="text-xl font-bold text-gray-900 mb-4">Form Preview</h3>
                  {#if surveyModel}
                    <div bind:this={surveyContainer}>
                      <!-- Survey will be rendered here -->
                    </div>
                  {/if}
                </div>
              </div>
            {/if}
          </div>
        </div>
      {:else}
        <!-- Form Templates List -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-100">
          <div class="p-6 border-b border-gray-100">
            <div class="flex justify-between items-center">
              <div>
                <h3 class="text-lg font-semibold text-gray-900">Available Forms</h3>
                <p class="text-sm text-gray-600 mt-1">
                  {formTemplates.length} form{formTemplates.length !== 1 ? 's' : ''} created
                  {#if formTemplates.filter(t => t.isActive).length > 1}
                    <span class="text-orange-600 font-medium">
                      • Warning: Multiple active forms detected
                    </span>
                  {/if}
                </p>
              </div>
              <button
                on:click={createNewForm}
                class="px-4 py-2 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors font-medium"
              >
                + Create New Form
              </button>
            </div>
          </div>

          {#if formTemplates.length === 0}
            <div class="p-12 text-center text-gray-500">
              <svg class="w-16 h-16 mx-auto text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p class="mt-4 text-lg font-medium">No forms created yet</p>
              <p class="mt-2">Create your first vendor registration form for this event</p>
              <button
                on:click={createNewForm}
                class="mt-4 px-6 py-2 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors"
              >
                Create Form
              </button>
            </div>
          {:else}
            <div class="divide-y divide-gray-100">
              {#each formTemplates as template}
                <div 
                  class="p-6 hover:bg-gray-50 transition-colors cursor-pointer relative group"
                  on:click={() => previewForm(template)}
                  on:keydown={(e) => e.key === 'Enter' && previewForm(template)}
                  role="button"
                  tabindex="0"
                >
                  <div class="flex items-center justify-between">
                    <div class="flex-1">
                      <div class="flex items-center space-x-3 mb-2">
                        <h4 class="text-lg font-medium text-gray-900 truncate max-w-md" title={template.title}>{template.title}</h4>
                        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium {template.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                          {template.isActive ? 'Active' : 'Draft'}
                        </span>
                      </div>
                      {#if template.description}
                        <p class="text-sm text-gray-600 mb-2 line-clamp-2" title={template.description}>
                          {template.description}
                        </p>
                      {/if}
                      <p class="text-xs text-gray-500">Created: {formatDate(template.createdAt)}</p>
                      {#if template.availableFrom}
                        <p class="text-xs text-blue-600 mt-1">
                          📅 Available: {formatDate(template.availableFrom)}
                        </p>
                      {/if}
                      {#if template.registrationClosesAt}
                        <p class="text-xs text-orange-600 mt-1">
                          ⏰ Closes: {formatDate(template.registrationClosesAt)}
                        </p>
                      {/if}
                      <p class="text-xs text-blue-600 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">Click to preview</p>
                    </div>
                    <div class="flex items-center space-x-2" role="toolbar" aria-label="Form actions">
                      <button
                        on:click|stopPropagation|preventDefault={(e) => {
                          e.stopPropagation();
                          toggleFormActive(template);
                        }}
                        class="p-2 transition-colors rounded-lg {template.isActive ? 'text-green-600 hover:text-green-800 hover:bg-green-50' : formTemplates.filter(t => t.isActive).length > 0 && !template.isActive ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}"
                        title={template.isActive ? 'Deactivate form (allows other forms to be activated)' : formTemplates.filter(t => t.isActive).length > 0 ? 'Deactivate the other active form first, then activate this one' : 'Activate form'}
                        aria-label={template.isActive ? 'Deactivate form' : 'Activate form'}
                        disabled={!template.isActive && formTemplates.filter(t => t.isActive).length > 0}
                      >
                        {#if template.isActive}
                          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        {:else}
                          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        {/if}
                      </button>
                      <button
                        on:click|stopPropagation|preventDefault={(e) => {
                          e.stopPropagation();
                          editForm(template);
                        }}
                        class="p-2 text-gray-400 hover:text-blue-600 transition-colors rounded-lg hover:bg-gray-100"
                        title="Edit form"
                        aria-label="Edit form"
                      >
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        on:click|stopPropagation|preventDefault={(e) => {
                          e.stopPropagation();
                          deleteForm(template);
                        }}
                        class="p-2 text-gray-400 hover:text-red-600 transition-colors rounded-lg hover:bg-gray-100"
                        title="Delete form"
                        aria-label="Delete form"
                      >
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    {/if}
  {/if}
</div>

<!-- Preview Modal -->
{#if showPreviewModal && previewTemplate}
  <div class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm animate-fade-in pointer-events-auto" role="dialog" aria-modal="true" tabindex="-1">
    <!-- Modal content wrapper - click events are stopped here -->
    <div class="w-full h-full" on:click|stopPropagation role="none">
      <section class="bg-white w-full h-full overflow-hidden animate-fade-in" role="document">
      <!-- Preview Header -->
      <div class="bg-gradient-to-r from-[#024a72] to-[#10b982] p-6 text-white">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-2xl font-semibold">{previewTemplate.title}</h2>
            <p class="text-white/90 mt-1 text-sm">Form Preview</p>
          </div>
          <div class="flex items-center space-x-3">
            <button
              on:click={editFromPreview}
              class="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors font-medium"
            >
              Edit Form
            </button>
            <button
              on:click={closePreview}
              aria-label="Close preview"
              class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </div>
      
      <!-- Preview Content -->
      <div class="flex-1 p-6 overflow-y-auto" style="height: calc(100vh - 140px);">
        <div class="max-w-4xl mx-auto">
          {#if surveyModel}
            <div class="bg-white border border-gray-200 rounded-xl p-8 shadow-sm">
              <div bind:this={surveyContainer}>
                <!-- Survey will be rendered here -->
              </div>
            </div>
          {:else}
            <div class="text-center py-12 text-gray-500">
              <p>Unable to load form preview</p>
            </div>
          {/if}
        </div>
      </div>
    </section>
    </div>
  </div>
{/if}



<style>
  .survey-creator {
    min-height: 600px;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
  }
  
  /* Customize SurveyJS to match your theme */
  :global(.svc-creator) {
    --sjs-primary-backcolor: #10b982;
    --sjs-primary-forecolor: #ffffff;
    --sjs-general-backcolor: #ffffff;
    --sjs-general-forecolor: #374151;
  }
  
  .animate-fade-in {
    animation: fadeIn 0.2s ease-out;
  }
  
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  /* Modal specific styles */
  :global(body.modal-open) {
    overflow: hidden !important;
  }
</style>