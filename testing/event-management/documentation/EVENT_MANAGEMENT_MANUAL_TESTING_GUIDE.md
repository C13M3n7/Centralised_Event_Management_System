# Event Management System - Comprehensive Testing Guide

## Overview

**File Path:**  
`testing/event-management/documentation/EVENT_MANAGEMENT_TEST_GUIDE.md`

This guide provides comprehensive manual test coverage for the **Centralised Event Management System** focusing on three core areas:
1. **Event CRUD Operations** (`src/routes/admin-dashboard/events`)
2. **F&B Menu Integration** (`src/routes/vendor-dashboard/[vendorId]/menu`)
3. **Ticket Management** (Event Info Edit Mode)

Each test case includes detailed step-by-step instructions with interactive checkboxes for tracking progress and ensuring complete functionality verification through manual testing.

---

## Test Environment Setup

### Core Test Routes
- [✅ ] **Admin Event Management**: `/admin-dashboard/events` - Complete Event CRUD operations via EventManager component
- [✅ ] **Vendor Menu Management**: `/vendor-dashboard/[vendorId]/menu` - F&B integration testing with MenuEditor
- [✅ ] **Event Ticket Management**: EventForm component within EventManager - pricing tier configuration

### Required Test Data
- [✅ ] **Firebase Admin User**: Admin account with event management permissions
  - [✅ ] Admin User Email: 
  - [✅ ] Admin User Role: admin
  - [✅ ] Access Level: Full CRUD permissions for events
- [✅ ] **Active Vendor Account**: Valid vendor with proper authentication and menu access
  - [✅ ] Vendor ID: Valid Firestore document ID
  - [✅ ] Business Name: Registered vendor business
  - [✅ ] Category: "Food & Beverage" or relevant category
  - [✅ ] Status: "Approved" (required for menu management access)
- [✅ ] **Additional Test Vendors**: For comprehensive F&B integration testing
  - [✅ ] Multiple approved vendors in different F&B categories
  - [✅ ] Vendors with existing menu items for testing
  - [✅ ] Vendors assigned to test events for integration testing
- [✅ ] **Test Event Templates**: Various configurations for comprehensive testing
  - [✅ ] Free Event Template: Community gathering, no ticket pricing
  - [✅ ] Paid Event Template: Music festival with multiple ticket tiers
  - [✅ ] Corporate Event Template: Conference with vendor assignments

### Pre-Test Configuration
- [✅ ] **Development Environment**: Ensure dev server running on `http://localhost:5173`
- [✅ ] **Authentication Setup**: Clear browser localStorage and cache
- [✅ ] **Firebase Connection**: Verify Firebase authentication and Firestore connectivity
- [✅ ] **Admin Permissions**: Confirm admin user has event management access
- [✅ ] **File Upload System**: Test image upload functionality is operational
- [✅ ] **Vendor Data Verification**: Confirm all vendor records exist in Firestore
- [✅ ] **Menu System**: Verify MenuEditor component integration works with vendor authentication

---

## Test Case 1: Event CRUD - Create New Event (Festival)
**Route**: `/admin-dashboard/events`  
**Objective**: Test complete festival event creation workflow

### 1.1 Admin Dashboard Access & Navigation
- [✅ ] Login as admin user
- [✅ ] Navigate to `/admin-dashboard/events`
- [✅ ] Verify page loads with "Event Management" title
- [✅ ] Check event statistics dashboard displays (Total, Live, Upcoming, Past events)
- [✅ ] **Expected**: Admin can access event management interface

### 1.2 Event Creation Initiation and Category Selection
- [✅ ] Click "Create Event" button (blue button with + icon)
- [✅ ] **Expected**: EventForm component opens with category selection
- [✅ ] **Event Category Tabs**: Verify three main event categories available:
  - [✅ ] **Festival**: Community/cultural events (default selection)
  - [✅ ] **Concert**: Musical performances and shows
  - [✅ ] **Conference**: Business meetings and academic events
- [✅ ] **Category Selection**:
  - [✅ ] Test clicking each category tab
  - [✅ ] **Expected**: `activeMainTab` variable changes (EventCategory type)
  - [✅ ] Verify active tab shows white highlight and bottom border
  - [✅ ] **Expected**: Each category may have specific form fields or layouts

### 1.3 Basic Event Details (Tab 1: Details)
**Test with Festival Category Selected:**
- [✅ ] **Title**: "Test Festival 2025"
- [✅ ] **Tagline**: "A celebration of music and culture"
- [✅ ] **Location Name**: "Kuala Lumpur Convention Centre"
- [✅ ] **Location**: "https://maps.google.com/?q=KLCC"
- [✅ ] **Event Banner Image**: 
  - [✅ ] Click "Choose File" for banner upload
  - [✅ ] Select test image (recommend 1920x1080 or similar)
  - [✅ ] **Expected**: Image preview appears with file name
