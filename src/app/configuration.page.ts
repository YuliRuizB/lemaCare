import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { NotificationService } from './notification.service';
import { AreaOption, ConfigurationService, JobPosition } from './services/configuration.service';

@Component({
  selector: 'app-configuration-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './configuration.page.html',
  styleUrl: './configuration.page.css',
})
export class ConfigurationPage {
  protected readonly pageSize = 5;
  private readonly authService = inject(AuthService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);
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
  protected readonly areaOptions = signal<AreaOption[]>([]);
  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly savingArea = signal(false);
  protected readonly showingAreaForm = signal(false);
  protected readonly jobPositions = signal<JobPosition[]>([]);
  protected readonly currentPage = signal(1);
  protected readonly groupedCatalog = computed(() =>
    this.areaOptions().map((area) => ({
      area,
      positions: this.sortedJobPositionsByArea().filter((position) => position.areaId === area.id),
    })),
  );
  protected areaDraft = {
    id: '',
    name: '',
  };
  protected jobPositionDraft = {
    id: '',
    name: '',
    areaId: '',
  };

  constructor() {
    void this.loadConfiguration();
  }

  protected editJobPosition(position: JobPosition) {
    this.jobPositionDraft = {
      id: position.id,
      name: position.name,
      areaId: position.areaId,
    };
    this.notificationService.info(`Editando puesto: ${position.name}`);
  }

  protected editArea(area: AreaOption) {
    this.showingAreaForm.set(true);
    this.areaDraft = {
      id: area.id,
      name: area.name,
    };
    this.notificationService.info(`Editando area: ${area.name}`);
  }

  protected resetAreaDraft() {
    this.showingAreaForm.set(false);
    this.areaDraft = {
      id: '',
      name: '',
    };
  }

