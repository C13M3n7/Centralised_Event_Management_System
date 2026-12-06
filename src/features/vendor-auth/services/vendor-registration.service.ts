import { db } from '$lib/firebase';
import { collection, addDoc, doc, updateDoc, getDoc } from 'firebase/firestore';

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
    status: 'pending' | 'approved' | 'rejected';
}

export class VendorRegistrationService {
    private readonly COLLECTION = 'vendors';

    async validateVendorData(data: Partial<VendorRegistration>): Promise<boolean> {
        if (!data.businessName || !data.registrationNumber || !data.email || !data.phone) {
            throw new Error('Required fields missing');
        }
        if (!data.email.includes('@')) {
            throw new Error('Invalid email format');
        }
        if (data.phone.length < 10) {
            throw new Error('Invalid phone format');
        }
        return true;
    }

    async validateDocuments(documents: VendorRegistration['documents']): Promise<boolean> {
        if (!documents.registration || !documents.identification) {
            throw new Error('Missing required document');
        }
        if (documents.registration.endsWith('.exe')) {
            throw new Error('Invalid document type');
        }
        return true;
    }

    async submitApplication(data: VendorRegistration): Promise<string> {
        await this.validateVendorData(data);
        await this.validateDocuments(data.documents);

        const vendorsRef = collection(db, this.COLLECTION);
        const docRef = await addDoc(vendorsRef, {
            ...data,
            status: 'pending',
            createdAt: new Date()
        });

        return docRef.id;
    }

    async getApplicationStatus(vendorId: string): Promise<string> {
        const vendorRef = doc(db, this.COLLECTION, vendorId);
        const vendorDoc = await getDoc(vendorRef);
        
        if (!vendorDoc.exists()) {
            throw new Error('Vendor not found');
        }

        return vendorDoc.data().status;
    }

    async updateStatus(vendorId: string, status: 'approved' | 'rejected', reason?: string): Promise<void> {
        const vendorRef = doc(db, this.COLLECTION, vendorId);
        await updateDoc(vendorRef, {
            status,
            ...(reason && { rejectionReason: reason }),
            updatedAt: new Date()
        });
    }
}