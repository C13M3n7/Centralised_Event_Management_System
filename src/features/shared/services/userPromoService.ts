import { db } from '$lib/firebase';
import { 
  collection, 
  doc, 
  addDoc, 
  getDocs, 
  getDoc,
  query, 
  where,
  updateDoc,
  deleteDoc,
  writeBatch,
  increment
} from 'firebase/firestore';
import type { PromoCode } from '$features/shared/types/promoCode';

export interface UserPromo {
  id?: string;
  userId: string;
  promoCodeId: string;
  promoCode: string;
  // For next_purchase rewards, keep a reference to the origin campaign
  originPromoCodeId?: string;
  originCampaignCode?: string;
  promoType: string;
  discountValue: number;
  discountType: 'percentage' | 'fixed';
  description: string;
  expiryDate?: string;
  isActive: boolean;
  isUsed: boolean;
  usedAt?: string;
  createdAt: string;
  // Event/vendor context
  eventId?: string;
  eventTitle?: string;
  vendorId?: string;
  vendorName?: string;
  // Universal promo flag
  isUniversal?: boolean;
  // Special promo type fields
  promoKind?: string;
  bogoBuyQty?: number;
  bogoFreeQty?: number;
  maxDiscount?: number;
  minOrderValue?: number;
  // Flash sale fields
  flashStartAt?: string;
  flashEndAt?: string;
}

export interface PromoEarnedNotification {
  userId: string;
  promoCode: string;
  discountValue: number;
  discountType: 'percentage' | 'fixed';
  description: string;
  reason: string;
  spentAmount: number;
  threshold: number;
  isNewlyEarned?: boolean; // true = new promo awarded, false = existing promo qualified again
}

export class UserPromoService {
  static readonly USER_PROMOS_COLLECTION = 'user_promos';
  static readonly USERS_COLLECTION = 'users';

  /**
   * Distribute promo to all users (for immediate distribution types)
   */
  static async distributePromoToAllUsers(promoCode: PromoCode): Promise<void> {
    try {
      // Only distribute immediate types, not next_purchase
      const immediateTypes = ['percentage', 'fixed', 'bogo', 'flash', 'first_time'];
      const promoKind = (promoCode as any).promoKind;
      
      if (!immediateTypes.includes(promoKind)) {
        console.log(`Skipping distribution for promo type: ${promoKind}`);
        return;
      }

      // Get all users (limit to avoid timeout)
      const usersSnapshot = await getDocs(collection(db, this.USERS_COLLECTION));
      const distributionPromises: Promise<string>[] = [];
      const batchSize = 100; // Process in batches to avoid overwhelming Firestore
      let processedCount = 0;

      console.log(`Starting distribution of promo ${promoCode.code} to users`);

      for (const userDoc of usersSnapshot.docs) {
        const userId = userDoc.id;
        const userData = userDoc.data();
        
        // ONLY distribute to loyalty members
        if (!userData.loyaltyMember) {
          console.log(`Skipping user ${userId} - not a loyalty member`);
          continue;
        }
        
        console.log(`Distributing to loyalty member: ${userId}`);
        
        const userPromo: Omit<UserPromo, 'id'> = {
          userId,
          promoCodeId: promoCode.id!,
          promoCode: promoCode.code,
          promoType: promoCode.applicationType,
          discountValue: promoCode.discountValue,
          discountType: promoCode.discountType,
          description: promoCode.description,
          expiryDate: promoCode.expiryDate,
          isActive: true,
          isUsed: false,
          createdAt: new Date().toISOString(),
          eventId: promoCode.eventId,
          eventTitle: promoCode.eventTitle,
          vendorId: promoCode.vendorId,
          isUniversal: (promoCode as any).isUniversal,
          promoKind: promoKind,
          bogoBuyQty: (promoCode as any).bogoBuyQty,
          bogoFreeQty: (promoCode as any).bogoFreeQty,
          maxDiscount: promoCode.maxDiscount,
          minOrderValue: promoCode.minOrderValue,
          flashStartAt: (promoCode as any).flashStartAt,
          flashEndAt: (promoCode as any).flashEndAt,
        };

        // Remove undefined values
        const cleanUserPromo = Object.fromEntries(
          Object.entries(userPromo).filter(([_, value]) => value !== undefined)
        );

        distributionPromises.push(
          addDoc(collection(db, this.USER_PROMOS_COLLECTION), cleanUserPromo)
            .then(docRef => docRef.id)
        );

        processedCount++;
        
        // Process in batches to avoid overwhelming Firestore
        if (processedCount % batchSize === 0) {
          await Promise.all(distributionPromises.splice(0, distributionPromises.length));
          console.log(`Processed batch: ${processedCount}/${usersSnapshot.docs.length} users`);
        }
      }

      // Process remaining promises
      if (distributionPromises.length > 0) {
        await Promise.all(distributionPromises);
      }

      console.log(`Successfully distributed promo ${promoCode.code} to ${processedCount} users`);

    } catch (error) {
      console.error('Error distributing promo to users:', error);
      throw error;
    }
  }

