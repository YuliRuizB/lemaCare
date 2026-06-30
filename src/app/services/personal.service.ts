import { Injectable } from '@angular/core';
import { collection, deleteField, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';

export interface PersonalRecord {
  id: string;
  customerId: string;
  customerUid: string;
  name: string;
  phone: string;
  email: string;
  areaId: string;
  areaName: string;
  jobTypeId: string;
  jobTypeName: string;
  idstafftime?: string;
  shiftName?: string;
  shiftRangeLabel?: string;
  shift?: string;
  branchId?: string;
  branchName?: string;
  active: boolean;
}

export interface SavePersonalRequest {
  customerId: string;
  customerUid: string;
  createdBy: string;
  name: string;
  phone: string;
  email: string;
  areaId: string;
  areaName: string;
  jobTypeId: string;
  jobTypeName: string;
  shiftTimeId: string;
  shiftName: string;
  shiftRangeLabel: string;
  branchId?: string;
  branchName?: string;
  id?: string;
}

export interface AssignStaffBranchRequest {
  customerId: string;
  customerUid: string;
  updatedBy: string;
  staffId: string;
  branchId: string;
  branchName: string;
  areaId: string;
  areaName: string;
  jobTypeId: string;
  jobTypeName: string;
  shiftLabel: string;
  personName: string;
  personPhone?: string;
}

export interface ShiftTimeRecord {
  id: string;
  customerId: string;
  customerUid: string;
  name: string;
  startTime: string;
  endTime: string;
  rangeLabel: string;
  branchId: string;
  branchName: string;
  responsibleId: string;
  responsibleName: string;
  active: boolean;
}

export interface SaveShiftTimeRequest {
  customerId: string;
  customerUid: string;
  createdBy: string;
  name: string;
  startTime: string;
  endTime: string;
  branchId: string;
  branchName: string;
  responsibleId: string;
  responsibleName: string;
  id?: string;
}

@Injectable({ providedIn: 'root' })
export class PersonalService {
  private readonly personalCollection = 'staff';
  private readonly shiftTimeCollection = 'shifftime';

  async getPersonal(customerId: string): Promise<PersonalRecord[]> {
    const personalQuery = query(collection(db, this.personalCollection), where('customerId', '==', customerId));
    const snapshot = await getDocs(personalQuery);

    return snapshot.docs
      .map((personalDoc) => ({
        id: personalDoc.id,
        ...personalDoc.data(),
      }) as PersonalRecord)
      .filter((person) => person.active !== false);
  }

  async getPersonalByJobType(customerId: string, jobTypeId: string): Promise<PersonalRecord[]> {
    const personalQuery = query(
      collection(db, this.personalCollection),
      where('customerId', '==', customerId),
      where('jobTypeId', '==', jobTypeId),
    );
    const snapshot = await getDocs(personalQuery);

    return snapshot.docs
      .map((personalDoc) => ({
        id: personalDoc.id,
        ...personalDoc.data(),
      }) as PersonalRecord)
      .filter((person) => person.active !== false);
  }

  async savePersonal(request: SavePersonalRequest): Promise<string> {
    const personalRef = request.id
      ? doc(db, this.personalCollection, request.id)
      : doc(collection(db, this.personalCollection));

    await setDoc(personalRef, {
      id: personalRef.id,
      customerId: request.customerId,
      customerUid: request.customerUid,
      name: request.name,
      phone: request.phone,
      email: request.email,
      areaId: request.areaId,
      areaName: request.areaName,
      jobTypeId: request.jobTypeId,
      jobTypeName: request.jobTypeName,
      idstafftime: request.shiftTimeId,
      shiftName: request.shiftName,
      shiftRangeLabel: request.shiftRangeLabel,
      branchId: request.branchId || deleteField(),
      branchName: request.branchName || deleteField(),
      shift: deleteField(),
      createdBy: request.createdBy,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }, { merge: true });

    return personalRef.id;
  }

  async assignStaffToBranch(request: AssignStaffBranchRequest): Promise<void> {
    const assignmentsQuery = query(
      collection(db, 'staffassigment'),
      where('customerId', '==', request.customerId),
      where('personId', '==', request.staffId),
    );
    const snapshot = await getDocs(assignmentsQuery);

    await Promise.all(
      snapshot.docs.map((assignmentDoc) =>
        setDoc(
          doc(db, 'staffassigment', assignmentDoc.id),
          {
            active: false,
            updatedBy: request.updatedBy,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      ),
    );

    const assignmentId = `${request.staffId}_${request.branchId}`;

    await Promise.all([
      setDoc(
        doc(db, 'staffassigment', assignmentId),
        {
          id: assignmentId,
          customerId: request.customerId,
          customerUid: request.customerUid,
          branchId: request.branchId,
          branchName: request.branchName,
          areaId: request.areaId,
          areaName: request.areaName,
          jobTypeId: request.jobTypeId,
          jobTypeName: request.jobTypeName,
          shift: request.shiftLabel,
          personId: request.staffId,
          personName: request.personName,
          personPhone: request.personPhone || '',
          active: true,
          updatedBy: request.updatedBy,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
      setDoc(
        doc(db, 'staff', request.staffId),
        {
          branchId: request.branchId,
          idbranch: request.branchId,
          branchName: request.branchName,
          updatedBy: request.updatedBy,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    ]);
  }

  async deactivatePersonal(customerId: string, staffId: string, updatedBy: string): Promise<void> {
    const assignmentsQuery = query(
      collection(db, 'staffassigment'),
      where('customerId', '==', customerId),
      where('personId', '==', staffId),
    );
    const snapshot = await getDocs(assignmentsQuery);

    await Promise.all([
      setDoc(
        doc(db, this.personalCollection, staffId),
        {
          active: false,
          branchId: deleteField(),
          idbranch: deleteField(),
          branchName: deleteField(),
          updatedBy,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
      ...snapshot.docs.map((assignmentDoc) =>
        setDoc(
          doc(db, 'staffassigment', assignmentDoc.id),
          {
            active: false,
            updatedBy,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      ),
    ]);
  }

  async getShiftTimes(customerId: string): Promise<ShiftTimeRecord[]> {
    const shiftQuery = query(collection(db, this.shiftTimeCollection), where('customerId', '==', customerId));
    const snapshot = await getDocs(shiftQuery);

    return snapshot.docs
      .map((shiftDoc) => ({
        id: shiftDoc.id,
        ...shiftDoc.data(),
      }) as ShiftTimeRecord)
      .filter((shift) => shift.active !== false);
  }

  async saveShiftTime(request: SaveShiftTimeRequest): Promise<string> {
    const shiftRef = request.id
      ? doc(db, this.shiftTimeCollection, request.id)
      : doc(collection(db, this.shiftTimeCollection));

    await setDoc(shiftRef, {
      id: shiftRef.id,
      customerId: request.customerId,
      customerUid: request.customerUid,
      name: request.name,
      startTime: request.startTime,
      endTime: request.endTime,
      rangeLabel: `${request.startTime} - ${request.endTime}`,
      branchId: request.branchId,
      branchName: request.branchName,
      responsibleId: request.responsibleId,
      responsibleName: request.responsibleName,
      active: true,
      createdBy: request.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }, { merge: true });

    return shiftRef.id;
  }
}
