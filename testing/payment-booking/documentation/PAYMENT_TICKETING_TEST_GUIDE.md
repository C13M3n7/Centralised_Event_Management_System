# Payment & Ticketing System - Manual Testing Checklist

## Overview

**File Path:**  
`testing/payment-booking/documentation/PAYMENT_TICKETING_TEST_GUIDE.md`

This guide provides a comprehensive checklist for **manual testing** of the *Centralised Event Management System* payment and ticketing functionality.  
Each test case includes detailed step-by-step instructions and interactive checkboxes to help testers **track progress and completion** throughout the testing process.

---

## Test Environment Setup

### Required Test Data
- [ ] **Firebase Auth Users**: 2 users (1 loyalty member, 1 regular)
  - [ ] Regular User: 
  - [ ] Loyalty User:
- [ ] **Events**: 1 paid event, 1 free event
  - [ ] Paid Event: 
  - [ ] Free Event:
- [ ] **F&B Vendors**: 6 vendors with menu items and variants
- [ ] **Promo Codes**: 4 types (valid, BOGO, F&B-only, expired)
  - [ ] Valid: 
  - [ ] BOGO: 
  - [ ] F&B-only: [ignore for now]
  - [ ] Expired:
- [ ] **User Profiles**: Firestore documents linked to Auth UIDs

### Pre-Test Configuration
- [ ] Clear browser localStorage
- [ ] Ensure Firebase authentication is working
- [ ] Verify event and vendor data exists
- [ ] Test with both authenticated and unauthenticated users

---

## Test Case 1: Basic Authenticated Ticket Purchase Flow
**Route**: `/user-dashboard/{userId}/ticket-payment`  
**Objective**: Verify complete ticket purchase process for authenticated users

### 1.1 Event Navigation & Selection
- [ ] Navigate to `/events` and click on "Borneo Beats Music Festival 2025"
- [ ] Verify event details display correctly (title, description, date/time)
- [ ] Check pricing tiers display: Early Bird RM50, Regular RM75, VIP RM150
- [ ] Verify event image loads properly
- [ ] Click "Buy Tickets"
- [ ] **Expected**: Redirect to `/user-dashboard/{userId}/ticket-payment?event=...&eventId=...`

**Bug Found**: Pricing tiers were not displayed (Festival type, paid)  
**Fixed**: Added logic for pricing tiers to show for other event types, not only concert

### 1.2 Ticket Selection Interface
- [ ] Verify ticket categories display with correct prices
- [ ] Test quantity controls:
  - [ ] "+" button increases quantity
  - [ ] "–" button decreases quantity (minimum 0)
  - [ ] Manual input in quantity field works
- [ ] Add tickets from multiple tiers (e.g., 2x Early Bird, 1x VIP)
- [ ] Verify subtotal calculation updates in real-time
- [ ] Test removing tickets by setting quantity to 0
- [ ] **Expected**: "Pay" button appears only when quantity > 0

**Bug Found**: Manual input in quantity didn't work  
**Fixed**: Removed readonly attribute from input field

### 1.3 Loyalty Points Section (Loyalty Members Only)
- [ ] For loyalty members: Verify points section appears with balance
- [ ] Check balance displays correctly (e.g., "150 pts (RM7.50 max)")
- [ ] If points ≥ 100: Toggle "Use points" is enabled
- [ ] If points < 100: Display "Not enough points to redeem. Minimum required: 100 points"
- [ ] Toggle "Use Points" ON and verify:
  - [ ] Discount calculation (maximum 50% of bill)
  - [ ] Total updates correctly
- [ ] Toggle "Use Points" OFF and verify:
  - [ ] Discount is removed
  - [ ] Total returns to original amount
- [ ] For non-loyalty members: Section should not appear

### 1.4 Promo Code Application
- [ ] Test valid promo "SAVE20":
  - [ ] Enter code in input field and click "Apply"
  - [ ] **Expected**: Green message "Applied SAVE20 - RM50.00"
  - [ ] Verify discount appears in order summary
  - [ ] Verify total updates correctly
- [ ] Test invalid codes:
  - [ ] "INVALID123" → **Expected**: "Invalid promo code"
  - [ ] Expired code → **Expected**: "Code has expired"
  - [ ] "FLAT10" → **Expected**: "Code not applicable"
- [ ] Test minimum spend validation:
  - [ ] Remove tickets to have subtotal below RM25
  - [ ] Apply "SAVE20" → **Expected**: "Minimum spend not met"
