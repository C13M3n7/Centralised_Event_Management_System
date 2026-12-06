/**
 * Base custom error class for service operations
 * Extends Error with additional error handling capabilities
 */
export class ServiceError extends Error {
  constructor(
    message: string, 
    public code: string, // Custom error code for specific handling
    public originalError?: unknown // Original error for debugging
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

/**
 * Vendor-specific service error
 */
export class VendorServiceError extends ServiceError {
  constructor(message: string, code: string, originalError?: unknown) {
    super(message, code, originalError);
    this.name = 'VendorServiceError';
  }
}

/**
 * Menu-specific service error
 */
export class MenuServiceError extends ServiceError {
  constructor(message: string, code: string, originalError?: unknown) {
    super(message, code, originalError);
    this.name = 'MenuServiceError';
  }
}

/**
 * Image service error
 */
export class ImageServiceError extends ServiceError {
  constructor(message: string, code: string, originalError?: unknown) {
    super(message, code, originalError);
    this.name = 'ImageServiceError';
  }
}