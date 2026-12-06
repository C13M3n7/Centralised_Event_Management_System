<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { uploadFile, deleteFile } from '$features/shared/services/storage';
  import { uploadWithFallback } from '$features/shared/services/storageWithRetry';
  import { uploadFileWithDevWorkaround } from '$features/shared/services/devWorkaround';
  import { smartUpload } from '$features/shared/services/uploadManager';
  import { auth } from '$lib/firebase';
  import { toast } from 'svelte-sonner';
  import type { AppEvent, EventCategory, EventType, PricingTier, SocialMedia, Speaker, ScheduleItem, Performer, FAQ } from '$features/shared/types/event';

  const dispatch = createEventDispatcher();

  export let eventId: string | null = null;
  export let event: Partial<AppEvent> = {};
  export let disabled = false;

  /**
   * Upload file using Cloud Function via direct HTTP call (same pattern as vendor uploads)
   */
  async function uploadEventFileViaHTTP(
    file: File,
    eventId: string,
    fileType: 'banner' | 'layout' | 'brief' | 'venue-map' | 'speaker-photo'
  ): Promise<string> {
    try {
      console.log('[uploadEventFileViaHTTP] Starting upload', { fileName: file.name, fileType, eventId });
      
      // Get current user's auth token
      const user = auth.currentUser;
      if (!user) {
        throw new Error('User must be authenticated to upload files');
      }
      
      // Convert file to data URL
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      
      console.log('[uploadEventFileViaHTTP] File converted to dataURL, length:', dataUrl.length);
      
      // Get ID token
      const idToken = await user.getIdToken();
      
      // Call Cloud Function via HTTP
      const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/uploadEventFile';
      
      const response = await fetch(functionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          data: {
            dataUrl,
            fileName: file.name,
            eventId,
            fileType,
            metadata: {
              uploadedAt: new Date().toISOString()
            }
          }
        })
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      
      if (result.error) {
        throw new Error(result.error.message);
      }
      
      console.log('[uploadEventFileViaHTTP] Upload successful:', result.result);
      return result.result.url;
      
    } catch (error) {
      console.error('[uploadEventFileViaHTTP] Upload failed:', error);
      throw error;
    }
  }

  /**
   * Delete file using Cloud Function via direct HTTP call (bypasses Firebase SDK)
   */
  async function deleteEventFileViaHTTP(fileUrl: string): Promise<void> {
    try {
      console.log('[deleteEventFileViaHTTP] Starting delete', { fileUrl });
      
      // Skip data URLs (preview images)
      if (fileUrl.startsWith('data:')) {
        console.log('[deleteEventFileViaHTTP] Skipping data URL');
        return;
      }
      
      // Get current user's auth token
      const user = auth.currentUser;
      if (!user) {
        throw new Error('User must be authenticated to delete files');
      }
      
      // Get ID token
      const idToken = await user.getIdToken();
      
      // Call Cloud Function via HTTP
      const functionUrl = 'https://us-central1-event-management-e606a.cloudfunctions.net/deleteEventFile';
      
      const response = await fetch(functionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          data: {
            fileUrl
          }
        })
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      
      if (result.error) {
        throw new Error(result.error.message);
      }
      
      console.log('[deleteEventFileViaHTTP] Delete successful:', result.result);
      
    } catch (error) {
      console.error('[deleteEventFileViaHTTP] Delete failed:', error);
      throw error;
    }
  }

  // Default empty values for form state
  const defaultFormState = {
    title: '',
    locationName: '',
    location: '',
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    tagline: '',
    eventType: 'free' as EventType,
    expectedAttendees: 0,
    videoUrl: '',
    eventBriefUrl: '',
    imageUrl: '',
    layoutImageUrl: '',
    venueMapUrl: '',
    termsAgreed: false,
    description: '',
    shortDescription: '',
    speakers: [] as Speaker[],
    schedule: [] as ScheduleItem[],
    performers: [] as Performer[],
    faqs: [] as FAQ[],
    socialMedia: {} as SocialMedia,
    pricingTiers: [] as PricingTier[],
    currentSpeaker: { name: '', bio: '', photo: '', role: '' } as Speaker,
    currentScheduleItem: { dayTitle: '', slots: [] } as ScheduleItem,
    currentSlot: { time: '', title: '', description: '' },
    currentSocialMedia: { platform: 'instagram', url: '' },
    currentPricingTier: { name: '', price: '' },
    ageRestriction: '',
    genres: [] as string[]
  };

  // Form state - Basic fields (common to all event types)
  let title = defaultFormState.title;
  let locationName = defaultFormState.locationName;
  let location = defaultFormState.location;
  let startDate = defaultFormState.startDate;
  let endDate = defaultFormState.endDate;
  let startTime = defaultFormState.startTime;
  let endTime = defaultFormState.endTime;
  let tagline = defaultFormState.tagline;
  let eventType: EventType = defaultFormState.eventType;
  let expectedAttendees = defaultFormState.expectedAttendees;
  let videoUrl = defaultFormState.videoUrl;
  let eventBriefFile: File | null = null;
  let eventBriefUrl = defaultFormState.eventBriefUrl;
  let imageUrl = defaultFormState.imageUrl;
  let layoutImageUrl = defaultFormState.layoutImageUrl;
  let venueMapUrl = defaultFormState.venueMapUrl;
  let imageFile: File | null = null;
  let layoutImageFile: File | null = null;
  let venueMapFile: File | null = null;
  let termsAgreed = defaultFormState.termsAgreed;
  let isProcessing = false;
  
  // Retry mechanism - store failed uploads for retry
  let lastFailedPdfUpload: { file: File; input: HTMLInputElement } | null = null;
  let lastFailedImageUpload: { file: File; input: HTMLInputElement; type: 'banner' | 'layout' | 'venue' } | null = null;
  
  // File upload validation errors (displayed in UI)
  let bannerUploadError: string | null = null;
  let layoutUploadError: string | null = null;
  let venueMapUploadError: string | null = null;
  let pdfUploadError: string | null = null;
  let speakerPhotoUploadError: string | null = null;
  
  // Speaker photo upload state
  let currentSpeakerPhotoFile: File | null = null;
  let isSpeakerPhotoUploading = false;
  
  // File size validation state
  let fileSizeError: string | null = null;
  
  // Event content fields
  let description = defaultFormState.description;
  let shortDescription = defaultFormState.shortDescription;
  
  // Speakers, schedule, performers
  let speakers = defaultFormState.speakers;
  let schedule = defaultFormState.schedule;
  let performers = defaultFormState.performers;
  let currentSpeaker = defaultFormState.currentSpeaker;
  let currentScheduleItem = defaultFormState.currentScheduleItem;
  let currentSlot = defaultFormState.currentSlot;
  
  // Social media links
  let socialMedia: SocialMedia = defaultFormState.socialMedia;
  let currentSocialMedia = defaultFormState.currentSocialMedia;
  
  // Pricing tiers
  let pricingTiers = defaultFormState.pricingTiers;
  let currentPricingTier = defaultFormState.currentPricingTier;

  // Concert-specific
  let ageRestriction = defaultFormState.ageRestriction;
  let genres = defaultFormState.genres;
  let genreInput = '';

  // Tab management
  let activeMainTab: EventCategory = 'festival';
  
  // Track if form has been initialized to prevent conflicts with reactive statements
  let isInitialized = false;
  type TabType = 'details' | 'info' | 'content' | 'terms';

  // Tabs: "content" tab for conference and concert only
  $: availableTabs = 
    activeMainTab === 'conference' || activeMainTab === 'concert'
      ? ['details', 'info', 'content', 'terms']
      : ['details', 'info', 'terms'];

  let activeTab: TabType = 'details';

  // Form validation errors
  let formErrors: { [key: string]: string } = {};

  // Real-time pricing validation errors (separate from formErrors)
  let pricingValidationErrors: string[] = [];

  // Reactive validation
  $: {
    formErrors = {};
    
    // Real-time pricing validation - runs whenever pricingTiers changes
    pricingValidationErrors = validatePricingTiers();
    
    // Title validation
    if (title !== undefined && title !== null && title.trim() === '') {
      formErrors.title = 'Event title is required';
    }
    
    // Location validation
    if (location !== undefined && location !== null && location.trim() === '') {
      formErrors.location = 'Event location is required';
    }
    
    // Description validation
    if (description !== undefined && description !== null && description.trim() === '') {
      formErrors.description = 'Event description is required';
    }
    
    // Banner image validation
    if (!imageUrl && !imageFile) {
      formErrors.banner = 'Event banner image is required';
    }
    
    // Date validation - only show errors if dates are provided but invalid
    if (!startDate) {
      formErrors.startDate = 'Start date is required';
    }
    
    if (!endDate) {
      formErrors.endDate = 'End date is required';
    }
    
    if (startDate && endDate) {
      const start = new Date(startDate + (startTime ? ` ${startTime}` : ''));
      const end = new Date(endDate + (endTime ? ` ${endTime}` : ''));
      
      if (end <= start) {
        formErrors.dateTime = 'End date and time must be after start date and time';
      }
    }
    
    // Pricing validation for paid events
    if (eventType === 'paid') {
      if (pricingTiers.length === 0) {
        formErrors.pricing = 'At least one pricing tier is required for paid events';
      } else {
        // Check for invalid prices in existing tiers
        const invalidTier = pricingTiers.find(tier => 
          !tier.price || Number(tier.price) <= 0 || isNaN(Number(tier.price))
        );
        if (invalidTier) {
          formErrors.pricing = `Invalid price in tier "${invalidTier.name}". All prices must be greater than 0.`;
        }
        
        // Check for empty tier names
        const emptyNameTier = pricingTiers.find(tier => !tier.name?.trim());
        if (emptyNameTier) {
          formErrors.pricing = 'All pricing tiers must have names';
        }
      }
    }
    
    // Clear pricing tiers for free events to maintain data consistency
    if (eventType === 'free' && pricingTiers.length > 0) {
      // Only clear if we're sure this is intentional (not during form initialization)
      if (isInitialized) {
        console.log('🧹 Clearing pricing tiers for free event (user switched to free)');
        pricingTiers = [];
      }
    }
    
    // Terms validation
    if (!termsAgreed) {
      formErrors.terms = 'Please agree to the terms and conditions to continue';
    }
  }

  // Check if there are any errors (including pricing validation errors)
  $: hasErrors = Object.keys(formErrors).length > 0 || pricingValidationErrors.length > 0;

  function resetForm() {
    title = defaultFormState.title;
    locationName = defaultFormState.locationName;
    location = defaultFormState.location;
    startDate = defaultFormState.startDate;
    endDate = defaultFormState.endDate;
    startTime = defaultFormState.startTime;
    endTime = defaultFormState.endTime;
    tagline = defaultFormState.tagline;
    eventType = defaultFormState.eventType;
    expectedAttendees = defaultFormState.expectedAttendees;
    videoUrl = defaultFormState.videoUrl;
    eventBriefFile = null;
    eventBriefUrl = defaultFormState.eventBriefUrl;
    imageUrl = defaultFormState.imageUrl;
    layoutImageUrl = defaultFormState.layoutImageUrl;
    venueMapUrl = defaultFormState.venueMapUrl;
    imageFile = null;
    layoutImageFile = null;
    venueMapFile = null;
    termsAgreed = defaultFormState.termsAgreed;
    description = defaultFormState.description;
    shortDescription = defaultFormState.shortDescription;
    speakers = defaultFormState.speakers;
    schedule = defaultFormState.schedule;
    performers = defaultFormState.performers;
    currentSpeaker = defaultFormState.currentSpeaker;
    currentScheduleItem = defaultFormState.currentScheduleItem;
    currentSlot = defaultFormState.currentSlot;
    socialMedia = defaultFormState.socialMedia;
    currentSocialMedia = defaultFormState.currentSocialMedia;
    pricingTiers = defaultFormState.pricingTiers;
    currentPricingTier = defaultFormState.currentPricingTier;
    ageRestriction = defaultFormState.ageRestriction;
    genres = defaultFormState.genres;
    genreInput = '';
    // Reset file inputs
    const fileInputs = [
      document.getElementById('fileInput'),
      document.getElementById('layoutFileInput'),
      document.getElementById('venueFileInput'),
      document.getElementById('briefFileInput')
    ];
    fileInputs.forEach(input => {
      if (input) (input as HTMLInputElement).value = '';
    });
    isInitialized = false;
    toast.success('Form cleared');
  }

  // Reactive statements to update form when event prop changes
  $: if (event && Object.keys(event).length > 0 && !isInitialized) {
    updateFormFromEvent();
    isInitialized = true;
  }

  // Ensure activeMainTab matches event category when editing
  $: if (event?.category && isInitialized && activeMainTab !== event.category) {
    activeMainTab = event.category as EventCategory;
    console.log('🔧 Updated activeMainTab to match event category:', event.category);
  }

  function updateFormFromEvent() {
    title = event.title || defaultFormState.title;
    locationName = event.locationName || defaultFormState.locationName;
    location = event.location || defaultFormState.location;
    startDate = event.startDate || defaultFormState.startDate;
    endDate = event.endDate || defaultFormState.endDate;
    startTime = event.startTime || defaultFormState.startTime;
    endTime = event.endTime || defaultFormState.endTime;
    tagline = event.tagline || defaultFormState.tagline;
    eventType = (event.eventType as EventType) || defaultFormState.eventType;
    expectedAttendees = event.expectedAttendees || defaultFormState.expectedAttendees;
    videoUrl = event.videoUrl || defaultFormState.videoUrl;
    eventBriefUrl = event.eventBriefUrl || defaultFormState.eventBriefUrl;
    imageUrl = event.imageUrl || defaultFormState.imageUrl;
    layoutImageUrl = event.layoutImageUrl || defaultFormState.layoutImageUrl;
    venueMapUrl = event.venueMapUrl || defaultFormState.venueMapUrl;
    termsAgreed = event.termsAgreed || defaultFormState.termsAgreed;
    description = event.description || defaultFormState.description;
    shortDescription = event.shortDescription || defaultFormState.shortDescription;
    speakers = event.speakers || defaultFormState.speakers;
    schedule = event.schedule || defaultFormState.schedule;
    performers = event.performers || defaultFormState.performers;
    socialMedia = event.socialMedia || defaultFormState.socialMedia;
    // Convert legacy pricing tiers format to current format
    pricingTiers = event.pricingTiers ? event.pricingTiers.map((tier: any) => {
      const name = tier.name || tier.label || '';
      const price = typeof tier.price === 'string' ? Number(tier.price) : tier.price;
      return { name, price } as PricingTier;
    }) : defaultFormState.pricingTiers;
    ageRestriction = event.ageRestriction || defaultFormState.ageRestriction;
    genres = event.genres || defaultFormState.genres;
    
    // Set active main tab based on event category with proper validation
    const validCategories: EventCategory[] = ['festival', 'concert', 'conference'];
    const eventCategory = event.category as EventCategory;
    activeMainTab = validCategories.includes(eventCategory) ? eventCategory : 'festival';
    console.log('🏷️ Set activeMainTab to:', activeMainTab, 'from event category:', event.category);
    
    activeTab = 'details';
  }

  $: if (activeMainTab && isInitialized) {
    // Only reset form when manually changing tabs after initialization
    activeTab = 'details';
  }

  $: isFirstTab = activeTab === availableTabs[0];
  $: isLastTab = activeTab === availableTabs[availableTabs.length - 1];
  
  // Debug reactive statement
  $: if (imageUrl) {
    console.log('🔄 Reactive: imageUrl changed to:', imageUrl.substring(0, 50) + '...');
  }

  // ------ FIXED TYPE SIGNATURES BELOW ------

  // Use DOM Event type for event handlers, and cast to HTMLInputElement
  async function handleImageUpload(e: Event, type: 'banner' | 'layout' | 'venue') {
    const input = e.target as HTMLInputElement;
    if (!input.files?.length) return;

    const file = input.files[0];
    
    // Clear previous error for this type
    if (type === 'banner') bannerUploadError = null;
    else if (type === 'layout') layoutUploadError = null;
    else if (type === 'venue') venueMapUploadError = null;
    
    // Validate file size with improved feedback
    if (!validateFileSize(file, 'image')) {
      input.value = '';
      
      // Set error message for display in UI
      const errorMessage = fileSizeError || 'Invalid image file. Please check file size and type requirements.';
      if (type === 'banner') bannerUploadError = errorMessage;
      else if (type === 'layout') layoutUploadError = errorMessage;
      else if (type === 'venue') venueMapUploadError = errorMessage;
      
      return;
    }
    
    // Show file size info for awareness
    const fileSizeKB = Math.round(file.size / 1024);
    const isDevelopment = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    console.log(`📁 Uploading ${type} image: ${file.name} (${fileSizeKB}KB)`);
    
    if (isDevelopment && fileSizeKB > 500) {
      toast.warning(`Large file (${fileSizeKB}KB) - may not save to database in development mode.`);
    }

    try {
      isProcessing = true;
      toast.info('Uploading image...');
      
      // Determine file type for Cloud Function
      const fileTypeMap = {
        'banner': 'banner' as const,
        'layout': 'layout' as const,
        'venue': 'venue-map' as const
      };
      
      // Use HTTP-based Cloud Function upload (same as vendor uploads)
      const url = await uploadEventFileViaHTTP(file, eventId || 'temp', fileTypeMap[type]);
      
      // Clear error on success
      if (type === 'banner') bannerUploadError = null;
      else if (type === 'layout') layoutUploadError = null;
      else if (type === 'venue') venueMapUploadError = null;
      
      if (type === 'banner') {
        imageFile = file;
        imageUrl = url;
        console.log('✅ Banner uploaded - URL:', url);
        console.log('✅ Banner imageUrl variable set successfully');
        toast.success('Banner image uploaded successfully');
      } else if (type === 'layout') {
        layoutImageFile = file;
        layoutImageUrl = url;
        console.log('✅ Layout uploaded - URL:', url);
        toast.success('Layout image uploaded successfully');
      } else if (type === 'venue') {
        venueMapFile = file;
        venueMapUrl = url;
        console.log('✅ Venue uploaded - Data URL length:', url.length, 'chars');
        toast.success('Venue map uploaded successfully');
      }
      
      console.log(`${type} image uploaded:`, url);
    } catch (error) {
      console.error(`❌ ${type} Upload: Error occurred:`, error);
      await handleImageUploadError(error, file, input, type);
    } finally {
      isProcessing = false;
    }
  }

  // Delete uploaded files
  async function deleteUploadedFile(type: 'pdf' | 'banner' | 'layout' | 'venue') {
    try {
      isProcessing = true;
      
      if (type === 'pdf') {
        if (eventBriefUrl && !eventBriefUrl.startsWith('data:')) {
          await deleteEventFileViaHTTP(eventBriefUrl);
        }
        eventBriefUrl = '';
        eventBriefFile = null;
        toast.success('PDF deleted successfully');
        console.log('✅ PDF deleted');
      } else if (type === 'banner') {
        if (imageUrl && !imageUrl.startsWith('data:')) {
          await deleteEventFileViaHTTP(imageUrl);
        }
        imageUrl = '';
        imageFile = null;
        toast.success('Banner image deleted successfully');
        console.log('✅ Banner image deleted');
      } else if (type === 'layout') {
        if (layoutImageUrl && !layoutImageUrl.startsWith('data:')) {
          await deleteEventFileViaHTTP(layoutImageUrl);
        }
        layoutImageUrl = '';
        layoutImageFile = null;
        toast.success('Layout image deleted successfully');
        console.log('✅ Layout image deleted');
      } else if (type === 'venue') {
        if (venueMapUrl && !venueMapUrl.startsWith('data:')) {
          await deleteEventFileViaHTTP(venueMapUrl);
        }
        venueMapUrl = '';
        venueMapFile = null;
        toast.success('Venue map deleted successfully');
        console.log('✅ Venue map deleted');
      }
    } catch (error) {
      console.error(`Error deleting ${type}:`, error);
      toast.error(`Failed to delete ${type}. File reference cleared locally.`);
      
      // Clear locally even if delete failed
      if (type === 'pdf') {
        eventBriefUrl = '';
        eventBriefFile = null;
      } else if (type === 'banner') {
        imageUrl = '';
        imageFile = null;
      } else if (type === 'layout') {
        layoutImageUrl = '';
        layoutImageFile = null;
      } else if (type === 'venue') {
        venueMapUrl = '';
        venueMapFile = null;
      }
    } finally {
      isProcessing = false;
    }
  }

  // Validate file size and type before upload
  function validateFileSize(file: File, type: 'image' | 'pdf'): boolean {
    const isDevelopment = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    
    // File type validation
    if (type === 'image') {
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedTypes.includes(file.type.toLowerCase())) {
        fileSizeError = `Invalid file type: ${file.type}. Please upload a valid image file (JPEG, PNG, GIF, WebP).`;
        
        setTimeout(() => {
          fileSizeError = null;
        }, 8000);
        
        return false;
      }
    } else if (type === 'pdf') {
      if (file.type !== 'application/pdf') {
        fileSizeError = `Invalid file type: ${file.type}. Please upload a PDF file only.`;
        
        setTimeout(() => {
          fileSizeError = null;
        }, 8000);
        
        return false;
      }
    }
    
    // File size validation
    let maxSize: number;
    let maxSizeLabel: string;
    
    if (type === 'image') {
      maxSize = isDevelopment ? 800 * 1024 : 5 * 1024 * 1024;
      maxSizeLabel = isDevelopment ? '800KB' : '5MB';
    } else {
      maxSize = isDevelopment ? 800 * 1024 : 10 * 1024 * 1024;
      maxSizeLabel = isDevelopment ? '800KB' : '10MB';
    }
    
    const fileSizeKB = Math.round(file.size / 1024);
    
    if (file.size > maxSize) {
      const environment = isDevelopment ? 'development' : 'production';
      fileSizeError = `File too large: ${fileSizeKB}KB. Maximum allowed in ${environment}: ${maxSizeLabel}. Please compress your file or choose a smaller one.`;
      
      setTimeout(() => {
        fileSizeError = null;
      }, 8000); // Clear error after 8 seconds
      
      return false;
    }
    
    fileSizeError = null;
    return true;
  }

  async function handleEventBriefUpload(e: Event) {
    console.log('🔍 PDF Upload: Function called');
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];

    console.log('📁 PDF Upload: File selected:', file);
    
    if (!file) {
      console.log('❌ PDF Upload: No file selected');
      return;
    }

    console.log('📋 PDF Upload: File details:', {
      name: file.name,
      type: file.type,
      size: file.size,
      sizeKB: Math.round(file.size / 1024)
    });

    // Clear previous error
    pdfUploadError = null;

    // Validate file size and type with improved feedback
    if (!validateFileSize(file, 'pdf')) {
      input.value = '';
      const errorMessage = fileSizeError || 'Invalid file. Please check file size and type requirements.';
      pdfUploadError = errorMessage;
      return;
    }
    
    // Show file size info for awareness
    const fileSizeKB = Math.round(file.size / 1024);
    console.log(`📁 Uploading PDF: ${file.name} (${fileSizeKB}KB)`);
    
    const isDevelopment = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    if (isDevelopment && fileSizeKB > 500) {
      toast.warning(`Large file (${fileSizeKB}KB) - may not save to database in development mode.`);
    }

    try {
      console.log('🚀 PDF Upload: Starting upload process...');
      isProcessing = true;
      toast.info('Uploading PDF...');

      // Delete old PDF if exists
      if (eventBriefUrl) {
        console.log('🗑️ PDF Upload: Deleting old PDF:', eventBriefUrl);
        await deleteOldPdf(eventBriefUrl);
      }

      console.log('📤 PDF Upload: Calling uploadEventFileViaHTTP...');
      // Use HTTP-based Cloud Function upload (same as vendor uploads)
      const newUrl = await uploadEventFileViaHTTP(file, eventId || 'temp', 'brief');
      console.log('✅ PDF Upload: uploadEventFileViaHTTP returned URL:', newUrl);

      console.log('💾 PDF Upload: Setting eventBriefUrl and eventBriefFile...');
      eventBriefUrl = newUrl;
      eventBriefFile = file;
      
      // Clear error on success
      pdfUploadError = null;

      toast.success('Event brief PDF uploaded successfully');
      console.log('✅ PDF Upload: Complete! URL:', newUrl);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ PDF Upload: Error occurred:', error);
      console.error('❌ PDF Upload: Error message:', errorMessage);
      console.error('❌ PDF Upload: Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      
      // Enhanced error handling with specific guidance
      await handlePdfUploadError(error, file, input);
    } finally {
      console.log('🔄 PDF Upload: Cleanup - resetting form state...');
      isProcessing = false;
      input.value = '';
    }
  }

  async function deleteOldPdf(url: string) {
    try {
        if (url && !url.includes('localhost')) {
            await deleteFile(url);
        }
    } catch (error) {
        if (error instanceof Error && error.message.includes('unauthorized')) {
            console.warn('No permission to delete old file, continuing with upload');
            return;
        }
        console.error('Error deleting old PDF:', error);
        throw error;
    }
  }

  async function handlePdfUploadError(error: unknown, file: File, input: HTMLInputElement) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Set the error message for UI display
    let uiErrorMessage = '';
    
    // Categorize the error and provide specific guidance
    if (errorMessage.toLowerCase().includes('cors') || 
        errorMessage.includes('access control') ||
        errorMessage.includes('Network Error') ||
        errorMessage.includes('Failed to fetch')) {
      
      uiErrorMessage = `Network error. Please check your connection and try again.`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('File too large') || errorMessage.includes('size')) {
      
      const fileSizeKB = Math.round(file.size / 1024);
      const isDev = window.location.hostname === 'localhost';
      const maxSize = isDev ? '800KB' : '10MB';
      
      uiErrorMessage = `File too large (${fileSizeKB}KB). Maximum allowed: ${maxSize}`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('Invalid file type') || errorMessage.includes('application/pdf')) {
      
      uiErrorMessage = `Invalid file type. Please select a PDF file only.`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('timeout') || errorMessage.includes('Request timeout')) {
      
      uiErrorMessage = `Upload timeout. Please check your connection and try again.`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('storage/unauthorized') || errorMessage.includes('permission')) {
      
      uiErrorMessage = `Permission denied. Please contact administrator.`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('storage/quota-exceeded')) {
      
      uiErrorMessage = `Storage quota exceeded. Please contact administrator.`;
      toast.error(uiErrorMessage);
      
    } else {
      
      uiErrorMessage = `Upload failed: ${errorMessage}`;
      toast.error(uiErrorMessage);
    }
    
    // Set the PDF error in state
    pdfUploadError = uiErrorMessage;
    
    // Store failed upload for retry (only for retryable errors)
    const isRetryableError = errorMessage.toLowerCase().includes('network') || 
                            errorMessage.includes('timeout') ||
                            errorMessage.includes('cors') ||
                            errorMessage.includes('Failed to fetch');
    
    if (isRetryableError) {
      lastFailedPdfUpload = { file, input };
    } else {
      lastFailedPdfUpload = null;
      // Reset the input for non-retryable errors
      input.value = '';
    }
  }

  async function handleImageUploadError(error: unknown, file: File, input: HTMLInputElement, type: 'banner' | 'layout' | 'venue') {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const imageTypeName = type === 'banner' ? 'banner image' : type === 'layout' ? 'layout image' : 'venue map';
    
    // Set the error message for UI display
    let uiErrorMessage = '';
    
    // Categorize the error and provide specific guidance
    if (errorMessage.toLowerCase().includes('cors') || 
        errorMessage.includes('access control') ||
        errorMessage.includes('Network Error') ||
        errorMessage.includes('Failed to fetch')) {
      
      uiErrorMessage = `Network error. Please check your connection and try again.`;
      toast.error(`${imageTypeName} upload failed: ${uiErrorMessage}`);
      
    } else if (errorMessage.includes('File too large') || errorMessage.includes('size')) {
      
      const fileSizeKB = Math.round(file.size / 1024);
      const isDev = window.location.hostname === 'localhost';
      const maxSize = isDev ? '800KB' : '5MB';
      
      uiErrorMessage = `File too large (${fileSizeKB}KB). Maximum allowed: ${maxSize}`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('Invalid file type') || errorMessage.includes('image/')) {
      
      uiErrorMessage = `Invalid file type. Please select an image file (JPEG, PNG, GIF, WebP).`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('timeout') || errorMessage.includes('Request timeout')) {
      
      uiErrorMessage = `Upload timeout. Please check your connection and try again.`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('storage/unauthorized') || errorMessage.includes('permission')) {
      
      uiErrorMessage = `Permission denied. Please contact administrator.`;
      toast.error(uiErrorMessage);
      
    } else if (errorMessage.includes('storage/quota-exceeded')) {
      
      uiErrorMessage = `Storage quota exceeded. Please contact administrator.`;
      toast.error(uiErrorMessage);
      
    } else {
      
      uiErrorMessage = `Upload failed: ${errorMessage}`;
      toast.error(uiErrorMessage);
    }
    
    // Set the error in the appropriate state variable
    if (type === 'banner') bannerUploadError = uiErrorMessage;
    else if (type === 'layout') layoutUploadError = uiErrorMessage;
    else if (type === 'venue') venueMapUploadError = uiErrorMessage;
    
    // Store failed upload for retry (only for retryable errors)
    const isRetryableError = errorMessage.toLowerCase().includes('network') || 
                            errorMessage.includes('timeout') ||
                            errorMessage.includes('cors') ||
                            errorMessage.includes('Failed to fetch');
    
    if (isRetryableError) {
      lastFailedImageUpload = { file, input, type };
    } else {
      lastFailedImageUpload = null;
      // Reset the input for non-retryable errors
      input.value = '';
    }
  }

  // Retry functions for failed uploads
  async function retryPdfUpload() {
    if (!lastFailedPdfUpload) return;
    
    console.log('🔄 Retrying PDF upload...');
    toast.info('Retrying PDF upload...');
    
    try {
      isProcessing = true;
      
      // Retry with longer timeout
      const newUrl = await smartUpload(lastFailedPdfUpload.file, `events/${eventId || 'temp'}/pdf`, {
        timeout: 10000, // Longer timeout for retry
        fallbackToDev: true
      });
      
      eventBriefUrl = newUrl;
      eventBriefFile = lastFailedPdfUpload.file;
      
      if (newUrl.startsWith('data:')) {
        toast.warning('PDF uploaded using development mode.');
      } else {
        toast.success('PDF upload retry successful!');
      }
      
      lastFailedPdfUpload = null; // Clear the failed upload
      
    } catch (error) {
      toast.error('Retry failed. Please try selecting the file again.');
      console.error('PDF retry failed:', error);
    } finally {
      isProcessing = false;
    }
  }

  async function retryImageUpload() {
    if (!lastFailedImageUpload) return;
    
    const { file, type } = lastFailedImageUpload;
    const imageTypeName = type === 'banner' ? 'banner image' : type === 'layout' ? 'layout image' : 'venue map';
    
    console.log(`🔄 Retrying ${type} upload...`);
    toast.info(`Retrying ${imageTypeName} upload...`);
    
    try {
      isProcessing = true;
      
      // Retry with longer timeout
      const newUrl = await smartUpload(file, `events/${eventId || 'temp'}/images`, {
        timeout: 10000, // Longer timeout for retry
        fallbackToDev: true
      });
      
      // Set the appropriate URL based on type
      if (type === 'banner') {
        imageFile = file;
        imageUrl = newUrl;
      } else if (type === 'layout') {
        layoutImageFile = file;
        layoutImageUrl = newUrl;
      } else if (type === 'venue') {
        venueMapFile = file;
        venueMapUrl = newUrl;
      }
      
      if (newUrl.startsWith('data:')) {
        toast.warning(`${imageTypeName} uploaded using development mode.`);
      } else {
        toast.success(`${imageTypeName} upload retry successful!`);
      }
      
      lastFailedImageUpload = null; // Clear the failed upload
      
    } catch (error) {
      toast.error(`${imageTypeName} retry failed. Please try selecting the file again.`);
      console.error(`${type} retry failed:`, error);
    } finally {
      isProcessing = false;
    }
  }


  function addPricingTier() {
    // Validate tier name
    if (!currentPricingTier.name.trim()) {
      toast.error('Please enter a tier name');
      return;
    }
    
    if (currentPricingTier.name.trim().length < 2) {
      toast.error('Tier name must be at least 2 characters long');
      return;
    }
    
    if (currentPricingTier.name.trim().length > 50) {
      toast.error('Tier name cannot exceed 50 characters');
      return;
    }
    
    // Validate price
    const priceValue = Number(currentPricingTier.price);
    
    if (!currentPricingTier.price || isNaN(priceValue)) {
      toast.error('Please enter a valid price');
      return;
    }
    
    if (priceValue <= 0) {
      toast.error('Price must be greater than 0');
      return;
    }
    
    if (priceValue > 99999) {
      toast.error('Price cannot exceed RM99,999');
      return;
    }

    // Ensure at most two decimal places for the entered price
    if (hasMoreThanTwoDecimals(currentPricingTier.price)) {
      toast.error('Price must have at most 2 decimal places (e.g. 25.99)');
      return;
    }
    
    // Check for duplicate tier names (case-insensitive)
    const duplicateName = pricingTiers.some(tier => 
      tier.name.toLowerCase().trim() === currentPricingTier.name.toLowerCase().trim()
    );
    
    if (duplicateName) {
      toast.error(`A tier named "${currentPricingTier.name.trim()}" already exists. Please choose a different name.`);
      return;
    }
    
    // Check for duplicate prices
    const duplicatePrice = pricingTiers.some(tier => 
      Number(tier.price) === priceValue
    );
    
    if (duplicatePrice) {
      toast.warning(`A tier with price RM${priceValue.toFixed(2)} already exists. Consider using different pricing.`);
    }
    
    // Add the tier
    pricingTiers = [...pricingTiers, { 
      name: currentPricingTier.name.trim(), 
      price: priceValue 
    } as PricingTier];
    
    currentPricingTier = { name: "", price: "" };
    console.log('✅ Added pricing tier:', pricingTiers[pricingTiers.length - 1]);
    toast.success(`Pricing tier "${pricingTiers[pricingTiers.length - 1].name}" added successfully`);
  }

  // Helper: returns true if value has more than 2 decimal places
  function hasMoreThanTwoDecimals(val: string | number) {
    const s = String(val).trim();
    // Allow integers and up to two decimal places
    return !/^\d+(?:\.\d{1,2})?$/.test(s);
  }

  // Validate pricing tiers at save time (returns array of error messages)
  function validatePricingTiers(): string[] {
    const errors: string[] = [];
    if (eventType === 'paid') {
      if (!pricingTiers || pricingTiers.length === 0) {
        errors.push('At least one pricing tier is required for paid events');
        return errors;
      }

      // Duplicate names (case-insensitive, trimmed)
      const names = pricingTiers.map(t => (t.name || '').trim().toLowerCase());
      const nameCounts: Record<string, number> = {};
      names.forEach(n => { nameCounts[n] = (nameCounts[n] || 0) + 1; });
      const dupNames = Object.keys(nameCounts).filter(k => k && nameCounts[k] > 1);
      if (dupNames.length) {
        errors.push(`Duplicate pricing tier name(s): ${dupNames.map(n => '"' + n + '"').join(', ')}. Please ensure each tier has a unique name.`);
      }

      // Price format and emptiness
      pricingTiers.forEach((tier, i) => {
        const raw = tier.price;
        // treat empty, null, undefined
        if (raw === null || raw === undefined || String(raw).trim() === '') {
          errors.push(`Pricing tier "${tier.name || 'Unnamed'}" has an empty price`);
          return;
        }
        const num = Number(raw);
        if (isNaN(num) || num <= 0) {
          errors.push(`Pricing tier "${tier.name || 'Unnamed'}" must have a numeric price greater than 0`);
          return;
        }
        if (hasMoreThanTwoDecimals(raw)) {
          errors.push(`Pricing tier "${tier.name || 'Unnamed'}" has more than 2 decimal places (e.g. ${raw}). Use up to 2 decimal places.`);
        }
      });
    }
    return errors;
  }

  function removePricingTier(index: number) {
    if (index >= 0 && index < pricingTiers.length) {
      const tierName = pricingTiers[index].name;
      const isLastTier = pricingTiers.length === 1;
      
      // Show confirmation dialog if removing the last tier of a paid event
      if (isLastTier && eventType === 'paid') {
        const confirmRemoval = confirm(
          `You are about to remove the last pricing tier "${tierName}". This will automatically convert your event to a FREE event.\n\nAre you sure you want to continue?`
        );
        
        if (!confirmRemoval) {
          console.log('🚫 User cancelled removal of last pricing tier');
          return;
        }
      }
      
      console.log('🗑️ Removing pricing tier at index:', index, 'Name:', tierName);
      pricingTiers = pricingTiers.filter((_, i: number) => i !== index);
      console.log('✅ Pricing tiers after removal:', pricingTiers.length, 'tiers remaining');
      
      // Auto-convert to free event if all tiers are removed
      if (pricingTiers.length === 0 && eventType === 'paid') {
        eventType = 'free';
        console.log('🔄 Auto-converted event to free type (no pricing tiers remaining)');
        toast.success(`Removed last pricing tier "${tierName || 'Unnamed tier'}". Event converted to FREE.`, {
          duration: 5000, // Show longer for important message
        });
      } else {
        toast.success(`Removed pricing tier: ${tierName || 'Unnamed tier'}`);
      }
    } else {
      console.error('❌ Invalid tier index for removal:', index, 'Array length:', pricingTiers.length);
      toast.error('Failed to remove pricing tier');
    }
  }

  function addSpeaker() {
    if (currentSpeaker.name) {
      speakers = [...speakers, { ...currentSpeaker }];
      currentSpeaker = { name: '', bio: '', photo: '', role: '' };
      currentSpeakerPhotoFile = null;
      speakerPhotoUploadError = null;
    }
  }

  async function handleSpeakerPhotoUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.files?.length) return;

    const file = input.files[0];
    
    // Clear previous error
    speakerPhotoUploadError = null;
    
    // Validate file size
    if (!validateFileSize(file, 'image')) {
      input.value = '';
      speakerPhotoUploadError = fileSizeError || 'Invalid image file. Please check file size and type requirements.';
      return;
    }
    
    const fileSizeKB = Math.round(file.size / 1024);
    const isDevelopment = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    console.log(`📁 Uploading speaker photo: ${file.name} (${fileSizeKB}KB)`);
    
    if (isDevelopment && fileSizeKB > 500) {
      toast.warning(`Large file (${fileSizeKB}KB) - may not save to database in development mode.`);
    }

    try {
      isSpeakerPhotoUploading = true;
      toast.info('Uploading speaker photo...');
      
      // Use HTTP-based Cloud Function upload
      const url = await uploadEventFileViaHTTP(file, eventId || 'temp', 'speaker-photo');
      
      // Set the photo URL in currentSpeaker
      currentSpeaker.photo = url;
      currentSpeakerPhotoFile = file;
      speakerPhotoUploadError = null;
      
      console.log('✅ Speaker photo uploaded - URL:', url);
      toast.success('Speaker photo uploaded successfully');
    } catch (error) {
      console.error('❌ Speaker photo upload error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      if (errorMessage.toLowerCase().includes('cors') || errorMessage.includes('network')) {
        speakerPhotoUploadError = 'Network error. Please check your connection and try again.';
      } else if (errorMessage.includes('File too large')) {
        const isDev = window.location.hostname === 'localhost';
        const maxSize = isDev ? '800KB' : '5MB';
        speakerPhotoUploadError = `File too large. Maximum allowed: ${maxSize}`;
      } else if (errorMessage.includes('Invalid file type')) {
        speakerPhotoUploadError = 'Invalid file type. Please select an image file (JPEG, PNG, GIF, WebP).';
      } else {
        speakerPhotoUploadError = `Upload failed: ${errorMessage}`;
      }
      
      toast.error(speakerPhotoUploadError);
      input.value = '';
    } finally {
      isSpeakerPhotoUploading = false;
    }
  }

  function removeSpeaker(index: number) {
    speakers = speakers.filter((_, i: number) => i !== index);
  }

  function addSlot() {
    if (currentSlot.time && currentSlot.title) {
      currentScheduleItem.slots = [...currentScheduleItem.slots, { ...currentSlot }];
      currentSlot = { time: '', title: '', description: '' };
    }
  }

  function removeSlot(index: number) {
    currentScheduleItem.slots = currentScheduleItem.slots.filter((_, i: number) => i !== index);
  }

  function addScheduleItem() {
    if (currentScheduleItem.dayTitle && currentScheduleItem.slots.length > 0) {
      schedule = [...schedule, { ...currentScheduleItem }];
      currentScheduleItem = { dayTitle: '', slots: [] };
    }
  }

  function removeScheduleItem(index: number) {
    schedule = schedule.filter((_, i: number) => i !== index);
  }

  function addSocialMedia() {
    if (currentSocialMedia.url) {
      socialMedia = {
        ...socialMedia,
        [currentSocialMedia.platform]: currentSocialMedia.url
      };
      currentSocialMedia = { platform: 'instagram', url: '' };
    }
  }

  function removeSocialMedia(platform: string) {
    const updatedSocialMedia = { ...socialMedia };
    delete updatedSocialMedia[platform as keyof SocialMedia];
    socialMedia = updatedSocialMedia;
  }

  function addGenre() {
    const val = genreInput.trim();
    if (val && !genres.includes(val)) {
      genres = [...genres, val];
      genreInput = '';
    }
  }

  function removeGenre(index: number) {
    genres = genres.filter((_, i) => i !== index);
  }

  async function saveEvent() {
    // Comprehensive validation with field tracking
    const validationErrors: { field: string; message: string; tab: TabType; elementId?: string }[] = [];
    
    // Details tab validations
    if (!title?.trim()) {
      validationErrors.push({ field: 'title', message: 'Event title is required', tab: 'details', elementId: 'eventTitle' });
    }
    
    if (!location?.trim()) {
      validationErrors.push({ field: 'location', message: 'Event location is required', tab: 'details', elementId: 'location' });
    }
    
    if (!startDate) {
      validationErrors.push({ field: 'startDate', message: 'Start date is required', tab: 'details', elementId: 'startDate' });
    }
    
    if (!endDate) {
      validationErrors.push({ field: 'endDate', message: 'End date is required', tab: 'details', elementId: 'endDate' });
    }
    
    if (!description?.trim()) {
      validationErrors.push({ field: 'description', message: 'Event description is required', tab: 'details', elementId: 'description' });
    }
    
    // Date validation (only if both dates are provided)
    if (startDate && endDate) {
      const start = new Date(startDate + (startTime ? ` ${startTime}` : ''));
      const end = new Date(endDate + (endTime ? ` ${endTime}` : ''));
      
      if (end <= start) {
        validationErrors.push({ field: 'endDate', message: 'End date and time must be after start date and time', tab: 'details', elementId: 'endDate' });
      }
    }
    
    // Info tab validations
    if (!imageUrl && !imageFile) {
      validationErrors.push({ field: 'imageUrl', message: 'Event banner image is required', tab: 'details', elementId: 'fileInput' });
    }
    
    // Pricing validation for paid events
    if (eventType === 'paid') {
      const pricingErrors = validatePricingTiers();
      if (pricingErrors.length > 0) {
        pricingErrors.forEach(error => {
          validationErrors.push({ field: 'pricingTiers', message: error, tab: 'info' });
        });
      }
    }
    
    // Terms validation
    if (!termsAgreed) {
      validationErrors.push({ field: 'termsAgreed', message: 'You must agree to the terms and conditions to continue', tab: 'terms', elementId: 'termsCheckbox' });
    }
    
    // If there are validation errors, show them and navigate to first error
    if (validationErrors.length > 0) {
      const firstError = validationErrors[0];
      
      // Switch to the tab with the first error
      activeTab = firstError.tab;
      
      // Create a detailed error message
      const errorCount = validationErrors.length;
      const errorMessages = validationErrors.map(e => e.message);
      const uniqueMessages = [...new Set(errorMessages)];
      const errorList = uniqueMessages.slice(0, 3).map(msg => `• ${msg}`).join('\n');
      const moreErrors = uniqueMessages.length > 3 ? `\n...and ${uniqueMessages.length - 3} more field(s)` : '';
      
      toast.error(`Cannot save event. Please fix the following:\n\n${errorList}${moreErrors}`, {
        duration: 8000
      });
      
      // Scroll to the first error field after tab transition
      setTimeout(() => {
        const errorElementId = firstError.elementId || firstError.field;
        let errorElement = document.getElementById(errorElementId);
        
        // Fallback to finding by name or type
        if (!errorElement) {
          errorElement = document.querySelector(`[name="${firstError.field}"]`) as HTMLElement;
        }
        
        if (errorElement) {
          errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          
          // Add a temporary highlight effect
          errorElement.classList.add('ring-2', 'ring-red-500', 'ring-offset-2');
          setTimeout(() => {
            errorElement.classList.remove('ring-2', 'ring-red-500', 'ring-offset-2');
          }, 3000);
          
          // Focus the element if it's focusable
          if (errorElement instanceof HTMLInputElement || 
              errorElement instanceof HTMLTextAreaElement || 
              errorElement instanceof HTMLSelectElement) {
            errorElement.focus();
          }
        }
      }, 400);
      
      return;
    }
    
    isProcessing = true;
    
    try {
      // Prepare event data with all uploaded file URLs
      // In development mode, exclude data URLs from Firestore (they exceed size limits)
      const isDevelopment = window.location.hostname === 'localhost';
      
      const eventData: Partial<AppEvent> = {
        id: eventId || undefined,
        title,
        location,
        locationName: locationName || undefined,
        startDate,
        endDate,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        tagline: tagline || undefined,
        eventType,
        category: activeMainTab,
        description,
        shortDescription: shortDescription || undefined,
        // Include file URLs - Firestore limit is 1,048,487 bytes per field, so use 1MB (1,000,000) as safe limit
        imageUrl: isDevelopment && imageUrl?.startsWith('data:') && imageUrl.length > 1000000 ? undefined : imageUrl || undefined,
        eventBriefUrl: isDevelopment && eventBriefUrl?.startsWith('data:') && eventBriefUrl.length > 1000000 ? undefined : eventBriefUrl || undefined,
        layoutImageUrl: isDevelopment && layoutImageUrl?.startsWith('data:') && layoutImageUrl.length > 1000000 ? undefined : layoutImageUrl || undefined,
        venueMapUrl: isDevelopment && venueMapUrl?.startsWith('data:') && venueMapUrl.length > 1000000 ? undefined : venueMapUrl || undefined,
        termsAgreed,
        expectedAttendees: expectedAttendees || undefined,
        videoUrl: videoUrl || undefined,
        pricingTiers: eventType === 'paid' && pricingTiers.length > 0 ? pricingTiers : undefined,
        socialMedia: Object.keys(socialMedia).length > 0 ? socialMedia : undefined,
        speakers: speakers.length > 0 ? speakers : undefined,
        schedule: schedule.length > 0 ? schedule : undefined,
        performers: performers.length > 0 ? performers : undefined,
        ageRestriction: activeMainTab === 'concert' && ageRestriction ? ageRestriction : undefined,
        genres: activeMainTab === 'concert' && genres.length > 0 ? genres : undefined,
        createdAt: event.createdAt || new Date().toISOString(),
        isFeatured: event.isFeatured || false,
        tags: event.tags || []
      };
      
      // Log the data being saved for debugging
      console.log('Saving event data:', {
        ...eventData,
        hasImageUrl: !!eventData.imageUrl,
        hasEventBriefUrl: !!eventData.eventBriefUrl,
        hasLayoutImageUrl: !!eventData.layoutImageUrl,
        hasVenueMapUrl: !!eventData.venueMapUrl
      });
      
      // Log development mode behavior
      if (isDevelopment) {
        const dataUrlsExcluded = [
          imageUrl?.startsWith('data:') && imageUrl.length > 1000000 && 'imageUrl',
          eventBriefUrl?.startsWith('data:') && eventBriefUrl.length > 1000000 && 'eventBriefUrl', 
          layoutImageUrl?.startsWith('data:') && layoutImageUrl.length > 1000000 && 'layoutImageUrl',
          venueMapUrl?.startsWith('data:') && venueMapUrl.length > 1000000 && 'venueMapUrl'
        ].filter(Boolean);
        
        const dataUrlsIncluded = [
          imageUrl?.startsWith('data:') && imageUrl.length <= 1000000 && 'imageUrl',
          eventBriefUrl?.startsWith('data:') && eventBriefUrl.length <= 1000000 && 'eventBriefUrl',
          layoutImageUrl?.startsWith('data:') && layoutImageUrl.length <= 1000000 && 'layoutImageUrl',
          venueMapUrl?.startsWith('data:') && venueMapUrl.length <= 1000000 && 'venueMapUrl'
        ].filter(Boolean);
        
        if (dataUrlsExcluded.length > 0) {
          console.log('🔧 Development mode: Excluding large data URLs from Firestore save:', dataUrlsExcluded);
          toast.warning(`${dataUrlsExcluded.length} large file(s) excluded from database to avoid size limits.`);
        }
        
        if (dataUrlsIncluded.length > 0) {
          console.log('✅ Development mode: Including small data URLs in Firestore save:', dataUrlsIncluded);
          toast.success(`${dataUrlsIncluded.length} file(s) will be saved with event data.`);
        }
      }
      
      console.log('🚀 Dispatching save event with data:', eventData);
      dispatch('save', eventData);
      console.log('✅ Save event dispatched successfully');
      toast.success('Event saved successfully!');
    } catch (error) {
      console.error('❌ Failed to prepare event data:', error);
      toast.error('Failed to prepare event data');
    } finally {
      isProcessing = false;
      console.log('🔄 Save process completed');
    }
  }


  function nextTab() {
    const currentIndex = availableTabs.indexOf(activeTab);
    if (currentIndex < availableTabs.length - 1) {
      activeTab = availableTabs[currentIndex + 1] as TabType;
    }
  }

  function previousTab() {
    const currentIndex = availableTabs.indexOf(activeTab);
    if (currentIndex > 0) {
      activeTab = availableTabs[currentIndex - 1] as TabType;
    }
  }

  // Handle event type changes
  function handleEventTypeChange(newEventType: EventType) {
    const oldEventType = eventType;
    eventType = newEventType;
    
    if (oldEventType === 'paid' && newEventType === 'free' && pricingTiers.length > 0) {
      const confirmChange = confirm(
        'Changing to a free event will remove all pricing tiers. Are you sure you want to continue?'
      );
      
      if (confirmChange) {
        pricingTiers = [];
        console.log('🔄 User manually converted paid event to free, cleared pricing tiers');
        toast.success('Event converted to free. All pricing tiers removed.');
      } else {
        // Revert the change
        eventType = oldEventType;
        return;
      }
    }
    
    console.log('🏷️ Event type changed:', oldEventType, '→', newEventType);
  }

  // Social media platform options
  const socialMediaPlatforms = [
    { value: 'instagram', label: 'Instagram', icon: '📷' },
    { value: 'facebook', label: 'Facebook', icon: '📘' },
    { value: 'twitter', label: 'Twitter', icon: '🐦' },
    { value: 'youtube', label: 'YouTube', icon: '📺' },
    { value: 'tiktok', label: 'TikTok', icon: '🎵' },
    { value: 'website', label: 'Website', icon: '🌐' }
  ];
