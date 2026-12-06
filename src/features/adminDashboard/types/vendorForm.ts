// src\features\adminDashboard\types\vendorForm.ts
export type FormFieldType = 
  | 'text' 
  | 'email' 
  | 'tel' 
  | 'select' 
  | 'textarea' 
  | 'checkbox' 
  | 'file' 
  | 'number' 
  | 'date'
  | 'radio' 
  | 'scale' 
  | 'section';

export interface FormField {
  id: string;
  type: FormFieldType;
  label: string;
  required: boolean;
  position: number;
  placeholder?: string;
  options?: string[];
  description?: string;
  draggable?: boolean;
  configurable?: boolean;
  previewComponent?: string;
  validation?: {
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    min?: number;
    max?: number;
  };
  style?: {
    width?: string;
    columns?: number;
  };
}

export interface Section {
  id: string;
  title: string;
  description?: string;
  fields: FormField[];
  position: number;
}

export interface BoothPackage {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  size: string;
  limitations: string;
  details: string;
  disclaimer: string;
  availableSlots: number;
}

export interface VendorRegistrationForm {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  schema: any; // SurveyJS JSON schema
  isActive: boolean;
  availableFrom?: Date; // When the form becomes available to vendors
  registrationClosesAt?: Date; // Auto-calculated based on event schedule
  manualCloseDate?: Date; // Optional manual override
  autoCloseEnabled?: boolean; // Whether auto-close is enabled (default: true)
  settings: {
    showProgressBar: boolean;
    showQuestionNumbers: boolean;
    requiredText: string;
    completedHtml: string;
  };
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  
  // Legacy fields for backward compatibility
  disclaimer?: string;
  eventDetails?: {
    name: string;
    dates: string;
    time: string;
    venue: string;
    theme: string;
  };
  categoriesAccepted?: string[];
  totalBooths?: number;
  boothPackages?: BoothPackage[];
  rentalPrices?: Array<{
    item: string;
    price: number;
    description: string;
  }>;
  termsConditions?: string[];
  paymentInfo?: string;
  formDueDate?: string;
  paymentDueDate?: string;
  contactInfo?: string;
  sections?: Section[];
  fields?: FormField[];
}

export interface EmailStatus {
  sent: boolean;
  emailId?: string;
  timestamp?: string;
  error?: string;
}

export interface VendorApplication {
  id: string;
  formId: string;
  eventId: string;
  vendorData: Record<string, any>;
  vendorId?: string; // For existing vendors applying to new events
  userId: string; // User ID who submitted the application
  submittedBy?: string; // Additional tracking field (same as userId)
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  submittedAt: Date;
  reviewedAt?: Date;
  reviewedBy?: string;
  notes?: string;
  rejectionReason?: string; // Reason for rejection
  suspendedAt?: Date; // When the vendor was suspended
  suspensionReason?: string; // Reason for suspension
  reinstatedAt?: Date; // When the vendor was reinstated
  reinstatedBy?: string; // Who reinstated the vendor
  reinstatementApplicationId?: string; // Which application triggered the reinstatement
  emailStatus?: {
    approval?: EmailStatus;
    rejection?: EmailStatus;
    suspension?: EmailStatus;
  };
}


// src/features/adminDashboard/types/vendorForm.ts
export interface SurveyForm {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  schema: any; // SurveyJS JSON schema
  isActive: boolean;
  settings: {
    showProgressBar: boolean;
    showQuestionNumbers: boolean;
    requiredText: string;
    completedHtml: string;
  };
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  
  // Legacy fields for backward compatibility
  disclaimer?: string;
  eventDetails?: {
    name: string;
    dates: string;
    time: string;
    venue: string;
    theme: string;
  };
  categoriesAccepted?: string[];
  totalBooths?: number;
  boothPackages?: BoothPackage[];
  rentalPrices?: Array<{
    item: string;
    price: number;
    description: string;
  }>;
  termsConditions?: string[];
  paymentInfo?: string;
  formDueDate?: string;
  paymentDueDate?: string;
  contactInfo?: string;
  sections?: Section[];
  fields?: FormField[]; // Legacy field for migration purposes
  defaultSectionId?: string;
}

export interface FormSubmission {
  id: string;
  formId: string;
  eventId: string;
  vendorData: Record<string, any>;
  vendorId?: string; // For existing vendors applying to new events
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: Date;
  reviewedAt?: Date;
  reviewedBy?: string;
  notes?: string;
}


// src/features/adminDashboard/types/vendorForm.ts
export interface SurveyForm {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  schema: any; // SurveyJS JSON schema
  isActive: boolean;
  settings: {
    showProgressBar: boolean;
    showQuestionNumbers: boolean;
    requiredText: string;
    completedHtml: string;
  };
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface FormSubmission {
  id: string;
  formId: string;
  eventId: string;
  vendorData: Record<string, any>;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: Date;
  reviewedAt?: Date;
  reviewedBy?: string;
  notes?: string;
}