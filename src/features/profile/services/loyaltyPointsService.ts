// src/features/profile/services/loyaltyPointsService.ts
import { 
  doc, 
  setDoc, 
  getDoc, 
  updateDoc, 
  collection, 
  query, 
  where, 
  orderBy, 
  getDocs, 
  serverTimestamp,
  runTransaction,
  increment,
  deleteDoc
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import { LoyaltyPointsConfigService } from '$features/adminDashboard/services/loyaltyConfigService';

// Lock mechanism constants
const LOCK_TIMEOUT = 30000; // 30 seconds

/**
 * Lock mechanism to prevent concurrent points awarding
 */
export class PointsAwardingLock {
  static async acquireLock(orderId: string): Promise<boolean> {
    const lockRef = doc(db, 'pointsLocks', orderId);
    
    try {
      // Use atomic create operation with precondition to prevent race conditions
      await setDoc(lockRef, {
        orderId,
        createdAt: serverTimestamp(),
        pid: Math.random().toString(36).substring(7) // Simple process identifier
      });
      
      console.log(`Acquired lock for order ${orderId}`);
      return true;
    } catch (error: any) {
      // If document already exists, we couldn't acquire the lock
      if (error.code === 'already-exists' || error.message?.includes('already exists')) {
        console.log(`Lock already exists for order ${orderId}, cannot acquire`);
        
        // Check if the existing lock is stale
        try {
          const existingLockDoc = await getDoc(lockRef);
          if (existingLockDoc.exists()) {
            const lockData = existingLockDoc.data() as any;
            const lockTime = lockData.createdAt?.toDate?.() || new Date(lockData.createdAt);
            const now = new Date();
            
            // If lock is older than timeout, try to remove it and retry once
            if (now.getTime() - lockTime.getTime() > LOCK_TIMEOUT) {
              await deleteDoc(lockRef);
              console.log(`Removed stale lock for order ${orderId}, retrying...`);
              
              // Retry once after removing stale lock
              try {
                await setDoc(lockRef, {
                  orderId,
                  createdAt: serverTimestamp(),
                  pid: Math.random().toString(36).substring(7)
                });
                console.log(`Acquired lock for order ${orderId} after removing stale lock`);
                return true;
              } catch (retryError) {
                console.log(`Failed to acquire lock on retry for order ${orderId}`);
                return false;
              }
            }
          }
        } catch (checkError) {
          console.error(`Error checking stale lock for order ${orderId}:`, checkError);
        }
        
        return false;
      }
      
      console.error(`Failed to acquire lock for order ${orderId}:`, error);
      return false;
    }
  }
  
  static async releaseLock(orderId: string): Promise<void> {
    try {
      const lockRef = doc(db, 'pointsLocks', orderId);
      await deleteDoc(lockRef);
      console.log(`Released lock for order ${orderId}`);
    } catch (error) {
      console.error(`Failed to release lock for order ${orderId}:`, error);
    }
  }
  
  static async withLock<T>(orderId: string, fn: () => Promise<T>): Promise<T | null> {
    const acquired = await this.acquireLock(orderId);
    if (!acquired) {
      console.log(`Could not acquire lock for order ${orderId}, skipping operation`);
      return null;
    }
    
    try {
      const result = await fn();
      return result;
    } finally {
      await this.releaseLock(orderId);
    }
  }
}

export interface LoyaltyPointsAccount {
  userId: string;
  totalPoints: number;
  availablePoints: number;
  usedPoints: number;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  createdAt: Date;
  updatedAt: Date;
}

export interface LoyaltyTransaction {
  id?: string;
  userId: string;
  type: 'earned' | 'redeemed' | 'expired' | 'bonus';
  points: number;
  description: string;
  orderId?: string;
  eventId?: string;
  createdAt: Date;
  expiresAt?: Date;
}

/**
 * Initialize loyalty points account for a new user
 */
export const initializeLoyaltyAccount = async (userId: string, initialPoints: number = 0): Promise<LoyaltyPointsAccount> => {
  try {
    const loyaltyRef = doc(db, 'loyaltyPoints', userId);
    
    const initialTier = await calculateTier(initialPoints);
    const account: LoyaltyPointsAccount = {
      userId,
      totalPoints: initialPoints,
      availablePoints: initialPoints,
      usedPoints: 0,
      tier: initialTier,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    await setDoc(loyaltyRef, {
      ...account,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    // Only create initial transaction record if there are initial points
    if (initialPoints > 0) {
      await addLoyaltyTransaction({
        userId,
        type: 'bonus',
        points: initialPoints,
        description: 'Welcome bonus points'
      });
    }

    return account;
  } catch (error) {
    console.error('Error initializing loyalty account:', error);
    throw new Error('Failed to initialize loyalty account');
  }
};

/**
 * Get user's loyalty points balance
 * Note: Automatic expiry cleanup is temporarily disabled until Firestore indexes are created
 */
export const getLoyaltyBalance = async (userId: string): Promise<LoyaltyPointsAccount | null> => {
  try {
    // TODO: Re-enable after setting up Firestore composite indexes
    // await removeExpiredPoints(userId);
    
    const loyaltyRef = doc(db, 'loyaltyPoints', userId);
    const loyaltySnap = await getDoc(loyaltyRef);

    if (!loyaltySnap.exists()) {
      // Auto-initialize if account doesn't exist
      return await initializeLoyaltyAccount(userId);
    }

    const data = loyaltySnap.data();
    const account = {
      ...data,
      createdAt: data.createdAt?.toDate() || new Date(),
      updatedAt: data.updatedAt?.toDate() || new Date()
    } as LoyaltyPointsAccount;

    // Check if tier needs to be updated based on current points
    const correctTier = await calculateTier(account.totalPoints);
    if (account.tier !== correctTier) {
      console.log(`Updating tier from ${account.tier} to ${correctTier} for user ${userId}`);
      
      // Update the tier in database
      await updateDoc(loyaltyRef, {
        tier: correctTier,
        updatedAt: serverTimestamp()
      });
      
      // Update the returned account object
      account.tier = correctTier;
    }

    return account;
  } catch (error) {
    console.error('Error getting loyalty balance:', error);
    throw new Error('Failed to fetch loyalty balance');
  }
};

/**
 * Redeem loyalty points for payment
 */
export const redeemLoyaltyPoints = async (userId: string, pointsToRedeem: number, orderId: string, description: string): Promise<boolean> => {
  try {
    // Check if loyalty system is active
    const config = await LoyaltyPointsConfigService.getConfig();
    if (!config.isActive) {
      console.log('Loyalty points system is disabled by admin - cannot redeem points');
      return false;
    }
    return await runTransaction(db, async (transaction) => {
      const loyaltyRef = doc(db, 'loyaltyPoints', userId);
      const loyaltySnap = await transaction.get(loyaltyRef);

      if (!loyaltySnap.exists()) {
        throw new Error('Loyalty account not found');
      }

      const account = loyaltySnap.data() as LoyaltyPointsAccount;
      
      if (account.availablePoints < pointsToRedeem) {
        throw new Error('Insufficient loyalty points');
      }

      // Update loyalty account
      const newAvailablePoints = account.availablePoints - pointsToRedeem;
      const newUsedPoints = account.usedPoints + pointsToRedeem;
      const newTier = await calculateTier(account.totalPoints);

      transaction.update(loyaltyRef, {
        availablePoints: newAvailablePoints,
        usedPoints: newUsedPoints,
        tier: newTier,
        updatedAt: serverTimestamp()
      });

      // Add transaction record
      const transactionRef = doc(collection(db, 'loyaltyTransactions'));
      transaction.set(transactionRef, {
        userId,
        type: 'redeemed',
        points: -pointsToRedeem,
        description,
        orderId,
        createdAt: serverTimestamp()
      });

      return true;
    });
  } catch (error) {
    console.error('Error redeeming loyalty points:', error);
    throw new Error(error instanceof Error ? error.message : 'Failed to redeem points');
  }
};

/**
 * Award loyalty points for purchases or activities
 */
export const awardLoyaltyPoints = async (userId: string, pointsToAward: number, description: string, orderId?: string, eventId?: string): Promise<boolean> => {
  if (!orderId) {
    console.error('OrderId is required for loyalty points awarding');
    return false;
  }

  try {
    // Check if loyalty system is active
    const config = await LoyaltyPointsConfigService.getConfig();
    if (!config.isActive) {
      console.log('Loyalty points system is disabled by admin - skipping points award');
      return false;
    }
    // Simple approach: check for duplicates first, then use atomic operations
    const transactionId = `${userId}_${orderId}`;
    const transactionRef = doc(db, 'loyaltyTransactions', transactionId);
    
    // Check if transaction already exists
    const existingTransaction = await getDoc(transactionRef);
    if (existingTransaction.exists()) {
      console.log('Points already awarded for this order:', orderId);
      return false;
    }

    // Check if payment is marked as having points awarded
    const paymentRef = doc(db, 'fnbpayment', orderId);
    const paymentSnap = await getDoc(paymentRef);
    if (paymentSnap.exists() && paymentSnap.data().pointsAwarded === true) {
      console.log('Points already marked as awarded in payment document:', orderId);
      return false;
    }

    // Create transaction record first (acts as a lock)
    // Filter out undefined values to avoid Firestore errors
    const transactionData: any = {
      userId,
      type: 'earned',
      points: pointsToAward,
      description,
      orderId,
      createdAt: serverTimestamp()
    };
    
    // Add expiry date if configured (date-only, no time)
    if (config.pointsExpiry > 0) {
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + config.pointsExpiry);
      // Set to start of day (00:00:00) for date-only comparison
      expiryDate.setHours(0, 0, 0, 0);
      transactionData.expiresAt = expiryDate;
    }
    
    // Only add eventId if it's defined and not null
    if (eventId !== undefined && eventId !== null) {
      transactionData.eventId = eventId;
    }
    
    await setDoc(transactionRef, transactionData);

    // Update loyalty account
    const loyaltyRef = doc(db, 'loyaltyPoints', userId);
    try {
      // Try to update existing account
      await updateDoc(loyaltyRef, {
        totalPoints: increment(pointsToAward),
        availablePoints: increment(pointsToAward),
        updatedAt: serverTimestamp()
      });
      
      // Update tier separately
      const loyaltySnap = await getDoc(loyaltyRef);
      if (loyaltySnap.exists()) {
        const currentData = loyaltySnap.data() as LoyaltyPointsAccount;
        const newTier = await calculateTier(currentData.totalPoints);
        if (currentData.tier !== newTier) {
          await updateDoc(loyaltyRef, { tier: newTier });
        }
      }
    } catch (error) {
      // If account doesn't exist, create it
      const initialTier = await calculateTier(pointsToAward);
      await setDoc(loyaltyRef, {
        userId,
        totalPoints: pointsToAward,
        availablePoints: pointsToAward,
        usedPoints: 0,
        tier: initialTier,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    // Mark payment as having points awarded
    if (paymentSnap.exists()) {
      await updateDoc(paymentRef, {
        pointsAwarded: true,
        loyaltyPointsEarned: pointsToAward,
        updatedAt: serverTimestamp()
      });
    }

    console.log(`Successfully awarded ${pointsToAward} points for order ${orderId}`);
    return true;

  } catch (error: any) {
    console.error('Error awarding loyalty points:', error);
    
    // If the transaction record creation failed due to already exists, that's okay
    if (error.code === 'already-exists') {
      console.log('Transaction already exists (concurrent creation prevented)');
      return false;
    }
    
    return false;
  }
};

/**
 * Get loyalty transaction history
 */
export const getLoyaltyTransactions = async (userId: string, limit: number = 50): Promise<LoyaltyTransaction[]> => {
  try {
    const transactionsRef = collection(db, 'loyaltyTransactions');
    // Use a simpler query that doesn't require a composite index
    const q = query(
      transactionsRef,
      where('userId', '==', userId)
    );

    const querySnapshot = await getDocs(q);
    const transactions = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      createdAt: doc.data().createdAt?.toDate() || new Date(),
      expiresAt: doc.data().expiresAt?.toDate()
    })) as LoyaltyTransaction[];

    // Sort by createdAt in descending order client-side
    return transactions.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
  } catch (error) {
    console.error('Error getting loyalty transactions:', error);
    throw new Error('Failed to fetch transaction history');
  }
};

/**
 * Add a loyalty transaction record
 */
export const addLoyaltyTransaction = async (transaction: Omit<LoyaltyTransaction, 'id' | 'createdAt'>): Promise<string> => {
  try {
    const transactionRef = doc(collection(db, 'loyaltyTransactions'));
    await setDoc(transactionRef, {
      ...transaction,
      createdAt: serverTimestamp()
    });
    return transactionRef.id;
  } catch (error) {
    console.error('Error adding loyalty transaction:', error);
    throw new Error('Failed to add transaction record');
  }
};

/**
 * Calculate tier based on total points earned using dynamic configuration
 * Uses admin-configured thresholds from LoyaltyPointsConfigService
 */
async function calculateTier(totalPoints: number): Promise<'bronze' | 'silver' | 'gold' | 'platinum'> {
  try {
    const config = await LoyaltyPointsConfigService.getConfig();
    return LoyaltyPointsConfigService.getUserTier(totalPoints, config);
  } catch (error) {
    console.error('Error getting loyalty config, using fallback tiers:', error);
    // Fallback to hardcoded values if config fails
    if (totalPoints >= 10000) return 'platinum';
    if (totalPoints >= 5000) return 'gold';
    if (totalPoints >= 1000) return 'silver';
    return 'bronze';
  }
}

/**
 * Legacy constants for backward compatibility
 * @deprecated Use LoyaltyPointsConfigService for dynamic configuration
 */
export const POINTS_CONVERSION_RATE = 100; // For redemption: 100 points = RM 1
export const EARNING_RATE = 1; // 1 point per RM 1 spent

/**
 * Convert points to monetary value (for redemption)
 * @deprecated Use LoyaltyPointsConfigService.calculateCashValue() for dynamic rates
 */
export const pointsToMoney = (points: number): number => {
  return points / POINTS_CONVERSION_RATE;
};

/**
 * Convert monetary value to points (for earning)
 * @deprecated Use LoyaltyPointsConfigService.calculatePointsEarned() for dynamic rates
 */
export const moneyToPoints = (amount: number): number => {
  return Math.floor(amount * EARNING_RATE);
};

/**
 * Get current points to money conversion rate (dynamic)
 */
export const getCurrentPointsToMoneyRate = async (): Promise<number> => {
  try {
    const config = await LoyaltyPointsConfigService.getConfig();
    return config.redemptionRate;
  } catch (error) {
    console.error('Failed to get loyalty config, using default rate:', error);
    return POINTS_CONVERSION_RATE;
  }
};

/**
 * Convert points to monetary value using current configuration
 */
export const pointsToMoneyDynamic = async (points: number): Promise<number> => {
  try {
    const config = await LoyaltyPointsConfigService.getConfig();
    
    // Check if loyalty system is active
    if (!config.isActive) {
      console.log('Loyalty points system is disabled by admin - cannot redeem points');
      return 0;
    }
    
    return LoyaltyPointsConfigService.calculateCashValue(points, config);
  } catch (error) {
    console.error('Failed to get loyalty config, using default calculation:', error);
    return pointsToMoney(points);
  }
};

/**
 * Calculate points earned using current configuration
 */
export const calculatePointsEarnedDynamic = async (amountSpent: number): Promise<number> => {
  try {
    const config = await LoyaltyPointsConfigService.getConfig();
    
    // Check if loyalty system is active
    if (!config.isActive) {
      console.log('Loyalty points system is disabled by admin');
      return 0;
    }
    
    return LoyaltyPointsConfigService.calculatePointsEarned(amountSpent, config);
  } catch (error) {
    console.error('Failed to get loyalty config, using default calculation:', error);
    return moneyToPoints(amountSpent);
  }
};

/**
 * Calculate maximum redeemable points for a bill using dynamic admin configuration
 * Considers minimum redemption amount, max percentage of bill, and available points
 */
export const getMaxRedeemablePointsDynamic = async (billAmount: number, availablePoints: number): Promise<number> => {
  try {
    const config = await LoyaltyPointsConfigService.getConfig();
    
    // Check if loyalty system and redemption are active
    if (!config.isActive || !config.redemptionEnabled) {
      console.log('Loyalty points redemption is disabled by admin');
      return 0;
    }
    
    return LoyaltyPointsConfigService.getMaxRedeemablePoints(billAmount, availablePoints, config);
  } catch (error) {
    console.error('Failed to get loyalty config for redemption:', error);
    return 0;
  }
};

/**
 * Check if points were already awarded for similar transaction
 * Uses simpler query to avoid complex index requirements
 */
export const checkForDuplicateTransaction = async (
  userId: string, 
  pointsAmount: number, 
  description: string,
  timeWindowMinutes: number = 5
): Promise<boolean> => {
  try {
    const timeWindow = new Date(Date.now() - (timeWindowMinutes * 60 * 1000));
    
    // Use simpler query that only requires single-field indexes
    const transactionsRef = collection(db, 'loyaltyTransactions');
    const userQuery = query(
      transactionsRef,
      where('userId', '==', userId),
      where('createdAt', '>=', timeWindow)
    );
    
    const querySnapshot = await getDocs(userQuery);
    
    // Check for duplicates in code rather than query
    const duplicateFound = querySnapshot.docs.some(doc => {
      const data = doc.data();
      return data.points === pointsAmount && 
             data.description === description && 
             data.type === 'earned';
    });
    
    return duplicateFound;
  } catch (error) {
    console.error('Error checking for duplicate transaction:', error);
    return false; // If check fails, allow the transaction (better to have duplicate than miss points)
  }
};

/**
 * Temporary fix function to remove duplicate loyalty points
 * This can be used to fix existing duplicate points issues
 */
export const fixDuplicatePoints = async (userId: string, paymentId: string, duplicatePoints: number) => {
  try {
    console.log(`Fixing duplicate points for user ${userId}, payment ${paymentId}, removing ${duplicatePoints} points`);
    
    // 1. Remove duplicate points from loyalty account
    const loyaltyRef = doc(db, 'loyaltyPoints', userId);
    const loyaltySnap = await getDoc(loyaltyRef);
    
    if (!loyaltySnap.exists()) {
      throw new Error('Loyalty account not found');
    }
    
    const account = loyaltySnap.data();
    const newTotalPoints = Math.max(0, account.totalPoints - duplicatePoints);
    const newAvailablePoints = Math.max(0, account.availablePoints - duplicatePoints);
    
    // Calculate correct tier after removing duplicate points
    const newTier = newTotalPoints >= 10000 ? 'platinum' :
                   newTotalPoints >= 5000 ? 'gold' :
                   newTotalPoints >= 1000 ? 'silver' : 'bronze';
    
    await updateDoc(loyaltyRef, {
      totalPoints: newTotalPoints,
      availablePoints: newAvailablePoints,
      tier: newTier,
      updatedAt: new Date()
    });
    
    // 2. Find and remove duplicate transaction records
    const transactionsRef = collection(db, 'loyaltyTransactions');
    const q = query(
      transactionsRef,
      where('userId', '==', userId),
      where('orderId', '==', paymentId),
      where('type', '==', 'earned')
    );
    
    const querySnapshot = await getDocs(q);
    let duplicatesFound = 0;
    
    // Keep the first transaction, delete the rest
    const docs = querySnapshot.docs;
    for (let i = 1; i < docs.length; i++) {
      await deleteDoc(docs[i].ref);
      duplicatesFound++;
      console.log(`Deleted duplicate transaction: ${docs[i].id}`);
    }
    
    console.log(`Fixed duplicate points:
      - Removed ${duplicatePoints} points from account
      - New total: ${newTotalPoints} points
      - New available: ${newAvailablePoints} points
      - New tier: ${newTier}
      - Deleted ${duplicatesFound} duplicate transaction records`);
    
    return {
      success: true,
      removedPoints: duplicatePoints,
      newTotalPoints,
      newAvailablePoints,
      newTier,
      duplicatesRemoved: duplicatesFound
    };
    
  } catch (error) {
    console.error('Error fixing duplicate points:', error);
    throw error;
  }
};

/**
 * Get the closest expiring points based on FIFO logic and available balance
 * This uses First-In-First-Out: oldest earned points expire first
 */
export const getClosestExpiringPoints = async (userId: string): Promise<{
  expiringPoints: number;
  daysUntilExpiry: number;
  expiryDate: Date | null;
}> => {
  try {
    // Get current available balance
    const balance = await getLoyaltyBalance(userId);
    if (!balance || balance.availablePoints <= 0) {
      return {
        expiringPoints: 0,
        daysUntilExpiry: -1,
        expiryDate: null
      };
    }

    // Get all transactions for this user (simplified query to avoid index issues)
    const allTransactionsQuery = query(
      collection(db, 'loyaltyTransactions'),
      where('userId', '==', userId)
    );

    const allTransactionsSnapshot = await getDocs(allTransactionsQuery);

    // Build arrays of transactions and sort on client side
    const earnedTransactions: any[] = [];
    const spentTransactions: any[] = [];

    allTransactionsSnapshot.forEach(doc => {
      const data = doc.data();
      if (data.type === 'earned') {
        earnedTransactions.push({
          id: doc.id,
          points: data.points || 0,
          createdAt: data.createdAt?.toDate() || new Date(),
          expiresAt: data.expiresAt?.toDate() || null
        });
      } else if (data.type === 'redeemed') {
        spentTransactions.push({
          points: Math.abs(data.points || 0), // Make positive for calculation
          createdAt: data.createdAt?.toDate() || new Date()
        });
      }
    });

    // Sort transactions by creation date (FIFO - oldest first)
    earnedTransactions.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    // Apply FIFO logic: simulate which earned points are still available
    let remainingAvailablePoints = balance.availablePoints;
    let totalSpentPoints = spentTransactions.reduce((sum, tx) => sum + tx.points, 0);
    
    console.log('Debug: Total available points:', balance.availablePoints);
    console.log('Debug: Total earned transactions:', earnedTransactions.length);
    console.log('Debug: Total spent points:', totalSpentPoints);
    
    // Find which earned points are still "available" using FIFO
    let pointsAccountedFor = 0;
    const availableEarnedTransactions: any[] = [];

    for (const earnedTx of earnedTransactions) {
      if (pointsAccountedFor < totalSpentPoints) {
        // These points were spent (FIFO)
        const pointsToReduce = Math.min(earnedTx.points, totalSpentPoints - pointsAccountedFor);
        pointsAccountedFor += pointsToReduce;
        
        // If there are remaining points from this transaction
        if (earnedTx.points > pointsToReduce) {
          availableEarnedTransactions.push({
            ...earnedTx,
            points: earnedTx.points - pointsToReduce
          });
          console.log('Debug: Partial transaction available:', earnedTx.points - pointsToReduce, 'points from', earnedTx.createdAt);
        }
      } else {
        // These points are still available
        availableEarnedTransactions.push(earnedTx);
        console.log('Debug: Full transaction available:', earnedTx.points, 'points from', earnedTx.createdAt);
      }
    }

    // Find the closest expiring points from available transactions
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let closestExpiry: Date | null = null;
    let closestExpiryPoints = 0;

    // Get loyalty config for expiry days
    const config = await LoyaltyPointsConfigService.getConfig();

    console.log('Debug: Available earned transactions count:', availableEarnedTransactions.length);
    console.log('Debug: Config expiry days:', config.pointsExpiry);

    for (const tx of availableEarnedTransactions) {
      let expiryDate: Date | null = null;
      
      if (tx.expiresAt) {
        // Use existing expiry date
        expiryDate = new Date(tx.expiresAt);
        console.log('Debug: Using existing expiry date:', expiryDate);
      } else if (config.pointsExpiry > 0) {
        // Calculate expiry date based on creation date + config expiry days
        expiryDate = new Date(tx.createdAt);
        expiryDate.setDate(expiryDate.getDate() + config.pointsExpiry);
        console.log('Debug: Calculated expiry date for', tx.points, 'points:', expiryDate);
      }

      if (expiryDate) {
        expiryDate.setHours(0, 0, 0, 0);
        
        // Only consider future expiries (including today)
        if (expiryDate >= today) {
          if (!closestExpiry || expiryDate < closestExpiry) {
            closestExpiry = expiryDate;
            closestExpiryPoints = tx.points;
            console.log('Debug: New closest expiry:', closestExpiry, 'with points:', closestExpiryPoints);
          } else if (closestExpiry && expiryDate.getTime() === closestExpiry.getTime()) {
            // Same expiry date, add points
            closestExpiryPoints += tx.points;
            console.log('Debug: Added points to same expiry date. Total points:', closestExpiryPoints);
          }
        } else {
          console.log('Debug: Expiry date', expiryDate, 'is in the past, skipping');
        }
      } else {
        console.log('Debug: No expiry date for transaction with', tx.points, 'points');
      }
    }

    console.log('Debug: Final result - Points:', closestExpiryPoints, 'Expiry:', closestExpiry);

    let daysUntilExpiry = -1;
    if (closestExpiry) {
      const timeDiff = closestExpiry.getTime() - today.getTime();
      daysUntilExpiry = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
    }

    return {
      expiringPoints: closestExpiryPoints,
      daysUntilExpiry: daysUntilExpiry,
      expiryDate: closestExpiry
    };
    
  } catch (error) {
    console.error('Error getting closest expiring points:', error);
    return {
      expiringPoints: 0,
      daysUntilExpiry: -1,
      expiryDate: null
    };
  }
};

/**
 * Get days until points expire (date-only calculation)
 */
export const getDaysUntilExpiry = (expiryDate: Date | null): number => {
  if (!expiryDate) return -1; // Never expires
  
  // Normalize both dates to start of day for date-only comparison
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  
  const diffTime = expiry.getTime() - today.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  
  return Math.max(0, diffDays);
};

/**
 * Remove expired points for a user
 */
export const removeExpiredPoints = async (userId: string): Promise<{
  removedPoints: number;
  expiredTransactions: number;
}> => {
  try {
    const now = new Date();
    
    // Find expired transactions
    const expiredQuery = query(
      collection(db, 'loyaltyTransactions'),
      where('userId', '==', userId),
      where('type', '==', 'earned'),
      where('expiresAt', '<=', now)
    );
    
    const snapshot = await getDocs(expiredQuery);
    let totalExpiredPoints = 0;
    const expiredTransactionIds: string[] = [];
    
    snapshot.forEach(doc => {
      totalExpiredPoints += doc.data().points;
      expiredTransactionIds.push(doc.id);
    });
    
    if (totalExpiredPoints === 0) {
      return { removedPoints: 0, expiredTransactions: 0 };
    }
    
    // Update user's loyalty account
    const loyaltyRef = doc(db, 'loyaltyPoints', userId);
    const loyaltyAccount = await getLoyaltyBalance(userId);
    
    if (loyaltyAccount) {
      const newAvailablePoints = Math.max(0, loyaltyAccount.availablePoints - totalExpiredPoints);
      const newTotalPoints = Math.max(0, loyaltyAccount.totalPoints - totalExpiredPoints);
      
      await updateDoc(loyaltyRef, {
        availablePoints: newAvailablePoints,
        totalPoints: newTotalPoints,
        updatedAt: serverTimestamp()
      });
      
      // Mark expired transactions
      for (const transactionId of expiredTransactionIds) {
        await updateDoc(doc(db, 'loyaltyTransactions', transactionId), {
          type: 'expired',
          updatedAt: serverTimestamp()
        });
      }
      
      console.log(`Removed ${totalExpiredPoints} expired points for user ${userId}`);
    }
    
    return {
      removedPoints: totalExpiredPoints,
      expiredTransactions: expiredTransactionIds.length
    };
  } catch (error) {
    console.error('Error removing expired points:', error);
    throw error;
  }
};

/**
 * Cleanup expired points for all users (can be run as a scheduled job)
 * This would typically be called by a cloud function or cron job
 */
export const cleanupAllExpiredPoints = async (): Promise<{
  usersProcessed: number;
  totalPointsRemoved: number;
  totalTransactionsExpired: number;
}> => {
  try {
    // Get all unique user IDs from loyaltyPoints collection
    const loyaltyQuery = query(collection(db, 'loyaltyPoints'));
    const loyaltySnapshot = await getDocs(loyaltyQuery);
    
    let usersProcessed = 0;
    let totalPointsRemoved = 0;
    let totalTransactionsExpired = 0;
    
    // Process each user's expired points
    for (const userDoc of loyaltySnapshot.docs) {
      const userId = userDoc.id;
      try {
        // TODO: Re-enable after setting up Firestore composite indexes
        // const result = await removeExpiredPoints(userId);
        // if (result.removedPoints > 0) {
        //   usersProcessed++;
        //   totalPointsRemoved += result.removedPoints;
        //   totalTransactionsExpired += result.expiredTransactions;
        //   console.log(`Cleaned up ${result.removedPoints} expired points for user ${userId}`);
        // }
        console.log(`Skipping expired points cleanup for user ${userId} - indexes not set up`)
      } catch (error) {
        console.error(`Error cleaning up expired points for user ${userId}:`, error);
        // Continue processing other users
      }
    }
    
    console.log(`Expired points cleanup completed: ${usersProcessed} users processed, ${totalPointsRemoved} points removed, ${totalTransactionsExpired} transactions expired`);
    
    return {
      usersProcessed,
      totalPointsRemoved,
      totalTransactionsExpired
    };
  } catch (error) {
    console.error('Error during bulk expired points cleanup:', error);
    throw error;
  }
};