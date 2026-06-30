import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Timestamp, collection, getDocs, query, where } from 'firebase/firestore';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { db } from './firebase';
import { NotificationService } from './notification.service';
import { AdditionalCostRecord, BranchService, PaymentCalendarRecord } from './services/branch.service';
import { PaymentRecord, PaymentService } from './services/payment.service';
import { ResidentAdmissionRecord, ResidentService } from './services/resident.service';

type FinanceTab = 'Cobranza' | 'Costos' | 'Calendario de Pagos' | 'Cargos adicionales' | 'Historial';

interface FinanceSummary {
  title: string;
  value: string;
  detail: string;
  tone: 'teal' | 'gold' | 'coral';
}

interface BillingAccount {
  branchId: string;
  branchName: string;
  family: string;
  resident: string;
  costs: string;
  monthlyFee: string;
  dueDate: string;
  balance: string;
  status: string;
}

interface PaymentHistoryItem {
  branchId: string;
  branchName: string;
  date: string;
  family: string;
  concept: string;
  amount: string;
  method: string;
}

interface AdditionalCharge {
  id: string;
  branchId: string;
  branchName: string;
  concept: string;
  amount: string;
  status: string;
}

interface FinanceBranchOption {
  id: string;
  name: string;
}

interface FinanceBranchCost {
  id: string;
  name: string;
  costs: {
    sharedRoom: number | null;
    individualRoom: number | null;
    dailyDay: number | null;
    dailyNight: number | null;
    hourly: number | null;
    penalty: number | null;
  };
}

interface AdditionalChargeDraft {
  id: string | null;
  branchId: string;
  concept: string;
  amount: number | null;
  status: string;
}

interface FinanceBranchAdmissionsMap {
  [branchId: string]: ResidentAdmissionRecord[];
}

interface PaymentCalendarEntry {
  id: string;
  month: string;
  cutoffDate: string;
  extensionDate: string;
}

interface PaymentCalendarBranch {
  branchId: string;
  branchName: string;
  entries: PaymentCalendarEntry[];
}

@Component({
  selector: 'app-finance-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './finance.page.html',
  styleUrl: './finance.page.css',
})
export class FinancePage {
  protected readonly allBranchesValue = inject(BranchContextService).allBranchesValue;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly branchService = inject(BranchService);
  private readonly residentService = inject(ResidentService);
  private readonly notificationService = inject(NotificationService);
  private readonly branchContextService = inject(BranchContextService);
  private readonly paymentService = inject(PaymentService);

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

  protected readonly tabs: FinanceTab[] = ['Cobranza', 'Costos', 'Calendario de Pagos', 'Cargos adicionales', 'Historial'];
  protected readonly selectedTab = signal<FinanceTab>('Cobranza');
  protected readonly selectedBranchFilter = this.branchContextService.selectedBranchId;
  protected readonly branchOptions = signal<FinanceBranchOption[]>([]);
  protected readonly branchCosts = signal<FinanceBranchCost[]>([]);
  protected readonly paymentCalendar = signal<PaymentCalendarBranch[]>([]);
  protected readonly savingBranchCostId = signal<string | null>(null);
  protected readonly savingPaymentCalendarBranchId = signal<string | null>(null);
  protected readonly additionalCharges = signal<AdditionalCharge[]>([]);
  protected readonly additionalChargeModalOpen = signal(false);
  protected readonly savingAdditionalCharge = signal(false);
  protected readonly editingAdditionalChargeId = signal<string | null>(null);
  protected readonly admissionsByBranch = signal<FinanceBranchAdmissionsMap>({});
  protected additionalChargeDraft: AdditionalChargeDraft = this.createEmptyAdditionalChargeDraft();
  protected readonly additionalChargeStatusOptions = ['Activo', 'Inactivo'];
  private readonly rawPayments = signal<PaymentRecord[]>([]);
  protected readonly activeResidentsForBilling = signal<{ id: string; name: string; admissionDate: Date | null }[]>([]);
  protected readonly selectedCalendarMonthId = signal('');
  protected readonly availableMonths = computed(() => {
    const branchId = this.selectedBranchFilter();
    if (branchId === this.allBranchesValue) return [];
    return this.paymentCalendar().find(b => b.branchId === branchId)?.entries ?? [];
  });
  protected readonly selectedMonthEntry = computed(() => {
    const months = this.availableMonths();
    if (!months.length) return null;
    if (this.selectedCalendarMonthId()) {
      return months.find(m => m.id === this.selectedCalendarMonthId()) ?? months[0];
    }
    const currentMonthId = `month-${new Date().getMonth() + 1}`;
    return months.find(m => m.id === currentMonthId) ?? months[0];
  });
  protected readonly tutorModal = signal<{ open: boolean; residentName: string; hasPending: boolean; loading: boolean; tutor: import('./services/resident.service').ResidentTutorCurrentRecord | null }>({ open: false, residentName: '', hasPending: false, loading: false, tutor: null });

