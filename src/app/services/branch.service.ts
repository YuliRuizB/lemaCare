import { Injectable } from '@angular/core';
import { collection, deleteField, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';

export interface BranchRoomPayload {
  id: string;
  name: string;
  beds: number | null;
  hasWindows: boolean;
  floor: string;
  hasDresser: boolean;
  hasPrivateBathroom: boolean;
}

export interface BranchRoomRecord {
  id: string;
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  name: string;
  capacity: number;
  beds?: number;
  hasWindows: boolean;
  floor: string;
  hasDresser: boolean;
  hasPrivateBathroom: boolean;
  occupiedSpaces?: number;
  availableSpaces?: number;
  active: boolean;
}

export interface BranchStaffAssignmentPayload {
  id: string;
  areaId: string;
  areaName: string;
  jobTypeId: string;
  jobTypeName: string;
  shift: string;
  personId: string;
  personName: string;
  personPhone?: string;
}

export interface BranchStaffAssignmentRecord extends BranchStaffAssignmentPayload {
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  active: boolean;
}

export interface CreateBranchRequest {
  customerId: string;
  customerUid: string;
  customerName: string;
  createdBy: string;
  branch: object;
}

export interface UpdateBranchRequest {
  branchId: string;
  updatedBy: string;
  branch: object;
}

export interface SaveBranchRoomsRequest {
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  updatedBy: string;
  rooms: BranchRoomPayload[];
}

export interface SaveBranchStaffAssignmentsRequest {
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  updatedBy: string;
  assignments: BranchStaffAssignmentPayload[];
}

export interface AdditionalCostPayload {
  concept: string;
  amount: number;
  status: string;
}

export interface AdditionalCostRecord extends AdditionalCostPayload {
  id: string;
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  active: boolean;
}

export interface SaveAdditionalCostRequest {
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  createdBy: string;
  cost: AdditionalCostPayload;
  id?: string;
}

export interface PaymentCalendarPayload {
  id: string;
  month: string;
  cutoffDate: string;
  extensionDate: string;
}

export interface PaymentCalendarRecord extends PaymentCalendarPayload {
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  active: boolean;
}

export interface SavePaymentCalendarRequest {
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  updatedBy: string;
  entries: PaymentCalendarPayload[];
}

@Injectable({ providedIn: 'root' })
export class BranchService {
  async getBranches<TBranch>(customerId: string): Promise<TBranch[]> {
    const branchesQuery = query(collection(db, 'branches'), where('customerId', '==', customerId));
    const snapshot = await getDocs(branchesQuery);

    return snapshot.docs
      .map((branchDoc) => ({
        id: branchDoc.id,
        ...branchDoc.data(),
      }) as TBranch)
      .filter((branch) => (branch as { active?: boolean }).active !== false);
  }

  async createBranch(request: CreateBranchRequest): Promise<string> {
    const branchRef = doc(collection(db, 'branches'));

    await setDoc(branchRef, {
      ...request.branch,
      id: branchRef.id,
      customerId: request.customerId,
      customerUid: request.customerUid,
      customerName: request.customerName,
      createdBy: request.createdBy,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return branchRef.id;
  }

  async updateBranch(request: UpdateBranchRequest): Promise<void> {
    await setDoc(doc(db, 'branches', request.branchId), {
      ...request.branch,
      id: request.branchId,
      rooms: deleteField(),
      updatedBy: request.updatedBy,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }

  async getRoomsByBranch(branchId: string): Promise<BranchRoomRecord[]> {
    const roomsQuery = query(collection(db, 'rooms'), where('branchId', '==', branchId));
    const snapshot = await getDocs(roomsQuery);

    return snapshot.docs
      .map((roomDoc) => ({
        id: roomDoc.id,
        ...roomDoc.data(),
      }) as BranchRoomRecord)
      .filter((room) => room.active !== false);
  }

  async syncBranchOccupancy(customerId: string, branchId: string, updatedBy: string): Promise<void> {
    const [rooms, residentsSnapshot] = await Promise.all([
      this.getRoomsByBranch(branchId),
      getDocs(query(collection(db, 'residents'), where('customerId', '==', customerId), where('branchId', '==', branchId))),
    ]);

    const residents = residentsSnapshot.docs
      .map((residentDoc) => residentDoc.data() as { active?: boolean; roomId?: string })
      .filter((resident) => resident.active !== false);

    const totalSpaces = rooms.reduce((total, room) => total + Math.max(room.capacity ?? room.beds ?? 0, 0), 0);
    const occupiedSpaces = residents.length;
    const availableSpaces = Math.max(totalSpaces - occupiedSpaces, 0);
    const occupancy = `${totalSpaces ? Math.round((occupiedSpaces / totalSpaces) * 100) : 0}%`;
    const roomResidentCounts = new Map<string, number>();

    residents.forEach((resident) => {
      if (!resident.roomId) {
        return;
      }

      roomResidentCounts.set(resident.roomId, (roomResidentCounts.get(resident.roomId) ?? 0) + 1);
    });

    await Promise.all([
      ...rooms.map((room) => {
        const occupied = roomResidentCounts.get(room.id) ?? 0;
        const available = Math.max((room.capacity ?? room.beds ?? 0) - occupied, 0);

        return setDoc(doc(db, 'rooms', room.id), {
          occupiedSpaces: occupied,
          availableSpaces: available,
          updatedBy,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }),
      setDoc(doc(db, 'branches', branchId), {
        totalSpaces,
        occupiedSpaces,
        availableSpaces,
        occupancy,
        residents: `${occupiedSpaces} residentes`,
        status: availableSpaces > 0 ? 'Operacion con espacios disponibles' : 'Capacidad completa',
        updatedBy,
        updatedAt: serverTimestamp(),
      }, { merge: true }),
    ]);
  }

  async saveBranchRooms(request: SaveBranchRoomsRequest): Promise<BranchRoomRecord[]> {
    const currentRooms = await this.getRoomsByBranch(request.branchId);
    const nextRoomIds = new Set(request.rooms.map((room) => room.id));

    await Promise.all([
      ...request.rooms.map(async (room) => {
        const roomRef = doc(db, 'rooms', room.id);
        const capacity = Math.max(room.beds ?? 1, 1);

        await setDoc(roomRef, {
          id: roomRef.id,
          customerId: request.customerId,
          customerUid: request.customerUid,
          branchId: request.branchId,
          branchName: request.branchName,
          name: room.name.trim() || 'Habitacion sin nombre',
          capacity,
          beds: capacity,
          hasWindows: room.hasWindows,
          floor: room.floor || 'Planta baja',
          hasDresser: room.hasDresser,
          hasPrivateBathroom: room.hasPrivateBathroom,
          active: true,
          updatedBy: request.updatedBy,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }),
      ...currentRooms
        .filter((room) => !nextRoomIds.has(room.id))
        .map((room) => setDoc(doc(db, 'rooms', room.id), {
          active: false,
          updatedBy: request.updatedBy,
          updatedAt: serverTimestamp(),
        }, { merge: true })),
    ]);

    return this.getRoomsByBranch(request.branchId);
  }

  async getStaffAssignmentsByBranch(branchId: string): Promise<BranchStaffAssignmentRecord[]> {
    const assignmentsQuery = query(collection(db, 'staffassigment'), where('branchId', '==', branchId));
    const snapshot = await getDocs(assignmentsQuery);

    return snapshot.docs
      .map((assignmentDoc) => ({
        id: assignmentDoc.id,
        ...assignmentDoc.data(),
      }) as BranchStaffAssignmentRecord)
      .filter((assignment) => assignment.active !== false);
  }

  async saveBranchStaffAssignments(request: SaveBranchStaffAssignmentsRequest): Promise<BranchStaffAssignmentRecord[]> {
    const currentAssignments = await this.getStaffAssignmentsByBranch(request.branchId);
    const nextAssignmentIds = new Set(request.assignments.map((assignment) => assignment.id));
    const nextPersonIds = new Set(request.assignments.map((assignment) => assignment.personId));
    const removedAssignments = currentAssignments.filter(
      (assignment) => !nextAssignmentIds.has(assignment.id) && !nextPersonIds.has(assignment.personId),
    );

    await Promise.all([
      ...request.assignments.map((assignment) => setDoc(doc(db, 'staffassigment', assignment.id), {
        ...assignment,
        customerId: request.customerId,
        customerUid: request.customerUid,
        branchId: request.branchId,
        branchName: request.branchName,
        active: true,
        updatedBy: request.updatedBy,
        updatedAt: serverTimestamp(),
      }, { merge: true })),
      ...request.assignments.map((assignment) => setDoc(doc(db, 'staff', assignment.personId), {
        branchId: request.branchId,
        idbranch: request.branchId,
        branchName: request.branchName,
        updatedBy: request.updatedBy,
        updatedAt: serverTimestamp(),
      }, { merge: true })),
      ...currentAssignments
        .filter((assignment) => !nextAssignmentIds.has(assignment.id))
        .map((assignment) => setDoc(doc(db, 'staffassigment', assignment.id), {
          active: false,
          updatedBy: request.updatedBy,
          updatedAt: serverTimestamp(),
        }, { merge: true })),
      ...removedAssignments.map((assignment) => setDoc(doc(db, 'staff', assignment.personId), {
        branchId: deleteField(),
        idbranch: deleteField(),
        branchName: deleteField(),
        updatedBy: request.updatedBy,
        updatedAt: serverTimestamp(),
      }, { merge: true })),
    ]);

    return this.getStaffAssignmentsByBranch(request.branchId);
  }

  async getAdditionalCostsByBranchIds(branchIds: string[]): Promise<AdditionalCostRecord[]> {
    if (!branchIds.length) {
      return [];
    }

    const snapshots = await Promise.all(
      branchIds.map((branchId) => getDocs(collection(db, 'branches', branchId, 'additionalCosts'))),
    );

    return snapshots
      .flatMap((snapshot) => snapshot.docs)
      .map((costDoc) => ({
        id: costDoc.id,
        ...costDoc.data(),
      }) as AdditionalCostRecord)
      .filter((cost) => cost.active !== false);
  }

  async saveAdditionalCost(request: SaveAdditionalCostRequest): Promise<string> {
    const costRef = request.id
      ? doc(db, 'branches', request.branchId, 'additionalCosts', request.id)
      : doc(collection(db, 'branches', request.branchId, 'additionalCosts'));

    await setDoc(costRef, {
      id: costRef.id,
      customerId: request.customerId,
      customerUid: request.customerUid,
      branchId: request.branchId,
      branchName: request.branchName,
      concept: request.cost.concept.trim(),
      amount: request.cost.amount,
      status: request.cost.status.trim(),
      active: true,
      createdBy: request.createdBy,
      ...(request.id ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    }, { merge: true });

    return costRef.id;
  }

  async getPaymentCalendarByBranchIds(branchIds: string[]): Promise<PaymentCalendarRecord[]> {
    if (!branchIds.length) {
      return [];
    }

    const snapshots = await Promise.all(
      branchIds.map((branchId) => getDocs(collection(db, 'branches', branchId, 'paymentcalendar'))),
    );

    return snapshots
      .flatMap((snapshot) => snapshot.docs)
      .map((calendarDoc) => ({
        id: calendarDoc.id,
        ...calendarDoc.data(),
      }) as PaymentCalendarRecord)
      .filter((entry) => entry.active !== false);
  }

  async savePaymentCalendar(request: SavePaymentCalendarRequest): Promise<void> {
    await Promise.all(
      request.entries.map((entry) =>
        setDoc(
          doc(db, 'branches', request.branchId, 'paymentcalendar', entry.id),
          {
            id: entry.id,
            customerId: request.customerId,
            customerUid: request.customerUid,
            branchId: request.branchId,
            branchName: request.branchName,
            month: entry.month,
            cutoffDate: entry.cutoffDate,
            extensionDate: entry.extensionDate,
            active: true,
            updatedBy: request.updatedBy,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      ),
    );
  }
}
