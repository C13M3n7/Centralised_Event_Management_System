// Type definitions for testing
declare global {
  interface Window {
    TEST_USER_ROLE?: string;
    TEST_USER_EMAIL?: string;
    TEST_IS_ADMIN?: boolean;
    TEST_IS_VENDOR?: boolean;
    TEST_VENDOR_ID?: string;
  }
}

export {};