  protected readonly summaries: readonly FinanceSummary[] = [
    {
      title: 'Mensualidades activas',
      value: '$684,000',
      detail: 'Facturacion mensual consolidada entre residentes activos',
      tone: 'teal',
    },
    {
      title: 'Pagos pendientes',
      value: '$148,200',
      detail: 'Saldos vencidos y por vencer durante la semana',
      tone: 'coral',
    },
    {
      title: 'Pagos realizados',
      value: '$512,400',
      detail: 'Ingresos confirmados durante el ciclo actual',
      tone: 'gold',
    },
    {
      title: 'Cargos adicionales',
      value: '$36,800',
      detail: 'Medicacion especial, terapias y servicios extraordinarios',
      tone: 'teal',
    },
  ];

  protected readonly accounts: readonly BillingAccount[] = [
    {
      branchId: 'torreon-norte',
      branchName: 'Torreon Norte',
      family: 'Familia Torres',
      resident: 'Maria Elena Torres',
      costs: '$4,800',
      monthlyFee: '$18,500',
      dueDate: '25 Abr 2026',
      balance: '$0',
      status: 'Al corriente',
    },
    {
      branchId: 'saltillo-centro',
      branchName: 'Saltillo Centro',
      family: 'Familia Rios',
      resident: 'Jose Manuel Rios',
      costs: '$5,200',
      monthlyFee: '$17,900',
      dueDate: '18 Abr 2026',
      balance: '$17,900',
      status: 'Vencido',
    },
    {
      branchId: 'torreon-norte',
      branchName: 'Torreon Norte',
      family: 'Familia Navarro',
      resident: 'Rosa Amelia Navarro',
      costs: '$6,100',
      monthlyFee: '$19,200',
      dueDate: '22 Abr 2026',
      balance: '$9,600',
      status: 'Pago parcial',
    },
    {
      branchId: 'monterrey-sur',
      branchName: 'Monterrey Sur',
      family: 'Familia Gomez',
      resident: 'Alicia Gomez',
      costs: '$4,350',
      monthlyFee: '$18,100',
      dueDate: '27 Abr 2026',
      balance: '$18,100',
      status: 'Por cobrar',
    },
  ];

