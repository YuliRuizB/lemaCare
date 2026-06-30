import { Injectable } from '@angular/core';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { type ResidentEvent, type ResidentEventAttendee, type ResidentSubEvent } from '../interfaces/events';

export interface SaveEventRequest {
  id?: string;
  customerId: string;
  customerUid: string;
  createdBy: string;
  createdByName: string;
  event: ResidentEvent;
}

export interface EditEventRequest {
  id: string;
  customerId: string;
  customerUid: string;
  createdBy: string;
  createdByName: string;
  event: ResidentEvent;
}

export interface SaveAttendanceRequest {
  eventId: string;
  id?: string;
  customerId: string;
  customerUid: string;
  createdBy: string;
  createdByName: string;
  attendee: ResidentEventAttendee;
}

export interface EditEventAttendanceRequest {
  eventId: string;
  attendanceId: string;
  attendee: ResidentEventAttendee;
}

export interface CalendarEventRecord extends ResidentEvent {
  id: string;
  customerId?: string;
  customerUid?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  residentName?: string;
  residentNames?: string[];
}

export interface CalendarActiveResidentRecord {
  id: string;
  branchId?: string;
  branchName?: string;
  name: string;
  active?: boolean;
  tab?: string;
}

export interface CalendarRoleRecord {
  id: string;
  uid?: string;
  name: string;
  active: boolean;
}

export interface CalendarJobTypeRecord {
  id: string;
  customerId?: string;
  customerUid?: string;
  areaId?: string;
  areaName?: string;
  name: string;
  active: boolean;
}

export interface CalendarAreaRecord {
  id: string;
  name: string;
  active: boolean;
}

export interface CalendarStaffRecord {
  id: string;
  branchId?: string;
  branchName?: string;
  areaId?: string;
  areaName?: string;
  jobTypeId?: string;
  jobTypeName?: string;
  name: string;
  active?: boolean;
}

@Injectable({ providedIn: 'root' })
export class CalendarService {
  private readonly eventsCollection = 'events';
  private readonly residentsCollection = 'residents';
  private readonly rolesCollection = 'roles';
  private readonly jobTypesCollection = 'jobtype';
  private readonly areasCollection = 'area';
  private readonly staffCollection = 'staff';

  createEmptyEvent(): ResidentEvent {
    return {
      title: '',
      type: 'social',
      subType: 'actividad',
      branchId: '',
      active: true,
      uid: '',
      startAt: '',
      endAt: '',
      allday: false,
      targetType: 'general',
      uidResident: '',    
      evidenceUrls: [],
      notes: '',      
    };
  }

  createEmptySubEvent(): ResidentSubEvent {
    return {
      title: '',
      type: 'social',
      subType: 'actividad',
      branchId: '',
      active: true,
      uid: '',
      startAt: '',
      endAt: '',
      uidResident: '',
      attendees: [],
      evidenceUrls: [],
      notes: '',
    };
  }

  async saveEvent(request: SaveEventRequest): Promise<string> {
    console.log('Guardando evento:', request.event);
    
    const eventRef = request.id
      ? doc(db, this.eventsCollection, request.id)
      : doc(collection(db, this.eventsCollection));

    await setDoc(
      eventRef,
      {
        id: eventRef.id,
        customerId: request.customerId,
        customerUid: request.customerUid,
        createdBy: request.createdBy,
        createdByName: request.createdByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...request.event,
      },
      { merge: true },
    );

    return eventRef.id;
  }

  async editEvent(request: EditEventRequest): Promise<string> {
    return this.saveEvent(request);
  }

  async saveAttendance(request: SaveAttendanceRequest): Promise<string> {
    const attendanceRef = request.id
      ? doc(db, this.eventsCollection, request.eventId, 'attendance', request.id)
      : doc(collection(db, this.eventsCollection, request.eventId, 'attendance'));

    await setDoc(
      attendanceRef,
      {
        id: attendanceRef.id,
        eventId: request.eventId,
        customerId: request.customerId,
        customerUid: request.customerUid,
        createdBy: request.createdBy,
        createdByName: request.createdByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...request.attendee,
      },
      { merge: true },
    );

    return attendanceRef.id;
  }

  async editEventAttendance(_request: EditEventAttendanceRequest): Promise<void> {
    return;
  }

