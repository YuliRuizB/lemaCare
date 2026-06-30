import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { ResidentHealthInfo } from './interfaces/health';
import {
  AdmissionFormTab,
  CognitiveStatus,
  DietType,
  FollowUpType,
  Gender,
  MaritalStatus,
  MedicationPlanItem,
  MedicationRoute,
  MobilityStatus,
  NewResidentAdmission,
  PatientType,
  PriorityLevel,
  ResidentBelongingsAndSupplies,
  ResidentBranchOption,
  ResidentCareRoutine,
  ResidentDiagnosticHistoryEntry,
  ResidentDocuments,
  ResidentFinancialInfo,
  ResidentFunctionalStatus,
  ResidentInventoryItem,
  ResidentMedicationHistoryEntry,
  ResidentMedicalInfo,
  ResidentOperationalConfig,
  ResidentPersonalData,
  ResidentPrescriptionGroup,
  ResidentRecord,
  ResidentStatusTab,
  ResidentTab,
  ResidentTutor,
} from './interfaces/residents';
import { NotificationService } from './notification.service';
import { BranchRoomRecord, BranchService, PaymentCalendarRecord } from './services/branch.service';
import { CalendarEventRecord, CalendarService } from './services/calendar.service';
import { RESIDENT_EVENT_STRUCTURE } from './interfaces/events';
import {
  ResidentHealthCurrentRecord,
  ResidentHealthHistoryRecord,
  ResidentPaymentRecord,
  ResidentMedicationScheduleRecord,
  ResidentService,
} from './services/resident.service';
import { AffectedVital, AlertService, AlertPriority } from './services/alert.service';
import { VitalsChartComponent } from './vitals-chart.component';

@Component({
  selector: 'app-residents-page',
  imports: [CommonModule, FormsModule, RouterLink, VitalsChartComponent],
  templateUrl: './residents.page.html',
  styleUrl: './residents.page.css',
})
export class ResidentsPage {
  protected readonly allBranchesValue = inject(BranchContextService).allBranchesValue;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly notificationService = inject(NotificationService);
  private readonly branchService = inject(BranchService);
  private readonly residentService = inject(ResidentService);
  private readonly calendarService = inject(CalendarService);
  private readonly branchContextService = inject(BranchContextService);
  private readonly alertService = inject(AlertService);

  protected readonly menuItems = [
    { label: 'Dashboard', path: '/home' },
    { label: 'Visitas', path: '/visitas' },
    { label: 'Residentes', path: '/residentes' },
    { label: 'Cuidado y Operacion', path: '/cuidado-operacion' },
    { label: 'Alertas', path: '/alertas' },
    { label: 'Personal', path: '/personal' },
    { label: 'Reportes', path: '/reportes' },
    { label: 'Finanzas', path: '/finanzas' },
    { label: 'Pagos', path: '/pagos' },
    { label: 'Familias', path: '/familias' },
    { label: 'Documentos', path: '/documentos' },
    { label: 'Calendario', path: '/calendario' },
    { label: 'Sucursales', path: '/sucursales' },
    { label: 'Configuracion', path: '/configuracion' },
  ];