  protected readonly paymentHistory = signal<PaymentHistoryItem[]>([]);

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly filteredAccounts = computed(() => this.accounts.filter((item) => this.matchesSelectedBranch(item.branchId)));
  protected readonly filteredAdditionalCharges = computed(() =>
    this.additionalCharges().filter((item: AdditionalCharge) => this.matchesSelectedBranch(item.branchId)),
  );
  protected readonly filteredPaymentHistory = computed(() => this.paymentHistory().filter((item) => this.matchesSelectedBranch(item.branchId)));
  protected readonly filteredBranchCosts = computed(() =>
    this.branchCosts().filter((item) => this.matchesSelectedBranch(item.id)),
  );
  protected readonly filteredPaymentCalendar = computed(() =>
    this.paymentCalendar().filter((item) => this.matchesSelectedBranch(item.branchId)),
  );
  protected readonly filteredSummaries = computed<readonly FinanceSummary[]>(() => {
    const branchId = this.selectedBranchFilter();
    const isGeneralView = branchId === this.allBranchesValue;
    const monthEntry = this.selectedMonthEntry();
    const monthId = monthEntry?.id ?? null;
    const monthLabel = monthEntry?.month ?? '';
    const branchLabel = isGeneralView ? 'General' : this.getSelectedBranchName();
    const detailSuffix = monthLabel ? ` — ${monthLabel}` : '';

    const paymentsForMonth = this.rawPayments().filter(p =>
      (isGeneralView || p.branchId === branchId) &&
      (!monthId || p.calendarMonthId === monthId),
    );

    const totalPayments = paymentsForMonth.reduce((sum, p) => sum + (p.totalAmount ?? 0), 0);

    const totalCharges = paymentsForMonth.reduce((sum, p) => {
      const extras = (p.paymentItems ?? []).filter(i => i.type === 'cargo_adicional');
      return sum + extras.reduce((s, i) => s + (i.amount ?? 0), 0);
    }, 0);

    const totalPending = this.billingTable()
      .filter(r => r.status !== 'green')
      .reduce((sum, r) => sum + r.monthlyFee, 0);

    const totalMonthly = this.getMonthlyActiveTotal();

    return [
      {
        title: 'Mensualidades activas',
        value: isGeneralView ? '--' : this.formatCurrency(totalMonthly),
        detail: branchLabel + detailSuffix,
        tone: 'teal',
      },
      {
        title: 'Pagos pendientes',
        value: isGeneralView ? '--' : this.formatCurrency(totalPending),
        detail: branchLabel + detailSuffix,
        tone: 'coral',
      },
      {
        title: 'Pagos realizados',
        value: this.formatCurrency(totalPayments),
        detail: (isGeneralView ? 'General' : 'Ingresos confirmados') + detailSuffix,
        tone: 'gold',
      },
      {
        title: 'Cargos adicionales',
        value: this.formatCurrency(totalCharges),
        detail: (isGeneralView ? 'General' : 'Servicios extraordinarios') + detailSuffix,
        tone: 'teal',
      },
    ];
  });

  protected readonly billingTable = computed(() => {
    const branchId = this.selectedBranchFilter();
    if (branchId === this.allBranchesValue) return [];

    const monthEntry = this.selectedMonthEntry();
    if (!monthEntry) return [];

    const selectedMonthNum = this.parseMonthNum(monthEntry.id);
    const costs = this.branchCosts().find(b => b.id === branchId)?.costs;
    const admissions = this.admissionsByBranch()[branchId] ?? [];
    const calendarEntries = this.availableMonths();

    return this.activeResidentsForBilling().map(r => {
      const admission = admissions.find(a => a.residentId === r.id);
      const roomType = admission?.roomType ?? '';
      const normalized = roomType.trim().toLowerCase();
      const monthlyFee =
        normalized === 'compartida' ? (costs?.sharedRoom ?? 0)
        : normalized === 'individual' || normalized === 'privada' ? (costs?.individualRoom ?? 0)
        : 0;

      const admMonthNum = r.admissionDate ? r.admissionDate.getMonth() + 1 : 1;
      const expectedMonthIds: string[] = [];
      for (let m = admMonthNum; m <= selectedMonthNum; m++) {
        expectedMonthIds.push(`month-${m}`);
      }

      const residentPayments = this.rawPayments().filter(p => p.residentId === r.id);

      const monthStatuses = expectedMonthIds.map(monthId => {
        const paid = residentPayments
          .filter(p => p.calendarMonthId === monthId)
          .reduce((sum, p) => sum + (p.totalAmount ?? 0), 0);
        const expected = this.calculateExpectedAmount(monthId, monthlyFee, r.admissionDate, admMonthNum);
        return { monthId, expected, paid, remaining: Math.max(0, expected - paid) };
      });

      const allFullyPaid = monthStatuses.every(m => m.paid >= m.expected);
      const hasAnyUnpaid = monthStatuses.some(m => m.paid === 0);

      const status: 'green' | 'yellow' | 'red' =
        allFullyPaid ? 'green'
        : hasAnyUnpaid ? 'red'
        : 'yellow';

      const pendingMonths = monthStatuses.filter(m => m.paid < m.expected);
      const missingLabels = pendingMonths.map(m => {
        const label = calendarEntries.find(e => e.id === m.monthId)?.month ?? m.monthId;
        return m.paid > 0
          ? `${label} (faltan ${this.formatCurrency(m.remaining)})`
          : label;
      });

      const totalRemaining = monthStatuses.reduce((sum, m) => sum + m.remaining, 0);

      return {
        residentId: r.id,
        residentName: r.name,
        roomType,
        monthlyFee,
        monthlyFeeFormatted: this.formatCurrency(monthlyFee),
        admissionDate: r.admissionDate,
        status,
        missingCount: pendingMonths.length,
        missingLabels,
        totalRemaining,
        totalRemainingFormatted: this.formatCurrency(totalRemaining),
      };
    });
  });

