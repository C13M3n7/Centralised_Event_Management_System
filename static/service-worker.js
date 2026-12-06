// src/service-worker.js

const CACHE_NAME = 'cem-offline-cache-v1';
const STATIC_ASSETS = [
  '/',
  '/app.css',
  '/favicon.png',
  '/city_services_favicon.png',
  // Add more static assets and homepage routes as needed
];

// Aggressively cache static assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Cache assets individually with error handling
      return Promise.all(
        STATIC_ASSETS.map(url => {
          return cache.add(url).catch(err => {
            console.warn(`Failed to cache ${url}:`, err);
            // Don't fail the entire install if one asset fails
          });
        })
      );
    })
  );
  self.skipWaiting();
});

// Activate and clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch handler: cache-first for static, network-first for others
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then(response => response || fetch(event.request))
    );
  } else if (
    url.pathname.startsWith('/events/') ||
    url.pathname.match(/^\/user-dashboard\/[\w-]+\/events\//) ||
    url.pathname.match(/^\/events\/[\w-]+\/fnb-menu(\/.*)?$/) ||
    url.pathname.match(/^\/user-dashboard\/[\w-]+\/events\/[\w-]+\/fnb-menu(\/.*)?$/)
  ) {
    // Try network, fallback to cache
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
  }
});

// Background prefetching of event details
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'PREFETCH_EVENTS') {
    const eventUrls = event.data.urls;
    caches.open(CACHE_NAME).then(cache => {
      eventUrls.forEach(url => {
        fetch(url).then(response => {
          if (response.ok) cache.put(url, response.clone());
        });
      });
    });
  }
});

// Import Firebase messaging for FCM support (using same version as main FCM service worker)
importScripts('https://www.gstatic.com/firebasejs/10.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.0.0/firebase-messaging-compat.js');

// Initialize Firebase in service worker
firebase.initializeApp({
  apiKey: VITE_FIREBASE_API_KEY,
  authDomain: VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: "",
  projectId: VITE_FIREBASE_PROJECT_ID,
  storageBucket: VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: VITE_FIREBASE_APP_ID,
  measurementId: ""
});

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage(function(payload) {
  console.log('[service-worker.js] Received background message ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_logo.jpg?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2',
    badge: 'https://firebasestorage.googleapis.com/v0/b/event-management-e606a.firebasestorage.app/o/static%2Fcity_services_favicon.png?alt=media&token=4792212c-4c82-4cde-a8ef-b35959ef48a2',
    data: payload.data || {},
    requireInteraction: payload.data?.isUrgent === 'true',
    tag: payload.data?.type || 'default'
  };
  
  // Add sound for urgent notifications
  if (payload.data?.isUrgent === 'true') {
    notificationOptions.sound = '/notification.mp3';
    notificationOptions.vibrate = [200, 100, 200];
  }

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification clicks
self.addEventListener('notificationclick', event => {
  console.log('[firebase-messaging-sw.js] Notification click received.');
  
  event.notification.close();
  
  // Handle click action based on notification data
  if (event.notification.data) {
    const url = event.notification.data.click_action || '/';
    event.waitUntil(clients.openWindow(url));
  }
});