  /**
   * Check and award next_purchase promos based on spending threshold
   */
  static async checkAndAwardNextPurchasePromos(
    userId: string, 
    orderValue: number,
    context: { applicationType: 'event_tickets' | 'fnb'; eventId?: string; vendorId?: string }
  ): Promise<PromoEarnedNotification[]> {
    try {
      console.log('[DEBUG] Checking next purchase promos for user:', userId);
      console.log('[DEBUG] Order value:', orderValue, 'Context:', context);
      
      // Find active next_purchase campaigns that match the context
      const campaignsQuery = query(
        collection(db, 'promocodes'),
        where('isActive', '==', true),
        where('promoKind', '==', 'next_purchase'),
        where('applicationType', '==', context.applicationType)
      );
      
      const campaignsSnapshot = await getDocs(campaignsQuery);
      console.log('[DEBUG] Found campaigns:', campaignsSnapshot.docs.length);
      
      const earnedPromos: PromoEarnedNotification[] = [];

      for (const campaignDoc of campaignsSnapshot.docs) {
        const campaign = { id: campaignDoc.id, ...campaignDoc.data() } as PromoCode;
        const spendThreshold = (campaign as any).spendThreshold;
        
        console.log('[DEBUG] Checking campaign:', campaign.code, 'threshold:', spendThreshold, 'order:', orderValue);

        if (!spendThreshold || orderValue < spendThreshold) {
          console.log('[DEBUG] Skipping campaign - threshold not met');
          continue;
        }

        // Check if user already has this promo
        // For oneTimePerUser campaigns: check if user has EVER received this promo (used or unused)
        // For reusable campaigns: check if user has any unused promos (allow multiple)
        let existingPromoQuery;
        
        if (campaign.oneTimePerUser) {
          // Check if user has ever received this promo (regardless of usage)
          existingPromoQuery = query(
            collection(db, this.USER_PROMOS_COLLECTION),
            where('userId', '==', userId),
            where('promoCodeId', '==', campaign.id)
            // Don't filter by isUsed - we want to check if they've EVER received it
          );
        } else {
          // Check for unused promos only (allow multiple if used)
          existingPromoQuery = query(
            collection(db, this.USER_PROMOS_COLLECTION),
            where('userId', '==', userId),
            where('promoCodeId', '==', campaign.id),
            where('isActive', '==', true),
            where('isUsed', '==', false)
          );
        }
        
        const existingSnapshot = await getDocs(existingPromoQuery);

        console.log(`[DEBUG] Checking for existing promo: campaign.id=${campaign.id}, campaign.code=${campaign.code}`);
        console.log(`[DEBUG] Campaign oneTimePerUser setting: ${campaign.oneTimePerUser}`);
        console.log(`[DEBUG] Existing records found: ${existingSnapshot.size}`);
        if (!existingSnapshot.empty) {
          existingSnapshot.docs.forEach((doc, index) => {
            const data = doc.data();
            console.log(`[DEBUG] Existing promo ${index + 1}:`, {
              id: doc.id,
              promoCode: data.promoCode,
              promoCodeId: data.promoCodeId,
              isActive: data.isActive,
              isUsed: data.isUsed,
              createdAt: data.createdAt
            });
          });
        }

        // Decision logic: Skip if user already has this promo (for oneTimePerUser campaigns)
        if (!existingSnapshot.empty) {
          if (campaign.oneTimePerUser) {
            console.log('[DEBUG] User has already received this one-time promo before (even if used), skipping');
            continue; // Skip to next campaign
          } else {
            console.log('[DEBUG] User has unused promos from this campaign, skipping (to avoid duplicates)');
            continue; // Skip to next campaign
          }
        }

        // If we reach here, user doesn't have this promo - award it
        console.log('[DEBUG] User eligible to receive this promo, awarding...');
        
        // Use admin-specified reward promo code or generate one as fallback
        const discountValue = (campaign as any).rewardDiscountValue || campaign.discountValue;
        const discountType = (campaign as any).rewardDiscountType || campaign.discountType;
        
        let rewardPromoCode = (campaign as any).rewardPromoCode;
        if (!rewardPromoCode) {
          // Generate meaningful reward code based on campaign code and discount
          const baseCode = campaign.code.replace(/[^A-Z0-9]/g, '').substring(0, 8); // Take first 8 chars of original code
          if (discountType === 'percentage') {
              rewardPromoCode = `${baseCode}SAVE${discountValue}`;
            } else {
              rewardPromoCode = `${baseCode}RM${Math.floor(discountValue)}`;
            }
          }
          
          // Award the promo to the user
          const userPromo: Omit<UserPromo, 'id'> = {
            userId,
            promoCodeId: campaign.id!,
            promoCode: rewardPromoCode, // Use generated reward code instead of campaign code
            originPromoCodeId: campaign.id!,
            originCampaignCode: campaign.code,
            promoType: campaign.applicationType,
            discountValue: (campaign as any).rewardDiscountValue || campaign.discountValue,
            discountType: (campaign as any).rewardDiscountType || campaign.discountType,
            description: `Earned by spending RM${spendThreshold}! ${(campaign as any).rewardDiscountType === 'percentage' ? `${(campaign as any).rewardDiscountValue}% off` : `RM${(campaign as any).rewardDiscountValue} off`} your next purchase`,
            expiryDate: campaign.expiryDate,
            isActive: true,
            isUsed: false,
            createdAt: new Date().toISOString(),
            eventId: campaign.eventId,
            eventTitle: campaign.eventTitle,
            vendorId: campaign.vendorId,
            isUniversal: (campaign as any).isUniversal,
            promoKind: 'next_purchase',
            maxDiscount: (campaign as any).rewardMaxDiscount || campaign.maxDiscount,
            minOrderValue: (campaign as any).rewardMinOrder || campaign.minOrderValue,
          };

          // Remove undefined values
          const cleanUserPromo = Object.fromEntries(
            Object.entries(userPromo).filter(([_, value]) => value !== undefined)
          );

          await addDoc(collection(db, this.USER_PROMOS_COLLECTION), cleanUserPromo);

          console.log('[DEBUG] Successfully awarded promo:', rewardPromoCode, 'to user:', userId);

          // Add to notification list
          earnedPromos.push({
            userId,
            promoCode: rewardPromoCode, // Use the generated reward code in notification
            discountValue: userPromo.discountValue,
            discountType: userPromo.discountType,
            description: userPromo.description,
            reason: `You spent RM${orderValue.toFixed(2)} and earned this promo!`,
            spentAmount: orderValue,
            threshold: spendThreshold,
            isNewlyEarned: true
          });

          // Note: Do NOT increment usedCount here - it should only be incremented when the user 
          // actually redeems/uses the earned promo code, which happens in PromoCodeService.recordUsage()
      }

      console.log('[DEBUG] Total earned promos:', earnedPromos.length);
      return earnedPromos;
      return earnedPromos;
    } catch (error) {
      console.error('Error checking next purchase promos:', error);
      return [];
    }
  }

