import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Timestamp, collection, getDocs, query, where } from 'firebase/firestore';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { db } from './firebase';
import { ResidentBranchOption } from './interfaces/residents';
import { BranchService, PaymentCalendarRecord } from './services/branch.service';
import { PaymentRecord, PaymentService } from './services/payment.service';
import { ResidentMedicationScheduleRecord, ResidentService } from './services/resident.service';
import { AlertRecord, AlertService } from './services/alert.service';

@Component({
  selector: 'app-home-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
})
export class HomePage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly branchService = inject(BranchService);
  private readonly residentService = inject(ResidentService);
  private readonly alertService = inject(AlertService);
  private readonly paymentService = inject(PaymentService);
  protected readonly branchContextService = inject(BranchContextService);
  private unsubscribeAlerts: (() => void) | null = null;

  protected readonly allBranchesValue = this.branchContextService.allBranchesValue;
  protected readonly selectedBranchId = this.branchContextService.selectedBranchId;
  protected readonly branchOptions = signal<ResidentBranchOption[]>([]);
  protected readonly totalResidents = signal<number | null>(null);
  protected readonly totalEventsToday = signal<number | null>(null);
  protected readonly todayEvents = signal<{ title: string; type: string; subType: string; time: string | null; residentName: string | null }[]>([]);
  protected readonly rawAlerts = signal<AlertRecord[]>([]);
  protected readonly medicationSchedules = signal<ResidentMedicationScheduleRecord[]>([]);
  protected readonly paymentCalendar = signal<PaymentCalendarRecord[]>([]);
  protected readonly registeredPayments = signal<PaymentRecord[]>([]);
  protected readonly paymentResidents = signal<Array<{
    id: string;
    branchId: string;
    resident: string;
    admissionDate: string;
    roomType: string;
    statusTab: string;
  }>>([]);
  protected readonly branchPaymentCosts = signal<Record<string, { sharedRoom: number | null; individualRoom: number | null }>>({});
  protected readonly todayLabel = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  protected readonly currentShiftLabel = computed(() => {
    const hour = this.clock.now().getHours();

    if (hour >= 7 && hour < 15) {
      return 'Matutino';
    }

    if (hour >= 15 && hour < 22) {
      return 'Vespertino';
    }

    return 'Nocturno';
  });
  protected readonly selectedBranchName = computed(() =>
    this.branchOptions().find(b => b.id === this.selectedBranchId())?.name ?? 'Sede seleccionada'
  );
  protected readonly todayAlerts = computed(() => {
    const branchId = this.selectedBranchId();
    if (!branchId || branchId === this.allBranchesValue) {
      return [] as AlertRecord[];
    }

    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);

    return this.rawAlerts()
      .filter((alert) => alert.branchId === branchId)
      .filter((alert) => {
        const createdAt = alert.createdAt?.toDate();
        return Boolean(createdAt && createdAt >= start && createdAt <= end);
      })
      .sort((left, right) => (right.createdAt?.toMillis() ?? 0) - (left.createdAt?.toMillis() ?? 0));
  });
  protected readonly criticalEventsCount = computed<number | null>(() => {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return null;
    }

    return this.todayAlerts().filter((alert) => alert.status !== 'cerrada').length;
  });
  protected readonly criticalEventsSummary = computed(() => {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return '';
    }

    const summaryByType: Record<string, number> = {};
    for (const alert of this.todayAlerts().filter((item) => item.status !== 'cerrada')) {
      const label =
        alert.type === 'emergencia'
          ? 'emergencias'
          : alert.type === 'incidencia'
          ? 'incidencias'
          : 'notificaciones';
      summaryByType[label] = (summaryByType[label] ?? 0) + 1;
    }

    return (
      Object.entries(summaryByType)
        .map(([label, count]) => `${count} ${label}`)
        .join(', ') || 'Sin alertas criticas hoy'
    );
  });
  protected readonly incidentsTodayCount = computed<number | null>(() => {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return null;
    }

    return this.todayAlerts().filter((alert) => alert.type === 'incidencia' || alert.type === 'notificacion').length;
  });
  protected readonly incidentsTodaySummary = computed(() => {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return '';
    }

    const summaryByType: Record<string, number> = {};
    for (const alert of this.todayAlerts().filter((item) => item.type === 'incidencia' || item.type === 'notificacion')) {
      const label = alert.type === 'incidencia' ? 'incidencias' : 'notificaciones';
      summaryByType[label] = (summaryByType[label] ?? 0) + 1;
    }

    return (
      Object.entries(summaryByType)
        .map(([label, count]) => `${count} ${label}`)
        .join(', ') || 'Sin incidencias hoy'
    );
  });
  protected readonly medicationPendingSummary = computed(() => {
    const branchId = this.selectedBranchId();
    if (!branchId || branchId === this.allBranchesValue) {
      return 'Selecciona sede';
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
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
  protected readonly overduePayments = computed(() => {
    const branchId = this.selectedBranchId();
    if (!branchId || branchId === this.allBranchesValue) {
      return [] as Array<{ family: string; amount: string; amountValue: number; days: string }>;
    }

    const currentMonthEntry = this.paymentCalendar().find(
      (entry) => entry.branchId === branchId && entry.month === this.getCurrentSpanishMonth(),
    );
    if (!currentMonthEntry) {
      return [];
    }

    const extensionDate = this.parseIsoDate(currentMonthEntry.extensionDate);
    const today = new Date();
    if (!extensionDate || today <= extensionDate) {
      return [];
    }

    const evaluationPeriod = this.getEvaluationPeriod(currentMonthEntry);
    const branchCosts = this.branchPaymentCosts()[branchId];
    if (!evaluationPeriod || !branchCosts) {
      return [];
    }

    const paidByKey = new Map<string, number>();
    for (const payment of this.registeredPayments().filter((item) => item.branchId === branchId && item.calendarMonthId === currentMonthEntry.id)) {
      const key = `${payment.residentId}-${payment.branchId}-${payment.calendarMonthId}`;
      paidByKey.set(key, (paidByKey.get(key) ?? 0) + (payment.totalAmount ?? 0));
    }

    return this.paymentResidents()
      .filter((resident) => resident.branchId === branchId)
      .filter((resident) => this.isResidentBillableActive(resident.statusTab))
      .map((resident) => {
        const roomType = this.normalizeRoomType(resident.roomType);
        const monthlyAmount =
          roomType === 'compartida'
            ? branchCosts.sharedRoom
            : roomType === 'individual'
            ? branchCosts.individualRoom
            : null;

        if (typeof monthlyAmount !== 'number' || monthlyAmount <= 0) {
          return null;
        }

        const admissionDate = this.parseResidentAdmissionDate(resident.admissionDate);
        const expectedAmount = admissionDate
          ? this.calculateMonthlyCharge(monthlyAmount, admissionDate, evaluationPeriod)
          : monthlyAmount;
        const paymentKey = `${resident.id}-${branchId}-${currentMonthEntry.id}`;
        const paidAmount = paidByKey.get(paymentKey) ?? 0;
        const remainingAmount = Math.max(0, expectedAmount - paidAmount);

        if (remainingAmount <= 0) {
          return null;
        }

        const daysOverdue = Math.max(1, Math.ceil((today.getTime() - extensionDate.getTime()) / 86400000));
        return {
          family: resident.resident,
          amount: this.formatCurrency(remainingAmount),
          amountValue: remainingAmount,
          days: `${daysOverdue} días`,
        };
      })
      .filter((item): item is { family: string; amount: string; amountValue: number; days: string } => Boolean(item))
      .sort((left, right) => right.amountValue - left.amountValue);
  });
  protected readonly overduePaymentsSummary = computed(() => {
    const branchId = this.selectedBranchId();
    if (!branchId || branchId === this.allBranchesValue) {
      return 'Selecciona sede';
    }

    return this.formatCurrency(this.overduePayments().reduce((sum, item) => sum + item.amountValue, 0));
  });
  protected readonly overduePaymentsDetail = computed(() => {
    const branchId = this.selectedBranchId();
    if (!branchId || branchId === this.allBranchesValue) {
      return 'Selecciona sede';
    }

    const count = this.overduePayments().length;
    return count ? `${count} residentes con saldo vencido` : 'Sin pagos vencidos este mes';
  });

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

  protected readonly dashboardMetrics = [
    {
      title: 'Alertas criticas',
      value: '4',
      detail: '2 caidas, 1 saturacion baja, 1 desorientacion aguda',
      tone: 'critical',
    },
    {
      title: 'Medicaciones pendientes',
      value: '13',
      detail: '8 del turno matutino y 5 del turno vespertino',
      tone: 'warning',
    },
    {
      title: 'Incidencias del dia',
      value: '0',
      detail: 'Sin incidencias hoy',
      tone: 'info',
    },
    {
      title: 'Pagos vencidos',
      value: '$48,200',
      detail: '6 familias con saldo fuera de fecha',
      tone: 'finance',
    },
  ];

  protected readonly criticalAlerts = [
    {
      resident: 'Elena Ramirez',
      issue: 'Saturacion de oxigeno por debajo de parametro',
      area: 'Habitacion 12',
      time: 'Hace 8 min',
    },
    {
      resident: 'Jorge Martinez',
      issue: 'Riesgo de caida detectado en traslado',
      area: 'Area comun',
      time: 'Hace 17 min',
    },
    {
      resident: 'Alicia Gomez',
      issue: 'Confusion nocturna reportada por enfermeria',
      area: 'Habitacion 4',
      time: 'Hace 29 min',
    },
  ];

  protected readonly medicationQueue = [
    {
      resident: 'Rosa Navarro',
      medication: 'Losartan 50 mg',
      due: '08:30 AM',
    },
    {
      resident: 'Mario Rivas',
      medication: 'Insulina rapida',
      due: '09:00 AM',
    },
    {
      resident: 'Teresa Mendez',
      medication: 'Nebulizacion',
      due: '09:15 AM',
    },
    {
      resident: 'Carmen Salas',
      medication: 'Anticoagulante oral',
      due: '09:45 AM',
    },
  ];

  protected readonly incidentsToday = computed(() =>
    this.todayAlerts().filter((alert) => alert.type === 'incidencia' || alert.type === 'notificacion'),
  );

  protected readonly operations = [
    {
      label: 'Ocupacion actual',
      value: '57 / 60',
      progress: 95,
    },
    {
      label: 'Personal en turno',
      value: '18 personas',
      progress: 82,
    },
    {
      label: 'Visitas familiares programadas',
      value: '9 visitas',
      progress: 60,
    },
    {
      label: 'Expedientes al dia',
      value: '91%',
      progress: 91,
    },
  ];

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);

  constructor() {
    void this.loadProfile();
    effect(() => {
      const branchId = this.selectedBranchId();
      if (branchId && branchId !== this.allBranchesValue) {
        this.totalResidents.set(null);
        this.totalEventsToday.set(null);
        void this.residentService.countResidentsByBranch(branchId).then(n => this.totalResidents.set(n));
        void this.loadTodayEvents(branchId);
        void this.loadMedicationSchedules(branchId);
      } else {
        this.totalResidents.set(null);
        this.totalEventsToday.set(null);
        this.todayEvents.set([]);
        this.medicationSchedules.set([]);
      }
    });
  }

  ngOnDestroy() {
    this.unsubscribeAlerts?.();
  }

  private async loadTodayEvents(branchId: string): Promise<void> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const snap = await getDocs(query(
      collection(db, 'events'),
      where('branchId', '==', branchId),
      where('createdAt', '>=', Timestamp.fromDate(start)),
      where('createdAt', '<=', Timestamp.fromDate(end)),
    ));

    const subtypeLabels: Record<string, string> = {
      caida: 'caida', lesion: 'lesion', escape_intento: 'escape', conflicto: 'conflicto', emergencia: 'emergencia',
      urgencia: 'urgencia', hospitalizacion: 'hospitalizacion',
    };

    const events: { title: string; type: string; subType: string; time: string | null; residentName: string | null }[] = [];
    const criticalBySubtype: Record<string, number> = {};

    for (const d of snap.docs) {
      const data = d.data();
      const raw = data['createdAt'];
      const date = raw instanceof Timestamp ? raw.toDate() : null;
      const time = date ? date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : null;
      const type = String(data['type'] ?? '');
      const subType = String(data['subType'] ?? '');

      const attendees: { uid: string; name: string; role?: string }[] = Array.isArray(data['attendees']) ? data['attendees'] : [];
      const residentAttendee = attendees.find(a => a.role === 'resident');
      const residentName = residentAttendee?.name ?? null;

      events.push({ title: String(data['title'] ?? 'Sin titulo'), type, subType, time, residentName });

      const isCritical =
        type === 'incident' ||
        (type === 'medical' && (subType === 'urgencia' || subType === 'hospitalizacion'));

      if (isCritical) {
        const label = subtypeLabels[subType] ?? subType;
        criticalBySubtype[label] = (criticalBySubtype[label] ?? 0) + 1;
      }
    }

    this.totalEventsToday.set(events.length);
    this.todayEvents.set(events);
  }

  private async loadMedicationSchedules(branchId: string): Promise<void> {
    try {
      const schedules = await this.residentService.getMedicationSchedulesByBranch(branchId);
      this.medicationSchedules.set(schedules);
    } catch {
      this.medicationSchedules.set([]);
    }
  }

  private getMedicationScheduleDate(value: unknown): Date | null {
    if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
      return new Date((value as { toMillis: () => number }).toMillis());
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    }

    return null;
  }

  protected formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 0,
    }).format(value);
  }

  private normalizePaymentResident(resident: Record<string, unknown>) {
    const personalData = (resident['personalData'] as Record<string, unknown> | undefined) ?? {};
    const operationalConfig = (resident['operationalConfig'] as Record<string, unknown> | undefined) ?? {};

    return {
      id: String(resident['id'] ?? ''),
      branchId: String(resident['branchId'] ?? operationalConfig['branchId'] ?? ''),
      resident: String(resident['name'] ?? personalData['fullName'] ?? 'Residente sin nombre'),
      admissionDate: String(resident['admissionDate'] ?? personalData['admissionDate'] ?? ''),
      roomType: String(operationalConfig['roomType'] ?? ''),
      statusTab: String(resident['tab'] ?? operationalConfig['residentStatusTab'] ?? 'Activos'),
    };
  }

  private getCurrentSpanishMonth(): string {
    return [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ][new Date().getMonth()];
  }

  private getEvaluationPeriod(selectedMonth: PaymentCalendarRecord | null): { monthStart: Date; monthEnd: Date; totalDays: number } | null {
    if (!selectedMonth) {
      return null;
    }

    const cutoffDate = this.parseIsoDate(selectedMonth.cutoffDate);
    const monthIndex = this.getMonthOrder(selectedMonth.month);
    const year = cutoffDate ? cutoffDate.getFullYear() : new Date().getFullYear();

    if (monthIndex < 0) {
      return null;
    }

    const monthStart = new Date(year, monthIndex, 1);
    const monthEnd = new Date(year, monthIndex + 1, 0);

    return { monthStart, monthEnd, totalDays: monthEnd.getDate() };
  }

  private calculateMonthlyCharge(
    monthlyAmount: number,
    admissionDate: Date,
    evaluationPeriod: { monthStart: Date; monthEnd: Date; totalDays: number },
  ): number {
    if (admissionDate < evaluationPeriod.monthStart) {
      return monthlyAmount;
    }

    if (admissionDate > evaluationPeriod.monthEnd) {
      return 0;
    }

    const activeDays = evaluationPeriod.monthEnd.getDate() - admissionDate.getDate() + 1;
    return Math.round(monthlyAmount * (activeDays / evaluationPeriod.totalDays) * 100) / 100;
  }

  private parseResidentAdmissionDate(value: string): Date | null {
    if (!value.trim()) {
      return null;
    }

    const isoDate = this.parseIsoDate(value);
    if (isoDate) {
      return isoDate;
    }

    const formattedMatch = value.trim().match(/^(\d{1,2})\s+([a-zA-Záéíóúñ]+)\s+(\d{4})$/i);
    if (!formattedMatch) {
      return null;
    }

    const day = Number.parseInt(formattedMatch[1], 10);
    const month = this.getSpanishMonthIndex(formattedMatch[2]);
    const year = Number.parseInt(formattedMatch[3], 10);

    if (month < 0 || Number.isNaN(day) || Number.isNaN(year)) {
      return null;
    }

    return new Date(year, month, day);
  }

  private parseIsoDate(value: string): Date | null {
    const trimmedValue = value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedValue)) {
      return null;
    }

    const parsedDate = new Date(`${trimmedValue}T00:00:00`);
    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
  }

  private normalizeRoomType(roomType: string): 'compartida' | 'individual' | '' {
    const normalized = roomType.trim().toLowerCase();
    if (normalized.includes('compart')) {
      return 'compartida';
    }
    if (normalized.includes('individu') || normalized.includes('privad')) {
      return 'individual';
    }
    return '';
  }

  private isResidentBillableActive(statusTab: string): boolean {
    return statusTab.trim().toLowerCase() === 'activos';
  }

  private toNullableNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim()) {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }

  private getMonthOrder(month: string): number {
    return [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ].indexOf(month);
  }

  private getSpanishMonthIndex(value: string): number {
    const normalized = value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const monthMap: Record<string, number> = {
      enero: 0, ene: 0,
      febrero: 1, feb: 1,
      marzo: 2, mar: 2,
      abril: 3, abr: 3,
      mayo: 4, may: 4,
      junio: 5, jun: 5,
      julio: 6, jul: 6,
      agosto: 7, ago: 7,
      septiembre: 8, setiembre: 8, sep: 8, sept: 8,
      octubre: 9, oct: 9,
      noviembre: 10, nov: 10,
      diciembre: 11, dic: 11,
    };

    return monthMap[normalized] ?? -1;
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
      this.unsubscribeAlerts?.();
      this.unsubscribeAlerts = this.alertService.subscribeToAlerts(
        profile.customerId,
        (alerts) => this.rawAlerts.set(alerts),
        () => this.rawAlerts.set([]),
      );

      const branches = await this.branchService.getBranches<{
        id: string;
        name?: string;
        availableSpaces?: number;
        costs?: Record<string, unknown>;
      }>(profile.customerId);

      const mapped = branches.map((branch) => ({
        id: branch.id,
        name: branch.name ?? 'Sede sin nombre',
        availableSpaces: branch.availableSpaces ?? 0,
      }));
      this.branchOptions.set(mapped);
      this.branchPaymentCosts.set(
        Object.fromEntries(
          branches.map((branch) => {
            const costs = (branch['costs'] as Record<string, unknown> | undefined) ?? {};
            return [
              branch.id,
              {
                sharedRoom: this.toNullableNumber(costs['sharedRoom']),
                individualRoom: this.toNullableNumber(costs['individualRoom']),
              },
            ];
          }),
        ),
      );

      try {
        const [paymentCalendar, registeredPayments, residents] = await Promise.all([
          this.branchService.getPaymentCalendarByBranchIds(branches.map((branch) => branch.id)),
          this.paymentService.getPayments(profile.customerId),
          this.residentService.getResidents<Record<string, unknown>>(profile.customerId),
        ]);

        this.paymentCalendar.set(paymentCalendar);
        this.registeredPayments.set(registeredPayments);
        this.paymentResidents.set(residents.map((resident) => this.normalizePaymentResident(resident)));
      } catch {
        this.paymentCalendar.set([]);
        this.registeredPayments.set([]);
        this.paymentResidents.set([]);
      }

      if (
        this.selectedBranchId() === this.allBranchesValue &&
        mapped.length > 0
      ) {
        this.branchContextService.setSelectedBranch(mapped[0].id);
      }
    }

    this.loading.set(false);
  }
}
