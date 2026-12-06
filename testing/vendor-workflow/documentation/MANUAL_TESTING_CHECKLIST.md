# Vendor Workflow - Manual Testing Checklist

## Overview

**File Path:**  
`testing/vendor-workflow/documentation/MANUAL_TESTING_CHECKLIST.md`

This guide provides a comprehensive checklist for manual testing of the Vendor Workflow functionality in the Centralised Event Management System.
Each test case includes detailed step-by-step instructions and interactive checkboxes to track progress and completion throughout the testing process.

---

## Test Environment Setup

### Required Test Data
- [ ] **Firebase Auth Users**: 3 users (1 admin, 1 pending vendor, 1 approved vendor)
  - [ ] Admin User:
  - [ ] Pending Vendor:
  - [ ] Approved Vendor:
- [ ] **Vendor Applications**: 2 applications (1 pending, 1 approved)
  - [ ] Pending Application:
  - [ ] Approved Application:
- [ ] **Required Documents**: Business registration, ID verification
- [ ] **User Profiles**: Firestore documents linked to Auth UIDs

### Pre-Test Configuration
- [ ] Clear browser localStorage
- [ ] Ensure Firebase authentication is working
- [ ] Verify admin access is properly configured
- [ ] Test with different user roles

---

## Test Case 1: Vendor Registration Flow
**Route**: `/vendor-apply`  
**Objective**: Verify complete vendor registration process

### 1.1 Basic Form Validation
- [ ] Navigate to `/vendor-apply`
- [ ] Check form fields:
  - [ ] Business Name
  - [ ] Business Registration Number
  - [ ] Contact Person Name
  - [ ] Contact Email
  - [ ] Contact Phone
  - [ ] Business Category
  - [ ] Business Description
- [ ] Test required field validation:
  - [ ] Submit empty form → Show validation errors
  - [ ] Submit partial form → Show remaining required fields

### 1.2 Document Upload
- [ ] Test Business Registration upload:
  - [ ] Valid PDF file
  - [ ] Invalid file type → Show error
  - [ ] File size validation
- [ ] Test ID Verification upload:
  - [ ] Valid image files (jpg/png)
  - [ ] Invalid file type → Show error
  - [ ] File size validation

### 1.3 Form Submission
- [ ] Complete form with valid data
- [ ] Upload required documents
- [ ] Click "Submit Application"
- [ ] Verify:
  - [ ] Loading state during submission
  - [ ] Success message after submission
  - [ ] Redirect to status page

### 1.4 Database Verification
- [ ] Check Firestore "vendors" collection:
  - [ ] New vendor document created
  - [ ] Status set to "pending"
  - [ ] All form fields saved correctly
  - [ ] Document references stored in Storage
  - [ ] Timestamps added

---

## Test Case 2: Admin Vendor Approval Flow
**Route**: `/admin-verification`  
**Objective**: Test admin's ability to review and approve/reject vendors

### 2.1 Vendor List View
- [ ] Login as admin
- [ ] Navigate to `/admin-verification`
- [ ] Verify list displays:
  - [ ] Pending vendors
  - [ ] Business name and details
  - [ ] Application date
  - [ ] Status indicators

### 2.2 Vendor Detail Review
- [ ] Click on a pending vendor
- [ ] Verify displayed information:
  - [ ] All submitted form fields
  - [ ] Document preview/download
  - [ ] Application timeline
- [ ] Test document viewer:
  - [ ] Business registration opens
  - [ ] ID verification viewable

### 2.3 Approval Process
- [ ] Click "Approve Vendor"
- [ ] Verify:
  - [ ] Confirmation dialog appears
  - [ ] Status updates to "approved"
  - [ ] Vendor notified
  - [ ] Database updated
- [ ] Check vendor permissions updated

### 2.4 Rejection Process
- [ ] Click "Reject Vendor"
- [ ] Test rejection reason:
  - [ ] Empty reason → Show error
  - [ ] Valid reason → Accept
- [ ] Verify:
  - [ ] Status updates to "rejected"
  - [ ] Vendor notified with reason
  - [ ] Database updated

---

## Test Case 3: Vendor Status Tracking
**Route**: `/vendor-dashboard`  
**Objective**: Test vendor's ability to track application status

### 3.1 Status Display
- [ ] Login as pending vendor
- [ ] Check status indicators:
  - [ ] "Pending Review" status
  - [ ] Application date
  - [ ] Next steps information

### 3.2 Status Updates
- [ ] After admin approval:
  - [ ] Status changes to "Approved"
  - [ ] New vendor features unlocked
  - [ ] Email notification received
- [ ] After admin rejection:
  - [ ] Status changes to "Rejected"
  - [ ] Rejection reason displayed
  - [ ] Reapplication option available

### 3.3 Application History
- [ ] View application details:
  - [ ] Submitted information readable
  - [ ] Documents accessible
  - [ ] Timeline of status changes
- [ ] Test document downloads

---

## Test Case 4: Vendor Profile Setup
**Route**: `/vendor-profile-setup`  
**Objective**: Test approved vendor's profile setup process

### 4.1 Profile Form
- [ ] Login as approved vendor
- [ ] Navigate to profile setup
- [ ] Test form fields:
  - [ ] Business hours
  - [ ] Location details
  - [ ] Service categories
  - [ ] Profile image upload

### 4.2 Menu/Service Setup
- [ ] Add menu items/services:
  - [ ] Item name and description
  - [ ] Pricing information
  - [ ] Category assignment
  - [ ] Image uploads
- [ ] Test validation rules

### 4.3 Profile Publication
- [ ] Save profile changes
- [ ] Verify:
  - [ ] Data saved to database
  - [ ] Public profile updated
  - [ ] Search indexing updated

---

## Test Case 5: Error Handling & Edge Cases
**Objective**: Verify system handles errors gracefully

### 5.1 Form Validation
- [ ] Test special characters
- [ ] Test field length limits
- [ ] Test file upload limits
- [ ] Verify error messages

### 5.2 Connection Issues
- [ ] Test offline submission
- [ ] Test upload interruption
- [ ] Verify data recovery

### 5.3 Security Checks
- [ ] Test unauthorized access
- [ ] Verify role permissions
- [ ] Check data privacy

---

## Testing Completion Summary

### Test Results Overview
- [ ] **Test Case 1**: Vendor Registration Flow
- [ ] **Test Case 2**: Admin Vendor Approval Flow
- [ ] **Test Case 3**: Vendor Status Tracking
- [ ] **Test Case 4**: Vendor Profile Setup
- [ ] **Test Case 5**: Error Handling & Edge Cases

### Critical Bugs Found and Fixed
*Document any bugs found during testing here*

### Success Criteria Verification
- [ ] Vendor registration complete and accurate
- [ ] Admin approval process functioning
- [ ] Status updates working correctly
- [ ] Profile setup successful
- [ ] Error handling effective

---

## Notes and Observations
*Use this space to record any additional findings, edge cases, or improvements identified during testing*

---

**Testing Completed By**: [Your Name]  
**Date**: [Testing Date]  
**Environment**: [Development/Staging/Production]  
**Browser**: [Chrome/Firefox/Safari]  
**Device**: [Desktop/Mobile]
