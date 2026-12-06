import { db, auth } from '$lib/firebase';
import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  getDocs, 
  getDoc,
  query, 
  where, 
  orderBy,
  increment
} from 'firebase/firestore';
import type { PromoCode, PromoCodeUsage, PromoCodeSuggestion, PromoGenerationConfig } from '$features/shared/types/promoCode';

export class PromoCodeService {
  static readonly COLLECTION = 'promocodes';
  static readonly USAGE_COLLECTION = 'promocode_usage';
  static readonly PAYMENTS_COLLECTION = 'payments';
 
  /**
   * Create a new promo code
   */
  static async createPromoCode(promoCode: Omit<PromoCode, 'id' | 'createdAt' | 'updatedAt' | 'usedCount'>): Promise<string> {
    try {
      const now = new Date().toISOString();
      
      // Remove undefined values to prevent Firestore errors
      const cleanPromoCode = Object.fromEntries(
        Object.entries({
          ...promoCode,
          code: promoCode.code.toUpperCase(),
          usedCount: 0,
          createdAt: now,
          updatedAt: now
        }).filter(([_, value]) => value !== undefined)
      );

      // Minimal diagnostics to help track failures in dev
      if (typeof window !== 'undefined') {
        // eslint-disable-next-line no-console
        console.debug('[PromoCodeService] Creating promo in collection:', this.COLLECTION, {
          uid: auth?.currentUser?.uid ?? null,
          fields: Object.keys(cleanPromoCode)
        });
      }
      
      const docRef = await addDoc(collection(db, this.COLLECTION), cleanPromoCode);
      return docRef.id;
    } catch (error) {
        // Surface the exact Firestore error for easier debugging
        const message = (error as { message?: string })?.message || String(error);
      console.error('Error creating promo code:', message);
      throw new Error(message);
    }
  }

  /**
   * Get all admin event promo codes
   */
  static async getAdminPromoCodes(): Promise<PromoCode[]> {
    try {
      // First try with filtering and ordering
      try {
        const q = query(
          collection(db, this.COLLECTION),
          where('applicationType', '==', 'event_tickets'),
          orderBy('createdAt', 'desc')
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as PromoCode));
      } catch (indexError) {
        console.warn('Compound query failed, trying simple query:', indexError);
        // Fallback: get all documents and filter client-side
        const simpleQuery = query(collection(db, this.COLLECTION));
        const querySnapshot = await getDocs(simpleQuery);
        const allDocs = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as PromoCode));
        
