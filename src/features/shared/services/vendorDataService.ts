/**
 * Vendor Data Management Service
 * 
 * Provides standardized vendor data handling across the application
 * Ensures consistent field mapping and data validation
 */

import { doc, getDoc } from 'firebase/firestore';
import { db } from '$lib/firebase';

export interface StandardizedVendorData {
  businessName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  phone: string; // Backward compatibility
  businessType?: string;
  description?: string;
  website?: string;
}

export class VendorDataService {
  
  /**
   * Gets standardized vendor data from multiple sources
   * Priority: vendors collection → users collection → fallback defaults
   */
  async getStandardizedVendorData(userId: string): Promise<StandardizedVendorData> {
    let vendorData: any = null;
    let userData: any = null;
    
    try {
      // Try vendors collection first
      const vendorDoc = await getDoc(doc(db, 'vendors', userId));
      if (vendorDoc.exists()) {
        vendorData = vendorDoc.data();
        console.log('📊 Found vendor data in vendors collection');
      }
    } catch (error) {
      console.warn('Could not fetch from vendors collection:', error);
    }
    
    try {
      // Get user profile data
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        userData = userDoc.data();
        console.log('📊 Found user profile data');
      }
    } catch (error) {
      console.warn('Could not fetch user profile data:', error);
    }
    
    // Standardize field mapping with priority order
    return {
      businessName: vendorData?.businessName || userData?.businessName || '',
      contactName: vendorData?.contactName || userData?.contactName || '',
      contactEmail: vendorData?.contactEmail || userData?.email || '',
      contactPhone: vendorData?.contactPhone || vendorData?.phone || userData?.phone || '',
      phone: vendorData?.phone || userData?.phone || '', // Backward compatibility
      businessType: vendorData?.businessType || 'Not specified',
      description: vendorData?.description || '',
      website: vendorData?.website || ''
    };
  }
  
  /**
   * Creates auto-fill data for forms from existing vendor/user data
   */
  async getAutoFillData(userId: string) {
    const standardData = await this.getStandardizedVendorData(userId);
    
    // Build auto-fill data object, only including fields that have actual values
    const autoFillData: Record<string, any> = {};
    
    // Primary data fields - only add if they exist and are not empty
    if (standardData.businessName?.trim()) {
      autoFillData.businessName = standardData.businessName;
      autoFillData.brandName = standardData.businessName;
      autoFillData.companyName = standardData.businessName;
    }
    
    if (standardData.contactName?.trim()) {
      autoFillData.contactName = standardData.contactName;
      autoFillData.contactPerson = standardData.contactName;
      autoFillData.fullName = standardData.contactName;
    }
    
    if (standardData.contactEmail?.trim()) {
      autoFillData.contactEmail = standardData.contactEmail;
      autoFillData.email = standardData.contactEmail;
      autoFillData.businessEmail = standardData.contactEmail;
    }
    
    // Only add phone fields if phone data actually exists
    if (standardData.contactPhone?.trim()) {
      autoFillData.contactPhone = standardData.contactPhone;
      autoFillData.phone = standardData.contactPhone;
      autoFillData.phoneNumber = standardData.contactPhone;
      autoFillData.mobileNumber = standardData.contactPhone;
      autoFillData.mobile = standardData.contactPhone;
    }
    
    // Business details - only if they exist
    if (standardData.businessType?.trim() && standardData.businessType !== 'Not specified') {
      autoFillData.businessType = standardData.businessType;
    }
    
    if (standardData.description?.trim()) {
      autoFillData.description = standardData.description;
    }
    
    if (standardData.website?.trim()) {
      autoFillData.website = standardData.website;
    }
    
    // For vendor applications (nested structure for backward compatibility)
    // Only include fields that have values
    const vendorDataNested: Record<string, any> = {};
    if (standardData.businessName?.trim()) vendorDataNested.businessName = standardData.businessName;
    if (standardData.contactName?.trim()) vendorDataNested.contactName = standardData.contactName;
    if (standardData.contactEmail?.trim()) vendorDataNested.email = standardData.contactEmail;
    if (standardData.contactPhone?.trim()) vendorDataNested.phone = standardData.contactPhone;
    if (standardData.businessType?.trim() && standardData.businessType !== 'Not specified') vendorDataNested.businessType = standardData.businessType;
    if (standardData.description?.trim()) vendorDataNested.description = standardData.description;
    if (standardData.website?.trim()) vendorDataNested.website = standardData.website;
    
    if (Object.keys(vendorDataNested).length > 0) {
      autoFillData.vendorData = vendorDataNested;
    }
    
    return autoFillData;
  }
  
  /**
   * Validates vendor data completeness
   */
  validateVendorData(data: Partial<StandardizedVendorData>): { isValid: boolean; missingFields: string[] } {
    const requiredFields = ['businessName', 'contactName', 'contactEmail'];
    const missingFields: string[] = [];
    
    for (const field of requiredFields) {
      if (!data[field as keyof StandardizedVendorData]?.trim()) {
        missingFields.push(field);
      }
    }
    
    return {
      isValid: missingFields.length === 0,
      missingFields
    };
  }
  
  /**
   * Maps vendor data to standardized format for storage
   */
  normalizeVendorDataForStorage(rawData: any): StandardizedVendorData {
    return {
      businessName: rawData.businessName?.trim() || '',
      contactName: rawData.contactName?.trim() || rawData.contactPerson?.trim() || '',
      contactEmail: rawData.email?.trim() || rawData.contactEmail?.trim() || '',
      contactPhone: rawData.phone?.trim() || rawData.contactPhone?.trim() || '',
      phone: rawData.phone?.trim() || rawData.contactPhone?.trim() || '',
      businessType: rawData.businessType || 'Not specified',
      description: rawData.description || '',
      website: rawData.website || ''
    };
  }
}

export const vendorDataService = new VendorDataService();