- [✅ ] **Description**:
  - [✅ ] Enter detailed event description
  - [✅ ] Include event highlights, schedule overview, and what to expect
  - [✅ ] **Expected**: textarea accepts input
- [❌ ] **Short Description** (100 chars max):
  - [✅ ] Enter: "Join us for an amazing festival experience with music, food, and entertainment!"
  - [❌ ] **Expected**: Character counter shows remaining characters
- [✅ ] **Start Date**: Select future date (e.g., 2025-12-15)
- [✅ ] **End Date**: Select date after start date (e.g., 2025-12-17)
- [✅ ] **Start Time**: 10:00 AM
- [✅ ] **End Time**: 11:00 PM
- [✅ ] **Expected**: All fields accept input without validation errors

### 1.4 Event Content Upload (Tab 2: Info)
- [✅ ] Click "Info" tab
- [✅ ] **Event Type**:
  - [✅ ] Toggle between "Free Event" and "Paid Event"
  - [✅ ] **Expected**: Selectable and "Paid Event" shows pricing tier section
  **Critical for paid events:**
  - [✅ ] **Early Bird Tier**:
    - [✅ ] Tier Name: "Early Bird"
    - [✅ ] Price: 45.00 (numeric input)
    - [✅ ] Click "Add Tier"
    - [✅ ] **Expected**: Tier appears in pricing list
  - [✅ ] **Regular Tier**:
    - [✅ ] Tier Name: "Regular"  
    - [✅ ] Price: 65.00
    - [✅ ] Add tier
    - [✅ ] **Expected**: Second tier added successfully
  - [✅ ] **VIP Tier**:
    - [✅ ] Tier Name: "VIP Access"
    - [✅ ] Price: 150.00
    - [✅ ] Add tier  
    - [✅ ] **Expected**: Third tier added with correct pricing
  - [❌ ] **Pricing Validation**:
    - [✅ ] Verify all three tiers display in correct order
    - [❌ ] Check prices are formatted as currency (RM XX.XX)
    - [✅ ] Test removing a tier (remove button)
    - [ ] **Expected**: Pricing tiers manage correctly
- [✅ ] **Social Media Links**:
  - [✅ ] Add Instagram URL: https://instagram.com/testfestival
  - [✅ ] Add Facebook URL: https://facebook.com/testfestival
  - [✅ ] **Expected**: Social media links save correctly
- [✅ ] **Layout Image** (optional):
  - [✅ ] Upload venue layout map image  
  - [✅ ] **Expected**: Layout preview displays
- [✅ ] **Expected Attendees** (optional):
  - [✅ ] Enter expected number: 5000
  - [✅ ] **Expected**: Field accepts numeric input