- [ ] Test promo removal:
  - [ ] Click "Remove" next to applied promo
  - [ ] **Expected**: Discount removed and total recalculated
- [ ] Test BOGO promo "BOGO2024":
  - [ ] Add six tickets (3x Early Bird, 2x Regular, 1x VIP)
  - [ ] Apply code
  - [ ] **Expected**: Two cheapest tickets become free (RM100 discount)
- [ ] Test quick selection buttons auto-fill and apply correctly

**Bug Found**: Made promo codes for Borneo Beats festival, but could apply to other events  
**Fixed**: Added `&eventId=${event.id}` parameter to navigation

### 1.5 Order Summary Verification
- [ ] Verify all line items appear correctly:
  - [ ] Subtotal (sum of all ticket prices × quantities)
  - [ ] Points discount (if applicable)
  - [ ] Promo discount (if applicable)
  - [ ] Total (subtotal minus discounts)
- [ ] Test edge cases with combined points and promo discounts
- [ ] Ensure all calculations are mathematically accurate

### 1.6 Payment Method Selection
- [ ] Click "Pay RM{total}" button at the bottom
- [ ] **Expected**: Payment section expands below
- [ ] Verify payment method options appear:
  - [ ] Credit/Debit Card (Billplz) with Billplz logo
  - [ ] Spay with Spay logo
- [ ] Click "Credit/Debit Card" → **Expected**: Blue border with form below
- [ ] Click "Spay" → **Expected**: Orange border with QR code section

**Bug Found**: SPAY logo not rendering  
**Fixed**: Updated image source to correct Firebase URL

### 1.7 Billplz Payment Form Testing
- [ ] Select Credit/Debit Card method
- [ ] Verify form fields auto-populate:
  - [ ] Name auto-fills from user profile (firstName + lastName)
  - [ ] Email auto-fills from Firebase Auth
  - [ ] Amount is readonly with correct total
  - [ ] Description shows "Payment for {eventName} tickets"
- [ ] Test form validation:
  - [ ] Clear name field → **Expected**: "Please fill in all fields"
  - [ ] Invalid email format → **Expected**: Browser validation error
- [ ] With valid fields, click "Pay Now"
- [ ] **Expected**: Button shows "Processing..." and redirects to Billplz

**Bug Found**: Generic description "Payment for event tickets"  
**Fixed**: Updated to use dynamic event name

### 1.8 Spay Payment Testing
- [ ] Select Spay payment method
- [ ] Verify QR code generates (200x200px)
- [ ] Check QR contains payment data: SPAY-{total}-{timestamp}
- [ ] Verify instructions display correctly
- [ ] Click "Complete Payment"
- [ ] **Expected**: Redirect to confirmation page

### 1.9 Payment Processing & Database Records
- [ ] During payment, verify loading states:
  - [ ] Processing overlay appears
  - [ ] "Processing payment..." message displays
  - [ ] UI is disabled
- [ ] Check Firestore "payments" collection for new document with:
  - [ ] User details (name, email)
  - [ ] Amount and payment details
  - [ ] Points usage data (if applicable)
  - [ ] Promo code data (if applicable)
  - [ ] Ticket details array
  - [ ] Status: "paid"
  - [ ] Timestamps
- [ ] If points used: Check "loyaltyTransactions" for redemption record
- [ ] If purchase made: Check for points earning record

### 1.10 Confirmation Page & Receipt
- [ ] After successful payment, verify redirect to confirmation page
- [ ] Page title displays "Ticket Confirmed" or similar
- [ ] QR code displays prominently and is scannable
- [ ] Verify QR code saved to Firebase Storage in ticket-qr/ folder
- [ ] Order summary includes:
  - [ ] Event name and details
  - [ ] Purchased tickets breakdown
  - [ ] Payment amount and method
  - [ ] Promo/points discounts applied
  - [ ] Loyalty points earned (if applicable)
- [ ] Email confirmation sent with QR code attachment

---

## Test Case 2: Free Event Tickets
**Route**: `/user-dashboard/{userId}/ticket-payment`  
**Objective**: Test free event reservation flow

### 2.1 Navigation
- [ ] Navigate to free event "Free Community Workshop"
- [ ] Click "Get Free Ticket"
- [ ] **Expected**: URL includes parameter `type=free`

