import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchService } from './services/branch.service';
import { ResidentService } from './services/resident.service';
import { NotificationService } from './notification.service';
import { VisitRecord, VisitService } from './services/visit.service';

interface VisitBranchOption {
  id: string;
  name: string;
}

interface VisitResidentOption {
  id: string;
  name: string;
  branchId: string;
}

type VisitsView = 'tabla' | 'registro';

interface VisitDraft {
  branchId: string;
  visitType: string;
  residentName: string;
  visitorName: string;
  relationship: string;
  entryTime: string;
  exitTime: string;
  photoName: string;
  entrySignature: string;
  exitSignature: string;
  observations: string;
}

@Component({
  selector: 'app-visits-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './visits.page.html',
  styleUrl: './visits.page.css',
})
export class VisitsPage implements OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly branchService = inject(BranchService);
  private readonly residentService = inject(ResidentService);
  private readonly visitService = inject(VisitService);
  private readonly notificationService = inject(NotificationService);
  protected readonly clock = inject(ClockService);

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
  protected readonly branchOptions = signal<VisitBranchOption[]>([]);
  protected readonly residentOptions = signal<VisitResidentOption[]>([]);
  protected readonly visits = signal<VisitRecord[]>([]);
  protected readonly saving = signal(false);
  protected readonly exitingVisitId = signal<string | null>(null);
  protected readonly selectedView = signal<VisitsView>('tabla');
  protected historyDate = this.currentSystemDate();
  protected activePage = 1;
  protected historicalPage = 1;
  protected readonly pageSize = 5;
  protected readonly visitTypeOptions = [
    'Familiar',
    'Visita Grupal',
    'Amistad',
    'Proveedor',
    'Servicio medico',
    'Otro',
  ];
  protected visitDraft: VisitDraft = this.createEmptyVisitDraft();
  protected readonly filteredVisits = computed(() =>
    this.visits().filter((visit) =>
      !this.visitDraft.branchId || visit.branchId === this.visitDraft.branchId,
    ),
  );
  protected readonly activeVisits = computed(() =>
    this.filteredVisits().filter((visit) => !visit.exitTime.trim()),
  );
  protected readonly historicalVisits = computed(() =>
    this.filteredVisits().filter((visit) => visit.exitTime.trim() && this.matchesSelectedDate(visit)),
  );
  protected readonly paginatedActiveVisits = computed(() => {
    const start = (this.activePage - 1) * this.pageSize;
    return this.activeVisits().slice(start, start + this.pageSize);
  });
  protected readonly paginatedHistoricalVisits = computed(() => {
    const start = (this.historicalPage - 1) * this.pageSize;
    return this.historicalVisits().slice(start, start + this.pageSize);
  });
  protected readonly activeTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.activeVisits().length / this.pageSize)),
  );
  protected readonly historicalTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.historicalVisits().length / this.pageSize)),
  );
  private visitsUnsubscribe: (() => void) | null = null;

  constructor() {
    void this.loadProfile();
  }

  protected onPhotoSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.visitDraft.photoName = file?.name ?? '';
  }

  protected resetDraft() {
    this.visitDraft = this.createEmptyVisitDraft(this.visitDraft.branchId);
  }

  protected selectView(view: VisitsView) {
    this.selectedView.set(view);
  }

  protected setHistoryDate(value: string) {
    this.historyDate = value || this.currentSystemDate();
    this.historicalPage = 1;
  }

  protected previousActivePage() {
    this.activePage = Math.max(1, this.activePage - 1);
  }

  protected nextActivePage() {
    this.activePage = Math.min(this.activeTotalPages(), this.activePage + 1);
  }

  protected previousHistoricalPage() {
    this.historicalPage = Math.max(1, this.historicalPage - 1);
  }

  protected nextHistoricalPage() {
    this.historicalPage = Math.min(this.historicalTotalPages(), this.historicalPage + 1);
  }

  protected async generateVisit() {
    const user = this.user();
    const profile = this.profile();

    if (!user || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el usuario actual para guardar la visita.');
      return;
    }

    if (!this.visitDraft.branchId || !this.visitDraft.visitorName.trim() || !this.visitDraft.residentName.trim() || !this.visitDraft.visitType.trim() || !this.visitDraft.entryTime.trim()) {
      this.notificationService.warning('Completa sede, visitante, residente, tipo de visita y hora de entrada.');
      return;
    }

    this.saving.set(true);

    try {
      await this.visitService.createVisit({
        customerId: profile.customerId,
        branchId: this.visitDraft.branchId,
        branchName: this.selectedBranchName(this.visitDraft.branchId),
        visitType: this.visitDraft.visitType.trim(),
        residentName: this.visitDraft.residentName.trim(),
        visitorName: this.visitDraft.visitorName.trim(),
        relationship: this.visitDraft.relationship.trim(),
        entryTime: this.visitDraft.entryTime.trim(),
        exitTime: this.visitDraft.exitTime.trim(),
        photoName: this.visitDraft.photoName.trim(),
        entrySignature: this.visitDraft.entrySignature.trim(),
        exitSignature: this.visitDraft.exitSignature.trim(),
        observations: this.visitDraft.observations.trim(),
        createdBy: user.uid,
        createdByName: profile.name || user.displayName || 'Sin nombre',
      });

      this.notificationService.success('La visita se guardo correctamente.');
      this.resetDraft();
      this.activePage = 1;
      this.historicalPage = 1;
      this.selectedView.set('tabla');
    } catch (error) {
      console.error(error);
      this.notificationService.error('No se pudo guardar la visita.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async registerExit(visitId: string) {
    this.exitingVisitId.set(visitId);

    try {
      await this.visitService.registerExit(visitId, this.currentSystemTime());
      this.notificationService.success('La hora de salida se guardo correctamente.');
    } catch (error) {
      console.error(error);
      this.notificationService.error('No se pudo guardar la salida.');
    } finally {
      this.exitingVisitId.set(null);
    }
  }

  protected selectedBranchName(branchId: string): string {
    return this.branchOptions().find((branch) => branch.id === branchId)?.name ?? 'Pendiente';
  }

  protected selectedHistoryDateLabel(): string {
    const date = this.historyDateAsDate();
    return date.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  ngOnDestroy() {
    this.visitsUnsubscribe?.();
  }

  protected async logout() {
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }

  private async loadProfile() {
    const currentUser = this.user();

    if (!currentUser) {
      return;
    }

    const profile = await this.authService.getProfile(currentUser.uid);
    this.profile.set(profile);

    if (!profile?.customerId) {
      return;
    }

    this.visitsUnsubscribe?.();
    this.visitsUnsubscribe = this.visitService.subscribeToVisits(
      profile.customerId,
      (visits) => this.visits.set(visits),
      () => this.notificationService.error('No se pudieron cargar las visitas.'),
    );

    const [branches, residents] = await Promise.all([
      this.branchService.getBranches<VisitBranchOption>(profile.customerId),
      this.residentService.getResidents<Record<string, unknown>>(profile.customerId),
    ]);

    this.branchOptions.set(branches.map((branch) => ({ id: branch.id, name: branch.name })));
    this.residentOptions.set(
      residents
        .map((resident) => ({
          id: String(resident['id'] ?? ''),
          name: String(resident['name'] ?? resident['fullName'] ?? ''),
          branchId: String(resident['branchId'] ?? ''),
        }))
        .filter((resident) => resident.id && resident.name),
    );

    if (!this.visitDraft.branchId && this.branchOptions().length > 0) {
      this.visitDraft = {
        ...this.visitDraft,
        branchId: this.branchOptions()[0].id,
      };
    }
  }

  private createEmptyVisitDraft(branchId = ''): VisitDraft {
    return {
      branchId,
      visitType: '',
      residentName: '',
      visitorName: '',
      relationship: '',
      entryTime: this.currentSystemTime(),
      exitTime: '',
      photoName: '',
      entrySignature: '',
      exitSignature: '',
      observations: '',
    };
  }

  private currentSystemTime(): string {
    const now = this.clock.now();
    const hours = `${now.getHours()}`.padStart(2, '0');
    const minutes = `${now.getMinutes()}`.padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private currentSystemDate(): string {
    const now = this.clock.now();
    const year = now.getFullYear();
    const month = `${now.getMonth() + 1}`.padStart(2, '0');
    const day = `${now.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private historyDateAsDate(): Date {
    return new Date(`${this.historyDate}T00:00:00`);
  }

  private matchesSelectedDate(visit: VisitRecord): boolean {
    const createdAt = visit.createdAt?.toDate?.();

    if (!createdAt) {
      return false;
    }

    const selectedDate = this.historyDateAsDate();

    return createdAt.getFullYear() === selectedDate.getFullYear()
      && createdAt.getMonth() === selectedDate.getMonth()
      && createdAt.getDate() === selectedDate.getDate();
  }

  protected readonly filteredResidentOptions = computed(() =>
    this.residentOptions().filter((resident) =>
      !this.visitDraft.branchId || resident.branchId === this.visitDraft.branchId,
    ),
  );
}
