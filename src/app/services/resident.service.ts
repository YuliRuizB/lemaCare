import { Injectable } from '@angular/core';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type DocumentReference } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase';
import { ResidentHealthInfo } from '../interfaces/health';
import {
  MedicationPlanItem,
  ResidentCareRoutine,
  ResidentDiagnosticHistoryEntry,
  ResidentMedicationHistoryEntry,
  ResidentMedicalInfo,
  ResidentOperationalConfig,
  ResidentTutor,
} from '../interfaces/residents';

export interface SaveResidentRequest {
  customerId: string;
  customerUid: string;
  createdBy: string;
  changedByName?: string;
  resident: object;
  id?: string;
}

export interface SaveResidentTutorContactsRequest {
  residentId: string;
  customerId: string;
  customerUid: string;
  changedBy: string;
  changedByName?: string;
  branchId: string;
  branchName: string;
  tutor: ResidentTutor;
  emergencyContact: ResidentTutor;
}

export interface CreateMedicationSchedulesRequest {
  residentId: string;
  residentName: string;
  branchId: string;
  branchName: string;
  customerId: string;
  customerUid: string;
  createdBy: string;
  createdByName?: string;
  medication: MedicationPlanItem;
}

export interface ResidentMedicationScheduleRecord {
  id: string;
  residentId: string;
  residentName: string;
  branchId: string;
  branchName: string;
  medicationName: string;
  medicationStatus: string;
  route: string;
  observations: string;
  doseType: string;
  quantity: string;
  strength: string;
  frequency: string;
  lastAppliedAt: string;
  nextApplicationAt: string;
  scheduledAt: string;
  applicationDate: string;
  active?: boolean;
  applied?: boolean;
  appliedAt?: unknown;
  appliedBy?: string;
  appliedByName?: string;
  appliedComments?: string;
  rescheduled?: boolean;
  rescheduledAt?: unknown;
  rescheduledFromScheduledAt?: string;
  rescheduledBy?: string;
  rescheduledByName?: string;
}

export interface ResidentAdmissionRecord {
  id: string;
  residentId: string;
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  roomId: string;
  roomName: string;
  roomType: string;
  residentStatusTab: string;
}

export interface ResidentPaymentRecord {
  id: string;
  residentId: string;
  branchId: string;
  branchName: string;
  residentName: string;
  calendarMonthId: string;
  calendarMonthLabel: string;
  concept: string;
  paymentMethod: string;
  paymentDate: string;
  baseAmount: number;
  penaltyAmount: number;
  totalAmount: number;
  active: boolean;
}

export interface ResidentHealthCurrentRecord extends ResidentHealthInfo {
  id: string;
  healthDocumentId?: string;
  residentId: string;
  customerId: string;
  customerUid: string;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface ResidentHealthHistoryRecord {
  id: string;
  residentId: string;
  customerId: string;
  customerUid: string;
  type: 'initial' | 'correction';
  changedBy: string;
  changedByName: string;
  changedAt: unknown;
  previousHealthInfo: ResidentHealthInfo | null;
  healthInfo: ResidentHealthInfo;
}

export interface ResidentTutorCurrentRecord {
  id: string;
  residentId: string;
  uidResident: string;
  branchId: string;
  branchName: string;
  customerId: string;
  customerUid: string;
  tutor: ResidentTutor;
  emergencyContact: ResidentTutor;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: unknown;
}

export interface ResidentTutorFamilyRecord {
  id: string;
  residentId: string;
  uidResident: string;
  branchId: string;
  branchName: string;
  familyName: string;
}

@Injectable({ providedIn: 'root' })
export class ResidentService {
  private readonly residentsCollection = 'residents';
  private readonly medicationSchedulesCollection = 'medicationSchedules';
  private readonly medicineSubcollection = 'medicine';
  private readonly medicineHistorySubcollection = 'medicine_history';
  private readonly medicineHistoryCurrentDoc = 'current';
  private readonly nutritionSubcollection = 'nutrition';
  private readonly nutritionCurrentDoc = 'current';
  private readonly healthSubcollection = 'ResidentHealthInfo';
  private readonly healthLegacyCurrentDoc = 'current';
  private readonly healthHistoricSubcollection = 'historic';
  private readonly admissionSubcollection = 'admission';
  private readonly admissionCurrentDoc = 'current';
  private readonly residentTutorSubcollection = 'residentTutor';
  private readonly residentTutorCurrentDoc = 'current';
  private readonly diagnosticSubcollection = 'diagnostic';
  private readonly diagnosticCurrentDoc = 'current';
  private readonly diagnosticHistoricSubcollection = 'historic';

  async uploadMedicationPrescription(params: {
    customerId: string;
    file: File;
    residentId?: string;
    medicationName?: string;
  }): Promise<{ fileName: string; downloadUrl: string; storagePath: string }> {
    const safeFileName = this.sanitizeFileName(params.file.name || 'receta');
    const safeMedicationName = this.sanitizeFileName(params.medicationName || 'medicamento');
    const residentSegment = params.residentId ? this.sanitizeFileName(params.residentId) : 'draft';
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = `recipies/${params.customerId}/${residentSegment}/${safeMedicationName}-${uniqueSuffix}-${safeFileName}`;
    const storageRef = ref(storage, storagePath);

    await uploadBytes(storageRef, params.file, {
      contentType: params.file.type || undefined,
    });

    return {
      fileName: params.file.name,
      downloadUrl: await getDownloadURL(storageRef),
      storagePath,
    };
  }

  async uploadResidentProfilePhoto(params: {
    customerId: string;
    file: File;
    residentId?: string;
    residentName?: string;
  }): Promise<{ fileName: string; downloadUrl: string; storagePath: string }> {
    const safeFileName = this.sanitizeFileName(params.file.name || 'perfil');
    const safeResidentName = this.sanitizeFileName(params.residentName || 'residente');
    const residentSegment = params.residentId ? this.sanitizeFileName(params.residentId) : 'draft';
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = `resident-profiles/${params.customerId}/${residentSegment}/${safeResidentName}-${uniqueSuffix}-${safeFileName}`;
    const storageRef = ref(storage, storagePath);

    await uploadBytes(storageRef, params.file, {
      contentType: params.file.type || undefined,
    });

    return {
      fileName: params.file.name,
      downloadUrl: await getDownloadURL(storageRef),
      storagePath,
    };
  }

  async getResidents<TResident>(customerId: string): Promise<TResident[]> {
    const residentsQuery = query(collection(db, this.residentsCollection), where('customerId', '==', customerId));
    const snapshot = await getDocs(residentsQuery);

    return snapshot.docs
      .map((residentDoc) => ({
        id: residentDoc.id,
        ...residentDoc.data(),
      }) as TResident)
      .filter((resident) => (resident as { active?: boolean }).active !== false);
  }

