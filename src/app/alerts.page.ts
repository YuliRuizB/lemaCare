import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { NotificationService } from './notification.service';
import { BranchService } from './services/branch.service';
import { EmailService } from './services/email.service';
import { ResidentService } from './services/resident.service';
import {
  AddFollowUpRequest,
  AlertFollowUp,
  AlertRecord,
  AlertService,
  AlertStatus,
  AlertType,
  CreateAlertRequest,
} from './services/alert.service';
import { VitalsChartComponent, VitalEntry } from './vitals-chart.component';

type AlertsTab = 'alta_prioridad' | 'emergencias' | 'incidencias' | 'cerradas';

interface BranchOption {
  id: string;
  name: string;
}

interface ResidentOption {
  id: string;
  name: string;
  branchId: string;
  branchName: string;
}

interface AlertDraft {
  type: AlertType;
  residentId: string;
  priority: 'alta' | 'media' | 'baja';
  description: string;
  notifyTutor: boolean;
}

interface FollowUpDraft {
  comment: string;
  includeVitals: boolean;
  bloodPressure: string;
  heartRate: string;
  glucose: string;
  oxygenSaturation: string;
}

@Component({
  selector: 'app-alerts-page',
  imports: [CommonModule, FormsModule, RouterLink, VitalsChartComponent],
  templateUrl: './alerts.page.html',
  styleUrl: './alerts.page.css',
})
export class AlertsPage implements OnDestroy {
  protected readonly allBranchesValue = inject(BranchContextService).allBranchesValue;
  private readonly authService = inject(AuthService);
  private readonly branchService = inject(BranchService);
  private readonly residentService = inject(ResidentService);
  private readonly alertService = inject(AlertService);
  private readonly emailService = inject(EmailService);
  private readonly notificationService = inject(NotificationService);
  private readonly branchContextService = inject(BranchContextService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);

  private unsubscribeAlerts: (() => void) | null = null;
  private unsubscribeFollowUps: (() => void) | null = null;

  protected readonly selectedAlertDetail = signal<AlertRecord | null>(null);
  protected readonly alertVitalsEntries = signal<VitalEntry[]>([]);
  protected readonly loadingAlertChart = signal(false);
  protected readonly alertFollowUps = signal<AlertFollowUp[]>([]);
  protected readonly savingFollowUp = signal(false);
  protected readonly sendingEmail = signal(false);

  protected followUpDraft: FollowUpDraft = this.emptyFollowUp();

