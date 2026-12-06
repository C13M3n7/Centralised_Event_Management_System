import { db, doc, setDoc, getDoc, collection, query, where, getDocs } from '$lib/firebase';

export async function saveTableCodeToFirestore(eventId: string, tableId: string, tableCode: string, qrImageUrl?: string) {
  await setDoc(doc(db, 'tableCodes', tableCode), {
    eventId,
    tableId,
    tableCode,
    qrImageUrl: qrImageUrl || null,
    createdAt: new Date()
  });
}

export async function getTableInfoByCode(tableCode: string) {
  const snap = await getDoc(doc(db, 'tableCodes', tableCode));
  if (!snap.exists()) return null;
  return snap.data(); // { eventId, tableId, tableCode }
}

export async function getTableCodesByEvent(eventId: string) {
  const tableCodesRef = collection(db, 'tableCodes');
  const q = query(tableCodesRef, where('eventId', '==', eventId));
  const querySnapshot = await getDocs(q);
  
  const tableCodes: Array<{
    tableId: string;
    tableCode: string;
    qrImageUrl?: string;
    createdAt: any;
  }> = [];
  
  querySnapshot.forEach((doc) => {
    const data = doc.data();
    tableCodes.push({
      tableId: data.tableId,
      tableCode: data.tableCode,
      qrImageUrl: data.qrImageUrl,
      createdAt: data.createdAt
    });
  });
  
  return tableCodes;
}