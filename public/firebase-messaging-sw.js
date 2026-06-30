importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCKm_3_dnbcfjAPcljWbrI75yxbW_Ow3Tk',
  authDomain: 'lemacare.firebaseapp.com',
  projectId: 'lemacare',
  storageBucket: 'lemacare.firebasestorage.app',
  messagingSenderId: '407959692357',
  appId: '1:407959692357:web:02d9bf269be7b0013e6f2c',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title ?? 'LemaCare';
  const body  = payload.notification?.body  ?? '';
  self.registration.showNotification(title, {
    body,
    icon: '/lema-care-logo.png',
    badge: '/lema-care-tab.png',
  });
});
