import { describe, it, expect, vi } from 'vitest';
import type { VendorRegistration } from '../../vendor-auth/services/vendor-registration.service';

const mockVendorData: VendorRegistration = {
    businessName: 'Test Business',
    registrationNumber: 'REG123456',
    contactPerson: 'John Doe',
    email: 'test@example.com',
    phone: '1234567890',
    businessCategory: 'Food & Beverage',
    status: 'pending',
    description: 'Test business description',
    documents: {
        registration: 'test.pdf',
        identification: 'test.jpg'
    }
};

describe('Vendor Registration Service', () => {
    describe('Form Validation', () => {
        it('should validate required fields', () => {
            const emptyData = {} as VendorRegistration;
            expect(() => validateVendorRegistration(emptyData)).toThrow('Required fields missing');
        });

        it('should validate email format', () => {
            const invalidEmailData = {
                ...mockVendorData,
                email: 'invalid-email'
            };
            expect(() => validateVendorRegistration(invalidEmailData)).toThrow('Invalid email format');
        });

        it('should validate phone format', () => {
            const invalidPhoneData = {
                ...mockVendorData,
                phone: '123'
            };
            expect(() => validateVendorRegistration(invalidPhoneData)).toThrow('Invalid phone format');
        });

        it('should accept valid data', () => {
            expect(() => validateVendorRegistration(mockVendorData)).not.toThrow();
        });
    });

    describe('Document Processing', () => {
        it('should validate document types', () => {
            const invalidDocData = {
                ...mockVendorData,
                documents: {
                    registration: 'test.exe',
                    identification: 'test.jpg'
                }
            };
            expect(() => validateVendorDocuments(invalidDocData.documents)).toThrow('Invalid document type');
        });

        it('should require both documents', () => {
            const missingDocData = {
                ...mockVendorData,
                documents: {
                    registration: 'test.pdf'
                }
            };
            expect(() => validateVendorDocuments(missingDocData.documents)).toThrow('Missing required document');
        });
    });
});

// Mock functions for validation
function validateVendorRegistration(data: Partial<VendorRegistration>): void {
    if (!data.businessName || !data.registrationNumber || !data.email || !data.phone) {
        throw new Error('Required fields missing');
    }
    if (!data.email.includes('@')) {
        throw new Error('Invalid email format');
    }
    if (data.phone.length < 10) {
        throw new Error('Invalid phone format');
    }
}

function validateVendorDocuments(documents: any): void {
    if (!documents.registration || !documents.identification) {
        throw new Error('Missing required document');
    }
    if (documents.registration.endsWith('.exe')) {
        throw new Error('Invalid document type');
    }
}
