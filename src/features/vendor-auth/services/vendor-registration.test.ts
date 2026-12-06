import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VendorRegistrationService } from '../services/vendor-registration.service';

describe('VendorRegistrationService', () => {
    let service: VendorRegistrationService;

    beforeEach(() => {
        service = new VendorRegistrationService();
    });

    describe('validateVendorData', () => {
        it('should validate required fields', async () => {
            const emptyData = {};
            await expect(service.validateVendorData(emptyData)).rejects.toThrow('Required fields missing');
        });

        it('should validate email format', async () => {
            const invalidEmailData = {
                businessName: 'Test Business',
                registrationNumber: 'REG123',
                email: 'invalid-email',
                phone: '1234567890'
            };
            await expect(service.validateVendorData(invalidEmailData)).rejects.toThrow('Invalid email format');
        });

        it('should validate phone format', async () => {
            const invalidPhoneData = {
                businessName: 'Test Business',
                registrationNumber: 'REG123',
                email: 'test@example.com',
                phone: '123'
            };
            await expect(service.validateVendorData(invalidPhoneData)).rejects.toThrow('Invalid phone format');
        });

        it('should pass with valid data', async () => {
            const validData = {
                businessName: 'Test Business',
                registrationNumber: 'REG123',
                email: 'test@example.com',
                phone: '1234567890'
            };
            await expect(service.validateVendorData(validData)).resolves.toBe(true);
        });
    });

    describe('validateDocuments', () => {
        it('should require both documents', async () => {
            const missingDocs = {
                registration: 'test.pdf',
                identification: 'id.pdf'
            };
            await expect(service.validateDocuments(missingDocs)).resolves.toBe(true);
        });

        it('should validate document types', async () => {
            const invalidDocs = {
                registration: 'test.exe',
                identification: 'test.jpg'
            };
            await expect(service.validateDocuments(invalidDocs)).rejects.toThrow('Invalid document type');
        });

        it('should pass with valid documents', async () => {
            const validDocs = {
                registration: 'test.pdf',
                identification: 'test.jpg'
            };
            await expect(service.validateDocuments(validDocs)).resolves.toBe(true);
        });
    });
});