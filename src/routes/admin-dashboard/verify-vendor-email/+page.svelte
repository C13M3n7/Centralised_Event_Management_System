<!-- src/routes/admin-dashboard/verify-vendor-email/+page.svelte -->
<script lang="ts">
  import OTPVerification from '$features/authentication/components/shared/OTPVerification.svelte';
  import { vendorStore } from '$features/adminDashboard/stores/vendorStore';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { sendEmailOTP, verifyEmailOTP } from '$features/authentication/services/otpService';
  import { vendorDashboardService } from '$features/fnb/services/vendors/vendorDashboardService';
  import { registerVendor } from '$features/fnb/services/vendors/vendorImageService';

  import { doc, setDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import type { VendorRegistration } from '$features/adminDashboard/stores/vendorStore';

  let email = '';
  let otp = ['', '', '', '', '', ''];
  let error = '';
  let isLoading = false;
  let countdown = 0;
  let expirationTime = '';
  let unsubscribe: () => void;
  let vendorData: VendorRegistration | null = null;

  // Get email from vendor store
  onMount(() => {
    unsubscribe = vendorStore.subscribe(async (store) => {
      if (!store) {
        goto('/admin-dashboard/events');
        return;
      }
      vendorData = store;
      email = store.vendorData.contactEmail; // Changed from .email to .contactEmail
      
      try {
        isLoading = true;
        await sendEmailOTP(email, 'VENDOR_REGISTRATION');
        expirationTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      } catch (err) {
        error = err instanceof Error ? err.message : 'Failed to send OTP';
        console.error(err);
      } finally {
        isLoading = false;
      }
    });
    
    // Return the cleanup function directly (not async)
    return () => unsubscribe();
  });

  async function sendOTP() {
    try {
      isLoading = true;
      error = '';
      await sendEmailOTP(email, 'VENDOR_REGISTRATION');
      expirationTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Failed to send OTP. Please try again.';
      console.error(err);
    } finally {
      isLoading = false;
    }
  }


  async function verifyOTP() {
    try {
      console.log('Verifying OTP:', {
        email,
        otp: otp.join(''),
        purpose: 'VENDOR_REGISTRATION'
      });
      if (!vendorData) throw new Error('Vendor data not found');
      if (!vendorData.eventId) throw new Error('Event ID is required');

      isLoading = true;
      error = '';
      
      const otpCode = otp.join('');
      
      // Prepare the vendor data to send to the Cloud Function
      const vendorFormData = vendorData.vendorData;
      
      const verification = await verifyEmailOTP(
        email, 
        otpCode, 
        'VENDOR_REGISTRATION',
        vendorData.eventId,
        vendorFormData // Pass the complete vendor data
      );

      // For editing existing vendors
      if (vendorData.isEditing && vendorData.vendorId) {
        await vendorDashboardService.updateVendorProfile(
          vendorData.vendorId,
          verification.uid,
          vendorFormData
        );
      }

      setTimeout(() => {
        vendorStore.set(null);
        goto('/admin-dashboard/events');
      }, 2000);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Verification failed';
      console.error('Vendor verification error:', err);
    } finally {
      isLoading = false;
    }
  }

  async function resendOTP() {
    await sendOTP();
  }
</script>

<div class="min-h-screen flex items-center justify-center p-4">
  <div class="p-6 bg-white rounded-lg shadow-sm max-w-md w-full">
    <h1 class="text-xl font-bold mb-6 text-center">Vendor Registration</h1>
    <OTPVerification
      bind:otp
      bind:error
      {isLoading}
      {countdown}
      {expirationTime}
      {email}
      activeTab="email"
      on:verify={verifyOTP}
      on:resend={resendOTP}
      on:clear={() => otp = ['', '', '', '', '', '']}
    />
  </div>
</div>