import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { AuthService, PortalUserProfile } from "./auth.service";
import { ClockService } from "./services/clock.service";
import { BranchContextService } from "./branch-context.service";
import {
  AdditionalCostRecord,
  BranchService,
  PaymentCalendarRecord,
} from "./services/branch.service";
import { EmailService } from "./services/email.service";
import { PaymentRecord, PaymentService } from "./services/payment.service";
import { ResidentService } from "./services/resident.service";

interface PaymentBranchOption {
  id: string;
  name: string;
  costs: PaymentBranchCosts;
}

interface PaymentBranchCosts {
  sharedRoom: number | null;
  individualRoom: number | null;
  penalty: number | null;
}

interface PaymentResidentRecord {
  id: string;
  branchId: string;
  branchName: string;
  resident: string;
  admissionDate: string;
  roomType: string;
  statusTab: string;
}

interface PaymentSummary {
  title: string;
  value: string;
  detail: string;
}

interface PaymentQueueItem {
  id: string;
  branchId: string;
  branchName: string;
  residentId: string;
  resident: string;
  admissionDate: string;
  concept: string;
  amount: string;
  amountValue: number;
  isProportional: boolean;
  hasPriorPayment?: boolean;
  roomType: string;
  calendarMonthId: string;
  calendarMonthLabel: string;
  dueDate: string;
  extensionDate: string;
  status: string;
}

interface PaymentCalendarMonthItem {
  id: string;
  branchId: string;
  month: string;
  cutoffDate: string;
  extensionDate: string;
}

interface PaymentAdditionalCostOption {
  id: string;
  branchId: string;
  concept: string;
  amount: number;
  status: string;
}

interface PaymentConceptDraft {
  id: string;
  type: "mensualidad" | "cargo_adicional" | "parcialidad";
  additionalCostId: string;
  partialAmount: number | null;
}

interface PaymentDraft {
  queueItemId: string;
  paymentMethod: string;
  paymentDate: string;
  concepts: PaymentConceptDraft[];
}

type PaymentsQueueTab = "por_aplicar" | "aplicados" | "cargos_adicionales";

interface AdditionalChargeLineItem {
  paymentId: string;
  residentId: string;
  residentName: string;
  concept: string;
  amount: number;
  paymentDate: string;
  calendarMonthLabel: string;
}

