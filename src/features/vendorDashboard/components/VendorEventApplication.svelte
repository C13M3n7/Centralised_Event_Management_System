<!-- src/features/vendorDashboard/components/VendorEventApplication.svelte -->
<script lang="ts">
  import { onMount, afterUpdate, createEventDispatcher, tick } from 'svelte';
  import { Model } from 'survey-core';
  import 'survey-core/survey-core.min.css';
  import { vendorFormBuilderService } from '$features/adminDashboard/services/vendorFormService';
  import { vendorService } from '$features/vendor-auth/services/vendorService';
  import { vendorApplicationTrackingService } from '$features/vendor-auth/services/vendorApplicationTrackingService';
  import { getActiveEvents } from '$features/events/services/eventService';
  import { toast } from 'svelte-sonner';
  import type { VendorRegistrationForm, VendorApplication } from '$features/adminDashboard/types/vendorForm';
  import type { AppEvent } from '$features/shared/types/event';
  import type { MenuItem } from '$features/fnb/types/menu';
  import { auth, db, storage, ref as storageRef, getDownloadURL } from '$lib/firebase';
  import { collection, getDocs } from 'firebase/firestore';

  // Extended MenuItem interface with eventName for menu prefilling
  interface MenuItemWithEvent extends MenuItem {
    eventName: string;
  }

  export let vendorId: string;
  export let showModal = false;
  export let preSelectedEvent: AppEvent | null = null;
  export let vendorData: any = null;
  
  const dispatch = createEventDispatcher();

  // Flow states
  let currentStep: 'event-selection' | 'form-fill' | 'confirmation' = 'event-selection';
  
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
  let existingApplicationsInfo: any = { eventIds: new Set(), applications: [] };
  let submissionDetails: { id?: string; eventTitle?: string; submittedAt?: Date } = {};
  
  // Menu prefilling variables
  let existingMenuItems: MenuItemWithEvent[] = [];
  let showMenuOptions = false;
  let useExistingMenu = false;
  let selectedMenuItems: Set<string> = new Set();
  let menuLoading = false;
  let closingModal = false;
  let goingBack = false;
  
  // Event description collapse state
  let isDescriptionExpanded = false;
  let descriptionNeedsExpansion = false;
  let descriptionContainer: HTMLDivElement;

  onMount(async () => {
    console.log('VendorEventApplication component mounted for vendor:', vendorId);
    await loadEventsAndApplications();
    await loadExistingMenuItems();
    
    // If an event is pre-selected, automatically proceed to form
    if (preSelectedEvent) {
      console.log('🎯 Pre-selected event detected:', preSelectedEvent.title);
      await selectEvent(preSelectedEvent);
    }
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
        const childCount = surveyContainer.childElementCount;
        const hasContent = surveyContainer.innerHTML.trim().length > 0;
        
        console.log('🔍 Render result analysis:', {
          childElementCount: childCount,
          hasContent,
          innerHTML: surveyContainer.innerHTML.substring(0, 200) + (surveyContainer.innerHTML.length > 200 ? '...' : '')
        });
        
        if (childCount === 0 || !hasContent) {
          console.log('🔧 SurveyJS render failed or incomplete, creating manual form');
          createManualForm();
        } else {
          console.log('✅ SurveyJS rendered successfully with', childCount, 'elements');
        }
      }, 200);
      
      surveyRendered = true;
    } catch (error) {
      console.error('❌ Error rendering survey:', error);
      console.error('❌ Error details:', {
        message: (error as Error).message,
        name: (error as Error).name,
        stack: (error as Error).stack?.substring(0, 300)
      });
      createManualForm();
      surveyRendered = true;
    }
  }

  function createManualForm() {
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
      createFallbackForm();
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
      createFallbackForm();
      return;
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
        page.elements.forEach((element: any) => {
          formHtml += renderFormElement(element, 0);
        });
      }
    });
    
    formHtml += `
      <div class="pt-6 border-t border-gray-200">
        <button type="submit" class="w-full px-6 py-3 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center" id="submit-btn">
          <span class="submit-text">Submit Application</span>
          <svg class="submit-loader animate-spin -ml-1 mr-3 h-5 w-5 text-white hidden" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        </button>
      </div>
    </form></div>`;
    
    surveyContainer.innerHTML = formHtml;
    setupFormHandler();
  }
  
  function renderFormElement(element: any, depth: number): string {
    const required = element.isRequired ? 'required' : '';
    const requiredLabel = element.isRequired ? ' *' : '';
    const indent = depth > 0 ? 'ml-4' : '';
    
    switch (element.type) {
      case 'text':
      case 'email':
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            <input 
              type="${element.type === 'email' ? 'email' : 'text'}" 
              name="${element.name}" 
              ${required}
              placeholder="${element.placeHolder || ''}"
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
            <textarea 
              name="${element.name}" 
              ${required}
              rows="${element.rows || 4}"
              placeholder="${element.placeHolder || ''}"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]"
            ></textarea>
          </div>
        `;
      
      case 'dropdown':
        const choices = element.choices || [];
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            <select name="${element.name}" ${required} class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982]">
              <option value="">Select an option</option>
              ${choices.map((choice: any) => 
                `<option value="${choice.value || choice}">${choice.text || choice}</option>`
              ).join('')}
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
              <div class="space-y-2">
                ${radioChoices.map((choice: any, index: number) => `
                  <label class="flex items-center">
                    <input 
                      type="radio" 
                      name="${element.name}" 
                      value="${choice.value || choice}"
                      ${required && index === 0 ? 'required' : ''}
                      class="mr-2 text-[#10b982] focus:ring-[#10b982]"
                    />
                    <span class="text-sm text-gray-700">${choice.text || choice}</span>
                  </label>
                `).join('')}
              </div>
            </fieldset>
          </div>
        `;
      
      case 'boolean':
        return `
          <div class="${indent}">
            <label class="flex items-center">
              <input 
                type="checkbox" 
                name="${element.name}" 
                value="true"
                ${required}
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
            staticPanelHtml += renderFormElement(nestedElement, depth + 1);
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
      
      case 'file':
        const existingDocs = vendorData?.documentUrls || [];
        const hasExistingDocs = existingDocs.length > 0;
        
        // Helper function to extract filename from Firebase Storage URL
        // Same logic as used in vendor profile page
        const getFilenameFromUrl = (url: string): string => {
          try {
            // Get the last part of the URL path
            const fileName = decodeURIComponent(url.split('/').pop() || 'Document');
            
            // Remove various prefix patterns:
            // 1. vendorDocument_123_document_vendorId_timestamp_ (from profile uploads)
            // 2. fieldName_timestamp_fieldName_vendorId_timestamp_ (from application form uploads)
            let displayName = fileName
              .replace(/^(vendorDocument_\d+_)?document_[^_]+_\d+_/, '') // Pattern 1
              .replace(/^[^_]+_\d+_[^_]+_[^_]+_\d+_/, ''); // Pattern 2
            
            return displayName || fileName;
          } catch (e) {
            console.error('Error parsing filename from URL:', url, e);
            return 'Document';
          }
        };
        
        return `
          <div class="${indent}">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              ${element.title || element.name}${requiredLabel}
            </label>
            
            ${hasExistingDocs ? `
              <!-- Document Selection Tabs -->
              <div class="mb-3 border-b border-gray-200">
                <div class="flex gap-1">
                  <button type="button" 
                    class="px-4 py-2 text-sm font-medium rounded-t-lg transition-colors doc-tab-btn active"
                    data-tab="existing" 
                    data-field="${element.name}"
                    onclick="window.switchDocTab('${element.name}', 'existing')">
                    Choose from Profile
                  </button>
                  <button type="button" 
                    class="px-4 py-2 text-sm font-medium rounded-t-lg transition-colors doc-tab-btn"
                    data-tab="upload" 
                    data-field="${element.name}"
                    onclick="window.switchDocTab('${element.name}', 'upload')">
                    Upload New
                  </button>
                </div>
              </div>
              
              <!-- Existing Documents Selection -->
              <div class="doc-tab-content" data-tab-content="existing" data-field="${element.name}">
                <div class="space-y-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-3 bg-gray-50">
                  ${existingDocs.map((docUrl: string, index: number) => {
                    const displayName = getFilenameFromUrl(docUrl);
                    return `
                    <label class="flex items-center gap-3 p-2 hover:bg-white rounded-lg cursor-pointer transition-colors border border-transparent hover:border-blue-300">
                      <input 
                        type="checkbox" 
                        name="${element.name}_selection" 
                        value="${docUrl}"
                        class="text-blue-600 focus:ring-blue-500 rounded"
                        onchange="window.selectExistingDoc('${element.name}', '${docUrl}', this.checked)"
                      />
                      <svg class="w-5 h-5 text-gray-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span class="text-sm text-gray-700 flex-1 truncate" title="${displayName}">${displayName}</span>
                      <a href="${docUrl}" target="_blank" class="text-blue-600 hover:text-blue-800 text-xs flex-shrink-0">View</a>
                    </label>
                  `;
                  }).join('')}
                </div>
                <p class="text-xs text-gray-500 mt-2">Select one or more documents from your profile uploads</p>
              </div>
              
              <!-- Upload New Document -->
              <div class="doc-tab-content hidden" data-tab-content="upload" data-field="${element.name}">
            ` : ''}
            
                <!-- File list preview -->
                <div class="file-list-preview mb-3 space-y-2" data-file-list="${element.name}" style="display: none;">
                  <!-- Files will be added here dynamically -->
                </div>
            
                <input 
                  type="file" 
                  name="${element.name}_uploader" 
                  accept="${element.acceptedTypes || '*/*'}"
                  multiple
                  class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#10b982] file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:bg-[#10b982] file:text-white hover:file:bg-[#0da271]"
                  data-accepted-types="${element.acceptedTypes || '*/*'}"
                  data-field-name="${element.name}"
                  onchange="window.addFilesToList('${element.name}', this)"
                />
                <div class="file-error-message text-red-600 text-sm mt-1 hidden" data-error-for="${element.name}"></div>
                ${element.description ? `<p class="text-xs text-gray-500 mt-1">${element.description}</p>` : ''}
                ${hasExistingDocs ? `<p class="text-xs text-blue-600 mt-2">New uploads will be added to your profile documents</p>` : ''}
            
            ${hasExistingDocs ? `
              </div>
              
              <!-- Hidden input to store selected document URL -->
              <input type="hidden" name="${element.name}_selected_url" data-selected-doc="${element.name}" />
            ` : ''}
            
              <!-- Hidden container for actual file inputs that will be submitted -->
              <div class="hidden" data-file-inputs="${element.name}"></div>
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
                  
                  // Add one empty link by default
                  window['addSocialMediaLink_' + fieldName]();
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
        const hasHttp = element.imageLink && /^https?:\/\//i.test(element.imageLink);
        const needsStorage = element.imageLink && !hasHttp;
        return `
          <div class="${indent}">
            ${element.title ? `<label class=\"block text-sm font-medium text-gray-700 mb-2\">${element.title}</label>` : ''}
            <div class="rounded-md border border-gray-200 overflow-hidden bg-gray-50">
              <img 
                ${hasHttp ? `src=\"${element.imageLink}\"` : ''}
                ${needsStorage ? `data-storage-path=\"${element.imageLink}\" src=\"\"` : ''}
                alt="${element.altText || element.title || element.name || 'Image'}"
                style="${imgWidth}${imgHeight}object-fit: ${objectFit}; display: block; width: 100%;"
                onerror="this.style.display='none'"
              />
            </div>
            ${element.description ? `<p class=\"text-xs text-gray-500 mt-2\">${element.description}</p>` : ''}
          </div>
        `;
      
      case 'paneldynamic':
        // Dynamic repeatable panels - event-delegated add/remove using <template>
        const templateElements = element.templateElements || (element.template && element.template.elements) || [];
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
          const elementHtml = renderFormElement(indexedElement, 0);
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

  function createFallbackForm() {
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
          <button type="submit" class="px-6 py-3 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center" ${formSubmitting ? 'disabled' : ''}>
            ${formSubmitting ? 
              '<svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>Submitting...' : 
              'Submit Application'
            }
          </button>
        </form>
      </div>
    `;
    setupFormHandler();
  }

  function validateFileInput(input: HTMLInputElement): boolean {
    const fieldName = input.dataset.fieldName || input.name;
    const errorElement = surveyContainer.querySelector(`[data-error-for="${fieldName}"]`) as HTMLElement;
    const acceptedTypes = input.dataset.acceptedTypes || input.accept || '*/*';
    
    // Clear previous error
    if (errorElement) {
      errorElement.classList.add('hidden');
      errorElement.textContent = '';
    }
    input.classList.remove('border-red-500');
    
    // If no file selected, no validation needed (required attribute handles empty state)
    if (!input.files || input.files.length === 0) {
      return true;
    }
    
    // Skip validation if accepting all types
    if (acceptedTypes === '*/*') {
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
        
        toast.error(`Invalid file type for "${file.name}". Please select a file matching: ${acceptedTypes}`);
        return false;
      }
    }
    
    return true;
  }

  function setupFormHandler() {
    const form = surveyContainer.querySelector('form');
    if (form) {
      // File input validation
      form.addEventListener('change', (e: Event) => {
        const target = e.target as HTMLInputElement;
        if (target && target.type === 'file') {
          validateFileInput(target);
        }
      });

      form.addEventListener('submit', async (e: Event) => {
        e.preventDefault();
        
        // Validate all file inputs before submission
        const fileInputs = form.querySelectorAll('input[type="file"]');
        let hasFileErrors = false;
        
        fileInputs.forEach((input) => {
          if (!validateFileInput(input as HTMLInputElement)) {
            hasFileErrors = true;
          }
        });
        
        if (hasFileErrors) {
          toast.error('Please fix file upload errors before submitting');
          return;
        }
        
        // Update submit button to loading state
        const submitBtn = form.querySelector('#submit-btn') as HTMLButtonElement;
        const submitText = submitBtn?.querySelector('.submit-text');
        const submitLoader = submitBtn?.querySelector('.submit-loader');
        
        if (submitBtn) {
          submitBtn.disabled = true;
          if (submitText) submitText.textContent = 'Submitting...';
          if (submitLoader) submitLoader.classList.remove('hidden');
        }
        
        const formData = new FormData(form);
        const data: any = {};
        const filesToUpload: Array<{file: File, fieldName: string}> = [];
        const fieldDocuments: Record<string, string[]> = {}; // Track all documents per field
        
        console.log('🔍 Processing form data...');
        
        for (const [key, value] of formData.entries()) {
          // Skip hidden selected URL inputs in first pass
          if (key.endsWith('_selected_url') || key.endsWith('_selection')) {
            continue;
          }
          
          if (value instanceof File) {
            // Handle file uploads
            if (value.size > 0) {
              console.log(`📎 File upload detected for ${key}:`, {
                name: value.name,
                size: value.size,
                type: value.type
              });
              
              // Store file for later upload
              filesToUpload.push({ file: value, fieldName: key });
              // Mark that this field will have uploaded files
              if (!fieldDocuments[key]) {
                fieldDocuments[key] = [];
              }
            }
          } else {
            // Try to parse JSON values (for social media fields)
            if (typeof value === 'string' && value.startsWith('{') && value.endsWith('}')) {
              try {
                data[key] = JSON.parse(value);
              } catch (error) {
                // If parsing fails, keep as string
                data[key] = value;
              }
            } else {
              // Regular form field
              data[key] = value;
            }
          }
        }
        
        // Check for selected existing documents and merge with any new uploads
        formData.forEach((value, key) => {
          if (key.endsWith('_selected_url') && typeof value === 'string' && value.trim()) {
            const fieldName = key.replace('_selected_url', '');
            const urls = value.split(',').filter(Boolean);
            
            console.log(`📎 Found existing document selections for ${fieldName}:`, urls);
            
            // Initialize or add to the field's document array
            if (!fieldDocuments[fieldName]) {
              fieldDocuments[fieldName] = [];
            }
            fieldDocuments[fieldName].push(...urls);
          }
        });
        
        console.log('✅ Form data processed:', data);
        console.log(`📤 Files to upload: ${filesToUpload.length}`);
        console.log(`📎 Field documents tracked:`, fieldDocuments);
        
        try {
          await handleFormSubmit({ data, filesToUpload, fieldDocuments });
        } finally {
          // Reset submit button state
          if (submitBtn && !formSubmitting) {
            submitBtn.disabled = false;
            if (submitText) submitText.textContent = 'Submit Application';
            if (submitLoader) submitLoader.classList.add('hidden');
          }
        }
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
          const items = container.querySelector('.panel-items') as HTMLElement | null;
          const allowRemove = container.getAttribute('data-allow-remove') !== '0';
          if (!allowRemove) return;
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
          if (!storage) {
            return;
          }
          for (const imgEl of Array.from(imgs)) {
            const el = imgEl as HTMLImageElement & { dataset: { storagePath?: string } };
            const path = el.dataset.storagePath;
            if (!path) continue;
            try {
              const r = storageRef(storage as any, path);
              const url = await getDownloadURL(r);
              el.src = url;
              el.style.display = 'block';
            } catch (err) {
              console.warn('Failed to resolve image from storage:', path, err);
            }
          }
        } catch { /* ignore */ }
      })();
    }
    
    // Set up document selection handlers on window
    setupDocumentHandlers();
  }
  
  function setupDocumentHandlers() {
    // Tab switching for document selection
    (window as any).switchDocTab = (fieldName: string, tab: 'existing' | 'upload') => {
      const tabs = surveyContainer.querySelectorAll(`.doc-tab-btn[data-field="${fieldName}"]`);
      const contents = surveyContainer.querySelectorAll(`.doc-tab-content[data-field="${fieldName}"]`);
      
      tabs.forEach(tabBtn => {
        const btnTab = (tabBtn as HTMLElement).getAttribute('data-tab');
        if (btnTab === tab) {
          tabBtn.classList.add('active', 'bg-blue-600', 'text-white');
          tabBtn.classList.remove('text-gray-600', 'hover:text-gray-900');
        } else {
          tabBtn.classList.remove('active', 'bg-blue-600', 'text-white');
          tabBtn.classList.add('text-gray-600', 'hover:text-gray-900');
        }
      });
      
      contents.forEach(content => {
        const contentTab = (content as HTMLElement).getAttribute('data-tab-content');
        if (contentTab === tab) {
          content.classList.remove('hidden');
        } else {
          content.classList.add('hidden');
        }
      });
      
      // Clear file input if switching to existing documents
      if (tab === 'existing') {
        // Don't clear file input - user might want both
        // Just switch the UI tab
      } else {
        // Don't clear selections when switching to upload tab
        // User should be able to have both existing selections and new uploads
      }
    };
    
    // Handle selecting existing document
    (window as any).selectExistingDoc = (fieldName: string, docUrl: string, isChecked: boolean) => {
      const hiddenInput = surveyContainer.querySelector(`input[name="${fieldName}_selected_url"]`) as HTMLInputElement;
      if (hiddenInput) {
        // Get current selected URLs (comma-separated)
        const currentUrls = hiddenInput.value ? hiddenInput.value.split(',').filter(Boolean) : [];
        
        if (isChecked) {
          // Add URL if not already present
          if (!currentUrls.includes(docUrl)) {
            currentUrls.push(docUrl);
          }
        } else {
          // Remove URL
          const index = currentUrls.indexOf(docUrl);
          if (index > -1) {
            currentUrls.splice(index, 1);
          }
        }
        
        // Update hidden input with comma-separated URLs
        hiddenInput.value = currentUrls.join(',');
        console.log(`📎 Selected documents for ${fieldName}:`, currentUrls);
      }
    };
    
    // Handle new document upload - don't clear existing selections
    (window as any).handleNewDocUpload = (fieldName: string) => {
      // Allow both new uploads and existing selections to coexist
      // No need to clear anything
      console.log(`📎 New document upload for ${fieldName} - keeping existing selections`);
    };
    
    // Handle adding files to accumulator list
    (window as any).addFilesToList = (fieldName: string, input: HTMLInputElement) => {
      const files = input.files;
      if (!files || files.length === 0) return;
      
      const fileListPreview = surveyContainer.querySelector(`[data-file-list="${fieldName}"]`) as HTMLElement;
      const fileInputsContainer = surveyContainer.querySelector(`[data-file-inputs="${fieldName}"]`) as HTMLElement;
      
      if (!fileListPreview || !fileInputsContainer) return;
      
      // Show the preview container
      fileListPreview.style.display = 'block';
      
      // Add each file to the list
      Array.from(files).forEach((file, index) => {
        const fileId = `file_${fieldName}_${Date.now()}_${index}`;
        
        // Create a new hidden file input for this specific file
        const hiddenInput = document.createElement('input');
        hiddenInput.type = 'file';
        hiddenInput.name = fieldName;
        hiddenInput.id = fileId;
        hiddenInput.className = 'hidden';
        hiddenInput.setAttribute('data-filename', file.name);
        
        // Use DataTransfer to set the file
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        hiddenInput.files = dataTransfer.files;
        
        fileInputsContainer.appendChild(hiddenInput);
        
        // Create preview item
        const previewItem = document.createElement('div');
        previewItem.className = 'flex items-center gap-3 p-2 bg-green-50 border border-green-200 rounded-lg';
        previewItem.setAttribute('data-file-id', fileId);
        previewItem.innerHTML = `
          <svg class="w-5 h-5 text-green-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span class="text-sm text-gray-700 flex-1 truncate" title="${file.name}">${file.name}</span>
          <span class="text-xs text-gray-500">${(file.size / 1024).toFixed(1)} KB</span>
          <button type="button" onclick="window.removeFileFromList('${fieldName}', '${fileId}')" class="text-red-600 hover:text-red-800 text-xs font-medium">Remove</button>
        `;
        
        fileListPreview.appendChild(previewItem);
      });
      
      // Clear the visible file input so user can select more files
      input.value = '';
      
      console.log(`📎 Added ${files.length} file(s) to ${fieldName}`);
    };
    
    // Handle removing a file from the list
    (window as any).removeFileFromList = (fieldName: string, fileId: string) => {
      const fileListPreview = surveyContainer.querySelector(`[data-file-list="${fieldName}"]`) as HTMLElement;
      const fileInputsContainer = surveyContainer.querySelector(`[data-file-inputs="${fieldName}"]`) as HTMLElement;
      
      if (!fileListPreview || !fileInputsContainer) return;
      
      // Remove the preview item
      const previewItem = fileListPreview.querySelector(`[data-file-id="${fileId}"]`);
      if (previewItem) {
        previewItem.remove();
      }
      
      // Remove the hidden file input
      const hiddenInput = fileInputsContainer.querySelector(`#${fileId}`);
      if (hiddenInput) {
        hiddenInput.remove();
      }
      
      // Hide preview container if no files left
      if (fileListPreview.children.length === 0) {
        fileListPreview.style.display = 'none';
      }
      
      console.log(`📎 Removed file ${fileId} from ${fieldName}`);
    };
  }

  afterUpdate(async () => {
    if (surveyModel && surveyContainer && currentStep === 'form-fill' && !surveyRendered) {
      await renderSurvey();
    }
    
    // Check if description content needs expansion button
    if (descriptionContainer && activeForm?.description && currentStep === 'form-fill') {
      checkDescriptionHeight();
    }
  });

  async function loadExistingMenuItems() {
    if (!vendorData?.id) return;
    
    menuLoading = true;
    try {
      // Try to find existing menu items from any previous event applications
      // First check if vendor has been approved for any events
      const vendorsRef = collection(db, 'vendors');
      const vendorSnapshot = await getDocs(vendorsRef);
      
      for (const vendorDoc of vendorSnapshot.docs) {
        const data = vendorDoc.data();
        if (data.id === vendorId || vendorDoc.id === vendorId) {
          // Check for existing menu items in any events
          const eventsRef = collection(db, 'events');
          const eventsSnapshot = await getDocs(eventsRef);
          
          for (const eventDoc of eventsSnapshot.docs) {
            try {
              const menuItemsRef = collection(db, 'events', eventDoc.id, 'vendors', vendorId, 'menuItems');
              const menuSnapshot = await getDocs(menuItemsRef);
              
              if (!menuSnapshot.empty) {
                const menuItems = menuSnapshot.docs.map(doc => ({
                  id: doc.id,
                  name: doc.data().name || 'Unnamed Item',
                  description: doc.data().description || '',
                  basePrice: doc.data().basePrice || doc.data().price || 0,
                  category: doc.data().category || 'Other',
                  imageUrl: doc.data().imageUrl || '/images/default-menu-item.jpg',
                  isAvailable: doc.data().isAvailable !== false,
                  vendorId: vendorId,
                  vendorBusinessName: vendorData?.businessName || 'Unknown Vendor',
                  eventName: eventDoc.data().title || 'Unknown Event'
                }));
                
                existingMenuItems.push(...menuItems);
                break; // Found menu items, no need to check other events
              }
            } catch (error) {
              // Silently continue if this vendor doesn't exist in this event
              continue;
            }
          }
          break;
        }
      }
      
      if (existingMenuItems.length > 0) {
        showMenuOptions = true;
        console.log('📋 Found existing menu items:', existingMenuItems.length);
      }
      
    } catch (error) {
      console.error('Error loading existing menu items:', error);
      // Don't show error to user, this is optional functionality
    } finally {
      menuLoading = false;
    }
  }

  // Check if description needs expansion button
  function checkDescriptionHeight() {
    if (descriptionContainer && activeForm?.description) {
      descriptionNeedsExpansion = descriptionContainer.scrollHeight > 200;
    }
  }

  // Prepare auto-fill data from vendor profile
  function prepareAutoFillData(vendor: any): Record<string, any> {
    const autoFillData: Record<string, any> = {};
    
    // Field mapping for common form fields
    const fieldMappings: Record<string, string[]> = {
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
    
    // Map vendor data to all possible field names
    for (const [vendorField, possibleFormFields] of Object.entries(fieldMappings)) {
      const vendorValue = vendor[vendorField];
      if (vendorValue) {
        // Set value for all possible field name variations
        for (const formField of possibleFormFields) {
          autoFillData[formField] = vendorValue;
        }
      }
    }
    
    // Handle social media links - can be object or individual fields
    if (vendor.socialMedia && typeof vendor.socialMedia === 'object') {
      autoFillData['socialMedia'] = vendor.socialMedia;
      autoFillData['social_media'] = vendor.socialMedia;
      autoFillData['socialLinks'] = vendor.socialMedia;
      autoFillData['social_links'] = vendor.socialMedia;
      
      // Also set individual social media fields
      if (vendor.socialMedia.facebook) {
        autoFillData['facebook'] = vendor.socialMedia.facebook;
        autoFillData['facebookUrl'] = vendor.socialMedia.facebook;
      }
      if (vendor.socialMedia.instagram) {
        autoFillData['instagram'] = vendor.socialMedia.instagram;
        autoFillData['instagramUrl'] = vendor.socialMedia.instagram;
      }
      if (vendor.socialMedia.whatsapp) {
        autoFillData['whatsapp'] = vendor.socialMedia.whatsapp;
        autoFillData['whatsappNumber'] = vendor.socialMedia.whatsapp;
      }
    }
    
    console.log('🔄 Prepared auto-fill data:', autoFillData);
    return autoFillData;
  }

  async function loadEventsAndApplications() {
    console.log('Loading events and existing applications...');
    eventsLoading = true;
    try {
      // Load all active events
      events = await getActiveEvents();
      
      // Get existing applications using the tracking service
      existingApplicationsInfo = await vendorApplicationTrackingService.getExistingApplications(vendorId);
      
      // Filter out events the vendor has already applied to
      availableEvents = vendorApplicationTrackingService.filterAvailableEvents(events, existingApplicationsInfo);
      
      console.log('📊 Application tracking results:');
      console.log('- Total events:', events.length);
      console.log('- Existing applications:', existingApplicationsInfo.applications.length);
      console.log('- Available events:', availableEvents.length);
      console.log('- Applied event IDs:', Array.from(existingApplicationsInfo.eventIds));
      
    } catch (error) {
      console.error('Error loading events and applications:', error);
      toast.error('Failed to load available events');
    } finally {
      eventsLoading = false;
    }
  }

  async function selectEvent(event: AppEvent) {
    console.log('🎯 Selecting event:', event.title);
    
    // Double-check: Prevent selection of events already applied to
    if (existingApplicationsInfo.eventIds.has(event.id)) {
      console.log('🚫 Cannot select event - already applied:', event.title);
      toast.error(`You have already submitted an application for "${event.title}". Check your application history.`);
      return;
    }
    
    isLoading = true;
    surveyRendered = false;
    
    try {
      selectedEvent = event;
      
      const form = await vendorFormBuilderService.getActiveForm(event.id);
      console.log('📋 Form fetched for event:', event.id, event.title);
      console.log('📋 Form details:', {
        id: form?.id,
        title: form?.title,
        hasSchema: !!form?.schema,
        schemaPages: form?.schema?.pages?.length || 0,
        schemaTitle: form?.schema?.title
      });
      
      if (form?.schema) {
        console.log('📋 Schema structure:', form.schema);
        if (form.schema.pages) {
          form.schema.pages.forEach((page: any, idx: number) => {
            console.log(`📋 Page ${idx + 1}:`, {
              name: page.name,
              elements: page.elements?.length || 0
            });
          });
        }
      }
      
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
          try {
            normalizeSurveySchemaPanels(form.schema);
          } catch (e) {
            console.warn('Schema normalization skipped:', e);
          }
          surveyModel = new Model(form.schema);
          console.log('🎨 Survey model created successfully:', surveyModel);
          
          // Auto-fill form fields from vendor data
          if (vendorData) {
            console.log('📝 Auto-filling form with vendor data:', vendorData);
            const autoFillData = prepareAutoFillData(vendorData);
            surveyModel.data = autoFillData;
            console.log('✅ Auto-filled survey data:', autoFillData);
          }
          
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
          
          surveyModel.onComplete.add(handleFormSubmit);
          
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

  async function handleFormSubmit(sender: Model | { data: any; filesToUpload?: Array<{file: File, fieldName: string}> }) {
    console.log('📤 Form submitted with data:', sender.data);
    formSubmitting = true;
    
    try {
      if (!selectedEvent || !activeForm) {
        throw new Error('Missing event or form data');
      }

      // Refresh existing applications data to ensure we have the latest information
      console.log('🔄 Refreshing application status before submission...');
      existingApplicationsInfo = await vendorApplicationTrackingService.getExistingApplications(vendorId);
      console.log('🔄 Updated application info:', {
        appliedEventIds: Array.from(existingApplicationsInfo.eventIds),
        selectedEventId: selectedEvent.id
      });

      const formData = sender.data;
      const filesToUpload = 'filesToUpload' in sender ? sender.filesToUpload : undefined;
      const fieldDocuments = 'fieldDocuments' in sender ? sender.fieldDocuments : {};
      
      // Process file uploads if any
      if (filesToUpload && filesToUpload.length > 0) {
        console.log(`📤 Processing ${filesToUpload.length} file uploads...`);
        
        // Import uploadVendorDocuments utility
        const { uploadVendorDocuments } = await import('$lib/utils');
        const { doc: firestoreDoc, updateDoc } = await import('firebase/firestore');
        
        const uploadPromises = filesToUpload.map(async ({file, fieldName}: {file: File, fieldName: string}) => {
          try {
            // Convert file to data URL
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(file);
            });
            
            const timestamp = Date.now();
            const fileName = `${fieldName}_${vendorId}_${timestamp}_${file.name}`;
            
            console.log(`📎 Uploading file for ${fieldName}:`, fileName);
            
            // Upload to Firebase Storage via Cloud Function
            if (!selectedEvent) {
              throw new Error('No event selected');
            }
            
            const uploadResult = await uploadVendorDocuments(
              [{ dataUrl, fileName, fieldName }],
              vendorId,
              selectedEvent.id
            );
            
            if (uploadResult.results && uploadResult.results.length > 0 && uploadResult.results[0].success) {
              const uploadedUrl = uploadResult.results[0].url;
              console.log(`✅ File uploaded successfully for ${fieldName}:`, uploadedUrl);
              
              // Add uploaded URL to the field's document array
              if (!fieldDocuments[fieldName]) {
                fieldDocuments[fieldName] = [];
              }
              fieldDocuments[fieldName].push(uploadedUrl);
              
              // Add to vendor profile documentUrls array
              try {
                const currentDocs = vendorData?.documentUrls || [];
                if (!currentDocs.includes(uploadedUrl)) {
                  const updatedDocs = [...currentDocs, uploadedUrl];
                  
                  // Import Firestore functions for batch update
                  const { doc: firestoreDoc, updateDoc, writeBatch } = await import('firebase/firestore');
                  
                  // Update ALL vendor locations (same as profile save)
                  const batch = writeBatch(db);
                  const updatePayload = { documentUrls: updatedDocs };
                  
                  console.log('🔄 Updating documentUrls in 3 locations for vendor:', vendorId);
                  
                  if (!selectedEvent) {
                    throw new Error('No event selected');
                  }
                  
                  // 1. Update event-specific vendor: events/{eventId}/vendors/{vendorId}
                  const vendorRef = firestoreDoc(db, 'events', selectedEvent.id, 'vendors', vendorId);
                  batch.set(vendorRef, updatePayload, { merge: true });
                  
                  // 2. Update user document: users/{vendorId}
                  const userRef = firestoreDoc(db, 'users', vendorId);
                  batch.set(userRef, updatePayload, { merge: true });
                  
                  // 3. Update top-level vendors: vendors/{vendorId} - PRIMARY READ SOURCE!
                  const topLevelVendorRef = firestoreDoc(db, 'vendors', vendorId);
                  batch.set(topLevelVendorRef, updatePayload, { merge: true });
                  
                  // Commit all updates atomically
                  await batch.commit();
                  
                  // Update local vendorData
                  if (vendorData) {
                    vendorData.documentUrls = updatedDocs;
                  }
                  
                  console.log(`✅ Updated vendor documentUrls in all 3 locations:`, updatedDocs);
                  
                  // Dispatch event to parent to refresh vendor data
                  dispatch('vendorDataUpdated', { documentUrls: updatedDocs });
                }
              } catch (profileError) {
                console.warn('⚠️ Could not update vendor profile with new document:', profileError);
                // Continue anyway - the document is still uploaded and will be in the application
              }
              
              return { fieldName, url: uploadedUrl, success: true };
            } else {
              throw new Error('Upload did not return a valid URL');
            }
          } catch (error) {
            console.error(`❌ Failed to upload file for ${fieldName}:`, error);
            throw new Error(`Failed to upload ${fieldName}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        });
        
        await Promise.all(uploadPromises);
        console.log('✅ All files uploaded successfully');
        
        // Now merge all documents (uploaded + selected) into formData
        Object.keys(fieldDocuments).forEach(fieldName => {
          const docs = fieldDocuments[fieldName];
          if (docs && docs.length > 0) {
            if (docs.length === 1) {
              formData[fieldName] = docs[0]; // Single document
              console.log(`📎 Final document for ${fieldName}:`, docs[0]);
            } else {
              formData[fieldName] = docs; // Multiple documents as array
              console.log(`📎 Final documents for ${fieldName}:`, docs);
            }
          }
        });
      } else {
        // No file uploads, just use selected documents if any
        Object.keys(fieldDocuments).forEach(fieldName => {
          const docs = fieldDocuments[fieldName];
          if (docs && docs.length > 0) {
            if (docs.length === 1) {
              formData[fieldName] = docs[0];
            } else {
              formData[fieldName] = docs;
            }
          }
        });
      }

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

      // Add menu preferences to form data
      if (showMenuOptions) {
        formData.menuOptions = {
          useExistingMenu,
          selectedMenuItems: useExistingMenu ? Array.from(selectedMenuItems) : [],
          existingMenuItemsData: useExistingMenu ? 
            existingMenuItems.filter(item => selectedMenuItems.has(item.id)) : []
        };
      }

      console.log('🚀 Starting application submission...', {
        formId: activeForm.id,
        eventId: selectedEvent.id,
        vendorId: vendorId,
        hasFormData: !!formData,
        hasMenuOptions: !!formData.menuOptions,
        selectedMenuCount: formData.menuOptions?.selectedMenuItems?.length || 0
      });

      // Final duplicate check before submission
      if (existingApplicationsInfo.eventIds.has(selectedEvent.id)) {
        console.log('🚫 Blocking submission - duplicate application detected:', selectedEvent.title);
        throw new Error(`You have already submitted an application for "${selectedEvent.title}". Please check your application history.`);
      }

      // Get current user ID
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('You must be logged in to submit an application');
      }

      // Submit the application
      const result = await vendorService.submitVendorApplication({
        formId: activeForm.id,
        eventId: selectedEvent.id,
        vendorData: formData,
        vendorId: vendorId, // Include vendorId since this is for existing vendors
        userId: currentUser.uid, // Add required userId field
        status: 'pending',
        submittedAt: new Date()
      });

      console.log('📋 Submission result:', result);

        if (result.success) {
        console.log('✅ Application submitted successfully with ID:', result.id);
        currentStep = 'confirmation';
        
        // Store submission details for the confirmation page
        submissionDetails = {
          id: result.id,
          eventTitle: selectedEvent.title,
          submittedAt: new Date()
        };
        
        // Enhanced success messaging
        toast.success('🎉 Application submitted successfully! Check your email for confirmation.', {
          duration: 5000,
          description: `Your application for "${selectedEvent.title}" has been received and is being reviewed. Reference ID: ${result.id?.substring(0, 8)}...`
        });
        
        // Refresh available events after successful application  
        console.log('✅ Submission successful, refreshing event and application data...');
        await loadEventsAndApplications();
        console.log('🔄 Data refreshed. New application status:', {
          totalApplications: existingApplicationsInfo.applications.length,
          appliedEventIds: Array.from(existingApplicationsInfo.eventIds),
          availableEventsCount: availableEvents.length
        });
        
        // Dispatch event to notify parent component to reload data
        dispatch('applicationSubmitted', {
          applicationId: result.id,
          eventId: selectedEvent.id,
          eventTitle: selectedEvent.title
        });
        
        // Add a small delay to ensure the success page is visible and auto-scroll to top
        setTimeout(() => {
          console.log('📧 Success confirmation displayed');
          // Scroll to top of modal to ensure user sees the success message
          const modalContent = document.querySelector('.overflow-y-auto');
          if (modalContent) {
            modalContent.scrollTop = 0;
          }
        }, 500);
      } else {
        throw new Error(result.error || 'Failed to submit application');
      }
    } catch (error) {
      console.error('❌ Submission error:', error);
      
      // Enhanced error messaging
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      toast.error('❌ Application submission failed', {
        duration: 7000,
        description: errorMessage.includes('duplicate') || errorMessage.includes('already submitted') 
          ? 'You have already submitted an application for this event. Please check your application history.'
          : `Failed to submit application: ${errorMessage}. Please try again or contact support.`
      });
      
      // If it's a duplicate error, go back to event selection to show updated list
      if (errorMessage.includes('duplicate') || errorMessage.includes('already submitted')) {
        console.log('🔄 Duplicate detected, refreshing event list and returning to selection');
        setTimeout(async () => {
          await loadEventsAndApplications(); // Refresh the events list first
          goBackToEventSelection(); // Then go back to selection
        }, 1500);
      }
    } finally {
      formSubmitting = false;
    }
  }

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
        if (!el.templateElements && el.template && Array.isArray(el.template.elements)) {
          el.templateElements = el.template.elements;
        }
      }
      if (el.type === 'panel' && Array.isArray(el.elements)) {
        el.elements.forEach((child: any) => normalizeElement(child));
      }
    }
  }

  function goBackToEventSelection() {
    goingBack = true;
    
    // Brief visual feedback before navigation
    setTimeout(() => {
      currentStep = 'event-selection';
      selectedEvent = null;
      activeForm = null;
      surveyModel = null;
      surveyRendered = false;
      goingBack = false;
    }, 150);
  }

  function closeModal() {
    closingModal = true;
    
    // Brief visual feedback before closing
    setTimeout(() => {
      showModal = false;
      // Reset state when closing
      startNewApplication();
      dispatch('close');
      closingModal = false;
    }, 150);
  }

  function startNewApplication() {
    currentStep = 'event-selection';
    selectedEvent = null;
    activeForm = null;
    surveyModel = null;
    surveyRendered = false;
    // Don't reset preSelectedEvent here as it's controlled by parent
  }
</script>

{#if showModal}
  <div class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 animate-fade-in" role="dialog" aria-modal="true">
    <div class="bg-white w-full h-full overflow-hidden animate-fade-in flex flex-col">
      <!-- Header -->
      <div class="bg-gradient-to-r from-[#024a72] to-[#10b982] p-6 text-white flex-shrink-0">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-4">
            {#if currentStep !== 'event-selection'}
              <button
                on:click={goBackToEventSelection}
                disabled={goingBack}
                aria-label="Go back to event selection"
                class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {#if goingBack}
                  <div class="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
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
                  Apply for New Events
                {:else if currentStep === 'form-fill'}
                  Vendor Registration - {selectedEvent?.title}
                {:else}
                  Application Submitted
                {/if}
              </h2>
              <p class="text-white/90 mt-1 text-sm">
                {#if currentStep === 'event-selection'}
                  Choose events you want to participate in as a vendor
                {:else if currentStep === 'form-fill'}
                  Complete the registration form
                {:else}
                  Thank you for your application
                {/if}
              </p>
            </div>
          </div>
          <button
            on:click={closeModal}
            disabled={closingModal}
            aria-label="Close modal"
            class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-75 disabled:cursor-not-allowed"
          >
            {#if closingModal}
              <div class="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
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
            {#if eventsLoading}
              <div class="flex items-center justify-center py-12">
                <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-[#10b982]"></div>
                <span class="ml-3 text-gray-500">Loading available events...</span>
              </div>
            {:else if availableEvents.length === 0}
              <div class="text-center py-12 text-gray-500">
                <svg class="w-16 h-16 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {#if events.length === 0}
                  <p class="text-lg font-medium">No upcoming events</p>
                  <p class="mt-2">There are currently no active events accepting vendor applications.</p>
                {:else}
                  <p class="text-lg font-medium">All caught up!</p>
                  <p class="mt-2">You've already applied to all available events ({events.length} total). Check back later for new events.</p>
                  <div class="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-xl max-w-md mx-auto">
                    <div class="flex items-start">
                      <svg class="w-5 h-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <div class="text-sm text-blue-700">
                        <p class="font-medium mb-1">Applications submitted:</p>
                        <p>You have applications for {existingApplicationsInfo.eventIds.size} event{existingApplicationsInfo.eventIds.size !== 1 ? 's' : ''}.</p>
                        {#if existingApplicationsInfo.applications.length > 0}
                          <div class="mt-2 space-y-1">
                            {#each existingApplicationsInfo.applications as app}
                              <div class="flex justify-between text-xs">
                                <span class="font-medium">Event {app.eventId.slice(-6)}</span>
                                <span class="capitalize {app.status === 'pending' ? 'text-orange-600' : app.status === 'approved' ? 'text-lime-600' : 'text-red-600'}">
                                  {app.status}
                                </span>
                              </div>
                            {/each}
                          </div>
                        {/if}
                      </div>
                    </div>
                  </div>
                {/if}
              </div>
            {:else}
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                {#each availableEvents as event}
                  <button
                    on:click={() => selectEvent(event)}
                    disabled={isLoading || existingApplicationsInfo.eventIds.has(event.id)}
                    class="text-left p-6 border border-gray-200 rounded-xl hover:border-[#10b982] hover:shadow-md transition-all bg-white group disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {#if event.imageUrl}
                      <div class="relative mb-3 rounded-lg overflow-hidden">
                        <img
                          src={event.imageUrl}
                          alt={`Event banner for ${event.title}`}
                          class="w-full h-40 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          on:error={(e) => {
                            const t = e.currentTarget as HTMLImageElement;
                            t.onerror = null;
                            t.src = '/images/default_image.jpg';
                          }}
                        />
                      </div>
                    {/if}
                    <div class="flex items-start justify-between mb-3">
                      <h3 class="font-semibold text-gray-900 text-lg group-hover:text-[#10b982] transition-colors">
                        {event.title}
                      </h3>
                      <svg class="w-5 h-5 text-gray-400 group-hover:text-[#10b982] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                      </svg>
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
                      
                      <!-- Application Status Indicator -->
                      {#if existingApplicationsInfo.eventIds.has(event.id)}
                        <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                          Already Applied
                        </span>
                      {:else}
                        <span class="inline-flex items-center text-xs font-medium text-lime-600">
                          Available
                        </span>
                      {/if}
                    </div>
                  </button>
                {/each}
              </div>
            {/if}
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
                    <div class="bg-gray-50 rounded-lg p-4 text-sm text-gray-700 relative">
                      <!-- Description Content with height limit when collapsed -->
                      <div 
                        bind:this={descriptionContainer}
                        class="space-y-3 {!isDescriptionExpanded ? 'max-h-[200px] overflow-hidden' : ''}"
                      >
                        {#each activeForm.description.split(/(?=Event details:|Location:|Date:|Price:|No booth sharing|Event Highlight:|Sales must|Pricing|Including|NOTE:|Cut off date:)/i) as section}
                          {#if section.trim()}
                            <p class="leading-relaxed whitespace-pre-wrap break-words">{section.trim()}</p>
                          {/if}
                        {/each}
                      </div>
                      
                      <!-- Green line indicator when collapsed and content overflows -->
                      {#if !isDescriptionExpanded && descriptionNeedsExpansion}
                        <div class="absolute bottom-0 left-0 right-0 h-1 bg-[#10b982] pointer-events-none"></div>
                      {/if}
                      
                      <!-- Show More/Less Button - only show if content overflows -->
                      {#if descriptionNeedsExpansion}
                        <button
                          type="button"
                          on:click={() => isDescriptionExpanded = !isDescriptionExpanded}
                          class="mt-3 w-full py-2 px-4 text-sm font-medium text-[#10b982] hover:text-[#0da271] hover:bg-[#10b982]/5 rounded-lg transition-colors flex items-center justify-center gap-2"
                        >
                          <span>{isDescriptionExpanded ? 'Show Less' : 'Show More'}</span>
                          <svg 
                            class="w-4 h-4 transition-transform {isDescriptionExpanded ? 'rotate-180' : ''}" 
                            fill="none" 
                            stroke="currentColor" 
                            viewBox="0 0 24 24"
                          >
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                          </svg>
                        </button>
                      {/if}
                    </div>
                  </div>
                {/if}
              </div>

              <!-- Menu Prefilling Options -->
              {#if showMenuOptions && existingMenuItems.length > 0}
                <div class="bg-gradient-to-r from-[#10b982]/5 to-[#024a72]/5 border border-[#10b982]/20 rounded-xl p-6 mb-6 max-w-4xl mx-auto">
                  <div class="flex items-start space-x-4">
                    <div class="w-10 h-10 bg-[#10b982]/10 rounded-lg flex items-center justify-center flex-shrink-0">
                      <svg class="w-5 h-5 text-[#10b982]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
                      </svg>
                    </div>
                    <div class="flex-1">
                      <h4 class="text-lg font-semibold text-[#024a72] mb-2">🍽️ Menu Options</h4>
                      <p class="text-sm text-gray-600 mb-4">We found {existingMenuItems.length} menu items from your previous events. Would you like to reuse them or create a new menu?</p>
                      
                      <div class="space-y-3">
                        <label class="flex items-start space-x-3 cursor-pointer">
                          <input 
                            type="radio" 
                            bind:group={useExistingMenu} 
                            value={false} 
                            class="mt-1 text-[#10b982] focus:ring-[#10b982]"
                          />
                          <div>
                            <div class="font-medium text-gray-900">Create New Menu</div>
                            <div class="text-sm text-gray-500">Start fresh with new menu items for this event</div>
                          </div>
                        </label>
                        
                        <label class="flex items-start space-x-3 cursor-pointer">
                          <input 
                            type="radio" 
                            bind:group={useExistingMenu} 
                            value={true} 
                            class="mt-1 text-[#10b982] focus:ring-[#10b982]"
                          />
                          <div>
                            <div class="font-medium text-gray-900">Use Existing Menu Items</div>
                            <div class="text-sm text-gray-500">Select from your previous menu items below</div>
                          </div>
                        </label>
                      </div>

                      {#if useExistingMenu}
                        <div class="mt-4 p-4 bg-white rounded-lg border">
                          <!-- Select All Button -->
                          <div class="mb-3 p-3 bg-gradient-to-r from-gray-50 to-blue-50 border border-gray-200 rounded-lg">
                            <div class="text-center">
                              <h6 class="font-medium text-gray-900 mb-1">Quick Selection</h6>
                              <p class="text-xs text-gray-500 mb-3">Select all menu items at once</p>
                              <button
                                type="button"
                                on:click={() => {
                                  if (selectedMenuItems.size === existingMenuItems.length) {
                                    // If all items are selected, deselect all
                                    selectedMenuItems.clear();
                                  } else {
                                    // Otherwise, select all items
                                    existingMenuItems.forEach(item => selectedMenuItems.add(item.id));
                                  }
                                  selectedMenuItems = selectedMenuItems;
                                }}
                                class="px-4 py-2 text-sm font-medium rounded-lg transition-colors {selectedMenuItems.size === existingMenuItems.length ? 'bg-red-100 text-red-700 hover:bg-red-200' : 'bg-[#10b982] text-white hover:bg-[#0da271]'}"
                              >
                                {#if selectedMenuItems.size === existingMenuItems.length}
                                  Deselect All
                                {:else}
                                  Select All ({existingMenuItems.length})
                                {/if}
                              </button>
                            </div>
                          </div>
                          
                          <!-- Menu Items List -->
                          <h5 class="font-medium text-gray-900 mb-3">Menu Items ({selectedMenuItems.size} selected)</h5>
                          <div class="max-h-64 overflow-y-auto space-y-2">
                            {#each existingMenuItems as item}
                              <label class="flex items-center space-x-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                                <input 
                                  type="checkbox"
                                  checked={selectedMenuItems.has(item.id)}
                                  on:change={(e) => {
                                    const target = e.target as HTMLInputElement | null;
                                    if (target && target.checked) {
                                      selectedMenuItems.add(item.id);
                                    } else if (target) {
                                      selectedMenuItems.delete(item.id);
                                    }
                                    selectedMenuItems = selectedMenuItems;
                                  }}
                                  class="text-[#10b982] focus:ring-[#10b982]"
                                />
                                <div class="flex-1">
                                  <div class="font-medium text-sm">{item.name}</div>
                                  <div class="text-xs text-gray-500">{item.category} • RM{item.basePrice} • From: {item.eventName}</div>
                                  {#if item.description}
                                    <div class="text-xs text-gray-400 mt-1">{item.description}</div>
                                  {/if}
                                </div>
                              </label>
                            {/each}
                          </div>
                          {#if selectedMenuItems.size > 0}
                            <div class="mt-3 pt-3 border-t text-sm text-[#10b982] font-medium">
                              ✨ {selectedMenuItems.size} items will be copied to this event
                            </div>
                          {/if}
                        </div>
                      {/if}
                    </div>
                  </div>
                </div>
              {/if}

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
              
              {#if formSubmitting}
                <!-- Enhanced Submission Loading State -->
                <div class="mt-4 p-6 bg-gradient-to-r from-blue-50 to-green-50 border border-blue-200 rounded-xl text-center shadow-sm">
                  <div class="animate-spin rounded-full h-10 w-10 border-b-3 border-[#10b982] mx-auto mb-4"></div>
                  <div class="text-lg font-semibold text-gray-800 mb-2">🚀 Submitting Your Application</div>
                  <p class="text-sm text-gray-600 mb-3">Please wait while we process your vendor application...</p>
                  <div class="flex items-center justify-center space-x-2 text-xs text-gray-500">
                    <div class="animate-pulse">⏳ Processing</div>
                    <div>•</div>
                    <div>Do not close this window</div>
                  </div>
                </div>
              {/if}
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
                  disabled={goingBack}
                  class="px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-medium disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {#if goingBack}
                    <div class="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-white mr-2"></div>
                    <span>Going back...</span>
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
              Thank you for applying to participate in <strong>{submissionDetails.eventTitle || selectedEvent?.title}</strong>. 
              We will review your application and contact you within 3-5 business days.
            </p>
            
            <!-- Submission Details Box -->
            {#if submissionDetails.id}
              <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 max-w-md mx-auto mb-4">
                <div class="text-sm text-blue-700">
                  <p class="font-semibold mb-2">📋 Submission Details</p>
                  <div class="space-y-1 text-xs">
                    <p><span class="font-medium">Reference ID:</span> {submissionDetails.id.substring(0, 8)}...</p>
                    <p><span class="font-medium">Submitted:</span> {submissionDetails.submittedAt ? submissionDetails.submittedAt.toLocaleString() : 'Just now'}</p>
                    <p><span class="font-medium">Event:</span> {submissionDetails.eventTitle || selectedEvent?.title}</p>
                  </div>
                </div>
              </div>
            {/if}
            
            <!-- Success Status Box -->
            <div class="bg-lime-50 border border-lime-200 rounded-xl p-4 max-w-md mx-auto mb-4">
              <div class="flex items-start">
                <svg class="w-5 h-5 text-lime-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div class="text-sm text-lime-700">
                  <p class="font-semibold mb-1">✅ Application Successfully Submitted!</p>
                  <p class="text-xs">Your application has been received and is now under review.</p>
                </div>
              </div>
            </div>

            <!-- Next Steps Box -->
            <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 max-w-md mx-auto mb-6">
              <div class="flex items-start">
                <svg class="w-5 h-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div class="text-sm text-blue-700">
                  <p class="font-semibold mb-2">📧 What happens next?</p>
                  <ul class="list-disc list-inside space-y-1 text-xs">
                    <li>You'll receive a confirmation email shortly</li>
                    <li>Check your spam/junk folder if you don't see it</li>
                    <li>We'll notify you of the review result within 3-5 business days</li>
                    <li>You can track status in your Application History tab</li>
                  </ul>
                </div>
              </div>
            </div>
            
            <div class="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                on:click={startNewApplication}
                class="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
              >
                📋 Apply for Another Event
              </button>
              <button
                on:click={() => {
                  closeModal();
                  // Small delay to ensure modal closes before navigation
                  setTimeout(() => {
                    window.location.reload();
                  }, 100);
                }}
                class="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                📊 View Application History
              </button>
              <button
                on:click={closeModal}
                class="px-6 py-3 bg-[#10b982] text-white rounded-lg hover:bg-[#0da271] transition-colors font-medium"
              >
                ✅ Done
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
              class="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium"
            >
              Back to Events
            </button>
            
            <div class="text-sm text-gray-500">
              * Required fields
            </div>
          </div>
        </div>
      {/if}
    </div>
  </div>
{/if}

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
  
  /* Document tab styling */
  :global(.doc-tab-btn) {
    background-color: transparent;
    color: #6b7280;
    border-bottom: 2px solid transparent;
  }
  
  :global(.doc-tab-btn.active) {
    background-color: #3b82f6;
    color: white;
    border-color: #3b82f6;
  }
  
  :global(.doc-tab-btn:hover:not(.active)) {
    background-color: #f3f4f6;
    color: #111827;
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

  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>