  /**
   * Get user's available promos from user_promos collection
   */
  static async getUserPromos(
    userId: string, 
    context?: { applicationType?: 'event_tickets' | 'fnb'; eventId?: string; vendorId?: string; includeUsed?: boolean }
  ): Promise<UserPromo[]> {
    try {
      // Build query - include used promos if requested (for profile page to show in Used/Expired tab)
      const constraints = [
        where('userId', '==', userId),
        where('isActive', '==', true)
      ];
      
      // Only filter out used promos if not explicitly requested to include them
      if (!context?.includeUsed) {
        constraints.push(where('isUsed', '==', false));
      }

      let q = query(
        collection(db, this.USER_PROMOS_COLLECTION),
        ...constraints
      );

      const snapshot = await getDocs(q);
      let userPromos = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as UserPromo));

      // Filter by context if provided
      if (context?.applicationType) {
        userPromos = userPromos.filter(promo => 
          promo.promoType === context.applicationType || promo.promoType === 'both'
        );
      }

      if (context?.eventId) {
        userPromos = userPromos.filter(promo => 
          !promo.eventId || promo.eventId === context.eventId || promo.isUniversal
        );
      }

      if (context?.vendorId) {
        userPromos = userPromos.filter(promo => 
          !promo.vendorId || promo.vendorId === context.vendorId
        );
      }

