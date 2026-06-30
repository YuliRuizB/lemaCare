import { Injectable, signal } from '@angular/core';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

export interface DirectoryOption {
  id: string;
  uid: string;
  name: string;
}

export interface RegistrationPayload {
  name: string;
  email: string;
  phone: string;
  address: string;
  shift: string;
  password: string;
  customer: DirectoryOption;
  role: DirectoryOption;
}

export interface PortalUserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  shift: string;
  customerId: string;
  customerUid: string;
  customerName: string;
  roleId: string;
  roleUid: string;
  roleName: string;
  roleAssigned: string;
  active: boolean;
  isPortalAdmin: boolean;
  emailVerified: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUser = signal<User | null>(auth.currentUser);
  readonly user = this.currentUser.asReadonly();

  private readonly authReady = new Promise<void>((resolve) => {
    onAuthStateChanged(auth, (user) => {
      this.currentUser.set(user);
      resolve();
    });
  });

  waitUntilReady() {
    return this.authReady;
  }

  async login(email: string, password: string) {
    const credential = await signInWithEmailAndPassword(auth, email, password);

    await credential.user.reload();

    if (!credential.user.emailVerified) {
      await signOut(auth);
      throw new Error('Debes verificar tu correo antes de acceder al portal.');
    }

    await setDoc(doc(db, 'users', credential.user.uid), {
      uid: credential.user.uid,
      email: credential.user.email ?? email,
      name: credential.user.displayName ?? '',
      emailVerified: true,
      lastLoginAt: serverTimestamp(),
    }, { merge: true });

    return credential.user;
  }

  async registerAdministrator(payload: RegistrationPayload) {
    const credential = await createUserWithEmailAndPassword(auth, payload.email, payload.password);

    await updateProfile(credential.user, {
      displayName: payload.name,
    });

    await setDoc(doc(db, 'users', credential.user.uid), {
      uid: credential.user.uid,
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      address: payload.address,
      shift: payload.shift,
      customerId: payload.customer.id,
      customerUid: payload.customer.uid,
      customerName: payload.customer.name,
      roleId: payload.role.id,
      roleUid: payload.role.uid,
      roleName: payload.role.name,
      roleAssigned: payload.role.name,
      active: true,
      isPortalAdmin: true,
      emailVerified: false,
      registeredAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    await sendEmailVerification(credential.user);
    await signOut(auth);

    return credential.user;
  }

  async sendPasswordReset(email: string) {
    await sendPasswordResetEmail(auth, email);
  }

  async logout() {
    await signOut(auth);
  }

  async getProfile(uid: string) {
    const snapshot = await getDoc(doc(db, 'users', uid));

    if (!snapshot.exists()) {
      return null;
    }

    return snapshot.data() as PortalUserProfile;
  }
}
