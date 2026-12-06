// src/lib/firebase/serialization.ts
import type { Timestamp } from 'firebase/firestore';

export function serializeFirestoreData(data: any): any {
  if (data === null || typeof data !== 'object') return data;

  // Convert Timestamp to ISO string
  if (data instanceof Object && 'toDate' in data) {
    return (data as Timestamp).toDate().toISOString();
  }

  if (Array.isArray(data)) {
    return data.map(serializeFirestoreData);
  }

  const result: Record<string, any> = {};
  for (const key in data) {
    result[key] = serializeFirestoreData(data[key]);
  }
  return result;
}