        // Filter for event tickets only
        return allDocs
          .filter(promo => promo.applicationType === 'event_tickets')
          .sort((a, b) => new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime());
      }
    } catch (error) {
      console.error('Error fetching admin promo codes:', error);
      // Return empty array instead of throwing - let the UI handle empty state
      return [];
    }
  }

  /**
   * Get vendor F&B promo codes
   */
  static async getVendorPromoCodes(vendorId: string): Promise<PromoCode[]> {
    try {
      const q = query(
        collection(db, this.COLLECTION),
        where('applicationType', '==', 'fnb'),
        where('vendorId', '==', vendorId),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as PromoCode));
    } catch (error) {
      console.error('Error fetching vendor promo codes:', error);
      throw new Error('Failed to fetch vendor promo codes');
    }
  }

  /**
   * Update promo code
   */
  static async updatePromoCode(id: string, updates: Partial<PromoCode>): Promise<void> {
    try {
      const docRef = doc(db, this.COLLECTION, id);
      await updateDoc(docRef, {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error updating promo code:', error);
      throw new Error('Failed to update promo code');
    }
  }

  /**
   * Delete promo code
   */
  static async deletePromoCode(id: string): Promise<void> {
    try {
      const docRef = doc(db, this.COLLECTION, id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error('Error deleting promo code:', error);
      throw new Error('Failed to delete promo code');
    }
  }

  /**
   * Validate promo code for use
   */
  static async validatePromoCode(
    code: string,
    userId: string,
    orderValue: number,
    context: { applicationType: 'event_tickets' | 'fnb'; eventId?: string; vendorId?: string }
  ): Promise<{ isValid: boolean; discount: number; promoCode?: PromoCode; error?: string }> {
    try {
      // Find the promo code
      const q = query(
        collection(db, this.COLLECTION),
        where('code', '==', code.toUpperCase()),
        where('isActive', '==', true)
      );
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return { isValid: false, discount: 0, error: 'Invalid promo code' };
      }

      const promoDoc = querySnapshot.docs[0];
  const promoData = promoDoc.data() as PromoCode;
      const promoCodeWithId = { id: promoDoc.id, ...promoData };
      // Validate application type (support 'both')
      const appType = (promoData as any).applicationType as string | undefined;
      if (appType && appType !== 'both' && appType !== context.applicationType) {
        return { isValid: false, discount: 0, error: 'Promo not applicable to this purchase type' };
      }
      // Audience targeting (user-specific)
      if (promoData.assignedToUserId && promoData.assignedToUserId !== userId) {
        return { isValid: false, discount: 0, error: 'Promo is not assigned to this user' };
      }
      if (promoData.audience === 'user' && promoData.assignedToUserId && promoData.assignedToUserId !== userId) {
        return { isValid: false, discount: 0, error: 'Promo is not available for this account' };
      }

      // Check expiry
      if (promoData.expiryDate && new Date(promoData.expiryDate) < new Date()) {
        return { isValid: false, discount: 0, error: 'Promo code has expired' };
      }

      // Flash sale window
      if (promoData.promoKind === 'flash') {
        const now = new Date();
        if (promoData.flashStartAt && new Date(promoData.flashStartAt) > now) {
          return { isValid: false, discount: 0, error: 'Flash sale not started' };
        }
        if (promoData.flashEndAt && new Date(promoData.flashEndAt) < now) {
          return { isValid: false, discount: 0, error: 'Flash sale ended' };
        }
      }

      // Check usage limit
      if (promoData.usageLimit && promoData.usedCount >= promoData.usageLimit) {
        return { isValid: false, discount: 0, error: 'Promo code usage limit reached' };
      }

      // Check minimum order value
      if (promoData.minOrderValue && orderValue < promoData.minOrderValue) {
        return { 
          isValid: false, 
          discount: 0, 
          error: `Minimum order of RM${promoData.minOrderValue} required` 
        };
      }

      // Check event/vendor restrictions
      if (context.applicationType === 'event_tickets' && promoData.eventId && context.eventId) {
        if (promoData.eventId !== context.eventId) {
          return { isValid: false, discount: 0, error: 'Promo code not valid for this event' };
        }
      }

      if (context.applicationType === 'fnb' && promoData.vendorId && context.vendorId) {
        if (promoData.vendorId !== context.vendorId) {
          return { isValid: false, discount: 0, error: 'Promo code not valid for this vendor' };
        }
      }

      // (VVIP restrictions removed)

      // Check one-time per user
      if (promoData.oneTimePerUser) {
        const usageQuery = query(
          collection(db, this.USAGE_COLLECTION),
          where('userId', '==', userId),
          where('promoCodeId', '==', promoDoc.id)
        );
        const usageSnapshot = await getDocs(usageQuery);
        if (!usageSnapshot.empty) {
          return { isValid: false, discount: 0, error: 'You have already used this promo code' };
        }
      }

      // Special validation: first-time user promos
      if (promoData.promoKind === 'first_time') {
        try {
          // Check both event ticket payments and F&B payments for any paid/completed orders
          const qTickets = query(
            collection(db, 'payments'),
            where('userId', '==', userId),
            where('status', 'in', ['paid', 'completed'])
          );
          const qFnb = query(
            collection(db, 'fnbpayment'),
            where('userId', '==', userId),
            where('status', 'in', ['paid', 'completed'])
          );
          const [snapTickets, snapFnb] = await Promise.all([getDocs(qTickets), getDocs(qFnb)]);
          if (!snapTickets.empty || !snapFnb.empty) {
            return { isValid: false, discount: 0, error: 'Promo only for first-time purchase' };
          }
        } catch (e) {
          // If we fail to check, be safe and reject with a clear message
          return { isValid: false, discount: 0, error: 'Unable to verify first-time purchase status' };
        }
      }

      // For next_purchase campaigns: check if user has earned this specific reward code
      if (promoData.promoKind === 'next_purchase') {
        // Check if this is an earned reward code in the user's collection
        try {
          const userPromosQuery = query(
            collection(db, 'user_promos'),
            where('userId', '==', userId),
            where('promoCode', '==', code.toUpperCase()),
            where('isActive', '==', true),
            where('isUsed', '==', false)
          );
          const userPromosSnapshot = await getDocs(userPromosQuery);
          
          if (userPromosSnapshot.empty) {
            // User hasn't earned this reward code yet
            return { isValid: false, discount: 0, error: 'This is a spend & earn campaign. Spend to unlock your reward!' };
          }
          
          // User has earned this reward code, use the reward discount values
          const userPromoData = userPromosSnapshot.docs[0].data();
          
          // Calculate discount using the reward values from user_promo record
          let discount = 0;
          if (userPromoData.discountType === 'percentage') {
            discount = orderValue * (userPromoData.discountValue / 100);
            if (userPromoData.maxDiscount) {
              discount = Math.min(discount, userPromoData.maxDiscount);
            }
          } else {
            discount = userPromoData.discountValue;
          }
          
          // Apply minimum order requirement if specified
          if (userPromoData.minOrderValue && orderValue < userPromoData.minOrderValue) {
            return { 
              isValid: false, 
              discount: 0, 
              error: `Minimum order of RM${userPromoData.minOrderValue} required` 
            };
          }
          
          discount = Math.min(discount, orderValue);
          
          // Return the promo code with the user's earned discount values
          const userPromoCode = {
            ...promoCodeWithId,
            discountType: userPromoData.discountType,
            discountValue: userPromoData.discountValue,
            maxDiscount: userPromoData.maxDiscount,
            minOrderValue: userPromoData.minOrderValue,
            description: userPromoData.description || promoCodeWithId.description
          };
          
          return {
            isValid: true,
            discount,
            promoCode: userPromoCode
          };
          
        } catch (error) {
          console.error('Error checking user promo:', error);
          return { isValid: false, discount: 0, error: 'Unable to verify promo code eligibility' };
        }
      }

      // Calculate discount
      let discount = 0;
      // BOGO: discount calculated at checkout (depends on cart composition)
      if (promoData.promoKind === 'bogo') {
        discount = 0; // defer to caller; here we just validate
      } else if (promoData.promoKind === 'first_time') {
        // Use standard discount fields for first_time
        if (promoData.discountType === 'percentage') {
          discount = orderValue * (promoData.discountValue / 100);
          if (promoData.maxDiscount) discount = Math.min(discount, promoData.maxDiscount);
        } else {
          discount = promoData.discountValue;
        }
      } else if (promoData.discountType === 'percentage') {
        discount = orderValue * (promoData.discountValue / 100);
        if (promoData.maxDiscount) {
          discount = Math.min(discount, promoData.maxDiscount);
        }
      } else {
        discount = promoData.discountValue;
      }

      discount = Math.min(discount, orderValue);

      return {
        isValid: true,
        discount,
        promoCode: promoCodeWithId
      };

    } catch (error) {
      console.error('Error validating promo code:', error);
      return {
        isValid: false,
        discount: 0,
        error: 'Failed to validate promo code'
      };
    }
  }

  /**
   * Get available promos for a user (merge user-assigned and global audience)
   */
  static async getUserAvailablePromos(
    userId: string,
    context: { applicationType: 'event_tickets' | 'fnb'; eventId?: string; vendorId?: string }
  ): Promise<PromoCode[]> {
    try {
      const col = collection(db, this.COLLECTION);
      const activeFilter = where('isActive', '==', true);
      // user-specific for exact type and 'both'
      const qUserType = query(col, activeFilter, where('applicationType', '==', context.applicationType), where('assignedToUserId', '==', userId));
      const qUserBoth = query(col, activeFilter, where('applicationType', '==', 'both'), where('assignedToUserId', '==', userId));
      // global audience for exact type and 'both'
      const qAllType = query(col, activeFilter, where('applicationType', '==', context.applicationType), where('audience', '==', 'all'));
      const qAllBoth = query(col, activeFilter, where('applicationType', '==', 'both'), where('audience', '==', 'all'));

      const [snapUserType, snapUserBoth, snapAllType, snapAllBoth] = await Promise.all([
        getDocs(qUserType), getDocs(qUserBoth), getDocs(qAllType), getDocs(qAllBoth)
      ]);
      const items: PromoCode[] = [];
      const seen = new Set<string>();
      const addDocs = (docs: any[]) => {
        for (const d of docs) {
          if (seen.has(d.id)) continue;
          const pc = { id: d.id, ...(d.data() as PromoCode) };
          // optional event/vendor filtering
          if (context.applicationType === 'event_tickets' && pc.eventId && context.eventId && pc.eventId !== context.eventId) continue;
          if (context.applicationType === 'fnb' && pc.vendorId && context.vendorId && pc.vendorId !== context.vendorId) continue;
          // Exclude campaign-style promos from user lists (e.g., next_purchase rules)
          if ((pc as any).promoKind === 'next_purchase' && !pc.assignedToUserId) continue;
          // Exclude internal NEXT campaign codes from user available lists
          if (pc.code.startsWith('NEXT')) continue;
          items.push(pc);
          seen.add(d.id);
        }
      };
      addDocs(snapUserType.docs);
      addDocs(snapUserBoth.docs);
      addDocs(snapAllType.docs);
      addDocs(snapAllBoth.docs);
      // Filter out expired or globally exhausted promos
      const now = new Date();
      const notExpiredOrExhausted = items.filter(pc => {
        const notExpired = !pc.expiryDate || new Date(pc.expiryDate) >= now;
        const notExhausted = !pc.usageLimit || (pc.usedCount || 0) < pc.usageLimit;
        
        // Flash sale time window validation
        let flashValid = true;
        if ((pc as any).promoKind === 'flash') {
          if ((pc as any).flashStartAt && new Date((pc as any).flashStartAt) > now) {
            flashValid = false; // Flash sale not started
          }
          if ((pc as any).flashEndAt && new Date((pc as any).flashEndAt) < now) {
            flashValid = false; // Flash sale ended
          }
        }
        
        return notExpired && notExhausted && flashValid;
      });

      // Get promos the user has already used
      const usageQ = query(collection(db, this.USAGE_COLLECTION), where('userId', '==', userId));
      const usageSnap = await getDocs(usageQ);
      const usedByUser = new Set<string>();
      const hasUsedAnyPromo = usageSnap.docs.length > 0; // Check if user has used any promo before
      
      for (const u of usageSnap.docs) {
        const data = u.data() as any;
        if (data.promoCodeId) usedByUser.add(String(data.promoCodeId));
      }

      // Exclude one-time-per-user promos already used by this user
      // AND exclude first_time promos if user has used any promo before
      const filtered = notExpiredOrExhausted.filter(pc => {
        // Filter out one-time-per-user promos already used
        if (pc.oneTimePerUser && pc.id && usedByUser.has(pc.id)) return false;
        
        // Filter out first_time promos if user has used any promo before
        if ((pc as any).promoKind === 'first_time' && hasUsedAnyPromo) return false;
        
        return true;
      });

      return filtered;
    } catch (error) {
      console.error('Error fetching user promos:', error);
      return [];
    }
  }

  /**
   * Issue next-purchase reward vouchers based on active campaigns
   * @deprecated This function creates individual NEXT codes which are no longer needed.
   * Use UserPromoService.checkAndAwardNextPurchasePromos() instead which awards admin-specified reward codes.
   */
  static async issueNextPurchaseRewards(
    userId: string,
    orderValue: number,
    context: { applicationType: 'event_tickets' | 'fnb'; eventId?: string; vendorId?: string }
  ): Promise<string[]> {
    // This function is deprecated - use UserPromoService.checkAndAwardNextPurchasePromos() instead
    // The new approach awards admin-specified reward codes (like BANK15) instead of auto-generated NEXT codes
    return [];
  }

  /**
   * Record promo code usage
   */
  static async recordUsage(
    promoCodeId: string,
    promoCode: string,
    userId: string,
    orderId: string,
    discountAmount: number,
    isOneTimeUse: boolean = false
  ): Promise<void> {
    try {
      // Record the usage
      await addDoc(collection(db, this.USAGE_COLLECTION), {
        promoCodeId,
        promoCode: promoCode.toUpperCase(),
        userId,
        orderId,
        discountAmount,
        usedAt: new Date().toISOString()
      });

      // Mark user promo as used if this is an earned reward code
      try {
        const userPromosQuery = query(
          collection(db, 'user_promos'),
          where('userId', '==', userId),
          where('promoCode', '==', promoCode.toUpperCase()),
          where('isUsed', '==', false)
        );
        const userPromosSnapshot = await getDocs(userPromosQuery);
        
        for (const userPromoDoc of userPromosSnapshot.docs) {
          await updateDoc(doc(db, 'user_promos', userPromoDoc.id), {
            isUsed: true,
            usedAt: new Date().toISOString(),
            usedOrderId: orderId
          });
        }
      } catch (userPromoError) {
        console.warn('Failed to mark user promo as used (non-critical):', userPromoError);
        // Don't fail the entire transaction if user promo update fails
      }

      // Remove from user's promo collection if it's one-time use
      if (isOneTimeUse) {
        try {
          const { UserPromoService } = await import('./userPromoService');
          await UserPromoService.removeUserPromo(userId, promoCodeId);
        } catch (userPromoError) {
          console.warn('Failed to remove user promo (non-critical):', userPromoError);
          // Don't fail the entire transaction if user promo removal fails
        }
      }

      // Increment usage count
      const promoDocRef = doc(db, this.COLLECTION, promoCodeId);
      await updateDoc(promoDocRef, {
        usedCount: increment(1),
        updatedAt: new Date().toISOString()
      });

      // After incrementing, check if usage limit reached and auto-delete
      const latest = await getDoc(promoDocRef);
      if (latest.exists()) {
        const data = latest.data() as any;
        const limit = data.usageLimit as number | undefined;
        const used = (data.usedCount as number) || 0;
        if (limit && used >= limit) {
          try {
            await deleteDoc(promoDocRef);
          } catch (delErr) {
            // If delete fails (rules/permissions), silently ignore; UI will still hide exhausted promos
            console.warn('Failed to auto-delete exhausted promo:', delErr);
          }
        }
      }

    } catch (error) {
      console.error('Error recording promo code usage:', error);
      throw new Error('Failed to record usage');
    }
  }

  /**
   * Generate smart promo code suggestions
   */
  static generateSuggestions(config: PromoGenerationConfig, salt?: number): PromoCodeSuggestion[] {
    const rng = (seed: number) => {
      let x = Math.sin(seed) * 10000;
      return x - Math.floor(x);
    };
    const pickSome = <T>(arr: T[], count: number, seedBase: number) => {
      const copy = arr.slice();
      // Fisher-Yates with seeded rng for determinism when salt provided
      for (let i = copy.length - 1; i > 0; i--) {
        const r = salt ? rng(seedBase + i) : Math.random();
        const j = Math.floor(r * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, Math.min(count, copy.length));
    };

    const { discountValue, discountType, applicationType } = config;
    const eventTitle = (config.eventTitle || '').trim();
    const vendorName = (config.vendorName || '').trim();
    const cleanEvent = (eventTitle || 'EVENT').toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 8);
    const cleanVendor = (vendorName || 'VENDOR').toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 8);

    // Build a pool based on promoKind and context
    const pool: string[] = [];
    const val = discountValue;
    const valTxt = discountType === 'percentage' ? `${val}` : `${val}`;

    const universal = [
      `SAVE${valTxt}`,
      `DEAL${valTxt}`,
      `OFF${valTxt}`,
      `HOT${valTxt}`,
      `VIP${valTxt}`
    ];
    const early = [`EARLY${valTxt}`, `EARLYBIRD${valTxt}`, `FIRST${config.usageLimit || ''}`.replace(/\D$/, '')].filter(Boolean);
    const flash = [`FLASH${valTxt}`, `RUSH${valTxt}`, `LIMITED${valTxt}`];
    const buy = (config as any).bogoBuyQty || 1;
    const free = (config as any).bogoFreeQty || 1;
    const bogo = [
      `B${buy}F${free}`,
      `B${buy}G${free}`,
      `BUY${buy}FREE${free}`,
      `BUY${buy}GET${free}`,
      `BOGO${buy}${free}`,
    ];
    const vvip = [`VVIP${valTxt}`, `ELITE${valTxt}`, `PRIME${valTxt}`];

    if (applicationType === 'event_tickets') {
      pool.push(`${cleanEvent}${valTxt}`, `${cleanEvent}SAVE`, `${cleanEvent}DEAL`, `${cleanEvent}VIP`);
    } else {
      pool.push(`${cleanVendor}${valTxt}`, `${cleanVendor}SAVE`, `${cleanVendor}DEAL`, `${cleanVendor}VIP`);
    }

    // Add by promo kind
    const kind = (config as any).promoKind as string | undefined;
    if (kind === 'bogo') pool.push(...bogo);
    if (kind === 'first_time') {
      const firstCodes = [
        `WELCOME${valTxt}`, `NEW${valTxt}`, `NEWUSER${valTxt}`, `FIRSTBUY${valTxt}`, `HELLO${valTxt}`
      ];
      pool.push(...firstCodes);
    }
    if (kind === 'next_purchase') {
      const threshold = (config as any).spendThreshold || 0;
      const nextCodes = [
        `UNLOCK${valTxt}`, `SPEND${threshold}GET${valTxt}`, `AFTER${threshold}${valTxt}`
      ];
      pool.push(...nextCodes);
    }
    if (kind === 'flash') pool.push(...flash);
    if (kind === 'vvip') pool.push(...vvip);
    if (!kind || kind === 'percentage' || kind === 'fixed') pool.push(...universal, ...early);

    // De-duplicate
    const unique = Array.from(new Set(pool.filter(Boolean)));
  const picked = pickSome(unique, 6, (salt ?? Date.now()));

    return picked.map(code => ({
      code,
      description: '', // description suggestions provided by separate API
      reasoning: 'Auto-suggested based on promo details'
    }));
  }

  static generateDescriptionSuggestions(config: PromoGenerationConfig, salt?: number): string[] {
    const { discountValue, discountType } = config;
    const kind = (config as any).promoKind as string | undefined;
    const eventTitle = config.eventTitle || '';
    const pctOrRm = discountType === 'percentage' ? `${discountValue}%` : `RM${discountValue}`;
    const common = [
      `${pctOrRm} off ${eventTitle || 'tickets'}`.trim(),
      `Save ${pctOrRm} on your next purchase`,
      `Limited time ${pctOrRm} discount`,
    ];
    const buy = (config as any).bogoBuyQty || 1;
    const free = (config as any).bogoFreeQty || 1;
    const bogo = [
      `Buy ${buy} Free ${free} on ${eventTitle || 'tickets'}`,
      `B${buy}F${free}: Add ${buy + free} to cart, pay for ${buy}`,
      `Buy ${buy}, get ${free} free`,
    ];
    const flash = [
      `Flash sale: ${pctOrRm} off until ${config.expiryDate || 'soon'}`,
      `Hurry! Flash sale live now`,
      `Limited window offer: ${pctOrRm} off`,
    ];
    const vvip = [
      `Exclusive VVIP offer: ${pctOrRm} off`,
      `Elite access discount`,
      `Members-only savings`,
    ];
    const firstTime = [
      `${discountType === 'percentage' ? pctOrRm + ' off' : pctOrRm + ' off'} your first order`,
      `First-time user: ${discountType === 'percentage' ? pctOrRm : 'RM' + config.discountValue} off`,
      `Welcome discount on your first purchase`,
    ];
    const threshold = (config as any).spendThreshold || 0;
    const nextPurchase = [
      `Spend RM${threshold} now, get ${discountType === 'percentage' ? pctOrRm : 'RM' + config.discountValue} off your next purchase`,
      `Unlock ${discountType === 'percentage' ? pctOrRm : 'RM' + config.discountValue} for your next order after spending RM${threshold}`,
      `Next purchase reward after RM${threshold} spend`,
    ];

    // For BOGO, avoid generic %/RM suggestions and return only BOGO-focused messages
    let pool = kind === 'bogo' ? bogo.slice() : common.slice();
    if (kind === 'flash') pool = pool.concat(flash);
    if (kind === 'vvip') pool = pool.concat(vvip);
    if (kind === 'first_time') pool = firstTime.slice();
    if (kind === 'next_purchase') pool = nextPurchase.slice();
    // Shuffle and take 5
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor((salt ? (Math.sin((salt + i)) * 10000 % 1) : Math.random()) * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    if (kind === 'bogo') {
      // Safety filter in case any generic text slipped in
      pool = pool.filter(p => !/%|\boff\b|RM\d+/i.test(p));
    }
    return Array.from(new Set(pool)).slice(0, 5);
  }

  /**
   * Auto-generate and create promo code
   */
  static async autoGeneratePromoCode(
    config: PromoGenerationConfig,
    createdBy: string,
    selectedSuggestion: PromoCodeSuggestion
  ): Promise<string> {
    try {
      // Ensure code uniqueness
      let finalCode = selectedSuggestion.code;
      let counter = 1;
      
      while (await this.isCodeExists(finalCode)) {
        finalCode = `${selectedSuggestion.code}${counter}`;
        counter++;
      }

      // Build promo code object, only including defined values
      const promoCode: any = {
        code: finalCode,
        description: selectedSuggestion.description,
        discountType: config.discountType,
        discountValue: config.discountValue,
        isActive: true,
        oneTimePerUser: false,
        createdBy,
        applicationType: config.applicationType,
        isAutoGenerated: true,
        generationReason: selectedSuggestion.reasoning
      };

      // Conditionally add optional fields only if they have values
      if (config.maxDiscount !== undefined && config.maxDiscount !== null) {
        promoCode.maxDiscount = config.maxDiscount;
      }
      if (config.expiryDate && config.expiryDate.trim() !== '') {
        promoCode.expiryDate = config.expiryDate;
      }
      if (config.usageLimit !== undefined && config.usageLimit !== null) {
        promoCode.usageLimit = config.usageLimit;
      }
      if (config.eventId && config.eventId.trim() !== '') {
        promoCode.eventId = config.eventId;
      }
      if (config.eventTitle && config.eventTitle.trim() !== '') {
        promoCode.eventTitle = config.eventTitle;
      }
      if (config.vendorId && config.vendorId.trim() !== '') {
        promoCode.vendorId = config.vendorId;
      }
      if (config.vendorName && config.vendorName.trim() !== '') {
        promoCode.vendorName = config.vendorName;
      }

      return await this.createPromoCode(promoCode);
    } catch (error) {
      console.error('Error auto-generating promo code:', error);
      throw new Error('Failed to auto-generate promo code');
    }
  }



  /**
   * Check if code exists
   */
  private static async isCodeExists(code: string): Promise<boolean> {
    try {
      const q = query(collection(db, this.COLLECTION), where('code', '==', code.toUpperCase()));
      const querySnapshot = await getDocs(q);
      return !querySnapshot.empty;
    } catch (error) {
      return true; // Assume exists to be safe
    }
  }

  /**
   * Get events for promo selection
   */
  static async getEvents(): Promise<Array<{id: string, title: string}>> {
    try {
      const eventsQuery = query(collection(db, 'events'), orderBy('startDate', 'desc'));
      const querySnapshot = await getDocs(eventsQuery);
      
      const eventsList = querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          title: data.title || data.name || `Event ${doc.id.substring(0, 8)}`
        };
      });

      // If no events found, return sample events for testing
      if (eventsList.length === 0) {
        return [
          { id: 'sample-1', title: 'Music Festival 2025' },
          { id: 'sample-2', title: 'Tech Conference 2025' },
          { id: 'sample-3', title: 'Art Exhibition 2025' }
        ];
      }

      return eventsList;
    } catch (error) {
      console.error('Error fetching events:', error);
      // Return sample events if Firebase fails
      return [
        { id: 'sample-1', title: 'Music Festival 2025' },
        { id: 'sample-2', title: 'Tech Conference 2025' },
        { id: 'sample-3', title: 'Art Exhibition 2025' }
      ];
    }
  }
}