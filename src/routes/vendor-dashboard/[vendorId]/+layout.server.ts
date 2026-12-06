import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { db } from '$lib/firebase/server';
import type { AppUser } from '$lib/types';
import { serializeFirestoreData } from '$lib/firebase/serialization';

export const load: LayoutServerLoad = async ({ locals, params, url }) => {
  const session = await locals.getSession();

  if (!session?.user) {
    throw redirect(303, '/auth/login');
  }

  const user = session.user as AppUser & { vendorId?: string };

  try {
    console.log('DEBUG: Starting vendor verification for vendorId:', params.vendorId);
    console.log('DEBUG: User info:', { uid: user.uid, role: user.role });
    
    // Simplified approach: if user has vendor role and vendorId matches their uid
    if (user.role === 'vendor' && params.vendorId === user.uid) {
      console.log('DEBUG: SIMPLIFIED VENDOR VERIFICATION - User is vendor with matching UID');
      
      try {
        // Try to get vendor info from top-level vendors collection
        const vendorDoc = await db.collection('vendors').doc(params.vendorId).get();
        
        if (vendorDoc.exists) {
          const vendorInfo = vendorDoc.data();
          console.log('DEBUG: Found vendor in unified collection:', vendorInfo);
          
          // Try to get additional data from users collection for more complete profile
          let userProfileData = null;
          try {
            const userDoc = await db.collection('users').doc(params.vendorId).get();
            if (userDoc.exists) {
              userProfileData = userDoc.data();
              console.log('DEBUG: Found user profile data to supplement vendor info:', userProfileData);
            }
          } catch (error) {
            console.warn('DEBUG: Could not fetch user profile data:', error);
          }
          
          // Determine the eventId - check URL parameter first, then fallback to first approved event
          const eventIdFromUrl = url.searchParams.get('eventId');
          const approvedEvents = vendorInfo?.approvedEvents || [];
          
          let eventId = null;
          if (eventIdFromUrl && approvedEvents.includes(eventIdFromUrl)) {
            // Use URL parameter if it's valid (vendor is approved for this event)
            eventId = eventIdFromUrl;
            console.log('DEBUG: Using eventId from URL parameter:', eventId);
          } else {
            // Fallback to first approved event
            eventId = approvedEvents[0] || null;
            console.log('DEBUG: Using default eventId from approvedEvents:', eventId, 'Total approved events:', approvedEvents.length);
          }
          
          const vendorData = serializeFirestoreData({
            id: params.vendorId,
            vendorId: params.vendorId,
            userId: params.vendorId,
            // Use vendor data first, fallback to user profile, then default
            businessName: vendorInfo?.businessName || userProfileData?.businessName || 'Unknown Business',
            contactName: vendorInfo?.contactName || userProfileData?.contactName || 'Unknown Contact',
            contactEmail: vendorInfo?.contactEmail || userProfileData?.email || 'Unknown Email',
            contactPhone: vendorInfo?.contactPhone || vendorInfo?.phone || userProfileData?.phone || '',
            phone: vendorInfo?.phone || userProfileData?.phone || '',
            businessType: vendorInfo?.businessType || 'Not specified',
            description: vendorInfo?.description || '',
            website: vendorInfo?.website || '',
            logoUrl: vendorInfo?.logoUrl || userProfileData?.logoUrl || userProfileData?.profilePicture || '',
            documentUrls: vendorInfo?.documentUrls || [],
            socialLinks: vendorInfo?.socialLinks || {},
            status: vendorInfo?.status || 'active',
            isUnifiedVendor: true,
            approvedEvents: vendorInfo?.approvedEvents || [],
            eventId: eventId
          });

          return {
            vendorData,
            isAdmin: false, // Vendor users are not admin
            eventId: eventId,
            user: { ...user }
          };
        }
      } catch (dbError) {
        console.error('DEBUG: Error fetching vendor from DB:', dbError);
      }
      
      // Fallback: create minimal vendor data from user info
      console.log('DEBUG: Creating fallback vendor data from user info');
      
      // Try to get user profile data for fallback
      let userProfileData = null;
      try {
        const userDoc = await db.collection('users').doc(params.vendorId).get();
        if (userDoc.exists) {
          userProfileData = userDoc.data();
          console.log('DEBUG: Found user profile for fallback vendor data:', userProfileData);
        }
      } catch (error) {
        console.warn('DEBUG: Could not fetch user profile for fallback:', error);
      }
      
      // For fallback cases, we might not have an eventId - this could be a problem
      // Let's try to find if this vendor has any approved events in vendorApplications
      let fallbackEventId = null;
      try {
        const applicationsQuery = db.collection('vendorApplications')
          .where('userId', '==', params.vendorId)
          .where('status', '==', 'approved')
          .limit(1);
        
        const applicationsSnapshot = await applicationsQuery.get();
        if (!applicationsSnapshot.empty) {
          fallbackEventId = applicationsSnapshot.docs[0].data()?.eventId;
          console.log('DEBUG: Found fallback eventId from applications:', fallbackEventId);
        }
      } catch (error) {
        console.warn('DEBUG: Could not find fallback eventId from applications:', error);
      }
      
      const vendorData = serializeFirestoreData({
        id: params.vendorId,
        vendorId: params.vendorId,
        userId: params.vendorId,
        businessName: userProfileData?.businessName || 'Vendor Business',
        contactName: userProfileData?.contactName || 'Vendor Contact',
        contactEmail: userProfileData?.email || user.email || 'Unknown Email',
        contactPhone: userProfileData?.phone || '',
        phone: userProfileData?.phone || '',
        businessType: 'Not specified',
        description: '',
        website: '',
        logoUrl: userProfileData?.logoUrl || userProfileData?.profilePicture || '',
        documentUrls: [],
        socialLinks: {},
        status: 'active',
        isUnifiedVendor: true,
        approvedEvents: fallbackEventId ? [fallbackEventId] : [],
        eventId: fallbackEventId
      });

      return {
        vendorData,
        isAdmin: false, // Vendor users are not admin
        eventId: fallbackEventId,
        user: { ...user }
      };
    }

    // Fallback: try legacy vendor collection
    console.log('DEBUG: Checking legacy vendor collection for vendorId:', params.vendorId);
    const vendorQuery = db.collectionGroup('vendors')
      .where('vendorId', '==', params.vendorId)
      .limit(1);

    const vendorSnapshot = await vendorQuery.get();

    if (!vendorSnapshot.empty) {
      // Legacy vendor found
      const vendorDoc = vendorSnapshot.docs[0];
      const eventId = vendorDoc.ref.parent?.parent?.id;
      if (!eventId) {
        console.error('DEBUG: eventId could not be determined from vendorDoc.ref.parent.parent');
        throw redirect(303, '/auth/login?error=event_not_found');
      }

      const vendorRaw = { ...vendorDoc.data() };
      vendorRaw.eventId = eventId;

      const vendorData = serializeFirestoreData({
        ...vendorRaw,
        id: vendorDoc.id,
        isLegacyVendor: true
      });

      // Verify access
      if (user.role === 'vendor' && vendorRaw.userId !== user.uid) {
        throw redirect(303, '/auth/login?error=vendor_access_denied');
      }

      return {
        vendorData,
        isAdmin: user.role === 'admin',
        eventId,
        user: { ...user }
      };
    }

    // No vendor found at all
    console.log('DEBUG: No vendor found for vendorId', params.vendorId);
    throw redirect(303, '/auth/login?error=vendor_not_found');
  } catch (error) {
    console.error('❌ Vendor verification error:', error);
    console.error('❌ Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    console.error('❌ Params:', params);
    console.error('❌ User:', user);
    throw redirect(303, '/auth/login?error=verification_failed');
  }
};