### 2.2 Free Ticket Interface
- [ ] Verify only "General Admission - RM 0" tier appears
- [ ] Quantity defaults to 1
- [ ] No payment methods section appears
- [ ] No loyalty points or promo code sections appear

### 2.3 Direct Confirmation
- [ ] Click "Get Free Ticket"
- [ ] **Expected**: Direct redirect to confirmation page
- [ ] Payment reference starts with "FREE-"

**Bug Found**: No payment reference shown, unclear messaging

### 2.4 Confirmation Verification
- [ ] Confirmation page displays "Free ticket reserved" message
- [ ] QR code is generated and displayed
- [ ] Email sent to user for free ticket
- [ ] Payment recorded with status "free" for attendance tracking

**Bug Found**: No QR generated, no email triggered, no payment recorded  
**Fixed**: Added complete processing for free events

---

## Test Case 3: BOGO Promo Complex Testing
**Objective**: Test Buy-One-Get-One promotions with various combinations

### 3.1 Exact BOGO Groups
- [ ] Add exactly 3 tickets (2x Regular RM75, 1x Early Bird RM50)
- [ ] Apply promo code "BOGO2024"
- [ ] **Expected**: One free ticket (cheapest - Early Bird RM50)
- [ ] Verify total discount: RM50
- [ ] User pays for 2 tickets only

**Bug Found**: Adding 2 tickets showed "Applied PACK1FOR1 - RM0.00" instead of clear error  
**Fixed**: Enhanced BOGO validation with clear messaging

### 3.2 Multiple BOGO Groups
- [ ] Add 6 tickets (3x Regular RM75, 3x Early Bird RM50)
- [ ] Apply "BOGO2024"
- [ ] **Expected**: Two complete BOGO groups
- [ ] Two free tickets (both Early Bird)
- [ ] Total discount: RM100

### 3.3 Partial BOGO Groups
- [ ] Add 4 tickets (2x VIP RM150, 2x Early Bird RM50)
- [ ] Apply promotion
- [ ] **Expected**: One complete BOGO group (3 tickets) + 1 remaining
- [ ] One Early Bird ticket free
- [ ] Discount: RM50

### 3.4 Mixed Tier BOGO
- [ ] Add 3 different tier tickets (1x VIP RM150, 1x Regular RM75, 1x Early Bird RM50)
- [ ] Apply "BOGO2024"
- [ ] **Expected**: Cheapest (Early Bird) ticket becomes free
- [ ] Receipt shows clear breakdown

### 3.5 BOGO Receipt Verification
- [ ] After BOGO purchase, confirmation page shows:
  - [ ] Each ticket's original price
  - [ ] Free items breakdown
  - [ ] Clear "Buy 2 Get 1 Free" label
  - [ ] Correct final total

---

## Test Case 4: Unauthenticated User Flow
**Objective**: Verify authentication redirect and resume functionality

### 4.1 Authentication Flow
- [ ] Open incognito browser window
- [ ] Navigate to `/events/{eventId}`
- [ ] Click "Buy Tickets"
- [ ] **Expected**: Redirect to login page or show login modal
- [ ] Complete login process
- [ ] **Expected**: Return to original event page
- [ ] User data auto-populated in forms

---

## Test Case 5: Single-Vendor Cart Management with Variants
**Route**: `/events/xHEkzRSZQOXiXXWPjONq/fnb-menu` and `/user-dashboard/{userId}/cart`  
**Objective**: Test cart functionality for single-vendor mode with variant selection

### Pre-Test Setup
- [ ] Ensure vendors associated with event xHEkzRSZQOXiXXWPjONq
- [ ] Verify each vendor has menu items available
- [ ] Clear browser localStorage

### 5.1 Vendor Menu Navigation
- [ ] Navigate to `/events/xHEkzRSZQOXiXXWPjONq/fnb-menu`
- [ ] Vendor list displays correctly (6 vendors)
- [ ] Each vendor card shows:
  - [ ] Business name
  - [ ] Logo
  - [ ] Smart suggested categories (based on menu items)
- [ ] Vendors displayed: Street Churros, Mixue, Baskin Robbins, Carlsberg, KANTIN, Chubbs Vibin' Burger

**Bug Found**: No menu preview on vendor cards  
**Fixed**: Added smart suggested categories based on menu analysis

### 5.2 Add Items from Chubbs Vibin' Burger (With Variants)
- [ ] Click "Chubbs Vibin' Burger" vendor card
- [ ] **Expected**: Navigate to vendor-specific menu page
- [ ] Find item with variant options (size, toppings)
- [ ] Add item without variants:
  - [ ] Click "+" button
  - [ ] **Expected**: Item added directly, cart badge updates
