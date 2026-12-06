export interface VendorRegistration {
    businessName: string;
    registrationNumber: string;
    contactPerson: string;
    email: string;
    phone: string;
    businessCategory: string;
    description: string;
    documents: {
        registration: string;
        identification: string;
    };
    status?: 'pending' | 'approved' | 'rejected';
}