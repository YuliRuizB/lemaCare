import { Injectable } from '@angular/core';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { firebaseApp, db } from '../firebase';

const VAPID_KEY = 'YOUR_VAPID_KEY'; // reemplazar con la clave del proyecto en Firebase Console → Cloud Messaging

@Injectable({ providedIn: 'root' })
export class PushNotificationService {
  private readonly tokensCollection = 'fcmTokens';

  async requestPermissionAndSaveToken(params: {
    userId: string;
    customerId: string;
    branchId: string;
    userName: string;
  }): Promise<void> {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return;

    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, { vapidKey: VAPID_KEY });
    if (!token) return;

    await setDoc(doc(db, this.tokensCollection, `${params.userId}_${token.slice(-8)}`), {
      token,
      userId: params.userId,
      customerId: params.customerId,
      branchId: params.branchId,
      userName: params.userName,
      updatedAt: serverTimestamp(),
    });
  }

  async removeToken(userId: string, token: string): Promise<void> {
    await deleteDoc(doc(db, this.tokensCollection, `${userId}_${token.slice(-8)}`));
  }

  listenForeground(onReceive: (title: string, body: string) => void): void {
    const messaging = getMessaging(firebaseApp);
    onMessage(messaging, (payload) => {
      const title = payload.notification?.title ?? 'LemaCare';
      const body = payload.notification?.body ?? '';
      onReceive(title, body);
    });
  }
}
