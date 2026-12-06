<!-- src/features/vendor-auth/components/VendorRegistrationFlow.svelte -->
<script lang="ts">
  import { onMount, afterUpdate, createEventDispatcher, tick } from 'svelte';
  import { Model } from 'survey-core';
  import 'survey-core/survey-core.min.css';
  import { vendorFormBuilderService } from '$features/adminDashboard/services/vendorFormService';
  import { vendorService } from '../services/vendorService';
  import { getActiveEvents } from '$features/events/services/eventService';
  import { toast } from 'svelte-sonner';
  import type { VendorRegistrationForm, VendorApplication } from '$features/adminDashboard/types/vendorForm';
  import type { AppEvent } from '$features/shared/types/event';
  import { auth } from '$lib/firebase';
  import { onAuthStateChanged } from 'firebase/auth';
  import { goto } from '$app/navigation';
  import { vendorLookupService } from '../services/vendorLookupService';
  import { vendorDataService } from '$features/shared/services/vendorDataService';
  import { storage, ref, getDownloadURL } from '$lib/firebase';

  const dispatch = createEventDispatcher();

  // Props
  export let setSelectedType: (() => void) | undefined = undefined;
  export let appliedEventIds: string[] = [];

  // Flow states
  let currentStep: 'event-selection' | 'auth-check' | 'form-fill' | 'confirmation' = 'event-selection';
  
  // Authentication
  let user: any = null;
  let authChecked = false;
  let pendingEvent: AppEvent | null = null;
  let isExistingVendor = false;
  let vendorInfo: any = null;
  
  // Data
  let events: AppEvent[] = [];
  let availableEvents: AppEvent[] = [];
  let selectedEvent: AppEvent | null = null;
  let activeForm: VendorRegistrationForm | null = null;
  let surveyModel: Model | null = null;
  let surveyContainer: HTMLDivElement;
  let surveyRendered = false;
  let isLoading = false;
  let eventsLoading = false;
  let formSubmitting = false;
  
  // File management system to store files outside of input elements
  let fileStorage: { [fieldName: string]: File[] } = {};
  
  // Loading states for various UI interactions
  let isSignInLoading = false;
  let isCreateAccountLoading = false;
  let isCancelLoading = false;
  let isBackToSelectionLoading = false;
  let isUploadingFiles = false;
  let isBackToEventsLoading = false;
  let isCloseModalLoading = false;
  let isBackButtonLoading = false;
  let isStartNewApplicationLoading = false;
  let selectedEventLoading = false;
  let loadingEventId = '';
  let submissionWarning = '';

  onMount(() => {
    console.log('VendorRegistrationFlow component mounted');
    
    // Set up authentication state listener
    const unsubscribe = onAuthStateChanged(auth, async (userData) => {
      user = userData;
      authChecked = true;
      console.log('🔐 Auth state:', user ? `Logged in as ${user.email}` : 'Not logged in');
      
      // Check if user is an existing vendor (for form logic, not redirects)
      if (userData) {
        try {
          vendorInfo = await vendorLookupService.checkIfUserIsVendor(userData.uid);
          isExistingVendor = !!vendorInfo;
          
          if (isExistingVendor) {
            console.log('🏪 Existing vendor detected:', vendorInfo);
            // Redirect to vendor dashboard applications tab for better UX
            setTimeout(() => {
              goto(`/vendor-dashboard/${vendorInfo.id}/applications`);
            }, 500);
            return;
          }
        } catch (error) {
          console.error('Error checking vendor status:', error);
          isExistingVendor = false;
        }
      }
      
      // If user just signed in and has a pending event, proceed with form (for new vendors)
      if (userData && pendingEvent && !isExistingVendor) {
        console.log('🎯 New user authenticated, proceeding with pending event:', pendingEvent.title);
        await proceedWithEventSelection(pendingEvent);
        pendingEvent = null;
      }
    });
    
    // Load events
    loadEvents();
    
    // Check URL parameters for returning users from login
    const checkUrlParams = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const eventIdFromUrl = urlParams.get('event');
      
      console.log('🔍 Checking URL parameters:', { 
        eventIdFromUrl, 
        hasUser: !!user, 
        eventsCount: events.length,
        currentStep 
      });
      
      if (eventIdFromUrl && user && events.length > 0) {
        // Find the event and auto-select it
        const targetEvent = events.find(e => e.id === eventIdFromUrl);
        if (targetEvent) {
          console.log('🔗 Auto-selecting event from URL:', targetEvent.title);
          // Clear URL parameters to avoid re-triggering
          const newUrl = new URL(window.location.href);
          newUrl.searchParams.delete('event');
          window.history.replaceState({}, '', newUrl.toString());
          
          await proceedWithEventSelection(targetEvent);
        } else {
          console.warn('⚠️ Event ID from URL not found in available events:', eventIdFromUrl);
        }
      }
    };
    
    // Check immediately and also set up a fallback check
    setTimeout(checkUrlParams, 100);
    setTimeout(checkUrlParams, 1000);
    setTimeout(checkUrlParams, 2000);
    
    return () => unsubscribe();
  });

  async function renderSurvey() {
    if (!surveyModel || !surveyContainer) {
      console.log('❌ Survey render prerequisites not met:', {
        hasModel: !!surveyModel,
        hasContainer: !!surveyContainer
      });
      return;
    }
    
    console.log('🎯 Rendering survey to container');
    console.log('🎨 Survey model details:', {
      pages: surveyModel.pages?.length || 0,
      questions: surveyModel.getAllQuestions()?.length || 0,
      currentPageName: surveyModel.currentPage?.name,
      title: surveyModel.title
    });
    
    try {
      await tick();
      surveyContainer.innerHTML = '';
      
      // Debug: Check model state before render
      if (surveyModel.pages && surveyModel.pages.length > 0) {
        surveyModel.pages.forEach((page: any, idx: number) => {
          console.log(`📄 Page ${idx + 1} (${page.name}):`, {
            questions: page.questions?.length || 0,
            visible: page.visible !== false,
            elements: page.elements?.length || 0
          });
        });
      }
      
      // Try SurveyJS render
      console.log('🔧 Attempting SurveyJS render...');
      surveyModel.render(surveyContainer);
      
      // Check if it worked with detailed analysis
      setTimeout(() => {
        (async () => {
          const childCount = surveyContainer.childElementCount;
          const hasContent = surveyContainer.innerHTML.trim().length > 0;
          
          console.log('🔍 Render result analysis:', {
            childElementCount: childCount,
            hasContent,
            innerHTML: surveyContainer.innerHTML.substring(0, 200) + (surveyContainer.innerHTML.length > 200 ? '...' : '')
          });
          
          if (childCount === 0 || !hasContent) {
            console.log('🔧 SurveyJS render failed or incomplete, creating manual form');
            await createManualForm();
          } else {
            console.log('✅ SurveyJS rendered successfully with', childCount, 'elements');
            // Apply additional enhancements to SurveyJS rendered form
            enhanceSurveyJSFileInputs();
          }
        })();
      }, 200);
      
      surveyRendered = true;
    } catch (error) {
      console.error('❌ Error rendering survey:', error);
      console.error('❌ Error details:', {
        message: (error as Error).message,
        name: (error as Error).name,
        stack: (error as Error).stack?.substring(0, 300)
      });
      await createManualForm();
      surveyRendered = true;
    }
  }

  async function createManualForm() {
    console.log('🔧 Creating manual form');
    console.log('🔧 Active form schema check:', {
      hasActiveForm: !!activeForm,
      hasSchema: !!activeForm?.schema,
      hasPages: !!activeForm?.schema?.pages,
      pagesLength: activeForm?.schema?.pages?.length || 0,
      hasElements: !!activeForm?.schema?.pages?.[0]?.elements,
      elementsLength: activeForm?.schema?.pages?.[0]?.elements?.length || 0
    });
    
    if (!activeForm?.schema?.pages) {
      console.log('🔧 No pages found, creating fallback form');
      await createFallbackForm();
      return;
    }
    
    // Collect all input elements from all pages
    let allElements: any[] = [];
    activeForm.schema.pages.forEach((page: any, pageIndex: number) => {
      if (page.elements && Array.isArray(page.elements)) {
        page.elements.forEach((element: any) => {
          // Handle different element types and extract input fields
          if (element.type === 'panel' && element.elements) {
            // Panel contains nested elements
            allElements.push(...element.elements);
          } else if (element.type === 'expression') {
            // Include expression elements as display-only content
            console.log('🔧 Including expression element:', element.name);
            allElements.push(element);
          } else if (['text', 'email', 'comment', 'dropdown', 'radiogroup', 'checkbox', 'boolean', 'file', 'tagbox', 'imagepicker', 'matrix', 'matrixdropdown', 'matrixdynamic'].includes(element.type)) {
            // Regular input elements
            allElements.push(element);
          } else {
            console.log('🔧 Unknown element type, trying to render:', element.type);
            allElements.push(element);
          }
        });
      }
    });
    
    if (allElements.length === 0) {
      console.log('🔧 No input elements found, creating fallback form');
      await createFallbackForm();
      return;
    }
    
    // Get auto-fill data for manual form
    let autoFillData = {};
    try {
      if (user) {
        autoFillData = await vendorDataService.getAutoFillData(user.uid) || {};
        console.log('🔧 Manual form auto-fill data:', autoFillData);
      }
    } catch (error) {
      console.warn('⚠️ Failed to get auto-fill data for manual form:', error);
    }
    
    console.log('🔧 Creating manual form with', allElements.length, 'input elements');
    let formHtml = '<div class="manual-survey"><form class="space-y-6">';
    
    // Group elements by page if possible
    let currentPageTitle = '';
    
    activeForm.schema.pages.forEach((page: any, pageIndex: number) => {
      if (page.title) {
        formHtml += `
          <div class="border-b border-gray-200 pb-4 mb-6">
            <h3 class="text-lg font-semibold text-gray-900">${page.title}</h3>
          </div>
        `;
      }
      
      if (page.elements && Array.isArray(page.elements)) {
        console.log(`📋 Page ${pageIndex + 1} elements:`, page.elements.map((e: any) => ({ type: e.type, name: e.name, title: e.title })));
        page.elements.forEach((element: any, elementIndex: number) => {
          console.log(`  └─ Rendering element ${elementIndex + 1}: ${element.type} - ${element.title || element.name}`);
          formHtml += renderFormElement(element, 0, autoFillData);
        });
      }
    });
    
    formHtml += `
      <div class="pt-6 border-t border-gray-200">
        <button type="submit" class="w-full px-6 py-3 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed" id="submit-button">
          <span class="submit-text">Submit Application</span>
          <span class="submit-loading hidden flex items-center justify-center">
            <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
            Submitting...
          </span>
        </button>
      </div>
    </form>
    </div>`;
    
    surveyContainer.innerHTML = formHtml;
    
    setupFormHandler();
  }
  
  function getAutoFillValue(fieldName: string, autoFillData: any, fieldTitle?: string): string {
    if (!fieldName || !autoFillData) return '';
    
    const fieldNameLower = fieldName.toLowerCase();
    const fieldTitleLower = (fieldTitle || '').toLowerCase();
    
    // Debug log
    console.log('🔍 getAutoFillValue called:', { fieldName, fieldTitle, autoFillDataKeys: Object.keys(autoFillData) });
    
    // CRITICAL: Check for conflicting field name vs title
    // If the title clearly indicates a phone/mobile field, don't match it to email
    const titleIndicatesPhone = fieldTitleLower.includes('phone') || 
                                fieldTitleLower.includes('mobile') || 
                                fieldTitleLower.includes('whatsapp') ||
                                fieldTitleLower.includes('contact number');
    
    const titleIndicatesEmail = fieldTitleLower.includes('email') || 
                               fieldTitleLower.includes('e-mail') ||
                               fieldTitleLower.includes('e mail');
    
    // If field name is "email" but title indicates phone, skip email matching
    if (fieldNameLower === 'email' && titleIndicatesPhone && !titleIndicatesEmail) {
      console.log(`⚠️ Field name is "email" but title "${fieldTitle}" indicates phone - checking for phone data only`);
      // Only try to match phone data
      if (autoFillData.contactPhone || autoFillData.phone || autoFillData.mobile || autoFillData.mobileNumber) {
        const phoneValue = autoFillData.contactPhone || autoFillData.phone || autoFillData.mobile || autoFillData.mobileNumber;
        console.log(`✅ Auto-fill phone match: ${fieldName} (title: "${fieldTitle}") → contactPhone = "${phoneValue}"`);
        return String(phoneValue);
      }
      console.log(`⚠️ No phone data available for: ${fieldName} (title: "${fieldTitle}")`);
      return '';
    }
    
    // Field mapping for common form fields
    const fieldMappings = {
      // Business information
      'businessName': ['businessName', 'business_name', 'companyName', 'company_name', 'brandName', 'brand_name'],
      'businessRegistrationNumber': ['businessRegistrationNumber', 'business_registration_number', 'registrationNumber', 'registration_number', 'companyRegNo', 'company_reg_no'],
      'businessType': ['businessType', 'business_type', 'companyType', 'company_type'],
      'businessCategory': ['businessCategory', 'business_category', 'category', 'vendorCategory', 'vendor_category'],
      'businessDescription': ['businessDescription', 'business_description', 'description', 'companyDescription', 'company_description'],
      
      // Contact information
      'contactName': ['contactName', 'contact_name', 'contactPerson', 'contact_person', 'name', 'fullName', 'full_name'],
      'contactEmail': ['contactEmail', 'contact_email', 'email', 'businessEmail', 'business_email'],
      'contactPhone': ['contactPhone', 'contact_phone', 'phone', 'phoneNumber', 'phone_number', 'mobile', 'mobileNumber', 'mobile_number'],
      
      // Address information
      'businessAddress': ['businessAddress', 'business_address', 'address', 'fullAddress', 'full_address'],
      'address1': ['address1', 'address_line_1', 'addressLine1', 'street', 'streetAddress', 'street_address'],
      'address2': ['address2', 'address_line_2', 'addressLine2'],
      'city': ['city', 'businessCity', 'business_city'],
      'state': ['state', 'businessState', 'business_state'],
      'postalCode': ['postalCode', 'postal_code', 'zipCode', 'zip_code'],
      'country': ['country', 'businessCountry', 'business_country'],
      
      // Website and social media
      'website': ['website', 'businessWebsite', 'business_website', 'websiteUrl', 'website_url'],
      'facebook': ['facebook', 'facebookUrl', 'facebook_url'],
      'instagram': ['instagram', 'instagramUrl', 'instagram_url'],
      'whatsapp': ['whatsapp', 'whatsappNumber', 'whatsapp_number']
    };
    
    // Find matching field mapping
    for (const [dataField, possibleNames] of Object.entries(fieldMappings)) {
      // Check field name matching (existing logic)
      const nameMatch = possibleNames.some(name => fieldNameLower.includes(name.toLowerCase()) || name.toLowerCase().includes(fieldNameLower));
      
      // Check field title matching (new logic)
      let titleMatch = false;
      if (fieldTitleLower) {
        titleMatch = possibleNames.some(name => {
          const nameLower = name.toLowerCase().replace(/_/g, ' ');
          return fieldTitleLower.includes(nameLower) || nameLower.includes(fieldTitleLower);
        });
        
        // Additional title-specific matching
        if (dataField === 'businessName' && (fieldTitleLower.includes('brand') || fieldTitleLower.includes('business') || fieldTitleLower.includes('company'))) {
          titleMatch = true;
        }
        if (dataField === 'contactName' && (fieldTitleLower.includes('contact person') || fieldTitleLower.includes('contact name') || fieldTitleLower.includes('representative'))) {
          titleMatch = true;
        }
        if (dataField === 'contactPhone' && (fieldTitleLower.includes('phone') || fieldTitleLower.includes('mobile') || fieldTitleLower.includes('contact number'))) {
          titleMatch = true;
        }
        if (dataField === 'contactEmail' && (fieldTitleLower.includes('email') || fieldTitleLower.includes('e-mail'))) {
          titleMatch = true;
        }
      }
      
      if ((nameMatch || titleMatch) && (autoFillData as any)[dataField]) {
        const value = String((autoFillData as any)[dataField]);
        console.log(`✅ Auto-fill match: ${fieldName} (title: "${fieldTitle}") → ${dataField} = "${value}"`);
        return value;
      }
    }
    
    // Direct field name match as fallback (but respect title override from above)
    if ((autoFillData as any)[fieldNameLower]) {
      const value = String((autoFillData as any)[fieldNameLower]);
      console.log(`✅ Auto-fill direct match: ${fieldName} → "${value}"`);
      return value;
    }
    
    console.log(`⚠️ No auto-fill match for: ${fieldName} (title: "${fieldTitle}")`);
    return '';
  }
  
  function renderFormElement(element: any, depth: number, autoFillData: any = {}): string {
    const required = element.isRequired ? 'required' : '';
    const requiredLabel = element.isRequired ? ' *' : '';
    const indent = depth > 0 ? 'ml-4' : '';
    
    // Get auto-fill value for this element
    const autoFillValue = getAutoFillValue(element.name, autoFillData, element.title);
    
    // Add hidden field to store question title for later retrieval
    const titleHiddenField = element.title ? `<input type="hidden" name="${element.name}_title" value="${element.title.replace(/"/g, '&quot;')}" />` : '';
    
    switch (element.type) {
      case 'text':
      case 'email':
        // Respect SurveyJS inputType when provided
        const rawInputType = element.inputType || (element.type === 'email' ? 'email' : 'text');
        const inputType = rawInputType === 'datetime' ? 'datetime-local' : rawInputType;
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            ${titleHiddenField}
            <input 
              type="${inputType}"
              name="${element.name}" 
              ${required}
              placeholder="${element.placeHolder || ''}"
              value="${autoFillValue || ''}"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]"
            />
          </div>
        `;
      
      case 'number':
      case 'date':
      case 'time':
      case 'datetime':
      case 'url':
        const t = element.type === 'datetime' ? 'datetime-local' : element.type;
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            ${titleHiddenField}
            <input 
              type="${t}"
              name="${element.name}"
              ${required}
              placeholder="${element.placeHolder || ''}"
              value="${autoFillValue || ''}"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]"
            />
          </div>
        `;
      
      case 'comment':
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            ${titleHiddenField}
            <textarea 
              name="${element.name}" 
              ${required}
              rows="${element.rows || 4}"
              placeholder="${element.placeHolder || ''}"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]"
            >${autoFillValue || ''}</textarea>
          </div>
        `;
      
      case 'dropdown':
        const choices = element.choices || [];
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            ${titleHiddenField}
            <select name="${element.name}" ${required} class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]">
              <option value="">Select an option</option>
              ${choices.map((choice: any) => {
                const choiceValue = choice.value || choice;
                const isSelected = autoFillValue && (autoFillValue === choiceValue || autoFillValue === choice.text || choice);
                return `<option value="${choiceValue}" ${isSelected ? 'selected' : ''}>${choice.text || choice}</option>`;
              }).join('')}
            </select>
          </div>
        `;
      
      case 'radiogroup':
        const radioChoices = element.choices || [];
        return `
          <div class="${indent}">
            <fieldset>
              <legend class="block text-sm font-medium text-gray-700 mb-2">
                ${element.title || element.name}${requiredLabel}
              </legend>
              ${titleHiddenField}
              <div class="space-y-2">
                ${radioChoices.map((choice: any, index: number) => {
                  const choiceValue = choice.value || choice;
                  const isChecked = autoFillValue && (autoFillValue === choiceValue || autoFillValue === choice.text || choice);
                  return `
                  <label class="flex items-center">
                    <input 
                      type="radio" 
                      name="${element.name}" 
                      value="${choiceValue}"
                      ${required && index === 0 ? 'required' : ''}
                      ${isChecked ? 'checked' : ''}
                      class="mr-2 text-[#10b982] focus:ring-[#10b982]"
                    />
                    <span class="text-sm text-gray-700">${choice.text || choice}</span>
                  </label>
                  `;
                }).join('')}
              </div>
            </fieldset>
          </div>
        `;
      
      case 'boolean':
        const isChecked = autoFillValue && (
          (typeof autoFillValue === 'boolean' && autoFillValue) || 
          String(autoFillValue).toLowerCase() === 'true' || 
          String(autoFillValue).toLowerCase() === 'on'
        );
        return `
          <div class="${indent}">
            <label class="flex items-center">
              <input 
                type="checkbox" 
                name="${element.name}" 
                value="true"
                ${required}
                ${isChecked ? 'checked' : ''}
                class="mr-2 text-[#10b982] focus:ring-[#10b982]"
              />
              <span class="text-sm font-medium text-gray-700">
                ${element.title || element.name}${requiredLabel}
              </span>
            </label>
          </div>
        `;
      
      case 'checkbox':
        const checkboxChoices = element.choices || [];
        return `
          <div class="${indent}">
            <fieldset>
              <legend class="block text-sm font-medium text-gray-700 mb-2">
                ${element.title || element.name}${requiredLabel}
              </legend>
              <div class="space-y-2">
                ${checkboxChoices.map((choice: any, index: number) => `
                  <label class="flex items-center">
                    <input 
                      type="checkbox" 
                      name="${element.name}[]" 
                      value="${choice.value || choice}"
                      ${required && index === 0 ? 'required' : ''}
                      class="mr-2 text-[#10b982] focus:ring-[#10b982] rounded"
                    />
                    <span class="text-sm text-gray-700">${choice.text || choice}</span>
                  </label>
                `).join('')}
              </div>
            </fieldset>
          </div>
        `;
      
      case 'matrix':
      case 'matrixdropdown':
      case 'matrixdynamic':
        const rows = element.rows || [];
        const columns = element.columns || [];
        return `
          <div class="${indent}">
            <fieldset>
              <legend class="block text-sm font-medium text-gray-700 mb-3">
                ${element.title || element.name}${requiredLabel}
              </legend>
              <div class="overflow-x-auto">
                <table class="min-w-full border border-gray-300">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="border border-gray-300 px-3 py-2 text-left text-sm font-medium text-gray-700"></th>
                      ${columns.map((col: any) => `
                        <th class="border border-gray-300 px-3 py-2 text-center text-sm font-medium text-gray-700">
                          ${col.value || col.text || col}
                        </th>
                      `).join('')}
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map((row: any, rowIndex: number) => `
                      <tr class="${rowIndex % 2 === 0 ? 'bg-white' : 'bg-gray-50'}">
                        <td class="border border-gray-300 px-3 py-2 text-sm text-gray-700 font-medium">
                          ${row.value || row.text || row}
                        </td>
                        ${columns.map((col: any) => `
                          <td class="border border-gray-300 px-3 py-2 text-center">
                            <input 
                              type="radio" 
                              name="${element.name}_${row.value || row}" 
                              value="${col.value || col}"
                              class="text-[#10b982] focus:ring-[#10b982]"
                            />
                          </td>
                        `).join('')}
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </fieldset>
          </div>
        `;
      
      case 'panel':
        let staticPanelHtml = '';
        if (element.title) {
          // Format description with proper line breaks and structure
          let formattedDescription = '';
          if (element.description) {
            // Replace newlines with <br> tags and preserve formatting
            formattedDescription = element.description
              .replace(/\n/g, '<br>')
              .replace(/🌍|📍|📅|🎪|🔥|📦|💰|🍔|🛍️|✨/g, '<span class="text-lg mr-1">$&</span>'); // Make emojis slightly larger
          }
          
          staticPanelHtml += `
            <div class="${indent} mb-6">
              <div class="bg-gradient-to-r from-gray-50 to-gray-100 rounded-lg p-4 border border-gray-200">
                <h4 class="text-lg font-semibold text-gray-800 mb-3 flex items-center gap-2">${element.title}</h4>
                ${formattedDescription ? `<div class="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">${formattedDescription}</div>` : ''}
              </div>
              ${element.elements && element.elements.length > 0 ? '<div class="mt-4 space-y-4 border-l-2 border-gray-200 pl-4">' : ''}
          `;
        }
        
        if (element.elements && Array.isArray(element.elements)) {
          element.elements.forEach((nestedElement: any) => {
            staticPanelHtml += renderFormElement(nestedElement, depth + 1, autoFillData);
          });
        }
        
        if (element.title) {
          staticPanelHtml += `
              ${element.elements && element.elements.length > 0 ? '</div>' : ''}
            </div>
          `;
        }
        return staticPanelHtml;
      
      case 'expression':
        // Render expression elements as display-only content
        // Try multiple properties: html, expression, description
        const expressionContent = element.html || element.description || element.expression || '';
        if (!expressionContent) {
          // If no content, don't render the expression block
          return '';
        }
        return `
          <div class="${indent}">
            <div class="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
              ${element.title ? `<h4 class="text-sm font-medium text-blue-800 mb-2">${element.title}</h4>` : ''}
              <div class="text-sm text-blue-700">
                ${expressionContent}
              </div>
            </div>
          </div>
        `;

      case 'html':
        // Raw HTML content block
        return `
          <div class="${indent}">
            ${element.html || ''}
          </div>
        `;

      case 'rating':
        const rateMax = typeof element.rateMax === 'number' ? element.rateMax : 5;
        const rateMin = typeof element.rateMin === 'number' ? element.rateMin : 1;
        const options = Array.from({ length: rateMax - rateMin + 1 }, (_, i) => rateMin + i);
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            <select name="${element.name}" ${required} class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]">
              <option value="">Select a rating</option>
              ${options.map(n => `<option value="${n}">${n}</option>`).join('')}
            </select>
            ${element.description ? `<p class="text-xs text-gray-500 mt-1">${element.description}</p>` : ''}
          </div>
        `;
      
      case 'file':
        console.log('📁 Generating file input for:', element.name, {
          allowMultiple: element.allowMultiple,
          willBeMultiple: element.allowMultiple !== false,
          acceptedTypes: element.acceptedTypes
        });
        
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            <div class="file-upload-container" data-field-name="${element.name}">
              <div class="relative">
                <input 
                  type="file" 
                  name="${element.name}" 
                  id="file-input-${element.name}"
                  ${required}
                  accept="${element.acceptedTypes || '*/*'}"
                  ${element.allowMultiple !== false ? 'multiple' : ''}
                  class="hidden"
                  data-accepted-types="${element.acceptedTypes || '*/*'}"
                  data-field-name="${element.name}"
                />
                <button 
                  type="button" 
                  onclick="document.getElementById('file-input-${element.name}').click()"
                  class="w-full px-4 py-3 border border-gray-300 rounded-md text-left bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#10b982] disabled:opacity-50 disabled:cursor-not-allowed"
                  data-choose-button="${element.name}"
                >
                  <div class="flex items-center">
                    <span class="file-button-text">Choose Files (Multiple)</span>
                    <div class="file-button-loading hidden ml-2">
                      <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-[#10b982]"></div>
                    </div>
                  </div>
                </button>
              </div>
              
              <!-- Selected files display -->
              <div class="selected-files-list mt-2 space-y-2" data-files-list="${element.name}">
                <!-- Files will be displayed here -->
              </div>
              
              <!-- Loading overlay for file processing -->
              <div class="file-loading-indicator hidden absolute inset-0 bg-white bg-opacity-90 flex items-center justify-center rounded-md z-10" data-loading-for="${element.name}">
                <div class="flex items-center text-blue-600">
                  <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
                  Processing files...
                </div>
              </div>
            </div>
            <div class="file-error-message text-red-600 text-sm mt-1 hidden" data-error-for="${element.name}"></div>
            ${element.description ? `<p class="text-xs text-gray-500 mt-1">${element.description}</p>` : ''}
          </div>
        `;
      
      case 'tagbox':
        const tagboxChoices = element.choices || [];
        
        // Special handling for social media/website fields (detect by title or name)
        const isSocialMediaField = (element.title || element.name || '').toLowerCase().match(/social.*media|website|social.*link/i);
        
        if (isSocialMediaField) {
          // Dynamic URL input field for social media/website
          const socialPlatforms = [
            { id: 'website', name: 'Website', icon: '🌐', placeholder: 'https://yourwebsite.com' },
            { id: 'facebook', name: 'Facebook', icon: '📘', placeholder: 'https://facebook.com/yourpage' },
            { id: 'instagram', name: 'Instagram', icon: '📷', placeholder: 'https://instagram.com/yourprofile' },
            { id: 'twitter', name: 'Twitter/X', icon: '🐦', placeholder: 'https://twitter.com/yourhandle' },
            { id: 'whatsapp', name: 'WhatsApp', icon: '💬', placeholder: '+60123456789 or https://wa.me/60123456789' },
            { id: 'tiktok', name: 'TikTok', icon: '🎵', placeholder: 'https://tiktok.com/@yourprofile' },
            { id: 'youtube', name: 'YouTube', icon: '▶️', placeholder: 'https://youtube.com/@yourchannel' },
            { id: 'linkedin', name: 'LinkedIn', icon: '💼', placeholder: 'https://linkedin.com/company/yourcompany' }
          ];
          
          return `
            <div class="${indent}" id="social-media-container-${element.name}">
              <label class="block text-sm font-medium text-gray-700 mb-2">
                ${element.title || element.name}${requiredLabel}
              </label>
              <div class="text-xs text-gray-500 mb-3">
                Add your website and social media links. Click "+ Add Link" to add multiple platforms.
              </div>
              
              <div class="space-y-3" id="social-links-list-${element.name}">
                <!-- Links will be added here dynamically -->
              </div>
              
              <button 
                type="button" 
                onclick="addSocialMediaLink_${element.name}()" 
                class="mt-3 px-4 py-2 text-sm font-medium text-[#10b982] border border-[#10b982] rounded-lg hover:bg-[#10b982] hover:text-white transition-colors"
              >
                + Add Link
              </button>
              
              <!-- Hidden input to store the JSON data -->
              <input 
                type="hidden" 
                name="${element.name}" 
                id="social-data-${element.name}"
                ${required ? 'required' : ''}
              />
              
              <scr` + `ipt>
                (function() {
                  const platforms = ${JSON.stringify(socialPlatforms)};
                  const fieldName = '${element.name}';
                  let linkCounter = 0;
                  const socialLinks = {};
                  
                  // Auto-fill with existing vendor data if available
                  const autoFillData = window.vendorAutoFillData || {};
                  ['website', 'facebook', 'instagram', 'twitter', 'whatsapp', 'tiktok', 'youtube', 'linkedin'].forEach(platform => {
                    if (autoFillData[platform]) {
                      socialLinks[platform] = autoFillData[platform];
                      addSocialMediaLinkWithData(platform, autoFillData[platform]);
                    }
                  });
                  
                  window['addSocialMediaLink_' + fieldName] = function() {
                    linkCounter++;
                    const linkId = 'link-' + linkCounter;
                    const container = document.getElementById('social-links-list-' + fieldName);
                    
                    const linkHtml = \`
                      <div class="flex items-start gap-2 p-3 bg-gray-50 rounded-lg" id="\${linkId}">
                        <select 
                          class="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#10b982]" 
                          onchange="updateSocialData_\${fieldName}()"
                          data-link-id="\${linkId}"
                        >
                          <option value="">Select platform</option>
                          \${platforms.map(p => \`<option value="\${p.id}">\${p.icon} \${p.name}</option>\`).join('')}
                        </select>
                        <input 
                          type="url" 
                          placeholder="https://" 
                          class="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#10b982]"
                          oninput="updateSocialData_\${fieldName}()"
                          data-link-id="\${linkId}"
                        />
                        <button 
                          type="button" 
                          onclick="removeSocialLink_\${fieldName}('\${linkId}')" 
                          class="p-2 text-red-500 hover:text-red-700 rounded-md hover:bg-red-50"
                          aria-label="Remove link"
                        >
                          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </div>
                    \`;
                    
                    container.insertAdjacentHTML('beforeend', linkHtml);
                    updatePlaceholder_\${fieldName}();
                  };
                  
                  function addSocialMediaLinkWithData(platform, url) {
                    linkCounter++;
                    const linkId = 'link-' + linkCounter;
                    const container = document.getElementById('social-links-list-' + fieldName);
                    
                    const platformData = platforms.find(p => p.id === platform) || platforms[0];
                    
                    const linkHtml = \`
                      <div class="flex items-start gap-2 p-3 bg-gray-50 rounded-lg" id="\${linkId}">
                        <select 
                          class="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#10b982]" 
                          onchange="updateSocialData_\${fieldName}()"
                          data-link-id="\${linkId}"
                        >
                          <option value="">Select platform</option>
                          \${platforms.map(p => \`<option value="\${p.id}" \${p.id === platform ? 'selected' : ''}>\${p.icon} \${p.name}</option>\`).join('')}
                        </select>
                        <input 
                          type="url" 
                          value="\${url}" 
                          placeholder="\${platformData.placeholder}" 
                          class="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#10b982]"
                          oninput="updateSocialData_\${fieldName}()"
                          data-link-id="\${linkId}"
                        />
                        <button 
                          type="button" 
                          onclick="removeSocialLink_\${fieldName}('\${linkId}')" 
                          class="p-2 text-red-500 hover:text-red-700 rounded-md hover:bg-red-50"
                          aria-label="Remove link"
                        >
                          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </div>
                    \`;
                    
                    container.insertAdjacentHTML('beforeend', linkHtml);
                    updateSocialData_\${fieldName}();
                    updatePlaceholder_\${fieldName}();
                  }
                  
                  window['removeSocialLink_' + fieldName] = function(linkId) {
                    const element = document.getElementById(linkId);
                    if (element) {
                      element.remove();
                      updateSocialData_\${fieldName}();
                    }
                  };
                  
                  window['updateSocialData_' + fieldName] = function() {
                    const container = document.getElementById('social-links-list-' + fieldName);
                    const links = container.querySelectorAll('[data-link-id]');
                    const data = {};
                    
                    links.forEach(link => {
                      const linkId = link.getAttribute('data-link-id');
                      const platformSelect = container.querySelector(\`select[data-link-id="\${linkId}"]\`);
                      const urlInput = container.querySelector(\`input[data-link-id="\${linkId}"]\`);
                      
                      if (platformSelect && urlInput && platformSelect.value && urlInput.value) {
                        data[platformSelect.value] = urlInput.value;
                      }
                    });
                    
                    const hiddenInput = document.getElementById('social-data-' + fieldName);
                    hiddenInput.value = JSON.stringify(data);
                    
                    // Update required validation
                    ${required ? `
                    if (Object.keys(data).length > 0) {
                      hiddenInput.removeAttribute('required');
                    } else {
                      hiddenInput.setAttribute('required', 'required');
                    }
                    ` : ''}
                    
                    updatePlaceholder_\${fieldName}();
                  };
                  
                  function updatePlaceholder_\${fieldName}() {
                    const container = document.getElementById('social-links-list-' + fieldName);
                    const selects = container.querySelectorAll('select[data-link-id]');
                    
                    selects.forEach(select => {
                      const linkId = select.getAttribute('data-link-id');
                      const urlInput = container.querySelector(\`input[data-link-id="\${linkId}"]\`);
                      const platform = platforms.find(p => p.id === select.value);
                      
                      if (urlInput && platform) {
                        urlInput.placeholder = platform.placeholder;
                      }
                    });
                  }
                  
                  // Add one empty link by default if no auto-fill data
                  if (Object.keys(socialLinks).length === 0) {
                    window['addSocialMediaLink_' + fieldName]();
                  }
                })();
              </scr` + `ipt>
            </div>
          `;
        }
        
        // Default tagbox rendering for non-social-media fields
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            <div class="space-y-2">
              ${tagboxChoices.map((choice: any, index: number) => `
                <label class="flex items-center">
                  <input 
                    type="checkbox" 
                    name="${element.name}[]" 
                    value="${choice.value || choice}"
                    ${required && index === 0 ? 'required' : ''}
                    class="mr-2 text-[#10b982] focus:ring-[#10b982] rounded"
                  />
                  <span class="text-sm text-gray-700">${choice.text || choice}</span>
                </label>
              `).join('')}
            </div>
            ${element.description ? `<p class="text-xs text-gray-500 mt-1">${element.description}</p>` : ''}
          </div>
        `;
      
      case 'imagepicker':
        const imageChoices = element.choices || [];
        return `
          <div class="${indent}">
            <fieldset>
              <legend class="block text-sm font-medium text-gray-700 mb-3">
                ${element.title || element.name}${requiredLabel}
              </legend>
              <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                ${imageChoices.map((choice: any, index: number) => `
                  <label class="relative cursor-pointer">
                    <input 
                      type="${element.multiSelect ? 'checkbox' : 'radio'}" 
                      name="${element.name}${element.multiSelect ? '[]' : ''}" 
                      value="${choice.value || choice.imageLink}"
                      ${required && index === 0 && !element.multiSelect ? 'required' : ''}
                      class="sr-only peer"
                    />
                    <div class="border-2 border-gray-300 rounded-lg p-2 peer-checked:border-[#10b982] peer-checked:bg-[#10b982]/5 transition-colors">
                      <img 
                        src="${choice.imageLink || choice}" 
                        alt="${choice.text || 'Option ' + (index + 1)}"
                        class="w-full h-24 object-cover rounded-md mb-2"
                        onerror="this.src='data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3QgeD0iMyIgeT0iMyIgd2lkdGg9IjE4IiBoZWlnaHQ9IjE4IiByeD0iMiIgc3Ryb2tlPSIjOTk5IiBzdHJva2Utd2lkdGg9IjIiLz4KPGNpcmNsZSBjeD0iOC41IiBjeT0iOC41IiByPSIxLjUiIGZpbGw9IiM5OTkiLz4KPHBhdGggZD0ibTIxIDEzLTQtNEw5IDEyIiBzdHJva2U9IiM5OTkiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+Cjwvc3ZnPgo='"
                      />
                      ${choice.text ? `<p class="text-xs text-center text-gray-600">${choice.text}</p>` : ''}
                    </div>
                  </label>
                `).join('')}
              </div>
              ${element.description ? `<p class="text-xs text-gray-500 mt-2">${element.description}</p>` : ''}
            </fieldset>
          </div>
        `;
      
      case 'image':
        // Display-only image (admin-provided)
        const imgWidth = element.imageWidth ? `width: ${typeof element.imageWidth === 'number' ? element.imageWidth + 'px' : element.imageWidth};` : '';
        const imgHeight = element.imageHeight ? `height: ${typeof element.imageHeight === 'number' ? element.imageHeight + 'px' : element.imageHeight};` : '';
        const objectFit = element.imageFit || 'cover';
        const imagePath = element.imageLink || '';
        let imgTag = '';
        if (/^data:image\/.+;base64,/.test(imagePath)) {
          // Base64 data URI
          imgTag = `<img src="${imagePath}" alt="${element.altText || element.title || element.name || 'Image'}" style="${imgWidth}${imgHeight}object-fit: ${objectFit}; display: block; width: 100%;" onerror=\"this.style.display='none'\" />`;
        } else if (/^https?:\/\//i.test(imagePath)) {
          // Direct URL
          imgTag = `<img src="${imagePath}" alt="${element.altText || element.title || element.name || 'Image'}" style="${imgWidth}${imgHeight}object-fit: ${objectFit}; display: block; width: 100%;" onerror=\"this.style.display='none'\" />`;
        } else if (imagePath) {
          // Firebase Storage path
          imgTag = `<img data-storage-path="${imagePath}" src="" alt="${element.altText || element.title || element.name || 'Image'}" style="${imgWidth}${imgHeight}object-fit: ${objectFit}; display: block; width: 100%;" onerror=\"this.style.display='none'\" />`;
        }
        return `
          <div class="${indent}">
            ${element.title ? `<label class=\"block text-sm font-medium text-gray-700 mb-2\">${element.title}</label>` : ''}
            <div class="rounded-md border border-gray-200 overflow-hidden bg-gray-50">
              ${imgTag}
            </div>
            ${element.description ? `<p class=\"text-xs text-gray-500 mt-2\">${element.description}</p>` : ''}
          </div>
        `;
      
      case 'paneldynamic':
        // Dynamic repeatable panels - event-delegated add/remove using <template>
        // Support both templateElements and template.elements (if provided)
        const templateElements = element.templateElements || (element.template && element.template.elements) || [];
        
        // CRITICAL: Check if this paneldynamic contains a social media tagbox
        // If so, skip it entirely - the tagbox has its own custom "+ Add Link" UI
        console.log('🔍 Checking paneldynamic template elements:', {
          panelName: element.name,
          panelTitle: element.title,
          templateElements: templateElements.map((t: any) => ({
            type: t.type,
            name: t.name,
            title: t.title
          }))
        });
        
        const hasSocialMediaTagbox = templateElements.some((tpl: any) => {
          if (tpl.type === 'tagbox') {
            const title = (tpl.title || '').toLowerCase();
            const name = (tpl.name || '').toLowerCase();
            const isSocialField = title.includes('social') || title.includes('website') || 
                                 name.includes('social') || name.includes('website') ||
                                 title.includes('link') || title.includes('media');
            console.log('🔍 Found tagbox:', { name: tpl.name, title: tpl.title, isSocialField });
            return isSocialField;
          }
          return false;
        });
        
        // Also check if paneldynamic template contains fields named "platform" and "url"
        // This is a strong indicator of social media links structure
        const hasplatformUrlPattern = templateElements.some((tpl: any) => 
          (tpl.name || '').toLowerCase().includes('platform')
        ) && templateElements.some((tpl: any) => 
          (tpl.name || '').toLowerCase().includes('url')
        );
        
        if (hasplatformUrlPattern) {
          console.log('🔍 Found platform+url pattern in paneldynamic - likely social media links');
        }
        
        if (hasSocialMediaTagbox || hasplatformUrlPattern) {
          console.log('🚫 SKIPPING PANELDYNAMIC - contains social media field(s):', element.name);
          // Don't render anything - the social media UI will be rendered by its parent panel
          return '';
        }
        
        console.log('✅ Rendering paneldynamic normally:', element.name);
        
        const allowAdd = element.allowAddPanel !== false;
        const allowRemove = element.allowRemovePanel !== false;
        const minPanelCount = Number.isFinite(element.minPanelCount) ? element.minPanelCount : 0;
        const maxPanelCount = Number.isFinite(element.maxPanelCount) ? element.maxPanelCount : 100;
        const initialCount = Math.max(Number.isFinite(element.panelCount) ? element.panelCount : minPanelCount, minPanelCount);
        
        console.log('🔧 Paneldynamic debug:', {
          name: element.name,
          title: element.title,
          allowAdd,
          allowRemove,
          allowAddPanel: element.allowAddPanel,
          allowRemovePanel: element.allowRemovePanel,
          templateElementsCount: templateElements.length,
          initialCount,
          minPanelCount,
          maxPanelCount,
          templateElementTypes: templateElements.map((t: any) => ({ type: t.type, name: t.name, title: t.title }))
        });

        // Build a reusable template with placeholder __INDEX__
        // Filter out nested panel elements to prevent entire sections from being duplicated
        let panelTemplateHtml = '';
        
        templateElements.forEach((tplElement: any, tplIdx: number) => {
          // Skip panel elements inside paneldynamic templates - they shouldn't be there
          if (tplElement.type === 'panel') {
            console.warn('⚠️ Panel element found inside paneldynamic template - skipping to prevent duplication:', tplElement.title || tplElement.name);
            return;
          }
          
          const indexedElement = { ...tplElement, name: `${element.name}[__INDEX__][${tplElement.name}]` };
          const elementHtml = renderFormElement(indexedElement, 0, autoFillData);
          console.log(`🔧 Template element ${tplIdx + 1} HTML:`, {
            type: tplElement.type,
            name: tplElement.name,
            htmlLength: elementHtml.length,
            openDivs: (elementHtml.match(/<div/g) || []).length,
            closeDivs: (elementHtml.match(/<\/div>/g) || []).length,
            balanced: (elementHtml.match(/<div/g) || []).length === (elementHtml.match(/<\/div>/g) || []).length
          });
          panelTemplateHtml += elementHtml;
        });
        
        console.log('🔧 Template HTML length:', panelTemplateHtml.length, 'characters');
        console.log('🔧 Template HTML div balance:', {
          openDivs: (panelTemplateHtml.match(/<div/g) || []).length,
          closeDivs: (panelTemplateHtml.match(/<\/div>/g) || []).length,
          balanced: (panelTemplateHtml.match(/<div/g) || []).length === (panelTemplateHtml.match(/<\/div>/g) || []).length
        });

        // Build initial panels according to initialCount
        let initialItemsHtml = '';
        for (let i = 0; i < initialCount; i++) {
          const itemHtml = panelTemplateHtml.replace(/__INDEX__/g, String(i));
          const itemWrapper = `
            <div class="border border-gray-200 rounded-md p-3 panel-item" data-panel-index="${i}">
              <div class="flex items-center justify-between mb-2">
                <h5 class="text-sm font-medium text-gray-700">${element.panelTitle || 'Item'} <span class="panel-title-index">${i + 1}</span></h5>
                ${allowRemove ? `<button type="button" class="text-xs text-red-600 hover:text-red-800 panel-remove-btn">${element.panelRemoveText || 'Remove'}</button>` : ''}
              </div>
              <div class="space-y-3">${itemHtml}</div>
            </div>`;
          console.log(`🔧 Initial item ${i + 1} HTML balance:`, {
            openDivs: (itemWrapper.match(/<div/g) || []).length,
            closeDivs: (itemWrapper.match(/<\/div>/g) || []).length,
            balanced: (itemWrapper.match(/<div/g) || []).length === (itemWrapper.match(/<\/div>/g) || []).length
          });
          initialItemsHtml += itemWrapper;
        }

        // Wrap the whole paneldynamic in a container to isolate it - build HTML carefully to prevent nesting issues
        let panelHtml = '';
        
        // Open outer container
        panelHtml += `<div class="${indent}">`;
        
        // Open inner panel container
        panelHtml += `<div class="border border-gray-200 rounded-lg p-4 mb-4" data-panel-container="${element.name}" data-min-panels="${minPanelCount}" data-max-panels="${maxPanelCount}" data-allow-add="${allowAdd ? '1' : '0'}" data-allow-remove="${allowRemove ? '1' : '0'}">`;
        
        // Add header
        panelHtml += `<div class="mb-3">`;
        panelHtml += `<label class="block text-sm font-medium text-gray-700">${element.title || element.name}${requiredLabel}</label>`;
        if (element.description) {
          panelHtml += `<p class="text-xs text-gray-500 mt-1">${element.description}</p>`;
        }
        panelHtml += `</div>`; // Close header div
        
        // Add panel-items container
        panelHtml += `<div class="space-y-4 panel-items">`;
        panelHtml += initialItemsHtml || '<div class="text-sm text-gray-500 italic">No items yet. Click "Add" to create one.</div>';
        panelHtml += `</div>`; // Close panel-items div
        
        // Add the Add button (sibling to panel-items, inside panel-container)
        if (allowAdd) {
          panelHtml += `<button type="button" class="mt-3 px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors panel-add-btn">${element.panelAddText ? `+ ${element.panelAddText}` : '+ Add Item'}</button>`;
        }
        
        // Add template (sibling to button, inside panel-container)
        panelHtml += `<template class="panel-template">`;
        panelHtml += panelTemplateHtml; // Template content
        panelHtml += `</template>`;
        
        // Close inner panel container
        panelHtml += `</div>`;
        
        // Close outer container
        panelHtml += `</div>`;
        
        const openDivCount = (panelHtml.match(/<div/g) || []).length;
        const closeDivCount = (panelHtml.match(/<\/div>/g) || []).length;
        console.log('🔧 Paneldynamic HTML structure check:', {
          openDivTags: openDivCount,
          closeDivTags: closeDivCount,
          balanced: openDivCount === closeDivCount,
          htmlLength: panelHtml.length
        });
        
        if (openDivCount !== closeDivCount) {
          console.error('❌ UNBALANCED DIV TAGS IN PANELDYNAMIC!', {
            openDivCount,
            closeDivCount,
            difference: openDivCount - closeDivCount
          });
        }
        
        return panelHtml;
      
      default:
        // Fallback for unknown element types
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            <input 
              type="text" 
              name="${element.name}" 
              ${required}
              placeholder="Enter ${element.title || element.name}"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]"
            />
            <p class="text-xs text-gray-500 mt-1">Unsupported field type: ${element.type}</p>
          </div>
        `;
    }
  }

  function validateFileInput(input: HTMLInputElement): boolean {
    const fieldName = input.dataset.fieldName || input.name;
    
    // Use CSS.escape to properly escape field names with spaces and special characters
    const escapedFieldName = CSS.escape(fieldName);
    
    const errorElement = surveyContainer.querySelector(`[data-error-for="${escapedFieldName}"]`) as HTMLElement;
    const acceptedTypes = input.dataset.acceptedTypes || input.accept || '*/*';
    
    console.log('🔍 validateFileInput called:', {
      fieldName,
      filesCount: input.files?.length || 0,
      acceptedTypes,
      inputAccept: input.accept,
      datasetAcceptedTypes: input.dataset.acceptedTypes
    });
    
    // Clear previous error
    if (errorElement) {
      errorElement.classList.add('hidden');
      errorElement.textContent = '';
    }
    input.classList.remove('border-red-500');
    
    // If no file selected, no validation needed (required attribute handles empty state)
    if (!input.files || input.files.length === 0) {
      console.log('✅ validateFileInput: No files to validate');
      return true;
    }
    
    // Skip validation if accepting all types
    if (acceptedTypes === '*/*') {
      console.log('✅ validateFileInput: Accepting all file types');
      return true;
    }
    
    // Parse accepted types
    const acceptedTypesArray = acceptedTypes.split(',').map(t => t.trim().toLowerCase());
    
    // Validate each selected file
    for (let i = 0; i < input.files.length; i++) {
      const file = input.files[i];
      const fileType = file.type.toLowerCase();
      const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
      
      // Check if file type or extension matches accepted types
      const isValid = acceptedTypesArray.some(acceptedType => {
        // Match MIME type (e.g., "image/png")
        if (acceptedType.includes('/') && fileType === acceptedType) {
          return true;
        }
        // Match MIME type wildcard (e.g., "image/*")
        if (acceptedType.includes('/*')) {
          const category = acceptedType.split('/')[0];
          if (fileType.startsWith(category + '/')) {
            return true;
          }
        }
        // Match file extension (e.g., ".pdf")
        if (acceptedType.startsWith('.') && fileExtension === acceptedType) {
          return true;
        }
        return false;
      });
      
      if (!isValid) {
        // Show error message
        if (errorElement) {
          errorElement.classList.remove('hidden');
          errorElement.textContent = `❌ Invalid file type "${file.name}". Accepted types: ${acceptedTypes}`;
        }
        input.classList.add('border-red-500');
        
        // Clear the invalid file
        input.value = '';
        
        // Clear file display
        const filesList = document.querySelector(`[data-files-list="${escapedFieldName}"]`) as HTMLElement;
        const buttonText = document.querySelector(`[data-choose-button="${escapedFieldName}"] .file-button-text`) as HTMLElement;
        if (filesList) {
          filesList.innerHTML = '';
        }
        if (buttonText) {
          buttonText.textContent = 'Choose Files (Multiple)';
        }
        
        toast.error(`Invalid file type for "${file.name}". Please select a file matching: ${acceptedTypes}`);
        return false;
      }
    }
    
    return true;
  }

  function removeSelectedFileHandler(fieldName: string, fileIndex: number, buttonElement: HTMLButtonElement) {
    console.log('🗑️ removeSelectedFileHandler called:', { fieldName, fileIndex });
    
    // Check if we have files stored for this field
    if (!fileStorage[fieldName] || !Array.isArray(fileStorage[fieldName])) {
      console.error('❌ No files found in storage for field:', fieldName);
      return;
    }
    
    const storedFiles = fileStorage[fieldName];
    
    // Validate file index
    if (fileIndex < 0 || fileIndex >= storedFiles.length) {
      console.error('❌ Invalid file index:', {
        fileIndex,
        totalFiles: storedFiles.length
      });
      return;
    }
    
    console.log('� Before removal:', {
      filesCount: storedFiles.length,
      removingIndex: fileIndex,
      fileName: storedFiles[fileIndex]?.name
    });
    
    // Use CSS.escape to properly escape field names with spaces and special characters
    const escapedFieldName = CSS.escape(fieldName);
    
    const input = surveyContainer.querySelector(`[data-field-name="${escapedFieldName}"]`) as HTMLInputElement;
    
    if (!input) {
      console.error('❌ Input element not found for field:', fieldName);
      return;
    }
    
    // Show loading state on remove button
    const removeIcon = buttonElement.querySelector('.remove-icon') as HTMLElement;
    const removeLoading = buttonElement.querySelector('.remove-loading') as HTMLElement;
    
    if (removeIcon && removeLoading) {
      buttonElement.disabled = true;
      removeIcon.classList.add('hidden');
      removeLoading.classList.remove('hidden');
      console.log('✅ Remove button loading state activated');
    }
    
    // Simulate removal delay for better UX
    setTimeout(() => {
      try {
        // Remove file from our storage
        storedFiles.splice(fileIndex, 1);
        fileStorage[fieldName] = storedFiles;
        
        console.log('📋 After removal from storage:', {
          filesCount: storedFiles.length
        });
        
        // Update the input element's files property to match our storage
        const dt = new DataTransfer();
        storedFiles.forEach(file => {
          dt.items.add(file);
        });
        input.files = dt.files;
        
        // Update display using the updated input element
        updateFileDisplayWithElement(fieldName, input);
        
        console.log('✅ File removal completed successfully');
        
      } catch (error) {
        console.error('❌ Error removing file:', error);
      } finally {
        // Reset button loading state
        if (removeIcon && removeLoading) {
          buttonElement.disabled = false;
          removeIcon.classList.remove('hidden');
          removeLoading.classList.add('hidden');
          console.log('✅ Remove button loading state deactivated');
        }
      }
    }, 200);
  }
  
  function updateFileDisplay(fieldName: string) {
    console.log('🔄 updateFileDisplay called for field:', fieldName);
    
    // Use CSS.escape to properly escape field names with spaces and special characters
    const escapedFieldName = CSS.escape(fieldName);
    
    const input = surveyContainer.querySelector(`[data-field-name="${escapedFieldName}"]`) as HTMLInputElement;
    const filesList = surveyContainer.querySelector(`[data-files-list="${escapedFieldName}"]`) as HTMLElement;
    const buttonText = surveyContainer.querySelector(`[data-choose-button="${escapedFieldName}"] .file-button-text`) as HTMLElement;
    
    // Debug the actual input element
    if (input) {
      console.log('🔍 Input element details:', {
        id: input.id,
        name: input.name,
        type: input.type,
        multiple: input.hasAttribute('multiple'),
        files: input.files,
        filesLength: input.files?.length || 0,
        value: input.value
      });
      
      // Try to get files directly from the input element
      if (input.files) {
        console.log('📁 Files in input.files:');
        for (let i = 0; i < input.files.length; i++) {
          console.log(`  File ${i}:`, input.files[i].name, `(${input.files[i].size} bytes)`);
        }
      }
    }
    
    console.log('📋 updateFileDisplay elements check:', {
      hasInput: !!input,
      hasFilesList: !!filesList,
      hasButtonText: !!buttonText,
      inputFiles: input?.files?.length || 0
    });
    
    if (!input || !filesList) {
      console.warn('⚠️ updateFileDisplay: Missing required elements');
      return;
    }
    
    if (input.files && input.files.length > 0) {
      console.log(`📁 Displaying ${input.files.length} file(s)`);
      let filesHtml = '';
      for (let i = 0; i < input.files.length; i++) {
        const file = input.files[i];
        filesHtml += `
          <div class="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-md" data-file-index="${i}">
            <div class="flex items-center space-x-2">
              <div class="text-blue-600">📎</div>
              <div>
                <div class="text-sm font-medium text-gray-900">${file.name}</div>
                <div class="text-xs text-gray-500">${(file.size / 1024).toFixed(1)} KB</div>
              </div>
            </div>
            <button 
              type="button" 
              class="relative text-red-600 hover:text-red-800 transition-colors p-3 disabled:opacity-50 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-red-50 rounded-md"
              title="Remove file"
              data-remove-btn="${fieldName}-${i}"
            >
              <svg class="w-5 h-5 remove-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
              </svg>
              <div class="remove-loading hidden absolute inset-0 flex items-center justify-center bg-white bg-opacity-90 rounded-md">
                <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600"></div>
              </div>
            </button>
          </div>
        `;
      }
      filesList.innerHTML = filesHtml;
      console.log('✅ Files display HTML updated');
      
      if (buttonText) {
        const newText = input.files.length === 1 
          ? '1 file selected' 
          : input.files.length + ' files selected';
        buttonText.textContent = newText;
        console.log('✅ Button text updated to:', newText);
      }
    } else {
      // No files left
      filesList.innerHTML = '';
      if (buttonText) {
        buttonText.textContent = 'Choose Files (Multiple)';
        console.log('✅ Reset to default button text');
      }
    }
    
    console.log('✅ updateFileDisplay completed');
  }

  function updateFileDisplayWithElement(fieldName: string, input: HTMLInputElement) {
    console.log('🔄 updateFileDisplayWithElement called for field:', fieldName);
    
    // Use CSS.escape to properly escape field names with spaces and special characters
    const escapedFieldName = CSS.escape(fieldName);
    
    const filesList = surveyContainer.querySelector(`[data-files-list="${escapedFieldName}"]`) as HTMLElement;
    const buttonText = surveyContainer.querySelector(`[data-choose-button="${escapedFieldName}"] .file-button-text`) as HTMLElement;
    
    // Debug the provided input element
    console.log('🔍 Provided input element details:', {
      id: input.id,
      name: input.name,
      type: input.type,
      multiple: input.hasAttribute('multiple'),
      files: input.files,
      filesLength: input.files?.length || 0,
      value: input.value
    });
    
    // Try to get files directly from the provided input element
    if (input.files && input.files.length > 0) {
      console.log('📁 Files in provided input.files:');
      for (let i = 0; i < input.files.length; i++) {
        console.log(`  File ${i}:`, input.files[i].name, `(${input.files[i].size} bytes)`);
      }
    }
    
    console.log('📋 updateFileDisplayWithElement elements check:', {
      hasInput: !!input,
      hasFilesList: !!filesList,
      hasButtonText: !!buttonText,
      inputFiles: input?.files?.length || 0
    });
    
    if (!input || !filesList) {
      console.warn('⚠️ updateFileDisplayWithElement: Missing required elements');
      return;
    }
    
    if (input.files && input.files.length > 0) {
      console.log(`📁 Displaying ${input.files.length} file(s)`);
      let filesHtml = '';
      for (let i = 0; i < input.files.length; i++) {
        const file = input.files[i];
        filesHtml += `
          <div class="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-md" data-file-index="${i}">
            <div class="flex items-center space-x-2">
              <div class="text-blue-600">📎</div>
              <div>
                <div class="text-sm font-medium text-gray-900">${file.name}</div>
                <div class="text-xs text-gray-500">${(file.size / 1024).toFixed(1)} KB</div>
              </div>
            </div>
            <button 
              type="button" 
              class="relative text-red-600 hover:text-red-800 transition-colors p-3 disabled:opacity-50 min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-red-50 rounded-md"
              title="Remove file"
              data-remove-btn="${fieldName}-${i}"
            >
              <svg class="w-5 h-5 remove-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
              </svg>
              <div class="remove-loading hidden absolute inset-0 flex items-center justify-center bg-white bg-opacity-90 rounded-md">
                <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600"></div>
              </div>
            </button>
          </div>
        `;
      }
      filesList.innerHTML = filesHtml;
      console.log('✅ Files display HTML updated');
      
      if (buttonText) {
        const newText = input.files.length === 1 
          ? '1 file selected' 
          : input.files.length + ' files selected';
        buttonText.textContent = newText;
        console.log('✅ Button text updated to:', newText);
      }
    } else {
      // No files left
      filesList.innerHTML = '';
      if (buttonText) {
        buttonText.textContent = 'Choose Files (Multiple)';
        console.log('✅ Reset to default button text');
      }
    }
    
    console.log('✅ updateFileDisplayWithElement completed');
  }

  function configureSurveyFileUploads(surveyModel: any) {
    try {
      console.log('🔧 Configuring SurveyJS file uploads...');
      
      // Find all file questions and configure them for multiple uploads
      const allQuestions = surveyModel.getAllQuestions();
      
      allQuestions.forEach((question: any) => {
        if (question.getType() === 'file') {
          console.log('📁 Configuring file question:', question.name);
          
          // Enable multiple file uploads
          question.allowMultiple = true;
          question.maxSize = 10485760; // 10MB per file
          
          // Set accepted file types if not already set
          if (!question.acceptedTypes && !question.accept) {
            question.acceptedTypes = '.pdf,.doc,.docx,.jpg,.jpeg,.png';
          }
          
          // Custom file upload handler to show loading states
          question.onUploadingFile.add((survey: any, options: any) => {
            console.log('📤 File upload starting:', options.name);
            
            // Show loading indicator
            const questionElement = document.querySelector(`[data-name="${question.name}"]`);
            if (questionElement) {
              const loadingDiv = questionElement.querySelector('.sv-file-loading') || 
                                document.createElement('div');
              loadingDiv.className = 'sv-file-loading';
              loadingDiv.innerHTML = `
                <div class="flex items-center text-blue-600 py-2">
                  <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
                  Processing ${options.name}...
                </div>
              `;
              if (!questionElement.querySelector('.sv-file-loading')) {
                questionElement.appendChild(loadingDiv);
              }
            }
            
            // Simulate file processing
            setTimeout(() => {
              // Remove loading indicator
              const loadingElement = document.querySelector(`[data-name="${question.name}"] .sv-file-loading`);
              if (loadingElement) {
                loadingElement.remove();
              }
              
              // Complete the upload (no actual upload, just store file info)
              options.callback('success', {
                file: options.file,
                name: options.file.name,
                size: options.file.size
              });
            }, 1000);
          });
          
          // Handle file removal
          question.onDownloadingFile.add((survey: any, options: any) => {
            // For local files, just return the file blob URL
            options.callback('success', URL.createObjectURL(options.file));
          });
        }
      });
      
      console.log('✅ SurveyJS file upload configuration complete');
    } catch (error) {
      console.warn('⚠️ Failed to configure SurveyJS file uploads:', error);
    }
  }

  function enhanceSurveyJSFileInputs() {
    try {
      console.log('🎨 Enhancing SurveyJS file inputs...');
      
      // Find all file input containers in the rendered SurveyJS form
      const fileInputs = surveyContainer.querySelectorAll('.sv_q_file');
      
      fileInputs.forEach((container: Element, index: number) => {
        const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
        if (fileInput) {
          // Force enable multiple attribute
          fileInput.setAttribute('multiple', 'true');
          console.log(`📁 Enhanced file input ${index + 1}: multiple files enabled`);
          
          // Add change event listener for additional handling
          fileInput.addEventListener('change', (e: Event) => {
            const target = e.target as HTMLInputElement;
            if (target.files && target.files.length > 0) {
              console.log(`📤 Files selected: ${target.files.length}`);
              
              // Update choose button text if exists
              const chooseBtn = container.querySelector('.sv_q_file_choose_btn') as HTMLElement;
              if (chooseBtn) {
                const originalText = chooseBtn.textContent || 'Choose Files';
                chooseBtn.textContent = `${target.files.length} file(s) selected`;
                
                // Reset text after a delay
                setTimeout(() => {
                  if (target.files && target.files.length > 0) {
                    chooseBtn.textContent = `${target.files.length} file(s) selected`;
                  } else {
                    chooseBtn.textContent = originalText;
                  }
                }, 100);
              }
            }
          });
        }
      });
      
      console.log(`✅ Enhanced ${fileInputs.length} SurveyJS file input(s)`);
    } catch (error) {
      console.warn('⚠️ Failed to enhance SurveyJS file inputs:', error);
    }
  }

  async function createFallbackForm() {
    surveyContainer.innerHTML = `
      <div class="fallback-form">
        <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <p class="text-yellow-800">⚠️ Using simplified form</p>
        </div>
        <form class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">Business Name *</label>
            <input type="text" name="businessName" required class="w-full px-3 py-2 border border-gray-300 rounded-md" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">Contact Person *</label>
            <input type="text" name="contactPerson" required class="w-full px-3 py-2 border border-gray-300 rounded-md" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">Email *</label>
            <input type="email" name="email" required class="w-full px-3 py-2 border border-gray-300 rounded-md" />
          </div>
          <button type="submit" class="px-6 py-3 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors">
            Submit Application
          </button>
        </form>
      </div>
    `;
    setupFormHandler();
  }

  function setupFormHandler() {
    console.log('🔧 setupFormHandler called');
    const form = surveyContainer.querySelector('form');
    console.log('📋 Form found:', !!form);
    
    if (form) {
      // File input validation and change handling
      form.addEventListener('change', (e: Event) => {
        const target = e.target as HTMLInputElement;
        console.log('🔍 Form change event triggered:', { type: target?.type, name: target?.name });
        
        if (target && target.type === 'file') {
          console.log('📁 File input change detected:', {
            fieldName: target.dataset.fieldName || target.name,
            filesCount: target.files?.length || 0,
            multiple: target.hasAttribute('multiple')
          });
          
          // Handle file display update FIRST, before validation
          const fieldName = target.dataset.fieldName || target.name;
          
          // Use CSS.escape to properly escape field names with spaces and special characters
          const escapedFieldName = CSS.escape(fieldName);
          
          const chooseButton = form.querySelector(`[data-choose-button="${escapedFieldName}"]`) as HTMLElement;
          const buttonText = chooseButton?.querySelector('.file-button-text') as HTMLElement;
          const buttonLoading = chooseButton?.querySelector('.file-button-loading') as HTMLElement;
          const filesList = form.querySelector(`[data-files-list="${escapedFieldName}"]`) as HTMLElement;
          
          console.log('🎯 File upload elements found:', {
            hasChooseButton: !!chooseButton,
            hasButtonText: !!buttonText,
            hasButtonLoading: !!buttonLoading,
            hasFilesList: !!filesList
          });
          
          // Show loading on button
          if (chooseButton && buttonText && buttonLoading) {
            chooseButton.setAttribute('disabled', 'true');
            buttonText.textContent = 'Processing...';
            buttonLoading.classList.remove('hidden');
            console.log('✅ Loading state activated');
          }
          
          // Simulate file processing delay
          setTimeout(() => {
            // Hide loading
            if (chooseButton && buttonText && buttonLoading) {
              chooseButton.removeAttribute('disabled');
              buttonLoading.classList.add('hidden');
              console.log('✅ Loading state deactivated');
            }
            
            // Handle file storage - APPEND new files to existing ones
            if (target.files && target.files.length > 0) {
              console.log('🔄 Processing new files for field:', fieldName);
              
              // Initialize storage if it doesn't exist
              if (!fileStorage[fieldName]) {
                fileStorage[fieldName] = [];
              }
              
              // Get existing files count
              const existingFilesCount = fileStorage[fieldName].length;
              console.log('📋 Existing files:', existingFilesCount);
              
              // Add new files to storage (APPEND, don't replace)
              const newFiles = Array.from(target.files);
              fileStorage[fieldName].push(...newFiles);
              
              console.log('📦 Updated file storage:', {
                fieldName,
                previousCount: existingFilesCount,
                newFilesCount: newFiles.length,
                totalCount: fileStorage[fieldName].length,
                allFileNames: fileStorage[fieldName].map(f => f.name)
              });
              
              // Update the input element to reflect ALL stored files
              const dt = new DataTransfer();
              fileStorage[fieldName].forEach(file => {
                dt.items.add(file);
              });
              target.files = dt.files;
              
              console.log('✅ Updated input.files to match storage:', target.files?.length);
            }
            
            // Update file display AFTER combining files
            console.log('🔄 About to call updateFileDisplay for:', fieldName);
            updateFileDisplayWithElement(fieldName, target);
            
            // Then validate (but don't let validation clear files)
            console.log('🔍 Running validation after display update');
            validateFileInput(target);
          }, 800);
        }
      });

      // Event delegation for file removal buttons
      form.addEventListener('click', (e: Event) => {
        const target = e.target as HTMLElement;
        console.log('🖱️ Form click detected on:', target.tagName, target.className);
        
        const removeButton = target.closest('[data-remove-btn]') as HTMLButtonElement;
        
        if (removeButton) {
          console.log('🎯 Remove button click detected!');
          e.preventDefault();
          e.stopPropagation();
          
          const btnData = removeButton.getAttribute('data-remove-btn');
          console.log('📋 Remove button data:', btnData);
          
          if (btnData) {
            const [fieldName, fileIndex] = btnData.split('-');
            if (fieldName && fileIndex !== undefined) {
              console.log('🗑️ Calling removeSelectedFileHandler:', { fieldName, fileIndex: parseInt(fileIndex) });
              removeSelectedFileHandler(fieldName, parseInt(fileIndex), removeButton);
            }
          }
        } else {
          console.log('❌ Not a remove button click');
        }
      });

      form.addEventListener('submit', (e: Event) => {
        e.preventDefault();
        
        // Show loading state on submit button
        const submitButton = form.querySelector('#submit-button') as HTMLButtonElement;
        const submitText = form.querySelector('.submit-text') as HTMLElement;
        const submitLoading = form.querySelector('.submit-loading') as HTMLElement;
        
        if (submitButton && submitText && submitLoading) {
          submitButton.disabled = true;
          submitText.classList.add('hidden');
          submitLoading.classList.remove('hidden');
        }
        
        // Validate all file inputs before submission
        const fileInputs = form.querySelectorAll('input[type="file"]');
        let hasFileErrors = false;
        
        fileInputs.forEach((input) => {
          if (!validateFileInput(input as HTMLInputElement)) {
            hasFileErrors = true;
          }
        });
        
        if (hasFileErrors) {
          // Reset button state on error
          if (submitButton && submitText && submitLoading) {
            submitButton.disabled = false;
            submitText.classList.remove('hidden');
            submitLoading.classList.add('hidden');
          }
          toast.error('Please fix file upload errors before submitting');
          return;
        }
        
        const formData = new FormData(form);
        const data = parseFormData(formData);
        handleFormSubmit({ data });
      });

      // Event delegation for dynamic panel add/remove
      form.addEventListener('click', async (ev: Event) => {
        const target = ev.target as HTMLElement;
        if (!target) return;

        // Add item
        const addBtn = target.closest('.panel-add-btn') as HTMLElement | null;
        if (addBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          const container = addBtn.closest('[data-panel-container]') as HTMLElement | null;
          if (!container) return;
          const items = container.querySelector('.panel-items') as HTMLElement | null;
          const templateEl = container.querySelector('template.panel-template') as HTMLTemplateElement | null;
          if (!items || !templateEl) return;
          const allowAdd = container.getAttribute('data-allow-add') !== '0';
          if (!allowAdd) return;
          const maxPanels = parseInt(container.getAttribute('data-max-panels') || '100', 10);
          const currentCount = items.querySelectorAll('.panel-item').length;
          if (currentCount >= maxPanels) {
            alert(`Maximum number of items reached (${maxPanels})`);
            return;
          }
          const newIndex = currentCount;
          const templateHtml = templateEl.innerHTML.replace(/__INDEX__/g, String(newIndex));
          const wrapper = document.createElement('div');
          wrapper.innerHTML = `<div class=\"border border-gray-200 rounded-md p-3 panel-item\" data-panel-index=\"${newIndex}\"><div class=\"flex items-center justify-between mb-2\"><h5 class=\"text-sm font-medium text-gray-700\">Item <span class=\"panel-title-index\">${newIndex + 1}</span></h5><button type=\"button\" class=\"text-xs text-red-600 hover:text-red-800 panel-remove-btn\">Remove</button></div><div class=\"space-y-3\">${templateHtml}</div></div>`;
          const newPanel = wrapper.firstElementChild as HTMLElement;
          items.appendChild(newPanel);
          return;
        }

        // Remove item
        const removeBtn = target.closest('.panel-remove-btn') as HTMLElement | null;
        if (removeBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          const container = removeBtn.closest('[data-panel-container]') as HTMLElement | null;
          const item = removeBtn.closest('.panel-item') as HTMLElement | null;
          if (!container || !item) return;
          const allowRemove = container.getAttribute('data-allow-remove') !== '0';
          if (!allowRemove) return;
          const items = container.querySelector('.panel-items') as HTMLElement | null;
          const minPanels = parseInt(container.getAttribute('data-min-panels') || '0', 10);
          const currentCount = items?.querySelectorAll('.panel-item').length || 0;
          if (currentCount > minPanels) {
            item.remove();
            // Reindex titles
            const panels = items?.querySelectorAll('.panel-item') || [];
            let idx = 1;
            panels.forEach((p: Element) => {
              const indexEl = (p as HTMLElement).querySelector('.panel-title-index');
              if (indexEl) indexEl.textContent = String(idx);
              (p as HTMLElement).setAttribute('data-panel-index', String(idx - 1));
              idx++;
            });
          } else {
            alert(`Minimum number of items required: ${minPanels}`);
          }
          return;
        }
      });

      // Resolve Firebase Storage images (data-storage-path)
      (async () => {
        try {
          const imgs = surveyContainer.querySelectorAll('img[data-storage-path]');
          // If storage is not available, skip resolving storage-backed images
          if (!storage) {
            return;
          }
          for (const imgEl of Array.from(imgs)) {
            const el = imgEl as HTMLImageElement & { dataset: { storagePath?: string } };
            const path = el.dataset.storagePath;
            if (!path) continue;
            // Ignore base64 data URIs
            if (/^data:image\/.+;base64,/.test(path)) {
              el.src = path;
              el.style.display = 'block';
              continue;
            }
            try {
              const r = ref(storage, path);
              const url = await getDownloadURL(r);
              el.src = url;
              el.style.display = 'block';
            } catch (err) {
              el.alt = 'Image unavailable';
              el.style.display = 'none';
              console.warn('Failed to resolve image from storage:', path, err);
            }
          }
        } catch { /* ignore */ }
      })();
    }
  }

  // Convert FormData keys like a[b][0][c] and a[] into nested objects/arrays
  function parseFormData(fd: FormData): any {
    const result: any = {};

    function setNested(obj: any, path: (string | number)[], value: any) {
      let curr = obj;
      for (let i = 0; i < path.length; i++) {
        const key = path[i];
        const isLast = i === path.length - 1;
        const nextKey = path[i + 1];

        const isIndex = typeof key === 'number' || (typeof key === 'string' && /^\d+$/.test(key));
        const k = typeof key === 'number' ? key : (isIndex ? parseInt(key as string, 10) : key);

        if (isLast) {
          if (Array.isArray(curr)) {
            const idx = typeof k === 'number' ? k : curr.length;
            curr[idx] = value;
          } else if (k === '') {
            if (!Array.isArray(curr)) return; // invalid state
            curr.push(value);
          } else if (typeof k === 'number') {
            if (!Array.isArray(curr)) return;
            curr[k] = value;
          } else {
            if (curr[k] === undefined) curr[k] = value;
            else if (Array.isArray(curr[k])) (curr[k] as any[]).push(value);
            else curr[k] = [curr[k], value];
          }
        } else {
          // Prepare container for next
          const nextIsIndex = typeof nextKey === 'number' || (typeof nextKey === 'string' && /^\d*$/.test(nextKey as string));
          if (typeof k === 'number') {
            if (!Array.isArray(curr)) return;
            if (!curr[k]) curr[k] = nextIsIndex ? [] : {};
            curr = curr[k];
          } else {
            if (curr[k] === undefined) curr[k] = nextIsIndex ? [] : {};
            curr = curr[k];
          }
        }
      }
    }

    function parseKey(key: string): (string | number)[] {
      // Examples: a[b][0][c] -> ['a','b','0','c']; a[] -> ['a','']
      const rootMatch = key.match(/^[^\[]+/);
      const root = rootMatch ? rootMatch[0] : key;
      const rest: string[] = [];
      const re = /\[([^\]]*)\]/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(key)) !== null) {
        rest.push(m[1]);
      }
      return [root, ...rest];
    }

    for (const [rawKey, rawValue] of fd.entries()) {
      const value = rawValue;
      // JSON string payloads
      if (typeof value === 'string' && value.startsWith('{') && value.endsWith('}')) {
        try {
          const obj = JSON.parse(value);
          // Place under the key as object
          if (rawKey.includes('[')) {
            setNested(result, parseKey(rawKey), obj);
          } else if (rawKey.endsWith('[]')) {
            const base = rawKey.slice(0, -2);
            if (!Array.isArray(result[base])) result[base] = [];
            result[base].push(obj);
          } else {
            result[rawKey] = obj;
          }
          continue;
        } catch {}
      }

      if (rawKey.includes('[')) {
        setNested(result, parseKey(rawKey), value);
      } else if (rawKey.endsWith('[]')) {
        const base = rawKey.slice(0, -2);
        if (!Array.isArray(result[base])) result[base] = [];
        result[base].push(value);
      } else {
        if (result[rawKey] === undefined) result[rawKey] = value;
        else if (Array.isArray(result[rawKey])) result[rawKey].push(value);
        else result[rawKey] = [result[rawKey], value];
      }
    }
    return result;
  }

  afterUpdate(async () => {
    if (surveyModel && surveyContainer && currentStep === 'form-fill' && !surveyRendered) {
      await renderSurvey();
    }
  });

  async function loadEvents() {
    console.log('Loading events...');
    eventsLoading = true;
    try {
      events = await getActiveEvents();
      console.log('Loaded events:', events);
      // Apply client-side filtering for events the user has already applied for
      availableEvents = Array.isArray(events)
        ? events.filter((e) => !(appliedEventIds?.includes(e.id)))
        : [];
    } catch (error) {
      console.error('Error loading events:', error);
      toast.error('Failed to load events');
    } finally {
      eventsLoading = false;
    }
  }

  // Reactively recompute available events if props or events change
  $: availableEvents = Array.isArray(events)
    ? events.filter((e) => !(appliedEventIds?.includes(e.id)))
    : [];

  // Reactively check URL parameters when user auth state or events change
  $: if (user && events.length > 0 && currentStep === 'event-selection') {
    // Small delay to ensure all state is stable
    setTimeout(async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const eventIdFromUrl = urlParams.get('event');
      
      if (eventIdFromUrl && currentStep === 'event-selection') {
        console.log('🔍 Reactive URL check - Event ID from URL:', eventIdFromUrl);
        const targetEvent = events.find(e => e.id === eventIdFromUrl);
        if (targetEvent) {
          console.log('🔗 Reactive auto-selecting event from URL:', targetEvent.title);
          // Clear URL parameters to avoid re-triggering
          const newUrl = new URL(window.location.href);
          newUrl.searchParams.delete('event');
          window.history.replaceState({}, '', newUrl.toString());
          
          await proceedWithEventSelection(targetEvent);
        }
      }
    }, 200);
  }

  async function selectEvent(event: AppEvent) {
    console.log('🎯 Selecting event:', event.title);
    
    // Check if authentication has been verified
    if (!authChecked) {
      console.log('⏳ Waiting for auth check...');
      toast.info('Checking authentication...');
      return;
    }
    
    // Check if user is authenticated
    if (!user) {
      console.log('🔒 User not authenticated, showing auth options');
      pendingEvent = event;
      currentStep = 'auth-check';
      toast.info('Please sign in to apply as a vendor');
      
      // Don't automatically redirect - let user choose Create Account or Sign In
      return;
    }
    
    // Existing vendors should not reach this point (handled by parent component)
    if (isExistingVendor && vendorInfo) {
      console.warn('⚠️ Existing vendor should have been redirected before modal opened');
      toast.error('Please use your vendor dashboard to apply for events');
      setTimeout(() => {
        goto(`/vendor-dashboard/${vendorInfo.id}/events`);
      }, 1000);
      return;
    }
    
    // User is authenticated and is a new vendor, proceed with form loading
    await proceedWithEventSelection(event);
  }

  async function proceedWithEventSelection(event: AppEvent) {
    console.log('🎯 Proceeding with event selection:', event.title);
    isLoading = true;
    surveyRendered = false;
    
    try {
      selectedEvent = event;
      
      const form = await vendorFormBuilderService.getActiveForm(event.id);
      console.log('📋 Form fetched:', form);
      
      if (!form) {
        console.log('❌ No form available for event:', event.title);
        activeForm = null;
        currentStep = 'form-fill'; // Still go to form step to show the "no form" message
        return;
      }

      activeForm = form;
      
      if (form.schema) {
        console.log('🎨 Creating survey model with schema:', form.schema);
        
        // Validate schema structure before creating model
        if (!form.schema.pages || !Array.isArray(form.schema.pages) || form.schema.pages.length === 0) {
          console.error('❌ Invalid schema: missing or empty pages array');
          toast.error('Form configuration error: Invalid schema structure');
          return;
        }
        
        try {
          // Normalize schema to ensure dynamic panels behave like expected
          try {
            normalizeSurveySchemaPanels(form.schema);
          } catch (e) {
            console.warn('Schema normalization skipped:', e);
          }

          surveyModel = new Model(form.schema);
          console.log('🎨 Survey model created successfully:', surveyModel);
          
          // Configure survey display settings for better UX
          surveyModel.showProgressBar = 'top'; // Show progress bar at top
          surveyModel.progressBarType = 'pages'; // Show page progress
          surveyModel.showNavigationButtons = 'top'; // Show prev/next at top too
          surveyModel.showQuestionNumbers = 'on'; // Number questions
          surveyModel.questionsOnPageMode = 'singlePage'; // Show one page at a time if multiple pages
          surveyModel.showTitle = true;
          
          // If form has only one page with many questions, try to split it
          if (surveyModel.pages.length === 1 && surveyModel.pages[0].elements.length > 8) {
            console.log('📄 Long single-page form detected, enabling question-by-question mode');
            surveyModel.questionsOnPageMode = 'questionPerPage'; // Show one question at a time for very long forms
          }
          
          // Configure SurveyJS for proper file upload support
          configureSurveyFileUploads(surveyModel);
          
          // Auto-fill form with existing vendor data
          await applyAutoFillData();
          
          // Set up form submission handler
          surveyModel.onComplete.add(handleFormSubmit);
          
          // Set up reactive mode to prevent multiple submissions
          // When form is submitting, set the survey to read-only mode
          surveyModel.mode = 'edit';
          
          currentStep = 'form-fill';
          console.log('✅ Successfully moved to form step');
          
          // Try immediate render
          await tick();
          if (surveyContainer && surveyModel) {
            await renderSurvey();
          }
        } catch (error) {
          console.error('❌ Error creating SurveyJS model:', error);
          toast.error('Failed to initialize form');
        }
      } else {
        console.error('❌ Form has no schema');
        toast.error('Form configuration error: No schema available');
      }
    } catch (error) {
      console.error('❌ Error loading form:', error);
      toast.error('Failed to load registration form');
    } finally {
      isLoading = false;
    }
  }

  async function applyAutoFillData() {
    if (!user || !surveyModel) {
      console.log('🔧 Skipping auto-fill: missing user or survey model');
      return;
    }

    try {
      console.log('🔄 Applying auto-fill data for user:', user.uid);
      
      // Get standardized vendor data for auto-fill
      const autoFillData = await vendorDataService.getAutoFillData(user.uid);
      
      if (!autoFillData || Object.keys(autoFillData).length === 0) {
        console.log('ℹ️ No auto-fill data available');
        return;
      }

      console.log('🎯 Auto-fill data retrieved:', autoFillData);

      // Get all survey questions
      const allQuestions = surveyModel.getAllQuestions();
      
      // Field mapping for common form fields
      const fieldMappings = {
        // Business information
        'businessName': ['businessName', 'business_name', 'companyName', 'company_name', 'brandName', 'brand_name'],
        'businessRegistrationNumber': ['businessRegistrationNumber', 'business_registration_number', 'registrationNumber', 'registration_number', 'companyRegNo', 'company_reg_no'],
        'businessType': ['businessType', 'business_type', 'companyType', 'company_type'],
        'businessCategory': ['businessCategory', 'business_category', 'category', 'vendorCategory', 'vendor_category'],
        'businessDescription': ['businessDescription', 'business_description', 'description', 'companyDescription', 'company_description'],
        
        // Contact information
        'contactName': ['contactName', 'contact_name', 'contactPerson', 'contact_person', 'name', 'fullName', 'full_name'],
        'contactEmail': ['contactEmail', 'contact_email', 'email', 'businessEmail', 'business_email'],
        'contactPhone': ['contactPhone', 'contact_phone', 'phone', 'phoneNumber', 'phone_number', 'mobile', 'mobileNumber', 'mobile_number'],
        
        // Address information
        'businessAddress': ['businessAddress', 'business_address', 'address', 'fullAddress', 'full_address'],
        'address1': ['address1', 'address_line_1', 'addressLine1', 'street', 'streetAddress', 'street_address'],
        'address2': ['address2', 'address_line_2', 'addressLine2'],
        'city': ['city', 'businessCity', 'business_city'],
        'state': ['state', 'businessState', 'business_state'],
        'postalCode': ['postalCode', 'postal_code', 'zipCode', 'zip_code'],
        'country': ['country', 'businessCountry', 'business_country'],
        
        // Website and social media
        'website': ['website', 'businessWebsite', 'business_website', 'websiteUrl', 'website_url'],
        'facebook': ['facebook', 'facebookUrl', 'facebook_url'],
        'instagram': ['instagram', 'instagramUrl', 'instagram_url'],
        'whatsapp': ['whatsapp', 'whatsappNumber', 'whatsapp_number']
      };

      let appliedFields = 0;
      
      // Apply auto-fill for each question
      allQuestions.forEach(question => {
        if (!question.name) return;
        
        const questionName = question.name.toLowerCase();
        const questionTitle = (question.title || '').toLowerCase();
        
        // Find matching field mapping
        let valueToApply = null;
        let sourceField = null;
        
        for (const [dataField, possibleNames] of Object.entries(fieldMappings)) {
          // Check field name matching (existing logic)
          const nameMatch = possibleNames.some(name => questionName.includes(name.toLowerCase()) || name.toLowerCase().includes(questionName));
          
          // Check field title matching (new logic)
          let titleMatch = false;
          if (questionTitle) {
            titleMatch = possibleNames.some(name => {
              const nameLower = name.toLowerCase().replace(/_/g, ' ');
              return questionTitle.includes(nameLower) || nameLower.includes(questionTitle);
            });
            
            // Additional title-specific matching
            if (dataField === 'businessName' && (questionTitle.includes('brand') || questionTitle.includes('business') || questionTitle.includes('company'))) {
              titleMatch = true;
            }
            if (dataField === 'contactName' && (questionTitle.includes('contact person') || questionTitle.includes('contact name') || questionTitle.includes('representative'))) {
              titleMatch = true;
            }
            if (dataField === 'contactPhone' && (questionTitle.includes('phone') || questionTitle.includes('mobile') || questionTitle.includes('contact number'))) {
              titleMatch = true;
            }
            if (dataField === 'contactEmail' && (questionTitle.includes('email') || questionTitle.includes('e-mail'))) {
              titleMatch = true;
            }
          }
          
          if ((nameMatch || titleMatch) && (autoFillData as any)[dataField]) {
            valueToApply = (autoFillData as any)[dataField];
            sourceField = dataField;
            break;
          }
        }
        
        // Direct field name match as fallback
        if (!valueToApply && (autoFillData as any)[questionName]) {
          valueToApply = (autoFillData as any)[questionName];
          sourceField = questionName;
        }
        
        // Apply the value if found
        if (valueToApply && surveyModel) {
          try {
            surveyModel.setValue(question.name, valueToApply);
            appliedFields++;
            console.log(`✅ Auto-filled '${question.name}' with '${valueToApply}' from '${sourceField}'`);
          } catch (error) {
            console.warn(`⚠️ Failed to auto-fill '${question.name}':`, error);
          }
        }
      });

      if (appliedFields > 0) {
        console.log(`🎉 Successfully auto-filled ${appliedFields} fields`);
        toast.success(`Auto-filled ${appliedFields} fields from your profile`);
      } else {
        console.log('ℹ️ No matching fields found for auto-fill');
      }

    } catch (error) {
      console.error('❌ Error applying auto-fill data:', error);
      // Don't show error toast as this is a nice-to-have feature
    }
  }

  // Ensure paneldynamic questions have add/remove enabled and sane defaults
  function normalizeSurveySchemaPanels(schema: any) {
    if (!schema || !Array.isArray(schema.pages)) return;
    schema.pages.forEach((page: any) => {
      if (!Array.isArray(page.elements)) return;
      page.elements.forEach((el: any) => normalizeElement(el));
    });

    function normalizeElement(el: any) {
      if (!el || typeof el !== 'object') return;
      if (el.type === 'paneldynamic') {
        if (typeof el.allowAddPanel === 'undefined') el.allowAddPanel = true;
        if (typeof el.allowRemovePanel === 'undefined') el.allowRemovePanel = true;
        if (typeof el.minPanelCount !== 'number') el.minPanelCount = 0;
        if (typeof el.maxPanelCount !== 'number') el.maxPanelCount = 100;
        if (typeof el.panelCount !== 'number') el.panelCount = Math.max(1, el.minPanelCount || 0);
        if (!el.panelAddText) el.panelAddText = 'Add Item';
        // Bridge template -> templateElements for our manual fallback
        if (!el.templateElements && el.template && Array.isArray(el.template.elements)) {
          el.templateElements = el.template.elements;
        }
      }
      // Recurse into panel elements
      if (el.type === 'panel' && Array.isArray(el.elements)) {
        el.elements.forEach((child: any) => normalizeElement(child));
      }
    }
  }

  async function handleFormSubmit(sender: Model | { data: any }) {
    // Prevent double submission - return immediately if already submitting
    if (formSubmitting) {
      console.log('⚠️ Form submission already in progress, ignoring duplicate click');
      return;
    }
    
    console.log('📤 Form submitted with data:', sender.data);
    formSubmitting = true;
    
    try {
      if (!selectedEvent || !activeForm) {
        throw new Error('Missing event or form data');
      }

      const formData = sender.data;

      // Normalize social links regardless of how the SurveyJS schema is configured
      try {
        const socialKey = Object.keys(formData || {}).find(
          (k) => k && (k.toLowerCase().includes('social') || k.toLowerCase().includes('website'))
        );
        if (socialKey) {
          const val: any = (formData as any)[socialKey];
          let normalized: Record<string, string> | null = null;

          if (val && typeof val === 'string' && val.trim().startsWith('{')) {
            // JSON string from custom UI
            try { normalized = JSON.parse(val); } catch { /* ignore */ }
          } else if (val && Array.isArray(val)) {
            // paneldynamic array of { platform, url }
            const obj: Record<string, string> = {};
            for (const item of val) {
              if (item && typeof item === 'object' && item.platform && item.url) {
                obj[String(item.platform)] = String(item.url);
              }
            }
            normalized = Object.keys(obj).length ? obj : null;
          } else if (val && typeof val === 'object') {
            // Already an object mapping
            normalized = val as Record<string, string>;
          }

          if (normalized) {
            (formData as any)[socialKey] = normalized;
          }
        }
      } catch (e) {
        console.warn('Social links normalization skipped:', e);
      }

      console.log('🔄 Submitting application to backend...');
      
      // Submit the application
      const result = await vendorService.submitVendorApplication({
        formId: activeForm.id,
        eventId: selectedEvent.id,
        userId: user?.uid,
        vendorData: formData,
        status: 'pending',
        submittedAt: new Date()
      });

      if (result.success) {
        console.log('✅ Application submitted successfully, ID:', result.id);
        currentStep = 'confirmation';
        
        // Store warning for display in confirmation step
        submissionWarning = result.warning || '';
        
        // Show success message with warning if files couldn't be uploaded
        if (result.warning) {
          toast.warning('Application submitted with file upload issues', {
            description: result.warning,
            duration: 8000
          });
        } else {
          toast.success('Application submitted successfully!');
        }
        
        // Notify parent component that submission was successful
        dispatch('submitted', { 
          eventId: selectedEvent.id,
          applicationId: result.id 
        });
      } else {
        throw new Error(result.error || 'Failed to submit application');
      }
    } catch (error) {
      console.error('❌ Submission error:', error);
      
      // Show the specific error message to the user
      let errorMessage = 'Failed to submit application';
      
      if (error instanceof Error) {
        errorMessage = error.message;
        
        // Provide specific guidance for duplicate application errors
        if (errorMessage.toLowerCase().includes('already submitted') || 
            errorMessage.toLowerCase().includes('duplicate')) {
          errorMessage = '⚠️ You have already submitted an application for this event.\n\n' +
                        'Please check "My Applications" section to view your existing application status.\n\n' +
                        'If you need to update your application, please contact the event organizers.';
          toast.error(errorMessage, { duration: 10000 });
        } else {
          toast.error(errorMessage, { duration: 6000 });
        }
      } else {
        toast.error(errorMessage, { duration: 6000 });
      }
      
      // Reset formSubmitting to allow retry only if it's not a duplicate error
      if (!(error instanceof Error && 
            (error.message.toLowerCase().includes('already submitted') || 
             error.message.toLowerCase().includes('duplicate')))) {
        // Allow retry for other errors after a short delay
        setTimeout(() => {
          formSubmitting = false;
        }, 1000);
      }
    } finally {
      // Only reset formSubmitting if we successfully submitted or if it's a duplicate
      // For other errors, we already handle it in the catch block
      if (currentStep === 'confirmation') {
        formSubmitting = false;
      }
    }
  }

  async function goBackToEventSelection() {
    // Set loading state for both buttons
    isBackToSelectionLoading = true;
    isBackToEventsLoading = true;
    
    // Add small delay for visual feedback
    await new Promise(resolve => setTimeout(resolve, 300));
    
    currentStep = 'event-selection';
    selectedEvent = null;
    activeForm = null;
    surveyModel = null;
    surveyRendered = false;
    pendingEvent = null;
    
    // Reset loading states
    isBackToSelectionLoading = false;
    isBackToEventsLoading = false;
  }

  function goBackToRegistrationType() {
    if (setSelectedType) {
      setSelectedType();
    }
  }

  async function closeModal() {
    isCloseModalLoading = true;
    
    // Add small delay for visual feedback
    await new Promise(resolve => setTimeout(resolve, 300));
    
    dispatch('close');
    
    // Reset loading state
    isCloseModalLoading = false;
  }

  async function startNewApplication() {
    isStartNewApplicationLoading = true;
    
    // Add small delay for visual feedback
    await new Promise(resolve => setTimeout(resolve, 300));
    
    currentStep = 'event-selection';
    selectedEvent = null;
    activeForm = null;
    surveyModel = null;
    surveyRendered = false;
    pendingEvent = null;
    submissionWarning = ''; // Reset any previous warnings
    
    // Reset loading state
    isStartNewApplicationLoading = false;
  }