- [ ] Add item with variants:
  - [ ] Click "+" button
  - [ ] **Expected**: Variant selection modal opens
  - [ ] Modal shows: item image, base price, available options
  - [ ] Select different variant combinations
  - [ ] **Expected**: Price updates dynamically
  - [ ] Each variant shows price adjustment (e.g., +RM2.00, Free)
  - [ ] Adjust quantity, total price updates
  - [ ] Click "Add to Cart"
  - [ ] **Expected**: Modal closes, item with variants added, cart badge updates

**Major Bug Fixes Done Before Test Case 5**:
- [ ] **Variant Selection Bug**: Fixed radio button logic, now proper checkbox system
- [ ] **Cart Duplicate Key Errors**: Fixed React key conflicts with unique IDs
- [ ] **Price Calculation Inconsistency**: Standardized pricing logic throughout
- [ ] **UX Improvements**: Added collapsible variant editing, descriptive payment text

### 5.3 Single-Vendor Cart Verification
- [ ] Navigate to `/user-dashboard/{userId}/cart`
- [ ] Only Chubbs Vibin' Burger section appears
- [ ] Vendor logo and name display correctly
- [ ] Items show variant details below name (e.g., "• Extra Cheese (+RM2.00)")
- [ ] Prices reflect base + variant additions correctly
- [ ] Vendor total calculated accurately

### 5.4 Cart Persistence Testing
- [ ] Refresh cart page
- [ ] **Expected**: Cart retains items, quantities, notes, variant details
- [ ] Open cart in new browser tab
- [ ] **Expected**: Same contents displayed identically

---

## Test Case 6: F&B Payment Flow
**Route**: `/user-dashboard/{userId}/fnb-payment`  
**Objective**: Test complete F&B order with payment for authenticated users

### Pre-requisites
- [ ] User logged in with cart containing items from at least one vendor
- [ ] User has loyalty member status (for loyalty testing)

### 6.1 Cart to Payment Transition
- [ ] From cart page, click "Proceed to Payment"
- [ ] **Expected**: Navigate to `/user-dashboard/{userId}/fnb-payment?vendorId={vendorId}`

### 6.2 Payment Page Layout Verification
- [ ] Header section: Back button works (returns to cart)
- [ ] Page title shows "Payment"
- [ ] Vendor Information Card displays:
  - [ ] Vendor logo (or fallback initial)
  - [ ] Vendor business name
  - [ ] Item count: "{totalQuantity} items"

### 6.3 Order Summary Display
- [ ] "Your Order" Section shows each cart item with:
  - [ ] Item image (with fallback if missing)
  - [ ] Item name and quantity
  - [ ] Variants listed (if any)
  - [ ] Individual total price: (basePrice + variants) × quantity
  - [ ] Items separated by horizontal lines
  - [ ] Empty cart message if no items

### 6.4 Loyalty Points Section (Loyalty Members Only)
- [ ] For Loyalty Members:
  - [ ] Section appears with title "Loyalty Points"
  - [ ] Shows: "{points} pts (RM{maxValue} max)"
  - [ ] Toggle Switch for "Use points":
    - [ ] Enabled if sufficient points
    - [ ] Toggle ON: Points discount applied
    - [ ] Toggle OFF: Discount removed
- [ ] For Non-Loyalty Members:
  - [ ] Section does not appear at all

### 6.5 Price Summary Calculations
- [ ] Subtotal: Sum of all item prices × quantities
- [ ] Service Fee: 5% of subtotal (verify calculation)
- [ ] Points Discount (if using points):
  - [ ] Maximum 50% of (subtotal + service fee)
  - [ ] Dynamic calculation based on admin configuration
- [ ] Total: Subtotal + Service Fee - Points Discount
- [ ] Real-time updates when points toggle changes

### 6.6 Payment Method Selection
- [ ] Credit/Debit Card (Billplz):
  - [ ] Shows Billplz logo
  - [ ] Red border when selected
  - [ ] Red-50 background when selected
- [ ] Spay:
  - [ ] Shows Spay logo
  - [ ] Orange border when selected
  - [ ] Orange-50 background when selected
- [ ] Cash:
  - [ ] Shows cash icon
  - [ ] Green border when selected
  - [ ] Green-50 background when selected

