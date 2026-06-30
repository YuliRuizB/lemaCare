import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { RESIDENT_EVENT_STRUCTURE, type ResidentEventSubType, type ResidentEventType } from './interfaces/events';
import { NotificationService } from './notification.service';
import { CalendarActiveResidentRecord, CalendarEventRecord, CalendarService } from './services/calendar.service';
import { BranchService } from './services/branch.service';
import { AlertService } from './services/alert.service';
import { EmailService } from './services/email.service';
import { PushNotificationService } from './services/push-notification.service';
import { ResidentHealthCurrentRecord, ResidentMedicationScheduleRecord, ResidentService } from './services/resident.service';

type CareTab = 'Registro rapido' | 'Medicación' | 'Agenda del dia' | 'Historial' | 'Salud diaria';
type MedicationShiftFilter = 'Todos' | 'Día' | 'Noche';
type MedicationUrgencyTone = 'green' | 'yellow' | 'red';

interface MedicationConfirmationToast {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}

interface QuickEventCard {
  title: string;
  subtitle: string;
  total: string;
  tone: 'teal' | 'gold' | 'coral';
}

interface CareHistoryItem {
  date: string;
  resident: string;
  category: string;
  description: string;
  staff: string;
}

interface ResidentDailyHealthRow {
  residentId: string;
  residentName: string;
  bloodPressure: string;
  heartRate: string;
  glucose: string;
  oxygenSaturation: string;
  weightKg: number | null;
  lastUpdatedAt: unknown;
  updatedByName: string;
}

interface VitalAlertItem {
  vital: string;
  value: string;
  normalRange: string;
  direction: string;
}

interface CareBranchOption {
  id: string;
  name: string;
}

type QuickRegisterScope = 'one' | 'all';

interface QuickRegisterSelection {
  category: string;
  categoryKey: ResidentEventType;
  action: string;
  actionKey: ResidentEventSubType;
}

interface QuickRegisterActionGroup {
  key: ResidentEventType;
  label: string;
  actions: Array<{
    key: ResidentEventSubType;
    label: string;
  }>;
}

@Component({
  selector: 'app-care-operations-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './care-operations.page.html',
  styleUrl: './care-operations.page.css',
})
export class CareOperationsPage {
  private readonly medicationAreaId = 'migvspSgq9lh3esWbwDR';
  protected readonly allBranchesValue = inject(BranchContextService).allBranchesValue;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly calendarService = inject(CalendarService);
  private readonly branchService = inject(BranchService);
  private readonly branchContextService = inject(BranchContextService);
  private readonly residentService = inject(ResidentService);
  private readonly notificationService = inject(NotificationService);
  private readonly emailService = inject(EmailService);
  private readonly alertService = inject(AlertService);
  private readonly pushService = inject(PushNotificationService);
  private readonly destroyRef = inject(DestroyRef);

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

  protected readonly tabs: CareTab[] = ['Registro rapido', 'Agenda del dia', 'Medicación', 'Salud diaria', 'Historial'];
  protected readonly selectedTab = signal<CareTab>('Registro rapido');
  protected readonly branchOptions = signal<CareBranchOption[]>([]);
  protected readonly selectedBranchId = this.branchContextService.selectedBranchId;
  protected readonly quickRegisterModalOpen = signal(false);
  protected readonly quickRegisterScope = signal<QuickRegisterScope>('one');
  protected readonly quickRegisterResidentId = signal('');
  protected readonly quickRegisterActiveCategory = signal(RESIDENT_EVENT_STRUCTURE[0]?.label ?? '');
  protected readonly quickRegisterSelectedAction = signal<QuickRegisterSelection | null>(null);
  protected readonly quickRegisterEvents = signal<CalendarEventRecord[]>([]);
  protected readonly quickRegisterResidentsSource = signal<CalendarActiveResidentRecord[]>([]);
  protected readonly quickRegisterActions: QuickRegisterActionGroup[] = RESIDENT_EVENT_STRUCTURE.map((group) => ({
    key: group.key,
    label: group.label,
    actions: group.subEvents.map((subEvent) => ({
      key: subEvent.key,
      label: subEvent.label,
    })),
  }));
  protected readonly quickRegisterVisibleActions = computed(
    () => this.quickRegisterActions.find((group) => group.label === this.quickRegisterActiveCategory()) ?? this.quickRegisterActions[0],
  );

  protected readonly quickCards = [
    {
      title: 'Medicacion',
      subtitle: '',
      total: '13 pendientes',
      tone: 'coral',
    },
    {
      title: 'Alimentacion',
      subtitle: '',
      total: '9 registros',
      tone: 'coral',
    },
    {
      title: 'Rutinas',
      subtitle: '',
      total: '11 tareas',
      tone: 'coral',
    },
    {
      title: 'Terapias',
      subtitle: '',
      total: '6 sesiones',
      tone: 'coral',
    },
    {
      title: 'Incidencias',
      subtitle: '',
      total: '3 abiertas',
      tone: 'coral',
    },
    {
      title: 'Eventos',
      subtitle: '',
      total: '27 eventos',
      tone: 'coral',
    },
  ] as const satisfies QuickEventCard[];

