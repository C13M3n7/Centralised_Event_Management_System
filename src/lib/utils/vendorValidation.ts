// src/lib/utils/vendorValidation.ts

/**
 * Vendor Profile Validation Utility
 * Validates vendor profile fields for special characters and length limits
 */

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

export interface FieldLimits {
  min: number;
  max: number;
}

// Field length limits
export const FIELD_LIMITS = {
  businessName: { min: 2, max: 100 },
  contactName: { min: 2, max: 100 },
  email: { min: 5, max: 255 },
  phone: { min: 8, max: 20 },
  description: { min: 10, max: 1000 },
  address: { min: 10, max: 500 },
  website: { min: 10, max: 255 },
  socialMedia: { min: 5, max: 255 },
  categoryName: { min: 2, max: 50 },
  featureName: { min: 2, max: 100 }
} as const;

/**
 * Validates business name
 * - Must be 2-100 characters
 * - Allows all characters (no restrictions on special characters)
 */
export function validateBusinessName(name: string): ValidationResult {
  const trimmed = name.trim();
  
  if (!trimmed) {
    return { isValid: false, error: 'Business name is required' };
  }
  
  if (trimmed.length < FIELD_LIMITS.businessName.min) {
    return { 
      isValid: false, 
      error: `Business name must be at least ${FIELD_LIMITS.businessName.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.businessName.max) {
    return { 
      isValid: false, 
      error: `Business name must not exceed ${FIELD_LIMITS.businessName.max} characters` 
    };
  }
  
  // No character restrictions - allow all special characters, emojis, unicode, etc.
  // Only validate length and that it's not empty
  
  return { isValid: true };
}

/**
 * Validates contact name
 * - Must be 2-100 characters
 * - Allows: letters, spaces, hyphens, apostrophes, periods
 * - No numbers or excessive special characters
 */
export function validateContactName(name: string): ValidationResult {
  const trimmed = name.trim();
  
  if (!trimmed) {
    return { isValid: false, error: 'Contact name is required' };
  }
  
  if (trimmed.length < FIELD_LIMITS.contactName.min) {
    return { 
      isValid: false, 
      error: `Contact name must be at least ${FIELD_LIMITS.contactName.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.contactName.max) {
    return { 
      isValid: false, 
      error: `Contact name must not exceed ${FIELD_LIMITS.contactName.max} characters` 
    };
  }
  
  // Allow: letters (any language), spaces, hyphens, apostrophes, periods
  // Disallow: numbers, emojis, other special characters
  const validPattern = /^[\p{L}\s\-'.]+$/u;
  if (!validPattern.test(trimmed)) {
    return { 
      isValid: false, 
      error: 'Contact name contains invalid characters. Only letters, spaces, hyphens, apostrophes, and periods are allowed' 
    };
  }
  
  // Check for excessive repeated characters
  if (/(.)\1{3,}/.test(trimmed)) {
    return { 
      isValid: false, 
      error: 'Contact name contains too many repeated characters' 
    };
  }
  
  return { isValid: true };
}

/**
 * Validates email address
 * - Must be 5-255 characters
 * - Must be valid email format
 * - Must end with approved domains (Malaysian common domains)
 */
export function validateEmail(email: string): ValidationResult {
  const trimmed = email.trim();
  
  if (!trimmed) {
    return { isValid: false, error: 'Email is required' };
  }
  
  if (trimmed.length < FIELD_LIMITS.email.min) {
    return { 
      isValid: false, 
      error: `Email must be at least ${FIELD_LIMITS.email.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.email.max) {
    return { 
      isValid: false, 
      error: `Email must not exceed ${FIELD_LIMITS.email.max} characters` 
    };
  }
  
  // Standard email validation
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(trimmed)) {
    return { 
      isValid: false, 
      error: 'Please enter a valid email address' 
    };
  }
  
  // Validate approved domains (Malaysian common domains)
  const approvedDomains = [
    '@gmail.com',
    '@yahoo.com',
    '@outlook.com',
    '@hotmail.com',
    '@icloud.com',
    '.com.my', // Matches any .com.my domain like @company.com.my
    '@gov.my',
    '@edu.my'
  ];
  
  const hasApprovedDomain = approvedDomains.some(domain => {
    if (domain.startsWith('@')) {
      // Exact domain match (e.g., @gmail.com)
      return trimmed.toLowerCase().endsWith(domain.toLowerCase());
    } else {
      // Pattern match (e.g., .com.my)
      return trimmed.toLowerCase().includes(domain.toLowerCase());
    }
  });
  
  if (!hasApprovedDomain) {
    return {
      isValid: false,
      error: 'Email must use an approved domain (@gmail.com, @yahoo.com, @outlook.com, @hotmail.com, @icloud.com, @companyname.com.my, @gov.my, @edu.my)'
    };
  }
  
  return { isValid: true };
}

/**
 * Validates phone number
 * - Must be 8-20 characters
 * - Allows: digits, spaces, hyphens, plus sign, parentheses
 */
export function validatePhone(phone: string): ValidationResult {
  const trimmed = phone.trim();
  
  if (!trimmed) {
    return { isValid: true }; // Phone is optional in most cases
  }
  
  if (trimmed.length < FIELD_LIMITS.phone.min) {
    return { 
      isValid: false, 
      error: `Phone number must be at least ${FIELD_LIMITS.phone.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.phone.max) {
    return { 
      isValid: false, 
      error: `Phone number must not exceed ${FIELD_LIMITS.phone.max} characters` 
    };
  }
  
  // Allow: digits, spaces, hyphens, plus, parentheses
  const validPattern = /^[\d\s\-+()]+$/;
  if (!validPattern.test(trimmed)) {
    return { 
      isValid: false, 
      error: 'Phone number contains invalid characters. Only digits, spaces, hyphens, plus sign, and parentheses are allowed' 
    };
  }
  
  // Must contain at least 8 digits
  const digitCount = (trimmed.match(/\d/g) || []).length;
  if (digitCount < 8) {
    return { 
      isValid: false, 
      error: 'Phone number must contain at least 8 digits' 
    };
  }
  
  return { isValid: true };
}

/**
 * Validates business description
 * - Must be 10-1000 characters
 * - Allows most characters but checks for spam patterns
 */
export function validateDescription(description: string): ValidationResult {
  const trimmed = description.trim();
  
  if (!trimmed) {
    return { isValid: true }; // Description is optional
  }
  
  if (trimmed.length < FIELD_LIMITS.description.min) {
    return { 
      isValid: false, 
      error: `Description must be at least ${FIELD_LIMITS.description.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.description.max) {
    return { 
      isValid: false, 
      error: `Description must not exceed ${FIELD_LIMITS.description.max} characters` 
    };
  }
  
  // Check for excessive repeated characters
  if (/(.)\1{10,}/.test(trimmed)) {
    return { 
      isValid: false, 
      error: 'Description contains too many repeated characters' 
    };
  }
  
  return { isValid: true };
}

/**
 * Validates website URL
 * - Must be 10-255 characters
 * - Must be valid URL format
 */
export function validateWebsite(url: string): ValidationResult {
  const trimmed = url.trim();
  
  if (!trimmed) {
    return { isValid: true }; // Website is optional
  }
  
  if (trimmed.length < FIELD_LIMITS.website.min) {
    return { 
      isValid: false, 
      error: `Website URL must be at least ${FIELD_LIMITS.website.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.website.max) {
    return { 
      isValid: false, 
      error: `Website URL must not exceed ${FIELD_LIMITS.website.max} characters` 
    };
  }
  
  // Basic URL validation
  try {
    new URL(trimmed);
    return { isValid: true };
  } catch {
    return { 
      isValid: false, 
      error: 'Please enter a valid website URL (e.g., https://example.com)' 
    };
  }
}

/**
 * Validates social media URL
 * - Must be 5-255 characters
 * - Must be valid URL format
 */
export function validateSocialMediaUrl(url: string): ValidationResult {
  const trimmed = url.trim();
  
  if (!trimmed) {
    return { isValid: true }; // Social media is optional
  }
  
  if (trimmed.length < FIELD_LIMITS.socialMedia.min) {
    return { 
      isValid: false, 
      error: `URL must be at least ${FIELD_LIMITS.socialMedia.min} characters` 
    };
  }
  
  if (trimmed.length > FIELD_LIMITS.socialMedia.max) {
    return { 
      isValid: false, 
      error: `URL must not exceed ${FIELD_LIMITS.socialMedia.max} characters` 
    };
  }
  
  // Basic URL validation
  try {
    new URL(trimmed);
    return { isValid: true };
  } catch {
    return { 
      isValid: false, 
      error: 'Please enter a valid URL (e.g., https://facebook.com/yourpage)' 
    };
  }
}

/**
 * Validates feature/category name
 * - Must be 2-50 characters for categories, 2-100 for features
 * - Allows: letters, numbers, spaces, hyphens, ampersands
 */
export function validateFeatureOrCategory(name: string, type: 'feature' | 'category'): ValidationResult {
  const trimmed = name.trim();
  const limits = type === 'category' ? FIELD_LIMITS.categoryName : FIELD_LIMITS.featureName;
  
  if (!trimmed) {
    return { isValid: false, error: `${type === 'category' ? 'Category' : 'Feature'} name cannot be empty` };
  }
  
  if (trimmed.length < limits.min) {
    return { 
      isValid: false, 
      error: `${type === 'category' ? 'Category' : 'Feature'} name must be at least ${limits.min} characters` 
    };
  }
  
  if (trimmed.length > limits.max) {
    return { 
      isValid: false, 
      error: `${type === 'category' ? 'Category' : 'Feature'} name must not exceed ${limits.max} characters` 
    };
  }
  
  // Allow: letters (any language), numbers, spaces, hyphens, ampersands
  const validPattern = /^[\p{L}\p{N}\s\-&]+$/u;
  if (!validPattern.test(trimmed)) {
    return { 
      isValid: false, 
      error: `${type === 'category' ? 'Category' : 'Feature'} name contains invalid characters. Only letters, numbers, spaces, hyphens, and ampersands are allowed` 
    };
  }
  
  return { isValid: true };
}

/**
 * Validates an array of features or categories
 */
export function validateFeaturesList(items: string[], type: 'feature' | 'category'): ValidationResult {
  for (const item of items) {
    const result = validateFeatureOrCategory(item, type);
    if (!result.isValid) {
      return result;
    }
  }
  return { isValid: true };
}