      // Filter out expired promos and campaign codes
      const now = new Date();
      const filteredPromos = userPromos.filter(promo => {
        // Check if not expired
        const notExpired = !promo.expiryDate || new Date(promo.expiryDate) >= now;
        
        // Flash sale time window validation
        let flashValid = true;
        if (promo.promoKind === 'flash') {
          if (promo.flashStartAt && new Date(promo.flashStartAt) > now) {
            flashValid = false; // Flash sale not started
          }
          if (promo.flashEndAt && new Date(promo.flashEndAt) < now) {
            flashValid = false; // Flash sale ended
          }
        }
        
        // Hide internal campaign artifacts and only show user-friendly vouchers:
        // - Exclude campaign-generated placeholders (NEXT...)
        // - Exclude any entries that carry a sourceCampaignId flag (internal linkage)
        // - Show all legitimately earned promos including those with "SAVE" in them
        const isValidCode = !promo.promoCode.startsWith('NEXT') && 
                           !(promo as any).sourceCampaignId;

        console.log(`[DEBUG] Filtering promo ${promo.promoCode}: notExpired=${notExpired}, flashValid=${flashValid}, isValidCode=${isValidCode}`);

        return notExpired && flashValid && isValidCode;
      });
      
      console.log('Original user promos count:', userPromos.length);
      console.log('Original promo codes:', userPromos.map(p => p.promoCode));
      console.log('Filtered user promos count:', filteredPromos.length);
      console.log('Filtered promo codes:', filteredPromos.map(p => p.promoCode));
      
      // Backfill origin campaign code for legacy records (next_purchase) where missing
      const needsOrigin = filteredPromos.filter(p => (p as any).promoKind === 'next_purchase' && !(p as any).originCampaignCode && p.promoCodeId);
      if (needsOrigin.length > 0) {
        await Promise.all(needsOrigin.map(async (p) => {
          try {
            const d = await getDoc(doc(db, 'promocodes', p.promoCodeId));
            if (d.exists()) {
              (p as any).originCampaignCode = (d.data() as any).code;
            }
          } catch {}
        }));
      }

      return filteredPromos;

    } catch (error) {
      console.error('Error fetching user promos:', error);
      return [];
    }
  }

  /**
   * Mark a user promo as used and optionally remove it if it's one-time use
   */
  static async markPromoAsUsed(userPromoId: string, isOneTimeUse: boolean = false): Promise<void> {
    try {
      if (isOneTimeUse) {
        // Remove the promo completely for one-time use promos
        await deleteDoc(doc(db, this.USER_PROMOS_COLLECTION, userPromoId));
        console.log(`Removed one-time use promo ${userPromoId} from user`);
      } else {
        // Just mark as used for reusable promos
        await updateDoc(doc(db, this.USER_PROMOS_COLLECTION, userPromoId), {
          isUsed: true,
          usedAt: new Date().toISOString()
        });
        console.log(`Marked promo ${userPromoId} as used`);
      }
    } catch (error) {
      console.error('Error handling promo usage:', error);
      throw error;
    }
  }

  /**
   * Remove a specific promo from a user's collection (for one-time use promos)
   */
  static async removeUserPromo(userId: string, promoCodeId: string): Promise<void> {
    try {
      const q = query(
        collection(db, this.USER_PROMOS_COLLECTION),
        where('userId', '==', userId),
        where('promoCodeId', '==', promoCodeId)
      );
      
      const querySnapshot = await getDocs(q);
      const batch = writeBatch(db);
      
      querySnapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
      });
      
      await batch.commit();
      console.log(`Removed promo ${promoCodeId} from user ${userId}`);
    } catch (error) {
      console.error('Error removing user promo:', error);
      throw error;
    }
  }

  /**
   * Clear ALL user promos for a specific user (for testing/debugging)
   */
  static async clearAllUserPromos(userId: string): Promise<void> {
    try {
      const q = query(
        collection(db, this.USER_PROMOS_COLLECTION),
        where('userId', '==', userId)
      );
      
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      
      console.log(`[DEBUG] Found ${snapshot.size} user promo records to delete`);
      
      snapshot.docs.forEach(doc => {
        const data = doc.data();
        console.log(`[DEBUG] Deleting promo record:`, {
          id: doc.id,
          promoCode: data.promoCode,
          promoCodeId: data.promoCodeId,
          isActive: data.isActive,
          isUsed: data.isUsed
        });
        batch.delete(doc.ref);
      });
      
      await batch.commit();
      console.log(`[DEBUG] Successfully cleared ${snapshot.size} user promo records for user ${userId}`);
    } catch (error) {
      console.error('Error clearing all user promos:', error);
      throw error;
    }
  }
}