  async getEvents(): Promise<CalendarEventRecord[]> {
    const snapshot = await getDocs(collection(db, this.eventsCollection));

    return snapshot.docs.map((eventDoc) => ({
      id: eventDoc.id,
      ...eventDoc.data(),
    }) as CalendarEventRecord);
  }

  async getEventsByResident(residentId: string, branchId: string): Promise<CalendarEventRecord[]> {
    const [residentSnap, groupSnap] = await Promise.all([
      getDocs(query(collection(db, this.eventsCollection), where('uidResident', '==', residentId))),
      getDocs(query(
        collection(db, this.eventsCollection),
        where('branchId', '==', branchId),
        where('targetType', 'in', ['group', 'general', 'groupFamily']),
      )),
    ]);

    const seen = new Set<string>();
    const all: CalendarEventRecord[] = [];
    for (const snap of [residentSnap, groupSnap]) {
      for (const d of snap.docs) {
        if (!seen.has(d.id)) {
          seen.add(d.id);
          all.push({ id: d.id, ...d.data() } as CalendarEventRecord);
        }
      }
    }

    return all
      .filter((e) => e.active !== false)
      .sort((a, b) => {
        const ta = a.startAt ? new Date(a.startAt as string).getTime() : 0;
        const tb = b.startAt ? new Date(b.startAt as string).getTime() : 0;
        return tb - ta;
      });
  }

  async getActiveResidentsByBranch(branchId: string): Promise<CalendarActiveResidentRecord[]> {
    const residentsQuery = query(collection(db, this.residentsCollection), where('branchId', '==', branchId));
    const snapshot = await getDocs(residentsQuery);

    return snapshot.docs
      .map((residentDoc) => ({
        id: residentDoc.id,
        ...residentDoc.data(),
      }) as CalendarActiveResidentRecord)
      .filter((resident) => resident.active !== false);
  }

  async getRoles(): Promise<CalendarRoleRecord[]> {
    const rolesQuery = query(collection(db, this.rolesCollection), where('active', '==', true));
    const snapshot = await getDocs(rolesQuery);

    return snapshot.docs.map((roleDoc) => {
      const data = roleDoc.data();

      return {
        id: roleDoc.id,
        uid: typeof data['uid'] === 'string' ? data['uid'] : undefined,
        name: String(data['name'] ?? ''),
        active: data['active'] !== false,
      };
    });
  }

  async getJobTypes(): Promise<CalendarJobTypeRecord[]> {
    const jobTypesQuery = query(collection(db, this.jobTypesCollection), where('active', '==', true));
    const snapshot = await getDocs(jobTypesQuery);

    return snapshot.docs.map((jobTypeDoc) => {
      const data = jobTypeDoc.data();

      return {
        id: jobTypeDoc.id,
        customerId: typeof data['customerId'] === 'string' ? data['customerId'] : undefined,
        customerUid: typeof data['customerUid'] === 'string' ? data['customerUid'] : undefined,
        areaId: typeof data['areaId'] === 'string' ? data['areaId'] : undefined,
        areaName: typeof data['areaName'] === 'string' ? data['areaName'] : undefined,
        name: String(data['name'] ?? ''),
        active: data['active'] !== false,
      };
    });
  }

  async getAreas(): Promise<CalendarAreaRecord[]> {
    const areasQuery = query(collection(db, this.areasCollection), where('active', '==', true));
    const snapshot = await getDocs(areasQuery);

    return snapshot.docs.map((areaDoc) => {
      const data = areaDoc.data();

      return {
        id: areaDoc.id,
        name: String(data['name'] ?? ''),
        active: data['active'] !== false,
      };
    });
  }

  async getStaffByBranchAndArea(branchId: string, areaId: string): Promise<CalendarStaffRecord[]> {
    const [jobTypes, staffSnapshot] = await Promise.all([
      this.getJobTypes(),
      getDocs(query(collection(db, this.staffCollection), where('branchId', '==', branchId))),
    ]);

    const jobTypeIds = new Set(
      jobTypes.filter((jobType) => jobType.areaId === areaId).map((jobType) => jobType.id),
    );

    if (!jobTypeIds.size) {
      return [];
    }

    return staffSnapshot.docs
      .map((staffDoc) => ({
        id: staffDoc.id,
        ...staffDoc.data(),
      }) as CalendarStaffRecord)
      .filter((staff) => staff.active !== false && typeof staff.jobTypeId === 'string' && jobTypeIds.has(staff.jobTypeId));
  }
}