  async getResidentPayments(residentId: string, branchId: string): Promise<ResidentPaymentRecord[]> {
    const paymentsQuery = query(
      collection(db, 'payments'),
      where('residentId', '==', residentId),
      where('branchId', '==', branchId),
    );
    const snapshot = await getDocs(paymentsQuery);

    return snapshot.docs
      .map((paymentDoc) => ({
        id: paymentDoc.id,
        ...paymentDoc.data(),
      }) as ResidentPaymentRecord)
      .filter((payment) => payment.active !== false)
      .sort((left, right) => this.getSortableTime(right.paymentDate) - this.getSortableTime(left.paymentDate));
  }

  async getResidentHealthCurrent(residentId: string): Promise<ResidentHealthCurrentRecord | null> {
    const healthDocument = await this.getResidentHealthDocument(residentId);

    if (!healthDocument) {
      return null;
    }

    return this.mapResidentHealthCurrentRecord(healthDocument.id, healthDocument.data);
  }

  async getResidentHealthHistory(residentId: string): Promise<ResidentHealthHistoryRecord[]> {
    const healthDocument = await this.getResidentHealthDocument(residentId);

    if (!healthDocument) {
      return [];
    }

    const historyCollectionRef = collection(
      db,
      this.residentsCollection,
      residentId,
      this.healthSubcollection,
      healthDocument.id,
      this.healthHistoricSubcollection,
    );
    const snapshot = await getDocs(query(historyCollectionRef));

    return snapshot.docs
      .map((historyDoc) => ({
        id: historyDoc.id,
        ...(historyDoc.data() as Omit<ResidentHealthHistoryRecord, 'id'>),
      }))
      .sort((left, right) => this.getSortableTime(right.changedAt) - this.getSortableTime(left.changedAt));
  }

  async getResidentTutorCurrent(residentId: string): Promise<ResidentTutorCurrentRecord | null> {
    const tutorCurrentRef = doc(
      db,
      this.residentsCollection,
      residentId,
      this.residentTutorSubcollection,
      this.residentTutorCurrentDoc,
    );
    const snapshot = await getDoc(tutorCurrentRef);

    if (!snapshot.exists()) {
      return null;
    }

    const data = snapshot.data();

    return {
      id: snapshot.id,
      residentId: String(data['residentId'] ?? residentId),
      uidResident: String(data['uidResident'] ?? data['residentId'] ?? residentId),
      branchId: String(data['branchId'] ?? ''),
      branchName: String(data['branchName'] ?? ''),
      customerId: String(data['customerId'] ?? ''),
      customerUid: String(data['customerUid'] ?? ''),
      tutor: this.normalizeResidentTutor(data['tutor'] as ResidentTutor | undefined),
      emergencyContact: this.normalizeResidentTutor(data['emergencyContact'] as ResidentTutor | undefined),
      updatedBy: typeof data['updatedBy'] === 'string' ? data['updatedBy'] : undefined,
      updatedByName: typeof data['updatedByName'] === 'string' ? data['updatedByName'] : undefined,
      updatedAt: data['updatedAt'],
    };
  }

  async countResidentsByBranch(branchId: string): Promise<number> {
    const snap = await getDocs(
      query(collection(db, this.residentsCollection),
        where('branchId', '==', branchId),
        where('active', '!=', false),
      )
    );
    return snap.size;
  }

  async getResidentTutorFamiliesByBranch(branchId: string): Promise<ResidentTutorFamilyRecord[]> {
    const residentsQuery = query(collection(db, this.residentsCollection), where('branchId', '==', branchId));
    const residentsSnapshot = await getDocs(residentsQuery);
    const families: ResidentTutorFamilyRecord[] = [];

    for (const residentDoc of residentsSnapshot.docs) {
      const tutorCurrent = await this.getResidentTutorCurrent(residentDoc.id);

      if (!tutorCurrent || tutorCurrent.branchId !== branchId) {
        continue;
      }

      families.push({
        id: tutorCurrent.id,
        residentId: tutorCurrent.residentId,
        uidResident: tutorCurrent.uidResident,
        branchId: tutorCurrent.branchId,
        branchName: tutorCurrent.branchName,
        familyName: tutorCurrent.emergencyContact.name,
      });
    }

    return families.filter((family) => family.familyName.trim().length > 0);
  }

  async getAdmissionsByBranch(customerId: string, branchId: string): Promise<ResidentAdmissionRecord[]> {
    const residentsQuery = query(collection(db, this.residentsCollection), where('customerId', '==', customerId));
    const residentsSnapshot = await getDocs(residentsQuery);
    const admissions: ResidentAdmissionRecord[] = [];

    for (const residentDoc of residentsSnapshot.docs) {
      const admissionCurrentRef = doc(
        db,
        this.residentsCollection,
        residentDoc.id,
        this.admissionSubcollection,
        this.admissionCurrentDoc,
      );
      const admissionSnapshot = await getDoc(admissionCurrentRef);

      if (!admissionSnapshot.exists()) {
        continue;
      }

      const admissionData = admissionSnapshot.data();

      if ((admissionData['branchId'] ?? '') !== branchId) {
        continue;
      }

      admissions.push({
        id: admissionSnapshot.id,
        residentId: admissionData['residentId'] ?? residentDoc.id,
        customerId: admissionData['customerId'] ?? customerId,
        customerUid: admissionData['customerUid'] ?? '',
        branchId: admissionData['branchId'] ?? '',
        branchName: admissionData['branchName'] ?? '',
        roomId: admissionData['roomId'] ?? '',
        roomName: admissionData['roomName'] ?? '',
        roomType: admissionData['roomType'] ?? '',
        residentStatusTab: admissionData['residentStatusTab'] ?? '',
      });
    }

    return admissions;
  }

  async getResidentAdmissionCurrent(residentId: string): Promise<ResidentAdmissionRecord | null> {
    const admissionCurrentRef = doc(
      db,
      this.residentsCollection,
      residentId,
      this.admissionSubcollection,
      this.admissionCurrentDoc,
    );
    const snapshot = await getDoc(admissionCurrentRef);

    if (!snapshot.exists()) {
      return null;
    }

    const data = snapshot.data();

    return {
      id: snapshot.id,
      residentId: data['residentId'] ?? residentId,
      customerId: data['customerId'] ?? '',
      customerUid: data['customerUid'] ?? '',
      branchId: data['branchId'] ?? '',
      branchName: data['branchName'] ?? '',
      roomId: data['roomId'] ?? '',
      roomName: data['roomName'] ?? '',
      roomType: data['roomType'] ?? '',
      residentStatusTab: data['residentStatusTab'] ?? '',
    };
  }