</script>

<div class="max-w-4xl mx-auto p-6">
  <!-- Clear All Button -->
  <div class="flex justify-end mb-4">
    <button 
      on:click={resetForm}
      class="px-5 py-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
    >
      Clear All Fields
    </button>
  </div>

  <!-- Main Tab Navigation -->
  <div class="flex justify-around bg-[rgb(2,74,174)] mb-6 rounded-t-lg shadow-md">
    {#each ['festival', 'concert', 'conference'] as tab}
      <button 
        class="flex-1 py-4 text-center text-white font-semibold transition-all relative"
        class:bg-[rgba(255,255,255,0.25)]={activeMainTab === tab}
        on:click={() => {
          activeMainTab = tab as EventCategory;
        }}
      >
        {tab.charAt(0).toUpperCase() + tab.slice(1)}
        {#if activeMainTab === tab}
          <div class="absolute bottom-0 left-0 right-0 h-1 bg-white"></div>
        {/if}
      </button>
    {/each}
  </div>

  <!-- Sub-tab Navigation -->
  <div class="flex justify-start border-b border-gray-200 mb6 overflow-x-auto">
    {#each availableTabs as subTab}
      <button 
        class="px-4 py-3 text-sm font-medium whitespace-nowrap relative"
        class:text-blue-600={activeTab === subTab}
        class:order-b-2={activeTab === subTab}
        class:border-blue-600={activeTab === subTab}
        on:click={() => activeTab = subTab as TabType}
      >
        {subTab === 'details' ? 'Event Details' : 
         subTab === 'info' ? 'Event Info' : 
         subTab === 'content' ? 'Content' : 'Terms'}
      </button>
    {/each}
  </div>

  <!-- Development Mode Notice -->
  {#if typeof window !== 'undefined' && window.location.hostname === 'localhost'}
    <div class="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
      <div class="flex items-start">
        <svg class="w-5 h-5 text-amber-400 mt-0.5 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"></path>
        </svg>
        <div>
          <h4 class="font-medium text-amber-800">Development Mode</h4>
          <p class="text-sm text-amber-700 mt-1">
            File uploads are limited to 800KB due to database size restrictions. Large files will display in forms but won't be saved permanently. 
            <strong>Production supports full-size files up to 5MB for images and 10MB for PDFs.</strong>
          </p>
        </div>
      </div>
    </div>
  {/if}

  <!-- Tab Content -->
  <div class="min-h-[500px]">
    <!-- Event Details Tab -->
    {#if activeTab === 'details'}
      <div class="flex flex-col gap-4">
        <label for="eventTitle" class="font-bold text-gray-700">Title *</label>
        <input id="eventTitle" type="text" bind:value={title} placeholder="Enter event title" 
               class="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
               class:border-red-500={formErrors.title}
               class:border-gray-300={!formErrors.title}
               data-testid="event-title-input" />
        {#if formErrors.title}
          <p class="text-red-500 text-sm mt-1 flex items-center">
            <svg class="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            {formErrors.title}
          </p>
        {/if}

        <div class="flex justify-between items-center">
          <label for="fileInput" class="text-gray-700">Event Banner *</label>
          <span class="text-xs text-gray-500">
            Max: {typeof window !== 'undefined' && window.location.hostname === 'localhost' ? '800KB (dev)' : '5MB'}
          </span>
        </div>
        <div class="relative">
          <button class="w-full h-[150px] bg-gray-100 border-2 border-dashed border-gray-300 rounded-xl mb-4 flex justify-center items-center cursor-pointer overflow-hidden hover:bg-gray-50 transition-colors"  
                  type="button" aria-label="Upload image" 
                  on:click={() => document.getElementById('fileInput')?.click()}
                  disabled={isProcessing}>
            {#if isProcessing}
              <div class="flex flex-col items-center">
                <svg class="animate-spin h-8 w-8 text-blue-500 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span class="text-sm text-gray-600">Uploading...</span>
              </div>
            {:else if imageUrl}
              <img 
                src={imageUrl} 
                alt="Preview" 
                class="max-w-full max-h-full object-cover"
                on:load={() => console.log('🖼️ Image loaded successfully')}
                on:error={(e) => console.error('❌ Image failed to load:', e)}
              />
            {:else}
              <div class="flex flex-col items-center">
                <span class="text-4xl text-gray-400 mb-2">+</span>
                <span class="text-sm text-gray-500">Click to upload banner</span>
              </div>
            {/if}
            <input id="fileInput" type="file" accept="image/*" class="hidden" 
              on:change={(e) => handleImageUpload(e, 'banner')} 
            />
          </button>
          {#if imageUrl}
            <button 
              type="button"
              on:click={() => deleteUploadedFile('banner')}
              disabled={isProcessing}
              class="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 disabled:opacity-50 shadow-lg z-10"
              aria-label="Delete banner image"
              title="Delete banner image"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          {/if}
        </div>
        {#if bannerUploadError}
          <p class="text-red-500 text-sm mt-1 flex items-center">
            <svg class="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            {bannerUploadError}
          </p>
        {/if}

        <label for="locationName" class="text-gray-700">Location Name</label>
        <input id="locationName" type="text" bind:value={locationName} placeholder="Enter venue name" 
              class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />

        <label for="eventLocation" class="text-gray-700">Location *</label>
        <input id="eventLocation" type="text" bind:value={location} placeholder="Enter location address or Google Maps link" 
               class="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
               class:border-red-500={formErrors.location}
               class:border-gray-300={!formErrors.location} />
        {#if formErrors.location}
          <p class="text-red-500 text-sm mt-1 flex items-center">
            <svg class="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            {formErrors.location}
          </p>
        {/if}

        <label for="eventTagline" class="text-gray-700">Event Tagline</label>
        <textarea id="eventTagline" rows="2" bind:value={tagline} placeholder="A short, catchy phrase that captures the spirit of the event"
                  class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"></textarea>

        <label for="eventDescription" class="text-gray-700">Description *</label>
        <textarea id="eventDescription" rows="4" bind:value={description} placeholder="Detailed description of the event"
                  class="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  class:border-red-500={formErrors.description}
                  class:border-gray-300={!formErrors.description}></textarea>
        {#if formErrors.description}
          <p class="text-red-500 text-sm mt-1 flex items-center">
            <svg class="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            {formErrors.description}
          </p>
        {/if}

        <div class="flex justify-between items-center">
          <label for="shortDescription" class="text-gray-700">Short Description</label>
          <span class="text-xs {(shortDescription?.length || 0) > 90 ? 'text-red-500' : 'text-gray-500'}">
            {100 - (shortDescription?.length || 0)} chars remaining
          </span>
        </div>
        <textarea id="shortDescription" rows="2" bind:value={shortDescription} placeholder="Brief description for cards and listings (max 100 chars)"
                  maxlength="100"
                  class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  class:border-red-500={(shortDescription?.length || 0) > 100}></textarea>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="flex flex-col">
            <label for="startDate" class="text-gray-700 mb-1">Start Date *</label>
            <input id="startDate" type="date" bind:value={startDate} 
                   class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
          </div>
          <div class="flex flex-col">
            <label for="startTime" class="text-gray-700 mb-1">Start Time</label>
            <input id="startTime" type="time" bind:value={startTime} 
                   class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="flex flex-col">
            <label for="endDate" class="text-gray-700 mb-1">End Date *</label>
            <input id="endDate" type="date" bind:value={endDate} 
                   class="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                   class:border-red-500={formErrors.dateTime}
                   class:border-gray-300={!formErrors.dateTime} />
          </div>
          <div class="flex flex-col">
            <label for="endTime" class="text-gray-700 mb-1">End Time</label>
            <input id="endTime" type="time" bind:value={endTime} 
                   class="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                   class:border-red-500={formErrors.dateTime}
                   class:border-gray-300={!formErrors.dateTime} />
          </div>
        </div>
        {#if formErrors.dateTime}
          <p class="text-red-500 text-sm mt-2 flex items-center">
            <svg class="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            {formErrors.dateTime}
          </p>
        {/if}
      </div>

    <!-- Event Info Tab -->
    {:else if activeTab === 'info'}
      <div class="flex flex-col gap-4">
        <fieldset>
          <legend class="text-gray-700 mb-2">Event Type *</legend>
          <div class="flex gap-4 mb-4">
            <label class="flex items-center">
              <input type="radio" name="eventType" value="free" 
                     checked={eventType === 'free'}
                     on:change={() => handleEventTypeChange('free')}
                     class="h-4 w-4 text-blue-600 focus:ring-blue-500" />
              <span class="ml-2 {eventType === 'free' ? 'font-semibold text-blue-600' : ''}">Free Event</span>
            </label>
            <label class="flex items-center">
              <input type="radio" name="eventType" value="paid" 
                     checked={eventType === 'paid'}
                     on:change={() => handleEventTypeChange('paid')}
                     class="h-4 w-4 text-blue-600 focus:ring-blue-500" />
              <span class="ml-2 {eventType === 'paid' ? 'font-semibold text-blue-600' : ''}">Paid Event</span>
            </label>
          </div>
          {#if eventType === 'free' && pricingTiers.length === 0 && isInitialized}
            <div class="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
              <div class="flex items-center">
                <svg class="w-5 h-5 text-green-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
                </svg>
                <span class="text-sm text-green-800 font-medium">This is a free event - no pricing tiers needed</span>
              </div>
            </div>
          {/if}
        </fieldset>

        {#if eventType === 'paid'}
          <div class="mb-4">
            <label for="pricingTierName" class="block text-gray-700 mb-2">Pricing Tiers</label>
            {#if pricingTiers.length === 0}
              <div class="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <div class="flex items-center">
                  <svg class="w-5 h-5 text-amber-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                  </svg>
                  <span class="text-sm text-amber-800 font-medium">No pricing tiers added yet. Add at least one pricing tier for paid events.</span>
                </div>
              </div>
            {/if}
            {#each pricingTiers as tier, i}
              <div class="flex items-center gap-2 mb-2 p-3 bg-gray-50 rounded-lg border">
                <div class="flex-1">
                  <div class="flex gap-2 mb-2">
                    <input type="text" bind:value={tier.name} placeholder="Tier name" 
                           class="flex-1 p-2 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500" />
                    <div class="relative">
                      <span class="absolute left-2 top-2 text-sm text-gray-500">RM</span>
                      <input type="number" bind:value={tier.price} placeholder="0.00" step="0.01" min="0.01" max="99999"
                             class="w-28 pl-8 p-2 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500"
                             on:input={(e) => {
                               const target = e.target as HTMLInputElement;
                               if (Number(target.value) < 0) {
                                 target.value = '0.01';
                                 tier.price = 0.01;
                               }
                             }} />
                    </div>
                  </div>
                  <div class="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded">
                    Preview: {tier.name}: RM{Number(tier.price || 0).toFixed(2)}
                  </div>
                </div>
                <button type="button" on:click={() => removePricingTier(i)} 
                        class="text-red-500 text-sm px-2 py-1 hover:bg-red-100 rounded transition-colors"
                        aria-label="Remove pricing tier"
                        title="Remove this pricing tier">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            {/each}
            <div class="flex flex-col sm:flex-row gap-2 items-end">
              <div class="flex-1">
                <div class="flex items-center gap-2 mb-1">
                  <label for="pricingTierName" class="text-sm text-gray-600 block">Tier Name</label>
                  <div class="relative group">
                    <svg class="w-4 h-4 text-gray-400 cursor-help" fill="currentColor" viewBox="0 0 20 20">
                      <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
                    </svg>
                    <div class="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-10">
                      <div class="text-center">
                        <div class="font-medium">Tier Name Requirements:</div>
                        <div>• 2-50 characters long</div>
                        <div>• Must be unique (case-insensitive)</div>
                        <div>• Examples: "Early Bird", "VIP", "General"</div>
                      </div>
                      <div class="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-gray-900"></div>
                    </div>
                  </div>
                </div>
                <input id="pricingTierName" type="text" bind:value={currentPricingTier.name} placeholder="e.g., Early Bird" 
                       class="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500" 
                       title="Enter a unique tier name (2-50 characters)" />
              </div>
              <div class="flex-1">
                <div class="flex items-center gap-2 mb-1">
                  <label for="pricingTierPrice" class="text-sm text-gray-600 block">Price (RM)</label>
                  <div class="relative group">
                    <svg class="w-4 h-4 text-gray-400 cursor-help" fill="currentColor" viewBox="0 0 20 20">
                      <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
                    </svg>
                    <div class="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-10">
                      <div class="text-center">
                        <div class="font-medium">Price Format Requirements:</div>
                        <div>• Must be greater than 0</div>
                        <div>• Maximum 2 decimal places</div>
                        <div>• Examples: 25.99, 150, 45.5</div>
                        <div class="text-red-300 mt-1">❌ Invalid: 25.999, 0, -5</div>
                      </div>
                      <div class="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-gray-900"></div>
                    </div>
                  </div>
                </div>
                <div class="relative">
                  <span class="absolute left-3 top-2 text-gray-500">RM</span>
                  <input id="pricingTierPrice" type="number" bind:value={currentPricingTier.price} placeholder="0.00" step="0.01" min="0.01" max="99999"
                         class="w-full pl-10 p-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                         title="Enter price with at most 2 decimal places (e.g., 25.99)"
                         on:input={(e) => {
                           const target = e.target as HTMLInputElement;
                           if (Number(target.value) < 0) {
                             target.value = '0.01';
                             currentPricingTier.price = '0.01';
                           }
                         }} />
                </div>
              </div>
              <button type="button" on:click={addPricingTier} 
                      class="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 whitespace-nowrap transition-colors">
                Add Tier
              </button>
            </div>
            <!-- Helper text for formatting guidance -->
            <div class="mt-2 text-xs text-gray-500 bg-blue-50 p-2 rounded border border-blue-200">
              <div class="flex items-start gap-1">
                <svg class="w-3 h-3 text-blue-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
                </svg>
                <div>
                  <strong>Format Tips:</strong> Tier names must be unique. Prices can have up to 2 decimal places (e.g., 25.99). Hover over the ℹ️ icons above for detailed requirements.
                </div>
              </div>
            </div>
            {#if formErrors.pricing}
              <p class="text-red-500 text-sm mt-2 flex items-center">
                <svg class="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                </svg>
                {formErrors.pricing}
              </p>
            {/if}
          </div>
        {/if}

        <!-- Social Media Links -->
        <div class="mb-4">
          <label for="socialMediaPlatform" class="block text-gray-700 mb-2">Social Media Links</label>
          {#each Object.entries(socialMedia) as [platform, url]}
            <div class="flex items-center gap-2 mb-2 p-2 bg-gray-50 rounded">
              <span class="flex-1">
                {socialMediaPlatforms.find(p => p.value === platform)?.icon} 
                {socialMediaPlatforms.find(p => p.value === platform)?.label}: {url}
              </span>
              <button type="button" on:click={() => removeSocialMedia(platform)} class="text-red-500 text-sm px-2 py-1 hover:bg-red-50 rounded">
                Remove
              </button>
            </div>
          {/each}
          <div class="flex flex-col sm:flex-row gap-2 items-end">
            <div class="flex-1">
              <select id="socialMediaPlatform" bind:value={currentSocialMedia.platform} class="w-full p-2 border border-gray-300 rounded">
                {#each socialMediaPlatforms as platform}
                  <option value={platform.value}>{platform.icon} {platform.label}</option>
                {/each}
              </select>
            </div>
            <div class="flex-1">
              <input type="url" bind:value={currentSocialMedia.url} placeholder="URL" 
                     class="w-full p-2 border border-gray-300 rounded" />
            </div>
            <button type="button" on:click={addSocialMedia} 
                    class="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 whitespace-nowrap">
              Add Link
            </button>
          </div>
        </div>

        <div class="flex justify-between items-center">
          <label for="layoutFileInput" class="text-gray-700">Layout Image</label>
          <span class="text-xs text-gray-500">
            Max: {typeof window !== 'undefined' && window.location.hostname === 'localhost' ? '800KB (dev)' : '5MB'}
          </span>
        </div>
        <div class="relative">
          <button class="w-full h-[150px] bg-gray-100 border-2 border-dashed border-gray-300 rounded-xl mb-4 flex justify-center items-center cursor-pointer overflow-hidden hover:bg-gray-50 transition-colors"  
                  type="button" aria-label="Upload layout image" 
                  on:click={() => document.getElementById('layoutFileInput')?.click()}
                  disabled={isProcessing}>
            {#if isProcessing}
              <div class="flex flex-col items-center">
                <svg class="animate-spin h-8 w-8 text-blue-500 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span class="text-sm text-gray-600">Uploading...</span>
              </div>
            {:else if layoutImageUrl}
              <img src={layoutImageUrl} alt="Layout Preview" class="max-w-full max-h-full object-cover" />
            {:else}
              <div class="flex flex-col items-center">
                <span class="text-4xl text-gray-400 mb-2">+</span>
                <span class="text-sm text-gray-500">Click to upload layout</span>
              </div>
            {/if}
            <input 
              id="layoutFileInput" 
              type="file" 
              accept="image/*" 
              class="hidden" 
              on:change={(e) => handleImageUpload(e, 'layout')} 
            />
          </button>
          {#if layoutImageUrl}
            <button 
              type="button"
              on:click={() => deleteUploadedFile('layout')}
              disabled={isProcessing}
              class="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 disabled:opacity-50 shadow-lg z-10"
              aria-label="Delete layout image"
              title="Delete layout image"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          {/if}
        </div>
        {#if layoutUploadError}
          <p class="text-red-500 text-sm mt-1 flex items-center">
            <svg class="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            {layoutUploadError}
          </p>
        {/if}

        <label for="expectedAttendees" class="text-gray-700">Expected Attendees</label>
        <input id="expectedAttendees" type="number" bind:value={expectedAttendees} placeholder="Enter number" 
               class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />

        <label for="videoUrl" class="text-gray-700">Video URL</label>
        <input id="videoUrl" type="url" bind:value={videoUrl} placeholder="Enter video link" 
               class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />

        <div class="mb-4">
          <div class="flex justify-between items-center mb-2">
            <label for="briefFileInput" class="text-gray-700">Event Brief PDF</label>
            <span class="text-xs text-gray-500">
              Max: {typeof window !== 'undefined' && window.location.hostname === 'localhost' ? '800KB (dev)' : '10MB'}
            </span>
          </div>
          <div class="flex items-center justify-between mt-2 border border-gray-300 p-3 rounded-lg bg-gray-50 text-sm hover:bg-gray-100 transition-colors">
            <span class="text-gray-600 overflow-hidden text-ellipsis whitespace-nowrap max-w-[70%]">
              {eventBriefFile?.name || (eventBriefUrl ? 'PDF uploaded' : "No file selected")}
            </span>
            <button 
              type="button" 
              on:click={() => document.getElementById('briefFileInput')?.click()}
              class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
              disabled={isProcessing}
            >
              {eventBriefUrl ? 'Replace' : 'Upload'}
            </button>
            <input 
              id="briefFileInput" 
              type="file" 
              accept=".pdf,application/pdf" 
              on:change={handleEventBriefUpload} 
              class="hidden"
            />
          </div>
          {#if eventBriefUrl}
            <div class="mt-2 flex items-center justify-between">
              <a href={eventBriefUrl} target="_blank" class="text-blue-600 hover:underline text-sm flex items-center">
                <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                View uploaded PDF
              </a>
              <button 
                type="button"
                on:click={() => deleteUploadedFile('pdf')}
                disabled={isProcessing}
                class="ml-2 px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                title="Delete PDF"
              >
                <svg class="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Delete
              </button>
            </div>
          {/if}
          {#if pdfUploadError}
            <p class="text-red-500 text-sm mt-2 flex items-center">
              <svg class="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
              </svg>
              {pdfUploadError}
            </p>
          {/if}
        </div>

        <!-- File Size Error Feedback -->
        {#if fileSizeError}
          <div class="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div class="flex items-start">
              <svg class="w-5 h-5 text-red-600 mr-2 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <h4 class="text-sm font-medium text-red-800 mb-1">File Size Error</h4>
                <p class="text-sm text-red-700">{fileSizeError}</p>
                <div class="mt-2 text-xs text-red-600">
                  <strong>💡 Tips:</strong>
                  <ul class="mt-1 ml-2 space-y-0.5">
                    <li>• Use online image compressors to reduce file size</li>
                    <li>• Convert to JPEG format for smaller file sizes</li>
                    <li>• Reduce image dimensions if they're very large</li>
                    <li>• For PDFs, remove unnecessary images or compress in PDF editor</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        {/if}

        <!-- Upload Retry Section -->
        {#if lastFailedPdfUpload || lastFailedImageUpload}
          <div class="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <h3 class="text-sm font-medium text-amber-800 mb-3">Upload Failed - Retry Options</h3>
            
            {#if lastFailedPdfUpload}
              <div class="mb-3">
                <p class="text-sm text-amber-700 mb-2">PDF upload failed: {lastFailedPdfUpload.file.name}</p>
                <button 
                  type="button"
                  on:click={retryPdfUpload}
                  disabled={isProcessing}
                  class="px-3 py-1 bg-amber-600 text-white text-sm rounded hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? 'Retrying...' : 'Retry PDF Upload'}
                </button>
              </div>
            {/if}
            
            {#if lastFailedImageUpload}
              <div class="mb-3">
                <p class="text-sm text-amber-700 mb-2">
                  {lastFailedImageUpload.type === 'banner' ? 'Banner image' : 
                   lastFailedImageUpload.type === 'layout' ? 'Layout image' : 'Venue map'} 
                  upload failed: {lastFailedImageUpload.file.name}
                </p>
                <button 
                  type="button"
                  on:click={retryImageUpload}
                  disabled={isProcessing}
                  class="px-3 py-1 bg-amber-600 text-white text-sm rounded hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? 'Retrying...' : 'Retry Image Upload'}
                </button>
              </div>
            {/if}
            
            <p class="text-xs text-amber-600 mt-2">
              💡 Tip: If retries continue to fail, try using a smaller file or check your internet connection.
            </p>
          </div>
        {/if}
      </div>

    <!-- Content Tab -->
    {:else if activeTab === 'content'}
      <div class="flex flex-col gap-4">
        {#if activeMainTab === 'concert'}
          <!-- Concert-specific content tab -->
          <div class="mb-4">
            <label for="ageRestriction" class="block text-gray-700 mb-2">Age Restriction</label>
            <input id="ageRestriction" type="text" bind:value={ageRestriction} placeholder="E.g., 18+, All Ages, etc."
                   class="w-full p-2 border border-gray-300 rounded" />
          </div>
          <div class="mb-4">
            <label for="genreInput" class="block text-gray-700 mb-2">Genres</label>
            <div class="flex flex-wrap gap-2 mb-2">
              {#each genres as genre, i}
                <div class="flex items-center gap-1 px-2 py-1 bg-gray-50 border rounded">
                  <span>{genre}</span>
                  <button type="button" on:click={() => removeGenre(i)} class="text-red-500 text-xs font-bold px-1">×</button>
                </div>
              {/each}
            </div>
            <div class="flex gap-2 items-center">
              <input id="genreInput" type="text" bind:value={genreInput} placeholder="Add genre" class="flex-1 p-2 border border-gray-300 rounded" />
              <button type="button" on:click={addGenre} class="bg-blue-500 text-white px-3 py-2 rounded hover:bg-blue-600">
                Add Genre
              </button>
            </div>
          </div>
        {:else}
          <!-- Speakers, Schedule, Venue Map, etc. for conference (unchanged) -->
          <!-- Speakers Section -->
          <div class="mb-4">
            <label for="speakerName" class="block text-gray-700 mb-2">Speakers</label>
            {#each speakers as speaker, i}
              <div class="flex items-center gap-2 mb-2 p-2 bg-gray-50 rounded">
                <span class="flex-1">{speaker.name} {speaker.role ? `(${speaker.role})` : ''}</span>
                <button type="button" on:click={() => removeSpeaker(i)} class="text-red-500 text-sm px-2 py-1 hover:bg-red-50 rounded">
                  Remove
                </button>
              </div>
            {/each}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
              <input id="speakerName" type="text" bind:value={currentSpeaker.name} placeholder="Speaker name" 
                    class="w-full p-2 border border-gray-300 rounded" />
              <input type="text" bind:value={currentSpeaker.role} placeholder="Role (optional)" 
                    class="w-full p-2 border border-gray-300 rounded" />
            </div>
            <textarea bind:value={currentSpeaker.bio} placeholder="Bio (optional)" rows="2"
                    class="w-full p-2 border border-gray-300 rounded mb-2"></textarea>
            
            <!-- Speaker Photo Upload -->
            <div class="mb-2">
              <div class="flex justify-between items-center mb-2">
                <label class="text-sm text-gray-700">Speaker Photo (optional)</label>
                <span class="text-xs text-gray-500">
                  Max: {typeof window !== 'undefined' && window.location.hostname === 'localhost' ? '800KB (dev)' : '5MB'}
                </span>
              </div>
              <div class="relative">
                <button 
                  type="button" 
                  class="w-full h-[120px] bg-gray-100 border-2 border-dashed border-gray-300 rounded-lg flex justify-center items-center cursor-pointer overflow-hidden hover:bg-gray-50 transition-colors"
                  on:click={() => document.getElementById('speakerPhotoInput')?.click()}
                  disabled={isSpeakerPhotoUploading}
                >
                  {#if isSpeakerPhotoUploading}
                    <div class="flex flex-col items-center">
                      <svg class="animate-spin h-6 w-6 text-blue-500 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      <span class="text-xs text-gray-600">Uploading...</span>
                    </div>
                  {:else if currentSpeaker.photo}
                    <img 
                      src={currentSpeaker.photo} 
                      alt="Speaker preview" 
                      class="max-w-full max-h-full object-cover"
                    />
                  {:else}
                    <div class="flex flex-col items-center">
                      <span class="text-3xl text-gray-400 mb-1">+</span>
                      <span class="text-xs text-gray-500">Click to upload photo</span>
                    </div>
                  {/if}
                </button>
                {#if currentSpeaker.photo}
                  <button 
                    type="button"
                    on:click={() => {
                      currentSpeaker.photo = '';
                      currentSpeakerPhotoFile = null;
                      speakerPhotoUploadError = null;
                    }}
                    disabled={isSpeakerPhotoUploading}
                    class="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 disabled:opacity-50 shadow-lg z-10"
                    aria-label="Delete speaker photo"
                    title="Delete speaker photo"
                  >
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                {/if}
                <input 
                  id="speakerPhotoInput" 
                  type="file" 
                  accept="image/*" 
                  class="hidden" 
                  on:change={handleSpeakerPhotoUpload} 
                />
              </div>
              {#if speakerPhotoUploadError}
                <p class="text-red-500 text-sm mt-1 flex items-center">
                  <svg class="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                  </svg>
                  {speakerPhotoUploadError}
                </p>
              {/if}
            </div>
            
            <button type="button" on:click={addSpeaker} 
                    class="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600">
              Add Speaker
            </button>
          </div>
          <!-- Schedule Section -->
          <div class="mb-4">
            <label for="scheduleDayTitle" class="block text-gray-700 mb-2">Schedule</label>
            
            <!-- UX Helper Message -->
            <div class="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <div class="flex items-start">
                <svg class="w-5 h-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div class="flex-1">
                  <h4 class="text-sm font-semibold text-blue-900 mb-1">How to Add Schedule Days</h4>
                  <ol class="text-sm text-blue-800 space-y-1 list-decimal list-inside">
                    <li>First, add time slots for the day using the form below</li>
                    <li>Then, click "Add Schedule Day" to save the day with all its time slots</li>
                    <li>Repeat for each day of your event</li>
                  </ol>
                  <p class="text-xs text-blue-700 mt-2 italic">💡 Tip: You must add at least one time slot before you can add a schedule day</p>
                </div>
              </div>
            </div>
            
            {#each schedule as item, i}
              <div class="mb-4 p-3 bg-gray-50 rounded">
                <div class="flex justify-between items-center mb-2">
                  <h4 class="font-medium">{item.dayTitle || 'Untitled Day'}</h4>
                  <button type="button" on:click={() => removeScheduleItem(i)} class="text-red-500 text-sm px-2 py-1 hover:bg-red-50 rounded">
                    Remove Day
                  </button>
                </div>
                {#each item.slots as slot, j}
                  <div class="ml-4 mb-2 p-2 bg-white rounded border">
                    <div class="flex justify-between items-center">
                      <span class="font-medium">{slot.time} - {slot.title}</span>
                      <button type="button" on:click={() => removeSlot(j)} class="text-red-500 textm px-2 py-1 hover:bg-red-50 rounded">
                        Remove
                      </button>
                    </div>
                    {#if slot.description}
                      <p class="text-sm text-gray-600 mt-1">{slot.description}</p>
                    {/if}
                  </div>
                {/each}
              </div>
            {/each}
            
            <div class="border-t pt-4 mt-4">
              <input id="scheduleDayTitle" type="text" bind:value={currentScheduleItem.dayTitle} placeholder="Day Title" 
                    class="w-full p-2 border border-gray-300 rounded mb-2" />
              
              <h5 class="font-medium mb-2">Time Slots</h5>
              {#each currentScheduleItem.slots as slot, i}
                <div class="mb-2 p-2 bg-gray-100 rounded">
                  <div class="flex justify-between">
                    <span>{slot.time} - {slot.title}</span>
                    <button type="button" on:click={() => removeSlot(i)} class="text-red-500 text-sm">
                      Remove
                    </button>
                  </div>
                </div>
              {/each}
              
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                <input type="time" bind:value={currentSlot.time} placeholder="Time" 
                      class="w-full p-2 border border-gray-300 rounded" />
                <input type="text" bind:value={currentSlot.title} placeholder="Title" 
                      class="w-full p-2 border border-gray-300 rounded" />
                <input type="text" bind:value={currentSlot.description} placeholder="Description (optional)" 
                      class="w-full p-2 border border-gray-300 rounded" />
              </div>
              <button type="button" on:click={addSlot} 
                      class="bg-gray-500 text-white px-3 py-1 rounded text-sm hover:bg-gray-600 mb-4">
                Add Time Slot
              </button>
              
              <button type="button" on:click={addScheduleItem} 
                      class="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 block w-full">
                Add Schedule Day
              </button>
            </div>
          </div>
          <!-- Venue Map Section -->
          <div class="mb-4">
            <div class="flex justify-between items-center mb-2">
              <label for="venueFileInput" class="block text-gray-700">Venue Map</label>
              <span class="text-xs text-gray-500">
                Max: {typeof window !== 'undefined' && window.location.hostname === 'localhost' ? '800KB (dev)' : '5MB'}
              </span>
            </div>
            <div class="relative">
              <button class="w-full h-[150px] bg-gray-100 border-2 border-dashed border-gray-300 rounded-xl mb-4 flex justify-center items-center cursor-pointer overflow-hidden hover:bg-gray-50 transition-colors"  
                      type="button" aria-label="Upload venue map" 
                      on:click={() => document.getElementById('venueFileInput')?.click()}
                      disabled={isProcessing}>
                {#if isProcessing}
                  <div class="flex flex-col items-center">
                    <svg class="animate-spin h-8 w-8 text-blue-500 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span class="text-sm text-gray-600">Uploading...</span>
                  </div>
                {:else if venueMapUrl}
                  <img src={venueMapUrl} alt="Venue Map Preview" class="max-w-full max-h-full object-cover" />
                {:else}
                  <div class="flex flex-col items-center">
                    <span class="text-4xl text-gray-400 mb-2">+</span>
                    <span class="text-sm text-gray-500">Click to upload venue map</span>
                  </div>
                {/if}
                <input 
                  id="venueFileInput" 
                  type="file" 
                  accept="image/*" 
                  class="hidden" 
                  on:change={(e) => handleImageUpload(e, 'venue')} 
                />
              </button>
              {#if venueMapUrl}
                <button 
                  type="button"
                  on:click={() => deleteUploadedFile('venue')}
                  disabled={isProcessing}
                  class="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 disabled:opacity-50 shadow-lg z-10"
                  aria-label="Delete venue map"
                  title="Delete venue map"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              {/if}
            </div>
            {#if venueMapUploadError}
              <p class="text-red-500 text-sm mt-1 flex items-center">
                <svg class="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                </svg>
                {venueMapUploadError}
              </p>
            {/if}
          </div>
        {/if}
      </div>

    <!-- Terms Tab -->
    {:else if activeTab === 'terms'}
      <div class="flex flex-col gap-4">
        <!-- Terms Agreement -->
        <div class="my-4 p-4 bg-gray-50 rounded-lg text-sm border border-gray-200">
          <div class="flex items-start">
            <input type="checkbox" id="termsCheckbox" bind:checked={termsAgreed} 
                   class="mt-1 mr-2 h-4 w-4 text-blue-600 focus:ring-blue-500" />
            <label for="termsCheckbox" class="cursor-pointer text-gray-700">
              I agree that:
              <ul class="mt-2 pl-6 list-disc space-y-1">
                <li>City Services may display event details publicly for promotion</li>
                <li>I have obtained all necessary permissions for included content</li>
                <li>The information complies with privacy laws</li>
                <li>I retain copyright but grant display rights</li>
                <li>Event details may appear in city calendars and apps</li>
              </ul>
            </label>
          </div>
        </div>
        {#if !termsAgreed}
          <p class="text-amber-600 text-sm flex items-center bg-amber-50 p-3 rounded-lg border border-amber-200">
            <svg class="w-5 h-5 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            <span>Please agree to the terms and conditions before saving the event</span>
          </p>
        {/if}
      </div>
    {/if}
  </div>

  <!-- Navigation Buttons -->
  <div class="flex justify-between mt-6">
    <button 
      on:click={previousTab}
      class="px-4 py-2 bg-gray-100 rounded-lg text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
      disabled={isFirstTab}
    >
      Back
    </button>
    <button 
      on:click={nextTab}
      class="px-4 py-2 bg-blue-100 text-blue-600 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
      disabled={isLastTab}
    >
      Next
    </button>
  </div>

  <!-- Action Buttons -->
  <div class="mt-6 flex justify-between">
    <button 
      on:click={() => dispatch('cancel')}
      class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      disabled={disabled}
      data-testid="cancel-event-button"
    >
      Cancel
    </button>
    <div class="flex flex-col items-end">
      <!-- Show pricing validation errors above Save button -->
      {#if pricingValidationErrors.length > 0}
        <div class="mb-2 p-3 bg-red-50 border border-red-200 rounded-lg max-w-md">
          <div class="flex items-start">
            <svg class="w-5 h-5 text-red-600 mr-2 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
            </svg>
            <div>
              <h4 class="text-sm font-medium text-red-800 mb-1">Cannot Save Event</h4>
              <ul class="text-sm text-red-700 space-y-1">
                {#each pricingValidationErrors as error}
                  <li>• {error}</li>
                {/each}
              </ul>
            </div>
          </div>
        </div>
      {/if}
      <button 
        on:click={saveEvent}
        class="px-4 py-2 rounded-lg transition-colors"
        class:bg-blue-600={!hasErrors && !disabled}
        class:text-white={!hasErrors && !disabled}
        class:hover:bg-blue-700={!hasErrors && !disabled}
        class:bg-gray-400={hasErrors || disabled}
        class:text-gray-200={hasErrors || disabled}
        class:cursor-not-allowed={hasErrors || disabled}
        disabled={disabled || hasErrors}
        data-testid="save-event-button"
        title={pricingValidationErrors.length > 0 ? 'Fix pricing tier errors to save' : ''}
      >
        {#if disabled}
          <svg class="animate-spin h-5 w-5 mr-2 text-white inline" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          Saving...
        {:else if hasErrors}
          Cannot Save
        {:else}
          Save Event
        {/if}
      </button>
    </div>
  </div>
</div>

<style>
  button, [type="button"] {
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.1s, background-color 0.2s;
  }
  button:active {
    transform: scale(0.98);
  }
  
  /* Responsive design for pricing tiers */
  @media (max-width: 640px) {
    .flex-col.sm\:flex-row {
      flex-direction: column;
    }
    
    .flex-col.sm\:flex-row > * {
      width: 100%;
      margin-bottom: 0.5rem;
    }
  }
</style>