  protected readonly tabs: ResidentTab[] = ['Activos', 'Inactivos', 'Alta de Residente'];
  protected readonly selectedTab = signal<ResidentTab>('Activos');
  protected readonly selectedBranchFilter = this.branchContextService.selectedBranchId;
  protected readonly admissionFormTabs: AdmissionFormTab[] = [
    'Datos',
    'Salud',
    'Contacto',
    'Asignacion',
    'Medica',
    'Medicacion',
    'Funcional',
    'Nutricion',
    'Documentos',
    'Pertenencias',
  ];
  protected readonly selectedAdmissionFormTab = signal<AdmissionFormTab>('Datos');
  protected readonly branchOptions = signal<ResidentBranchOption[]>([]);
  protected readonly branchCosts = signal<Record<string, { sharedRoom: number | null; individualRoom: number | null }>>({});
  protected readonly roomOptions = signal<BranchRoomRecord[]>([]);
  protected readonly loadingRooms = signal(false);
  protected readonly savingAdmission = signal(false);
  protected readonly editingResidentId = signal<string | null>(null);
  protected readonly residentSources = signal<Record<string, Record<string, unknown>>>({});
  protected admissionDraft: NewResidentAdmission = this.createEmptyAdmission();
  protected readonly genderOptions: Gender[] = ['Femenino', 'Masculino', 'No especificado'];
  protected readonly maritalStatusOptions: MaritalStatus[] = [
    'Soltero/a',
    'Casado/a',
    'Union libre',
    'Divorciado/a',
    'Viudo/a',
    'Separado/a',
    'No especificado',
  ];
  protected readonly patientTypeOptions: PatientType[] = ['independiente', 'asistido', 'dependiente'];
  protected readonly mobilityOptions: MobilityStatus[] = ['camina solo', 'con ayuda', 'silla de ruedas', 'en cama'];
  protected readonly cognitiveOptions: CognitiveStatus[] = ['normal', 'deterioro leve', 'demencia', 'discapacidad'];
  protected readonly dietOptions: DietType[] = [
    'Normal',
    'Blanda',
    'Licuada',
    'Disfagia',
    'Diabetica',
    'Hiposodica',
    'Hipograsa',
    'Renal',
    'Liquida',
    'Hiperproteica',
  ];
protected readonly medicationRouteOptions: MedicationRoute[] = ['oral', 'inyeccion', 'topica', 'inhalada', 'otra'];
  protected readonly medicationStatusOptions = ['Activo', 'Suspendido', 'Finalizado', 'Pendiente'];
  protected readonly medicationDoseTypeOptions = ['Pastilla', 'Jarabe', 'Inyeccion'];
  protected readonly medicationFrequencyOptions = [
    'Cada hora',
    'Cada 2 horas',
    'Cada 4 horas',
    'Cada 6 horas',
    'Cada 8 horas',
    'Cada 12 horas',
    'Cada 24 horas',
    '1 sola vez',
    'Cada 15 dias',
    '1 a la semana',
    '1 al mes',
    '1 bimestre',
  ];
  protected readonly medicationDurationDayOptions = [
    ...Array.from({ length: 14 }, (_, i) => i + 1),
    21, 30, 45, 60, 90,
  ];
  protected readonly priorityOptions: PriorityLevel[] = ['baja', 'media', 'alta', 'critica'];
  protected readonly followUpOptions: FollowUpType[] = ['rutina', 'clinico', 'intensivo', 'paliativo'];
  protected readonly residentStatusOptions: ResidentStatusTab[] = ['Activos', 'Inactivos', 'Baja', 'Hospital'];
  protected readonly residents = signal<ResidentRecord[]>([]);
  protected readonly residentSearchQuery = signal('');
  protected readonly openResidentActionMenuId = signal<string | null>(null);
  protected readonly residentDetailModalOpen = signal(false);
  protected readonly residentDetailTab = signal<'detalle' | 'historial' | 'historial-medico' | 'historial-salud' | 'historial-medicacion' | 'historial-pagos'>('detalle');
  protected readonly medicalHistoryModalOpen = signal(false);
  protected readonly loadingMedicalHistory = signal(false);
  protected readonly diagnosticHistoryEntries = signal<ResidentDiagnosticHistoryEntry[]>([]);
  protected readonly medicationHistoryModalOpen = signal(false);
  protected readonly loadingMedicationHistory = signal(false);
  protected readonly medicationHistoryEntries = signal<ResidentMedicationHistoryEntry[]>([]);
  protected readonly healthHistoryModalOpen = signal(false);
  protected readonly loadingHealthHistory = signal(false);
  protected readonly healthCurrentRecord = signal<ResidentHealthCurrentRecord | null>(null);
  protected readonly healthHistoryEntries = signal<ResidentHealthHistoryRecord[]>([]);
  protected readonly creatingVitalAlert = signal(false);
  protected readonly residentVitalAlerts = computed(() => this.detectResidentVitalAlerts(this.healthCurrentRecord()));
  protected readonly paymentHistoryModalOpen = signal(false);
  protected readonly loadingPaymentHistory = signal(false);
  protected readonly paymentHistoryEntries = signal<ResidentPaymentRecord[]>([]);
  protected readonly residentPaymentStatus = signal<'corriente' | 'pendiente' | null>(null);
  protected readonly pendingPaymentMonths = signal<PaymentCalendarRecord[]>([]);
  protected readonly loadingResidentEvents = signal(false);
  protected readonly residentEvents = signal<CalendarEventRecord[]>([]);
  protected readonly eventTypeStructure = RESIDENT_EVENT_STRUCTURE;
  protected readonly scheduledMedicationKeys = signal<string[]>([]);
  protected readonly medicationSchedulesModalOpen = signal(false);
  protected readonly loadingMedicationSchedules = signal(false);
  protected readonly medicationScheduleEntries = signal<ResidentMedicationScheduleRecord[]>([]);
  protected readonly selectedMedicationScheduleName = signal('');
  protected readonly medicationDetailModalIndex = signal<number | null>(null);
  protected readonly activeResidentsPage = signal(1);
  protected readonly newBelongingName = signal('');
  protected readonly newSupplyName = signal('');
  protected readonly activeResidentsPageSize = 10;
  protected readonly medicationQuickActionModal = signal<{
    residentId: string;
    branchId: string;
    medication: MedicationPlanItem;
    medicationIndex: number;
    action: 'deactivate' | 'reprogram';
  } | null>(null);
  protected readonly reprogramDate = signal('');
  protected readonly reprogramTime = signal('08:00');
  protected readonly reprogramDuration = signal<number | null>(null);

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);

  protected readonly filteredResidents = computed(() =>
    this.selectedBranchFilter() === this.allBranchesValue
      ? []
      : this.residents().filter((resident) => {
      const matchesTab = resident.tab === this.selectedTab();
      const branchFilter = this.selectedBranchFilter();
      const searchQuery = this.residentSearchQuery().trim().toLowerCase();
      const matchesBranch =
        branchFilter === this.allBranchesValue ||
        resident.branchId === branchFilter ||
        (!resident.branchId && resident.branchName === 'Todas las sedes');
      const matchesSearch =
        !searchQuery ||
        resident.name.toLowerCase().includes(searchQuery) ||
        resident.room.toLowerCase().includes(searchQuery) ||
        resident.diagnosis.toLowerCase().includes(searchQuery) ||
        this.getResidentDoctor(resident.id).toLowerCase().includes(searchQuery);

      return matchesTab && matchesBranch && matchesSearch;
    }),
  );

  protected readonly selectedResidentId = signal('');
  protected readonly activeResidentsTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredResidents().length / this.activeResidentsPageSize)),
  );
  protected readonly paginatedActiveResidents = computed(() => {
    const currentPage = Math.min(this.activeResidentsPage(), this.activeResidentsTotalPages());
    const start = (currentPage - 1) * this.activeResidentsPageSize;

    return this.filteredResidents().slice(start, start + this.activeResidentsPageSize);
  });

  protected readonly selectedResident = computed<ResidentRecord | null>(() => {
    const currentList = this.filteredResidents();
    return (
      currentList.find((resident) => resident.id === this.selectedResidentId()) ??
      currentList[0] ??
      null
    );
  });
  protected readonly selectedResidentDetail = computed<NewResidentAdmission | null>(() => {
    const resident = this.selectedResident();

    if (!resident) {
      return null;
    }

    const source = this.residentSources()[resident.id];

    return source ? this.createAdmissionFromResidentSource(source) : null;
  });

  constructor() {
    void this.loadProfile();
  }

  protected selectTab(tab: ResidentTab) {
    this.selectedTab.set(tab);
    this.openResidentActionMenuId.set(null);
    this.activeResidentsPage.set(1);
    if (tab === 'Alta de Residente') {
      this.selectedResidentId.set('');
      this.selectedAdmissionFormTab.set('Datos');
      if (this.selectedBranchFilter() !== this.allBranchesValue) {
        void this.selectResidentBranch(this.selectedBranchFilter());
      }
      return;
    }

    if (this.selectedBranchFilter() === this.allBranchesValue) {
      this.selectedResidentId.set('');
      return;
    }

    const firstResident = this.filteredResidents()[0] ?? this.residents().find((resident) => resident.tab === tab);
    this.selectedResidentId.set(firstResident?.id ?? '');
  }

  protected async changeBranchFilter(branchId: string) {
    const nextBranchId = branchId || this.allBranchesValue;
    this.branchContextService.setSelectedBranch(nextBranchId);
    this.activeResidentsPage.set(1);

    if (this.selectedTab() === 'Alta de Residente') {
      if (nextBranchId === this.allBranchesValue) {
        this.admissionDraft.operationalConfig.branchId = '';
        this.admissionDraft.operationalConfig.branchName = '';
        this.admissionDraft.operationalConfig.roomId = '';
        this.admissionDraft.operationalConfig.roomName = '';
        this.admissionDraft.operationalConfig.roomType = '';
        this.roomOptions.set([]);
      } else {
        await this.selectResidentBranch(nextBranchId);
      }

      return;
    }

    if (nextBranchId === this.allBranchesValue) {
      this.selectedResidentId.set('');
      return;
    }

    const firstResident = this.filteredResidents()[0];
    this.selectedResidentId.set(firstResident?.id ?? '');
  }

  protected getSelectedBranchFilterName(): string {
    if (this.selectedBranchFilter() === this.allBranchesValue) {
      return 'Todas las sedes';
    }

    return this.branchOptions().find((branch) => branch.id === this.selectedBranchFilter())?.name ?? 'Sede no definida';
  }

  protected selectAdmissionFormTab(tab: AdmissionFormTab) {
    this.selectedAdmissionFormTab.set(tab);
  }

  protected async selectResidentBranch(branchId: string, preserveRoomId?: string) {
    const selectedBranch = this.branchOptions().find((branch) => branch.id === branchId);

    this.admissionDraft.operationalConfig.branchId = branchId;
    this.admissionDraft.operationalConfig.branchName = selectedBranch?.name ?? '';
    this.admissionDraft.operationalConfig.roomId = preserveRoomId ?? '';
    if (!preserveRoomId) {
      this.admissionDraft.operationalConfig.roomName = '';
      this.admissionDraft.operationalConfig.roomType = '';
      this.admissionDraft.financialInfo.baseMonthlyFee = null;
    }
    this.roomOptions.set([]);

    if (!branchId) {
      return;
    }

    await this.loadRoomsByBranch(branchId, preserveRoomId);
  }

  protected selectResidentRoom(roomId: string) {
    const selectedRoom = this.roomOptions().find((room) => room.id === roomId);

    this.admissionDraft.operationalConfig.roomId = roomId;
    this.admissionDraft.operationalConfig.roomName = selectedRoom?.name ?? '';
    this.admissionDraft.operationalConfig.roomType = selectedRoom
      ? selectedRoom.capacity === 1 ? 'Individual' : 'Compartida'
      : '';
    this.updateBaseMonthlyFeeFromAssignment();
  }

  protected getSelectedBranchAvailability(): number {
    const branchId = this.admissionDraft.operationalConfig.branchId;
    return this.branchOptions().find((branch) => branch.id === branchId)?.availableSpaces ?? 0;
  }

  protected getSelectedRoom(): BranchRoomRecord | null {
    const roomId = this.admissionDraft.operationalConfig.roomId;
    return this.roomOptions().find((room) => room.id === roomId) ?? null;
  }

  protected selectResident(id: string) {
    this.selectedResidentId.set(id);
    this.openResidentActionMenuId.set(null);
  }

  protected async openResidentDetail(residentId: string) {
    await this.refreshResidentTutorData(residentId);
    this.selectResident(residentId);
    this.residentDetailModalOpen.set(true);
    this.healthCurrentRecord.set(null);
    try {
      const current = await this.residentService.getResidentHealthCurrent(residentId);
      this.healthCurrentRecord.set(current);
    } catch { /* no bloquear el detalle si falla */ }
  }

  protected closeResidentDetail() {
    this.residentDetailModalOpen.set(false);
    this.residentDetailTab.set('detalle');
  }

  protected getEventTypeLabel(type: string): string {
    return this.eventTypeStructure.find((t) => t.key === type)?.displayName ?? type;
  }

  protected getEventSubTypeLabel(type: string, subType: string): string {
    const typeEntry = this.eventTypeStructure.find((t) => t.key === type);
    return typeEntry?.subEvents.find((s) => s.key === subType)?.label ?? subType;
  }

  protected formatEventDate(startAt: Date | string | undefined): string {
    if (!startAt) return '—';
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(startAt as string));
  }

  protected async selectDetailTab(tab: 'detalle' | 'historial' | 'historial-medico' | 'historial-salud' | 'historial-medicacion' | 'historial-pagos') {
    this.residentDetailTab.set(tab);

    if (tab === 'historial') {
      const resident = this.selectedResident();
      if (!resident) return;
      this.loadingResidentEvents.set(true);
      this.residentEvents.set([]);
      try {
        const events = await this.calendarService.getEventsByResident(resident.id, resident.branchId ?? '');
        this.residentEvents.set(events);
      } catch {
        this.notificationService.error('No se pudo cargar el historial de eventos.');
      } finally {
        this.loadingResidentEvents.set(false);
      }
    }

    if (tab === 'historial-medico') {
      const residentId = this.selectedResident()?.id;
      if (!residentId) return;
      this.loadingMedicalHistory.set(true);
      this.diagnosticHistoryEntries.set([]);
      try {
        const entries = await this.residentService.getDiagnosticHistory(residentId);
        this.diagnosticHistoryEntries.set(entries);
      } catch {
        this.notificationService.error('No se pudo cargar el historial medico.');
      } finally {
        this.loadingMedicalHistory.set(false);
      }
    }

    if (tab === 'historial-medicacion') {
      const residentId = this.selectedResident()?.id;
      if (!residentId) return;
      this.loadingMedicationHistory.set(true);
      this.medicationHistoryEntries.set([]);
      try {
        const entries = await this.residentService.getMedicationHistory(residentId);
        this.medicationHistoryEntries.set(entries);
      } catch {
        this.notificationService.error('No se pudo cargar el historial de medicacion.');
      } finally {
        this.loadingMedicationHistory.set(false);
      }
    }

    if (tab === 'historial-salud') {
      const residentId = this.selectedResident()?.id;
      if (!residentId) return;
      this.loadingHealthHistory.set(true);
      this.healthCurrentRecord.set(null);
      this.healthHistoryEntries.set([]);
      try {
        const [current, history] = await Promise.all([
          this.residentService.getResidentHealthCurrent(residentId),
          this.residentService.getResidentHealthHistory(residentId),
        ]);
        this.healthCurrentRecord.set(current);
        this.healthHistoryEntries.set(history);
      } catch {
        this.notificationService.error('No se pudo cargar el historial de salud.');
      } finally {
        this.loadingHealthHistory.set(false);
      }
    }

    if (tab === 'historial-pagos') {
      const resident = this.selectedResident();
      if (!resident) return;
      this.loadingPaymentHistory.set(true);
      this.paymentHistoryEntries.set([]);
      this.residentPaymentStatus.set(null);
      this.pendingPaymentMonths.set([]);
      try {
        const branchId = resident.branchId ?? '';
        const [entries, calendarMonths] = await Promise.all([
          this.residentService.getResidentPayments(resident.id, branchId),
          branchId ? this.branchService.getPaymentCalendarByBranchIds([branchId]) : Promise.resolve([]),
        ]);
        this.paymentHistoryEntries.set(entries);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const source = this.residentSources()[resident.id];
        const rawAdmission = (source?.['personalData'] as Record<string, unknown> | undefined)?.['admissionDate'];
        const admissionDate = rawAdmission ? new Date(`${rawAdmission}T00:00:00`) : null;
        const paidMonthIds = new Set(entries.map((e) => e.calendarMonthId));
        const pending = calendarMonths.filter((m) => {
          if (paidMonthIds.has(m.id)) return false;
          const cutoff = m.cutoffDate ? new Date(m.cutoffDate + 'T00:00:00') : null;
          if (!cutoff || cutoff >= today) return false;
          if (admissionDate && cutoff < admissionDate) return false;
          return true;
        });
        this.pendingPaymentMonths.set(pending);
        this.residentPaymentStatus.set(pending.length > 0 ? 'pendiente' : 'corriente');
      } catch {
        this.notificationService.error('No se pudo cargar el historial de pagos.');
      } finally {
        this.loadingPaymentHistory.set(false);
      }
    }
  }

  protected closeMedicalHistoryModal() {
    this.medicalHistoryModalOpen.set(false);
  }

  protected closeMedicationHistoryModal() {
    this.medicationHistoryModalOpen.set(false);
  }

  protected closeHealthHistoryModal() {
    this.healthHistoryModalOpen.set(false);
    this.healthCurrentRecord.set(null);
    this.healthHistoryEntries.set([]);
  }

  protected closePaymentHistoryModal() {
    this.paymentHistoryModalOpen.set(false);
    this.paymentHistoryEntries.set([]);
  }

  protected openMedicationDetail(index: number) {
    this.medicationDetailModalIndex.set(index);
  }

  protected async scheduleMedication(index: number) {
    const medication = this.admissionDraft.medicationPlan[index];
    const profile = this.profile();
    const currentUser = this.user();
    const residentId = this.editingResidentId();
    const residentName = this.admissionDraft.personalData.fullName.trim();
    const branchId = this.admissionDraft.operationalConfig.branchId;
    const branchName = this.admissionDraft.operationalConfig.branchName;

    if (!medication || !profile?.customerId || !currentUser || !residentId || !residentName || !branchId) {
      this.notificationService.warning('Faltan datos para programar la medicacion.');
      return;
    }

    if (this.isMedicationScheduled(medication)) {
      await this.openMedicationSchedulesModal(medication);
      return;
    }

    try {
      const createdIds = await this.residentService.createMedicationSchedules({
        residentId,
        residentName,
        branchId,
        branchName,
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        createdBy: currentUser.uid,
        createdByName: currentUser.displayName || profile.name || '',
        medication: {
          ...medication,
          dose: this.composeMedicationDose(medication),
        },
      });

      if (!createdIds.length) {
        this.notificationService.warning('No se generaron registros nuevos. La programacion ya existe.');
        return;
      }

      this.notificationService.success(`Se programaron ${createdIds.length} dosis de ${medication.medicationName}.`);
      await this.loadScheduledMedicationKeys(residentId, branchId);
    } catch {
      this.notificationService.error('No se pudo programar la medicacion.');
    }
  }

  protected async openMedicationSchedulesModal(
    medication: Pick<MedicationPlanItem, 'medicationName' | 'doseType' | 'quantity' | 'strength' | 'frequency'>,
  ) {
    const selectedResident = this.selectedResident();
    const residentId = this.editingResidentId() ?? selectedResident?.id ?? null;
    const branchId = this.editingResidentId()
      ? this.admissionDraft.operationalConfig.branchId
      : selectedResident?.branchId ?? '';
    const medicationName = medication.medicationName;

    if (!residentId || !branchId || !medicationName.trim()) {
      this.notificationService.warning('No se pudo consultar la programacion de la medicacion.');
      return;
    }

    this.medicationSchedulesModalOpen.set(true);
    this.loadingMedicationSchedules.set(true);
    this.selectedMedicationScheduleName.set(medicationName);

    try {
      const schedules = await this.residentService.getMedicationSchedulesByResidentAndBranch(
        residentId,
        branchId,
      );
      const scheduleKey = this.buildMedicationScheduleKey(medication);
      this.medicationScheduleEntries.set(
        schedules.filter((entry) => this.buildMedicationScheduleKey(entry) === scheduleKey),
      );
    } catch {
      this.medicationScheduleEntries.set([]);
      this.notificationService.error('No se pudo cargar la programacion de la medicacion.');
    } finally {
      this.loadingMedicationSchedules.set(false);
    }
  }

  protected async openMedicationSchedulesFromHistory(medication: MedicationPlanItem) {
    await this.openMedicationSchedulesModal(medication);
  }

  protected closeMedicationDetailModal() {
    this.medicationDetailModalIndex.set(null);
  }

  protected closeMedicationSchedulesModal() {
    this.medicationSchedulesModalOpen.set(false);
    this.loadingMedicationSchedules.set(false);
    this.medicationScheduleEntries.set([]);
    this.selectedMedicationScheduleName.set('');
  }

  protected setResidentSearchQuery(query: string) {
    this.residentSearchQuery.set(query);
    this.activeResidentsPage.set(1);
  }

  protected goToPreviousActiveResidentsPage() {
    this.activeResidentsPage.update((page) => Math.max(1, page - 1));
  }

  protected goToNextActiveResidentsPage() {
    this.activeResidentsPage.update((page) => Math.min(this.activeResidentsTotalPages(), page + 1));
  }

  protected toggleResidentActionMenu(residentId: string) {
    this.openResidentActionMenuId.set(this.openResidentActionMenuId() === residentId ? null : residentId);
  }

  protected closeResidentActionMenu() {
    this.openResidentActionMenuId.set(null);
  }

  protected getResidentGender(residentId: string): string {
    const source = this.residentSources()[residentId];
    const personalData = source?.['personalData'] as Partial<ResidentPersonalData> | undefined;

    return personalData?.gender?.trim() || 'Pendiente';
  }

  protected getResidentDoctor(residentId: string): string {
    const source = this.residentSources()[residentId];
    const medicalInfo = source?.['medicalInfo'] as Partial<ResidentMedicalInfo> | undefined;

    return medicalInfo?.treatingDoctor?.trim() || 'Pendiente';
  }

  protected getResidentProfileUrl(residentId: string): string {
    const source = this.residentSources()[residentId];
    const personalData = source?.['personalData'] as Partial<ResidentPersonalData> | undefined;
    const residentUrlProfile = source?.['urlProfile'];

    return personalData?.urlProfile?.trim() || (typeof residentUrlProfile === 'string' ? residentUrlProfile.trim() : '') || '';
  }

  protected getResidentBranchRoom(resident: ResidentRecord): string {
    const branchName = resident.branchName?.trim() || 'Pte';
    const roomName =
      resident.room?.trim() && resident.room !== 'Habitacion por asignar' && resident.room !== 'Habitacion no definida'
        ? resident.room
        : 'Pte';

    return `${branchName} / ${roomName}`;
  }

  protected displayBooleanLabel(value: boolean, positive = 'Si', negative = 'No'): string {
    return value ? positive : negative;
  }

  protected displayNumberValue(value: number | null | undefined): string {
    return typeof value === 'number' ? String(value) : 'Pendiente';
  }

  protected formatHistoryTimestamp(value: unknown): string {
    if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate().toLocaleString('es-MX');
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) {
        return date.toLocaleString('es-MX');
      }
    }

    return 'Pendiente';
  }

  protected formatCurrency(value: number | null | undefined): string {
    return typeof value === 'number' ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value) : 'Pendiente';
  }

  protected getHealthHistoryRows(): Array<{
    id: string;
    changedAt: unknown;
    heightCm: number | null;
    weightKg: number | null;
    bloodType: string;
    bloodPressure: string;
    heartRate: string;
    glucose: string;
    cholesterol: string;
    oxygenSaturation: string;
  }> {
    const historyEntries = this.healthHistoryEntries();

    if (historyEntries.length) {
      return historyEntries.map((entry) => ({
        id: entry.id,
        changedAt: entry.changedAt,
        heightCm: entry.healthInfo.heightCm,
        weightKg: entry.healthInfo.weightKg,
        bloodType: entry.healthInfo.bloodType,
        bloodPressure: entry.healthInfo.bloodPressure,
        heartRate: entry.healthInfo.heartRate,
        glucose: entry.healthInfo.glucose,
        cholesterol: entry.healthInfo.cholesterol,
        oxygenSaturation: entry.healthInfo.oxygenSaturation ?? '',
      }));
    }

    const current = this.healthCurrentRecord();

    if (!current) {
      return [];
    }

    return [
      {
        id: current.id,
        changedAt: current.updatedAt ?? current.createdAt ?? null,
        heightCm: current.heightCm,
        weightKg: current.weightKg,
        bloodType: current.bloodType,
        bloodPressure: current.bloodPressure,
        heartRate: current.heartRate,
        glucose: current.glucose,
        cholesterol: current.cholesterol,
        oxygenSaturation: current.oxygenSaturation ?? '',
      },
    ];
  }

  protected get healthChartEntries() {
    return this.getHealthHistoryRows().map((r) => ({
      changedAt: r.changedAt,
      bloodPressure: r.bloodPressure,
      heartRate: r.heartRate,
      glucose: r.glucose,
      oxygenSaturation: r.oxygenSaturation,
    }));
  }

  protected getMedicationDoseLabel(medication: MedicationPlanItem): string {
    const parts = [
      medication.doseType?.trim() || '',
      medication.quantity?.trim() ? `Cantidad ${medication.quantity}` : '',
      medication.strength?.trim() || '',
      medication.dose?.trim() || '',
    ].filter(Boolean);

    return parts.length ? Array.from(new Set(parts)).join(' · ') : 'Pendiente';
  }

  protected updateMedicationLastApplied(index: number, value: string) {
    const medication = this.admissionDraft.medicationPlan[index];

    if (!medication) {
      return;
    }

    medication.lastAppliedAt = value;
    medication.nextApplicationAt = this.calculateNextMedicationApplication(value, medication.frequency);
    medication.endDate = this.calculateMedicationProgramEndDate(value, medication.durationDays);
  }

  protected getMedicationDatePart(medication: MedicationPlanItem): string {
    return medication.lastAppliedAt.split('T')[0] ?? '';
  }

  protected getMedicationTimePart(medication: MedicationPlanItem): string {
    return medication.lastAppliedAt.split('T')[1] ?? '08:00';
  }

  protected updateMedicationDate(index: number, date: string) {
    const medication = this.admissionDraft.medicationPlan[index];
    if (!medication) return;
    const timePart = medication.lastAppliedAt.split('T')[1] ?? '08:00';
    this.updateMedicationLastApplied(index, date ? `${date}T${timePart}` : '');
  }

  protected updateMedicationTime(index: number, time: string) {
    const medication = this.admissionDraft.medicationPlan[index];
    if (!medication) return;
    const datePart = medication.lastAppliedAt.split('T')[0] ?? '';
    this.updateMedicationLastApplied(index, datePart ? `${datePart}T${time}` : '');
  }

  protected getMedicationExpiryStatus(endDate: string, indefinite: boolean): 'expired' | 'soon' | 'ok' | 'none' {
    if (indefinite || !endDate) return 'none';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(end.getTime())) return 'none';
    const diffDays = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'expired';
    if (diffDays <= 7) return 'soon';
    return 'ok';
  }

  protected hasMedicationSummaryRows(): boolean {
    return this.admissionDraft.medicationPlan.some((medication) => Boolean(medication.medicationName.trim()));
  }

  protected getSelectedMedicationDetail(): MedicationPlanItem | null {
    const index = this.medicationDetailModalIndex();
    return index === null ? null : this.admissionDraft.medicationPlan[index] ?? null;
  }

  protected async uploadMedicationPrescription(index: number, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const medication = this.admissionDraft.medicationPlan[index];
    const profile = this.profile();

    if (!file || !medication) {
      return;
    }

    if (!profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer para subir la receta.');
      input.value = '';
      return;
    }

    medication.prescriptionSupportFileName = file.name;
    this.notificationService.info(`Subiendo receta: ${file.name}`);

    try {
      const upload = await this.residentService.uploadMedicationPrescription({
        customerId: profile.customerId,
        residentId: this.editingResidentId() ?? undefined,
        medicationName: medication.medicationName || `medicamento-${index + 1}`,
        file,
      });

      medication.prescriptionSupportFileName = upload.fileName;
      medication.prescriptionSupportUrl = upload.downloadUrl;
      this.notificationService.success(`Receta guardada en Storage: ${upload.fileName}`);
    } catch {
      medication.prescriptionSupportFileName = '';
      medication.prescriptionSupportUrl = '';
      input.value = '';
      this.notificationService.error('No se pudo subir la receta de soporte.');
    }
  }

  protected getPreferredContactMethods(contact: ResidentTutor): string {
    const methods = [
      contact.preferredContactMethod.phone ? 'Telefono' : '',
      contact.preferredContactMethod.email ? 'Correo' : '',
      contact.preferredContactMethod.sms ? 'SMS' : '',
    ].filter(Boolean);

    return methods.length ? methods.join(', ') : 'Pendiente';
  }

  protected getFunctionalRiskLabels(detail: NewResidentAdmission): string[] {
    const risks = detail.functionalStatus.risks;
    const labels = [
      risks.falls ? 'Caidas' : '',
      risks.disorientation ? 'Desorientacion' : '',
      risks.aggressiveness ? 'Agresividad' : '',
      risks.wandering ? 'Deambulacion errante' : '',
      risks.pressureUlcers ? 'Ulceras por presion' : '',
      risks.choking ? 'Atragantamiento' : '',
      risks.dehydration ? 'Deshidratacion' : '',
      risks.malnutrition ? 'Desnutricion' : '',
      risks.medicationNonAdherence ? 'Omision de medicacion' : '',
      risks.infection ? 'Infecciones' : '',
      risks.depression ? 'Depresion' : '',
      risks.selfHarm ? 'Autolesion' : '',
      risks.other && risks.otherDetail ? risks.otherDetail : risks.other ? 'Otro' : '',
    ].filter(Boolean);

    return labels;
  }

  protected getAlertLabels(detail: NewResidentAdmission): string[] {
    const config = detail.operationalConfig;
    return [
      config.enableMedicationAlerts ? 'Medicacion' : '',
      config.enableMealAlerts ? 'Comida' : '',
      config.enableSleepAlerts ? 'Dormir' : '',
      config.enableAccidentAlerts ? 'Accidente' : '',
      config.enableIncidentAlerts ? 'Incidente' : '',
      config.enableFallAlerts ? 'Caidas' : '',
      config.enableDisorientationAlerts ? 'Desorientacion' : '',
      config.enablePaymentAlerts ? 'Pagos' : '',
    ].filter(Boolean);
  }

  protected getDocumentLabels(detail: NewResidentAdmission): string[] {
    const documents = detail.documents;
    return [
      documents.identification ? 'Identificacion' : '',
      documents.contract ? 'Contrato' : '',
      documents.consent ? 'Consentimiento' : '',
      documents.medicalPrescriptions ? 'Recetas medicas' : '',
    ].filter(Boolean);
  }

  protected getDiagnosticFieldChanges(entry: ResidentDiagnosticHistoryEntry): Array<{ label: string; previous: string; current: string }> {
    const previous = entry.previousMedicalInfo;
    const current = entry.medicalInfo;
    const fields: Array<{ key: keyof ResidentMedicalInfo; label: string }> = [
      { key: 'medicalHistory', label: 'Historial medico' },
      { key: 'chronicDiseases', label: 'Enfermedades cronicas' },
      { key: 'mainDiagnoses', label: 'Diagnosticos principales' },
      { key: 'previousSurgeries', label: 'Cirugias anteriores' },
      { key: 'hospitalizations', label: 'Hospitalizaciones' },
      { key: 'medicalRestrictions', label: 'Restricciones medicas' },
      { key: 'allergies', label: 'Alergias' },
      { key: 'treatingDoctor', label: 'Medico tratante' },
      { key: 'treatingDoctorSpecialty', label: 'Especialidad medica' },
      { key: 'treatingDoctorPhone', label: 'Telefono medico tratante' },
      { key: 'insuranceProvider', label: 'Seguro medico' },
      { key: 'insurancePolicyNumber', label: 'Poliza seguro medico' },
      { key: 'ambulanceInsuranceProvider', label: 'Seguro ambulancia' },
      { key: 'ambulanceInsuranceNumber', label: 'Numero seguro ambulancia' },
    ];

    return fields
      .map(({ key, label }) => ({
        label,
        previous: this.stringifyMedicalValue(previous?.[key] ?? ''),
        current: this.stringifyMedicalValue(current[key] ?? ''),
      }))
      .filter((item) => entry.type === 'initial' || item.previous !== item.current);
  }

  protected getMedicationHistorySnapshot(items: MedicationPlanItem[]): string[] {
    return items.map((item) => {
      const medicationName = item.medicationName?.trim() || 'Medicamento sin nombre';
      const dose = this.getMedicationDoseLabel(item);
      const frequency = item.frequency?.trim() || 'Frecuencia pendiente';
      const route = item.route?.trim() || 'Via pendiente';

      return `${medicationName} · ${dose} · ${frequency} · ${route}`;
    });
  }

  protected getActiveMedicationPlanItems(): MedicationPlanItem[] {
    return this.admissionDraft.medicationPlan.filter(
      (item) => item.medicationName.trim() && item.medicationStatus.trim().toLowerCase() === 'activo',
    );
  }

  protected isMedicationScheduled(medication: MedicationPlanItem): boolean {
    return this.scheduledMedicationKeys().includes(this.buildMedicationScheduleKey(medication));
  }

  protected isMedicationProgrammable(medication: MedicationPlanItem): boolean {
    const status = medication.medicationStatus.trim().toLowerCase();
    return status !== 'suspendido' && status !== 'finalizado';
  }

  protected getResidentInitials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  protected displayResidentText(value: string | null | undefined, fallback = 'Pendiente'): string {
    return value && value.trim() ? value : fallback;
  }

  protected formatHealthRecordDate(record: ResidentHealthCurrentRecord): string {
    const raw = record.updatedAt ?? record.createdAt;
    if (!raw) return '';
    let date: Date | null = null;
    if (raw instanceof Date) {
      date = raw;
    } else if (typeof raw === 'object' && 'toMillis' in raw && typeof (raw as { toMillis: () => number }).toMillis === 'function') {
      date = new Date((raw as { toMillis: () => number }).toMillis());
    } else if (typeof raw === 'string' || typeof raw === 'number') {
      date = new Date(raw);
    }
    if (!date || Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  protected displayResidentAge(value: number | null | undefined): string {
    return typeof value === 'number' && value > 0 ? `${value} años` : 'Pendiente';
  }

  private detectResidentVitalAlerts(record: ResidentHealthCurrentRecord | null): AffectedVital[] {
    if (!record) return [];
    const alerts: AffectedVital[] = [];

    if (record.bloodPressure) {
      const parts = record.bloodPressure.replace(/\s/g, '').split('/');
      const sys = parts[0] ? parseInt(parts[0], 10) : NaN;
      const dia = parts[1] ? parseInt(parts[1], 10) : NaN;
      if (!Number.isNaN(sys)) {
        if (sys < 90) alerts.push({ vital: 'Presión sistólica', value: `${sys} mmHg`, normalRange: '90–140 mmHg', direction: 'Baja' });
        else if (sys > 140) alerts.push({ vital: 'Presión sistólica', value: `${sys} mmHg`, normalRange: '90–140 mmHg', direction: 'Alta' });
      }
      if (!Number.isNaN(dia)) {
        if (dia < 60) alerts.push({ vital: 'Presión diastólica', value: `${dia} mmHg`, normalRange: '60–90 mmHg', direction: 'Baja' });
        else if (dia > 90) alerts.push({ vital: 'Presión diastólica', value: `${dia} mmHg`, normalRange: '60–90 mmHg', direction: 'Alta' });
      }
    }
    if (record.heartRate) {
      const hr = parseInt(record.heartRate, 10);
      if (!Number.isNaN(hr)) {
        if (hr < 60) alerts.push({ vital: 'Frecuencia cardiaca', value: `${hr} bpm`, normalRange: '60–100 bpm', direction: 'Baja' });
        else if (hr > 100) alerts.push({ vital: 'Frecuencia cardiaca', value: `${hr} bpm`, normalRange: '60–100 bpm', direction: 'Alta' });
      }
    }
    if (record.glucose) {
      const g = parseInt(record.glucose, 10);
      if (!Number.isNaN(g)) {
        if (g < 70) alerts.push({ vital: 'Glucosa', value: `${g} mg/dL`, normalRange: '70–140 mg/dL', direction: 'Baja (hipoglucemia)' });
        else if (g > 140) alerts.push({ vital: 'Glucosa', value: `${g} mg/dL`, normalRange: '70–140 mg/dL', direction: 'Alta' });
      }
    }
    if (record.oxygenSaturation) {
      const spo2 = parseInt(record.oxygenSaturation, 10);
      if (!Number.isNaN(spo2) && spo2 < 95) {
        alerts.push({ vital: 'Saturación O₂', value: `${spo2}%`, normalRange: '≥ 95%', direction: 'Baja' });
      }
    }
    return alerts;
  }

  protected async createVitalHealthAlert() {
    const resident = this.selectedResident();
    const profile = this.profile();
    const user = this.authService.user();
    const alerts = this.residentVitalAlerts();
    if (!resident || !profile?.customerId || !user || !alerts.length) return;

    this.creatingVitalAlert.set(true);
    try {
      const description = alerts
        .map((a) => `${a.vital}: ${a.value} (${a.direction}, rango normal ${a.normalRange})`)
        .join(' | ');

      await this.alertService.createAlert({
        customerId: profile.customerId,
        type: 'alerta_salud',
        priority: 'alta' as AlertPriority,
        residentId: resident.id,
        residentName: resident.name,
        branchId: resident.branchId ?? '',
        branchName: resident.branchName ?? '',
        description: `Indicadores clínicos fuera de rango — ${description}`,
        reportedBy: user.uid,
        reportedByName: user.displayName || profile.name || '',
        notifyTutor: false,
        affectedVitals: alerts,
      });

      this.notificationService.success('Alerta de salud generada correctamente.');
    } catch {
      this.notificationService.error('No se pudo crear la alerta de salud.');
    } finally {
      this.creatingVitalAlert.set(false);
    }
  }

  protected async editSelectedResident() {
    const resident = this.selectedResident();

    if (!resident) {
      return;
    }

    await this.startResidentEdit(resident.id, 'Datos');
  }

  protected async openResidentMedicalHistory(residentId: string) {
    const resident = this.residents().find((item) => item.id === residentId);

    if (!resident) {
      return;
    }

    this.selectResident(residentId);
    this.loadingMedicalHistory.set(true);
    this.medicalHistoryModalOpen.set(true);
    this.openResidentActionMenuId.set(null);

    try {
      const entries = await this.residentService.getDiagnosticHistory(residentId);
      this.diagnosticHistoryEntries.set(entries);
    } catch {
      this.notificationService.error('No se pudo cargar el historial medico.');
      this.diagnosticHistoryEntries.set([]);
    } finally {
      this.loadingMedicalHistory.set(false);
    }
  }

  protected async openResidentMedicationHistory(residentId: string) {
    const resident = this.residents().find((item) => item.id === residentId);

    if (!resident) {
      return;
    }

    this.selectResident(residentId);
    this.loadingMedicationHistory.set(true);
    this.medicationHistoryModalOpen.set(true);
    this.openResidentActionMenuId.set(null);

    try {
      const entries = await this.residentService.getMedicationHistory(residentId);
      this.medicationHistoryEntries.set(entries);
    } catch {
      this.notificationService.error('No se pudo cargar el historial de medicacion.');
      this.medicationHistoryEntries.set([]);
    } finally {
      this.loadingMedicationHistory.set(false);
    }
  }

  protected async openResidentHealthHistory(residentId: string) {
    const resident = this.residents().find((item) => item.id === residentId);

    if (!resident) {
      return;
    }

    this.selectResident(residentId);
    this.loadingHealthHistory.set(true);
    this.healthHistoryModalOpen.set(true);
    this.openResidentActionMenuId.set(null);

    try {
      const [current, history] = await Promise.all([
        this.residentService.getResidentHealthCurrent(residentId),
        this.residentService.getResidentHealthHistory(residentId),
      ]);
      this.healthCurrentRecord.set(current);
      this.healthHistoryEntries.set(history);
    } catch {
      this.notificationService.error('No se pudo cargar el historial de salud.');
      this.healthCurrentRecord.set(null);
      this.healthHistoryEntries.set([]);
    } finally {
      this.loadingHealthHistory.set(false);
    }
  }

  protected async openResidentPaymentHistory(residentId: string) {
    const resident = this.residents().find((item) => item.id === residentId);

    if (!resident) {
      return;
    }

    this.selectResident(residentId);
    this.loadingPaymentHistory.set(true);
    this.paymentHistoryModalOpen.set(true);
    this.paymentHistoryEntries.set([]);
    this.residentPaymentStatus.set(null);
    this.pendingPaymentMonths.set([]);
    this.openResidentActionMenuId.set(null);

    try {
      const branchId = resident.branchId ?? '';
      const [entries, calendarMonths] = await Promise.all([
        this.residentService.getResidentPayments(residentId, branchId),
        branchId ? this.branchService.getPaymentCalendarByBranchIds([branchId]) : Promise.resolve([]),
      ]);
      this.paymentHistoryEntries.set(entries);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const source = this.residentSources()[residentId];
      const rawAdmission = (source?.['personalData'] as Record<string, unknown> | undefined)?.['admissionDate'];
      const admissionDate = rawAdmission ? new Date(`${rawAdmission}T00:00:00`) : null;
      const paidMonthIds = new Set(entries.map((e) => e.calendarMonthId));
      const pending = calendarMonths.filter((m) => {
        if (paidMonthIds.has(m.id)) return false;
        const cutoff = m.cutoffDate ? new Date(m.cutoffDate + 'T00:00:00') : null;
        if (!cutoff || cutoff >= today) return false;
        if (admissionDate && cutoff < admissionDate) return false;
        return true;
      });
      this.pendingPaymentMonths.set(pending);
      this.residentPaymentStatus.set(pending.length > 0 ? 'pendiente' : 'corriente');
    } catch {
      this.notificationService.error('No se pudo cargar el historial de pagos.');
    } finally {
      this.loadingPaymentHistory.set(false);
    }
  }

  protected async openResidentMedication(residentId: string) {
    await this.startResidentEdit(residentId, 'Medicacion');
  }

  protected async startResidentEdit(residentId: string, formTab: AdmissionFormTab) {
    const resident = this.residents().find((item) => item.id === residentId);

    if (!resident || !['Nuevos ingresos', 'Activos'].includes(resident.tab)) {
      return;
    }

    await this.refreshResidentTutorData(resident.id);

    const source = this.residentSources()[resident.id];
    if (!source) {
      this.notificationService.warning('No se encontro la informacion completa del residente para editar.');
      return;
    }

    this.editingResidentId.set(resident.id);
    this.admissionDraft = this.createAdmissionFromResidentSource(source);
    this.selectedTab.set('Alta de Residente');
    this.selectedAdmissionFormTab.set(formTab);
    this.openResidentActionMenuId.set(null);

    try {
      const admissionCurrent = await this.residentService.getResidentAdmissionCurrent(resident.id);

      if (admissionCurrent) {
        this.admissionDraft.operationalConfig.branchId = admissionCurrent.branchId || this.admissionDraft.operationalConfig.branchId;
        this.admissionDraft.operationalConfig.branchName = admissionCurrent.branchName || this.admissionDraft.operationalConfig.branchName;
        this.admissionDraft.operationalConfig.roomId = admissionCurrent.roomId || this.admissionDraft.operationalConfig.roomId;
        this.admissionDraft.operationalConfig.roomName = admissionCurrent.roomName || this.admissionDraft.operationalConfig.roomName;
        this.admissionDraft.operationalConfig.roomType = admissionCurrent.roomType || this.admissionDraft.operationalConfig.roomType;
        this.admissionDraft.operationalConfig.residentStatusTab =
          (admissionCurrent.residentStatusTab as ResidentStatusTab) || this.admissionDraft.operationalConfig.residentStatusTab;
      }
    } catch {
      this.notificationService.warning('No se pudo leer admission/current; se usaran los datos disponibles del residente.');
    }

    if (this.admissionDraft.operationalConfig.branchId) {
      await this.selectResidentBranch(
        this.admissionDraft.operationalConfig.branchId,
        this.admissionDraft.operationalConfig.roomId || undefined,
      );
      if (this.admissionDraft.operationalConfig.roomId) {
        this.selectResidentRoom(this.admissionDraft.operationalConfig.roomId);
      }
      await this.loadScheduledMedicationKeys(resident.id, this.admissionDraft.operationalConfig.branchId);
    }

    this.notificationService.info(`Continuando edicion de ${resident.name}.`);
  }

  protected cancelResidentEdit() {
    this.editingResidentId.set(null);
    this.scheduledMedicationKeys.set([]);
    this.admissionDraft = this.createEmptyAdmission();
    this.selectedTab.set('Activos');

    if (this.selectedBranchFilter() !== this.allBranchesValue) {
      this.admissionDraft.operationalConfig.branchId = this.selectedBranchFilter();
      this.admissionDraft.operationalConfig.branchName = this.getSelectedBranchFilterName();
      void this.loadRoomsByBranch(this.selectedBranchFilter());
    }
  }

  protected addBelonging() {
    const name = this.newBelongingName().trim();
    if (!name) return;
    this.admissionDraft.belongingsAndSupplies.belongings.push(this.createInventoryItem(name));
    this.newBelongingName.set('');
  }

  protected removeBelonging(index: number) {
    this.admissionDraft.belongingsAndSupplies.belongings.splice(index, 1);
  }

  protected toggleBelonging(index: number) {
    const item = this.admissionDraft.belongingsAndSupplies.belongings[index];
    if (item) item.covered = !item.covered;
  }

  protected addSupply() {
    const name = this.newSupplyName().trim();
    if (!name) return;
    this.admissionDraft.belongingsAndSupplies.supplies.push(this.createInventoryItem(name));
    this.newSupplyName.set('');
  }

  protected removeSupply(index: number) {
    this.admissionDraft.belongingsAndSupplies.supplies.splice(index, 1);
  }

  protected toggleSupply(index: number) {
    const item = this.admissionDraft.belongingsAndSupplies.supplies[index];
    if (item) item.covered = !item.covered;
  }

  protected addMedicationRow() {
    this.admissionDraft.medicationPlan.push(this.createEmptyMedication());
  }

  protected copyTutorToEmergency() {
    this.admissionDraft.emergencyContact = {
      ...this.admissionDraft.emergencyContact,
      name: this.admissionDraft.tutor.name,
      phone: this.admissionDraft.tutor.phone,
      email: this.admissionDraft.tutor.email,
      relation: this.admissionDraft.tutor.relation,
      permissions: {
        ...this.admissionDraft.tutor.permissions,
      },
      preferredContactMethod: {
        ...this.admissionDraft.tutor.preferredContactMethod,
      },
    };
  }

  protected removeMedicationRow(index: number) {
    if (this.admissionDraft.medicationPlan.length === 1) {
      this.admissionDraft.medicationPlan = [this.createEmptyMedication()];
      return;
    }

    this.admissionDraft.medicationPlan.splice(index, 1);
  }

  protected addPrescription() {
    const rx = this.createEmptyPrescription();
    this.admissionDraft.prescriptions.push(rx);
    this.admissionDraft.medicationPlan.push({ ...this.createEmptyMedication(), prescriptionId: rx.id });
  }

  protected removePrescription(prescriptionId: string) {
    if (this.admissionDraft.prescriptions.length <= 1) return;
    this.admissionDraft.prescriptions = this.admissionDraft.prescriptions.filter((p) => p.id !== prescriptionId);
    this.admissionDraft.medicationPlan = this.admissionDraft.medicationPlan.filter(
      (m) => (m.prescriptionId ?? '') !== prescriptionId,
    );
    if (!this.admissionDraft.medicationPlan.length) {
      this.admissionDraft.medicationPlan = [this.createEmptyMedication()];
    }
  }

  protected getMedicationsWithIndexForPrescription(prescriptionId: string): { medication: MedicationPlanItem; globalIndex: number }[] {
    return this.admissionDraft.medicationPlan
      .map((medication, globalIndex) => ({ medication, globalIndex }))
      .filter(({ medication }) => (medication.prescriptionId ?? '') === prescriptionId);
  }

  protected addMedicationToPrescription(prescriptionId: string) {
    this.admissionDraft.medicationPlan.push({ ...this.createEmptyMedication(), prescriptionId });
  }

  protected removeMedicationFromPrescription(globalIndex: number, prescriptionId: string) {
    const count = this.admissionDraft.medicationPlan.filter(
      (m) => (m.prescriptionId ?? '') === prescriptionId,
    ).length;

    if (count <= 1) {
      this.admissionDraft.medicationPlan[globalIndex] = { ...this.createEmptyMedication(), prescriptionId };
      return;
    }

    this.admissionDraft.medicationPlan.splice(globalIndex, 1);
  }

  protected hasPrescriptionSchedulable(prescriptionId: string): boolean {
    return this.getMedicationsWithIndexForPrescription(prescriptionId).some(({ medication }) =>
      this.isMedicationProgrammable(medication),
    );
  }

  protected async schedulePrescription(prescriptionId: string) {
    const schedulable = this.getMedicationsWithIndexForPrescription(prescriptionId).filter(
      ({ medication }) => this.isMedicationProgrammable(medication) && !this.isMedicationScheduled(medication),
    );

    if (!schedulable.length) {
      this.notificationService.info('Todos los medicamentos de esta receta ya están programados.');
      return;
    }

    for (const { globalIndex } of schedulable) {
      await this.scheduleMedication(globalIndex);
    }
  }

  protected async uploadPrescriptionDoc(prescriptionId: string, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const prescription = this.admissionDraft.prescriptions.find((p) => p.id === prescriptionId);
    const profile = this.profile();

    if (!file || !prescription || !profile?.customerId) {
      input.value = '';
      return;
    }

    prescription.prescriptionFileName = file.name;
    this.notificationService.info(`Subiendo receta: ${file.name}`);

    try {
      const upload = await this.residentService.uploadMedicationPrescription({
        customerId: profile.customerId,
        residentId: this.editingResidentId() ?? undefined,
        medicationName: prescription.treatmentName.trim() || prescriptionId,
        file,
      });

      prescription.prescriptionFileName = upload.fileName;
      prescription.prescriptionUrl = upload.downloadUrl;
      this.notificationService.success('Receta subida correctamente.');
    } catch {
      this.notificationService.error('No se pudo subir la receta.');
      prescription.prescriptionFileName = '';
      input.value = '';
    }
  }

  protected getExpiringMedications(
    medications: MedicationPlanItem[],
  ): { medication: MedicationPlanItem; index: number; daysLeft: number }[] {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return medications
      .map((medication, index) => ({ medication, index }))
      .filter(({ medication }) => {
        if (medication.indefinite || !medication.endDate || !medication.medicationName.trim()) return false;
        const status = medication.medicationStatus.toLowerCase();
        if (status === 'suspendido' || status === 'finalizado') return false;
        const end = new Date(`${medication.endDate}T00:00:00`);
        if (Number.isNaN(end.getTime())) return false;
        const diffDays = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return diffDays <= 14;
      })
      .map(({ medication, index }) => {
        const end = new Date(`${medication.endDate}T00:00:00`);
        const daysLeft = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return { medication, index, daysLeft };
      });
  }

  protected getIndefiniteMedications(
    medications: MedicationPlanItem[],
  ): { medication: MedicationPlanItem; index: number }[] {
    return medications
      .map((medication, index) => ({ medication, index }))
      .filter(({ medication }) => {
        if (!medication.indefinite || !medication.medicationName.trim()) return false;
        const status = medication.medicationStatus.toLowerCase();
        return status !== 'suspendido' && status !== 'finalizado';
      });
  }

  protected openDeactivateMedicationModal(
    residentId: string,
    branchId: string,
    medication: MedicationPlanItem,
    medicationIndex: number,
  ) {
    this.medicationQuickActionModal.set({ residentId, branchId, medication, medicationIndex, action: 'deactivate' });
  }

  protected openReprogramMedicationModal(
    residentId: string,
    branchId: string,
    medication: MedicationPlanItem,
    medicationIndex: number,
  ) {
    this.reprogramDate.set(this.toDateValue(new Date()));
    this.reprogramTime.set(medication.lastAppliedAt.split('T')[1] ?? '08:00');
    this.reprogramDuration.set(medication.durationDays);
    this.medicationQuickActionModal.set({ residentId, branchId, medication, medicationIndex, action: 'reprogram' });
  }

  protected closeMedicationQuickActionModal() {
    this.medicationQuickActionModal.set(null);
  }

  protected async confirmDeactivateMedication() {
    const modal = this.medicationQuickActionModal();
    if (!modal) return;

    try {
      await this.residentService.updateMedicationStatusInSubcollection(modal.residentId, modal.medicationIndex, {
        medicationStatus: 'suspendido',
      });
      const source = this.residentSources()[modal.residentId];
      if (source) {
        const plan = [...((source['medicationPlan'] as MedicationPlanItem[] | undefined) ?? [])];
        if (plan[modal.medicationIndex]) {
          plan[modal.medicationIndex] = { ...plan[modal.medicationIndex], medicationStatus: 'suspendido' };
          this.residentSources.set({ ...this.residentSources(), [modal.residentId]: { ...source, medicationPlan: plan } });
        }
      }
      this.notificationService.success(`Medicamento suspendido: ${modal.medication.medicationName}.`);
      this.medicationQuickActionModal.set(null);
    } catch {
      this.notificationService.error('No se pudo suspender el medicamento.');
    }
  }

  protected async confirmReprogramMedication() {
    const modal = this.medicationQuickActionModal();
    if (!modal) return;

    const date = this.reprogramDate();
    const time = this.reprogramTime();
    const durationDays = this.reprogramDuration();

    if (!date) {
      this.notificationService.warning('Selecciona la nueva fecha de última aplicación.');
      return;
    }

    const lastAppliedAt = `${date}T${time}`;
    const nextApplicationAt = this.calculateNextMedicationApplication(lastAppliedAt, modal.medication.frequency);
    const endDate = this.calculateMedicationProgramEndDate(lastAppliedAt, durationDays);

    try {
      await this.residentService.updateMedicationStatusInSubcollection(modal.residentId, modal.medicationIndex, {
        lastAppliedAt,
        nextApplicationAt,
        endDate,
        durationDays,
      });
      const source = this.residentSources()[modal.residentId];
      if (source) {
        const plan = [...((source['medicationPlan'] as MedicationPlanItem[] | undefined) ?? [])];
        if (plan[modal.medicationIndex]) {
          plan[modal.medicationIndex] = {
            ...plan[modal.medicationIndex],
            lastAppliedAt,
            nextApplicationAt,
            endDate,
            durationDays,
          };
          this.residentSources.set({ ...this.residentSources(), [modal.residentId]: { ...source, medicationPlan: plan } });
        }
      }
      this.notificationService.success(`Medicamento reprogramado: ${modal.medication.medicationName}.`);
      this.medicationQuickActionModal.set(null);
    } catch {
      this.notificationService.error('No se pudo reprogramar el medicamento.');
    }
  }

  protected toggleMedicationIndefinite(index: number, enabled: boolean) {
    const medication = this.admissionDraft.medicationPlan[index];

    if (!medication) {
      return;
    }

    if (this.isSingleDoseFrequency(medication.frequency)) {
      medication.indefinite = false;
      return;
    }

    medication.indefinite = enabled;
  }

  protected updateMedicationFrequency(index: number, frequency: string) {
    const medication = this.admissionDraft.medicationPlan[index];

    if (!medication) {
      return;
    }

    medication.frequency = frequency;
    medication.nextApplicationAt = this.calculateNextMedicationApplication(medication.lastAppliedAt, frequency);
    medication.endDate = this.calculateMedicationProgramEndDate(medication.lastAppliedAt, medication.durationDays);

    if (this.isSingleDoseFrequency(frequency)) {
      medication.indefinite = false;
    }
  }

  protected updateMedicationDuration(index: number, durationDays: number | null) {
    const medication = this.admissionDraft.medicationPlan[index];

    if (!medication) {
      return;
    }

    medication.durationDays = durationDays;
    medication.endDate = this.calculateMedicationProgramEndDate(medication.lastAppliedAt, durationDays);
  }

  protected async uploadResidentPhoto(event: Event): Promise<boolean> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const profile = this.profile();

    if (!file) {
      return false;
    }

    if (!profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer para subir la foto del residente.');
      input.value = '';
      return false;
    }

    this.notificationService.info(`Subiendo foto: ${file.name}`);

    try {
      const upload = await this.residentService.uploadResidentProfilePhoto({
        customerId: profile.customerId,
        residentId: this.editingResidentId() ?? undefined,
        residentName: this.admissionDraft.personalData.fullName || 'residente',
        file,
      });


      this.admissionDraft.personalData.photoFileName = upload.fileName;
      this.admissionDraft.personalData.urlProfile = upload.downloadUrl;
      this.notificationService.success(`Foto guardada en Storage: ${upload.fileName}`);
      return true;
    } catch {
      this.admissionDraft.personalData.photoFileName = '';
      this.admissionDraft.personalData.urlProfile = '';
      input.value = '';
      this.notificationService.error('No se pudo subir la foto del residente.');
      return false;
    }
  }

  protected triggerResidentAvatarUpload(residentId: string, input: HTMLInputElement) {
    const resident = this.residents().find((item) => item.id === residentId);
    const source = this.residentSources()[residentId];

    if (!resident || !source || !['Nuevos ingresos', 'Activos'].includes(resident.tab)) {
      this.notificationService.warning('No se puede actualizar la foto de este residente desde este estado.');
      return;
    }

    this.editingResidentId.set(residentId);
    this.admissionDraft = this.createAdmissionFromResidentSource(source);
    input.click();
  }

  protected async uploadResidentPhotoFromDetail(residentId: string, event: Event) {
    const currentUser = this.user();
    const profile = this.profile();
    const source = this.residentSources()[residentId];
    const input = event.target as HTMLInputElement;

    if (!currentUser || !profile?.customerId || !source) {
      this.notificationService.error('No se pudo preparar la actualización de la foto del residente.');
      input.value = '';
      return;
    }

    const uploadSucceeded = await this.uploadResidentPhoto(event);

    if (!uploadSucceeded) {
      return;
    }

    const urlProfile = this.admissionDraft.personalData.urlProfile.trim();
    const photoFileName = this.admissionDraft.personalData.photoFileName.trim();

    if (!urlProfile) {
      this.notificationService.error('La imagen se subió, pero no se obtuvo la URL del avatar.');
      input.value = '';
      return;
    }

    const personalData = (source['personalData'] as Partial<ResidentPersonalData> | undefined) ?? {};

    try {
      await this.residentService.saveResident({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        createdBy: currentUser.uid,
        changedByName: currentUser.displayName || profile.name || '',
        id: residentId,
        resident: {
          ...source,
          personalData: {
            ...personalData,
            photoFileName,
            urlProfile,
          },
        },
      });

      this.residentSources.set({
        ...this.residentSources(),
        [residentId]: {
          ...source,
          personalData: {
            ...personalData,
            photoFileName,
            urlProfile,
          },
        },
      });
      this.notificationService.success('Avatar actualizado correctamente.');
    } catch {
      this.notificationService.error('La foto se subió a Storage, pero no se pudo guardar en el residente.');
    } finally {
      input.value = '';
    }
  }

  protected toggleAmbulanceInsurance(enabled: boolean) {
    this.admissionDraft.medicalInfo.hasAmbulanceInsurance = enabled;

    if (!enabled) {
      this.admissionDraft.medicalInfo.ambulanceInsuranceProvider = '';
      this.admissionDraft.medicalInfo.ambulanceInsuranceNumber = '';
    }
  }

  protected async saveAdmission() {
    if (this.savingAdmission()) {
      return;
    }

    const currentUser = this.user();
    const profile = this.profile();
    const personalData = this.admissionDraft.personalData;
    const medicalInfo = this.admissionDraft.medicalInfo;
    const healthInfo = this.admissionDraft.healthInfo;
    const functionalStatus = this.admissionDraft.functionalStatus;
    const careRoutine = this.admissionDraft.careRoutine;
    const tutor = this.admissionDraft.tutor;
    const operationalConfig = this.admissionDraft.operationalConfig;
    const normalizedMedicationPlan = this.admissionDraft.medicationPlan.map((medication) => ({
      ...medication,
      dose: this.composeMedicationDose(medication),
    }));

    const hasRequiredResidentData =
      Boolean(personalData.fullName.trim()) &&
      personalData.age !== null &&
      Boolean(personalData.birthDate) &&
      Boolean(personalData.gender) &&
      Boolean(personalData.maritalStatus) &&
      Boolean(personalData.address.trim()) &&
      Boolean(personalData.neighborhood.trim()) &&
      Boolean(personalData.municipality.trim()) &&
      Boolean(personalData.state.trim()) &&
      Boolean(personalData.admissionDate);

    if (!hasRequiredResidentData) {
      this.notificationService.warning('Completa todos los datos obligatorios del residente para darlo de alta.');
      return;
    }

    if (!currentUser || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer para guardar el residente.');
      return;
    }

    const newResident: ResidentRecord = {
      id: '',
      tab: operationalConfig.residentStatusTab,
      branchId: operationalConfig.branchId,
      branchName: operationalConfig.branchName,
      name: personalData.fullName.trim(),
      room: operationalConfig.roomName || 'Habitacion por asignar',
      age: personalData.age ?? this.calculateAge(personalData.birthDate),
      admissionDate: this.formatAdmissionDate(personalData.admissionDate),
      currentState: `Alta en seguimiento ${operationalConfig.followUpType} con prioridad ${operationalConfig.priorityLevel}`,
      badgeTone: operationalConfig.priorityLevel === 'alta' || operationalConfig.priorityLevel === 'critica' ? 'watch' : 'new',
      diagnosis: medicalInfo.mainDiagnoses || 'Pendiente documentar diagnostico principal',
      mobility: functionalStatus.mobility,
      feeding: `Dieta ${careRoutine.diet}${careRoutine.feedingAssistance ? ' con asistencia' : ''}${careRoutine.dietaryRestrictions ? ` · ${careRoutine.dietaryRestrictions}` : ''}`,
      notes: `Tipo ${medicalInfo.patientType}. Cuidador asignado: ${operationalConfig.assignedCaregiver || 'por asignar'}.`,
      family: [
        {
          name: tutor.name || 'Tutor pendiente',
          relation: tutor.relation || 'Relacion pendiente',
          phone: tutor.phone || 'Telefono pendiente',
          priority: tutor.permissions.viewInformation ? 'Acceso familiar activo' : 'Permisos por definir',
        },
      ],
      history: [
        {
          date: this.formatAdmissionDate(personalData.admissionDate),
          event: 'Alta de Residente',
          note: `Se crea expediente inicial con plan de medicacion, rutina de cuidados y configuracion operativa.`,
        },
      ],
    };

    this.savingAdmission.set(true);
    const wasEditing = Boolean(this.editingResidentId());

    try {
      const residentId = await this.residentService.saveResident({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        createdBy: currentUser.uid,
        changedByName: currentUser.displayName || profile.name || '',
        id: this.editingResidentId() ?? undefined,
        resident: {
          ...newResident,
          personalData: {
            ...personalData,
            roomNumber: operationalConfig.roomName,
          },
          medicalInfo,
          healthInfo,
          functionalStatus,
          careRoutine,
          medicationPlan: normalizedMedicationPlan,
          tutor: {
            ...tutor,
            uidResident: this.editingResidentId() ?? undefined,
            branchId: operationalConfig.branchId,
            branchName: operationalConfig.branchName,
          },
          emergencyContact: {
            ...this.admissionDraft.emergencyContact,
            uidResident: this.editingResidentId() ?? undefined,
            branchId: operationalConfig.branchId,
            branchName: operationalConfig.branchName,
          },
          financialInfo: this.admissionDraft.financialInfo,
          documents: this.admissionDraft.documents,
          belongingsAndSupplies: this.admissionDraft.belongingsAndSupplies,
          operationalConfig,
        },
      });

      this.admissionDraft.tutor.uidResident = residentId;
      this.admissionDraft.tutor.branchId = operationalConfig.branchId;
      this.admissionDraft.tutor.branchName = operationalConfig.branchName;
      this.admissionDraft.emergencyContact.uidResident = residentId;
      this.admissionDraft.emergencyContact.branchId = operationalConfig.branchId;
      this.admissionDraft.emergencyContact.branchName = operationalConfig.branchName;

      await this.residentService.saveResidentTutorContacts({
        residentId,
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        changedBy: currentUser.uid,
        changedByName: currentUser.displayName || profile.name || '',
        branchId: operationalConfig.branchId,
        branchName: operationalConfig.branchName,
        tutor: this.admissionDraft.tutor,
        emergencyContact: this.admissionDraft.emergencyContact,
      });

      if (operationalConfig.branchId && operationalConfig.roomId) {
        await this.branchService.syncBranchOccupancy(profile.customerId, operationalConfig.branchId, currentUser.uid);
      }

      await this.loadResidents(profile.customerId);
      await this.loadBranches(profile.customerId);

      if (operationalConfig.branchId) {
        await this.loadRoomsByBranch(operationalConfig.branchId);
      }

      this.admissionDraft = this.createEmptyAdmission();
      this.editingResidentId.set(null);
      if (this.selectedBranchFilter() !== this.allBranchesValue) {
        this.admissionDraft.operationalConfig.branchId = this.selectedBranchFilter();
        this.admissionDraft.operationalConfig.branchName = this.getSelectedBranchFilterName();
        await this.loadRoomsByBranch(this.selectedBranchFilter());
      }

      this.selectedTab.set(operationalConfig.residentStatusTab);
      this.selectedResidentId.set(residentId);
      this.notificationService.success(
        operationalConfig.branchId && operationalConfig.roomId
          ? `${wasEditing ? 'Cambios guardados' : `Paciente ${newResident.name} guardado`} en residents y asignado a su habitacion.`
          : `${wasEditing ? 'Cambios guardados' : `Paciente ${newResident.name} guardado`} en residents. Puedes completar asignacion y demas datos despues.`,
      );
      if (wasEditing && this.scheduledMedicationKeys().length > 0) {
        this.notificationService.info(
          'La programacion de medicacion existente no se modifica automaticamente al editar el residente.',
        );
      }
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo guardar el alta del residente.${detail}`);
    } finally {
      this.savingAdmission.set(false);
    }
  }

  protected async logout() {
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }

  private async loadProfile() {
    const currentUser = this.user();

    if (!currentUser) {
      this.loading.set(false);
      return;
    }

    const profile = await this.authService.getProfile(currentUser.uid);
    this.profile.set(profile);

    if (profile?.customerId) {
      await Promise.all([
        this.loadBranches(profile.customerId),
        this.loadResidents(profile.customerId),
      ]);
    }

    this.loading.set(false);
  }

  private async loadBranches(customerId: string) {
    try {
      const branches = await this.branchService.getBranches<ResidentBranchOption>(customerId);
      this.branchOptions.set(
        branches.map((branch) => ({
          id: branch.id,
          name: branch.name,
          availableSpaces: branch.availableSpaces ?? 0,
        })),
      );
      this.branchCosts.set(
        Object.fromEntries(
          branches.map((branch) => [
            branch.id,
            {
              sharedRoom: this.toNullableNumber((branch as ResidentBranchOption & { costs?: { sharedRoom?: unknown } }).costs?.sharedRoom),
              individualRoom: this.toNullableNumber((branch as ResidentBranchOption & { costs?: { individualRoom?: unknown } }).costs?.individualRoom),
            },
          ]),
        ),
      );

      if (this.selectedBranchFilter() !== this.allBranchesValue) {
        const selectedBranch = this.branchOptions().find((branch) => branch.id === this.selectedBranchFilter());
        if (!selectedBranch) {
          this.branchContextService.setSelectedBranch(this.allBranchesValue);
        }
      }
    } catch (error) {
      this.branchCosts.set({});
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar sedes para asignacion.${detail}`);
    }
  }

  private async loadResidents(customerId: string) {
    try {
      const residents = await this.residentService.getResidents<Record<string, unknown>>(customerId);
      const residentsWithTutorData = await Promise.all(
        residents.map(async (resident) => {
          const residentId = String(resident['id'] ?? '');

          if (!residentId) {
            return resident;
          }

          const tutorRecord = await this.residentService.getResidentTutorCurrent(residentId);

          if (!tutorRecord) {
            return resident;
          }

          return {
            ...resident,
            residentTutorCurrent: tutorRecord,
            tutor: tutorRecord.tutor,
            emergencyContact: tutorRecord.emergencyContact,
          };
        }),
      );

      this.residentSources.set(
        Object.fromEntries(
          residentsWithTutorData.map((resident) => [String(resident['id'] ?? ''), resident]),
        ),
      );
      const normalizedResidents = residentsWithTutorData.map((resident) => this.normalizeResidentRecord(resident));
      this.residents.set(normalizedResidents);

      const firstResident = normalizedResidents.find((resident) => resident.tab === this.selectedTab());
      if (this.selectedTab() !== 'Alta de Residente') {
        this.selectedResidentId.set(firstResident?.id ?? '');
      }
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar residentes guardados.${detail}`);
    }
  }

  private async loadRoomsByBranch(branchId: string, preserveRoomId?: string) {
    this.loadingRooms.set(true);

    try {
      const rooms = await this.branchService.getRoomsByBranch(branchId);
      this.roomOptions.set(
        rooms.filter((room) => {
          const availableSpaces = room.availableSpaces ?? room.capacity ?? 0;
          return availableSpaces > 0 || room.id === preserveRoomId;
        }),
      );
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar habitaciones disponibles.${detail}`);
    } finally {
      this.loadingRooms.set(false);
    }
  }

  private async loadScheduledMedicationKeys(residentId: string, branchId: string) {
    try {
      const schedules = await this.residentService.getMedicationSchedulesByResidentAndBranch(residentId, branchId);
      this.scheduledMedicationKeys.set(
        schedules.map((schedule) => this.buildMedicationScheduleKey(schedule)),
      );
    } catch {
      this.scheduledMedicationKeys.set([]);
    }
  }

  private async refreshResidentTutorData(residentId: string) {
    try {
      const tutorRecord = await this.residentService.getResidentTutorCurrent(residentId);

      if (!tutorRecord) {
        return;
      }

      const currentSources = this.residentSources();
      const currentResidentSource = currentSources[residentId];

      if (!currentResidentSource) {
        return;
      }

      this.residentSources.set({
        ...currentSources,
        [residentId]: {
          ...currentResidentSource,
          residentTutorCurrent: tutorRecord,
          tutor: tutorRecord.tutor,
          emergencyContact: tutorRecord.emergencyContact,
        },
      });
    } catch {
      this.notificationService.warning('No se pudo refrescar residentTutor/current; se usaran los datos disponibles.');
    }
  }

  private createEmptyAdmission(): NewResidentAdmission {
    const defaultRx = this.createEmptyPrescription();
    return {
      personalData: {
        fullName: '',
        age: null,
        birthDate: '',
        gender: 'No especificado',
        maritalStatus: 'No especificado',
        curp: '',
        state: '',
        municipality: '',
        neighborhood: '',
        address: '',
        photoFileName: '',
        urlProfile: '',
        roomNumber: '',
        admissionDate: '',
      },
      medicalInfo: {
        medicalHistory: '',
        previousSurgeries: '',
        hospitalizations: '',
        mainDiagnoses: '',
        chronicDiseases: '',
        allergies: '',
        currentMedication: '',
        patientType: 'asistido',
        treatingDoctor: '',
        treatingDoctorSpecialty: '',
        treatingDoctorPhone: '',
        medicalRestrictions: '',
        insuranceProvider: '',
        insurancePolicyNumber: '',
        hasAmbulanceInsurance: false,
        ambulanceInsuranceProvider: '',
        ambulanceInsuranceNumber: '',
      },
      healthInfo: {
        heightCm: null,
        weightKg: null,
        bloodType: '',
        bloodPressure: '',
        heartRate: '',
        glucose: '',
        cholesterol: '',
        oxygenSaturation: '',
      },
      functionalStatus: {
        mobility: '',
        cognitiveStatus: '',
        risks: {
          falls: false,
          disorientation: false,
          aggressiveness: false,
          wandering: false,
          pressureUlcers: false,
          choking: false,
          dehydration: false,
          malnutrition: false,
          medicationNonAdherence: false,
          infection: false,
          depression: false,
          selfHarm: false,
          other: false,
          otherDetail: '',
        },
      },
      careRoutine: {
        diet: '',
        mealTimes: '',
        feedingAssistance: false,
        dietaryRestrictions: '',
        specialDietNotes: '',
      },
      prescriptions: [defaultRx],
      medicationPlan: [{ ...this.createEmptyMedication(), prescriptionId: defaultRx.id }],
      tutor: {
        name: '',
        phone: '',
        email: '',
        relation: '',
        permissions: {
          viewInformation: true,
          receiveAlerts: true,
          pay: false,
        },
        preferredContactMethod: {
          phone: true,
          email: false,
          sms: false,
        },
      },
      emergencyContact: {
        name: '',
        phone: '',
        email: '',
        relation: '',
        permissions: {
          viewInformation: false,
          receiveAlerts: true,
          pay: false,
        },
        preferredContactMethod: {
          phone: true,
          email: false,
          sms: true,
        },
      },
      financialInfo: {
        baseMonthlyFee: null,
        includedServices: '',
        additionalServices: '',
        paymentMethod: '',
        cutoffDate: '',
      },
      documents: {
        identification: false,
        contract: false,
        consent: false,
        medicalPrescriptions: false,
      },
      belongingsAndSupplies: {
        belongings: [],
        supplies: [],
        generalNotes: '',
      },
      operationalConfig: {
        branchId: '',
        branchName: '',
        roomId: '',
        roomName: '',
        roomType: '',
        residentStatusTab: 'Activos',
        assignedCaregiver: '',
        priorityLevel: 'media',
        followUpType: 'clinico',
        enableMedicationAlerts: true,
        enableMealAlerts: false,
        enableSleepAlerts: false,
        enableAccidentAlerts: false,
        enableIncidentAlerts: false,
        enableFallAlerts: true,
        enableDisorientationAlerts: false,
        enablePaymentAlerts: false,
      },
    };
  }

  private createAdmissionFromResidentSource(source: Record<string, unknown>): NewResidentAdmission {
    const empty = this.createEmptyAdmission();
    const personalData = (source['personalData'] as Partial<ResidentPersonalData> | undefined) ?? {};
    const medicalInfo = (source['medicalInfo'] as Partial<ResidentMedicalInfo> | undefined) ?? {};
    const healthInfo = (source['healthInfo'] as Partial<ResidentHealthInfo> | undefined) ?? {};
    const functionalStatus = (source['functionalStatus'] as Partial<ResidentFunctionalStatus> | undefined) ?? {};
    const careRoutine = (source['careRoutine'] as Partial<ResidentCareRoutine> | undefined) ?? {};
    const medicationPlan = (source['medicationPlan'] as MedicationPlanItem[] | undefined) ?? [];
    const sourcePrescriptions = (source['prescriptions'] as ResidentPrescriptionGroup[] | undefined) ?? [];
    const residentTutorCurrent =
      (source['residentTutorCurrent'] as { tutor?: Partial<ResidentTutor>; emergencyContact?: Partial<ResidentTutor> } | undefined) ??
      {};
    const tutor = residentTutorCurrent.tutor ?? ((source['tutor'] as Partial<ResidentTutor> | undefined) ?? {});
    const emergencyContact =
      residentTutorCurrent.emergencyContact ??
      ((source['emergencyContact'] as Partial<ResidentTutor> | undefined) ?? {});
    const financialInfo = (source['financialInfo'] as Partial<ResidentFinancialInfo> | undefined) ?? {};
    const documents = (source['documents'] as Partial<ResidentDocuments> | undefined) ?? {};
    const belongingsAndSupplies = (source['belongingsAndSupplies'] as Partial<ResidentBelongingsAndSupplies> | undefined) ?? {};
    const operationalConfig = (source['operationalConfig'] as Partial<ResidentOperationalConfig> | undefined) ?? {};

    return {
      personalData: {
        ...empty.personalData,
        ...personalData,
      },
      medicalInfo: {
        ...empty.medicalInfo,
        ...medicalInfo,
      },
      healthInfo: {
        ...empty.healthInfo,
        ...healthInfo,
        heightCm: healthInfo.heightCm ?? (functionalStatus as Record<string, unknown>)['heightCm'] as number | null ?? empty.healthInfo.heightCm,
        weightKg: healthInfo.weightKg ?? (functionalStatus as Record<string, unknown>)['weightKg'] as number | null ?? empty.healthInfo.weightKg,
        bloodType: healthInfo.bloodType ?? String((functionalStatus as Record<string, unknown>)['bloodType'] ?? empty.healthInfo.bloodType),
        bloodPressure: healthInfo.bloodPressure ?? String((functionalStatus as Record<string, unknown>)['bloodPressure'] ?? empty.healthInfo.bloodPressure),
        heartRate: healthInfo.heartRate ?? String((functionalStatus as Record<string, unknown>)['heartRate'] ?? empty.healthInfo.heartRate),
        glucose: healthInfo.glucose ?? String((functionalStatus as Record<string, unknown>)['glucose'] ?? empty.healthInfo.glucose),
        cholesterol: healthInfo.cholesterol ?? String((functionalStatus as Record<string, unknown>)['cholesterol'] ?? empty.healthInfo.cholesterol),
      },
      functionalStatus: {
        ...empty.functionalStatus,
        ...functionalStatus,
        risks: {
          ...empty.functionalStatus.risks,
          ...(functionalStatus.risks ?? {}),
        },
      },
      careRoutine: {
        ...empty.careRoutine,
        ...careRoutine,
      },
      prescriptions: (() => {
        if (sourcePrescriptions.length) return sourcePrescriptions;
        const fallbackRx = this.createEmptyPrescription();
        return [fallbackRx];
      })(),
      medicationPlan: (() => {
        const rxId = sourcePrescriptions.length
          ? (sourcePrescriptions[0]?.id ?? '')
          : (empty.prescriptions[0]?.id ?? '');
        const items = medicationPlan.length ? medicationPlan : [this.createEmptyMedication()];
        return items.map((item) => ({
          ...this.createEmptyMedication(),
          ...item,
          prescriptionId: item.prescriptionId || rxId,
        }));
      })(),
      tutor: {
        ...empty.tutor,
        ...tutor,
        permissions: {
          ...empty.tutor.permissions,
          ...(tutor.permissions ?? {}),
        },
        preferredContactMethod: {
          ...empty.tutor.preferredContactMethod,
          ...(tutor.preferredContactMethod ?? {}),
        },
      },
      emergencyContact: {
        ...empty.emergencyContact,
        ...emergencyContact,
        permissions: {
          ...empty.emergencyContact.permissions,
          ...(emergencyContact.permissions ?? {}),
        },
        preferredContactMethod: {
          ...empty.emergencyContact.preferredContactMethod,
          ...(emergencyContact.preferredContactMethod ?? {}),
        },
      },
      financialInfo: {
        ...empty.financialInfo,
        ...financialInfo,
      },
      documents: {
        ...empty.documents,
        ...documents,
      },
      belongingsAndSupplies: {
        belongings: (belongingsAndSupplies.belongings as ResidentInventoryItem[] | undefined) ?? [],
        supplies: (belongingsAndSupplies.supplies as ResidentInventoryItem[] | undefined) ?? [],
        generalNotes: belongingsAndSupplies.generalNotes ?? '',
      },
      operationalConfig: {
        ...empty.operationalConfig,
        ...operationalConfig,
      },
    };
  }

  private normalizeResidentRecord(resident: Partial<ResidentRecord> & { id?: string }): ResidentRecord {
    const personalData = (resident as { personalData?: Partial<ResidentPersonalData> }).personalData;
    const medicalInfo = (resident as { medicalInfo?: Partial<ResidentMedicalInfo> }).medicalInfo;
    const functionalStatus = (resident as { functionalStatus?: Partial<ResidentFunctionalStatus> }).functionalStatus;
    const careRoutine = (resident as { careRoutine?: Partial<ResidentCareRoutine> }).careRoutine;
    const operationalConfig = (resident as { operationalConfig?: Partial<ResidentOperationalConfig> }).operationalConfig;
    const residentTutorCurrent = (resident as {
      residentTutorCurrent?: { tutor?: Partial<ResidentTutor>; emergencyContact?: Partial<ResidentTutor> };
    }).residentTutorCurrent;
    const tutor = residentTutorCurrent?.tutor ?? (resident as { tutor?: Partial<ResidentTutor> }).tutor;
    const tab = resident.tab || 'Activos';
    const badgeTone =
      resident.badgeTone ||
      (tab === 'Inactivos' || tab === 'Baja'
        ? 'inactive'
        : tab === 'Hospital'
          ? 'critical'
          : tab === 'Nuevos ingresos'
          ? 'new'
          : tab === 'Activos'
            ? 'stable'
            : 'watch');

    return {
      id: resident.id || `resident-${Date.now()}`,
      tab,
      branchId: resident.branchId || operationalConfig?.branchId || '',
      branchName: resident.branchName || operationalConfig?.branchName || 'Sin sede asignada',
      name: resident.name || personalData?.fullName || 'Residente sin nombre',
      room: resident.room || operationalConfig?.roomName || personalData?.roomNumber || 'Habitacion no definida',
      age: resident.age ?? personalData?.age ?? this.calculateAge(personalData?.birthDate || ''),
      admissionDate: resident.admissionDate || personalData?.admissionDate || 'Fecha pendiente',
      currentState: resident.currentState || 'Sin estado actual',
      badgeTone,
      diagnosis: resident.diagnosis || medicalInfo?.mainDiagnoses || 'Sin diagnostico',
      mobility: resident.mobility || functionalStatus?.mobility || 'Sin movilidad definida',
      feeding:
        resident.feeding ||
        (careRoutine?.diet
          ? `Dieta ${careRoutine.diet}${careRoutine.feedingAssistance ? ' con asistencia' : ''}`
          : 'Sin alimentacion definida'),
      notes: resident.notes || 'Sin observaciones',
      family: resident.family || (tutor?.name ? [{
        name: tutor.name,
        relation: tutor.relation || 'Relacion pendiente',
        phone: tutor.phone || 'Telefono pendiente',
        priority: 'Contacto principal',
      }] : []),
      history: resident.history || [],
    };
  }

  private createInventoryItem(name: string): ResidentInventoryItem {
    return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name, covered: false, notes: '' };
  }

  private createEmptyPrescription(): ResidentPrescriptionGroup {
    return {
      id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      treatmentName: '',
      conditionInfo: '',
      prescriptionFileName: '',
      prescriptionUrl: '',
    };
  }

  private createEmptyMedication(): MedicationPlanItem {
    return {
      medicationName: '',
      medicationStatus: '',
      dose: '',
      doseType: '',
      quantity: '',
      strength: '',
      frequency: '',
      lastAppliedAt: '',
      nextApplicationAt: '',
      durationDays: null,
      endDate: '',
      indefinite: false,
      route: 'oral',
      prescriptionSupportFileName: '',
      prescriptionSupportUrl: '',
      observations: '',
    };
  }

  private composeMedicationDose(medication: MedicationPlanItem): string {
    const parts = [
      medication.doseType?.trim() || '',
      medication.quantity?.trim() ? `Cantidad ${medication.quantity}` : '',
      medication.strength?.trim() || '',
    ].filter(Boolean);

    return parts.join(' · ');
  }

  private buildMedicationScheduleKey(
    medication: Pick<MedicationPlanItem, 'medicationName' | 'doseType' | 'quantity' | 'strength' | 'frequency'>,
  ): string;
  private buildMedicationScheduleKey(
    medication: Pick<ResidentMedicationScheduleRecord, 'medicationName' | 'doseType' | 'quantity' | 'strength' | 'frequency'>,
  ): string;
  private buildMedicationScheduleKey(
    medication: {
      medicationName: string;
      doseType: string;
      quantity: string;
      strength: string;
      frequency: string;
    },
  ): string {
    return [
      medication.medicationName.trim().toLowerCase(),
      medication.doseType.trim().toLowerCase(),
      medication.quantity.trim().toLowerCase(),
      medication.strength.trim().toLowerCase(),
      medication.frequency.trim().toLowerCase(),
    ].join('|');
  }

  private isSingleDoseFrequency(frequency: string): boolean {
    return frequency.trim().toLowerCase() === '1 sola vez';
  }

  private calculateNextMedicationApplication(lastAppliedAt: string, frequency: string): string {
    if (!lastAppliedAt || !frequency.trim()) {
      return '';
    }

    const baseDate = new Date(lastAppliedAt);

    if (Number.isNaN(baseDate.getTime())) {
      return '';
    }

    return this.toDateTimeLocalValue(this.residentService.getNextMedicationScheduleDate(baseDate, frequency));
  }

  private calculateMedicationProgramEndDate(lastAppliedAt: string, durationDays: number | null): string {
    if (!lastAppliedAt || !durationDays || durationDays < 1) {
      return '';
    }

    const baseDate = new Date(lastAppliedAt);

    if (Number.isNaN(baseDate.getTime())) {
      return '';
    }

    const endDate = new Date(baseDate);
    endDate.setDate(endDate.getDate() + (durationDays - 1));

    return this.toDateValue(endDate);
  }

  private toDateValue(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private toDateTimeLocalValue(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    const hours = `${date.getHours()}`.padStart(2, '0');
    const minutes = `${date.getMinutes()}`.padStart(2, '0');

    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  private stringifyMedicalValue(value: unknown): string {
    if (typeof value === 'boolean') {
      return value ? 'Si' : 'No';
    }

    if (typeof value === 'string') {
      return value.trim() || 'Pendiente';
    }

    if (value === null || value === undefined) {
      return 'Pendiente';
    }

    return String(value);
  }

  private calculateAge(birthDate: string): number {
    if (!birthDate) {
      return 0;
    }

    const birth = new Date(birthDate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const monthDelta = today.getMonth() - birth.getMonth();

    if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birth.getDate())) {
      age -= 1;
    }

    return Number.isFinite(age) ? age : 0;
  }

  private updateBaseMonthlyFeeFromAssignment() {
    const branchId = this.admissionDraft.operationalConfig.branchId;
    const normalizedRoomType = this.normalizeRoomTypeForCosts(this.admissionDraft.operationalConfig.roomType);
    const branchCosts = this.branchCosts()[branchId];

    if (!branchId || !normalizedRoomType || !branchCosts) {
      this.admissionDraft.financialInfo.baseMonthlyFee = null;
      return;
    }

    this.admissionDraft.financialInfo.baseMonthlyFee =
      normalizedRoomType === 'compartida'
        ? branchCosts.sharedRoom
        : branchCosts.individualRoom;
  }

  private normalizeRoomTypeForCosts(roomType: string): 'compartida' | 'individual' | '' {
    const normalized = roomType.trim().toLowerCase();

    if (normalized === 'compartida') {
      return 'compartida';
    }

    if (normalized === 'individual' || normalized === 'privada') {
      return 'individual';
    }

    return '';
  }

  private toNullableNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim()) {
      const normalized = Number.parseFloat(value.replace(/[^0-9.-]+/g, ''));
      return Number.isFinite(normalized) ? normalized : null;
    }

    return null;
  }

  private formatAdmissionDate(date: string): string {
    if (!date) {
      return 'Fecha pendiente';
    }

    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${date}T00:00:00`));
  }
}