  async getDiagnosticHistory(residentId: string): Promise<ResidentDiagnosticHistoryEntry[]> {
    const historyCollectionRef = collection(
      db,
      this.residentsCollection,
      residentId,
      this.diagnosticSubcollection,
      this.diagnosticCurrentDoc,
      this.diagnosticHistoricSubcollection,
    );
    const snapshot = await getDocs(query(historyCollectionRef));

    return snapshot.docs
      .map((historyDoc) => ({
        id: historyDoc.id,
        ...historyDoc.data(),
      }) as ResidentDiagnosticHistoryEntry)
      .sort((left, right) => this.getSortableTime(right.changedAt) - this.getSortableTime(left.changedAt));
  }

  async getMedicationHistory(residentId: string): Promise<ResidentMedicationHistoryEntry[]> {
    const historyCollectionRef = collection(
      db,
      this.residentsCollection,
      residentId,
      this.medicineHistorySubcollection,
      this.medicineHistoryCurrentDoc,
      this.diagnosticHistoricSubcollection,
    );
    const snapshot = await getDocs(query(historyCollectionRef));

    return snapshot.docs
      .map((historyDoc) => ({
        id: historyDoc.id,
        ...historyDoc.data(),
      }) as ResidentMedicationHistoryEntry)
      .sort((left, right) => this.getSortableTime(right.changedAt) - this.getSortableTime(left.changedAt));
  }

  async saveResident(request: SaveResidentRequest): Promise<string> {
    const residentRef = request.id
      ? doc(db, this.residentsCollection, request.id)
      : doc(collection(db, this.residentsCollection));
    const medicationPlan = ((request.resident as { medicationPlan?: MedicationPlanItem[] }).medicationPlan ?? []).filter((item) =>
      this.hasMedicationContent(item),
    );
    const careRoutine = this.normalizeCareRoutine((request.resident as { careRoutine?: ResidentCareRoutine }).careRoutine);
    const medicalInfo = this.normalizeMedicalInfo((request.resident as { medicalInfo?: ResidentMedicalInfo }).medicalInfo);
    const healthInfo = this.normalizeHealthInfo((request.resident as { healthInfo?: ResidentHealthInfo }).healthInfo);
    const tutor = this.normalizeResidentTutor((request.resident as { tutor?: ResidentTutor }).tutor);
    const emergencyContact = this.normalizeResidentTutor(
      (request.resident as { emergencyContact?: ResidentTutor }).emergencyContact,
    );
    const operationalConfig = this.normalizeOperationalConfig(
      (request.resident as { operationalConfig?: ResidentOperationalConfig }).operationalConfig,
    );

    await setDoc(residentRef, {
      ...request.resident,
      id: residentRef.id,
      customerId: request.customerId,
      customerUid: request.customerUid,
      createdBy: request.createdBy,
      active: true,
      ...(request.id ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    }, { merge: true });

    await this.syncMedicineSubcollection(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      createdBy: request.createdBy,
      medications: medicationPlan,
    });

    await this.syncMedicationHistory(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.createdBy,
      changedByName: request.changedByName ?? '',
      branchId: operationalConfig.branchId,
      medicationPlan,
    });

    await this.syncNutritionSubcollection(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.createdBy,
      changedByName: request.changedByName ?? '',
      careRoutine,
    });

