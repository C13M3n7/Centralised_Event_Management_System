// Admin loyalty points configuration service
import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '$lib/firebase';

export interface LoyaltyPointsConfig {
  id: string;
  // Earning Configuration
  earningRate: number; // Points earned per RM spent (e.g., 1 = 1 point per RM1)
  minimumSpend: number; // Minimum amount to earn points
  earningEnabled: boolean;
  
  // Spending Configuration  
  redemptionRate: number; // Points needed per RM1 discount (e.g., 100 = 100 points = RM1)
  minimumRedemption: number; // Minimum points required for redemption
  maxRedemptionPercentage: number; // Max % of total bill that can be paid with points
  redemptionEnabled: boolean;
  
  // Tier Configuration
  bronzeThreshold: number;
  silverThreshold: number;
  goldThreshold: number;
  platinumThreshold: number;
  
  // System Settings
  pointsExpiry: number; // Days until points expire (0 = never expire)
  bonusMultiplier: number; // Special event multiplier
  isActive: boolean;
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  lastModifiedBy: string;
}

const DEFAULT_CONFIG: Omit<LoyaltyPointsConfig, 'id' | 'createdAt' | 'updatedAt' | 'lastModifiedBy'> = {
  // Current earning: 1 point per RM1
  earningRate: 1,
  minimumSpend: 1,
  earningEnabled: true,
  
  // Current spending: 100 points = RM1
  redemptionRate: 100,
  minimumRedemption: 100,
  maxRedemptionPercentage: 50, // Max 50% of bill can be paid with points
  redemptionEnabled: true,
  
  // Current tier thresholds
  bronzeThreshold: 0,
  silverThreshold: 1000,
  goldThreshold: 5000,
  platinumThreshold: 10000,
  
  // System settings
  pointsExpiry: 0, // Never expire
  bonusMultiplier: 1,
  isActive: true
};

const CONFIG_DOC_ID = 'main';
const COLLECTION_NAME = 'loyaltyPointsConfig';

