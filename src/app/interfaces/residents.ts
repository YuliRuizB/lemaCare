import { ResidentHealthInfo } from './health';

export type ResidentStatusTab = 'Activos' | 'Inactivos' | 'Nuevos ingresos' | 'Baja' | 'Hospital';
export type ResidentTab = ResidentStatusTab | 'Alta de Residente';
export type AdmissionFormTab =
  | 'Datos'
  | 'Salud'
  | 'Contacto'
  | 'Asignacion'
  | 'Medica'
  | 'Medicacion'
  | 'Funcional'
  | 'Nutricion'
  | 'Finanzas'
  | 'Documentos'
  | 'Pertenencias'
  | 'Alertas';
export type Gender = 'Femenino' | 'Masculino' | 'No especificado';
export type MaritalStatus = 'Soltero/a' | 'Casado/a' | 'Union libre' | 'Divorciado/a' | 'Viudo/a' | 'Separado/a' | 'No especificado';
export type PatientType = 'independiente' | 'asistido' | 'dependiente';
export type MobilityStatus = '' | 'camina solo' | 'con ayuda' | 'silla de ruedas' | 'en cama';
export type CognitiveStatus = '' | 'normal' | 'deterioro leve' | 'demencia' | 'discapacidad';
export type DietType =
  | ''
  | 'Normal'
  | 'Blanda'
  | 'Licuada'
  | 'Disfagia'
  | 'Diabetica'
  | 'Hiposodica'
  | 'Hipograsa'
  | 'Renal'
  | 'Liquida'
  | 'Hiperproteica';
export type HygieneStatus = 'independiente' | 'asistido';
export type SleepStatus = 'normal' | 'irregular';
export type MedicationRoute = 'oral' | 'inyeccion' | 'topica' | 'inhalada' | 'otra';
export type PriorityLevel = 'baja' | 'media' | 'alta' | 'critica';
export type FollowUpType = 'rutina' | 'clinico' | 'intensivo' | 'paliativo';

export interface FamilyMember {
  name: string;
  relation: string;
  phone: string;
  priority: string;
}

export interface ResidentHistoryEntry {
  date: string;
  event: string;
  note: string;
}

export interface ResidentRecord {
  id: string;
  tab: ResidentTab;
  branchId?: string;
  branchName?: string;
  name: string;
  room: string;
  age: number;
  admissionDate: string;
  currentState: string;
  badgeTone: 'stable' | 'watch' | 'critical' | 'inactive' | 'new';
  diagnosis: string;
  mobility: string;
  feeding: string;
  notes: string;
  family: FamilyMember[];
  history: ResidentHistoryEntry[];
}

export interface ResidentBranchOption {
  id: string;
  name: string;
  availableSpaces: number;
}

export interface ResidentPersonalData {
  fullName: string;
  age: number | null;
  birthDate: string;
  gender: Gender;
  maritalStatus: MaritalStatus;
  curp?: string;
  state: string;
  municipality: string;
  neighborhood: string;
  address: string;
  photoFileName: string;
  urlProfile: string;
  roomNumber: string;
  admissionDate: string;
}

export interface ResidentMedicalInfo {
  medicalHistory: string;
  previousSurgeries: string;
  hospitalizations: string;
  mainDiagnoses: string;
  chronicDiseases: string;
  allergies: string;
  currentMedication: string;
  patientType: PatientType;
  treatingDoctor: string;
  treatingDoctorSpecialty: string;
  treatingDoctorPhone: string;
  medicalRestrictions: string;
  insuranceProvider: string;
  insurancePolicyNumber: string;
  hasAmbulanceInsurance: boolean;
  ambulanceInsuranceProvider: string;
  ambulanceInsuranceNumber: string;
}

export interface ResidentDiagnosticHistoryEntry {
  id: string;
  type: 'initial' | 'correction';
  changedBy: string;
  changedByName: string;
  changedAt: unknown;
  previousMedicalInfo: ResidentMedicalInfo | null;
  medicalInfo: ResidentMedicalInfo;
}

