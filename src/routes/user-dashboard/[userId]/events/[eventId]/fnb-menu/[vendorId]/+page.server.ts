// src/routes/events/[eventId]/fnb-menu/[vendorId]/+page.server.ts
import { error } from '@sveltejs/kit';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '$lib/firebase';
import type { PageServerLoad } from './$types';
import type { MenuItem } from '$features/fnb/types/menu';

interface VendorInfo {
    id: string;
    businessName: string;
    logoUrl?: string;        // Added as optional property
    averageRating?: number;  // Added as optional property
    contactEmail: string;
    description?: string;
    createdAt?: string;
}

export const load: PageServerLoad = async ({ params }) => {
    try {
        // Get vendor info from users collection (where the complete profile data including logo is stored)
        const vendorRef = doc(db, 'users', params.vendorId);
        const vendorSnap = await getDoc(vendorRef);
        
        if (!vendorSnap.exists()) {
            throw error(404, 'Vendor not found');
        }

        // Process vendor data from users collection
        const vendorData = vendorSnap.data();
        
        // Verify this is actually a vendor for this event
        if (vendorData.role !== 'vendor') {
            throw error(404, 'User is not a vendor');
        }

        const vendorInfo: VendorInfo = {
            id: params.vendorId,
            businessName: vendorData.businessName || 'Unknown Business',
            logoUrl: vendorData.logoUrl || null,          // This should now have the logo!
            averageRating: vendorData.averageRating,      // Added this back
            contactEmail: vendorData.email || vendorData.contactEmail || 'Unknown Email',
            description: vendorData.description || '',
            createdAt: vendorData.createdAt?.toDate?.()?.toISOString() || new Date().toISOString()
        };

        // Get menu items
        const menuItemsRef = collection(db, 'events', params.eventId, 'vendors', params.vendorId, 'menuItems');
        const menuItemsSnap = await getDocs(menuItemsRef);
        
        const menuItems: MenuItem[] = menuItemsSnap.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                name: data.name,
                imageUrl: data.imageUrl,
                category: data.category,
                basePrice: data.basePrice,
                vendorId: params.vendorId,
                vendorBusinessName: vendorInfo.businessName,
                description: data.description,
                variants: data.variants?.map((v: any) => ({
                    name: v.name,
                    priceAdjustment: v.priceAdjustment
                })),
                dietaryTags: data.dietaryTags || [],
                preparationTimeMinutes: data.preparationTimeMinutes,
                isAvailable: data.isAvailable ?? true,
                averageRating: data.averageRating,
                createdAt: data.createdAt?.toDate(),
                updatedAt: data.updatedAt?.toDate()
            };
        });

        return {
            vendorInfo,
            menuItems
        };
    } catch (err) {
        console.error('Error loading menu:', err);
        throw error(500, 'Failed to load menu');
    }
};