export class LoyaltyPointsConfigService {
  /**
   * Get current loyalty points configuration
   */
  static async getConfig(): Promise<LoyaltyPointsConfig> {
    try {
      const docRef = doc(db, COLLECTION_NAME, CONFIG_DOC_ID);
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        // Create default config if none exists
        const defaultConfig = {
          id: CONFIG_DOC_ID,
          ...DEFAULT_CONFIG,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastModifiedBy: 'system'
        };
        
        await setDoc(docRef, {
          ...defaultConfig,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        
        return defaultConfig;
      }
      
      const data = docSnap.data();
      return {
        ...data,
        id: docSnap.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date()
      } as LoyaltyPointsConfig;
      
    } catch (error) {
      console.error('Error getting loyalty config:', error);
      throw new Error('Failed to get loyalty points configuration');
    }
  }
  
  /**
   * Update loyalty points configuration
   */
  static async updateConfig(
    updates: Partial<Omit<LoyaltyPointsConfig, 'id' | 'createdAt' | 'updatedAt' | 'lastModifiedBy'>>,
    modifiedBy: string
  ): Promise<void> {
    try {
      const docRef = doc(db, COLLECTION_NAME, CONFIG_DOC_ID);
      
      await updateDoc(docRef, {
        ...updates,
        updatedAt: serverTimestamp(),
        lastModifiedBy: modifiedBy
      });
      
      console.log('Loyalty points configuration updated successfully');
    } catch (error) {
      console.error('Error updating loyalty config:', error);
      throw new Error('Failed to update loyalty points configuration');
    }
  }
  
  /**
   * Reset configuration to defaults
   */
  static async resetToDefaults(modifiedBy: string): Promise<void> {
    try {
      const docRef = doc(db, COLLECTION_NAME, CONFIG_DOC_ID);
      
      await setDoc(docRef, {
        id: CONFIG_DOC_ID,
        ...DEFAULT_CONFIG,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastModifiedBy: modifiedBy
      });
      
      console.log('Loyalty points configuration reset to defaults');
    } catch (error) {
      console.error('Error resetting loyalty config:', error);
      throw new Error('Failed to reset loyalty points configuration');
    }
  }
  
  /**
   * Calculate points earned based on current configuration
   */
  static calculatePointsEarned(amountSpent: number, config: LoyaltyPointsConfig): number {
    if (!config.earningEnabled || amountSpent < config.minimumSpend) {
      return 0;
    }
    
    return Math.floor(amountSpent * config.earningRate * config.bonusMultiplier);
  }
  
  /**
   * Calculate cash value of points based on current configuration
   */
  static calculateCashValue(points: number, config: LoyaltyPointsConfig): number {
    if (!config.redemptionEnabled || points < config.minimumRedemption) {
      return 0;
    }
    
    return points / config.redemptionRate;
  }
  
  /**
   * Get maximum redeemable points for a purchase
   */
  static getMaxRedeemablePoints(billAmount: number, availablePoints: number, config: LoyaltyPointsConfig): number {
    if (!config.redemptionEnabled) {
      return 0;
    }
    
    // Check if user has minimum points required for redemption
    if (availablePoints < config.minimumRedemption) {
      return 0;
    }
    
    const maxAllowedAmount = billAmount * (config.maxRedemptionPercentage / 100);
    const maxPointsByAmount = Math.floor(maxAllowedAmount * config.redemptionRate);
    
    // Allow redemption of all available points (no need to force multiples of minimum)
    // The minimum is just a threshold to start redemption, not a constraint on exact amounts
    return Math.min(maxPointsByAmount, availablePoints);
  }
  
  /**
   * Determine user tier based on total points and current configuration
   */
  static getUserTier(totalPoints: number, config: LoyaltyPointsConfig): 'bronze' | 'silver' | 'gold' | 'platinum' {
    if (totalPoints >= config.platinumThreshold) return 'platinum';
    if (totalPoints >= config.goldThreshold) return 'gold';
    if (totalPoints >= config.silverThreshold) return 'silver';
    return 'bronze';
  }

  /**
   * Get all tier information based on current configuration
   */
  static getTierDefinitions(config: LoyaltyPointsConfig) {
    return [
      {
        name: "Bronze",
        min: config.bronzeThreshold,
        max: config.silverThreshold - 1,
        level: "Entry Level",
        bg: "bg-gradient-to-br from-orange-400 to-orange-600",
        border: "border-orange-500",
        icon: "🥉",
        benefits: [
          `Earn ${config.earningRate} point per RM1 spent`,
          `${config.redemptionRate} points = RM1 discount`,
          "Access to member promotions"
        ],
        perks: [
          "Welcome bonus points",
          "Event notifications"
        ]
      },
      {
        name: "Silver",
        min: config.silverThreshold,
        max: config.goldThreshold - 1,
        level: "Mid-Level",
        bg: "bg-gradient-to-br from-gray-300 to-gray-500",
        border: "border-gray-400",
        icon: "🥈",
        benefits: [
          `Earn ${(config.earningRate * 1.05).toFixed(2)} points per RM1 (+5%)`,
          `Better redemption value`,
          "Priority access to promotions"
        ],
        perks: [
          "Early event booking",
          "Special member offers"
        ]
      },
      {
        name: "Gold",
        min: config.goldThreshold,
        max: config.platinumThreshold - 1,
        level: "Premium Level",
        bg: "bg-gradient-to-br from-yellow-300 to-yellow-500",
        border: "border-yellow-400",
        icon: "🥇",
        benefits: [
          `Earn ${(config.earningRate * 1.1).toFixed(2)} points per RM1 (+10%)`,
          `Enhanced redemption benefits`,
          "Exclusive event access"
        ],
        perks: [
          "Priority support",
          "Premium member rewards"
        ]
      },
      {
        name: "Platinum",
        min: config.platinumThreshold,
        max: Infinity,
        level: "Elite Level",
        bg: "bg-gradient-to-br from-blue-400 to-blue-600",
        border: "border-blue-500",
        icon: "💎",
        benefits: [
          `Earn ${(config.earningRate * 1.2).toFixed(2)} points per RM1 (+20%)`,
          `Maximum redemption value`,
          "VIP event experiences"
        ],
        perks: [
          "Dedicated concierge",
          "Exclusive invitations",
          "Premium gifts"
        ]
      }
    ];
  }

  /**
   * Get tier display name from tier string
   */
  static getTierDisplayName(tier: string): string {
    return tier ? tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase() : 'Bronze';
  }

  /**
   * Get next tier name based on current tier and configuration
   */
  static getNextTier(currentTier: string, config: LoyaltyPointsConfig): string {
    switch (currentTier?.toLowerCase()) {
      case 'bronze': return 'Silver';
      case 'silver': return 'Gold';
      case 'gold': return 'Platinum';
      case 'platinum': return ''; // Already at highest tier
      default: return 'Silver';
    }
  }

  /**
   * Get points needed to reach next tier
   */
  static getPointsToNextTier(currentTier: string, currentPoints: number, config: LoyaltyPointsConfig): number {
    switch (currentTier?.toLowerCase()) {
      case 'bronze': return Math.max(0, config.silverThreshold - currentPoints);
      case 'silver': return Math.max(0, config.goldThreshold - currentPoints);
      case 'gold': return Math.max(0, config.platinumThreshold - currentPoints);
      case 'platinum': return 0; // Already at highest tier
      default: return Math.max(0, config.silverThreshold - currentPoints);
    }
  }
}