export interface ResidentMedicationHistoryEntry {
  id: string;
  type: 'initial' | 'correction';
  changedBy: string;
  changedByName: string;
  changedAt: unknown;
  previousMedicationPlan: MedicationPlanItem[];
  medicationPlan: MedicationPlanItem[];
}

export interface ResidentFunctionalStatus {
  mobility: MobilityStatus;
  cognitiveStatus: CognitiveStatus;
  risks: {
    falls: boolean;
    disorientation: boolean;
    aggressiveness: boolean;
    wandering: boolean;
    pressureUlcers: boolean;
    choking: boolean;
    dehydration: boolean;
    malnutrition: boolean;
    medicationNonAdherence: boolean;
    infection: boolean;
    depression: boolean;
    selfHarm: boolean;
    other: boolean;
    otherDetail: string;
  };
}

export interface ResidentCareRoutine {
  diet: DietType;
  mealTimes: string;
  feedingAssistance: boolean;
  dietaryRestrictions: string;
  specialDietNotes: string;
}

export interface MedicationPlanItem {
  medicationName: string;
  medicationStatus: string;
  dose: string;
  doseType: string;
  quantity: string;
  strength: string;
  frequency: string;
  lastAppliedAt: string;
  nextApplicationAt: string;
  durationDays: number | null;
  endDate: string;
  indefinite: boolean;
  route: MedicationRoute;
  prescriptionSupportFileName: string;
  prescriptionSupportUrl: string;
  observations: string;
  prescriptionId?: string;
}

export interface ResidentPrescriptionGroup {
  id: string;
  treatmentName: string;
  conditionInfo: string;
  prescriptionFileName: string;
  prescriptionUrl: string;
}

export interface ResidentTutor {
  uidResident?: string;
  branchId?: string;
  branchName?: string;
  name: string;
  phone: string;
  email: string;
  relation: string;
  permissions: {
    viewInformation: boolean;
    receiveAlerts: boolean;
    pay: boolean;
  };
  preferredContactMethod: {
    phone: boolean;
    email: boolean;
    sms: boolean;
  };
  hasAccess?: boolean;
  accessStatus?: 'sin_acceso' | 'pin_generado' | 'activo' | 'suspendido';
  accessPin?: string;
  accessCreatedAt?: unknown;
}

export interface ResidentFinancialInfo {
  baseMonthlyFee: number | null;
  includedServices: string;
  additionalServices: string;
  paymentMethod: string;
  cutoffDate: string;
}

export interface ResidentInventoryItem {
  id: string;
  name: string;
  covered: boolean;
  notes: string;
}

export interface ResidentBelongingsAndSupplies {
  belongings: ResidentInventoryItem[];
  supplies: ResidentInventoryItem[];
  generalNotes: string;
}

export interface ResidentDocuments {
  identification: boolean;
  contract: boolean;
  consent: boolean;
  medicalPrescriptions: boolean;
}

export interface ResidentOperationalConfig {
  branchId: string;
  branchName: string;
  roomId: string;
  roomName: string;
  roomType: string;
  residentStatusTab: ResidentStatusTab;
  assignedCaregiver: string;
  priorityLevel: PriorityLevel;
  followUpType: FollowUpType;
  enableMedicationAlerts: boolean;
  enableMealAlerts: boolean;
  enableSleepAlerts: boolean;
  enableAccidentAlerts: boolean;
  enableIncidentAlerts: boolean;
  enableFallAlerts: boolean;
  enableDisorientationAlerts: boolean;
  enablePaymentAlerts: boolean;
}

export interface NewResidentAdmission {
  personalData: ResidentPersonalData;
  medicalInfo: ResidentMedicalInfo;
  healthInfo: ResidentHealthInfo;
  functionalStatus: ResidentFunctionalStatus;
  careRoutine: ResidentCareRoutine;
  prescriptions: ResidentPrescriptionGroup[];
  medicationPlan: MedicationPlanItem[];
  tutor: ResidentTutor;
  emergencyContact: ResidentTutor;
  financialInfo: ResidentFinancialInfo;
  documents: ResidentDocuments;
  belongingsAndSupplies: ResidentBelongingsAndSupplies;
  operationalConfig: ResidentOperationalConfig;
}