### 6.7 Payment Form Testing - Billplz
- [ ] Select "Credit/Debit Card" payment method
- [ ] Form Auto-population:
  - [ ] Name: Auto-fills from user profile (firstName + lastName)
  - [ ] Email: Auto-fills from Firebase authentication
  - [ ] Amount: Shows correct total (readonly)
  - [ ] Description: "Payment for {itemCount} items" (readonly)
- [ ] Form Validation:
  - [ ] Submit with empty name → Error message
  - [ ] Submit with invalid email → Browser validation
  - [ ] Submit with all fields filled → Processing state

### 6.8 Payment Form Testing - Spay
- [ ] Select "Spay" payment method
- [ ] QR Code Section:
  - [ ] QR code generates with payment data
  - [ ] QR code displays at 200x200px size
  - [ ] Instructions show: "Scan this QR code to complete your payment of RM{total}"
  - [ ] Step-by-step guide (1. Open Spay app, 2. Scan QR, 3. Confirm)

### 6.9 Payment Form Testing - Cash
- [ ] Select "Cash" payment method
- [ ] Form Fields:
  - [ ] Name and email auto-fill same as Billplz
  - [ ] Amount and description readonly with correct values
- [ ] Form Validation: Same validation as Billplz

### 6.10 Payment Processing - Billplz
- [ ] Complete Billplz form and click "Pay"
- [ ] Database Record Creation in Firestore fnbpayment collection:
  - [ ] User details, amount, status: 'paid'
  - [ ] Vendor information (vendorId, vendorName)
  - [ ] Items array with correct details
  - [ ] Points usage data (if applicable)
  - [ ] Timestamps (createdAt, paidAt)
- [ ] Billplz Integration:
  - [ ] Redirect to Billplz checkout page
  - [ ] Billplz shows correct amount and description
  - [ ] Complete test payment
  - [ ] **Expected**: Redirect back to confirmation page

### 6.11 Payment Processing - Cash/Spay
- [ ] Click payment button for Cash or Spay
- [ ] Processing State:
  - [ ] Loading spinner appears
  - [ ] Button shows "Processing..." with spinner
  - [ ] UI disabled during processing
- [ ] Database Record Creation:
  - [ ] Same fields as Billplz
  - [ ] Status: 'pending' for Cash, 'paid' for Spay
- [ ] Cart Clearing:
  - [ ] Cart store cleared after successful payment
  - [ ] localStorage updated
- [ ] **Expected**: Navigate to confirmation page

### 6.12 Table Integration Testing (if applicable)
- [ ] QR Code Table Scan:
  - [ ] Navigate to `/fnb-payment?tableCode=T001`
  - [ ] **Expected**: Table information displays
  - [ ] Shows "Table Information" section with "Table 1" or "Code: T001"
- [ ] Event Association:
  - [ ] Verify eventId captured from table data
  - [ ] Check payment record includes tableId, tableCode, eventId

---

## Testing Completion Summary

### Test Results Overview
- [ ] **Test Case 1**: Basic Authenticated Ticket Purchase Flow
- [ ] **Test Case 2**: Free Event Tickets
- [ ] **Test Case 3**: BOGO Promo Complex Testing
- [ ] **Test Case 4**: Unauthenticated User Flow
- [ ] **Test Case 5**: Single-Vendor Cart Management with Variants
- [ ] **Test Case 6**: F&B Payment Flow

### Critical Bugs Found and Fixed
- [ ] Event-specific promo code validation
- [ ] Pricing tiers display for festival events
- [ ] Manual quantity input functionality
- [ ] SPAY logo rendering
- [ ] Generic payment descriptions
- [ ] Free event payment processing
- [ ] Variant selection logic
- [ ] Cart duplicate key errors
- [ ] Price calculation consistency
- [ ] BOGO error messaging
- [ ] Vendor category detection

### Success Criteria Verification
- [ ] No payment processing failures
- [ ] Accurate price calculations throughout
- [ ] Proper authentication handling
- [ ] Database consistency maintained
- [ ] Email notifications sent correctly
- [ ] QR codes generated for attendance tracking
- [ ] All user flows complete successfully

---

## Notes and Observations
*Use this space to record any additional findings, edge cases, or improvements identified during testing*

---

**Testing Completed By**: [Your Name]  
**Date**: [Testing Date]  
**Environment**: [Development/Staging/Production]  
**Browser**: [Chrome/Firefox/Safari]  
**Device**: [Desktop/Mobile]