  protected readonly pendingCount = computed(() =>
    this.billingTable().filter(r => r.status !== 'green').length,
  );

  constructor() {
    void this.loadProfile();
  }

  protected selectTab(tab: FinanceTab) {
    this.selectedTab.set(tab);
  }

  protected changeBranchFilter(branchId: string) {
    this.branchContextService.setSelectedBranch(branchId || this.allBranchesValue);
    this.selectedCalendarMonthId.set('');
    void this.loadAdmissionsForSelectedBranch();
    void this.loadActiveResidents(branchId || this.allBranchesValue);
  }

  protected openAdditionalChargeModal() {
    this.additionalChargeDraft = this.createEmptyAdditionalChargeDraft();
    if (this.selectedBranchFilter() !== this.allBranchesValue) {
      this.additionalChargeDraft.branchId = this.selectedBranchFilter();
    }
    this.additionalChargeModalOpen.set(true);
  }

  protected closeAdditionalChargeModal() {
    this.additionalChargeModalOpen.set(false);
    this.editingAdditionalChargeId.set(null);
    this.additionalChargeDraft = this.createEmptyAdditionalChargeDraft();
  }

  protected openEditAdditionalChargeModal(charge: AdditionalCharge) {
    this.editingAdditionalChargeId.set(charge.id);
    this.additionalChargeDraft = {
      id: charge.id,
      branchId: charge.branchId,
      concept: charge.concept,
      amount: this.parseCurrency(charge.amount),
      status: charge.status,
    };
    this.additionalChargeModalOpen.set(true);
  }

  protected updateBranchCost(branchId: string, field: keyof FinanceBranchCost['costs'], value: number | null) {
    const normalizedValue = this.toNullableNumber(value);

    this.branchCosts.update((branches) =>
      branches.map((branch) =>
        branch.id === branchId
          ? {
              ...branch,
              costs: {
                ...branch.costs,
                [field]: normalizedValue,
              },
            }
          : branch,
      ),
    );
  }

  protected updatePaymentCalendarEntry(
    branchId: string,
    entryId: string,
    field: keyof PaymentCalendarEntry,
    value: string | number | null,
  ) {
    this.paymentCalendar.update((branches) =>
      branches.map((branch) =>
        branch.branchId === branchId
          ? {
              ...branch,
              entries: branch.entries.map((entry) =>
                entry.id === entryId
                  ? {
                      ...entry,
                      [field]:
                        value,
                    }
                  : entry,
              ),
            }
          : branch,
      ),
    );
  }

  protected getPenaltyLabel(branchId: string): string {
    const penalty = this.branchCosts().find((branch) => branch.id === branchId)?.costs.penalty;

    return typeof penalty === 'number'
      ? `Despues de esta fecha aplica penalizacion de ${this.formatCurrency(penalty)}`
      : 'Despues de esta fecha aplica penalizacion';
  }

  protected async savePaymentCalendar(branch: PaymentCalendarBranch) {
    const currentUser = this.user();
    const profile = this.profile();

    if (!currentUser || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer para guardar el calendario de pagos.');
      return;
    }

    this.savingPaymentCalendarBranchId.set(branch.branchId);

    try {
      await this.branchService.savePaymentCalendar({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        branchId: branch.branchId,
        branchName: branch.branchName,
        updatedBy: currentUser.uid,
        entries: branch.entries.map((entry) => ({
          id: entry.id,
          month: entry.month,
          cutoffDate: entry.cutoffDate,
          extensionDate: entry.extensionDate,
        })),
      });
      this.selectedTab.set('Cobranza');
      this.notificationService.success(`Calendario de pagos guardado para ${branch.branchName}.`);
    } catch {
      this.notificationService.error(`No se pudo guardar el calendario de pagos de ${branch.branchName}.`);
    } finally {
      this.savingPaymentCalendarBranchId.set(null);
    }
  }