  protected readonly history = [
    {
      date: '20 Abr 2026 · 07:40 AM',
      resident: 'Maria Elena Torres',
      category: 'Medicacion',
      description: 'Se administra antihipertensivo sin incidentes.',
      staff: 'Enf. Daniela Ruiz',
    },
  ] as const satisfies CareHistoryItem[];

  protected readonly quickRegisterResidents = computed(() =>
    this.quickRegisterResidentsSource().map((item) => ({
      id: item.id,
      label: item.name,
    })),
  );
  protected readonly quickRegisterTodayEvents = computed(() => {
    const branchId = this.selectedBranchId();
    const today = this.getTodayDateValue();

    if (!branchId || branchId === this.allBranchesValue) {
      return [];
    }

    return this.quickRegisterEvents()
      .filter((event) => event.branchId === branchId)
      .filter((event) => {
        const startAt = this.getUnknownDateValue(event.startAt);
        if (!startAt) {
          return false;
        }

        const year = startAt.getFullYear();
        const month = String(startAt.getMonth() + 1).padStart(2, '0');
        const day = String(startAt.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}` === today;
      })
      .slice()
      .sort((left, right) => this.getSortableAppliedTime(left.startAt) - this.getSortableAppliedTime(right.startAt));
  });
  protected readonly mealQuickCardSummary = computed(() => {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return 'Selecciona sede';
    }

    const total = this.quickRegisterTodayEvents().filter((event) => event.type === 'meal').length;
    return `${total} registros`;
  });
  protected readonly latestQuickRegisterEvent = computed(() => this.quickRegisterTodayEvents().at(-1) ?? null);
  protected readonly todayAgendaEvents = computed(() =>
    this.quickRegisterTodayEvents()
      .slice()
      .sort((left, right) => this.getSortableAppliedTime(left.startAt) - this.getSortableAppliedTime(right.startAt)),
  );

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  private readonly nowTimestamp = signal(Date.now());
  protected readonly loadingMedicationSchedules = signal(false);
  protected readonly medicationSchedules = signal<ResidentMedicationScheduleRecord[]>([]);
  protected readonly medicationApplyComments = signal<Record<string, string>>({});
  protected readonly medicationConfirmationToast = signal<MedicationConfirmationToast | null>(null);
  protected readonly medicationFilterDate = signal(this.getTodayDateValue());
  protected readonly medicationShiftFilter = signal<MedicationShiftFilter>('Todos');
  protected readonly historyFilterDate = signal(this.getTodayDateValue());
  protected readonly historyResidentFilter = signal('');
  protected readonly dailyHealthRows = signal<ResidentDailyHealthRow[]>([]);
  protected readonly loadingDailyHealth = signal(false);
  protected readonly healthRegisterModalOpen = signal(false);
  protected readonly healthRegisterResidentId = signal('');
  protected readonly healthRegisterResidentName = signal('');
  protected readonly healthRegisterBloodPressure = signal('');
  protected readonly healthRegisterHeartRate = signal('');
  protected readonly healthRegisterGlucose = signal('');
  protected readonly healthRegisterOxygenSaturation = signal('');
  protected readonly healthRegisterWeight = signal('');
  protected readonly savingHealthRecord = signal(false);
  protected readonly vitalAlertModalOpen = signal(false);
  protected readonly vitalAlertItems = signal<VitalAlertItem[]>([]);
  protected readonly vitalAlertResidentId = signal('');
  protected readonly vitalAlertResidentName = signal('');
  protected readonly vitalAlertComment = signal('');
  protected readonly sendingVitalAlert = signal(false);
  private vitalAlertDocId = '';
  private medicationConfirmationResolver: ((value: boolean) => void) | null = null;
  protected readonly medicationQuickCardSummary = computed(() => {
    const branchId = this.selectedBranchId();

    if (branchId === this.allBranchesValue) {
      return 'Selecciona sede';
    }

    const today = new Date(`${this.getTodayDateValue()}T00:00:00`);
    const dayStart = new Date(today);
    dayStart.setHours(7, 0, 0, 0);
    const dayEnd = new Date(today);
    dayEnd.setHours(19, 0, 0, 0);
    const nightEnd = new Date(dayEnd);
    nightEnd.setDate(nightEnd.getDate() + 1);
    nightEnd.setHours(7, 0, 0, 0);

    let dayCount = 0;
    let nightCount = 0;

    for (const schedule of this.medicationSchedules()) {
      if (schedule.applied === true) {
        continue;
      }

      const scheduledAt = this.getMedicationScheduleDate(schedule.scheduledAt);
      if (!scheduledAt) {
        continue;
      }

      if (scheduledAt >= dayStart && scheduledAt < dayEnd) {
        dayCount += 1;
        continue;
      }

      if (scheduledAt >= dayEnd && scheduledAt < nightEnd) {
        nightCount += 1;
      }
    }

    return `Día ${dayCount} · Noche ${nightCount}`;
  });
  protected readonly pendingMedicationSchedules = computed(() =>
    this.medicationSchedules()
      .filter((schedule) => (schedule as { applied?: boolean }).applied !== true)
      .filter((schedule) => this.matchesMedicationFilters(schedule))
      .slice()
      .sort((left, right) => {
        const leftUrgency = this.getMedicationUrgencyState(left);
        const rightUrgency = this.getMedicationUrgencyState(right);

        if (leftUrgency.priority !== rightUrgency.priority) {
          return leftUrgency.priority - rightUrgency.priority;
        }

        const leftTime = this.getMedicationScheduleDate(left.scheduledAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const rightTime = this.getMedicationScheduleDate(right.scheduledAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        return leftTime - rightTime;
      }),
  );
  protected readonly appliedMedicationSchedules = computed(() =>
    this.medicationSchedules()
      .filter((schedule) => schedule.applied === true)
      .filter((schedule) => this.matchesMedicationFilters(schedule)),
  );
  protected readonly historyResidentOptions = computed(() =>
    Array.from(new Set(this.medicationSchedules().filter((schedule) => schedule.applied === true).map((schedule) => schedule.residentName)))
      .filter(Boolean)
      .sort((left, right) => left.localeCompare(right, 'es-MX')),
  );
  protected readonly appliedMedicationHistory = computed(() =>
    this.medicationSchedules()
      .filter((schedule) => schedule.applied === true)
      .filter((schedule) => this.matchesAppliedHistoryFilters(schedule))
      .slice()
      .sort((left, right) => this.getSortableAppliedTime(right.appliedAt) - this.getSortableAppliedTime(left.appliedAt)),
  );

  constructor() {
    const intervalId = window.setInterval(() => {
      this.nowTimestamp.set(Date.now());
    }, 60000);
    this.destroyRef.onDestroy(() => window.clearInterval(intervalId));

    effect(() => {
      const profile = this.profile();
      const branchId = this.selectedBranchId();

      if (!profile?.customerId || !branchId || branchId === this.allBranchesValue) {
        this.medicationSchedules.set([]);
        this.loadingMedicationSchedules.set(false);
        this.quickRegisterEvents.set([]);
        this.quickRegisterResidentsSource.set([]);
        return;
      }

      void this.loadMedicationSchedules(branchId);
      void this.loadQuickRegisterData(profile.customerId, branchId);
    });

    void this.loadProfile();
  }

  protected selectTab(tab: CareTab) {
    this.selectedTab.set(tab);
    if (tab === 'Salud diaria') {
      void this.loadDailyHealthRecords();
    }
  }

  protected openHealthRegisterModal(row: ResidentDailyHealthRow) {
    this.healthRegisterResidentId.set(row.residentId);
    this.healthRegisterResidentName.set(row.residentName);
    this.healthRegisterBloodPressure.set('');
    this.healthRegisterHeartRate.set('');
    this.healthRegisterGlucose.set('');
    this.healthRegisterOxygenSaturation.set('');
    this.healthRegisterWeight.set('');
    this.healthRegisterModalOpen.set(true);
  }

  protected closeHealthRegisterModal() {
    this.healthRegisterModalOpen.set(false);
  }

  protected async submitHealthRecord() {
    const residentId = this.healthRegisterResidentId();
    const bloodPressure = this.healthRegisterBloodPressure().trim();
    const heartRate = this.healthRegisterHeartRate().trim();
    const profile = this.profile();
    const user = this.user();

    if (!bloodPressure || !heartRate) {
      this.notificationService.warning('Presión arterial y frecuencia cardiaca son obligatorias.');
      return;
    }

    if (!profile?.customerId || !user) {
      this.notificationService.error('No se pudo identificar el usuario.');
      return;
    }

    this.savingHealthRecord.set(true);

    try {
      const weightRaw = String(this.healthRegisterWeight() ?? '').trim();
      const weightKg = weightRaw ? Number(weightRaw) : undefined;

      await this.residentService.saveResidentHealthVitals({
        residentId,
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        changedBy: user.uid,
        changedByName: user.displayName || profile.name || '',
        bloodPressure,
        heartRate,
        glucose: this.healthRegisterGlucose().trim() || undefined,
        oxygenSaturation: this.healthRegisterOxygenSaturation().trim() || undefined,
        weightKg: weightKg !== undefined && !Number.isNaN(weightKg) ? weightKg : undefined,
      });

      this.dailyHealthRows.update((rows) =>
        rows.map((row) =>
          row.residentId === residentId
            ? {
                ...row,
                bloodPressure,
                heartRate,
                glucose: this.healthRegisterGlucose().trim() || row.glucose,
                oxygenSaturation: this.healthRegisterOxygenSaturation().trim() || row.oxygenSaturation,
                weightKg: weightKg !== undefined && !Number.isNaN(weightKg) ? weightKg : row.weightKg,
                lastUpdatedAt: new Date(),
                updatedByName: user.displayName || profile.name || '',
              }
            : row,
        ),
      );

      this.notificationService.success(`Vitales registrados para ${this.healthRegisterResidentName()}.`);

      const detectedAlerts = this.detectVitalAlerts(bloodPressure, heartRate, this.healthRegisterGlucose().trim(), this.healthRegisterOxygenSaturation().trim());
      if (detectedAlerts.length) {
        const branchId = this.selectedBranchId();
        const branchName = this.branchOptions().find((b) => b.id === branchId)?.name ?? '';
        const description = detectedAlerts.map((a) => `${a.vital}: ${a.value} (${a.direction})`).join(' | ');

        try {
          this.vitalAlertDocId = await this.alertService.createAlert({
            customerId: profile.customerId,
            type: 'alerta_salud',
            priority: 'alta',
            residentId,
            residentName: this.healthRegisterResidentName(),
            branchId,
            branchName,
            description: `Indicadores clínicos fuera de rango — ${description}`,
            reportedBy: user.uid,
            reportedByName: user.displayName || profile.name || '',
            notifyTutor: false,
            tutorNotified: false,
            affectedVitals: detectedAlerts,
          });
        } catch { this.vitalAlertDocId = ''; }

        this.vitalAlertItems.set(detectedAlerts);
        this.vitalAlertResidentId.set(residentId);
        this.vitalAlertResidentName.set(this.healthRegisterResidentName());
        this.vitalAlertComment.set('');
        this.vitalAlertModalOpen.set(true);
      }

      this.closeHealthRegisterModal();
    } catch (err) {
      console.error('[submitHealthRecord] Error al guardar vitales:', err);
      const msg = err instanceof Error ? err.message : String(err);
      this.notificationService.error(`No se pudo guardar el registro de salud. ${msg}`);
    } finally {
      this.savingHealthRecord.set(false);
    }
  }

  private detectVitalAlerts(bp: string, hr: string, glucose: string, spo2: string): VitalAlertItem[] {
    const alerts: VitalAlertItem[] = [];

    // Presión arterial: parsear "120/80"
    if (bp) {
      const parts = bp.replace(/\s/g, '').split('/');
      const systolic = parts[0] ? parseInt(parts[0], 10) : NaN;
      const diastolic = parts[1] ? parseInt(parts[1], 10) : NaN;
      if (!Number.isNaN(systolic)) {
        if (systolic < 90) alerts.push({ vital: 'Presión arterial (sistólica)', value: `${systolic} mmHg`, normalRange: '90–140 mmHg', direction: 'Por debajo del rango' });
        else if (systolic > 140) alerts.push({ vital: 'Presión arterial (sistólica)', value: `${systolic} mmHg`, normalRange: '90–140 mmHg', direction: 'Por encima del rango' });
      }
      if (!Number.isNaN(diastolic)) {
        if (diastolic < 60) alerts.push({ vital: 'Presión arterial (diastólica)', value: `${diastolic} mmHg`, normalRange: '60–90 mmHg', direction: 'Por debajo del rango' });
        else if (diastolic > 90) alerts.push({ vital: 'Presión arterial (diastólica)', value: `${diastolic} mmHg`, normalRange: '60–90 mmHg', direction: 'Por encima del rango' });
      }
    }

    // Frecuencia cardiaca: extraer número
    if (hr) {
      const hrNum = parseInt(hr, 10);
      if (!Number.isNaN(hrNum)) {
        if (hrNum < 60) alerts.push({ vital: 'Frecuencia cardiaca', value: `${hrNum} bpm`, normalRange: '60–100 bpm', direction: 'Por debajo del rango' });
        else if (hrNum > 100) alerts.push({ vital: 'Frecuencia cardiaca', value: `${hrNum} bpm`, normalRange: '60–100 bpm', direction: 'Por encima del rango' });
      }
    }

    // Glucosa: extraer número
    if (glucose) {
      const gNum = parseInt(glucose, 10);
      if (!Number.isNaN(gNum)) {
        if (gNum < 70) alerts.push({ vital: 'Glucosa', value: `${gNum} mg/dL`, normalRange: '70–140 mg/dL', direction: 'Por debajo del rango (hipoglucemia)' });
        else if (gNum > 140) alerts.push({ vital: 'Glucosa', value: `${gNum} mg/dL`, normalRange: '70–140 mg/dL', direction: 'Por encima del rango' });
      }
    }

    // Saturación O₂: extraer número
    if (spo2) {
      const sNum = parseInt(spo2, 10);
      if (!Number.isNaN(sNum) && sNum < 95) {
        alerts.push({ vital: 'Saturación O₂', value: `${sNum}%`, normalRange: '≥ 95%', direction: 'Por debajo del rango' });
      }
    }

    return alerts;
  }

  protected closeVitalAlertModal() {
    this.vitalAlertModalOpen.set(false);
  }

  protected async sendVitalAlertToTutor() {
    const residentId = this.vitalAlertResidentId();
    const residentName = this.vitalAlertResidentName();
    const profile = this.profile();
    const user = this.user();
    if (!residentId || !profile?.customerId) return;

    this.sendingVitalAlert.set(true);
    try {
      const tutorRecord = await this.residentService.getResidentTutorCurrent(residentId);
      const emails: string[] = [];
      if (tutorRecord?.tutor?.email?.trim()) emails.push(tutorRecord.tutor.email.trim());
      if (tutorRecord?.emergencyContact?.email?.trim()) emails.push(tutorRecord.emergencyContact.email.trim());

      if (!emails.length) {
        this.notificationService.warning('El residente no tiene correo de tutor registrado.');
        return;
      }

      const branchId = this.selectedBranchId();
      const branchName = this.branchOptions().find((b) => b.id === branchId)?.name ?? '';
      const recordedBy = user?.displayName || profile?.name || '';

      for (const email of emails) {
        await this.emailService.sendVitalAlert({
          toEmail: email,
          contactName: tutorRecord?.tutor?.name || 'Familiar',
          residentName,
          branchName,
          alerts: this.vitalAlertItems(),
          comment: this.vitalAlertComment().trim(),
          recordedBy,
        });
      }

      if (this.vitalAlertDocId && user) {
        try {
          await this.alertService.markTutorNotified(
            this.vitalAlertDocId,
            user.uid,
            user.displayName || profile?.name || '',
          );
        } catch { /* no bloquear si falla el update */ }
      }

      this.notificationService.success('Notificación enviada al tutor correctamente.');
      this.closeVitalAlertModal();
    } catch (err) {
      console.error('[sendVitalAlertToTutor]', err);
      this.notificationService.error('No se pudo enviar la notificación al tutor.');
    } finally {
      this.sendingVitalAlert.set(false);
    }
  }

  protected getHealthRecordFreshness(lastUpdatedAt: unknown): 'today' | 'yesterday' | 'old' | 'never' {
    const date = this.getUnknownDateValue(lastUpdatedAt);
    if (!date) return 'never';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const recordDay = new Date(date);
    recordDay.setHours(0, 0, 0, 0);

    if (recordDay.getTime() === today.getTime()) return 'today';
    if (recordDay.getTime() === yesterday.getTime()) return 'yesterday';
    return 'old';
  }

  protected coerceString(value: unknown): string {
    return value == null ? '' : String(value);
  }

  protected formatHealthTimestamp(value: unknown): string {
    const date = this.getUnknownDateValue(value);
    if (!date) return 'Sin registro';
    return date.toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  protected async loadDailyHealthRecords() {
    const residents = this.quickRegisterResidentsSource();
    if (!residents.length) return;

    this.loadingDailyHealth.set(true);

    try {
      const records = await Promise.all(
        residents.map(async (resident): Promise<ResidentDailyHealthRow> => {
          let current: ResidentHealthCurrentRecord | null = null;
          try {
            current = await this.residentService.getResidentHealthCurrent(resident.id);
          } catch { /* keep null */ }

          return {
            residentId: resident.id,
            residentName: resident.name,
            bloodPressure: current?.bloodPressure ?? '',
            heartRate: current?.heartRate ?? '',
            glucose: current?.glucose ?? '',
            oxygenSaturation: current?.oxygenSaturation ?? '',
            weightKg: current?.weightKg ?? null,
            lastUpdatedAt: current?.updatedAt ?? current?.createdAt ?? null,
            updatedByName: current?.updatedByName ?? '',
          };
        }),
      );

      this.dailyHealthRows.set(records.sort((a, b) => a.residentName.localeCompare(b.residentName, 'es-MX')));
    } catch {
      this.notificationService.error('No se pudieron cargar los registros de salud.');
    } finally {
      this.loadingDailyHealth.set(false);
    }
  }

  protected async logout() {
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }

  protected changeBranch(branchId: string) {
    this.branchContextService.setSelectedBranch(branchId || this.allBranchesValue);
  }

  protected changeMedicationFilterDate(value: string) {
    this.medicationFilterDate.set(value || this.getTodayDateValue());
  }

  protected changeMedicationShiftFilter(value: MedicationShiftFilter) {
    this.medicationShiftFilter.set(value || 'Todos');
  }

  protected changeHistoryFilterDate(value: string) {
    this.historyFilterDate.set(value || this.getTodayDateValue());
  }

  protected changeHistoryResidentFilter(value: string) {
    this.historyResidentFilter.set(value || '');
  }

  protected getMedicationUrgencyLabel(schedule: ResidentMedicationScheduleRecord): string {
    return this.getMedicationUrgencyState(schedule).label;
  }

  protected getMedicationUrgencyTone(schedule: ResidentMedicationScheduleRecord): MedicationUrgencyTone {
    return this.getMedicationUrgencyState(schedule).tone;
  }

  protected formatMedicationScheduleTimestamp(value: unknown): string {
    if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
      return new Date((value as { toMillis: () => number }).toMillis()).toLocaleString('es-MX');
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? 'Pendiente' : date.toLocaleString('es-MX');
    }

    return 'Pendiente';
  }

  protected formatMedicationScheduleTime(value: string): string {
    if (!value.trim()) {
      return 'Pendiente';
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  }

  protected getResidentEventTypeDisplayName(type: string): string {
    return RESIDENT_EVENT_STRUCTURE.find((option) => option.key === type)?.displayName ?? type;
  }

  protected getResidentEventSubTypeDisplayLabel(type: string, subType: string): string {
    const category = RESIDENT_EVENT_STRUCTURE.find((option) => option.key === type);
    return category?.subEvents.find((option) => option.key === subType)?.label ?? subType;
  }

  protected getQuickCardSummary(title: string): string {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return title === 'Medicacion' ? this.medicationQuickCardSummary() : 'Selecciona sede';
    }

    if (title === 'Medicacion') {
      return this.medicationQuickCardSummary();
    }

    const events = this.quickRegisterTodayEvents();

    if (title === 'Alimentacion') {
      return `${events.filter((event) => event.type === 'meal').length} registros`;
    }

    if (title === 'Rutinas') {
      return `${events.filter((event) => event.type === 'operation').length} tareas`;
    }

    if (title === 'Terapias') {
      return `${events.filter((event) => event.type === 'therapy').length} sesiones`;
    }

    if (title === 'Incidencias') {
      return `${events.filter((event) => event.type === 'incident').length} abiertas`;
    }

    if (title === 'Eventos') {
      return `${events.length} eventos`;
    }

    return '0 registros';
  }

  protected formatQuickRegisterEventTime(value: unknown): string {
    const date = this.getUnknownDateValue(value);
    if (!date) {
      return 'Pendiente';
    }

    return date.toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  protected formatQuickRegisterResidentNames(event: { residentNames?: string[]; residentName?: string }): string {
    if (Array.isArray(event.residentNames) && event.residentNames.length) {
      return event.residentNames.length > 1 ? 'Todos los residentes' : event.residentNames[0];
    }

    if (event.residentName?.trim()) {
      return event.residentName.trim();
    }

    return 'Grupo de residentes';
  }

  protected async markMedicationApplied(entry: ResidentMedicationScheduleRecord) {
    const currentUser = this.user();
    const profile = this.profile();
    const branchId = this.selectedBranchId();
    const appliedComments = this.medicationApplyComments()[entry.id] ?? '';
    const isExpired = this.getMedicationUrgencyTone(entry) === 'red';
    const appliedAt = new Date().toISOString();

    if (!currentUser || !profile?.customerId || !entry.id || !branchId || branchId === this.allBranchesValue) {
      this.notificationService.warning('No se pudo marcar la dosis como aplicada.');
      return;
    }

    if (isExpired) {
      const shouldContinue = await this.requestMedicationConfirmation({
        title: 'Dosis vencida',
        message: 'Esta dosis está vencida. ¿Deseas marcarla como aplicada?',
        confirmLabel: 'Sí, aplicar',
        cancelLabel: 'Cancelar',
      });

      if (!shouldContinue) {
        return;
      }
    }

    try {
      await this.residentService.markMedicationScheduleApplied(entry.id, {
        appliedBy: currentUser.uid,
        appliedByName: currentUser.displayName || profile?.name || '',
        appliedComments,
      });

      await this.createMedicationAppliedEvent(entry, {
        currentUserUid: currentUser.uid,
        currentUserName: currentUser.displayName || profile?.name || '',
        customerId: profile.customerId,
        customerUid: currentUser.uid,
        appliedAt,
        appliedComments,
      });

      if (isExpired) {
        const shouldReschedule = await this.requestMedicationConfirmation({
          title: 'Reprogramar siguientes dosis',
          message: '¿Deseas reprogramar las siguientes dosis de esta misma programación desde la hora real de aplicación?',
          confirmLabel: 'Sí, reprogramar',
          cancelLabel: 'No reprogramar',
        });

        if (shouldReschedule) {
          await this.residentService.rescheduleFollowingMedicationSchedules(entry, appliedAt, {
            rescheduledBy: currentUser.uid,
            rescheduledByName: currentUser.displayName || profile?.name || '',
          });
        }
      }

      this.medicationApplyComments.update((current) => {
        const next = { ...current };
        delete next[entry.id];
        return next;
      });
      await this.loadMedicationSchedules(branchId);
      this.notificationService.success('Dosis marcada como aplicada.');
    } catch {
      this.notificationService.error('No se pudo marcar la dosis como aplicada.');
    }
  }

  protected updateMedicationApplyComment(scheduleId: string, value: string) {
    this.medicationApplyComments.update((current) => ({
      ...current,
      [scheduleId]: value,
    }));
  }

  protected openQuickRegisterModal() {
    this.quickRegisterModalOpen.set(true);
    this.quickRegisterScope.set('one');
    this.quickRegisterResidentId.set(this.quickRegisterResidents()[0]?.id ?? '');
    this.quickRegisterActiveCategory.set(this.quickRegisterActions[0]?.label ?? '');
    this.quickRegisterSelectedAction.set(null);
  }

  protected closeQuickRegisterModal() {
    this.quickRegisterModalOpen.set(false);
    this.quickRegisterSelectedAction.set(null);
  }

  protected changeQuickRegisterScope(value: QuickRegisterScope) {
    this.quickRegisterScope.set(value);
  }

  protected changeQuickRegisterResident(value: string) {
    this.quickRegisterResidentId.set(value || this.quickRegisterResidents()[0]?.id || '');
  }

  protected changeQuickRegisterCategory(label: string) {
    this.quickRegisterActiveCategory.set(label || this.quickRegisterActions[0]?.label || '');
  }

  protected selectQuickRegisterAction(category: string, categoryKey: ResidentEventType, action: string, actionKey: ResidentEventSubType) {
    this.quickRegisterSelectedAction.set({ category, categoryKey, action, actionKey });
  }

  protected isQuickRegisterActionSelected(category: string, action: string): boolean {
    const selected = this.quickRegisterSelectedAction();
    return selected?.category === category && selected.action === action;
  }

  protected async submitQuickRegisterSelection() {
    const selection = this.quickRegisterSelectedAction();
    const currentUser = this.user();
    const profile = this.profile();
    const branchId = this.selectedBranchId();

    if (!selection) {
      this.notificationService.warning('Selecciona una opción antes de registrar el evento.');
      return;
    }

    if (!currentUser || !profile?.customerId || !branchId || branchId === this.allBranchesValue) {
      this.notificationService.warning('No se pudo registrar el evento.');
      return;
    }

    const isGroup = this.quickRegisterScope() === 'all';
    const selectedResident = this.quickRegisterResidents().find((resident) => resident.id === this.quickRegisterResidentId());
    const residentIds = isGroup ? this.quickRegisterResidents().map((resident) => resident.id) : selectedResident ? [selectedResident.id] : [];
    const residentNames = isGroup
      ? this.quickRegisterResidents().map((resident) => resident.label)
      : selectedResident
        ? [selectedResident.label]
        : [];

    if (!residentIds.length) {
      this.notificationService.warning('No se encontró el residente para registrar el evento.');
      return;
    }

    const audience =
      isGroup
        ? 'todos los residentes de la sede'
        : selectedResident?.label || 'el residente seleccionado';

    try {
      await this.calendarService.saveEvent({
        customerId: profile.customerId,
        customerUid: currentUser.uid,
        createdBy: currentUser.uid,
        createdByName: currentUser.displayName || profile.name || '',
        event: {
          title: selection.category,
          type: selection.categoryKey,
          subType: selection.actionKey,
          branchId,
          active: true,
          allday: false,
          uid: currentUser.uid,
          startAt: new Date().toISOString(),
          uidResident: isGroup ? residentIds[0] : residentIds[0],
          evidenceUrls: [],
          notes: '',
          targetType: isGroup ? 'group' : 'resident',
          residentIds,
          residentNames,
        } as never,
      });

      await this.loadQuickRegisterData(profile.customerId, branchId);
      this.notificationService.success(`Ok, se registró ${selection.category}: ${selection.action} para ${audience}.`);
      this.closeQuickRegisterModal();
    } catch {
      this.notificationService.error('No se pudo registrar el evento.');
    }
  }

  protected confirmMedicationToastAction(confirmed: boolean) {
    this.medicationConfirmationToast.set(null);
    const resolver = this.medicationConfirmationResolver;
    this.medicationConfirmationResolver = null;
    resolver?.(confirmed);
  }

  private getMedicationUrgencyState(schedule: ResidentMedicationScheduleRecord): {
    tone: MedicationUrgencyTone;
    label: string;
    priority: number;
  } {
    this.nowTimestamp();
    const scheduledDate = this.getMedicationScheduleDate(schedule.scheduledAt);

    if (!scheduledDate) {
      return { tone: 'green', label: 'En tiempo', priority: 2 };
    }

    const diffMinutes = (scheduledDate.getTime() - Date.now()) / 60000;

    if (diffMinutes < -30) {
      return { tone: 'red', label: 'Vencida', priority: 0 };
    }

    if (diffMinutes <= 30) {
      return { tone: 'yellow', label: 'Próxima en turno', priority: 1 };
    }

    return { tone: 'green', label: 'En tiempo', priority: 2 };
  }

  private requestMedicationConfirmation(toast: MedicationConfirmationToast): Promise<boolean> {
    if (this.medicationConfirmationResolver) {
      this.medicationConfirmationResolver(false);
      this.medicationConfirmationResolver = null;
    }

    this.medicationConfirmationToast.set(toast);
    return new Promise<boolean>((resolve) => {
      this.medicationConfirmationResolver = resolve;
    });
  }

  private async createMedicationAppliedEvent(
    entry: ResidentMedicationScheduleRecord,
    payload: {
      currentUserUid: string;
      currentUserName: string;
      customerId: string;
      customerUid: string;
      appliedAt: string;
      appliedComments: string;
    },
  ) {
    const medicationEvent = {
      title: 'Aplicacion de Dosis',
      type: 'medication' as const,
      subType: entry.doseType.trim().toLowerCase() === 'inyeccion' ? ('inyeccion' as const) : ('toma_medicamento' as const),
      branchId: entry.branchId,
      active: true,
      allday: false,
      uid: payload.currentUserUid,
      startAt: payload.appliedAt,
      uidResident: entry.residentId,
      notes: payload.appliedComments.trim() || entry.observations || '',
      targetType: 'resident' as const,
      areaId: this.medicationAreaId,
      areaName: 'Enfermeria',
      residentName: entry.residentName,
      branchName: entry.branchName,
      medicationScheduleId: entry.id,
      medicationName: entry.medicationName,
      medicationStatus: entry.medicationStatus,
      route: entry.route,
      doseType: entry.doseType,
      quantity: entry.quantity,
      strength: entry.strength,
      frequency: entry.frequency,
      lastAppliedAt: entry.lastAppliedAt,
      nextApplicationAt: entry.nextApplicationAt,
      appliedAt: payload.appliedAt,
      appliedBy: payload.currentUserUid,
      appliedByName: payload.currentUserName,
      appliedComments: payload.appliedComments.trim(),
      evidenceUrls: [] as string[],
    };

    try {
      await this.calendarService.saveEvent({
        customerId: payload.customerId,
        customerUid: payload.customerUid,
        createdBy: payload.currentUserUid,
        createdByName: payload.currentUserName,
        event: medicationEvent,
      });
    } catch {
      this.notificationService.warning('La dosis se aplicó, pero no se pudo registrar el evento operativo.');
    }
  }

  private async loadQuickRegisterData(customerId: string, branchId: string) {
    try {
      const [events, residents] = await Promise.all([
        this.calendarService.getEvents(),
        this.calendarService.getActiveResidentsByBranch(branchId),
      ]);

      this.quickRegisterEvents.set(events.filter((event) => event.customerId === customerId));
      this.quickRegisterResidentsSource.set(residents);

      if (!this.quickRegisterResidentId() && residents.length) {
        this.quickRegisterResidentId.set(residents[0].id);
      }
    } catch {
      this.quickRegisterEvents.set([]);
      this.quickRegisterResidentsSource.set([]);
    }
  }

  private matchesAppliedHistoryFilters(schedule: ResidentMedicationScheduleRecord): boolean {
    const residentFilter = this.historyResidentFilter().trim().toLowerCase();
    if (residentFilter && schedule.residentName.trim().toLowerCase() !== residentFilter) {
      return false;
    }

    const selectedDate = this.historyFilterDate();
    if (!selectedDate) {
      return true;
    }

    const [year, month, day] = selectedDate.split('-').map((part) => Number.parseInt(part, 10));
    if (!year || !month || !day) {
      return true;
    }

    const appliedDate = this.getUnknownDateValue(schedule.appliedAt);
    if (!appliedDate) {
      return false;
    }

    return (
      appliedDate.getFullYear() === year &&
      appliedDate.getMonth() === month - 1 &&
      appliedDate.getDate() === day
    );
  }

  private getUnknownDateValue(value: unknown): Date | null {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }

    if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
      const date = new Date((value as { toMillis: () => number }).toMillis());
      return Number.isNaN(date.getTime()) ? null : date;
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    }

    return null;
  }

  private getSortableAppliedTime(value: unknown): number {
    return this.getUnknownDateValue(value)?.getTime() ?? 0;
  }

  private matchesMedicationFilters(schedule: ResidentMedicationScheduleRecord): boolean {
    const scheduledDate = this.getMedicationScheduleDate(schedule.scheduledAt);

    if (!scheduledDate) {
      return false;
    }

    const selectedDate = this.medicationFilterDate();
    if (!selectedDate) {
      return true;
    }

    const [year, month, day] = selectedDate.split('-').map((part) => Number.parseInt(part, 10));
    if (!year || !month || !day) {
      return true;
    }

    const shift = this.medicationShiftFilter();
    const fullDayStart = new Date(year, month - 1, day, 0, 0, 0, 0);
    const fullDayEnd = new Date(year, month - 1, day + 1, 0, 0, 0, 0);
    const shiftStart = new Date(year, month - 1, day, 7, 0, 0, 0);
    const dayShiftEnd = new Date(year, month - 1, day, 19, 0, 0, 0);
    const nightShiftEnd = new Date(year, month - 1, day + 1, 7, 0, 0, 0);

    if (shift === 'Día') {
      return scheduledDate >= shiftStart && scheduledDate < dayShiftEnd;
    }

    if (shift === 'Noche') {
      return scheduledDate >= dayShiftEnd && scheduledDate < nightShiftEnd;
    }

    return scheduledDate >= fullDayStart && scheduledDate < fullDayEnd;
  }

  private getMedicationScheduleDate(value: string): Date | null {
    if (!value.trim()) {
      return null;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private getTodayDateValue(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = `${today.getMonth() + 1}`.padStart(2, '0');
    const day = `${today.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private async loadMedicationSchedules(branchId: string) {
    this.loadingMedicationSchedules.set(true);

    try {
      const schedules = await this.residentService.getMedicationSchedulesByBranch(branchId);
      this.medicationSchedules.set(schedules);
    } catch {
      this.medicationSchedules.set([]);
    } finally {
      this.loadingMedicationSchedules.set(false);
    }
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
      try {
        const branches = await this.branchService.getBranches<CareBranchOption>(profile.customerId);
        this.branchOptions.set(branches.map((branch) => ({ id: branch.id, name: branch.name })));
      } catch {
        this.branchOptions.set([]);
      }

      const branchId = this.selectedBranchId() || 'all';
      void this.pushService.requestPermissionAndSaveToken({
        userId: currentUser.uid,
        customerId: profile.customerId,
        branchId,
        userName: currentUser.displayName || profile.name || '',
      });

      this.pushService.listenForeground((title, body) => {
        this.notificationService.info(`${title}: ${body}`);
      });
    }

    this.loading.set(false);
  }
}