  protected readonly combinedChartEntries = computed<VitalEntry[]>(() => {
    const history = this.alertVitalsEntries();
    const followUpVitals: VitalEntry[] = this.alertFollowUps()
      .filter((f) => f.type === 'vitals' && f.vitals)
      .map((f) => ({
        changedAt: f.createdAt,
        bloodPressure: f.vitals!.bloodPressure,
        heartRate: f.vitals!.heartRate,
        glucose: f.vitals!.glucose,
        oxygenSaturation: f.vitals!.oxygenSaturation,
      }));
    return [...history, ...followUpVitals];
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

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);

  protected readonly selectedBranchId = this.branchContextService.selectedBranchId;
  protected readonly selectedTab = signal<AlertsTab>('alta_prioridad');
  protected readonly showCreateModal = signal(false);

  protected readonly branchOptions = signal<BranchOption[]>([]);
  protected readonly residents = signal<ResidentOption[]>([]);
  protected readonly rawAlerts = signal<AlertRecord[]>([]);

  protected alertDraft: AlertDraft = this.createEmptyDraft();

  protected readonly pageSize = 5;
  protected readonly currentPage = signal(0);

  protected readonly closedFromDate = signal('');
  protected readonly closedToDate = signal('');

  protected readonly filteredAlerts = computed(() => {
    const tab = this.selectedTab();
    const branchId = this.selectedBranchId();
    const alerts = this.rawAlerts();
    const fromDate = this.closedFromDate();
    const toDate = this.closedToDate();

    const fromMs = fromDate ? new Date(fromDate + 'T00:00:00').getTime() : null;
    const toMs = toDate ? new Date(toDate + 'T23:59:59').getTime() : null;

    return alerts
      .filter((a) => {
        const matchesBranch =
          branchId === this.allBranchesValue || a.branchId === branchId;

        const matchesTab =
          tab === 'cerradas'
            ? a.status === 'cerrada'
            : tab === 'emergencias'
            ? a.type === 'emergencia' && a.status !== 'cerrada'
            : tab === 'alta_prioridad'
            ? (a.type === 'alerta_salud' || (a.priority === 'alta' && a.type !== 'emergencia')) && a.status !== 'cerrada'
            : (a.type === 'incidencia' || a.type === 'notificacion') && a.status !== 'cerrada';

        if (!matchesBranch || !matchesTab) return false;

        if (tab === 'cerradas' && (fromMs !== null || toMs !== null)) {
          const ts = a.createdAt?.toMillis() ?? 0;
          if (fromMs !== null && ts < fromMs) return false;
          if (toMs !== null && ts > toMs) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const tsA = a.createdAt?.toMillis() ?? 0;
        const tsB = b.createdAt?.toMillis() ?? 0;
        return tsB - tsA;
      });
  });

  protected readonly totalPages = computed(() =>
    Math.ceil(this.filteredAlerts().length / this.pageSize)
  );

  protected readonly paginatedAlerts = computed(() => {
    const page = this.currentPage();
    return this.filteredAlerts().slice(page * this.pageSize, (page + 1) * this.pageSize);
  });

  protected readonly summaries = computed<Array<{ title: string; value: string; detail: string; tone: 'critical' | 'warning' | 'info' | 'resolved' }>>(() => {
    const all = this.rawAlerts();
    const branchId = this.selectedBranchId();
    const scoped =
      branchId === this.allBranchesValue
        ? all
        : all.filter((a) => a.branchId === branchId);

    const open = scoped.filter((a) => a.status !== 'cerrada');
    return [
      {
        title: 'Emergencias abiertas',
        value: String(open.filter((a) => a.type === 'emergencia').length),
        detail: 'Requieren atencion inmediata',
        tone: 'critical' as const,
      },
      {
        title: 'Incidencias abiertas',
        value: String(open.filter((a) => a.type === 'incidencia' || a.type === 'notificacion').length),
        detail: 'En seguimiento operativo',
        tone: 'warning' as const,
      },
      {
        title: 'Alta prioridad',
        value: String(open.filter((a) => a.type === 'alerta_salud' || a.priority === 'alta').length),
        detail: 'Alertas de salud e incidencias urgentes',
        tone: 'warning' as const,
      },
      {
        title: 'Cerradas',
        value: String(scoped.filter((a) => a.status === 'cerrada').length),
        detail: 'Resueltas y documentadas',
        tone: 'resolved' as const,
      },
    ];
  });

  protected readonly filteredResidents = computed(() => {
    const branchId = this.selectedBranchId();
    if (branchId === this.allBranchesValue) return this.residents();
    return this.residents().filter((r) => r.branchId === branchId);
  });

  constructor() {
    void this.loadProfile();
  }

  ngOnDestroy() {
    this.unsubscribeAlerts?.();
    this.unsubscribeFollowUps?.();
  }

  protected changeBranch(branchId: string) {
    this.branchContextService.setSelectedBranch(branchId || this.allBranchesValue);
    this.currentPage.set(0);
  }

  protected selectTab(tab: AlertsTab) {
    this.selectedTab.set(tab);
    this.currentPage.set(0);
    if (tab !== 'cerradas') {
      this.closedFromDate.set('');
      this.closedToDate.set('');
    }
  }

  protected clearDateFilter() {
    this.closedFromDate.set('');
    this.closedToDate.set('');
    this.currentPage.set(0);
  }

  protected openCreateModal() {
    this.alertDraft = this.createEmptyDraft();
    this.showCreateModal.set(true);
  }

  protected closeCreateModal() {
    this.showCreateModal.set(false);
  }

  protected async createAlert() {
    const profile = this.profile();
    const currentUser = this.user();
    if (!profile?.customerId || !currentUser) return;

    const resident = this.residents().find((r) => r.id === this.alertDraft.residentId);
    if (!resident) return;

    const description = this.alertDraft.description.trim();
    const request: CreateAlertRequest = {
      customerId: profile.customerId,
      type: this.alertDraft.type,
      residentId: resident.id,
      residentName: resident.name,
      branchId: resident.branchId,
      branchName: resident.branchName,
      priority: this.alertDraft.priority,
      description,
      reportedBy: currentUser.uid,
      reportedByName: profile.name || currentUser.displayName || 'Administrador',
      notifyTutor: this.alertDraft.notifyTutor,
    };

    this.saving.set(true);
    try {
      await this.alertService.createAlert(request);
      if (this.alertDraft.notifyTutor) {
        void this.sendAlertEmailToTutor(resident.id, resident.name, resident.branchName, this.alertDraft.type, description);
      }
      this.notificationService.success('Alerta registrada correctamente.');
      this.closeCreateModal();
    } catch {
      this.notificationService.error('No se pudo registrar la alerta. Intenta de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async updateStatus(alertId: string, status: AlertStatus) {
    const profile = this.profile();
    const currentUser = this.user();
    if (!profile?.customerId || !currentUser) return;

    await this.alertService.updateAlertStatus({
      alertId,
      status,
      updatedBy: currentUser.uid,
      updatedByName: profile.name || currentUser.displayName || 'Administrador',
    });
  }

  private async sendAlertEmailToTutor(
    residentId: string,
    residentName: string,
    branchName: string,
    type: AlertType,
    description: string,
  ): Promise<void> {
    try {
      const tutorRecord = await this.residentService.getResidentTutorCurrent(residentId);
      const emails: string[] = [];
      if (tutorRecord?.tutor?.email?.trim()) emails.push(tutorRecord.tutor.email.trim());
      if (tutorRecord?.emergencyContact?.email?.trim()) emails.push(tutorRecord.emergencyContact.email.trim());
      if (!emails.length) return;

      const alertTypeLabel = type === 'emergencia' ? 'Emergencia' : 'Incidencia';
      for (const email of emails) {
        await this.emailService.sendAlert({
          toEmail: email,
          residentName,
          alertType: alertTypeLabel,
          message: description,
          branchName,
        });
      }
    } catch {
      // No bloquear el flujo si el correo falla
    }
  }

  protected async openAlertDetail(alert: AlertRecord) {
    this.unsubscribeFollowUps?.();
    this.selectedAlertDetail.set(alert);
    this.alertVitalsEntries.set([]);
    this.alertFollowUps.set([]);
    this.followUpDraft = this.emptyFollowUp();

    let patched = false;
    this.unsubscribeFollowUps = this.alertService.subscribeToFollowUps(
      alert.id,
      (followUps) => {
        this.alertFollowUps.set(followUps);
        if (!patched && followUps.length > 0 && !alert.lastFollowUpAt) {
          patched = true;
          void this.alertService.patchLastFollowUp(alert.id, followUps[followUps.length - 1]);
        }
      },
      (err) => this.notificationService.error('Error al cargar el historial de seguimiento.', String(err)),
    );

    if (!alert.residentId) return;
    this.loadingAlertChart.set(true);
    try {
      const history = await this.residentService.getResidentHealthHistory(alert.residentId);
      this.alertVitalsEntries.set(
        history.map((h) => ({
          changedAt: h.changedAt,
          bloodPressure: h.healthInfo.bloodPressure ?? '',
          heartRate: h.healthInfo.heartRate ?? '',
          glucose: h.healthInfo.glucose ?? '',
          oxygenSaturation: h.healthInfo.oxygenSaturation ?? '',
        })),
      );
    } finally {
      this.loadingAlertChart.set(false);
    }
  }

  protected closeAlertDetail() {
    this.unsubscribeFollowUps?.();
    this.unsubscribeFollowUps = null;
    this.selectedAlertDetail.set(null);
    this.alertVitalsEntries.set([]);
    this.alertFollowUps.set([]);
  }

  protected coerceString(value: unknown): string {
    return value == null ? '' : String(value);
  }

  protected async saveFollowUp() {
    const profile = this.profile();
    const user = this.user();
    const alert = this.selectedAlertDetail();
    if (!profile || !user || !alert) return;

    const draft = this.followUpDraft;
    const s = (v: unknown) => String(v ?? '').trim();

    const bp = s(draft.bloodPressure);
    const hr = s(draft.heartRate);
    const glu = s(draft.glucose);
    const spo2 = s(draft.oxygenSaturation);
    const hasVitals = draft.includeVitals && (bp || hr || glu || spo2);

    const request: AddFollowUpRequest = {
      alertId: alert.id,
      type: hasVitals ? 'vitals' : 'comment',
      comment: s(draft.comment),
      ...(hasVitals ? { vitals: { bloodPressure: bp, heartRate: hr, glucose: glu, oxygenSaturation: spo2 } } : {}),
      createdBy: user.uid,
      createdByName: profile.name || user.displayName || 'Administrador',
    };

    this.savingFollowUp.set(true);
    try {
      await this.alertService.addFollowUp(request);
      this.followUpDraft = { ...this.emptyFollowUp(), includeVitals: false };

      if (hasVitals && alert.residentId) {
        try {
          await this.residentService.saveResidentHealthVitals({
            residentId: alert.residentId,
            customerId: profile.customerId,
            customerUid: profile.customerUid,
            changedBy: user.uid,
            changedByName: profile.name || user.displayName || 'Administrador',
            bloodPressure: bp,
            heartRate: hr,
            glucose: glu,
            oxygenSaturation: spo2,
          });
          this.notificationService.success('Seguimiento y signos vitales guardados.');
        } catch {
          this.notificationService.warning('Seguimiento guardado, pero no se pudo actualizar el historial clínico.');
        }
      } else {
        this.notificationService.success('Seguimiento guardado.');
      }
    } catch {
      this.notificationService.error('No se pudo guardar el seguimiento. Intenta de nuevo.');
    } finally {
      this.savingFollowUp.set(false);
    }
  }

  protected async sendFollowUpEmail(status: 'improved' | 'same') {
    const alert = this.selectedAlertDetail();
    const profile = this.profile();
    const user = this.user();
    if (!alert?.residentId || !profile || !user) return;

    this.sendingEmail.set(true);
    try {
      const tutorRecord = await this.residentService.getResidentTutorCurrent(alert.residentId);
      const emails: string[] = [];
      if (tutorRecord?.tutor?.email?.trim()) emails.push(tutorRecord.tutor.email.trim());
      if (tutorRecord?.emergencyContact?.email?.trim()) emails.push(tutorRecord.emergencyContact.email.trim());
      if (!emails.length) {
        this.notificationService.warning('El residente no tiene correo de tutor registrado.');
        return;
      }

      const draft = this.followUpDraft;
      const s = (v: unknown) => String(v ?? '').trim();
      const bp = s(draft.bloodPressure);
      const hr = s(draft.heartRate);
      const glu = s(draft.glucose);
      const spo2 = s(draft.oxygenSaturation);
      const hasVitals = draft.includeVitals && (bp || hr || glu || spo2);

      const contactName = tutorRecord?.tutor?.name || 'Familiar';
      const recordedBy = profile.name || user.displayName || 'Administrador';

      for (const email of emails) {
        await this.emailService.sendFollowUpUpdate({
          toEmail: email,
          contactName,
          residentName: alert.residentName,
          branchName: alert.branchName,
          status,
          initialDescription: alert.description,
          comment: s(draft.comment),
          ...(hasVitals ? { currentVitals: { bloodPressure: bp, heartRate: hr, glucose: glu, oxygenSaturation: spo2 } } : {}),
          recordedBy,
        });
      }
      const label = status === 'improved' ? 'mejoría' : 'seguimiento';
      this.notificationService.success(`Correo de ${label} enviado al tutor.`);
      this.closeAlertDetail();
    } catch {
      this.notificationService.error('No se pudo enviar el correo. Intenta de nuevo.');
    } finally {
      this.sendingEmail.set(false);
    }
  }

  protected isStabilized(alert: AlertRecord): boolean {
    const v = alert.lastFollowUpVitals;
    if (!v) return false;

    const num = (s: string | undefined) => { const n = parseFloat(s ?? ''); return Number.isNaN(n) ? null : n; };
    const affected = alert.affectedVitals ?? [];

    const needs = (keyword: string) =>
      affected.length === 0 || affected.some((a) => a.vital.toLowerCase().includes(keyword));

    const checks: boolean[] = [];

    if (needs('sistól') || needs('sistol') || needs('arterial')) {
      const sys = num((v.bloodPressure ?? '').split('/')[0]);
      if (sys != null) checks.push(sys >= 90 && sys <= 140);
    }
    if (needs('diastól') || needs('diastol')) {
      const dia = num((v.bloodPressure ?? '').split('/')[1]);
      if (dia != null) checks.push(dia >= 60 && dia <= 90);
    }
    if (needs('cardiaca') || needs('frecuencia')) {
      const hr = num(v.heartRate);
      if (hr != null) checks.push(hr >= 60 && hr <= 100);
    }
    if (needs('glucosa')) {
      const glu = num(v.glucose);
      if (glu != null) checks.push(glu >= 70 && glu <= 140);
    }
    if (needs('saturación') || needs('saturacion') || needs('spo') || needs('o₂') || needs('o2')) {
      const spo2 = num(v.oxygenSaturation);
      if (spo2 != null) checks.push(spo2 >= 95);
    }

    // Si no había affectedVitals (alertas antiguas), evalúa todos los presentes
    if (affected.length === 0) {
      checks.length = 0;
      const sys = num((v.bloodPressure ?? '').split('/')[0]);
      const dia = num((v.bloodPressure ?? '').split('/')[1]);
      const hr = num(v.heartRate);
      const glu = num(v.glucose);
      const spo2 = num(v.oxygenSaturation);
      if (sys != null) checks.push(sys >= 90 && sys <= 140);
      if (dia != null) checks.push(dia >= 60 && dia <= 90);
      if (hr != null)  checks.push(hr >= 60 && hr <= 100);
      if (glu != null) checks.push(glu >= 70 && glu <= 140);
      if (spo2 != null) checks.push(spo2 >= 95);
    }

    return checks.length > 0 && checks.every(Boolean);
  }

  private emptyFollowUp(): FollowUpDraft {
    return { comment: '', includeVitals: false, bloodPressure: '', heartRate: '', glucose: '', oxygenSaturation: '' };
  }

  protected formatDate(ts: AlertRecord['createdAt']): string {
    if (!ts) return '—';
    return ts.toDate().toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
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
      try {
        const [branches, residents] = await Promise.all([
          this.branchService.getBranches<Record<string, unknown>>(profile.customerId),
          this.residentService.getResidents<Record<string, unknown>>(profile.customerId),
        ]);

        this.branchOptions.set(
          branches.map((b) => ({
            id: String(b['id'] ?? ''),
            name: String(b['name'] ?? 'Sede sin nombre'),
          })),
        );

        this.residents.set(
          residents
            .filter((r) => {
              const tab = String(
                r['tab'] ??
                  (r['operationalConfig'] as Record<string, unknown> | undefined)?.[
                    'residentStatusTab'
                  ] ??
                  '',
              );
              return tab.trim().toLowerCase() === 'activos';
            })
            .map((r) => {
              const opConfig =
                (r['operationalConfig'] as Record<string, unknown> | undefined) ?? {};
              const personalData =
                (r['personalData'] as Record<string, unknown> | undefined) ?? {};
              return {
                id: String(r['id'] ?? ''),
                name: String(r['name'] ?? personalData['fullName'] ?? 'Sin nombre'),
                branchId: String(r['branchId'] ?? opConfig['branchId'] ?? ''),
                branchName: String(
                  r['branchName'] ?? opConfig['branchName'] ?? 'Sede pendiente',
                ),
              };
            }),
        );

        this.unsubscribeAlerts = this.alertService.subscribeToAlerts(
          profile.customerId,
          (alerts) => this.rawAlerts.set(alerts),
        );
      } catch {
        this.branchOptions.set([]);
        this.residents.set([]);
        this.rawAlerts.set([]);
      }
    }

    this.loading.set(false);
  }

  private createEmptyDraft(): AlertDraft {
    return {
      type: 'incidencia',
      residentId: '',
      priority: 'media',
      description: '',
      notifyTutor: false,
    };
  }
}
