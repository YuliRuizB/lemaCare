import { Injectable } from '@angular/core';
import {
  Timestamp,
  addDoc,
  collection,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  doc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';

export type AlertType = 'incidencia' | 'emergencia' | 'notificacion' | 'alerta_salud';
export type AlertPriority = 'alta' | 'media' | 'baja';
export type AlertStatus = 'abierta' | 'en_atencion' | 'cerrada';

export interface AlertRecord {
  id: string;
  customerId: string;
  type: AlertType;
  residentId: string;
  residentName: string;
  branchId: string;
  branchName: string;
  priority: AlertPriority;
  description: string;
  reportedBy: string;
  reportedByName: string;
  status: AlertStatus;
  createdAt: Timestamp | null;
  closedAt?: Timestamp | null;
  closedBy?: string;
  closedByName?: string;
  tutorNotified?: boolean;
  tutorNotifiedAt?: Timestamp | null;
  tutorNotifiedBy?: string;
  tutorNotifiedByName?: string;
  lastFollowUpAt?: Timestamp | null;
  lastFollowUpByName?: string;
  lastFollowUpVitals?: AlertFollowUpVitals;
  lastFollowUpComment?: string;
  affectedVitals?: AffectedVital[];
}

export interface CreateAlertRequest {
  customerId: string;
  type: AlertType;
  residentId: string;
  residentName: string;
  branchId: string;
  branchName: string;
  priority: AlertPriority;
  description: string;
  reportedBy: string;
  reportedByName: string;
  notifyTutor: boolean;
  tutorNotified?: boolean;
  affectedVitals?: AffectedVital[];
}

export interface UpdateAlertStatusRequest {
  alertId: string;
  status: AlertStatus;
  updatedBy: string;
  updatedByName: string;
}

export interface AffectedVital {
  vital: string;
  value: string;
  normalRange: string;
  direction: string;
}

export interface AlertFollowUpVitals {
  bloodPressure: string;
  heartRate: string;
  glucose: string;
  oxygenSaturation: string;
}

export interface AlertFollowUp {
  id: string;
  type: 'vitals' | 'comment';
  comment: string;
  vitals?: AlertFollowUpVitals;
  createdAt: Timestamp | null;
  createdBy: string;
  createdByName: string;
}

export interface AddFollowUpRequest {
  alertId: string;
  type: 'vitals' | 'comment';
  comment: string;
  vitals?: AlertFollowUpVitals;
  createdBy: string;
  createdByName: string;
}

@Injectable({ providedIn: 'root' })
export class AlertService {
  private readonly alertsCollection = 'alerts';

  subscribeToAlerts(
    customerId: string,
    onData: (alerts: AlertRecord[]) => void,
    onError?: (err: unknown) => void,
  ): () => void {
    const alertsQuery = query(
      collection(db, this.alertsCollection),
      where('customerId', '==', customerId),
    );

    return onSnapshot(
      alertsQuery,
      (snapshot) => {
        const alerts = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }) as AlertRecord);
        onData(alerts);
      },
      onError,
    );
  }

  async createAlert(request: CreateAlertRequest): Promise<string> {
    const ref = await addDoc(collection(db, this.alertsCollection), {
      ...request,
      status: 'abierta' as AlertStatus,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  }

  async markTutorNotified(alertId: string, notifiedBy: string, notifiedByName: string): Promise<void> {
    const alertRef = doc(db, this.alertsCollection, alertId);
    await updateDoc(alertRef, {
      tutorNotified: true,
      tutorNotifiedAt: serverTimestamp(),
      tutorNotifiedBy: notifiedBy,
      tutorNotifiedByName: notifiedByName,
    });
  }

  async updateAlertStatus(request: UpdateAlertStatusRequest): Promise<void> {
    const alertRef = doc(db, this.alertsCollection, request.alertId);
    const isClosed = request.status === 'cerrada';

    await updateDoc(alertRef, {
      status: request.status,
      updatedAt: serverTimestamp(),
      ...(isClosed
        ? {
            closedAt: serverTimestamp(),
            closedBy: request.updatedBy,
            closedByName: request.updatedByName,
          }
        : {}),
    });
  }

  subscribeToFollowUps(
    alertId: string,
    onData: (followUps: AlertFollowUp[]) => void,
    onError?: (err: unknown) => void,
  ): () => void {
    const ref = query(collection(db, this.alertsCollection, alertId, 'followUps'));
    return onSnapshot(
      ref,
      (snap) => {
        const followUps = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as AlertFollowUp)
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return ta - tb;
          });
        onData(followUps);
      },
      onError,
    );
  }

  async addFollowUp(request: AddFollowUpRequest): Promise<void> {
    const ref = collection(db, this.alertsCollection, request.alertId, 'followUps');
    await addDoc(ref, {
      type: request.type,
      comment: request.comment,
      ...(request.vitals ? { vitals: request.vitals } : {}),
      createdBy: request.createdBy,
      createdByName: request.createdByName,
      createdAt: serverTimestamp(),
    });

    const alertRef = doc(db, this.alertsCollection, request.alertId);
    await updateDoc(alertRef, {
      lastFollowUpAt: serverTimestamp(),
      lastFollowUpByName: request.createdByName,
      lastFollowUpComment: request.comment || null,
      ...(request.vitals ? { lastFollowUpVitals: request.vitals } : {}),
    });
  }

  async patchLastFollowUp(alertId: string, last: AlertFollowUp): Promise<void> {
    const alertRef = doc(db, this.alertsCollection, alertId);
    await updateDoc(alertRef, {
      lastFollowUpAt: last.createdAt ?? serverTimestamp(),
      lastFollowUpByName: last.createdByName,
      lastFollowUpComment: last.comment || null,
      ...(last.vitals ? { lastFollowUpVitals: last.vitals } : {}),
    });
  }
}