@Component({
  selector: "app-payments-page",
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./payments.page.html",
  styleUrl: "./payments.page.css",
})
export class PaymentsPage {
  protected readonly allBranchesValue =
    inject(BranchContextService).allBranchesValue;
  private readonly authService = inject(AuthService);
  private readonly branchService = inject(BranchService);
  private readonly paymentService = inject(PaymentService);
  private readonly residentService = inject(ResidentService);
  private readonly emailService = inject(EmailService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly branchContextService = inject(BranchContextService);

  protected readonly menuItems = [
    { label: "Dashboard", path: "/home" },
    { label: "Visitas", path: "/visitas" },
    { label: "Residentes", path: "/residentes" },
    { label: "Cuidado y Operacion", path: "/cuidado-operacion" },
    { label: "Alertas", path: "/alertas" },
    { label: "Personal", path: "/personal" },
    { label: "Reportes", path: "/reportes" },
    { label: "Finanzas", path: "/finanzas" },
    { label: "Pagos", path: "/pagos" },
    { label: "Familias", path: "/familias" },
    { label: "Documentos", path: "/documentos" },
    { label: "Calendario", path: "/calendario" },
    { label: "Sucursales", path: "/sucursales" },
    { label: "Configuracion", path: "/configuracion" },
  ];

  protected readonly branchOptions = signal<PaymentBranchOption[]>([]);
  protected readonly selectedBranchId =
    this.branchContextService.selectedBranchId;
  protected readonly selectedCalendarMonthId = signal("");
  protected readonly selectedQueueTab = signal<PaymentsQueueTab>("por_aplicar");
  protected readonly listSearch = signal("");
  protected readonly listPage = signal(1);
  protected readonly pageSize = 5;
  protected readonly paymentCalendar = signal<PaymentCalendarMonthItem[]>([]);
  protected readonly residents = signal<PaymentResidentRecord[]>([]);
  protected readonly additionalCosts = signal<PaymentAdditionalCostOption[]>(
    []
  );
  protected readonly registeredPayments = signal<PaymentRecord[]>([]);
  protected readonly showPaymentModal = signal(false);
  protected readonly savingPayment = signal(false);
  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected paymentDraft: PaymentDraft = this.createEmptyPaymentDraft();

  protected readonly filteredResidents = computed(() =>
    this.residents().filter((resident) =>
      this.selectedBranchId() === this.allBranchesValue
        ? true
        : resident.branchId === this.selectedBranchId()
    )
  );
  protected readonly selectableResidents = computed(() =>
    this.filteredResidents().filter((resident) =>
      this.isResidentBillableActive(resident.statusTab)
    )
  );
  protected readonly filteredQueue = computed(() => {
    const selectedMonth = this.selectedCalendarMonth();
    const evaluationPeriod = this.getEvaluationPeriod(selectedMonth);

    if (!selectedMonth || !evaluationPeriod) {
      return [];
    }

    // Sum total paid per resident+branch+month key (supports multiple partial payments)
    const paidByKey = new Map<string, number>();
    for (const payment of this.registeredPayments()) {
      const key = this.buildPaymentKey(payment.residentId, payment.branchId, payment.calendarMonthId);
      paidByKey.set(key, (paidByKey.get(key) ?? 0) + (payment.totalAmount ?? 0));
    }

    return this.filteredResidents()
      .filter((resident) => this.isResidentBillableActive(resident.statusTab))
      .map((resident) => this.buildQueueItem(resident, selectedMonth, evaluationPeriod))
      .filter((item): item is PaymentQueueItem => item !== null)
      .map((item) => {
        const key = this.buildPaymentKey(item.residentId, item.branchId, item.calendarMonthId);
        const paid = paidByKey.get(key) ?? 0;
        const remaining = Math.max(0, item.amountValue - paid);
        return { ...item, amountValue: remaining, amount: this.formatCurrency(remaining), hasPriorPayment: paid > 0 };
      })
      .filter((item) => item.amountValue > 0);
  });
  protected readonly filteredPaymentCalendarMonths = computed(() =>
    this.paymentCalendar()
      .filter(
        (item) =>
          this.selectedBranchId() !== this.allBranchesValue &&
          item.branchId === this.selectedBranchId()
      )
      .sort(
        (left, right) =>
          this.getMonthOrder(left.month) - this.getMonthOrder(right.month)
      )
  );
  protected readonly selectedCalendarMonth = computed(() => {
    const months = this.filteredPaymentCalendarMonths();
    if (!months.length) return null;

    if (this.selectedCalendarMonthId()) {
      return months.find((item) => item.id === this.selectedCalendarMonthId()) ?? months[0];
    }

    const currentMonthIndex = new Date().getMonth();
    return (
      months.find((item) => this.getMonthOrder(item.month) === currentMonthIndex) ?? months[0]
    );
  });
  protected readonly filteredAdditionalCosts = computed(() =>
    this.additionalCosts().filter(
      (item) =>
        item.branchId === this.selectedBranchId() &&
        item.status.trim().toLowerCase() === "activo"
    )
  );
  protected readonly filteredAppliedPayments = computed(() => {
    const selectedMonth = this.selectedCalendarMonth();
    const selectedBranchId = this.selectedBranchId();

    return this.registeredPayments().filter((payment) => {
      const sameBranch =
        selectedBranchId === this.allBranchesValue
          ? true
          : payment.branchId === selectedBranchId;
      const sameMonth = selectedMonth ? payment.calendarMonthId === selectedMonth.id : true;

      return sameBranch && sameMonth;
    });
  });
  protected readonly filteredAdditionalChargeItems = computed<AdditionalChargeLineItem[]>(() => {
    const items: AdditionalChargeLineItem[] = [];
    for (const payment of this.filteredAppliedPayments()) {
      for (const item of payment.paymentItems ?? []) {
        if (item.type === 'cargo_adicional') {
          items.push({
            paymentId: payment.id,
            residentId: payment.residentId,
            residentName: payment.residentName,
            concept: item.label,
            amount: item.amount,
            paymentDate: payment.paymentDate,
            calendarMonthLabel: payment.calendarMonthLabel,
          });
        }
      }
    }
    return items;
  });

  protected readonly additionalChargesTotal = computed(() =>
    this.filteredAdditionalChargeItems().reduce((sum, i) => sum + i.amount, 0),
  );

  private readonly searchedQueue = computed(() => {
    const q = this.listSearch().trim().toLowerCase();
    if (!q) return this.filteredQueue();
    return this.filteredQueue().filter(
      (item) =>
        item.resident.toLowerCase().includes(q) ||
        item.concept.toLowerCase().includes(q)
    );
  });

  private readonly searchedApplied = computed(() => {
    const q = this.listSearch().trim().toLowerCase();
    if (!q) return this.filteredAppliedPayments();
    return this.filteredAppliedPayments().filter(
      (p) =>
        p.residentName?.toLowerCase().includes(q) ||
        p.concept?.toLowerCase().includes(q)
    );
  });

  private readonly searchedCharges = computed(() => {
    const q = this.listSearch().trim().toLowerCase();
    if (!q) return this.filteredAdditionalChargeItems();
    return this.filteredAdditionalChargeItems().filter(
      (item) =>
        item.residentName.toLowerCase().includes(q) ||
        item.concept.toLowerCase().includes(q)
    );
  });

  protected readonly totalPages = computed(() => {
    const tab = this.selectedQueueTab();
    const count =
      tab === 'por_aplicar'
        ? this.searchedQueue().length
        : tab === 'aplicados'
        ? this.searchedApplied().length
        : this.searchedCharges().length;
    return Math.max(1, Math.ceil(count / this.pageSize));
  });

  protected readonly pagedQueue = computed(() => {
    const page = this.listPage();
    const start = (page - 1) * this.pageSize;
    return this.searchedQueue().slice(start, start + this.pageSize);
  });

  protected readonly pagedApplied = computed(() => {
    const page = this.listPage();
    const start = (page - 1) * this.pageSize;
    return this.searchedApplied().slice(start, start + this.pageSize);
  });

  protected readonly pagedCharges = computed(() => {
    const page = this.listPage();
    const start = (page - 1) * this.pageSize;
    return this.searchedCharges().slice(start, start + this.pageSize);
  });

  protected readonly summaries = computed<readonly PaymentSummary[]>(() => {
    const queue = this.filteredQueue();
    const totalAmount = queue.reduce(
      (sum, item) => sum + this.parseCurrency(item.amount),
      0
    );
    const branchLabel =
      this.selectedBranchId() === this.allBranchesValue
        ? "General"
        : this.getSelectedBranchName();

    return [
      {
        title: "Pagos por aplicar",
        value: String(queue.length),
        detail: branchLabel,
      },
      {
        title: "Monto en cola",
        value: this.formatCurrency(totalAmount),
        detail: "Pagos pendientes de registrar",
      },
      {
        title: "Ingresos del Mes",
        value: this.formatCurrency(this.monthlyIncomeTotal()),
        detail: "Registro operativo de cobros en sistema",
      },
      {
        title: "Cargos adicionales",
        value: this.formatCurrency(this.additionalChargesTotal()),
        detail: "Suma de cargos extra aplicados este mes",
      },
    ];
  });

  constructor() {
    void this.loadProfile();
  }

  protected changeBranch(branchId: string) {
    this.branchContextService.setSelectedBranch(
      branchId || this.allBranchesValue
    );
    this.selectedCalendarMonthId.set("");
  }

  protected changeCalendarMonth(monthId: string) {
    this.selectedCalendarMonthId.set(monthId);
  }

  protected changeQueueTab(tab: PaymentsQueueTab) {
    this.selectedQueueTab.set(tab);
    this.listSearch.set("");
    this.listPage.set(1);
  }

  protected changeListSearch(value: string) {
    this.listSearch.set(value);
    this.listPage.set(1);
  }

  protected changePage(page: number) {
    const total = this.totalPages();
    if (page < 1 || page > total) return;
    this.listPage.set(page);
  }

  protected get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages() }, (_, i) => i + 1);
  }

  protected openApplyPaymentModal() {
    this.paymentDraft = {
      queueItemId: this.selectableResidents()[0]?.id ?? "",
      paymentMethod: "efectivo",
      paymentDate: this.getTodayIsoDate(),
      concepts: [this.createPaymentConceptDraft()],
    };
    this.showPaymentModal.set(true);
  }

  protected openApplyPaymentModalForResident(residentId: string) {
    this.paymentDraft = {
      queueItemId: residentId,
      paymentMethod: "efectivo",
      paymentDate: this.getTodayIsoDate(),
      concepts: [this.createPaymentConceptDraft()],
    };
    this.showPaymentModal.set(true);
  }

  protected closeApplyPaymentModal() {
    this.showPaymentModal.set(false);
    this.paymentDraft = this.createEmptyPaymentDraft();
  }

  protected async applyPayment() {
    const queueItem = this.getSelectedQueueItem();
    const selectedResident = this.getSelectedResident();
    const selectedMonth = this.selectedCalendarMonth();
    const currentUser = this.user();
    const profile = this.profile();
    const preview = this.getPaymentPreview();

    if (!selectedResident || !selectedMonth || !currentUser || !profile?.customerId || !preview) {
      return;
    }

    this.savingPayment.set(true);

    const isPartial = this.paymentDraft.concepts.some(c => c.type === "parcialidad");
    const docId = isPartial
      ? `${selectedResident.branchId}-${selectedMonth.id}-${selectedResident.id}-${Date.now()}`
      : this.buildPaymentDocumentId(selectedResident, queueItem);

    try {
      await this.paymentService.savePayment({
        id: docId,
        customerId: profile.customerId,
        customerUid: currentUser.uid,
        createdBy: currentUser.uid,
        createdByName:
          profile.name || currentUser.displayName || "Administrador",
        payment: {
          branchId: selectedResident.branchId,
          branchName: selectedResident.branchName,
          residentId: selectedResident.id,
          residentName: selectedResident.resident,
          calendarMonthId: selectedMonth.id,
          calendarMonthLabel: selectedMonth.month,
          concept: this.buildPaymentConceptSummary(),
          paymentItems: this.buildPaymentItems(),
          roomType: selectedResident.roomType,
          admissionDate: selectedResident.admissionDate,
          paymentMethod: this.paymentDraft.paymentMethod,
          paymentDate: this.paymentDraft.paymentDate,
          dueDate: queueItem?.dueDate || selectedMonth.cutoffDate || "",
          extensionDate: queueItem?.extensionDate || selectedMonth.extensionDate || "",
          baseAmount: preview.baseAmount,
          penaltyAmount: preview.penalty,
          totalAmount: preview.total,
          isProportional: queueItem?.isProportional ?? false,
          isPartial,
        },
      });

      await this.loadRegisteredPayments(profile.customerId);
      this.closeApplyPaymentModal();
      void this.sendPaymentConfirmationEmail(selectedResident.id, {
        residentName: selectedResident.resident,
        monthLabel: selectedMonth.month,
        concept: this.buildPaymentConceptSummary(),
        total: preview.total,
        branchName: selectedResident.branchName,
      });
    } finally {
      this.savingPayment.set(false);
    }
  }

  private async sendPaymentConfirmationEmail(
    residentId: string,
    data: { residentName: string; monthLabel: string; concept: string; total: number; branchName: string }
  ) {
    try {
      const tutorRecord = await this.residentService.getResidentTutorCurrent(residentId);
      const emails: string[] = [];
      if (tutorRecord?.tutor?.email?.trim()) emails.push(tutorRecord.tutor.email.trim());
      if (tutorRecord?.emergencyContact?.email?.trim()) emails.push(tutorRecord.emergencyContact.email.trim());
      if (emails.length === 0) return;

      const amount = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(data.total);

      for (const email of emails) {
        await this.emailService.sendPaymentConfirmation({
          toEmail: email,
          residentName: data.residentName,
          monthLabel: data.monthLabel,
          concept: data.concept,
          amount,
          branchName: data.branchName,
        });
      }
    } catch {
      // No bloquear el flujo si el correo falla
    }
  }

  protected getSelectedBranchName(): string {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return "Todas las sedes";
    }

    return (
      this.branchOptions().find(
        (branch) => branch.id === this.selectedBranchId()
      )?.name ?? "Sede no definida"
    );
  }

  protected getSelectedQueueItem(): PaymentQueueItem | null {
    return (
      this.filteredQueue().find(
        (item) => item.residentId === this.paymentDraft.queueItemId
      ) ?? null
    );
  }

  protected getSelectedResident(): PaymentResidentRecord | null {
    return (
      this.selectableResidents().find(
        (resident) => resident.id === this.paymentDraft.queueItemId
      ) ?? null
    );
  }

  protected getPaymentPreview(): {
    baseAmount: number;
    penalty: number;
    total: number;
  } | null {
    const queueItem = this.getSelectedQueueItem();

    if (!queueItem && !this.hasAdditionalOnlyConcept()) {
      return null;
    }

    const baseAmount = this.getPaymentConceptAmount(queueItem);
    const penalty = queueItem
      ? this.getPenaltyAmount(queueItem, this.paymentDraft.paymentDate)
      : 0;

    return {
      baseAmount,
      penalty,
      total: baseAmount + penalty,
    };
  }

  protected addPaymentConcept() {
    this.paymentDraft = {
      ...this.paymentDraft,
      concepts: [
        ...this.paymentDraft.concepts,
        this.createPaymentConceptDraft(),
      ],
    };
  }

  protected removePaymentConcept(conceptId: string) {
    if (this.paymentDraft.concepts.length === 1) {
      return;
    }

    this.paymentDraft = {
      ...this.paymentDraft,
      concepts: this.paymentDraft.concepts.filter(
        (concept) => concept.id !== conceptId
      ),
    };
  }

  protected updatePaymentConceptType(
    conceptId: string,
    type: "mensualidad" | "cargo_adicional" | "parcialidad"
  ) {
    this.paymentDraft = {
      ...this.paymentDraft,
      concepts: this.paymentDraft.concepts.map((concept) =>
        concept.id === conceptId
          ? {
              ...concept,
              type,
              additionalCostId:
                type === "cargo_adicional" ? concept.additionalCostId : "",
            }
          : concept
      ),
    };
  }

  protected updatePaymentConceptPartialAmount(conceptId: string, value: number | null) {
    this.paymentDraft = {
      ...this.paymentDraft,
      concepts: this.paymentDraft.concepts.map((c) =>
        c.id === conceptId ? { ...c, partialAmount: value } : c
      ),
    };
  }

  protected updatePaymentConceptAdditionalCost(
    conceptId: string,
    additionalCostId: string
  ) {
    this.paymentDraft = {
      ...this.paymentDraft,
      concepts: this.paymentDraft.concepts.map((concept) =>
        concept.id === conceptId
          ? {
              ...concept,
              additionalCostId,
            }
          : concept
      ),
    };
  }

  protected getPaymentConceptLabel(concept: PaymentConceptDraft): string {
    if (concept.type === "mensualidad") {
      return (
        this.getSelectedQueueItem()?.concept ||
        `Mensualidad ${this.selectedCalendarMonth()?.month || ""}`.trim()
      );
    }

    const additionalCost = this.filteredAdditionalCosts().find(
      (item) => item.id === concept.additionalCostId
    );
    return additionalCost?.concept || "Selecciona cargo adicional";
  }

  protected getPaymentConceptDisplayAmount(
    concept: PaymentConceptDraft
  ): string {
    return this.formatCurrency(this.getPaymentConceptUnitAmount(concept));
  }

  protected getPaymentConceptSummary(): string {
    return this.buildPaymentConceptSummary();
  }

  protected getPaymentConceptPreviewItems(): Array<{
    label: string;
    amount: number;
  }> {
    return this.buildPaymentItems().map((item) => ({
      label: item.label,
      amount: item.amount,
    }));
  }

  protected async logout() {
    await this.authService.logout();
    await this.router.navigateByUrl("/login");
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
        const branches = await this.branchService.getBranches<
          Record<string, unknown>
        >(profile.customerId);
        const normalizedBranches = branches.map((branch) =>
          this.normalizeBranchOption(branch)
        );
        this.branchOptions.set(normalizedBranches);
        await this.loadPaymentCalendar(normalizedBranches);
        await this.loadResidents(profile.customerId);
        await this.loadAdditionalCosts(normalizedBranches);
        await this.loadRegisteredPayments(profile.customerId);
      } catch {
        this.branchOptions.set([]);
        this.paymentCalendar.set([]);
        this.residents.set([]);
        this.additionalCosts.set([]);
        this.registeredPayments.set([]);
      }
    }

    this.loading.set(false);
  }

  private parseCurrency(value: string): number {
    const normalized = value.replace(/[^0-9.-]+/g, "");
    return Number.parseFloat(normalized || "0");
  }

  protected formatCurrency(value: number): string {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      maximumFractionDigits: 0,
    }).format(value);
  }

  private async loadPaymentCalendar(branches: PaymentBranchOption[]) {
    if (!branches.length) {
      this.paymentCalendar.set([]);
      return;
    }

    try {
      const entries = await this.branchService.getPaymentCalendarByBranchIds(
        branches.map((branch) => branch.id)
      );
      this.paymentCalendar.set(
        entries.map((entry) => this.normalizePaymentCalendarEntry(entry))
      );
    } catch {
      this.paymentCalendar.set([]);
    }
  }

  private async loadResidents(customerId: string) {
    try {
      const residents = await this.residentService.getResidents<
        Record<string, unknown>
      >(customerId);
      this.residents.set(
        residents.map((resident) => this.normalizeResidentRecord(resident))
      );
    } catch {
      this.residents.set([]);
    }
  }

  private async loadAdditionalCosts(branches: PaymentBranchOption[]) {
    try {
      const costs = await this.branchService.getAdditionalCostsByBranchIds(
        branches.map((branch) => branch.id)
      );
      this.additionalCosts.set(
        costs.map((cost) => this.normalizeAdditionalCost(cost))
      );
    } catch {
      this.additionalCosts.set([]);
    }
  }

  private async loadRegisteredPayments(customerId: string) {
    try {
      const payments = await this.paymentService.getPayments(customerId);
      this.registeredPayments.set(payments);
    } catch {
      this.registeredPayments.set([]);
    }
  }

  private normalizePaymentCalendarEntry(
    entry: PaymentCalendarRecord
  ): PaymentCalendarMonthItem {
    return {
      id: entry.id,
      branchId: entry.branchId,
      month: entry.month,
      cutoffDate: entry.cutoffDate,
      extensionDate: entry.extensionDate,
    };
  }

  private normalizeBranchOption(
    branch: Record<string, unknown>
  ): PaymentBranchOption {
    const costs =
      (branch["costs"] as Record<string, unknown> | undefined) ?? {};

    return {
      id: String(branch["id"] ?? ""),
      name: String(branch["name"] ?? "Sede sin nombre"),
      costs: {
        sharedRoom: this.toNullableNumber(costs["sharedRoom"]),
        individualRoom: this.toNullableNumber(costs["individualRoom"]),
        penalty: this.toNullableNumber(costs["penalty"]),
      },
    };
  }

  private normalizeResidentRecord(
    resident: Record<string, unknown>
  ): PaymentResidentRecord {
    const personalData =
      (resident["personalData"] as Record<string, unknown> | undefined) ?? {};
    const operationalConfig =
      (resident["operationalConfig"] as Record<string, unknown> | undefined) ??
      {};

    return {
      id: String(resident["id"] ?? ""),
      branchId: String(
        resident["branchId"] ?? operationalConfig["branchId"] ?? ""
      ),
      branchName: String(
        resident["branchName"] ??
          operationalConfig["branchName"] ??
          "Sede pendiente"
      ),
      resident: String(
        resident["name"] ?? personalData["fullName"] ?? "Residente sin nombre"
      ),
      admissionDate: String(
        resident["admissionDate"] ?? personalData["admissionDate"] ?? ""
      ),
      roomType: String(operationalConfig["roomType"] ?? ""),
      statusTab: String(
        resident["tab"] ??
          operationalConfig["residentStatusTab"] ??
          "Activos"
      ),
    };
  }

  private normalizeAdditionalCost(
    cost: AdditionalCostRecord
  ): PaymentAdditionalCostOption {
    return {
      id: cost.id,
      branchId: cost.branchId,
      concept: cost.concept,
      amount: this.toNullableNumber(cost.amount) ?? 0,
      status: cost.status || "Activo",
    };
  }

  private buildQueueItem(
    resident: PaymentResidentRecord,
    selectedMonth: PaymentCalendarMonthItem,
    evaluationPeriod: { monthStart: Date; monthEnd: Date; totalDays: number }
  ): PaymentQueueItem | null {
    const branch = this.branchOptions().find(
      (branchOption) => branchOption.id === resident.branchId
    );
    const roomType = this.normalizeRoomType(resident.roomType);
    const monthlyAmount =
      roomType === "compartida"
        ? branch?.costs.sharedRoom
        : roomType === "individual"
        ? branch?.costs.individualRoom
        : null;

    if (typeof monthlyAmount !== "number" || monthlyAmount <= 0) {
      return null;
    }

    const admissionDate = this.parseResidentAdmissionDate(
      resident.admissionDate
    );
    const amount = admissionDate
      ? this.calculateMonthlyCharge(
          monthlyAmount,
          admissionDate,
          evaluationPeriod
        )
      : monthlyAmount;
    const isProportional = amount < monthlyAmount;

    if (amount <= 0) {
      return null;
    }

    return {
      id: `${resident.id}-${selectedMonth.id}`,
      branchId: resident.branchId,
      branchName: resident.branchName,
      residentId: resident.id,
      resident: resident.resident,
      admissionDate: resident.admissionDate || "Fecha pendiente",
      concept: `Mensualidad ${selectedMonth.month}`,
      amount: this.formatCurrency(amount),
      amountValue: amount,
      isProportional,
      roomType: resident.roomType || "Pendiente",
      calendarMonthId: selectedMonth.id,
      calendarMonthLabel: selectedMonth.month,
      dueDate: selectedMonth.cutoffDate || "Pendiente",
      extensionDate: selectedMonth.extensionDate || "",
      status: "Pendiente",
    };
  }

  private getEvaluationPeriod(
    selectedMonth: PaymentCalendarMonthItem | null
  ): { monthStart: Date; monthEnd: Date; totalDays: number } | null {
    if (!selectedMonth) {
      return null;
    }

    const cutoffDate = this.parseIsoDate(selectedMonth.cutoffDate);
    const monthIndex = this.getMonthOrder(selectedMonth.month);
    const year = cutoffDate
      ? cutoffDate.getFullYear()
      : new Date().getFullYear();

    if (monthIndex < 0) {
      return null;
    }

    const monthStart = new Date(year, monthIndex, 1);
    const monthEnd = new Date(year, monthIndex + 1, 0);

    return {
      monthStart,
      monthEnd,
      totalDays: monthEnd.getDate(),
    };
  }

  private calculateMonthlyCharge(
    monthlyAmount: number,
    admissionDate: Date,
    evaluationPeriod: { monthStart: Date; monthEnd: Date; totalDays: number }
  ): number {
    if (admissionDate < evaluationPeriod.monthStart) {
      return monthlyAmount;
    }

    if (admissionDate > evaluationPeriod.monthEnd) {
      return 0;
    }

    const activeDays =
      evaluationPeriod.monthEnd.getDate() - admissionDate.getDate() + 1;
    return (
      Math.round(
        monthlyAmount * (activeDays / evaluationPeriod.totalDays) * 100
      ) / 100
    );
  }

  private parseResidentAdmissionDate(value: string): Date | null {
    if (!value.trim()) {
      return null;
    }

    const isoDate = this.parseIsoDate(value);

    if (isoDate) {
      return isoDate;
    }

    const formattedMatch = value
      .trim()
      .match(/^(\d{1,2})\s+([a-zA-Záéíóúñ]+)\s+(\d{4})$/i);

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

  private normalizeRoomType(
    roomType: string
  ): "compartida" | "individual" | "" {
    const normalized = roomType.trim().toLowerCase();

    if (normalized.includes("compart")) {
      return "compartida";
    }

    if (normalized.includes("individu") || normalized.includes("privad")) {
      return "individual";
    }

    return "";
  }

  private isResidentBillableActive(statusTab: string): boolean {
    return statusTab.trim().toLowerCase() === "activos";
  }

  private getPenaltyAmount(
    item: PaymentQueueItem,
    paymentDate: string
  ): number {
    if (!this.hasBillableMonthlyConcept() || item.isProportional) {
      return 0;
    }

    const paymentDateValue = this.parseIsoDate(paymentDate);
    const extensionDateValue = this.parseIsoDate(item.extensionDate);

    if (
      !paymentDateValue ||
      !extensionDateValue ||
      paymentDateValue <= extensionDateValue
    ) {
      return 0;
    }

    const branch = this.branchOptions().find(
      (branchOption) => branchOption.id === item.branchId
    );
    return branch?.costs.penalty ?? 0;
  }

  private toNullableNumber(value: unknown): number | null {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === "string" && value.trim()) {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }

  private getSpanishMonthIndex(value: string): number {
    const normalized = value
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    const monthMap: Record<string, number> = {
      enero: 0,
      ene: 0,
      febrero: 1,
      feb: 1,
      marzo: 2,
      mar: 2,
      abril: 3,
      abr: 3,
      mayo: 4,
      may: 4,
      junio: 5,
      jun: 5,
      julio: 6,
      jul: 6,
      agosto: 7,
      ago: 7,
      septiembre: 8,
      setiembre: 8,
      sep: 8,
      sept: 8,
      octubre: 9,
      oct: 9,
      noviembre: 10,
      nov: 10,
      diciembre: 11,
      dic: 11,
    };

    return monthMap[normalized] ?? -1;
  }

  private getMonthOrder(month: string): number {
    return [
      "Enero",
      "Febrero",
      "Marzo",
      "Abril",
      "Mayo",
      "Junio",
      "Julio",
      "Agosto",
      "Septiembre",
      "Octubre",
      "Noviembre",
      "Diciembre",
    ].indexOf(month);
  }

  private createEmptyPaymentDraft(): PaymentDraft {
    return {
      queueItemId: "",
      paymentMethod: "efectivo",
      paymentDate: this.getTodayIsoDate(),
      concepts: [this.createPaymentConceptDraft()],
    };
  }

  private createPaymentConceptDraft(): PaymentConceptDraft {
    return {
      id: `concept-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: "mensualidad",
      additionalCostId: "",
      partialAmount: null,
    };
  }

  private getTodayIsoDate(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private buildPaymentKey(
    residentId: string,
    branchId: string,
    calendarMonthId: string
  ): string {
    return `${residentId}::${branchId}::${calendarMonthId}`;
  }

  private buildPaymentDocumentId(
    resident: PaymentResidentRecord,
    item: PaymentQueueItem | null
  ): string {
    if (item) {
      return `${item.branchId}-${item.calendarMonthId}-${item.residentId}`;
    }

    const monthId = this.selectedCalendarMonth()?.id || "manual";
    return `${resident.branchId}-${monthId}-${resident.id}-${Date.now()}`;
  }

  private getPaymentConceptAmount(queueItem: PaymentQueueItem | null): number {
    return this.paymentDraft.concepts.reduce(
      (sum, concept) =>
        sum + this.getPaymentConceptUnitAmount(concept, queueItem),
      0
    );
  }

  private getPaymentConceptUnitAmount(
    concept: PaymentConceptDraft,
    queueItem?: PaymentQueueItem | null
  ): number {
    if (concept.type === "mensualidad") {
      return queueItem?.amountValue ?? this.getSelectedQueueItem()?.amountValue ?? 0;
    }
    if (concept.type === "parcialidad") {
      return concept.partialAmount ?? 0;
    }
    const additionalCost = this.filteredAdditionalCosts().find(
      (item) => item.id === concept.additionalCostId
    );
    return additionalCost?.amount ?? 0;
  }

  private hasBillableMonthlyConcept(): boolean {
    return this.paymentDraft.concepts.some(
      (concept) => concept.type === "mensualidad"
    );
  }

  private hasAdditionalOnlyConcept(): boolean {
    return this.paymentDraft.concepts.some(
      (concept) =>
        (concept.type === "cargo_adicional" && Boolean(concept.additionalCostId)) ||
        (concept.type === "parcialidad" && (concept.partialAmount ?? 0) > 0)
    );
  }

  private buildPaymentItems(): Array<{
    type: string;
    label: string;
    amount: number;
    additionalCostId?: string;
    isProportional?: boolean;
  }> {
    const queueItem = this.getSelectedQueueItem();

    return this.paymentDraft.concepts.map((concept) => ({
      type: concept.type,
      label: this.getPaymentConceptLabel(concept),
      amount: this.getPaymentConceptUnitAmount(concept, queueItem),
      ...(concept.additionalCostId
        ? { additionalCostId: concept.additionalCostId }
        : {}),
      ...(concept.type === "mensualidad"
        ? { isProportional: queueItem?.isProportional ?? false }
        : {}),
    }));
  }

  private buildPaymentConceptSummary(): string {
    return this.paymentDraft.concepts
      .map((concept) => this.getPaymentConceptLabel(concept))
      .join(" + ");
  }

  protected readonly monthlyIncomeTotal = computed(() => {
    const selectedMonth = this.selectedCalendarMonth();
    const selectedBranchId = this.selectedBranchId();

    if (!selectedMonth) return 0;

    return this.registeredPayments()
      .filter((payment: PaymentRecord) => {
        const sameMonth = payment.calendarMonthId === selectedMonth.id;

        const sameBranch =
          selectedBranchId === this.allBranchesValue
            ? true
            : payment.branchId === selectedBranchId;

        return sameMonth && sameBranch;
      })
      .reduce((sum, payment) => {
        return sum + Number(payment.totalAmount || 0);
      }, 0);
  });
}