  protected async saveBranchCosts(branch: FinanceBranchCost) {
    const currentUser = this.user();

    if (!currentUser) {
      this.notificationService.error('No se pudo identificar el usuario para guardar los costos.');
      return;
    }

    this.savingBranchCostId.set(branch.id);

    try {
      await this.branchService.updateBranch({
        branchId: branch.id,
        updatedBy: currentUser.uid,
        branch: {
          costs: branch.costs,
        },
      });
      this.notificationService.success(`Costos guardados para ${branch.name}.`);
    } catch {
      this.notificationService.error(`No se pudieron guardar los costos de ${branch.name}.`);
    } finally {
      this.savingBranchCostId.set(null);
    }
  }

  protected async saveAdditionalCharge() {
    const currentUser = this.user();
    const profile = this.profile();

    if (!currentUser || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer para guardar el cargo adicional.');
      return;
    }

    if (
      !this.additionalChargeDraft.branchId ||
      !this.additionalChargeDraft.concept.trim() ||
      this.additionalChargeDraft.amount === null ||
      this.additionalChargeDraft.amount <= 0 ||
      !this.additionalChargeDraft.status.trim()
    ) {
      this.notificationService.warning('Completa sede, concepto, monto y estatus para guardar el cargo adicional.');
      return;
    }

    const branch = this.branchOptions().find((item) => item.id === this.additionalChargeDraft.branchId);

    if (!branch) {
      this.notificationService.warning('Selecciona una sede valida para el cargo adicional.');
      return;
    }

    this.savingAdditionalCharge.set(true);

    try {
      await this.branchService.saveAdditionalCost({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        branchId: branch.id,
        branchName: branch.name,
        createdBy: currentUser.uid,
        id: this.editingAdditionalChargeId() ?? undefined,
        cost: {
          concept: this.additionalChargeDraft.concept,
          amount: this.additionalChargeDraft.amount,
          status: this.additionalChargeDraft.status,
        },
      });

      await this.loadAdditionalCosts(this.branchOptions());
      this.notificationService.success(
        this.editingAdditionalChargeId() ? 'Cargo adicional actualizado correctamente.' : 'Cargo adicional guardado correctamente.',
      );
      this.closeAdditionalChargeModal();
    } catch {
      this.notificationService.error('No se pudo guardar el cargo adicional.');
    } finally {
      this.savingAdditionalCharge.set(false);
    }
  }

  protected getSelectedBranchName(): string {
    if (this.selectedBranchFilter() === this.allBranchesValue) {
      return 'Todas las sedes';
    }

    return this.branchOptions().find((branch) => branch.id === this.selectedBranchFilter())?.name ?? 'Sede no definida';
  }

  protected async openTutorModal(residentId: string, residentName: string, hasPending: boolean) {
    this.tutorModal.set({ open: true, residentName, hasPending, loading: true, tutor: null });
    const tutor = await this.residentService.getResidentTutorCurrent(residentId);
    this.tutorModal.update(s => ({ ...s, loading: false, tutor }));
  }

  protected closeTutorModal() {
    this.tutorModal.set({ open: false, residentName: '', hasPending: false, loading: false, tutor: null });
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
    await this.loadBranches(profile?.customerId);
    await this.loadAdmissionsForSelectedBranch();
    await this.loadActiveResidents(this.selectedBranchFilter());
    this.loading.set(false);
  }

  private async loadBranches(customerId?: string) {
    if (!customerId) {
      this.branchOptions.set([]);
      this.branchCosts.set([]);
      this.paymentCalendar.set([]);
      this.admissionsByBranch.set({});
      return;
    }

    try {
      const branches = await this.branchService.getBranches<FinanceBranchCost>(customerId);
      const branchOptions = branches.map((branch) => ({ id: branch.id, name: branch.name }));
      this.branchOptions.set(branchOptions);
      this.branchCosts.set(
        branches.map((branch) => ({
          id: branch.id,
          name: branch.name,
          costs: {
            sharedRoom: this.toNullableNumber(branch.costs?.sharedRoom),
            individualRoom: this.toNullableNumber(branch.costs?.individualRoom),
            dailyDay: this.toNullableNumber(branch.costs?.dailyDay),
            dailyNight: this.toNullableNumber(branch.costs?.dailyNight),
            hourly: this.toNullableNumber(branch.costs?.hourly),
            penalty: this.toNullableNumber(branch.costs?.penalty),
          },
        })),
      );
      this.paymentCalendar.set(
        branchOptions.map((branch) => ({
          branchId: branch.id,
          branchName: branch.name,
          entries: this.createDefaultPaymentCalendarEntries(),
        })),
      );
      await this.loadPaymentCalendar(branchOptions);
      await this.loadAdditionalCosts(branchOptions);
      await this.loadPayments(customerId);
    } catch {
      this.branchOptions.set([]);
      this.branchCosts.set([]);
      this.paymentCalendar.set([]);
      this.additionalCharges.set([]);
      this.admissionsByBranch.set({});
      this.paymentHistory.set([]);
    }
  }

