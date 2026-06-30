import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: 'AIzaSyCKm_3_dnbcfjAPcljWbrI75yxbW_Ow3Tk',
  authDomain: 'lemacare.firebaseapp.com',
  projectId: 'lemacare',
  storageBucket: 'lemacare.firebasestorage.app',
  messagingSenderId: '407959692357',
  appId: '1:407959692357:web:02d9bf269be7b0013e6f2c',
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const storage = getStorage(firebaseApp);
