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
  Timestamp,
  type QueryConstraint
} from 'firebase/firestore';
import { db } from '$lib/firebase';
import type { TableQR, CreateTableQRData } from '../types/tableQR';

const COLLECTION_NAME = 'tableQRCodes';

export class TableQRService {
  // Create a new table QR code
  static async createTableQR(data: CreateTableQRData): Promise<string> {
    try {
      // Generate QR code data (URL that points to the ordering system)
      const qrCodeData = `${window.location.origin}/E-order?tableId=${data.tableNumber}&eventId=${data.eventId}`;
      
      // Generate QR code image URL using API
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrCodeData)}`;

      const tableQRData: Omit<TableQR, 'id'> = {
        tableNumber: data.tableNumber,
        qrCodeUrl,
        qrCodeData,
        eventId: data.eventId,
        eventName: data.eventName,
        createdAt: new Date(),
        updatedAt: new Date(),
        isActive: true,
        scannedCount: 0,
        createdBy: data.createdBy
      };

      const docRef = await addDoc(collection(db, COLLECTION_NAME), {
        ...tableQRData,
        createdAt: Timestamp.fromDate(tableQRData.createdAt),
        updatedAt: Timestamp.fromDate(tableQRData.updatedAt)
      });

      return docRef.id;
    } catch (error) {
      console.error('Error creating table QR:', error);
      throw new Error('Failed to create table QR code');
    }
  }

  // Get all table QR codes for an event
  static async getTableQRsByEvent(eventId: string): Promise<TableQR[]> {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('eventId', '==', eventId),
        orderBy('tableNumber')
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || new Date(),
        updatedAt: doc.data().updatedAt?.toDate() || new Date(),
        lastScannedAt: doc.data().lastScannedAt?.toDate()
      })) as TableQR[];
    } catch (error) {
      console.error('Error fetching table QRs:', error);
      throw new Error('Failed to fetch table QR codes');
    }
  }

  // Get all table QR codes
  static async getAllTableQRs(): Promise<TableQR[]> {
    try {
      const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(q);
      
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || new Date(),
        updatedAt: doc.data().updatedAt?.toDate() || new Date(),
        lastScannedAt: doc.data().lastScannedAt?.toDate()
      })) as TableQR[];
    } catch (error) {
      console.error('Error fetching all table QRs:', error);
      throw new Error('Failed to fetch table QR codes');
    }
  }

  // Get single table QR code
  static async getTableQR(id: string): Promise<TableQR | null> {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        return null;
      }

      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        lastScannedAt: data.lastScannedAt?.toDate()
      } as TableQR;
    } catch (error) {
      console.error('Error fetching table QR:', error);
      throw new Error('Failed to fetch table QR code');
    }
  }

  // Update table QR code
  static async updateTableQR(id: string, updates: Partial<Omit<TableQR, 'id' | 'createdAt'>>): Promise<void> {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      const updateData = {
        ...updates,
        updatedAt: Timestamp.fromDate(new Date())
      };

      await updateDoc(docRef, updateData);
    } catch (error) {
      console.error('Error updating table QR:', error);
      throw new Error('Failed to update table QR code');
    }
  }

  // Delete table QR code
  static async deleteTableQR(id: string): Promise<void> {
    try {
      const docRef = doc(db, COLLECTION_NAME, id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error('Error deleting table QR:', error);
      throw new Error('Failed to delete table QR code');
    }
  }

  // Record QR code scan
  static async recordScan(tableId: string): Promise<void> {
    try {
      // Find QR code by table number
      const q = query(
        collection(db, COLLECTION_NAME),
        where('tableNumber', '==', tableId)
      );

      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty) {
        const doc = querySnapshot.docs[0];
        const currentData = doc.data();
        
        await updateDoc(doc.ref, {
          scannedCount: (currentData.scannedCount || 0) + 1,
          lastScannedAt: Timestamp.fromDate(new Date()),
          updatedAt: Timestamp.fromDate(new Date())
        });
      }
    } catch (error) {
      console.error('Error recording scan:', error);
      // Don't throw error here as this is tracking, shouldn't break user flow
    }
  }

  // Bulk create table QR codes for an event
  static async createBulkTableQRs(
    eventId: string, 
    eventName: string, 
    tableNumbers: string[], 
    createdBy: string
  ): Promise<string[]> {
    try {
      const promises = tableNumbers.map(tableNumber => 
        this.createTableQR({
          tableNumber,
          eventId,
          eventName,
          createdBy
        })
      );

      return await Promise.all(promises);
    } catch (error) {
      console.error('Error creating bulk table QRs:', error);
      throw new Error('Failed to create bulk table QR codes');
    }
  }

  // Deactivate table QR codes for an event
  static async deactivateEventTableQRs(eventId: string): Promise<void> {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('eventId', '==', eventId)
      );

      const querySnapshot = await getDocs(q);
      const promises = querySnapshot.docs.map(doc => 
        updateDoc(doc.ref, {
          isActive: false,
          updatedAt: Timestamp.fromDate(new Date())
        })
      );

      await Promise.all(promises);
    } catch (error) {
      console.error('Error deactivating table QRs:', error);
      throw new Error('Failed to deactivate table QR codes');
    }
  }
}