  private async loadAdmissionsForSelectedBranch() {
    const profile = this.profile();
    const selectedBranchId = this.selectedBranchFilter();

    if (!profile?.customerId || selectedBranchId === this.allBranchesValue) {
      if (selectedBranchId === this.allBranchesValue) {
        console.log('[Finanzas] Vista general seleccionada. Mensualidades activas usa modo general sin conteo por sede.');
      }
      return;
    }

    try {
      const admissions = await this.residentService.getAdmissionsByBranch(profile.customerId, selectedBranchId);
      console.log(
        `[Finanzas] Sede ${selectedBranchId} con customerId ${profile.customerId}: ${admissions.length} registros de residentes encontrados en admission.`,
      );
      this.admissionsByBranch.update((current) => ({
        ...current,
        [selectedBranchId]: admissions,
      }));
    } catch {
      console.log(
        `[Finanzas] Sede ${selectedBranchId} con customerId ${profile.customerId}: 0 registros cargados por error al consultar admission.`,
      );
      this.admissionsByBranch.update((current) => ({
        ...current,
        [selectedBranchId]: [],
      }));
    }
  }

  private async loadAdditionalCosts(branches: FinanceBranchOption[]) {
    if (!branches.length) {
      this.additionalCharges.set([]);
      return;
    }

    try {
      const costs = await this.branchService.getAdditionalCostsByBranchIds(branches.map((branch) => branch.id));
      this.additionalCharges.set(costs.map((cost) => this.normalizeAdditionalCharge(cost)));
    } catch {
      this.additionalCharges.set([]);
    }
  }

  private async loadPaymentCalendar(branches: FinanceBranchOption[]) {
    if (!branches.length) {
      this.paymentCalendar.set([]);
      return;
    }

    try {
      const calendarEntries = await this.branchService.getPaymentCalendarByBranchIds(branches.map((branch) => branch.id));
      const entriesByBranch = new Map<string, PaymentCalendarRecord[]>();

      calendarEntries.forEach((entry) => {
        const current = entriesByBranch.get(entry.branchId) ?? [];
        current.push(entry);
        entriesByBranch.set(entry.branchId, current);
      });

      this.paymentCalendar.set(
        branches.map((branch) => {
          const existingEntries = entriesByBranch.get(branch.id) ?? [];
          const defaultEntries = this.createDefaultPaymentCalendarEntries();

          return {
            branchId: branch.id,
            branchName: branch.name,
            entries: defaultEntries.map((entry) => {
              const existing = existingEntries.find((item) => item.id === entry.id || item.month === entry.month);
              return existing
                ? {
                    id: existing.id,
                    month: existing.month,
                    cutoffDate: existing.cutoffDate,
                    extensionDate: existing.extensionDate,
                  }
                : entry;
            }),
          };
        }),
      );
    } catch {
      this.paymentCalendar.set(
        branches.map((branch) => ({
          branchId: branch.id,
          branchName: branch.name,
          entries: this.createDefaultPaymentCalendarEntries(),
        })),
      );
    }
  }

  private async loadPayments(customerId: string) {
    try {
      const records = await this.paymentService.getPayments(customerId);
      this.rawPayments.set(records);
      const items: PaymentHistoryItem[] = records.map((r) => ({
        branchId: r.branchId,
        branchName: r.branchName,
        date: r.paymentDate,
        family: r.residentName,
        concept: r.concept || r.calendarMonthLabel || '',
        amount: this.formatCurrency(r.totalAmount),
        method: r.paymentMethod,
      }));
      items.sort((a, b) => b.date.localeCompare(a.date));
      this.paymentHistory.set(items);
    } catch {
      this.rawPayments.set([]);
      this.paymentHistory.set([]);
    }
  }