  protected async deleteJobPosition(position: JobPosition) {
    try {
      await this.configurationService.deleteJobPosition(position.id);
      this.jobPositions.update((positions) => positions.filter((item) => item.id !== position.id));
      this.ensureValidPage();
      this.notificationService.success(`Puesto eliminado: ${position.name}`);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo eliminar el puesto.${detail}`);
    }
  }

  protected async deleteArea(area: AreaOption) {
    const linkedPositions = this.jobPositions().filter((position) => position.areaId === area.id);

    if (linkedPositions.length > 0) {
      this.notificationService.warning(`No se puede eliminar el area ${area.name} porque tiene ${linkedPositions.length} puesto(s) asignado(s).`);
      return;
    }

    try {
      await this.configurationService.deleteArea(area.id);
      this.areaOptions.update((areas) => areas.filter((item) => item.id !== area.id));
      this.resetAreaDraft();
      this.ensureDraftAreas();
      this.notificationService.success(`Area eliminada: ${area.name}`);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo eliminar el area.${detail}`);
    }
  }

  protected async saveArea() {
    if (this.savingArea()) {
      return;
    }

    const name = this.areaDraft.name.trim();
    const currentUser = this.user();
    const profile = this.profile() ?? (currentUser ? await this.authService.getProfile(currentUser.uid) : null);

    if (profile && !this.profile()) {
      this.profile.set(profile);
    }

    if (!name) {
      this.notificationService.warning('Escribe el nombre del area antes de guardar.');
      return;
    }

    const duplicate = this.areaOptions().find((area) =>
      area.name.localeCompare(name, 'es', { sensitivity: 'base' }) === 0 && area.id !== this.areaDraft.id,
    );

    if (duplicate) {
      this.notificationService.warning(`El area ${name} ya existe en el catalogo.`);
      return;
    }

    const isEditing = Boolean(this.areaDraft.id);
    this.savingArea.set(true);

    try {
      await this.configurationService.saveArea({
        id: this.areaDraft.id || undefined,
        name,
        createdBy: currentUser?.uid,
        customerId: profile?.customerId,
        customerUid: profile?.customerUid || profile?.customerId,
      });

      await this.loadAreas();
      this.resetAreaDraft();
      this.notificationService.success(isEditing ? 'Area actualizada correctamente.' : 'Area guardada correctamente.');
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo guardar el area.${detail}`);
    } finally {
      this.savingArea.set(false);
    }
  }

  protected async saveJobPositions() {
    if (this.saving()) {
      return;
    }

    const currentUser = this.user();
    const profile = this.profile() ?? (currentUser ? await this.authService.getProfile(currentUser.uid) : null);

    if (profile && !this.profile()) {
      this.profile.set(profile);
    }

    if (!currentUser || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer del administrador. Vuelve a iniciar sesion e intenta de nuevo.');
      return;
    }

    const draft = {
      ...this.jobPositionDraft,
      name: this.jobPositionDraft.name.trim(),
      areaId: this.jobPositionDraft.areaId.trim(),
      selectedArea: this.areaOptions().find((area) => area.id === this.jobPositionDraft.areaId),
    };

    if (!draft.name || !draft.selectedArea) {
      this.notificationService.warning('Agrega al menos un tipo de puesto y selecciona su area antes de guardar.');
      return;
    }

    this.saving.set(true);

    try {
      await this.configurationService.saveJobPosition({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        createdBy: currentUser.uid,
        name: draft.name,
        areaId: draft.selectedArea.id,
        areaName: draft.selectedArea.name,
        id: draft.id || undefined,
      });

      await this.loadJobPositions(profile.customerId);
      this.resetJobPositionDraft();
      this.currentPage.set(1);
      this.notificationService.success(draft.id ? 'Puesto actualizado correctamente.' : 'Puesto guardado correctamente.');
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron guardar los tipos de puesto.${detail}`);
    } finally {
      this.saving.set(false);
    }
  }

  protected jobPositionNameForArea(areaId: string): string {
    return this.jobPositionDraft.areaId === areaId ? this.jobPositionDraft.name : '';
  }

  protected updateJobPositionNameForArea(areaId: string, name: string) {
    const preserveId = this.jobPositionDraft.areaId === areaId ? this.jobPositionDraft.id : '';
    this.jobPositionDraft = {
      ...this.jobPositionDraft,
      id: preserveId,
      areaId,
      name,
    };
  }

  protected async saveJobPositionForArea(areaId: string) {
    this.jobPositionDraft = {
      ...this.jobPositionDraft,
      areaId,
    };
    await this.saveJobPositions();
  }

  protected async logout() {
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }

  protected paginatedJobPositions(): JobPosition[] {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.jobPositions().slice(start, start + this.pageSize);
  }

  protected sortedJobPositionsByArea(): JobPosition[] {
    return [...this.jobPositions()].sort((left, right) => {
      const areaComparison = left.areaName.localeCompare(right.areaName, 'es', { sensitivity: 'base' });

      if (areaComparison !== 0) {
        return areaComparison;
      }

      return left.name.localeCompare(right.name, 'es', { sensitivity: 'base' });
    });
  }

  protected totalPages(): number {
    return Math.max(1, Math.ceil(this.jobPositions().length / this.pageSize));
  }

  protected goToPreviousPage() {
    this.currentPage.update((page) => Math.max(1, page - 1));
  }

  protected goToNextPage() {
    this.currentPage.update((page) => Math.min(this.totalPages(), page + 1));
  }

  protected summarizeAreaPositions(areaId: string): string {
    const names = this.sortedJobPositionsByArea()
      .filter((position) => position.areaId === areaId)
      .map((position) => position.name);

    return names.length > 0 ? names.join(', ') : 'Sin puestos registrados';
  }

  protected openAreaForm() {
    this.showingAreaForm.set(true);
    this.areaDraft = {
      id: '',
      name: '',
    };
  }

  protected resetJobPositionDraft() {
    this.jobPositionDraft = {
      id: '',
      name: '',
      areaId: this.areaOptions()[0]?.id ?? '',
    };
  }

  private async loadConfiguration() {
    const currentUser = this.user();

    if (!currentUser) {
      this.loading.set(false);
      return;
    }

    const profile = await this.authService.getProfile(currentUser.uid);
    this.profile.set(profile);

    await this.loadAreas();

    if (profile?.customerId) {
      await this.loadJobPositions(profile.customerId);
    }

    this.loading.set(false);
  }

  private async loadJobPositions(customerId: string) {
    try {
      this.jobPositions.set(await this.configurationService.getJobPositions(customerId));
      this.ensureValidPage();
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar la configuracion de puestos.${detail}`);
    }
  }

  private async loadAreas() {
    try {
      const areas = await this.configurationService.getAreas();
      this.areaOptions.set(areas);
      this.ensureDraftAreas();
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar la coleccion area.${detail}`);
    }
  }

  private ensureDraftAreas() {
    const defaultAreaId = this.areaOptions()[0]?.id ?? '';

    if (!defaultAreaId) {
      return;
    }

    this.jobPositionDraft = {
      ...this.jobPositionDraft,
      areaId: this.jobPositionDraft.areaId || defaultAreaId,
    };
  }

  private ensureValidPage() {
    const totalPages = this.totalPages();
    this.currentPage.update((page) => Math.min(page, totalPages));
  }
}
