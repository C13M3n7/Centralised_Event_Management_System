import { db } from '$lib/firebase';
import { addDoc, collection, deleteDoc, doc, getDocs, increment, orderBy, query, updateDoc, where } from 'firebase/firestore';
import type { PromoCode, PromoCodeUsage } from '../types/promoCode';

export class PromoCodeService {
  static readonly COLLECTION = 'promocodes';
  static readonly USAGE_COLLECTION = 'promocode_usage';

  // Helper to remove undefined fields (Firestore doesn't allow undefined values)
  private static pruneUndefined<T extends Record<string, any>>(obj: T): T {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) out[k] = v;
    }
    return out as T;
  }

  // Create a new promo code
  static async createPromoCode(
    promoCode: Omit<PromoCode, 'id' | 'createdAt' | 'updatedAt' | 'usedCount'>
  ): Promise<string> {
    try {
      const now = new Date().toISOString();
      const clean = this.pruneUndefined(promoCode as any);
      const docRef = await addDoc(collection(db, this.COLLECTION), {
        ...clean,
        code: promoCode.code.toUpperCase(),
        usedCount: 0,
        createdAt: now,
        updatedAt: now
      });
      return docRef.id;
    } catch (error) {
      console.error('Error creating promo code:', error);
      throw new Error('Failed to create promo code');
    }
  }

  // Update an existing promo code
  static async updatePromoCode(id: string, updates: Partial<PromoCode>): Promise<void> {
    try {
      const docRef = doc(db, this.COLLECTION, id);
      const clean = this.pruneUndefined(updates as any);
      await updateDoc(docRef, { ...clean, updatedAt: new Date().toISOString() });
    } catch (error) {
      console.error('Error updating promo code:', error);
      throw new Error('Failed to update promo code');
    }
  }

  // Delete a promo code
  static async deletePromoCode(id: string): Promise<void> {
    try {
      const docRef = doc(db, this.COLLECTION, id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error('Error deleting promo code:', error);
      throw new Error('Failed to delete promo code');
    }
  }

  // Admin: list all promo codes
  static async getAllPromoCodes(): Promise<PromoCode[]> {
    try {
      const q = query(collection(db, this.COLLECTION), orderBy('createdAt', 'desc'));
      const qs = await getDocs(q);
      return qs.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCode);
    } catch (error) {
      console.error('Error fetching promo codes:', error);
      if (error instanceof Error && error.message.includes('permission')) {
        return [];
      }
      throw new Error('Failed to fetch promo codes');
    }
  }

  // Vendor: list vendor-scoped promo codes with fallback (no index)
  static async getVendorPromoCodes(vendorId: string): Promise<PromoCode[]> {
    try {
      try {
        const q1 = query(
          collection(db, this.COLLECTION),
          where('vendorId', '==', vendorId),
          orderBy('createdAt', 'desc')
        );
        const snap1 = await getDocs(q1);
        return snap1.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCode);
      } catch (_indexErr) {
        // Fallback: no orderBy to avoid composite index requirement
        const q2 = query(collection(db, this.COLLECTION), where('vendorId', '==', vendorId));
        const snap2 = await getDocs(q2);
        const items = snap2.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCode);
        return items
          .filter((p) => (p as any).applicationType === 'fnb' || (p as any).applicationType === 'both')
          .sort((a, b) => new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime());
      }
    } catch (error) {
      console.error('Error fetching vendor promo codes:', error);
      if (error instanceof Error && (error.message.includes('permission') || error.message.includes('Missing or insufficient permissions'))) {
        return [];
      }
      throw new Error('Failed to fetch vendor promo codes');
    }
  }

  // Active promo codes
  static async getActivePromoCodes(): Promise<PromoCode[]> {
    try {
      const q = query(collection(db, this.COLLECTION), where('isActive', '==', true), orderBy('createdAt', 'desc'));
      const qs = await getDocs(q);
      return qs.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCode);
    } catch (error) {
      console.error('Error fetching active promo codes:', error);
      throw new Error('Failed to fetch active promo codes');
    }
  }

  // Validate a promo code for F&B checkout
  static async validatePromoCode(
    code: string,
    userId: string,
    orderValue: number,
    vendorId?: string,
    eventId?: string
  ): Promise<{ isValid: boolean; discount: number; promoCode?: PromoCode; error?: string }> {
    try {
      const q = query(
        collection(db, this.COLLECTION),
        where('code', '==', code.toUpperCase()),
        where('isActive', '==', true)
      );
      const qs = await getDocs(q);
      if (qs.empty) return { isValid: false, discount: 0, error: 'Invalid promo code' };

      const promoDoc = qs.docs[0];
      const promo = promoDoc.data() as PromoCode;
      const appType = (promo as any).applicationType as string | undefined;
      if (appType && appType !== 'both' && appType !== 'fnb') {
        return { isValid: false, discount: 0, error: 'This promo is not applicable to F&B orders' };
      }

      // Enforce user-assigned promos
      if ((promo as any).assignedToUserId && (promo as any).assignedToUserId !== userId) {
        return { isValid: false, discount: 0, error: 'Promo code not valid for this account' };
      }

      // Expiry
      if (promo.expiryDate && new Date(promo.expiryDate) < new Date()) {
        return { isValid: false, discount: 0, error: 'This promo code has expired' };
      }

      // Flash sale window
      if ((promo as any).promoKind === 'flash') {
        const now = new Date();
        const start = (promo as any).flashStartAt ? new Date(String((promo as any).flashStartAt)) : undefined;
        const end = (promo as any).flashEndAt ? new Date(String((promo as any).flashEndAt)) : undefined;
        if (start && start > now) {
          return { isValid: false, discount: 0, error: 'Flash sale not started' };
        }
        if (end && end < now) {
          return { isValid: false, discount: 0, error: 'Flash sale ended' };
        }
      }

      // Usage cap
      if (promo.usageLimit && promo.usedCount >= promo.usageLimit) {
        return { isValid: false, discount: 0, error: 'This promo code has reached its usage limit' };
      }

      // One-time per user
      if (promo.oneTimePerUser) {
        const uq = query(
          collection(db, this.USAGE_COLLECTION),
          where('userId', '==', userId),
          where('promoCodeId', '==', promoDoc.id)
        );
        const uqs = await getDocs(uq);
        if (!uqs.empty) return { isValid: false, discount: 0, error: 'You have already used this promo code' };
      }

      // Minimum order
      if (promo.minOrderValue && orderValue < promo.minOrderValue) {
        return { isValid: false, discount: 0, error: `Minimum order value of RM${promo.minOrderValue.toFixed(2)} required` };
      }

      // Vendor/event restrictions
      // If the promo is user-assigned (audience: 'user' and assignedToUserId matches), allow across vendors
      const isUserAssigned = Boolean((promo as any).assignedToUserId) && (promo as any).assignedToUserId === userId;
      if (!isUserAssigned) {
        if (promo.vendorId && vendorId && promo.vendorId !== vendorId) {
          return { isValid: false, discount: 0, error: 'This promo code is not valid for this vendor' };
        }
      }
      if (promo.eventId && eventId && promo.eventId !== eventId) {
        return { isValid: false, discount: 0, error: 'This promo code is not valid for this event' };
      }

      // First-time purchase check
      if ((promo as any).promoKind === 'first_time') {
        try {
          const { getDocs, collection, query, where } = await import('firebase/firestore');
          const qTickets = query(collection(db, 'payments'), where('userId', '==', userId), where('status', 'in', ['paid', 'completed']));
          const qFnb = query(collection(db, 'fnbpayment'), where('userId', '==', userId), where('status', 'in', ['paid', 'completed']));
          const [snapTickets, snapFnb] = await Promise.all([getDocs(qTickets), getDocs(qFnb)]);
          if (!snapTickets.empty || !snapFnb.empty) {
            return { isValid: false, discount: 0, error: 'Promo only for first-time purchase' };
          }
        } catch (_e) {
          return { isValid: false, discount: 0, error: 'Unable to verify first-time purchase status' };
        }
      }

      // Next-purchase campaign artifacts must be assigned to user
      if ((promo as any).promoKind === 'next_purchase' && (promo as any).assignedToUserId !== userId) {
        return { isValid: false, discount: 0, error: 'Promo code not valid for this account' };
      }

      // Calculate discount
      let discount = 0;
      if (promo.discountType === 'percentage') {
        discount = orderValue * (promo.discountValue / 100);
        if (promo.maxDiscount) discount = Math.min(discount, promo.maxDiscount);
      } else if (promo.discountType === 'fixed') {
        discount = promo.discountValue;
      }
      discount = Math.min(discount, orderValue);

      return { isValid: true, discount, promoCode: { id: promoDoc.id, ...(promo as any) } };
    } catch (error) {
      console.error('Error validating promo code:', error);
      return { isValid: false, discount: 0, error: 'Failed to validate promo code. Please try again.' };
    }
  }

  // Check code availability
  static async isCodeAvailable(code: string): Promise<boolean> {
    try {
      const q = query(collection(db, this.COLLECTION), where('code', '==', code.toUpperCase()));
      const qs = await getDocs(q);
      return qs.empty;
    } catch (error) {
      console.error('Error checking code availability:', error);
      throw new Error('Failed to check code availability');
    }
  }

  // Record usage and increment counters
  static async recordPromoCodeUsage(
    promoCodeId: string,
    promoCode: string,
    userId: string,
    orderId: string,
    discountAmount: number,
    isOneTimeUse: boolean = false
  ): Promise<void> {
    try {
      await addDoc(collection(db, this.USAGE_COLLECTION), {
        promoCodeId,
        promoCode: promoCode.toUpperCase(),
        userId,
        orderId,
        discountAmount,
        usedAt: new Date().toISOString()
      });

      if (isOneTimeUse) {
        try {
          const { UserPromoService } = await import('$features/shared/services/userPromoService');
          await UserPromoService.removeUserPromo(userId, promoCodeId);
        } catch (userPromoError) {
          console.warn('Failed to remove user promo (non-critical):', userPromoError);
        }
      }

      const promoDocRef = doc(db, this.COLLECTION, promoCodeId);
      await updateDoc(promoDocRef, { usedCount: increment(1), updatedAt: new Date().toISOString() });
    } catch (error) {
      console.error('Error recording promo code usage:', error);
      throw new Error('Failed to record promo code usage');
    }
  }

  // Admin: usage list for a promo
  static async getPromoCodeUsage(promoCodeId: string): Promise<PromoCodeUsage[]> {
    try {
      const q = query(
        collection(db, this.USAGE_COLLECTION),
        where('promoCodeId', '==', promoCodeId),
        orderBy('usedAt', 'desc')
      );
      const qs = await getDocs(q);
      return qs.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCodeUsage);
    } catch (error) {
      console.error('Error fetching promo code usage:', error);
      throw new Error('Failed to fetch promo code usage');
    }
  }

  // User: usage history
  static async getUserPromoCodeUsage(userId: string): Promise<PromoCodeUsage[]> {
    try {
      const q = query(collection(db, this.USAGE_COLLECTION), where('userId', '==', userId), orderBy('usedAt', 'desc'));
      const qs = await getDocs(q);
      return qs.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCodeUsage);
    } catch (error) {
      console.error('Error fetching user promo code usage:', error);
      throw new Error('Failed to fetch user promo code usage');
    }
  }

  // Code generators (events)
  static generateEventPromoCode(eventTitle: string, discountValue: number, discountType: 'percentage' | 'fixed'): string {
    const cleanTitle = eventTitle.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '').toUpperCase().substring(0, 8);
    if (discountType === 'percentage') return `${cleanTitle}${discountValue}`;
    return `${cleanTitle}${discountValue}OFF`;
  }

  static generateEventThemedCode(
    eventTitle: string,
    category: string,
    discountValue: number,
    discountType: 'percentage' | 'fixed'
  ): string[] {
    const suggestions: string[] = [];
    const cleanTitle = eventTitle
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .map((w) => w.toUpperCase())
      .slice(0, 2);
    const titleKey = cleanTitle.join('');

    if (discountType === 'percentage') {
      suggestions.push(
        `${titleKey}${discountValue}`,
        `SAVE${discountValue}${titleKey}`,
        `${discountValue}OFF${titleKey}`,
        `EARLY${discountValue}`,
        `VIP${discountValue}DEAL`,
        `${titleKey.substring(0, 6)}${discountValue}`
      );
      const categoryMap: Record<string, string[]> = {
        music: ['BEAT', 'TUNE', 'ROCK', 'VIBE', 'SOUND'],
        concert: ['STAGE', 'LIVE', 'SHOW', 'PERF', 'VENUE'],
        festival: ['FEST', 'PARTY', 'CROWD', 'EVENT', 'FUN'],
        sports: ['GAME', 'WIN', 'TEAM', 'PLAY', 'MATCH'],
        theater: ['DRAMA', 'STAGE', 'ACT', 'SCENE', 'PLAY'],
        conference: ['LEARN', 'MEET', 'TALK', 'PROF', 'BIZ'],
        workshop: ['SKILL', 'LEARN', 'GROW', 'DEV', 'TRAIN']
      };
      const words = categoryMap[category.toLowerCase()] || ['EVENT', 'SPECIAL', 'DEAL'];
      words.forEach((w) => suggestions.push(`${w}${discountValue}`));
    } else {
      suggestions.push(
        `${titleKey}${discountValue}OFF`,
        `SAVE${discountValue}NOW`,
        `${discountValue}DOLLAR`,
        `CASH${discountValue}`,
        `${titleKey.substring(0, 5)}${discountValue}$`
      );
    }

    const today = new Date();
    const month = today.toLocaleString('default', { month: 'short' }).toUpperCase();
    const isWeekend = today.getDay() === 0 || today.getDay() === 6;
    if (discountType === 'percentage') {
      suggestions.push(`${month}${discountValue}`);
      if (isWeekend) suggestions.push(`WEEKEND${discountValue}`);
    }
    return [...new Set(suggestions)].slice(0, 8);
  }

  // Event-specific
  static async getEventPromoCodes(eventId: string): Promise<PromoCode[]> {
    try {
      const q = query(
        collection(db, this.COLLECTION),
        where('eventId', '==', eventId),
        where('applicationType', 'in', ['event_tickets', 'both']),
        orderBy('createdAt', 'desc')
      );
      const qs = await getDocs(q);
      return qs.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as PromoCode);
    } catch (error) {
      console.error('Error fetching event promo codes:', error);
      throw new Error('Failed to fetch event promo codes');
    }
  }
}