</script>

<div class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 animate-fade-in" role="dialog" aria-modal="true">
  <div class="bg-white w-full h-full overflow-hidden animate-fade-in flex flex-col">
    <!-- Header -->
    <div class="bg-gradient-to-r from-[#024a72] to-lime-500 p-6 text-white flex-shrink-0">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          {#if currentStep !== 'event-selection'}
            <button
              on:click={async () => {
                isBackButtonLoading = true;
                try {
                  await new Promise(resolve => setTimeout(resolve, 100));
                  goBackToEventSelection();
                } finally {
                  isBackButtonLoading = false;
                }
              }}
              disabled={isBackButtonLoading}
              aria-label="Go back to event selection"
              class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {#if isBackButtonLoading}
                <svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                </svg>
              {/if}
            </button>
          {:else if setSelectedType}
            <button
              on:click={async () => {
                isBackButtonLoading = true;
                try {
                  await new Promise(resolve => setTimeout(resolve, 100));
                  goBackToRegistrationType();
                } finally {
                  isBackButtonLoading = false;
                }
              }}
              disabled={isBackButtonLoading}
              aria-label="Go back to registration type selection"
              class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {#if isBackButtonLoading}
                <svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              {:else}
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                </svg>
              {/if}
            </button>
          {/if}
          <div>
            <h2 class="text-2xl font-semibold">
              {#if currentStep === 'event-selection'}
                Select Event
              {:else if currentStep === 'auth-check'}
                Authentication Required
              {:else if currentStep === 'form-fill'}
                Vendor Registration - {selectedEvent?.title}
              {:else}
                Application Submitted
              {/if}
            </h2>
            <p class="text-white/90 mt-1 text-sm">
              {#if currentStep === 'event-selection'}
                Choose an event to apply as a vendor
              {:else if currentStep === 'auth-check'}
                Please sign in to continue
              {:else if currentStep === 'form-fill'}
                Complete the registration form
              {:else}
                Thank you for your application
              {/if}
            </p>
          </div>
        </div>
        <button
          on:click={async () => {
            isCloseModalLoading = true;
            try {
              await new Promise(resolve => setTimeout(resolve, 100));
              closeModal();
            } finally {
              isCloseModalLoading = false;
            }
          }}
          disabled={isCloseModalLoading}
          aria-label="Close modal"
          class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {#if isCloseModalLoading}
            <svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          {:else}
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          {/if}
        </button>
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 p-6 overflow-y-auto">
      {#if currentStep === 'event-selection'}
        <!-- Event Selection Step -->
        <div class="space-y-4 animate-content-fade">
          <!-- Authentication Status -->
          {#if authChecked}
            <div class="bg-white border border-gray-200 rounded-xl p-4 mb-6">
              <div class="flex items-center justify-between">
                <div class="flex items-center">
                  {#if user && isExistingVendor}
                    <div class="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                      <svg class="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <div>
                      <p class="text-sm font-medium text-gray-900">Existing Vendor: {vendorInfo?.businessName}</p>
                      <p class="text-xs text-gray-500">You'll be redirected to your vendor dashboard to apply for events</p>
                    </div>
                  {:else if user}
                    <div class="w-8 h-8 bg-lime-100 rounded-full flex items-center justify-center mr-3">
                      <svg class="w-4 h-4 text-lime-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <div>
                      <p class="text-sm font-medium text-gray-900">Signed in as {user.email}</p>
                      <p class="text-xs text-gray-500">You can apply for vendor positions</p>
                    </div>
                  {:else}
                    <div class="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center mr-3">
                      <svg class="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                      </svg>
                    </div>
                    <div>
                      <p class="text-sm font-medium text-gray-900">Not signed in</p>
                      <p class="text-xs text-gray-500">Sign in required to apply for events</p>
                    </div>
                  {/if}
                </div>
                {#if !user}
                  <div class="flex items-center gap-2">
                    <button 
                      on:click={async () => {
                        isSignInLoading = true;
                        try {
                          await new Promise(resolve => setTimeout(resolve, 100));
                          // Construct return URL with vendor application context
                          const returnUrl = window.location.pathname.includes('user-dashboard') 
                            ? `${window.location.pathname}?action=vendor-apply`
                            : '/?action=vendor-apply';
                          goto(`/auth/login?redirect=${encodeURIComponent(returnUrl)}`);
                        } finally {
                          isSignInLoading = false;
                        }
                      }}
                      disabled={isSignInLoading}
                      class="text-sm text-[#10b982] hover:text-[#0da271] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {#if isSignInLoading}
                        <div class="flex items-center gap-1">
                          <svg class="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          <span>Loading...</span>
                        </div>
                      {:else}
                        Sign In
                      {/if}
                    </button>
                    <span class="text-sm text-gray-400">|</span>
                    <button 
                      on:click={async () => {
                        isCreateAccountLoading = true;
                        try {
                          await new Promise(resolve => setTimeout(resolve, 100));
                          // Construct return URL with vendor application context
                          const returnUrl = window.location.pathname.includes('user-dashboard') 
                            ? `${window.location.pathname}?action=vendor-apply`
                            : '/?action=vendor-apply';
                          goto(`/auth/register?type=vendor&redirect=${encodeURIComponent(returnUrl)}`);
                        } finally {
                          isCreateAccountLoading = false;
                        }
                      }}
                      disabled={isCreateAccountLoading}
                      class="text-sm text-[#10b982] hover:text-[#0da271] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {#if isCreateAccountLoading}
                        <div class="flex items-center gap-1">
                          <svg class="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          <span>Loading...</span>
                        </div>
                      {:else}
                        Create Account
                      {/if}
                    </button>
                  </div>
                {:else if isExistingVendor}
                  <a 
                    href={`/vendor-dashboard/${vendorInfo?.id}`} 
                    class="text-sm text-blue-600 hover:text-blue-700 font-medium"
                  >
                    Go to Dashboard
                  </a>
                {/if}
              </div>
            </div>
          {/if}
          {#if eventsLoading}
            <div class="flex items-center justify-center py-12">
              <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-[#10b982]"></div>
              <span class="ml-3 text-gray-500">Loading events...</span>
            </div>
          {:else if availableEvents.length === 0}
            <div class="text-center py-12 text-gray-500">
              <svg class="w-16 h-16 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p class="text-lg font-medium">No events available to apply</p>
              <p class="mt-2">You may have already applied for the currently active events. Please check back later for new events.</p>
            </div>
          {:else}
            {#if events.length > availableEvents.length}
              <div class="bg-blue-50 border border-blue-200 rounded-xl p-3 mb-2 text-blue-700 text-sm">
                You’ve already applied for {events.length - availableEvents.length} event{events.length - availableEvents.length === 1 ? '' : 's'}. They’re hidden from this list.
              </div>
            {/if}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              {#each availableEvents as event}
                <button
                  on:click={async () => {
                    if (selectedEventLoading || loadingEventId === event.id) return;
                    selectedEventLoading = true;
                    loadingEventId = event.id;
                    try {
                      await new Promise(resolve => setTimeout(resolve, 100));
                      selectEvent(event);
                    } finally {
                      selectedEventLoading = false;
                      loadingEventId = '';
                    }
                  }}
                  disabled={isLoading || (!authChecked) || selectedEventLoading}
                  class="text-left p-6 border border-gray-200 rounded-xl hover:border-lime-500 hover:shadow-md transition-all bg-white group disabled:opacity-50 disabled:cursor-not-allowed {!user && authChecked ? 'border-amber-200 bg-amber-50' : ''} {isExistingVendor ? 'border-blue-200 bg-blue-50' : ''} {loadingEventId === event.id ? 'border-lime-500 shadow-md' : ''}"
                >
                  {#if event.imageUrl}
                    <div class="relative mb-3 rounded-lg overflow-hidden">
                      <img
                        src={event.imageUrl}
                        alt={`Event banner for ${event.title}`}
                        class="w-full h-40 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        on:error={(e) => {
                          const t = e.currentTarget as HTMLImageElement;
                          // prevent loop if fallback also fails
                          t.onerror = null;
                          t.src = '/images/default_image.jpg';
                        }}
                      />
                      {#if loadingEventId === event.id}
                        <div class="absolute inset-0 bg-black/20 flex items-center justify-center">
                          <svg class="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                        </div>
                      {/if}
                    </div>
                  {/if}
                  <div class="flex items-start justify-between mb-3">
                    <h3 class="font-semibold text-gray-900 text-lg group-hover:text-lime-500 transition-colors">
                      {event.title}
                    </h3>
                    {#if loadingEventId === event.id}
                      <svg class="animate-spin w-5 h-5 text-[#10b982]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    {:else}
                      <svg class="w-5 h-5 text-gray-400 group-hover:text-lime-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                      </svg>
                    {/if}
                  </div>
                  
                  {#if event.description}
                    <p class="text-gray-600 text-sm mb-4 line-clamp-2">
                      {event.description}
                    </p>
                  {/if}
                  
                  <div class="flex items-center justify-between">
                    <div class="flex items-center text-sm text-gray-500">
                      <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span>{new Date(event.startDate).toLocaleDateString()}</span>
                      {#if event.endDate && event.endDate !== event.startDate}
                        <span class="mx-1">-</span>
                        <span>{new Date(event.endDate).toLocaleDateString()}</span>
                      {/if}
                    </div>
                    {#if authChecked && !user}
                      <span class="text-xs text-amber-600 bg-amber-100 px-2 py-1 rounded-full">
                        Sign in required
                      </span>
                    {:else if isExistingVendor}
                      <span class="text-xs text-blue-600 bg-blue-100 px-2 py-1 rounded-full">
                        Existing vendor
                      </span>
                    {:else if loadingEventId === event.id}
                      <span class="text-xs text-lime-600 bg-lime-100 px-2 py-1 rounded-full">
                        Loading...
                      </span>
                    {/if}
                  </div>
                </button>
              {/each}
            </div>
          {/if}
        </div>

      {:else if currentStep === 'auth-check'}
        <!-- Authentication Check Step -->
        <div class="text-center py-12 animate-content-fade">
          <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg class="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          
          <h3 class="text-2xl font-bold text-gray-900 mb-4">
            Authentication Required
          </h3>
          
          <p class="text-gray-600 mb-6 max-w-md mx-auto">
            To apply as a vendor for <strong>{pendingEvent?.title}</strong>, you need to sign in to your account first.
          </p>
          
          <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 max-w-md mx-auto mb-6">
            <div class="flex items-start">
              <svg class="w-5 h-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div class="text-sm text-blue-700">
                <p class="font-medium mb-1">Choose your next step</p>
                <p>Create a new account or sign in to your existing account to continue.</p>
              </div>
            </div>
          </div>
          
          <div class="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              on:click={async () => {
                isCreateAccountLoading = true;
                try {
                  await new Promise(resolve => setTimeout(resolve, 100));
                  
                  // Debug logging
                  console.log('🔍 Create Account clicked - pendingEvent:', pendingEvent);
                  console.log('🔍 Current window location:', window.location.href);
                  
                  // Construct return URL with vendor application context and event
                  const eventParam = pendingEvent?.id ? `&event=${pendingEvent.id}` : '';
                  const returnUrl = window.location.pathname.includes('user-dashboard') 
                    ? `${window.location.pathname}?action=vendor-apply${eventParam}`
                    : `/?action=vendor-apply${eventParam}`;
                  
                  console.log('🔍 Constructed return URL:', returnUrl);
                  const finalUrl = `/auth/register?type=vendor&redirect=${encodeURIComponent(returnUrl)}`;
                  console.log('🔍 Final redirect URL:', finalUrl);
                  
                  goto(finalUrl);
                } finally {
                  isCreateAccountLoading = false;
                }
              }}
              disabled={isCreateAccountLoading}
              class="px-6 py-3 bg-lime-500 text-white rounded-lg hover:bg-lime-600 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {#if isCreateAccountLoading}
                <div class="flex items-center gap-2">
                  <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Loading...</span>
                </div>
              {:else}
                Create Account
              {/if}
            </button>
            <button
              on:click={async () => {
                isSignInLoading = true;
                try {
                  await new Promise(resolve => setTimeout(resolve, 100));
                  
                  // Debug logging
                  console.log('🔍 Sign In clicked - pendingEvent:', pendingEvent);
                  console.log('🔍 Current window location:', window.location.href);
                  
                  // Construct return URL with vendor application context and event
                  const eventParam = pendingEvent?.id ? `&event=${pendingEvent.id}` : '';
                  const returnUrl = window.location.pathname.includes('user-dashboard') 
                    ? `${window.location.pathname}?action=vendor-apply${eventParam}`
                    : `/?action=vendor-apply${eventParam}`;
                  
                  console.log('🔍 Constructed return URL:', returnUrl);
                  const finalUrl = `/auth/login?type=vendor&redirect=${encodeURIComponent(returnUrl)}`;
                  console.log('🔍 Final redirect URL:', finalUrl);
                  
                  goto(finalUrl);
                } finally {
                  isSignInLoading = false;
                }
              }}
              disabled={isSignInLoading}
              class="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {#if isSignInLoading}
                <div class="flex items-center gap-2">
                  <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Loading...</span>
                </div>
              {:else}
                Sign In
              {/if}
            </button>
            <button
              on:click={async () => {
                isCancelLoading = true;
                try {
                  await new Promise(resolve => setTimeout(resolve, 100));
                  goBackToEventSelection();
                } finally {
                  isCancelLoading = false;
                }
              }}
              disabled={isCancelLoading}
              class="px-6 py-3 text-gray-500 hover:text-gray-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {#if isCancelLoading}
                <div class="flex items-center gap-2">
                  <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 818-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 714 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Loading...</span>
                </div>
              {:else}
                Cancel
              {/if}
            </button>
          </div>
        </div>

      {:else if currentStep === 'form-fill'}
        <!-- Form Fill Step -->
        <div class="space-y-6 animate-content-fade h-full">
          {#if isLoading}
            <div class="flex items-center justify-center py-12">
              <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-[#10b982]"></div>
              <span class="ml-3 text-gray-500">Loading form for {selectedEvent?.title}...</span>
            </div>
          {:else if surveyModel && activeForm}
            <!-- Form Header -->
            <div class="bg-white border border-gray-200 rounded-xl p-6 mb-6 shadow-sm max-w-4xl mx-auto">
              <h3 class="text-2xl font-bold text-gray-900 mb-4">{activeForm.title}</h3>
              {#if activeForm.description}
                <div class="prose max-w-none">
                  <div class="bg-gray-50 rounded-lg p-4 space-y-3 text-sm text-gray-700">
                    {#each activeForm.description.split(/(?=Event details:|Location:|Date:|Price:|No booth sharing|Event Highlight:|Sales must|Pricing|Including|NOTE:|Cut off date:)/i) as section}
                      {#if section.trim()}
                        <p class="leading-relaxed whitespace-pre-wrap break-words">{section.trim()}</p>
                      {/if}
                    {/each}
                  </div>
                </div>
              {/if}
            </div>

            <!-- Survey Container -->
            <div class="bg-white border border-gray-200 rounded-xl p-8 shadow-sm max-w-4xl mx-auto">
              <div class="survey-container" bind:this={surveyContainer}>
                {#if !surveyRendered}
                  <div class="text-center py-8 text-gray-400">
                    <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-[#10b982] mx-auto mb-2"></div>
                    <p>Loading form...</p>
                  </div>
                {/if}
              </div>
            </div>
            
          {:else}
            <div class="text-center py-12">
              <div class="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg class="w-10 h-10 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              
              <h3 class="text-xl font-semibold text-gray-900 mb-2">
                Registration Form Not Available
              </h3>
              
              <p class="text-gray-600 mb-6 max-w-md mx-auto">
                The vendor registration form for <strong>{selectedEvent?.title || 'this event'}</strong> 
                is not yet ready. Please check back later or contact the event organizers.
              </p>
              
              <div class="bg-orange-50 border border-orange-200 rounded-xl p-4 max-w-md mx-auto mb-6">
                <div class="flex items-start">
                  <svg class="w-5 h-5 text-orange-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                  <div class="text-sm text-orange-700">
                    <p class="font-medium">What can you do?</p>
                    <ul class="mt-1 space-y-1 text-sm list-disc list-inside">
                      <li>Try again later - forms may be added soon</li>
                      <li>Apply for other available events</li>
                      <li>Contact support if this seems like an error</li>
                    </ul>
                  </div>
                </div>
              </div>
              
              <button
                on:click={goBackToEventSelection}
                class="px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isBackToSelectionLoading}
              >
                {#if isBackToSelectionLoading}
                  <div class="flex items-center justify-center">
                    <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Loading...
                  </div>
                {:else}
                  Back to Event Selection
                {/if}
              </button>
            </div>
          {/if}
        </div>

      {:else if currentStep === 'confirmation'}
        <!-- Confirmation Step -->
        <div class="text-center py-8 animate-content-fade">
          <div class="w-16 h-16 bg-lime-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg class="w-8 h-8 text-lime-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          
          <h3 class="text-2xl font-bold text-gray-900 mb-4">
            Application Submitted!
          </h3>
          
          <p class="text-gray-600 mb-6 max-w-md mx-auto">
            Thank you for your vendor application for <strong>{selectedEvent?.title}</strong>. 
            We will review your submission and contact you within 3-5 business days.
          </p>
          
          <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 max-w-md mx-auto mb-6">
            <div class="flex items-start">
              <svg class="w-5 h-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p class="text-sm text-blue-700">
                You will receive a confirmation email shortly. Please check your spam folder if you don't see it.
              </p>
            </div>
          </div>
          
          {#if submissionWarning}
            <div class="bg-yellow-50 border border-yellow-200 rounded-xl p-4 max-w-md mx-auto mb-6">
              <div class="flex items-start">
                <svg class="w-5 h-5 text-yellow-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                <div class="text-sm text-yellow-700">
                  <p class="font-medium mb-1">File Upload Notice</p>
                  <p>{submissionWarning}</p>
                </div>
              </div>
            </div>
          {/if}
          
          <div class="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              on:click={startNewApplication}
              class="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isStartNewApplicationLoading}
            >
              {#if isStartNewApplicationLoading}
                <div class="flex items-center justify-center">
                  <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600 mr-2"></div>
                  Loading...
                </div>
              {:else}
                Apply for Another Event
              {/if}
            </button>
            <button
              on:click={closeModal}
              class="px-6 py-3 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isCloseModalLoading}
            >
              {#if isCloseModalLoading}
                <div class="flex items-center justify-center">
                  <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Loading...
                </div>
              {:else}
                Close
              {/if}
            </button>
          </div>
        </div>
      {/if}
    </div>

    <!-- Footer -->
    {#if currentStep === 'form-fill' && surveyModel}
      <div class="px-6 py-4 bg-gray-50 border-t border-gray-200 flex-shrink-0">
        <div class="flex justify-between items-center">
          <button
            on:click={goBackToEventSelection}
            class="px-4 py-2 bg-gradient-to-b from-gray-100 to-gray-200 hover:from-gray-200 hover:to-gray-300 text-gray-700 font-medium rounded-lg border border-gray-300 shadow-md hover:shadow-lg transform hover:scale-105 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
            disabled={isBackToEventsLoading}
            style="box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06), inset 0 1px 0 0 rgba(255, 255, 255, 0.5);"
          >
            {#if isBackToEventsLoading}
              <div class="flex items-center">
                <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600 mr-2"></div>
                Loading...
              </div>
            {:else}
              Back to Events
            {/if}
          </button>
          
          <div class="text-sm text-gray-500">
            * Required fields
          </div>
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .animate-fade-in {
    animation: fadeIn 0.2s ease-out;
  }
  
  .animate-content-fade {
    animation: contentFade 0.3s ease-out;
  }
  
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  
  @keyframes contentFade {
    from { 
      opacity: 0;
      transform: translateY(10px);
    }
    to { 
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* Custom SurveyJS styling */
  :global(.sd-root-modern) {
    --sjs-primary-backcolor: #10b982;
    --sjs-primary-forecolor: #ffffff;
    --sjs-general-backcolor: #ffffff;
    --sjs-general-forecolor: #374151;
    --sjs-font-family: 'Space Grotesk', sans-serif;
  }

  :global(.sd-root-modern) {
    font-family: 'Space Grotesk', sans-serif;
  }
  
  /* Fix overly bold text in survey content */
  :global(.sd-question__title),
  :global(.sd-question__header),
  :global(.sd-element__title),
  :global(.sd-html),
  :global(.sd-html p),
  :global(.sd-question__description),
  :global(.sv-string-viewer) {
    font-weight: 400 !important;
  }
  
  /* Keep question titles medium weight */
  :global(.sd-question__title--required),
  :global(.sd-title) {
    font-weight: 500 !important;
  }

  :global(.sd-btn) {
    border-radius: 0.5rem;
    font-weight: 500;
  }

  :global(.sd-btn--action) {
    background-color: #10b982;
    border-color: #10b982;
  }

  :global(.sd-btn--action:hover) {
    background-color: #0da271;
    border-color: #0da271;
  }

  /* Disable survey submit button when form is submitting */
  :global(.sd-root-modern.sd-root--readonly .sd-btn),
  :global(.sd-root-modern.sd-root--readonly button) {
    opacity: 0.5;
    cursor: not-allowed !important;
    pointer-events: none !important;
  }

  /* Additional styling for disabled state */
  :global(.sd-btn--action[disabled]),
  :global(.sd-btn--action.disabled) {
    opacity: 0.5 !important;
    cursor: not-allowed !important;
    pointer-events: none !important;
    background-color: #9ca3af !important;
    border-color: #9ca3af !important;
  }

  .survey-container {
    min-height: 400px;
    max-height: 65vh;
    overflow-y: auto;
    overflow-x: hidden;
  }
  
  /* Smooth scrolling for survey container */
  .survey-container::-webkit-scrollbar {
    width: 8px;
  }
  
  .survey-container::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 10px;
  }
  
  .survey-container::-webkit-scrollbar-thumb {
    background: #10b982;
    border-radius: 10px;
  }
  
  .survey-container::-webkit-scrollbar-thumb:hover {
    background: #0da271;
  }

  :global(.manual-survey) {
    font-family: 'Space Grotesk', sans-serif;
  }

  :global(.fallback-form) {
    font-family: 'Space Grotesk', sans-serif;
  }

  /* Enhanced file upload styles */
  :global(.file-upload-container) {
    position: relative;
  }

  :global(.selected-files-list) {
    max-height: 300px;
    overflow-y: auto;
  }

  :global(.selected-files-list::-webkit-scrollbar) {
    width: 6px;
  }

  :global(.selected-files-list::-webkit-scrollbar-track) {
    background: #f1f1f1;
    border-radius: 3px;
  }

  :global(.selected-files-list::-webkit-scrollbar-thumb) {
    background: #c1c1c1;
    border-radius: 3px;
  }

  :global(.selected-files-list::-webkit-scrollbar-thumb:hover) {
    background: #a8a8a8;
  }

  :global([data-choose-button]) {
    transition: all 0.2s ease;
  }

  :global([data-choose-button]:hover) {
    border-color: #10b982;
    box-shadow: 0 0 0 1px #10b982;
  }

  :global([data-choose-button]:disabled) {
    cursor: not-allowed;
    opacity: 0.6;
  }

  :global([data-choose-button]:disabled:hover) {
    border-color: #d1d5db;
    box-shadow: none;
  }

  /* Remove button styles */
  :global([data-remove-btn]) {
    transition: all 0.2s ease;
  }

  :global([data-remove-btn]:hover:not(:disabled)) {
    background-color: rgba(239, 68, 68, 0.1);
    border-radius: 4px;
  }

  :global([data-remove-btn]:disabled) {
    cursor: not-allowed;
  }

  :global(.remove-loading) {
    background-color: rgba(255, 255, 255, 0.9);
    border-radius: 4px;
  }

  /* SurveyJS file upload styling */
  :global(.sv_q_file_input) {
    border: 2px dashed #d1d5db !important;
    border-radius: 8px !important;
    padding: 20px !important;
    text-align: center !important;
    background: #f9fafb !important;
    transition: all 0.2s ease !important;
  }

  :global(.sv_q_file_input:hover) {
    border-color: #10b982 !important;
    background: #f0fdf4 !important;
  }

  :global(.sv_q_file_input input[type="file"]) {
    display: none !important;
  }

  :global(.sv_q_file_choose_btn) {
    background: #10b982 !important;
    color: white !important;
    border: none !important;
    border-radius: 6px !important;
    padding: 10px 20px !important;
    font-weight: 500 !important;
    cursor: pointer !important;
    transition: background-color 0.2s ease !important;
  }

  :global(.sv_q_file_choose_btn:hover) {
    background: #0da271 !important;
  }

  :global(.sv_q_file_preview) {
    margin-top: 10px !important;
  }

  :global(.sv_q_file_preview .sv-file) {
    display: flex !important;
    align-items: center !important;
    justify-content: space-between !important;
    background: #f3f4f6 !important;
    border: 1px solid #e5e7eb !important;
    border-radius: 6px !important;
    padding: 8px 12px !important;
    margin: 4px 0 !important;
  }

  :global(.sv_q_file_preview .sv-file .sv-file-name) {
    flex: 1 !important;
    font-size: 14px !important;
    color: #374151 !important;
  }

  :global(.sv_q_file_preview .sv-file .sv-file-remove) {
    background: #ef4444 !important;
    color: white !important;
    border: none !important;
    border-radius: 4px !important;
    padding: 4px 8px !important;
    font-size: 12px !important;
    cursor: pointer !important;
    transition: background-color 0.2s ease !important;
  }

  :global(.sv_q_file_preview .sv-file .sv-file-remove:hover) {
    background: #dc2626 !important;
  }

  :global(.sv-file-loading) {
    border-top: 1px solid #e5e7eb;
    margin-top: 8px;
    padding-top: 8px;
  }
</style>