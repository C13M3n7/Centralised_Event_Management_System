<!-- src/routes/vendor-dashboard/[vendorId]/events/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  // @ts-ignore - Svelte component imports may not resolve properly in TypeScript
  import VendorEventApplication from '$features/vendorDashboard/components/VendorEventApplication.svelte';
  import { vendorApplicationTrackingService } from '$features/vendor-auth/services/vendorApplicationTrackingService';
  import { getActiveEvents } from '$features/events/services/eventService';
  import { auth } from '$lib/firebase';
  import type { Vendor } from '$features/shared/types/vendor';
  import type { AppEvent } from '$features/shared/types/event';

  export let data: {
    vendorData: Vendor;
    isAdmin: boolean;
    eventId: string;
  };

  let vendorId = $page.params.vendorId;
  let showEventApplicationModal = false;
  let activeTab: 'apply' | 'applications' = 'apply';
  let applicationHistory: any[] = [];
  let availableEvents: AppEvent[] = [];
  let loading = true;
  let selectedEventForApplication: AppEvent | null = null;
  let downloadingApplicationId: string | null = null;
  let loadingCards: Record<string, boolean> = {};
  let loadingApplicationCards: Record<string, boolean> = {};
  let expandedApplications: Record<string, boolean> = {}; // Track which application cards are expanded

  function handleClose() {
    showEventApplicationModal = false;
    selectedEventForApplication = null;
  }

  async function handleApplicationSubmitted(event: CustomEvent) {
    console.log('📥 Application submitted event received:', event.detail);
    // Reload the application data to show the new application
    await loadApplicationData();
  }
  
  function handleVendorDataUpdated(event: CustomEvent) {
    console.log('📥 Vendor data updated event received:', event.detail);
    // Update the local vendor data with new document URLs
    if (event.detail?.documentUrls) {
      data.vendorData.documentUrls = event.detail.documentUrls;
      data.vendorData = { ...data.vendorData }; // Trigger reactivity
      console.log('✅ Local vendor data updated with new documents');
    }
  }

  function toggleApplicationDetails(applicationId: string) {
    expandedApplications[applicationId] = !expandedApplications[applicationId];
    expandedApplications = { ...expandedApplications }; // Trigger reactivity
  }

  function openApplicationForm(event: AppEvent) {
    // Set loading state for this specific card
    loadingCards[event.id] = true;
    
    // Brief visual feedback before opening modal
    setTimeout(() => {
      selectedEventForApplication = event;
      showEventApplicationModal = true;
      loadingCards[event.id] = false;
    }, 150);
  }

  async function downloadApplication(application: any) {
    try {
      // Set loading state for this specific application card
      loadingApplicationCards[application.id] = true;
      downloadingApplicationId = application.id;
      console.log('📄 Downloading application:', application.id);
      
      // Import html2pdf dynamically
      const html2pdf = await import('html2pdf.js');
      
      // Get detailed form data if available
      let formQuestions = [];
      let formAnswers = {};
      
      if (application.formData) {
        // If formData contains survey responses, parse them
        if (typeof application.formData === 'object') {
          formAnswers = application.formData;
        }
      }
      
      // Try to get the original form structure for better display
      try {
        const { vendorFormBuilderService } = await import('$features/adminDashboard/services/vendorFormService');
        const activeForm = await vendorFormBuilderService.getActiveFormsForEvent(application.eventId);
        if (activeForm.length > 0 && (activeForm[0] as any).formSchema) {
          const schema = JSON.parse((activeForm[0] as any).formSchema);
          if (schema.pages && schema.pages[0] && schema.pages[0].elements) {
            formQuestions = schema.pages[0].elements;
          }
        }
      } catch (error) {
        console.log('Could not fetch form schema:', error);
      }

      // Create application data for PDF
      const applicationData = {
        applicationId: application.id,
        eventId: application.eventId,
        vendorId: vendorId,
        businessName: data.vendorData.businessName || 'Business Name',
        contactEmail: data.vendorData.contactEmail || 'Not provided',
        contactPhone: data.vendorData.contactPhone || 'Not provided',
        businessDescription: (data.vendorData as any).businessDescription || 'Not provided',
        submittedAt: application.submittedAt.toLocaleDateString('en-US', { 
          year: 'numeric', 
          month: 'long', 
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }),
        status: application.status,
        formData: formAnswers,
        formQuestions: formQuestions,
        matchedBy: application.matchedBy || 'N/A'
      };

      // Generate detailed form content
      const generateFormContent = () => {
        if (formQuestions.length > 0) {
          return formQuestions.map((question: any) => {
            const answer = (formAnswers as any)[question.name] || 'Not answered';
            let displayAnswer = answer;
            
            // Format different question types
            if (question.type === 'checkbox' && Array.isArray(answer)) {
              displayAnswer = answer.join(', ');
            } else if (question.type === 'radiogroup' || question.type === 'dropdown') {
              displayAnswer = answer;
            } else if (question.type === 'boolean') {
              displayAnswer = answer ? 'Yes' : 'No';
            }
            
            return `
              <div style="margin-bottom: 20px; padding: 15px; border-left: 3px solid #e5e7eb; background: #ffffff;">
                <h4 style="margin: 0 0 8px 0; color: #374151; font-size: 14px; font-weight: 600;">
                  ${question.title || question.name}
                </h4>
                ${question.description ? `<p style="margin: 0 0 10px 0; color: #6b7280; font-size: 12px; font-style: italic;">${question.description}</p>` : ''}
                <div style="color: #1f2937; font-size: 14px; line-height: 1.5;">
                  ${displayAnswer}
                </div>
              </div>
            `;
          }).join('');
        } else if (Object.keys(formAnswers).length > 0) {
          // Fallback: display raw form data
          return Object.entries(formAnswers).map(([key, value]) => `
            <div style="margin-bottom: 15px; padding: 12px; background: #ffffff; border-left: 3px solid #e5e7eb;">
              <h4 style="margin: 0 0 5px 0; color: #374151; font-size: 14px; font-weight: 600;">${key}</h4>
              <div style="color: #1f2937; font-size: 14px;">${value}</div>
            </div>
          `).join('');
        } else {
          return '<p style="color: #6b7280; font-style: italic; text-align: center; padding: 20px;">No form responses recorded.</p>';
        }
      };

      // Create comprehensive PDF content
      const pdfContent = `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 40px; background: #ffffff;">
          <!-- Header -->
          <div style="text-align: center; border-bottom: 3px solid #3b82f6; padding-bottom: 25px; margin-bottom: 35px; background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%); padding: 30px; border-radius: 12px;">
            <h1 style="color: #1e293b; margin: 0; font-size: 28px; font-weight: 700;">Vendor Event Application</h1>
            <p style="color: #64748b; margin: 8px 0 0 0; font-size: 16px;">Application Reference: <strong>${application.id.slice(-12).toUpperCase()}</strong></p>
            <div style="margin-top: 15px;">
              <span style="background: ${application.status === 'approved' ? '#059669' : application.status === 'pending' ? '#d97706' : '#dc2626'}; color: white; padding: 8px 20px; border-radius: 25px; font-size: 14px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px;">
                ${applicationData.status}
              </span>
            </div>
          </div>
          
          <!-- Business Information -->
          <div style="margin-bottom: 35px;">
            <h2 style="color: #1e293b; border-left: 5px solid #3b82f6; padding-left: 18px; font-size: 20px; margin-bottom: 20px; font-weight: 600;">Business Information</h2>
            <div style="background: #f8fafc; padding: 25px; border-radius: 10px; border: 1px solid #e2e8f0;">
              <table style="width: 100%; border-collapse: collapse;">
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; width: 180px;">Business Name:</td>
                  <td style="padding: 12px 0; color: #1f2937;">${applicationData.businessName}</td>
                </tr>
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Contact Email:</td>
                  <td style="padding: 12px 0; color: #1f2937;">${applicationData.contactEmail}</td>
                </tr>
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Contact Phone:</td>
                  <td style="padding: 12px 0; color: #1f2937;">${applicationData.contactPhone}</td>
                </tr>
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Event ID:</td>
                  <td style="padding: 12px 0; color: #1f2937; font-family: monospace;">${applicationData.eventId}</td>
                </tr>
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Submitted:</td>
                  <td style="padding: 12px 0; color: #1f2937;">${applicationData.submittedAt}</td>
                </tr>
                ${applicationData.matchedBy !== 'N/A' ? `
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Processed By:</td>
                  <td style="padding: 12px 0; color: #1f2937;">${applicationData.matchedBy}</td>
                </tr>
                ` : ''}
              </table>
            </div>
          </div>

          <!-- Business Description -->
          ${applicationData.businessDescription !== 'Not provided' ? `
          <div style="margin-bottom: 35px;">
            <h2 style="color: #1e293b; border-left: 5px solid #3b82f6; padding-left: 18px; font-size: 20px; margin-bottom: 20px; font-weight: 600;">Business Description</h2>
            <div style="background: #f8fafc; padding: 20px; border-radius: 10px; border: 1px solid #e2e8f0; color: #374151; line-height: 1.6;">
              ${applicationData.businessDescription}
            </div>
          </div>
          ` : ''}

          <!-- Application Form Responses -->
          <div style="margin-bottom: 35px;">
            <h2 style="color: #1e293b; border-left: 5px solid #3b82f6; padding-left: 18px; font-size: 20px; margin-bottom: 20px; font-weight: 600;">Application Form Responses</h2>
            <div style="background: #f8fafc; padding: 20px; border-radius: 10px; border: 1px solid #e2e8f0;">
              ${generateFormContent()}
            </div>
          </div>

          <!-- Footer -->
          <div style="margin-top: 50px; padding-top: 25px; border-top: 2px solid #e2e8f0; text-align: center; color: #64748b; font-size: 12px;">
            <p style="margin: 0;"><strong>Event Management System</strong></p>
            <p style="margin: 5px 0 0 0;">Generated on ${new Date().toLocaleDateString('en-US', { 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}</p>
          </div>
        </div>
      `;

      // Create temporary element for PDF generation
      const element = document.createElement('div');
      element.innerHTML = pdfContent;
      
      // Configure PDF options
      const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: `application-${applicationData.businessName.replace(/[^a-zA-Z0-9]/g, '-')}-${application.id.slice(-8)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true,
          backgroundColor: '#ffffff'
        },
        jsPDF: { 
          unit: 'in', 
          format: 'a4', 
          orientation: 'portrait' 
        }
      };
      
      // Generate and download PDF
      await html2pdf.default().set(opt).from(element).save();
      
      console.log('✅ PDF application download completed');
      
    } catch (error) {
      console.error('❌ Error downloading application:', error);
      // Fallback: alert user about the error
      alert('Sorry, there was an error generating the PDF. Please try again or contact support.');
    } finally {
      downloadingApplicationId = null;
      loadingApplicationCards[application.id] = false;
    }
  }

  function getStatusColor(status: string) {
    switch (status.toLowerCase()) {
      case 'approved': return 'bg-lime-100 text-lime-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  async function loadApplicationData() {
    try {
      loading = true;
      
      // Check if user is authenticated before proceeding
      if (!auth.currentUser) {
        console.warn('No authenticated user found, skipping application data load');
        return;
      }

      console.log('🔍 Loading application data for vendor:', vendorId);
      
      // Load application history
      const existingApplicationsInfo = await vendorApplicationTrackingService.getExistingApplications(vendorId);
      applicationHistory = existingApplicationsInfo.applications;
      
      // Load available events (events not yet applied to)
      const allEvents = await getActiveEvents();
      availableEvents = vendorApplicationTrackingService.filterAvailableEvents(allEvents, existingApplicationsInfo);
      
      // Enrich applicationHistory with event data (for location links)
      const enrichedApplications = await Promise.all(
        applicationHistory.map(async (app) => {
          const event = allEvents.find(e => e.id === app.eventId);
          return {
            ...app,
            eventData: event || null
          };
        })
      );
      applicationHistory = enrichedApplications;
      
      console.log('📊 Application data loaded:', {
        applications: applicationHistory.length,
        availableEvents: availableEvents.length
      });
    } catch (error) {
      console.error('Error loading application data:', error);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    // Wait for auth state to be ready before loading data
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) {
        console.log('🔐 Auth state ready for user:', user.uid);
        loadApplicationData();
      } else {
        console.warn('🔐 No authenticated user found');
        loading = false;
      }
      unsubscribe(); // Only need this once
    });
  });
</script>

<svelte:head>
  <title>City Services - Event Applications</title>
</svelte:head>

<main class="min-h-screen bg-gray-50 pt-20">
  <!-- Header with Tab Navigation -->
  <div class="bg-white border-b border-gray-100">
    <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl font-bold bg-gradient-to-r from-lime-600 to-lime-500 bg-clip-text text-transparent">Events Application</h1>
          <p class="text-gray-500 mt-2">Manage your event applications and opportunities</p>
        </div>
        
        <!-- Tab Navigation in Header -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-1 flex">
          <button
            on:click={() => activeTab = 'apply'}
            class="px-6 py-3 rounded-xl font-medium text-sm transition-all duration-200 {activeTab === 'apply' ? 'bg-lime-500 text-neutral-900 shadow-md' : 'text-gray-600 hover:text-gray-900'}"
          >
            <div class="flex items-center">
              <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Apply for Events
            </div>
          </button>
          <button
            on:click={() => activeTab = 'applications'}
            class="px-6 py-3 rounded-xl font-medium text-sm transition-all duration-200 flex items-center {activeTab === 'applications' ? 'bg-lime-500 text-neutral-900 shadow-md' : 'text-gray-600 hover:text-gray-900'}"
          >
            <div class="flex items-center">
              <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              My Applications
              {#if applicationHistory.length > 0}
                <span class="ml-2 {activeTab === 'applications' ? 'bg-neutral-900/20 text-neutral-900' : 'bg-gray-100 text-gray-600'} py-1 px-2.5 rounded-full text-xs font-medium">
                  {applicationHistory.length}
                </span>
              {/if}
            </div>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- Content -->
  <div class="px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
    {#if loading}
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-12">
        <div class="flex items-center justify-center">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-lime-600"></div>
          <span class="ml-3 text-gray-600 font-medium">Loading events...</span>
        </div>
      </div>
    {:else}
      <!-- Apply Tab Content -->
      {#if activeTab === 'apply'}
        <div class="space-y-6">
          {#if availableEvents.length > 0}
            <!-- Events Grid - iOS Style -->
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {#each availableEvents as event}
                <button
                  on:click={() => openApplicationForm(event)}
                  disabled={loadingCards[event.id]}
                  class="group bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md hover:border-gray-200 transition-all duration-300 overflow-hidden text-left disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  <!-- Event Image -->
                  <div class="aspect-video bg-gradient-to-br from-blue-50 to-indigo-100 relative overflow-hidden">
                    {#if event.imageUrl}
                      <img 
                        src={event.imageUrl} 
                        alt={event.title}
                        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    {:else}
                      <div class="w-full h-full flex items-center justify-center">
                        <svg class="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                    {/if}
                    
                    <!-- Available Badge -->
                    <div class="absolute top-3 right-3">
                      <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-lime-100 text-lime-800 shadow-sm">
                        Available
                      </span>
                    </div>

                    <!-- Loading Overlay -->
                    {#if loadingCards[event.id]}
                      <div class="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center">
                        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-lime-600"></div>
                      </div>
                    {/if}
                  </div>

                  <!-- Event Content -->
                  <div class="p-4">
                    <h3 class="font-semibold text-gray-900 text-lg mb-2 group-hover:text-lime-600 transition-colors">
                      {event.title}
                    </h3>
                    
                    {#if event.shortDescription || event.description}
                      <p class="text-gray-600 text-sm mb-3 line-clamp-2">
                        {event.shortDescription || event.description}
                      </p>
                    {/if}
                    
                    <!-- Event Details -->
                    <div class="space-y-2">
                      <!-- Date -->
                      <div class="flex items-center text-sm text-gray-500">
                        <svg class="w-4 h-4 mr-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <span>{new Date(event.startDate).toLocaleDateString()}</span>
                        {#if event.endDate && event.endDate !== event.startDate}
                          <span class="mx-1">-</span>
                          <span>{new Date(event.endDate).toLocaleDateString()}</span>
                        {/if}
                      </div>
                      
                      <!-- Location -->
                      {#if event.location}
                        <div class="flex items-center text-sm text-gray-500">
                          <svg class="w-4 h-4 mr-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span class="truncate">
                            {typeof event.location === 'string' ? event.location : (event.location as any)?.name || 'Location not specified'}
                          </span>
                        </div>
                      {/if}
                    </div>

                    <!-- Apply Button -->
                    <div class="mt-4 pt-3 border-t border-gray-100">
                      <div class="flex items-center justify-between">
                        <span class="text-sm font-medium text-gray-900 flex items-center">
                          {#if loadingCards[event.id]}
                            <div class="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-lime-600 mr-2"></div>
                            <span>Opening...</span>
                          {:else}
                            Apply Now
                          {/if}
                        </span>
                        {#if !loadingCards[event.id]}
                          <svg class="w-5 h-5 text-gray-400 group-hover:text-lime-600 group-hover:translate-x-1 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                          </svg>
                        {/if}
                      </div>
                    </div>
                  </div>
                </button>
              {/each}
            </div>
          {:else}
            <!-- No Events Available -->
            <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
              <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              
              <h3 class="text-xl font-semibold text-gray-900 mb-3">All Caught Up!</h3>
              <p class="text-gray-600 mb-6 max-w-md mx-auto">
                You've applied to all available events. Check back later for new opportunities or view your application history.
              </p>
              
              <button 
                on:click={() => activeTab = 'applications'}
                class="inline-flex items-center px-6 py-3 bg-lime-500 text-neutral-900 font-medium rounded-full hover:bg-lime-600 transition-colors shadow-sm"
              >
                <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                View Applications
              </button>
            </div>
          {/if}
        </div>

      <!-- Applications Tab Content -->
      {:else if activeTab === 'applications'}
        <div class="space-y-6">
          {#if applicationHistory.length > 0}
            <!-- Filter Tabs -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-1 inline-flex">
              <button class="px-4 py-2 rounded-lg font-medium text-sm transition-all duration-200 bg-lime-500 text-neutral-900 shadow-sm">
                All Applications
              </button>
            </div>

            <!-- Applications Grid - iOS Style with Different States -->
            <div class="space-y-4">
              {#each applicationHistory as application}
                <!-- Different UI based on status -->
                {#if application.status === 'approved'}
                  <!-- Approved Application Card -->
                  <div class="bg-gradient-to-r from-green-50 to-emerald-50 rounded-2xl shadow-sm border border-green-100 hover:shadow-md transition-all duration-300 p-6">
                    <div class="flex items-start justify-between">
                      <div class="flex-1">
                        <!-- Approved Header with Special Styling -->
                        <div class="flex items-center mb-4">
                          <div class="w-12 h-12 bg-gradient-to-br from-green-100 to-emerald-100 rounded-full flex items-center justify-center mr-4 ring-2 ring-green-200">
                            <svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <div class="flex-1">
                            <h3 class="font-bold text-green-900 text-xl mb-1">
                              {application.eventData?.title || 'Event Application'}
                            </h3>
                            <p class="text-sm text-green-700 flex items-center">
                              <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              Application Approved
                            </p>
                          </div>
                          <div class="ml-4">
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800 ring-1 ring-green-200">
                              Approved
                            </span>
                          </div>
                        </div>

                        <!-- Event Preparation Section for Approved -->
                        <div class="bg-white rounded-xl p-4 mb-4 border border-green-200">
                          <h4 class="font-medium text-green-900 mb-3 flex items-center">
                            <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                            </svg>
                            Event Preparation
                          </h4>
                          <div class="text-sm text-green-800 bg-green-50 p-3 rounded-lg">
                            <p class="font-medium mb-2">🎪 You're confirmed as a vendor for this event!</p>
                            <p class="text-xs">Use your vendor dashboard to manage orders during the event.</p>
                          </div>
                        </div>

                        <!-- Collapsible Enhanced Location Arrival Guide for Approved -->
                        <div class="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200 mb-4">
                          <button
                            on:click={() => toggleApplicationDetails(application.id)}
                            class="w-full p-4 flex items-center justify-between text-left hover:bg-blue-100/50 transition-colors rounded-xl"
                          >
                            <h4 class="font-semibold text-blue-900 flex items-center">
                              <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                              <span class="text-sm md:text-base">📍 Event Day Guide</span>
                            </h4>
                            <svg 
                              class="w-5 h-5 text-blue-600 transition-transform duration-200 {expandedApplications[application.id] ? 'rotate-180' : ''}"
                              fill="none" 
                              stroke="currentColor" 
                              viewBox="0 0 24 24"
                            >
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                          
                          {#if expandedApplications[application.id]}
                            <div class="px-5 pb-5 space-y-4 animate-slideDown">
                          
                          <!-- Before Arrival -->
                          <div class="mb-4">
                            <h5 class="font-medium text-blue-800 mb-2 text-sm">🕐 Before You Leave</h5>
                            <div class="space-y-2 text-sm text-blue-700">
                              <div class="flex items-start">
                                <span class="bg-blue-200 text-blue-800 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">1</span>
                                <span>Charge your phone/tablet to 100% for dashboard access</span>
                              </div>
                              <div class="flex items-start">
                                <span class="bg-blue-200 text-blue-800 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">2</span>
                                <span>Bookmark your vendor dashboard: <code class="bg-blue-200 px-1 rounded text-xs">/vendor-dashboard/{vendorId}</code></span>
                              </div>
                              <div class="flex items-start">
                                <span class="bg-blue-200 text-blue-800 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">3</span>
                                <span>Review your menu and prepare ingredient quantities</span>
                              </div>
                            </div>
                          </div>

                          <!-- Upon Arrival -->
                          <div class="mb-4">
                            <h5 class="font-medium text-blue-800 mb-2 text-sm">🎪 Upon Arrival at Event</h5>
                            <div class="space-y-2 text-sm text-blue-700">
                              <div class="flex items-start">
                                <span class="bg-green-200 text-green-800 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">4</span>
                                <span>Find your assigned booth using the event organizer's map</span>
                              </div>
                              <div class="flex items-start">
                                <span class="bg-green-200 text-green-800 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">5</span>
                                <span>Set up your booth and equipment first</span>
                              </div>
                              <div class="flex items-start">
                                <span class="bg-green-200 text-green-800 rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mr-3 mt-0.5 flex-shrink-0">6</span>
                                <span>Open your vendor dashboard and login</span>
                              </div>
                            </div>
                          </div>

                          <!-- Dashboard Usage During Event -->
                          <div class="bg-white rounded-lg p-4 border border-blue-200">
                            <h5 class="font-medium text-blue-800 mb-3 text-sm flex items-center">
                              📱 Dashboard Usage During Rush Hours
                            </h5>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                              <div class="space-y-2">
                                <div class="font-medium text-blue-900">🔥 Priority Actions:</div>
                                <div class="space-y-1 text-blue-700">
                                  <div>• <strong>Orders Tab</strong> → View and update order status</div>
                                  <div>• <strong>Red "Manage Orders" button</strong> → Quick access</div>
                                  <div>• <strong>Menu Tab</strong> → Mark items unavailable when sold out</div>
                                </div>
                              </div>
                              <div class="space-y-2">
                                <div class="font-medium text-blue-900">📊 Monitor Performance:</div>
                                <div class="space-y-1 text-blue-700">
                                  <div>• <strong>Overview Tab</strong> → See real-time statistics</div>
                                  <div>• <strong>Earnings Tab</strong> → Track daily revenue</div>
                                  <div>• <strong>Recent Activities</strong> → New order notifications</div>
                                </div>
                              </div>
                            </div>
                            
                            <!-- Pro Tips -->
                            <div class="mt-4 bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                              <div class="font-medium text-yellow-800 mb-2 text-sm">💡 Pro Tips for Busy Times:</div>
                              <div class="text-xs text-yellow-700 space-y-1">
                                <div>• Keep dashboard open in a browser tab for instant access</div>
                                <div>• Use the red "Manage Orders" button for fastest navigation</div>
                                <div>• Update order status immediately to avoid customer complaints</div>
                                <div>• Check Overview tab every 15 minutes to monitor performance</div>
                                <div>• If items sell out, mark them unavailable in Menu tab immediately</div>
                              </div>
                            </div>
                          </div>
                            </div>
                          {/if}
                        </div>

                        <!-- Action Buttons for Approved -->
                        <div class="flex flex-wrap gap-3">
                          <button
                            on:click={() => downloadApplication(application)}
                            disabled={downloadingApplicationId === application.id}
                            class="flex items-center px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {#if downloadingApplicationId === application.id}
                              <svg class="animate-spin h-4 w-4 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              <span>Generating PDF...</span>
                            {:else}
                              <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                              <span>Download Application PDF</span>
                            {/if}
                          </button>
                          <a 
                            href={`/vendor-dashboard/${vendorId}`}
                            class="flex items-center px-4 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors text-sm font-medium"
                          >
                            <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Open Dashboard
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                {:else}
                  <!-- Pending/Rejected Application Card (simpler design) -->
                  <button
                    on:click={() => downloadApplication(application)}
                    disabled={loadingApplicationCards[application.id]}
                    class="group w-full bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md hover:border-gray-200 transition-all duration-300 text-left p-6 disabled:opacity-50 disabled:cursor-not-allowed relative overflow-hidden"
                  >
                    <!-- Loading Overlay for Application Cards -->
                    {#if loadingApplicationCards[application.id]}
                      <div class="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-10">
                        <div class="flex items-center">
                          <div class="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-blue-600 mr-3"></div>
                          <span class="text-blue-600 font-medium">Generating PDF...</span>
                        </div>
                      </div>
                    {/if}

                    <div class="flex items-start justify-between">
                      <div class="flex-1">
                        <!-- Standard Application Header -->
                        <div class="flex items-center mb-3">
                          <div class="w-10 h-10 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center mr-4">
                            <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                          <div class="flex-1">
                            <h3 class="font-bold text-gray-900 text-lg mb-1">
                              {application.eventData?.title || 'Event Application'}
                            </h3>
                            <p class="text-sm text-gray-500">
                              Submitted {application.submittedAt.toLocaleDateString('en-US', { 
                                month: 'short', 
                                day: 'numeric',
                                year: 'numeric'
                              })}
                            </p>
                          </div>
                          <div class="ml-4">
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium {getStatusColor(application.status)}">
                              {application.status ? application.status.charAt(0).toUpperCase() + application.status.slice(1) : 'Unknown'}
                            </span>
                          </div>
                        </div>

                        <!-- Standard Application Details -->
                        <div class="space-y-3">
                          <!-- Status Message -->
                          <div class="text-sm {application.status === 'pending' ? 'text-yellow-700' : 'text-red-700'}">
                            {#if application.status === 'pending'}
                              ⏳ Your application is being reviewed by event organizers
                            {:else if application.status === 'rejected'}
                              ❌ Application was not approved for this event
                            {/if}
                          </div>

                          <!-- Download Action -->
                          <div class="pt-3 border-t border-gray-100">
                            <div class="flex items-center justify-between">
                              <span class="text-sm font-medium text-gray-900 flex items-center">
                                {#if loadingApplicationCards[application.id]}
                                  <svg class="animate-spin h-4 w-4 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                  </svg>
                                  <span>Generating PDF...</span>
                                {:else}
                                  <svg class="w-4 h-4 mr-2 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                  </svg>
                                  <span>Download Application</span>
                                {/if}
                              </span>
                              {#if !loadingApplicationCards[application.id]}
                                <svg class="w-5 h-5 text-gray-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                                </svg>
                              {/if}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                {/if}
              {/each}
            </div>
          {:else}
            <!-- No Applications -->
            <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
              <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg class="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              
              <h3 class="text-xl font-semibold text-gray-900 mb-3">No Applications Yet</h3>
              <p class="text-gray-600 mb-6 max-w-md mx-auto">
                You haven't submitted any event applications. Start by applying to available events.
              </p>
              
              <button 
                on:click={() => activeTab = 'apply'}
                class="inline-flex items-center px-6 py-3 bg-blue-600 text-white font-medium rounded-full hover:bg-blue-700 transition-colors shadow-sm"
              >
                <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Apply for Events
              </button>
            </div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
</main>

<!-- Event Application Modal -->
<VendorEventApplication 
  vendorId={vendorId} 
  vendorData={data.vendorData}
  bind:showModal={showEventApplicationModal}
  preSelectedEvent={selectedEventForApplication}
  on:close={handleClose}
  on:applicationSubmitted={handleApplicationSubmitted}
  on:vendorDataUpdated={handleVendorDataUpdated}
/>

<style>
  /* iOS-style animations and interactions */
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* Smooth transitions for all interactive elements */
  button {
    -webkit-tap-highlight-color: transparent;
  }

  /* Card hover effects */
  .group:hover {
    transform: translateY(-2px);
  }

  /* iOS-style shadow */
  .shadow-sm {
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  }

  .hover\:shadow-md:hover {
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  }

  /* Loading animation */
  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* Slide down animation for collapsible sections */
  @keyframes slideDown {
    from {
      opacity: 0;
      max-height: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      max-height: 2000px;
      transform: translateY(0);
    }
  }

  .animate-slideDown {
    animation: slideDown 0.3s ease-out forwards;
  }

  .space-y-4 > * {
    animation: fadeIn 0.3s ease-out;
  }

  .space-y-4 > *:nth-child(1) { animation-delay: 0.1s; }
  .space-y-4 > *:nth-child(2) { animation-delay: 0.2s; }
  .space-y-4 > *:nth-child(3) { animation-delay: 0.3s; }
  .space-y-4 > *:nth-child(4) { animation-delay: 0.4s; }
  .space-y-4 > *:nth-child(5) { animation-delay: 0.5s; }
  main {
    overflow-x: hidden !important;
    touch-action: pan-y !important;
    width: 100vw !important;
    max-width: 100vw !important;
  }
</style>