# Event Management Testing Suite

**Focus Area**: Event Management  
**Testing Lead**: Clement  
**Branch**: testing/Clement-event-management  

## Overview

This directory contains comprehensive testing for the **Event Management** functionality in the Centralised Event Management System. The testing focuses on:

- **Event CRUD Operations** (Create, Read, Update, Delete)
- **F&B Menu Integration** (Vendor assignment and menu management)  
- **Ticket Management** (Pricing tiers, ticket types, and availability)

## Testing Areas

### 1. Event CRUD Operations
- ✅ **Create Events**: Festival, Concert, Conference event types
- ✅ **Read Events**: Event listing, filtering, and search
- ✅ **Update Events**: Edit event details, scheduling, and content
- ✅ **Delete Events**: Event removal and cleanup

### 2. F&B Menu Integration  
- ✅ **Vendor Assignment**: Associate vendors with events
- ✅ **Menu Management**: Vendor menu items and variants
- ✅ **Category Management**: F&B categories and filtering

### 3. Ticket Management
- ✅ **Pricing Tiers**: Multiple ticket types and pricing
- ✅ **Ticket Types**: VIP, Regular, Early Bird configurations
- ✅ **Availability**: Stock management and sold out states

## Directory Structure

```
testing/event-management/
├── README.md                           # This file
├── automated-tests/                    # Unit and E2E test files
└── documentation/                      # Testing documentation
    ├── EVENT_MANAGEMENT_TEST_GUIDE.md  # Manual testing checklist
    ├── EVENT_MANAGEMENT_BUG_FIXES.md   # Bug tracking and fixes
    ├── AUTOMATED_TESTING_SUMMARY.md    # Automated test results
    └── EVENT_MANAGEMENT_TESTING_SUMMARY.md # Overall testing summary
```

## Quick Start

### Unit Tests
```bash
# Run event management unit tests
npm run test:unit -- --match="*event*"
npm run test:unit -- --match="*EventManager*"
npm run test:unit -- --match="*EventForm*"
```

### E2E Tests  
```bash
# Start development server
npm run dev

# Run event management E2E tests
npx playwright test tests/e2e/event-management.spec.ts
npx playwright test tests/e2e/event-management-testids.spec.ts
```

### Manual Testing
Follow the comprehensive checklist in `documentation/EVENT_MANAGEMENT_TEST_GUIDE.md`

## Test Coverage Goals

### Unit Testing (Vitest)
- [ ] EventManager component (CRUD operations)
- [ ] EventForm component (form validation and submission)  
- [ ] Event services (database operations and business logic)
- [ ] F&B vendor integration services
- [ ] Ticket pricing calculation services

### E2E Testing (Playwright)
- [ ] Admin event creation workflow
- [ ] Event editing and updating
- [ ] F&B vendor assignment
- [ ] Ticket tier management
- [ ] Event deletion and cleanup

### Manual Testing
- [ ] Complete admin dashboard workflows
- [ ] Cross-browser compatibility
- [ ] Mobile responsiveness
- [ ] Error handling and edge cases
- [ ] Performance and usability

## Integration Points

### Avoiding Test Conflicts
This testing suite focuses specifically on Event Management and avoids overlap with:
- **Auth & User Management** (Google sign-in, role switching)
- **Vendor Workflow** (vendor registration and approval)
- **Payment & Booking** (ticket purchase and cart functionality)  
- **UI/UX & Cross-browser** (general responsive design)

### Dependencies
- Firebase Firestore (events, vendors collections)
- Image upload services (event banners, layout maps)
- Form validation utilities
- Toast notification system

## Success Criteria

- ✅ All CRUD operations working correctly
- ✅ F&B vendor integration functional
- ✅ Ticket management system operational
- ✅ No breaking changes to existing functionality
- ✅ Comprehensive test coverage achieved
- ✅ Documentation complete and up-to-date

---

**Last Updated**: October 28, 2025  
**Status**: In Development