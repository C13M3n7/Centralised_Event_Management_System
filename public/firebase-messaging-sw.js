importScripts('https://www.gstatic.com/firebasejs/10.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.0.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "",
  authDomain: "",
  projectId: "",
  messagingSenderId: "",
  appId: ""
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(function(payload) {
  console.log('Background message received:', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2',
    badge: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_favicon.png?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2',
    data: payload.data || {},
    requireInteraction: payload.data?.isUrgent === 'true', // Keep urgent notifications visible until user interacts
    tag: payload.data?.type || 'default' // Group similar notifications
  };
  
  // Add sound for urgent notifications
  if (payload.data?.isUrgent === 'true') {
    notificationOptions.sound = '/notification.mp3';
    notificationOptions.vibrate = [200, 100, 200]; // Vibration pattern for mobile
  }
  
  self.registration.showNotification(notificationTitle, notificationOptions);
});