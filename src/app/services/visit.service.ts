import { Injectable } from '@angular/core';
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';

export interface VisitRecord {
  id: string;
  customerId: string;
  branchId: string;
  branchName: string;
  visitType: string;
  residentName: string;
  visitorName: string;
  relationship: string;
  entryTime: string;
  exitTime: string;
  photoName: string;
  entrySignature: string;
  exitSignature: string;
  observations: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
}

export interface CreateVisitRequest {
  customerId: string;
  branchId: string;
  branchName: string;
  visitType: string;
  residentName: string;
  visitorName: string;
  relationship: string;
  entryTime: string;
  exitTime: string;
  photoName: string;
  entrySignature: string;
  exitSignature: string;
  observations: string;
  createdBy: string;
  createdByName: string;
}

@Injectable({ providedIn: 'root' })
export class VisitService {
  private readonly visitsCollection = 'visits';

  subscribeToVisits(
    customerId: string,
    onData: (visits: VisitRecord[]) => void,
    onError?: (err: unknown) => void,
  ): () => void {
    const visitsQuery = query(
      collection(db, this.visitsCollection),
      where('customerId', '==', customerId),
    );

    return onSnapshot(
      visitsQuery,
      (snapshot) => {
        const visits = snapshot.docs
          .map((entry) => ({
            id: entry.id,
            ...entry.data(),
          }) as VisitRecord)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

        onData(visits);
      },
      onError,
    );
  }

  async createVisit(request: CreateVisitRequest): Promise<string> {
    const ref = await addDoc(collection(db, this.visitsCollection), {
      ...request,
      createdAt: serverTimestamp(),
    });

    return ref.id;
  }

  async registerExit(visitId: string, exitTime: string): Promise<void> {
    await updateDoc(doc(db, this.visitsCollection, visitId), {
      exitTime,
      updatedAt: serverTimestamp(),
    });
  }
}