    await this.syncHealthSubcollection(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.createdBy,
      changedByName: request.changedByName ?? '',
      healthInfo,
    });

    await this.syncAdmissionSubcollection(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.createdBy,
      changedByName: request.changedByName ?? '',
      operationalConfig,
    });

    await this.syncResidentTutorSubcollection(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.createdBy,
      changedByName: request.changedByName ?? '',
      branchId: operationalConfig.branchId,
      branchName: operationalConfig.branchName,
      tutor,
      emergencyContact,
    });

    await this.syncDiagnosticRecord(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.createdBy,
      changedByName: request.changedByName ?? '',
      medicalInfo,
    });

    return residentRef.id;
  }

  async saveResidentTutorAccess(params: {
    residentId: string;
    field: 'tutor' | 'emergencyContact';
    hasAccess: boolean;
    accessStatus: 'sin_acceso' | 'pin_generado' | 'activo' | 'suspendido';
    accessPin: string;
  }): Promise<void> {
    const tutorCurrentRef = doc(
      db,
      this.residentsCollection,
      params.residentId,
      this.residentTutorSubcollection,
      this.residentTutorCurrentDoc,
    );
    await updateDoc(tutorCurrentRef, {
      [`${params.field}.hasAccess`]: params.hasAccess,
      [`${params.field}.accessStatus`]: params.accessStatus,
      [`${params.field}.accessPin`]: params.accessPin,
      [`${params.field}.accessCreatedAt`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  async saveResidentTutorContacts(request: SaveResidentTutorContactsRequest): Promise<void> {
    const residentRef = doc(db, this.residentsCollection, request.residentId);
    const tutor = this.normalizeResidentTutor({
      ...request.tutor,
      uidResident: request.residentId,
      branchId: request.branchId,
      branchName: request.branchName,
    });
    const emergencyContact = this.normalizeResidentTutor({
      ...request.emergencyContact,
      uidResident: request.residentId,
      branchId: request.branchId,
      branchName: request.branchName,
    });

    await setDoc(
      residentRef,
      {
        tutor,
        emergencyContact,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    await this.syncResidentTutorSubcollection(residentRef, {
      customerId: request.customerId,
      customerUid: request.customerUid,
      changedBy: request.changedBy,
      changedByName: request.changedByName ?? '',
      branchId: request.branchId,
      branchName: request.branchName,
      tutor,
      emergencyContact,
    });
  }

  async createMedicationSchedules(request: CreateMedicationSchedulesRequest): Promise<string[]> {
    const scheduledDates = this.buildMedicationScheduleDates(
      request.medication.nextApplicationAt || request.medication.lastAppliedAt,
      request.medication.frequency,
      request.medication.durationDays,
    );
    const createdIds: string[] = [];
    const existingSchedulesSnapshot = await getDocs(
      query(
        collection(db, this.medicationSchedulesCollection),
        where('residentId', '==', request.residentId),
        where('branchId', '==', request.branchId),
        where('medicationName', '==', request.medication.medicationName),
      ),
    );
    const existingScheduleKeys = new Set(
      existingSchedulesSnapshot.docs
        .map((scheduleDoc) => this.buildMedicationScheduleDuplicateKey(scheduleDoc.data(), scheduleDoc.data()['scheduledAt']))
        .filter((key): key is string => Boolean(key)),
    );

    for (const scheduledAt of scheduledDates) {
      const duplicateKey = this.buildMedicationScheduleDuplicateKey(
        {
          medicationName: request.medication.medicationName,
          doseType: request.medication.doseType,
          quantity: request.medication.quantity,
          strength: request.medication.strength,
          frequency: request.medication.frequency,
        },
        scheduledAt,
      );

      if (duplicateKey && existingScheduleKeys.has(duplicateKey)) {
        continue;
      }

      const scheduleRef = doc(collection(db, this.medicationSchedulesCollection));

      await setDoc(
        scheduleRef,
        {
          id: scheduleRef.id,
          residentId: request.residentId,
          residentName: request.residentName,
          branchId: request.branchId,
          branchName: request.branchName,
          customerId: request.customerId,
          customerUid: request.customerUid,
          createdBy: request.createdBy,
          createdByName: request.createdByName ?? '',
          medicationName: request.medication.medicationName,
          medicationStatus: request.medication.medicationStatus,
          dose: request.medication.dose,
          doseType: request.medication.doseType,
          quantity: request.medication.quantity,
          strength: request.medication.strength,
          frequency: request.medication.frequency,
          durationDays: request.medication.durationDays,
          lastAppliedAt: request.medication.lastAppliedAt,
          nextApplicationAt: request.medication.nextApplicationAt,
          route: request.medication.route,
          prescriptionSupportFileName: request.medication.prescriptionSupportFileName,
          prescriptionSupportUrl: request.medication.prescriptionSupportUrl,
          observations: request.medication.observations,
          scheduledAt,
          applicationDate: this.extractApplicationDate(scheduledAt),
          active: true,
          applied: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      createdIds.push(scheduleRef.id);
      if (duplicateKey) {
        existingScheduleKeys.add(duplicateKey);
      }
    }

    return createdIds;
  }

  async getMedicationSchedulesByResidentAndBranch(
    residentId: string,
    branchId: string,
  ): Promise<ResidentMedicationScheduleRecord[]> {
    const snapshot = await getDocs(
      query(
        collection(db, this.medicationSchedulesCollection),
        where('residentId', '==', residentId),
        where('branchId', '==', branchId),
      ),
    );

    return snapshot.docs
      .map((scheduleDoc) => ({
        id: scheduleDoc.id,
        ...scheduleDoc.data(),
      }) as ResidentMedicationScheduleRecord)
      .filter((schedule) => schedule.active !== false);
  }

  async getMedicationSchedulesByBranch(branchId: string): Promise<ResidentMedicationScheduleRecord[]> {
    const snapshot = await getDocs(
      query(
        collection(db, this.medicationSchedulesCollection),
        where('branchId', '==', branchId),
      ),
    );

    return snapshot.docs
      .map((scheduleDoc) => ({
        id: scheduleDoc.id,
        ...scheduleDoc.data(),
      }) as ResidentMedicationScheduleRecord)
      .filter((schedule) => schedule.active !== false);
  }

  async getMedicationSchedulesByResidentBranchAndMedication(
    residentId: string,
    branchId: string,
    medication: Pick<MedicationPlanItem, 'medicationName' | 'doseType' | 'quantity' | 'strength' | 'frequency'>,
  ): Promise<ResidentMedicationScheduleRecord[]> {
    const schedules = await this.getMedicationSchedulesByResidentAndBranch(residentId, branchId);
    const normalizedMedicationName = medication.medicationName.trim().toLowerCase();
    const normalizedDoseType = medication.doseType.trim().toLowerCase();
    const normalizedQuantity = medication.quantity.trim().toLowerCase();
    const normalizedStrength = medication.strength.trim().toLowerCase();
    const normalizedFrequency = medication.frequency.trim().toLowerCase();

    return schedules.filter(
      (schedule) =>
        schedule.medicationName.trim().toLowerCase() === normalizedMedicationName &&
        schedule.doseType.trim().toLowerCase() === normalizedDoseType &&
        schedule.quantity.trim().toLowerCase() === normalizedQuantity &&
        schedule.strength.trim().toLowerCase() === normalizedStrength &&
        schedule.frequency.trim().toLowerCase() === normalizedFrequency,
    );
  }

  async markMedicationScheduleApplied(
    scheduleId: string,
    payload: {
      appliedBy: string;
      appliedByName: string;
      appliedComments?: string;
    },
  ): Promise<void> {
    await setDoc(
      doc(db, this.medicationSchedulesCollection, scheduleId),
      {
        applied: true,
        appliedAt: serverTimestamp(),
        appliedBy: payload.appliedBy,
        appliedByName: payload.appliedByName,
        appliedComments: payload.appliedComments?.trim() || '',
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  async rescheduleFollowingMedicationSchedules(
    schedule: Pick<
      ResidentMedicationScheduleRecord,
      'id' | 'residentId' | 'branchId' | 'medicationName' | 'doseType' | 'quantity' | 'strength' | 'frequency' | 'scheduledAt'
    >,
    appliedAt: string,
    payload: {
      rescheduledBy: string;
      rescheduledByName: string;
    },
  ): Promise<void> {
    const schedules = await this.getMedicationSchedulesByResidentAndBranch(schedule.residentId, schedule.branchId);
    const currentTime = new Date(schedule.scheduledAt).getTime();
    const baseDate = new Date(appliedAt);

    if (Number.isNaN(currentTime) || Number.isNaN(baseDate.getTime())) {
      return;
    }

    const matchingSchedules = schedules
      .filter(
        (entry) =>
          entry.id !== schedule.id &&
          entry.applied !== true &&
          entry.medicationName.trim().toLowerCase() === schedule.medicationName.trim().toLowerCase() &&
          entry.doseType.trim().toLowerCase() === schedule.doseType.trim().toLowerCase() &&
          entry.quantity.trim().toLowerCase() === schedule.quantity.trim().toLowerCase() &&
          entry.strength.trim().toLowerCase() === schedule.strength.trim().toLowerCase() &&
          entry.frequency.trim().toLowerCase() === schedule.frequency.trim().toLowerCase(),
      )
      .filter((entry) => {
        const entryTime = new Date(entry.scheduledAt).getTime();
        return !Number.isNaN(entryTime) && entryTime > currentTime;
      })
      .sort((left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime());

    let nextDate = new Date(baseDate);

    for (const entry of matchingSchedules) {
      nextDate = this.getNextMedicationScheduleDate(nextDate, schedule.frequency);

      await setDoc(
        doc(db, this.medicationSchedulesCollection, entry.id),
        {
          rescheduled: true,
          rescheduledAt: serverTimestamp(),
          rescheduledFromScheduledAt: entry.scheduledAt,
          rescheduledBy: payload.rescheduledBy,
          rescheduledByName: payload.rescheduledByName,
          scheduledAt: this.toDateTimeLocalValue(nextDate),
          applicationDate: this.extractApplicationDate(this.toDateTimeLocalValue(nextDate)),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  }

  private hasMedicationContent(item: MedicationPlanItem): boolean {
    return Boolean(
      item.medicationName?.trim() ||
      item.medicationStatus?.trim() ||
      item.dose?.trim() ||
      item.doseType?.trim() ||
      item.quantity?.trim() ||
      item.strength?.trim() ||
      item.frequency?.trim() ||
      item.lastAppliedAt?.trim() ||
      item.nextApplicationAt?.trim() ||
      item.endDate?.trim() ||
      item.route?.trim() ||
      item.prescriptionSupportFileName?.trim() ||
      item.observations?.trim(),
    );
  }

  private async syncMedicineSubcollection(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      createdBy: string;
      medications: MedicationPlanItem[];
    },
  ): Promise<void> {
    const medicineCollectionRef = collection(residentRef, this.medicineSubcollection);
    const existingSnapshot = await getDocs(medicineCollectionRef);
    const activeIds = new Set<string>();

    for (const [index, medication] of payload.medications.entries()) {
      const medicationId = `medication-${index + 1}`;
      activeIds.add(medicationId);

      await setDoc(
        doc(medicineCollectionRef, medicationId),
        {
          id: medicationId,
          residentId: residentRef.id,
          customerId: payload.customerId,
          customerUid: payload.customerUid,
          createdBy: payload.createdBy,
          order: index + 1,
          medicationName: medication.medicationName,
          medicationStatus: medication.medicationStatus,
          dose: medication.dose,
          doseType: medication.doseType,
          quantity: medication.quantity,
          strength: medication.strength,
          frequency: medication.frequency,
          lastAppliedAt: medication.lastAppliedAt,
          nextApplicationAt: medication.nextApplicationAt,
          endDate: medication.endDate,
          indefinite: medication.indefinite,
          route: medication.route,
          prescriptionSupportFileName: medication.prescriptionSupportFileName,
          prescriptionSupportUrl: medication.prescriptionSupportUrl,
          observations: medication.observations,
          prescriptionId: medication.prescriptionId ?? '',
          active: true,
          ...(existingSnapshot.docs.some((medicineDoc) => medicineDoc.id === medicationId) ? {} : { createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    for (const medicineDoc of existingSnapshot.docs) {
      if (activeIds.has(medicineDoc.id)) {
        continue;
      }

      await setDoc(
        doc(medicineCollectionRef, medicineDoc.id),
        {
          active: false,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  }

  private async syncMedicationHistory(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      changedBy: string;
      changedByName: string;
      branchId: string;
      medicationPlan: MedicationPlanItem[];
    },
  ): Promise<void> {
    const medicationHistoryCollectionRef = collection(residentRef, this.medicineHistorySubcollection);
    const currentRef = doc(medicationHistoryCollectionRef, this.medicineHistoryCurrentDoc);
    const currentSnapshot = await getDoc(currentRef);
    const previousMedicationPlan = currentSnapshot.exists()
      ? (((currentSnapshot.data() as { medicationPlan?: MedicationPlanItem[] }).medicationPlan ?? []) as MedicationPlanItem[])
      : [];
    const normalizedCurrent = this.normalizeMedicationPlan(payload.medicationPlan);
    const normalizedPrevious = this.normalizeMedicationPlan(previousMedicationPlan);
    const hasChanged = JSON.stringify(normalizedPrevious) !== JSON.stringify(normalizedCurrent);

    await setDoc(
      currentRef,
      {
        id: this.medicineHistoryCurrentDoc,
        residentId: residentRef.id,
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        branchId: payload.branchId,
        updatedBy: payload.changedBy,
        updatedByName: payload.changedByName,
        medicationPlan: normalizedCurrent,
        updatedAt: serverTimestamp(),
        ...(currentSnapshot.exists() ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true },
    );

    if (!hasChanged) {
      return;
    }

    const historyRef = doc(collection(currentRef, this.diagnosticHistoricSubcollection));
    await setDoc(historyRef, {
      id: historyRef.id,
      residentId: residentRef.id,
      customerId: payload.customerId,
      customerUid: payload.customerUid,
      branchId: payload.branchId,
      type: normalizedPrevious.length ? 'correction' : 'initial',
      changedBy: payload.changedBy,
      changedByName: payload.changedByName,
      changedAt: serverTimestamp(),
      previousMedicationPlan: normalizedPrevious,
      medicationPlan: normalizedCurrent,
    });
  }

  private normalizeMedicalInfo(medicalInfo?: ResidentMedicalInfo): ResidentMedicalInfo {
    return {
      medicalHistory: medicalInfo?.medicalHistory ?? '',
      previousSurgeries: medicalInfo?.previousSurgeries ?? '',
      hospitalizations: medicalInfo?.hospitalizations ?? '',
      mainDiagnoses: medicalInfo?.mainDiagnoses ?? '',
      chronicDiseases: medicalInfo?.chronicDiseases ?? '',
      allergies: medicalInfo?.allergies ?? '',
      currentMedication: medicalInfo?.currentMedication ?? '',
      patientType: medicalInfo?.patientType ?? 'asistido',
      treatingDoctor: medicalInfo?.treatingDoctor ?? '',
      treatingDoctorSpecialty: medicalInfo?.treatingDoctorSpecialty ?? '',
      treatingDoctorPhone: medicalInfo?.treatingDoctorPhone ?? '',
      medicalRestrictions: medicalInfo?.medicalRestrictions ?? '',
      insuranceProvider: medicalInfo?.insuranceProvider ?? '',
      insurancePolicyNumber: medicalInfo?.insurancePolicyNumber ?? '',
      hasAmbulanceInsurance: medicalInfo?.hasAmbulanceInsurance ?? false,
      ambulanceInsuranceProvider: medicalInfo?.ambulanceInsuranceProvider ?? '',
      ambulanceInsuranceNumber: medicalInfo?.ambulanceInsuranceNumber ?? '',
    };
  }

  private normalizeCareRoutine(careRoutine?: ResidentCareRoutine): ResidentCareRoutine {
    return {
      diet: careRoutine?.diet ?? '',
      mealTimes: careRoutine?.mealTimes ?? '',
      feedingAssistance: careRoutine?.feedingAssistance ?? false,
      dietaryRestrictions: careRoutine?.dietaryRestrictions ?? '',
      specialDietNotes: careRoutine?.specialDietNotes ?? '',
    };
  }

  private normalizeHealthInfo(healthInfo?: ResidentHealthInfo): ResidentHealthInfo {
    return {
      heightCm: healthInfo?.heightCm ?? null,
      weightKg: healthInfo?.weightKg ?? null,
      bloodType: healthInfo?.bloodType ?? '',
      bloodPressure: healthInfo?.bloodPressure ?? '',
      heartRate: healthInfo?.heartRate ?? '',
      glucose: healthInfo?.glucose ?? '',
      cholesterol: healthInfo?.cholesterol ?? '',
      oxygenSaturation: healthInfo?.oxygenSaturation ?? '',
    };
  }

  private normalizeResidentTutor(contact?: ResidentTutor): ResidentTutor {
    return {
      name: contact?.name ?? '',
      phone: contact?.phone ?? '',
      email: contact?.email ?? '',
      relation: contact?.relation ?? '',
      permissions: {
        viewInformation: contact?.permissions?.viewInformation ?? false,
        receiveAlerts: contact?.permissions?.receiveAlerts ?? false,
        pay: contact?.permissions?.pay ?? false,
      },
      preferredContactMethod: {
        phone: contact?.preferredContactMethod?.phone ?? false,
        email: contact?.preferredContactMethod?.email ?? false,
        sms: contact?.preferredContactMethod?.sms ?? false,
      },
      ...(contact?.hasAccess !== undefined ? { hasAccess: contact.hasAccess } : {}),
      ...(contact?.accessStatus !== undefined ? { accessStatus: contact.accessStatus } : {}),
      ...(contact?.accessPin !== undefined ? { accessPin: contact.accessPin } : {}),
      ...(contact?.accessCreatedAt !== undefined ? { accessCreatedAt: contact.accessCreatedAt } : {}),
    };
  }

  private normalizeOperationalConfig(operationalConfig?: ResidentOperationalConfig): ResidentOperationalConfig {
    return {
      branchId: operationalConfig?.branchId ?? '',
      branchName: operationalConfig?.branchName ?? '',
      roomId: operationalConfig?.roomId ?? '',
      roomName: operationalConfig?.roomName ?? '',
      roomType: operationalConfig?.roomType ?? '',
      residentStatusTab: operationalConfig?.residentStatusTab ?? 'Activos',
      assignedCaregiver: operationalConfig?.assignedCaregiver ?? '',
      priorityLevel: operationalConfig?.priorityLevel ?? 'media',
      followUpType: operationalConfig?.followUpType ?? 'clinico',
      enableMedicationAlerts: operationalConfig?.enableMedicationAlerts ?? false,
      enableMealAlerts: operationalConfig?.enableMealAlerts ?? false,
      enableSleepAlerts: operationalConfig?.enableSleepAlerts ?? false,
      enableAccidentAlerts: operationalConfig?.enableAccidentAlerts ?? false,
      enableIncidentAlerts: operationalConfig?.enableIncidentAlerts ?? false,
      enableFallAlerts: operationalConfig?.enableFallAlerts ?? false,
      enableDisorientationAlerts: operationalConfig?.enableDisorientationAlerts ?? false,
      enablePaymentAlerts: operationalConfig?.enablePaymentAlerts ?? false,
    };
  }

  private normalizeMedicationPlan(items: MedicationPlanItem[] | undefined): MedicationPlanItem[] {
    return (items ?? []).map((item) => ({
      medicationName: item.medicationName ?? '',
      medicationStatus: item.medicationStatus ?? '',
      dose: item.dose ?? '',
      doseType: item.doseType ?? '',
      quantity: item.quantity ?? '',
      strength: item.strength ?? '',
      frequency: item.frequency ?? '',
      lastAppliedAt: item.lastAppliedAt ?? '',
      nextApplicationAt: item.nextApplicationAt ?? '',
      durationDays: typeof item.durationDays === 'number' ? item.durationDays : null,
      endDate: item.endDate ?? '',
      indefinite: item.indefinite ?? false,
      route: item.route ?? 'oral',
      prescriptionSupportFileName: item.prescriptionSupportFileName ?? '',
      prescriptionSupportUrl: item.prescriptionSupportUrl ?? '',
      observations: item.observations ?? '',
      prescriptionId: item.prescriptionId ?? '',
    }));
  }

  async saveResidentHealthVitals(params: {
    residentId: string;
    customerId: string;
    customerUid: string;
    changedBy: string;
    changedByName: string;
    bloodPressure: string;
    heartRate: string;
    glucose?: string;
    oxygenSaturation?: string;
    weightKg?: number | null;
  }): Promise<void> {
    const residentRef = doc(db, this.residentsCollection, params.residentId);
    const current = await this.getResidentHealthCurrent(params.residentId);

    const healthInfo: ResidentHealthInfo = {
      heightCm: current?.heightCm ?? null,
      weightKg: params.weightKg !== undefined ? params.weightKg : (current?.weightKg ?? null),
      bloodType: current?.bloodType ?? '',
      bloodPressure: params.bloodPressure || current?.bloodPressure || '',
      heartRate: params.heartRate || current?.heartRate || '',
      glucose: params.glucose !== undefined ? params.glucose : (current?.glucose ?? ''),
      cholesterol: current?.cholesterol ?? '',
      oxygenSaturation: params.oxygenSaturation !== undefined ? params.oxygenSaturation : (current?.oxygenSaturation ?? ''),
    };

    await this.syncHealthSubcollection(residentRef, {
      customerId: params.customerId,
      customerUid: params.customerUid,
      changedBy: params.changedBy,
      changedByName: params.changedByName,
      healthInfo,
    });
  }

  async updateMedicationStatusInSubcollection(
    residentId: string,
    medicationIndex: number,
    fields: Partial<MedicationPlanItem>,
  ): Promise<void> {
    const medicineRef = doc(
      db,
      this.residentsCollection,
      residentId,
      this.medicineSubcollection,
      `medication-${medicationIndex + 1}`,
    );
    await setDoc(medicineRef, { ...fields, updatedAt: serverTimestamp() }, { merge: true });
  }

  private async syncNutritionSubcollection(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      changedBy: string;
      changedByName: string;
      careRoutine: ResidentCareRoutine;
    },
  ): Promise<void> {
    const nutritionCollectionRef = collection(residentRef, this.nutritionSubcollection);
    const nutritionCurrentRef = doc(nutritionCollectionRef, this.nutritionCurrentDoc);

    await setDoc(
      nutritionCurrentRef,
      {
        id: this.nutritionCurrentDoc,
        residentId: residentRef.id,
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        updatedBy: payload.changedBy,
        updatedByName: payload.changedByName,
        diet: payload.careRoutine.diet,
        mealTimes: payload.careRoutine.mealTimes,
        feedingAssistance: payload.careRoutine.feedingAssistance,
        dietaryRestrictions: payload.careRoutine.dietaryRestrictions,
        specialDietNotes: payload.careRoutine.specialDietNotes,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  private async syncHealthSubcollection(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      changedBy: string;
      changedByName: string;
      healthInfo: ResidentHealthInfo;
    },
  ): Promise<void> {
    const healthCollectionRef = collection(residentRef, this.healthSubcollection);
    const healthSnapshot = await getDocs(healthCollectionRef);
    const normalizedCurrent = this.normalizeHealthInfo(payload.healthInfo);
    const preferredHealthDoc = this.pickLatestHealthDoc(healthSnapshot.docs, { includeLegacyCurrent: false });
    const legacyCurrentDoc = healthSnapshot.docs.find((healthDoc) => healthDoc.id === this.healthLegacyCurrentDoc) ?? null;
    const healthCurrentRef = preferredHealthDoc ? preferredHealthDoc.ref : doc(healthCollectionRef);
    const previousHealthInfo = preferredHealthDoc
      ? this.normalizeHealthInfo(preferredHealthDoc.data() as unknown as ResidentHealthInfo)
      : legacyCurrentDoc
        ? this.normalizeHealthInfo(legacyCurrentDoc.data() as ResidentHealthInfo)
        : null;
    const hasChanged = JSON.stringify(previousHealthInfo) !== JSON.stringify(normalizedCurrent);

    await setDoc(
      healthCurrentRef,
      {
        id: healthCurrentRef.id,
        healthDocumentId: healthCurrentRef.id,
        residentId: residentRef.id,
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        updatedBy: payload.changedBy,
        updatedByName: payload.changedByName,
        ...normalizedCurrent,
        updatedAt: serverTimestamp(),
        ...(preferredHealthDoc ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true },
    );

    if (!hasChanged) {
      return;
    }

    const historyRef = doc(collection(healthCurrentRef, this.healthHistoricSubcollection));
    await setDoc(historyRef, {
      id: historyRef.id,
      residentId: residentRef.id,
      customerId: payload.customerId,
      customerUid: payload.customerUid,
      type: previousHealthInfo ? 'correction' : 'initial',
      changedBy: payload.changedBy,
      changedByName: payload.changedByName,
      changedAt: serverTimestamp(),
      previousHealthInfo,
      healthInfo: normalizedCurrent,
    });
  }

  private async syncAdmissionSubcollection(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      changedBy: string;
      changedByName: string;
      operationalConfig: ResidentOperationalConfig;
    },
  ): Promise<void> {
    const admissionCollectionRef = collection(residentRef, this.admissionSubcollection);
    const admissionCurrentRef = doc(admissionCollectionRef, this.admissionCurrentDoc);

    await setDoc(
      admissionCurrentRef,
      {
        id: this.admissionCurrentDoc,
        residentId: residentRef.id,
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        branchId: payload.operationalConfig.branchId,
        branchName: payload.operationalConfig.branchName,
        roomId: payload.operationalConfig.roomId,
        roomName: payload.operationalConfig.roomName,
        roomType: payload.operationalConfig.roomType,
        residentStatusTab: payload.operationalConfig.residentStatusTab,
        priorityLevel: payload.operationalConfig.priorityLevel,
        followUpType: payload.operationalConfig.followUpType,
        updatedBy: payload.changedBy,
        updatedByName: payload.changedByName,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  private async syncResidentTutorSubcollection(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      changedBy: string;
      changedByName: string;
      branchId: string;
      branchName: string;
      tutor: ResidentTutor;
      emergencyContact: ResidentTutor;
    },
  ): Promise<void> {
    const tutorCollectionRef = collection(residentRef, this.residentTutorSubcollection);
    const tutorCurrentRef = doc(tutorCollectionRef, this.residentTutorCurrentDoc);

    await setDoc(
      tutorCurrentRef,
      {
        id: this.residentTutorCurrentDoc,
        residentId: residentRef.id,
        uidResident: residentRef.id,
        branchId: payload.branchId,
        branchName: payload.branchName,
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        tutor: payload.tutor,
        emergencyContact: payload.emergencyContact,
        updatedBy: payload.changedBy,
        updatedByName: payload.changedByName,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  private async syncDiagnosticRecord(
    residentRef: DocumentReference,
    payload: {
      customerId: string;
      customerUid: string;
      changedBy: string;
      changedByName: string;
      medicalInfo: ResidentMedicalInfo;
    },
  ): Promise<void> {
    const diagnosticCollectionRef = collection(residentRef, this.diagnosticSubcollection);
    const diagnosticCurrentRef = doc(diagnosticCollectionRef, this.diagnosticCurrentDoc);
    const currentSnapshot = await getDoc(diagnosticCurrentRef);
    const previousMedicalInfo = currentSnapshot.exists()
      ? this.normalizeMedicalInfo(currentSnapshot.data() as ResidentMedicalInfo)
      : null;
    const hasChanged = !previousMedicalInfo || JSON.stringify(previousMedicalInfo) !== JSON.stringify(payload.medicalInfo);

    await setDoc(
      diagnosticCurrentRef,
      {
        ...payload.medicalInfo,
        id: this.diagnosticCurrentDoc,
        residentId: residentRef.id,
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        updatedBy: payload.changedBy,
        updatedByName: payload.changedByName,
        updatedAt: serverTimestamp(),
        ...(currentSnapshot.exists() ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true },
    );

    if (!hasChanged) {
      return;
    }

    const historyRef = doc(collection(diagnosticCurrentRef, this.diagnosticHistoricSubcollection));
    await setDoc(historyRef, {
      id: historyRef.id,
      residentId: residentRef.id,
      customerId: payload.customerId,
      customerUid: payload.customerUid,
      type: previousMedicalInfo ? 'correction' : 'initial',
      changedBy: payload.changedBy,
      changedByName: payload.changedByName,
      changedAt: serverTimestamp(),
      previousMedicalInfo,
      medicalInfo: payload.medicalInfo,
    });
  }

  private getSortableTime(value: unknown): number {
    if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
      return (value as { toMillis: () => number }).toMillis();
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const timestamp = new Date(value).getTime();
      return Number.isNaN(timestamp) ? 0 : timestamp;
    }

    return 0;
  }

  private sanitizeFileName(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'archivo';
  }

  private buildMedicationScheduleDates(
    lastAppliedAt: string,
    frequency: string,
    durationDays: number | null,
  ): string[] {
    if (!lastAppliedAt || !frequency.trim() || !durationDays || durationDays < 1) {
      return [];
    }

    const baseDate = new Date(lastAppliedAt);

    if (Number.isNaN(baseDate.getTime())) {
      return [];
    }

    const normalizedFrequency = frequency.trim().toLowerCase();
    const schedules: string[] = [];
    const endDate = new Date(baseDate);
    endDate.setDate(endDate.getDate() + (durationDays - 1));

    if (normalizedFrequency === '1 sola vez') {
      return [this.toDateTimeLocalValue(baseDate)];
    }

    const hourMatch = normalizedFrequency.match(/^cada (\d+) horas?$/);
    if (hourMatch) {
      const intervalHours = Number.parseInt(hourMatch[1], 10);
      const nextDate = new Date(baseDate);
      while (nextDate <= endDate) {
        schedules.push(this.toDateTimeLocalValue(nextDate));
        nextDate.setHours(nextDate.getHours() + intervalHours);
      }

      return schedules;
    }

    if (normalizedFrequency === 'cada hora') {
      const nextDate = new Date(baseDate);
      while (nextDate <= endDate) {
        schedules.push(this.toDateTimeLocalValue(nextDate));
        nextDate.setHours(nextDate.getHours() + 1);
      }

      return schedules;
    }

    if (normalizedFrequency === '1 al mes') {
      return [this.toDateTimeLocalValue(baseDate)];
    }

    const nextDate = new Date(baseDate);
    const advanceDate = (): boolean => {
      if (normalizedFrequency === 'cada 24 horas') {
        nextDate.setDate(nextDate.getDate() + 1);
        return true;
      }

      if (normalizedFrequency === 'cada 15 dias') {
        nextDate.setDate(nextDate.getDate() + 15);
        return true;
      }

      if (normalizedFrequency === '1 a la semana') {
        nextDate.setDate(nextDate.getDate() + 7);
        return true;
      }

      if (normalizedFrequency === '1 al mes') {
        nextDate.setMonth(nextDate.getMonth() + 1);
        return true;
      }

      if (normalizedFrequency === '1 bimestre') {
        nextDate.setMonth(nextDate.getMonth() + 2);
        return true;
      }

      return false;
    };

    while (nextDate <= endDate) {
      schedules.push(this.toDateTimeLocalValue(nextDate));

      if (!advanceDate()) {
        break;
      }
    }

    return schedules;
  }

  private extractApplicationDate(dateTimeValue: string): string {
    return dateTimeValue.includes('T') ? dateTimeValue.split('T')[0] : dateTimeValue;
  }

  private buildMedicationScheduleDuplicateKey(data: Record<string, unknown>, scheduledAt: unknown): string | null {
    if (typeof scheduledAt !== 'string' || !scheduledAt.trim()) {
      return null;
    }

    const medicationName = typeof data['medicationName'] === 'string' ? data['medicationName'].trim().toLowerCase() : '';
    const doseType = typeof data['doseType'] === 'string' ? data['doseType'].trim().toLowerCase() : '';
    const quantity = typeof data['quantity'] === 'string' ? data['quantity'].trim().toLowerCase() : '';
    const strength = typeof data['strength'] === 'string' ? data['strength'].trim().toLowerCase() : '';
    const frequency = typeof data['frequency'] === 'string' ? data['frequency'].trim().toLowerCase() : '';

    return [medicationName, doseType, quantity, strength, frequency, scheduledAt.trim()].join('|');
  }

  getNextMedicationScheduleDate(currentDate: Date, frequency: string): Date {
    const normalizedFrequency = frequency.trim().toLowerCase();
    const nextDate = new Date(currentDate);

    if (normalizedFrequency === '1 sola vez') {
      return nextDate;
    }

    const hourMatch = normalizedFrequency.match(/^cada (\d+) horas?$/);
    if (hourMatch) {
      nextDate.setHours(nextDate.getHours() + Number.parseInt(hourMatch[1], 10));
      return nextDate;
    }

    if (normalizedFrequency === 'cada hora') {
      nextDate.setHours(nextDate.getHours() + 1);
      return nextDate;
    }

    if (normalizedFrequency === 'cada 24 horas') {
      nextDate.setDate(nextDate.getDate() + 1);
      return nextDate;
    }

    if (normalizedFrequency === 'cada 15 dias') {
      nextDate.setDate(nextDate.getDate() + 15);
      return nextDate;
    }

    if (normalizedFrequency === '1 a la semana') {
      nextDate.setDate(nextDate.getDate() + 7);
      return nextDate;
    }

    if (normalizedFrequency === '1 al mes') {
      nextDate.setMonth(nextDate.getMonth() + 1);
      return nextDate;
    }

    if (normalizedFrequency === '1 bimestre') {
      nextDate.setMonth(nextDate.getMonth() + 2);
      return nextDate;
    }

    return nextDate;
  }

  private toDateTimeLocalValue(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    const hours = `${date.getHours()}`.padStart(2, '0');
    const minutes = `${date.getMinutes()}`.padStart(2, '0');

    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  private async getResidentHealthDocument(
    residentId: string,
  ): Promise<{ id: string; data: Record<string, unknown> } | null> {
    const healthCollectionRef = collection(db, this.residentsCollection, residentId, this.healthSubcollection);
    const snapshot = await getDocs(query(healthCollectionRef));
    const preferredHealthDoc = this.pickLatestHealthDoc(snapshot.docs, { includeLegacyCurrent: false });

    if (preferredHealthDoc) {
      return {
        id: preferredHealthDoc.id,
        data: preferredHealthDoc.data() as Record<string, unknown>,
      };
    }

    const legacyCurrentRef = doc(
      db,
      this.residentsCollection,
      residentId,
      this.healthSubcollection,
      this.healthLegacyCurrentDoc,
    );
    const legacySnapshot = await getDoc(legacyCurrentRef);

    if (!legacySnapshot.exists()) {
      return null;
    }

    return {
      id: legacySnapshot.id,
      data: legacySnapshot.data() as Record<string, unknown>,
    };
  }

  private pickLatestHealthDoc(
    docs: Array<{ id: string; data: () => Record<string, unknown>; ref: DocumentReference }>,
    options?: { includeLegacyCurrent?: boolean },
  ): { id: string; data: () => Record<string, unknown>; ref: DocumentReference } | null {
    const includeLegacyCurrent = options?.includeLegacyCurrent ?? true;
    const candidates = docs.filter((healthDoc) => includeLegacyCurrent || healthDoc.id !== this.healthLegacyCurrentDoc);

    if (!candidates.length) {
      return null;
    }

    return [...candidates].sort((left, right) => {
      const rightData = right.data();
      const leftData = left.data();
      const rightTime = this.getSortableTime(rightData['updatedAt']) || this.getSortableTime(rightData['createdAt']);
      const leftTime = this.getSortableTime(leftData['updatedAt']) || this.getSortableTime(leftData['createdAt']);
      return rightTime - leftTime;
    })[0] ?? null;
  }

  private mapResidentHealthCurrentRecord(
    id: string,
    data: Record<string, unknown>,
  ): ResidentHealthCurrentRecord {
    return {
      id,
      healthDocumentId: typeof data['healthDocumentId'] === 'string' ? data['healthDocumentId'] : id,
      residentId: typeof data['residentId'] === 'string' ? data['residentId'] : '',
      customerId: typeof data['customerId'] === 'string' ? data['customerId'] : '',
      customerUid: typeof data['customerUid'] === 'string' ? data['customerUid'] : '',
      updatedBy: typeof data['updatedBy'] === 'string' ? data['updatedBy'] : undefined,
      updatedByName: typeof data['updatedByName'] === 'string' ? data['updatedByName'] : undefined,
      updatedAt: data['updatedAt'],
      createdAt: data['createdAt'],
      ...this.normalizeHealthInfo(data as unknown as ResidentHealthInfo),
    };
  }
}
