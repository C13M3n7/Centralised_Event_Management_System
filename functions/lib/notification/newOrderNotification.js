// functions/lib/notification/newOrderNotification.js

const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp();
}

// Cloud Function: Trigger on new order creation for pending (cash) orders only
exports.notifyVendorOnNewOrder = onDocumentCreated('fnbpayment/{orderId}', async (event) => {
  const snap = event.data;
  if (!snap) return null;
  const order = snap.data();
  const orderId = event.params.orderId;
  const vendorId = order.vendorId;
  
  // Only send notification for pending (cash) orders that need manual confirmation
  // Paid orders (Billplz) will be notified via the update trigger after receipt generation
  if (!vendorId || order.status !== 'pending') {
    console.log(`Skipping notification for order ${orderId} - status: ${order.status}`);
    return null;
  }

  // Get vendor FCM token
  const vendorDoc = await admin.firestore().collection('vendors').doc(vendorId).get();
  const fcmToken = vendorDoc.data()?.fcmToken;
  if (!fcmToken) {
    console.log(`No FCM token found for vendor ${vendorId}`);
    return null;
  }

  // Compose notification for pending cash order
  const notification = {
    title: 'New Cash Order - Awaiting Confirmation',
    body: `Order #${orderId.slice(-6)} from ${order.name || 'Customer'} (RM${order.amount || '0.00'}) - Cash payment pending`
  };

  // Send push notification
  try {
    await admin.messaging().send({
      token: fcmToken,
      notification
    });
    console.log('Cash order notification sent to vendor', vendorId, 'for order', orderId);
  } catch (err) {
    console.error('Error sending notification:', err);
  }

  // Write notification to Firestore for header listing
  try {
    await admin.firestore().collection('notifications').add({
      vendorId,
      orderId,
      message: `New cash order #${orderId.slice(-6)} from ${order.name || 'Customer'} (RM${order.amount || '0.00'}) - Awaiting confirmation`,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      read: false
    });
    console.log('Notification written to Firestore for vendor', vendorId);
  } catch (err) {
    console.error('Error writing notification to Firestore:', err);
  }
  return null;
});

// Cloud Function: Trigger on order update when visibleToVendor is set (for paid Billplz orders)
exports.notifyVendorOnOrderConfirmed = onDocumentUpdated('fnbpayment/{orderId}', async (event) => {
  const beforeSnap = event.data.before;
  const afterSnap = event.data.after;
  if (!beforeSnap || !afterSnap) return null;
  
  const beforeData = beforeSnap.data();
  const afterData = afterSnap.data();
  const orderId = event.params.orderId;
  const vendorId = afterData.vendorId;
  
  // Only notify when visibleToVendor changes from false/undefined to true
  // This happens after receipt generation for Billplz orders
  const wasNotVisible = !beforeData.visibleToVendor;
  const isNowVisible = afterData.visibleToVendor === true;
  const isPaidOrder = afterData.status === 'paid';
  
  if (!vendorId || !wasNotVisible || !isNowVisible || !isPaidOrder) {
    return null;
  }
  
  console.log(`Order ${orderId} is now visible to vendor - sending notification`);

  // Get vendor FCM token
  const vendorDoc = await admin.firestore().collection('vendors').doc(vendorId).get();
  const fcmToken = vendorDoc.data()?.fcmToken;
  if (!fcmToken) {
    console.log(`No FCM token found for vendor ${vendorId}`);
    return null;
  }

  // Compose notification for paid order
  const notification = {
    title: 'New Order Received',
    body: `Order #${orderId.slice(-6)} from ${afterData.name || 'Customer'} (RM${afterData.amount || '0.00'})`
  };

  // Send push notification
  try {
    await admin.messaging().send({
      token: fcmToken,
      notification
    });
    console.log('Paid order notification sent to vendor', vendorId, 'for order', orderId);
  } catch (err) {
    console.error('Error sending notification:', err);
  }

  // Write notification to Firestore for header listing
  try {
    await admin.firestore().collection('notifications').add({
      vendorId,
      orderId,
      message: `New order #${orderId.slice(-6)} from ${afterData.name || 'Customer'} (RM${afterData.amount || '0.00'})`,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      read: false
    });
    console.log('Notification written to Firestore for vendor', vendorId);
  } catch (err) {
    console.error('Error writing notification to Firestore:', err);
  }
  return null;
});