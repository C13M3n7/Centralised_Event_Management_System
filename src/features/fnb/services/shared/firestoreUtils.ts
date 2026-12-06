import { db } from '$lib/firebase';
import { 
  collection, getDocs, getDoc, doc, addDoc,
  serverTimestamp, writeBatch, query,
  orderBy, limit, startAfter, where,
  QueryConstraint
} from 'firebase/firestore';
import { ServiceError } from './errors';

/**
 * Checks for duplicate documents in a collection
 * @param collectionName - Name of collection to check
 * @param field - Field to check for duplicates
 * @param value - Value to check
 * @param additionalFilters - Optional array of additional where clauses
 * @returns Promise resolving to boolean (true if duplicate exists)
 */
export async function checkDuplicateDocument(
  collectionName: string,
  field: string,
  value: string,
  additionalFilters: QueryConstraint[] = []
): Promise<boolean> {
  try {
    const collectionRef = collection(db, collectionName);
    const queryConstraints: QueryConstraint[] = [
      where(field, '==', value),
      limit(1),
      ...additionalFilters
    ];
    
    const q = query(collectionRef, ...queryConstraints);
    const snapshot = await getDocs(q);
    return !snapshot.empty;
  } catch (error) {
    console.error('Duplicate check error:', error);
    throw new ServiceError(
      'Failed to check duplicate document',
      'DUPLICATE_CHECK_ERROR',
      error
    );
  }
}

/**
 * Creates a new document with timestamps
 * @param collectionName - Name of collection
 * @param data - Document data
 * @returns Promise resolving to new document ID
 */
export async function createDocument(
  collectionName: string,
  data: Record<string, unknown>
): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, collectionName), {
      ...data,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp()
    });
    return docRef.id;
  } catch (error) {
    console.error('Document creation error:', error);
    throw new ServiceError(
      'Failed to create document',
      'DOCUMENT_CREATION_ERROR',
      error
    );
  }
}

/**
 * Gets paginated documents from a collection
 * @param collectionName - Name of collection
 * @param options - Pagination options
 * @returns Promise resolving to documents and pagination info
 */
export async function getPaginatedDocuments<T>(
  collectionName: string,
  options: {
    limitCount: number;
    orderByField: string;
    lastDoc?: unknown;
  }
): Promise<{ data: T[]; lastVisible: unknown | null }> {
  try {
    let q = query(
      collection(db, collectionName),
      orderBy(options.orderByField),
      limit(options.limitCount)
    );

    if (options.lastDoc) {
      q = query(q, startAfter(options.lastDoc));
    }

    const snapshot = await getDocs(q);
    const data = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as T[];

    return {
      data,
      lastVisible: snapshot.docs[snapshot.docs.length - 1] || null
    };
  } catch (error) {
    console.error('Pagination error:', error);
    throw new ServiceError(
      'Failed to get paginated documents',
      'PAGINATION_ERROR',
      error
    );
  }
}