  private async loadActiveResidents(branchId: string) {
    if (!branchId || branchId === this.allBranchesValue) {
      this.activeResidentsForBilling.set([]);
      return;
    }
    try {
      const snap = await getDocs(query(
        collection(db, 'residents'),
        where('branchId', '==', branchId),
        where('active', '!=', false),
      ));
      this.activeResidentsForBilling.set(
        snap.docs.map(d => {
          const data = d.data();
          const raw = data['createdAt'];
          let admissionDate: Date | null = null;
          if (raw instanceof Timestamp) {
            admissionDate = raw.toDate();
          } else if (typeof raw === 'string' && raw) {
            const parsed = new Date(raw);
            admissionDate = isNaN(parsed.getTime()) ? null : parsed;
          }
          return { id: d.id, name: String(data['name'] ?? ''), admissionDate };
        }),
      );
    } catch {
      this.activeResidentsForBilling.set([]);
    }
  }

  private parseMonthNum(monthId: string): number {
    return parseInt(monthId.replace('month-', ''), 10);
  }

  private calculateExpectedAmount(monthId: string, monthlyFee: number, admissionDate: Date | null, admMonthNum: number): number {
    const monthNum = this.parseMonthNum(monthId);
    if (monthNum !== admMonthNum || !admissionDate) return monthlyFee;
    const year = admissionDate.getFullYear();
    const monthStart = new Date(year, monthNum - 1, 1);
    const monthEnd = new Date(year, monthNum, 0);
    if (admissionDate <= monthStart) return monthlyFee;
    if (admissionDate > monthEnd) return 0;
    const activeDays = monthEnd.getDate() - admissionDate.getDate() + 1;
    return Math.round(monthlyFee * (activeDays / monthEnd.getDate()) * 100) / 100;
  }

  private matchesSelectedBranch(branchId: string): boolean {
    return this.selectedBranchFilter() === this.allBranchesValue || branchId === this.selectedBranchFilter();
  }

  private parseCurrency(value: string): number {
    const normalized = value.replace(/[^0-9.-]+/g, '');
    return Number.parseFloat(normalized || '0');
  }

  private formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(value);
  }

  private getMonthlyActiveTotal(): number {
    const selectedBranchId = this.selectedBranchFilter();

    if (selectedBranchId === this.allBranchesValue) {
      return 0;
    }

    const branchCosts = this.branchCosts().find((branch) => branch.id === selectedBranchId)?.costs;
    const branchAdmissions = this.admissionsByBranch()[selectedBranchId] ?? [];

    return branchAdmissions.reduce((sum, admission) => {
      if (admission.residentStatusTab !== 'Activos') {
        return sum;
      }

      const normalizedRoomType = this.normalizeRoomType(admission.roomType);

      if (normalizedRoomType === 'compartida') {
        return sum + (branchCosts?.sharedRoom ?? 0);
      }

      if (normalizedRoomType === 'individual') {
        return sum + (branchCosts?.individualRoom ?? 0);
      }

      return sum;
    }, 0);
  }

  private normalizeRoomType(roomType: string): 'compartida' | 'individual' | '' {
    const normalized = roomType.trim().toLowerCase();

    if (normalized === 'compartida') {
      return 'compartida';
    }

    if (normalized === 'individual' || normalized === 'privada') {
      return 'individual';
    }

    return '';
  }

  private normalizeAdditionalCharge(cost: AdditionalCostRecord): AdditionalCharge {
    return {
      id: cost.id,
      branchId: cost.branchId,
      branchName: cost.branchName,
      concept: cost.concept,
      amount: this.formatCurrency(cost.amount),
      status: cost.status,
    };
  }

  private createEmptyAdditionalChargeDraft(): AdditionalChargeDraft {
    return {
      id: null,
      branchId: '',
      concept: '',
      amount: null,
      status: 'Activo',
    };
  }

  private createDefaultPaymentCalendarEntries(): PaymentCalendarEntry[] {
    return [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ].map((month, index) => ({
      id: `month-${index + 1}`,
      month,
      cutoffDate: '',
      extensionDate: '',
    }));
  }

  private toNullableNumber(value: unknown): number | null {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null;
    }

    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }
}