- [✅ ] **Video URL** (optional): 
  - [✅ ] Enter YouTube/Video URL (e.g., https://www.youtube.com/watch?v=example)
  - [✅ ] **Expected**: URL validates without errors
- [✅ ] **Event Brief PDF** (optional):
  - [✅ ] Upload PDF document
  - [✅ ] **Expected**: File name displays with upload success

### 1.5 Event Information Tab (Tab 3: Terms)
- [✅ ] Navigate to "Terms" tab (final tab)
- [✅ ] **Terms and Conditions**:
  - [✅ ] Read terms and conditions text
  - [✅ ] Check "I agree to the terms and conditions" checkbox
  - [✅ ] **Expected**: Checkbox enables form submission
- [✅ ] **Form Validation**:
  - [✅ ] Verify "Create Event" button is now enabled
  - [✅ ] **Expected**: All required fields completed, terms agreed

### 1.6 Event Submission and Creation
- [✅ ] Click "Save Event" button at bottom of form
  - [✅ ] Modal closes and returns to event list
  - [✅ ] New event appears in event grid/list
  - [✅ ] **Expected**: Event creation completes successfully

### 1.7 Event Creation Verification
- [✅ ] **Event Dashboard Statistics**:
  - [✅ ] Total Events count increased by 1
  - [✅ ] Upcoming Events count increased by 1 (if future date)
  - [✅ ] **Expected**: Statistics update correctly
- [✅ ] **Event Display**:
  - [✅ ] New event appears with correct title
  - [✅ ] New event appears status "completed" if past date, "upcoming" if future date and "live Now" if current date
  - [✅ ] Event banner image displays properly
  - [✅ ] Event dates and times shown correctly
  - [✅ ] New event appears with expected attendees count
  - [✅ ] **Expected**: Event displays with all saved information


**Test Different Event Categories:**
- [✅ ] **Switch to Concert Category**: 
  - [✅ ] New tab appears called "Content"
  - [✅ ] **Switch to Content Tab**: 
    - [✅ ] **Age Restriction**: 
      - [✅ ] Age Restriction: "18+"
      - [✅ ] **Expected**: age restriction saved correctly
    - [✅ ] **Genres**: 
      - [✅ ] Genres: "Rock"
      - [✅ ] Add Genre
      - [✅ ] **Expected**: genres added correctly
  - [✅ ] Fill out the rest of the tabs as before but for concert-specific details
  - [✅ ] Title: "Live Music Concert 2025"
  - [✅ ] **Expected**: Same form fields available, category stored as 'concert'

-- 

- [✅ ] **Switch to Conference Category**:
  - [✅ ] New tab appears called "Content"
  - [✅ ] **Switch to Content Tab**: 
    - [✅ ] **Speakers**: 
      - [✅ ] Speakers name: "Dr. Jane Doe"
      - [✅ ] Role (optional): "Keynote Speaker"
      - [✅ ] Bio (optional): "Expert in technology and innovation."
      - [✅ ] Photo Url: "https://example.com/speaker-photo.jpg"
      - [✅ ] Add speaker
      - [✅ ] **Expected**: speaker added correctly
    - [✅ ] **Schedule**: 
      - [✅ ] Day Title: "The Future of Tech"
      - [✅ ] Time slots: 2:00 PM, speech, main content
      - [✅ ] Add time slot
      - [✅ ] Add schedule day
      - [✅ ] **Expected**: schedule added correctly
    - [✅ ] **Venue Map**: 
      - [✅ ] Upload venue map image
      - [✅ ] **Expected**: venue map preview displays
  - [✅ ] Fill out the rest of the tabs as before but for conference-specific details
  - [✅ ] Title: "Tech Conference 2025"
  - [✅ ] **Expected**: Same form fields, category stored as 'conference'

---

## Test Case 2: Event CRUD - Edit Existing Event
**Route**: `/admin-dashboard/events`  
**Objective**: Test event editing and update functionality across all event categories

### 2.1 Event Selection for Editing
- [✅ ] From events list, select events created in Test Case 1 (festival, concert, conference)
- [✅ ] Page changes to a detailed view of the selected event with enlarged image and additional tabs
- [✅ ] Click the pencil icon to enter edit mode
- [✅ ] **Expected**: EventForm component opens in edit mode
- [✅ ] **Category Preservation**: Verify correct event category tab is active (festival/concert/conference)
- [✅ ] **Data Population**: All previously entered data pre-populates correctly
- [❌ ] **Expected**: `activeMainTab` matches event category, form shows appropriate tabs

### 2.2 Basic Information Updates and Category Changes
- [✅ ] **Title Update**: Change any created event's title to "Updated Festival 2025"
- [✅ ] **Tagline Update**: "An enhanced celebration of music and culture"  
- [✅ ] **Expected Attendees**: Update from 5000 to 7500
- [✅ ] Save Event
- [✅ ] **Expected**: Fields update without validation errors

**Test Category Switching:**
- [✅ ] **Change Event Category**: Switch from prechosen type to Concert
- [✅ ] Save Event
- [✅ ] **Expected**: `activeMainTab` updates to 'concert', form data preserved
- [✅ ] **Category Persistence**: Verify category change will be saved with event
- [✅ ] **Revert Category**: Switch back to Festival to maintain test consistency

### 2.3 Pricing Tier Modifications (CONCERT SPECIFIC)
- [✅ ] **Add New Tier**:
  - [✅ ] Add "Student Discount" tier at 40.00
  - [✅ ] Save Event
  - [✅ ] **Expected**: Fourth pricing tier added
- [❌ ] **Remove Tier**:
  - [❌ ] Delete "Early Bird" tier  
  - [✅ ] Save Event
  - [❌ ] **Expected**: Tier removed from list

### 2.4 Content Updates
- [✅ ] **Description Update**: Modify event description with additional details
- [✅ ] **Image Replacement**: Upload new banner image (different from original)
- [✅ ] Save Event
- [✅ ] **Expected**: New content saves without overwriting other fields

---

## Test Case 3: Event CRUD - Delete Event
**Route**: `/admin-dashboard/events`  
**Objective**: Test event deletion functionality and data cleanup

### 3.1 Event Deletion Initiation
- [✅ ] From events list, locate the updated event from Test Case 2 and select it
- [✅ ] Enter detailed view of the selected event
- [✅ ] Click "Delete" button (trash icon)
- [✅ ] **Expected**: Confirmation dialog appears

### 3.2 Deletion Confirmation
- [✅ ] **Confirmation Dialog**:
  - [✅ ] Dialog shows event title for confirmation
  - [✅ ] Warning message about permanent deletion
  - [✅ ] Text input to type "DELETE" for confirmation
  - [✅ ] "Cancel" and "Delete Permanently" buttons
  - [✅ ] "Delete Permanently" only enables after typing "DELETE"
- [✅ ] **Confirm Deletion**: Type "DELETE" in input box and click "Delete Permanently"
- [✅ ] **Expected**: Deletion processing begins

### 3.3 Deletion Verification
- [✅ ] **List Update**: Event removed from events list
- [✅ ] **Statistics Update**: Total events count decreased by 1
- [✅ ] **Expected**: Complete event removal with no errors

### 3.4 Data Cleanup Verification
- [✅ ] **Database Check**: Event should no longer exist in Firestore under the events collection
- [✅ ] **Image Cleanup**: Uploaded images should be removed from firestore storage
- [✅ ] **Expected**: Complete data cleanup without orphaned records

---

## Test Case 4: F&B Menu Integration Testing
**Route**: `src/routes/vendor-dashboard/[vendorId]/menu`  
**Components**: MenuEditor.svelte, vendor menu management system  
**Objective**: Comprehensive F&B vendor integration and menu management testing

### 4.1 Vendor Authentication and Access Setup
- [✅ ] **Login as Approved Vendor**:
  - [✅ ] Use valid vendor credentials with "approved" status
  - [✅ ] **Expected**: Successful authentication to vendor dashboard
  - [✅ ] Verify vendor has access to menu management features
  - [✅ ] Confirm vendor is associated with at least one event for menu context

### 4.2 Menu Management Interface Testing
- [✅ ] **Access Menu Management**:
  - [✅ ] Navigate to vendor dashboard and click menu in quick action tabs (book icon)
  - [✅ ] **Expected**: Navigate to `/vendor-dashboard/[vendorId]/menu`
  - [✅ ] Verify menu page loads with vendor's existing menu items
  - [✅ ] Confirm event context is properly loaded and displayed 
  - [✅ ] Check that menu items display correctly in the interface

### 4.3 MenuEditor Component Integration Testing
- [✅ ] **Create New Menu Item**:
  - [✅ ] Click "Add Item" button to open MenuEditor component
  - [✅ ] **Expected**: MenuEditor modal opens with form fields:
    - [✅ ] Item Name (required)
    - [✅ ] Description
    - [✅ ] Price (numeric)
    - [✅ ] Category (dropdown with existing categories)
    - [✅ ] Preparation Time (minutes)
    - [✅ ] Rating (0-5)
    - [✅ ] Variants
    - [✅ ] Availability toggle
    - [✅ ] Dietary Tags (checkboxes: halal, vegetarian, vegan, etc.)
    - [✅ ] Image upload option
  - [✅ ] Fill out menu item details and test form validation
  - [✅ ] **Add Variants** (using variants array):
    - [✅ ] Test variant name and price adjustment fields
    - [✅ ] Verify multiple variants can be added/removed
  - [✅ ] Submit form via MenuEditor dispatch system
  - [✅ ] **Expected**: Item created via `addMenuItem()` service, appears in menu list

### 4.4 Menu Item Management Operations
- [✅ ] **Edit Existing Item**:
  - [✅ ] Click "Edit" button on existing menu item
  - [✅ ] **Expected**: MenuEditor opens pre-populated with current item data from MenuItem interface
  - [✅ ] Modify fields (price, description, variants, etc.)
  - [✅ ] Save changes via MenuEditor component
  - [✅ ] **Expected**: Item updates via `updateMenuItem()` service, changes reflect in UI

- [✅ ] **Toggle Availability**:
  - [✅ ] Enter edit mode and uncheck the item availability toggle
  - [✅ ] **Expected**: Availability status updates in Firestore and UI
  - [✅ ] Verify unavailable items display appropriate visual indicators (sold out text)

- [✅ ] **Delete Menu Item**:
  - [✅ ] Click "Delete" button on existing menu item
  - [✅ ] **Expected**: Confirmation dialog appears for destructive action
  - [✅ ] Confirm deletion
  - [✅ ] **Expected**: Item removed via `deleteMenuItem()` service, removed from UI

### 4.5 Menu Display and Organization Testing
- [✅ ] **Category Filtering**:
  - [✅ ] Click any of the categories tabs (e.g., "Main Dishes", "Beverages")
  - [✅ ] **Expected**: Auto-scroll to category section in menu list
- [✅ ] **Search Functionality**:
  - [✅ ] Enter words that are contained within at least one of the menu items in search box
  - [✅ ] **Expected**: Filtered list shows only matching items
  
### 4.6 Event Context and Menu Association Testing
- [✅ ] **Event Context Validation**:
  - [✅ ] Verify menu items are associated with specific events
  - [✅ ] Test event switching functionality (if vendor has multiple events)
  - [✅ ] **Expected**: Menu items load per event context using `selectedEventId` and `currentEvent` stores

### 4.7 Menu Data Validation and Error Handling
- [✅ ] **Form Validation Testing**:
  - [✅ ] Try creating menu item with empty name
  - [✅ ] **Expected**: Validation error prevents submission
  - [✅ ] Enter negative price (-5.00)
  - [✅ ] **Expected**: Price validation error displays
  - [✅ ] Test with extremely long description (500+ characters)
  - [❌ ] **Expected**: Character limit handled appropriately
- [✅ ] **Image Upload Testing** (if supported):
  - [✅ ] Upload menu item image in MenuEditor
  - [✅ ] **Expected**: Image preview shows, file uploads successfully
  - [✅ ] Try uploading oversized file
  - [✅ ] **Expected**: File size validation error
- [✅ ] **Network Error Simulation**:
  - [✅ ] Disconnect internet, try saving menu item
  - [✅ ] **Expected**: Network error handled gracefully 

### 4.8 Mobile and Responsive Menu Testing
- [✅ ] **Mobile Menu Management**:
  - [✅ ] Access menu page on mobile device/browser dev tools
  - [✅ ] **Expected**: Menu grid adapts to mobile layout (single column)
  - [✅ ] Test MenuEditor modal on mobile
  - [✅ ] **Expected**: Form fields remain accessible and usable
  - [✅ ] Verify touch interactions work (tap to edit, delete)

---

## Test Case 5: Ticket Management System Testing
**Route**: `src/routes/admin-dashboard/events`  
**Components**: EventForm.svelte within EventManager.svelte  
**Objective**: Comprehensive ticket pricing, types, and availability management within EventForm component

### 5.1 Access Ticket Management Interface
- [✅ ] **Navigate to Event Management**:
  - [✅ ] Go to `/admin-dashboard/events` (loads EventManager component)
  - [✅ ] Select existing event and click edit, or create new event
  - [✅ ] **Expected**: EventForm component opens with event data
  - [✅ ] Locate pricing tiers section within EventForm
  - [✅ ] **Expected**: PricingTier management interface available in form

### 5.2 Event Type Selection and Paid Event Configuration
- [✅ ] **Event Type Radio Button Selection**:
  - [✅ ] In EventForm "Info" tab, locate Event Type fieldset
  - [✅ ] **Available Options**: "Free Event" and "Paid Event" radio buttons
  - [✅ ] Select "Paid Event" radio button (`bind:group={eventType}`)
  - [✅ ] **Expected**: `eventType` variable changes to "paid", pricing tiers section appears
- [✅ ] **Pricing Tiers Management** (Conditional on `eventType === 'paid'`):
  - [✅ ] **Tier Creation Interface**:
    - [✅ ] Tier Name input field (`bind:value={currentPricingTier.name}`)
    - [✅ ] Price input field (numeric, `bind:value={currentPricingTier.price}`)
    - [✅ ] "Add Tier" button (`on:click={addPricingTier}`)
  - [✅ ] **Create Multiple Ticket Tiers**:
    - [✅ ] **Tier 1**: Name: "Early Bird Special", Price: 35.00
    - [✅ ] **Tier 2**: Name: "General Admission", Price: 55.00  
    - [✅ ] **Tier 3**: Name: "Premium Access", Price: 85.00
    - [✅ ] **Tier 4**: Name: "VIP Experience", Price: 150.00
    - [✅ ] **Expected**: Each tier appears in `pricingTiers` array with "Remove" buttons
- [✅ ] **Tier Management Operations**:
  - [✅ ] **Remove Tier**: Click "Remove" button on existing tier
  - [✅ ] **Expected**: Tier removed from `pricingTiers` array via `removePricingTier(i)`
  - [✅ ] **Tier Display**: Verify format shows "{tier.name}: RM{tier.price}"

### 5.3 Ticket Pricing Management and Validation
- [❌ ] **Price Editing**:
  - [❌ ] Modify "General Admission" price from RM 55.00 to RM 60.00
  - [❌ ] **Expected**: Price updates in real-time without errors
  - [✅ ] Verify price formatting shows RM currency symbol
- [✅ ] **Tier Removal**:
  - [✅ ] Remove "Early Bird Special" tier using delete button
  - [✅ ] **Expected**: Tier removed, remaining tiers adjust layout

### 5.4 Ticket Management Error Handling
- [❌ ] **Form Validation Testing**:
  - [✅ ] Try saving paid event without any pricing tiers
  - [❌ ] **Expected**: Validation error "At least one pricing tier required for paid events"
  - [✅ ] Enter negative price: -25.00
  - [❌ ] **Expected**: Price validation prevents negative values
  - [✅ ] Enter invalid price format: "abc" or "25.999"
  - [❌ ] **Expected**: Doesnt allow you to add
- [❌ ] **Duplicate Tier Prevention**:
  - [✅ ] Try creating two tiers with identical names
  - [❌ ] **Expected**: System prevents or warns about duplicate tier names
  - [✅ ] Test creating tiers with identical prices
  - [✅ ] **Expected**: System allows same prices but different names

### 5.5 Ticket Integration with Payment Processing
- [✅ ] **Payment Gateway Integration Test**:
  - [✅ ] Complete event creation with pricing tiers
  - [✅ ] Navigate to public ticket purchase page (logout and access as guest, goto event page)
  - [✅ ] **Expected**: Payment interface integrates with configured pricing
  - [✅ ] Test "Buy Tickets" flow up to payment gateway
  - [✅ ] **Expected**: Correct prices passed to payment processor

### 5.6 Ticket Management Mobile and Responsive Testing
- [✅ ] **Mobile Ticket Management**:
  - [✅ ] Access event editing on mobile device/responsive mode
  - [✅ ] **Expected**: Pricing tiers interface adapts to mobile layout
  - [✅ ] Test adding/removing tiers on mobile
  - [✅ ] **Expected**: Mobile interface remains functional and usable
  - [✅ ] Verify price input works correctly with mobile keyboards

---

## Test Case 6: Event Filtering and Search
**Route**: `/admin-dashboard/events`  
**Objective**: Test event organization and discovery features

### 6.1 Event Statistics Dashboard Testing
- [✅ ] Create multiple test events with different dates:
  - [✅ ] 1 past event (end date before today)
  - [✅ ] 2 ongoing events (current date between start and end)
  - [✅ ] 3 upcoming events (start date after today)
- [✅ ] **Expected**: Statistics dashboard shows correct counts

### 6.2 Event Filter Testing
- [✅ ] **Filter by "All Events"**:
  - [✅ ] Click "Total Events" card
  - [✅ ] **Expected**: Shows all 6 events
- [✅ ] **Filter by "Live Events"**:
  - [✅ ] Click "Live Events" card  
  - [✅ ] **Expected**: Shows only 2 ongoing events
- [✅ ] **Filter by "Upcoming Events"**:
  - [✅ ] Click upcoming filter
  - [✅ ] **Expected**: Shows only 3 future events
- [✅ ] **Filter by "Past Events"**:
  - [✅ ] Click past filter
  - [✅ ] **Expected**: Shows only 1 past event

---

## Test Case 7: Error Handling and Edge Cases
**Route**: `/admin-dashboard/events`  
**Objective**: Test system behavior with invalid inputs and error scenarios

### 7.1 Form Validation Testing
- [❌ ] **Required Field Validation**:
  - [✅ ] Try submitting event form with empty title
  - [❌ ] **Expected**: "Title is required" error message
- [❌ ] **Date Validation**:
  - [✅ ] Set end date before start date
  - [❌ ] **Expected**: Date validation error appears
- [❌ ] **Time Validation**:
  - [✅ ] Set end time before start time (same day)
  - [❌ ] **Expected**: Time validation error displays
- [✅ ] **Pricing Validation**:
  - [✅ ] Enter negative price: -10.00
  - [✅ ] Enter invalid price: "abc"
  - [✅ ] **Expected**: Price validation prevents invalid entries

### 7.2 File Upload Error Handling
- [❌ ] **Large File Test**:
  - [✅ ] Try uploading image larger than size limit (e.g., 10MB+)
  - [❌ ] **Expected**: File size error message
- [❌ ] **Invalid File Type**:
  - [✅ ] Try uploading .txt file as event banner
  - [❌ ] **Expected**: File type validation error

### 7.3 Permission and Security Testing
- [✅ ] **Non-Admin Access**:
  - [✅ ] Try accessing `/admin-dashboard/events` without admin role
  - [✅ ] **Expected**: Access denied or redirect to login

---

## Test Case 8: Integration Testing Across All Core Areas
**Objective**: Verify seamless integration between Event CRUD, F&B Menu Integration, and Ticket Management

### 8.1 End-to-End Workflow Testing
- [✅ ] **Complete Event Creation with F&B and Ticketing**:
  - [✅ ] Create new event via admin dashboard (`/admin-dashboard/events`)
  - [✅ ] Configure multiple pricing tiers in event info
  - [✅ ] Save event successfully
  - [✅ ] **Expected**: All three components (event, tickets) integrate seamlessly

### 8.2 Data Consistency Testing
- [ ] **Multi-Component Updates**:
  - [✅ ] Update event details (name, date)
  - [✅ ] Modify pricing tiers
  - [✅ ] **Expected**: All changes propagate correctly across system
  - [✅ ] Verify no data inconsistencies between components

## Test Case 9: Cross-Browser and Responsive Design
**Objective**: Verify all three core areas work across different browsers and devices

### 9.1 Desktop Browser Testing
- [✅ ] **Chrome Testing**: 
  - [✅ ] Complete Event CRUD operations in Chrome
  - [✅ ] Test F&B menu management in Chrome
  - [✅ ] Verify ticket management in Chrome
  - [✅ ] **Expected**: All functionality works smoothly across components
- [✅ ] **Firefox Testing**:
  - [✅ ] Repeat all core workflows in Firefox
  - [✅ ] **Expected**: Cross-browser compatibility confirmed for all areas
- [✅ ] **Edge Testing** (if available):
  - [✅ ] Test core operations across all three areas
  - [✅ ] **Expected**: Microsoft Edge compatibility verified

### 9.2 Mobile Responsive Testing
- [✅ ] **Mobile Event Management**:
  - [✅ ] Access admin dashboard on mobile device
  - [✅ ] Test event creation form usability on mobile
  - [✅ ] **Expected**: Mobile-friendly interface for event operations
- [✅ ] **Mobile F&B Menu Management**:
  - [✅ ] Access vendor menu management on mobile
  - [✅ ] Test MenuEditor modal on mobile interface
  - [✅ ] **Expected**: Mobile menu management remains functional
- [✅ ] **Mobile Ticket Configuration**:
  - [✅ ] Test ticket pricing configuration on mobile
  - [✅ ] Verify pricing tier management on small screens
  - [✅ ] **Expected**: Mobile ticket management usable

---

## Bug Tracking and Documentation

### Component-Specific Issues Tracking
**Event CRUD Issues:**
- [ ] **Event-001**: [Description] - [Severity: Critical/High/Medium/Low] - Route: `/admin-dashboard/events`
- [ ] **Event-002**: [Description] - [Severity: Critical/High/Medium/Low] - Component: Event Creation Form
- [ ] **Event-003**: [Description] - [Severity: Critical/High/Medium/Low] - Feature: Event Editing/Update

**F&B Menu Integration Issues:**
- [ ] **F&B-001**: [Description] - [Severity: Critical/High/Medium/Low] - Route: `/vendor-dashboard/[vendorId]/menu`
- [ ] **F&B-002**: [Description] - [Severity: Critical/High/Medium/Low] - Component: MenuEditor
- [ ] **F&B-003**: [Description] - [Severity: Critical/High/Medium/Low] - Feature: Menu Item CRUD

**Ticket Management Issues:**
- [ ] **Ticket-001**: [Description] - [Severity: Critical/High/Medium/Low] - Feature: Pricing Tiers
- [ ] **Ticket-002**: [Description] - [Severity: Critical/High/Medium/Low] - Component: Event Info Edit Mode
- [ ] **Ticket-003**: [Description] - [Severity: Critical/High/Medium/Low] - Integration: Payment Processing

**Integration Issues:**
- [ ] **Integration-001**: [Description] - Cross-component data synchronization
- [ ] **Integration-002**: [Description] - Event-vendor assignment workflow
- [ ] **Integration-003**: [Description] - Ticket-event association management

### Test Environment Details
- [ ] **Development Server**: `http://localhost:5173` (Vite dev server)
- [ ] **Preview Server**: `http://localhost:4173` (Playwright E2E testing)
- [ ] **Browser Versions**: 
  - [ ] Chrome: 
  - [ ] Firefox: 
  - [ ] Edge: 
- [ ] **Operating System**: 
- [ ] **Screen Resolution**: 
- [ ] **Test Date**: 
- [ ] **Tester Name**:

### Performance Metrics
**Event Management (`/admin-dashboard/events`)**
- [ ] **Page Load Time**: Event list initial load
- [ ] **Form Response Time**: Event creation/edit form submission
- [ ] **Image Upload Speed**: Banner and media upload performance
- [ ] **Search Performance**: Event filtering and search responsiveness

**F&B Menu Management (`/vendor-dashboard/[vendorId]/menu`)**
- [ ] **Menu Load Time**: Menu items grid loading
- [ ] **MenuEditor Performance**: Modal open/close and form submission speed
- [ ] **Real-time Updates**: Menu item CRUD operation responsiveness
- [ ] **Category Filter Speed**: Menu category switching performance

**Ticket Management (Event Info Edit Mode)**
- [ ] **Pricing Configuration Speed**: Tier creation/modification responsiveness
- [ ] **Form Validation Speed**: Real-time pricing validation performance
- [ ] **Save Performance**: Ticket configuration persistence timing

### Manual Test Coverage Status
- [ ] **Manual Test Coverage**:
  - [ ] Event CRUD operations: ✅ Completed / ❌ Not Completed
  - [ ] F&B menu integration: ✅ Completed / ❌ Not Completed  
  - [ ] Ticket management: ✅ Completed / ❌ Not Completed
- [ ] **Production Environment Status**:
  - [ ] Authentication working: ✅ Yes / ❌ No
  - [ ] All routes accessible: ✅ Yes / ❌ No
  - [ ] Test data available: ✅ Yes / ❌ No

---

## Test Completion Checklist

### Core Functionality Verified

**Event CRUD Operations (`src/routes/admin-dashboard/events`)**
- [ ] ✅ Event Category Selection: Three event types (Festival, Concert, Conference)
- [ ] ✅ Event Creation: Complete workflow with category-specific forms
- [ ] ✅ Event Reading: Event listing and detail viewing with category display
- [ ] ✅ Event Updating: Edit mode with category switching and field modifications
- [ ] ✅ Event Deletion: Safe deletion with confirmation dialogs
- [ ] ✅ Event Search/Filter: Admin dashboard organization by category/status
- [ ] ✅ File Upload: Banner, layout, and media management across categories
- [ ] ✅ Event Validation: Form validation and error handling for all event types

**F&B Menu Integration (`src/routes/vendor-dashboard/[vendorId]/menu`)**
- [ ] ✅ Menu Management Interface: Vendor dashboard menu access
- [ ] ✅ MenuEditor Component: Create, edit, delete menu items
- [ ] ✅ Menu Organization: Category filtering and search functionality
- [ ] ✅ Production URLs: Standard vendor dashboard structure
- [ ] ✅ Menu Display: Item cards with variants, pricing, availability
- [ ] ✅ Real-time Updates: Immediate UI updates on menu changes
- [ ] ✅ Vendor Authentication: Proper role-based access control

**Ticket Management (EventForm Component - Info Tab)**
- [ ] ✅ Event Type Selection: Radio buttons for "Free Event" vs "Paid Event"
- [ ] ✅ Pricing Tier Configuration: Conditional interface for paid events only
- [ ] ✅ Tier Management: Add/remove pricing tiers with name and price fields
- [ ] ✅ Form Validation: Required pricing for paid events, optional for free events
- [ ] ✅ Data Integration: PricingTier array management within AppEvent interface
- [ ] ✅ EventType Logic: Conditional rendering based on selected event type

**Cross-Component Integration**
- [ ] ✅ Event-Vendor Association: VendorManager component in EventDetailView (NOT in EventForm)
- [ ] ✅ Event Details Management: EventDetailView with tabbed interface (Overview, Vendors, Vendor Registration, QR Codes)
- [ ] ✅ Event-Ticket Integration: PricingTier data within EventForm and event display
- [ ] ✅ Component Architecture: EventManager → EventForm/EventDetailView → VendorManager
- [ ] ✅ Data Consistency: Updates propagate correctly across all components

### Testing Quality Standards
- [ ] ✅ All test cases executed systematically
- [ ] ✅ Edge cases and error scenarios covered
- [ ] ✅ Documentation complete and detailed
- [ ] ✅ Issues properly categorized and reported
- [ ] ✅ Performance considerations noted
- [ ] ✅ Security aspects validated

### Handoff Requirements
- [ ] ✅ Test results documented comprehensively
- [ ] ✅ Bug reports with reproduction steps
- [ ] ✅ Screenshots/videos for complex issues (if needed)
- [ ] ✅ Recommendations for production deployment
- [ ] ✅ Testing artifacts organized and accessible

---

## Conclusion

**Manual Testing Status**: [ ] Complete / [ ] In Progress / [ ] Not Started  
**Overall Assessment**: [ ] Pass / [ ] Pass with Issues / [ ] Fail  
**Ready for Production**: [ ] Yes / [ ] No / [ ] With Fixes  

**Tester Signature**: _____________________  
**Date Completed**: _____________________  
**Review Required**: [ ] Yes / [ ] No

---

---

## Quick Reference - Test Routes

### Core Testing Routes
- **Event CRUD**: `src/routes/admin-dashboard/events` → EventManager & EventForm with 3 event categories
- **Event Categories**: Festival, Concert, Conference (EventCategory type)
- **F&B Menu Management**: `src/routes/vendor-dashboard/[vendorId]/menu` → MenuEditor component
- **Ticket Management**: EventForm component → PricingTier management within event creation/editing

### Test URLs
- **Admin Dashboard**: `http://localhost:5173/admin-dashboard/events`
- **Vendor Menu Management**: `http://localhost:5173/vendor-dashboard/[vendorId]/menu`

### Development Commands
```bash
# Development server for manual testing
npm run dev

# Build for production testing
npm run build
npm run preview
```

### Test Data Quick Reference
- **Component Structure**: 
  - EventManager.svelte → manages event CRUD operations with category filtering
  - EventForm.svelte → handles event creation/editing with 3 category tabs and PricingTier management
  - EventCategory type → 'festival' | 'concert' | 'conference'
  - MenuEditor.svelte → manages MenuItem CRUD operations
- **Required Authentication**: 
  - Admin role for EventManager access
  - Approved vendor status for MenuEditor access
- **Key Interfaces**: AppEvent, MenuItem, PricingTier, Vendor

---

**Document Version**: 2.0  
**Last Updated**: October 29, 2025  
**Coverage**: Event CRUD, F&B Menu Integration, Ticket Management  
**Next Review**: After production deployment