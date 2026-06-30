import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { NotificationService } from './notification.service';
import { BranchService } from './services/branch.service';
import { AreaOption, ConfigurationService, JobPosition } from './services/configuration.service';
import { PersonalRecord, PersonalService, ShiftTimeRecord } from './services/personal.service';

type StaffTab = 'Activos' | 'Turnos' | 'Evaluacion' | 'Agregar Personal';

interface StaffSummary {
  title: string;
  value: string;
  detail: string;
  tone: 'teal' | 'gold' | 'coral';
}

interface StaffTableRow {
  id: string;
  name: string;
  area: string;
  role: string;
  shift: string;
  branch: string;
  status: string;
}

interface ShiftItem {
  id: string;
  name: string;
  time: string;
  branchName: string;
  lead: string;
}

interface BranchOption {
  id: string;
  name: string;
}

interface EvaluationItem {
  name: string;
  role: string;
  score: string;
  highlight: string;
  residents: string;
  trend: 'up' | 'steady' | 'watch';
}

@Component({
  selector: 'app-personal-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './personal.page.html',
  styleUrl: './personal.page.css',
})
export class PersonalPage {
  protected readonly pageSize = 5;
  protected readonly allBranchesValue = inject(BranchContextService).allBranchesValue;
  protected readonly allAreasValue = 'all';
  protected readonly allShiftsValue = 'all';
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly notificationService = inject(NotificationService);
  private readonly personalService = inject(PersonalService);
  private readonly branchService = inject(BranchService);
  private readonly branchContextService = inject(BranchContextService);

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

  protected readonly tabs: StaffTab[] = ['Activos', 'Turnos', 'Agregar Personal'];
  protected readonly selectedTab = signal<StaffTab>('Activos');
  protected readonly areaOptions = signal<AreaOption[]>([]);
  protected readonly branchOptions = signal<BranchOption[]>([]);
  protected readonly jobTypeOptions = signal<JobPosition[]>([]);
  protected readonly loadingJobTypes = signal(false);
  protected readonly savingStaff = signal(false);
  protected readonly savingShift = signal(false);
  protected readonly savingAssignment = signal(false);
  protected readonly currentPage = signal(1);
  protected readonly editingStaffId = signal<string | null>(null);
  protected readonly assigningStaffId = signal<string | null>(null);
  protected readonly selectedBranchFilter = this.branchContextService.selectedBranchId;
  protected readonly selectedAreaFilter = signal(this.allAreasValue);
  protected readonly selectedShiftFilter = signal(this.allShiftsValue);
  protected readonly shiftRecords = signal<ShiftTimeRecord[]>([]);
  protected assignBranchId = '';
  protected staffDraft = {
    name: '',
    phone: '',
    email: '',
    areaId: '',
    jobTypeId: '',
    branchId: '',
    shiftTimeId: '',
  };
  protected shiftDraft = {
    name: '',
    startTime: '',
    endTime: '',
    branchId: '',
    responsibleId: '',
  };

  protected readonly staffRecords = signal<PersonalRecord[]>([]);
  protected readonly availableAreaFilters = computed(() =>
    Array.from(
      new Map(
        this.staffRecords()
          .filter((member) => member.areaId && member.areaName)
          .map((member) => [member.areaId, member.areaName]),
      ).entries(),
    )
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
  );
  protected readonly availableShiftFilters = computed(() =>
    Array.from(
      new Set(
        this.staffRecords()
          .map((member) => member.shiftName || member.shiftRangeLabel || member.shift || '')
          .filter((shift) => Boolean(shift)),
      ),
    ).sort((a, b) => a.localeCompare(b, 'es')),
  );
  protected readonly filteredStaffRecords = computed(() => {
    const branchId = this.selectedBranchFilter();
    const areaId = this.selectedAreaFilter();
    const shiftLabel = this.selectedShiftFilter();

    return this.staffRecords().filter((member) => {
      const matchesBranch = branchId === this.allBranchesValue || member.branchId === branchId;
      const matchesArea = areaId === this.allAreasValue || member.areaId === areaId;
      const memberShift = member.shiftName || member.shiftRangeLabel || member.shift || '';
      const matchesShift = shiftLabel === this.allShiftsValue || memberShift === shiftLabel;

      return matchesBranch && matchesArea && matchesShift;
    });
  });
  protected readonly nursingRecords = computed(() =>
    this.filteredStaffRecords().filter((member) => {
      const area = member.areaName?.toLowerCase() ?? '';
      const role = member.jobTypeName?.toLowerCase() ?? '';
      return area.includes('enfer') || role.includes('enfer');
    }),
  );
  protected readonly operationalRecords = computed(() =>
    this.filteredStaffRecords().filter((member) => {
      const area = member.areaName?.toLowerCase() ?? '';
      const role = member.jobTypeName?.toLowerCase() ?? '';
      const isDoctor = area.includes('medic') || role.includes('medic') || role.includes('doctor');
      const isNursing = area.includes('enfer') || role.includes('enfer');
      const isOperationalArea =
        area.includes('admin') ||
        area.includes('oper') ||
        area.includes('cocin') ||
        role.includes('admin') ||
        role.includes('oper') ||
        role.includes('cocin');

      return isOperationalArea && !isDoctor && !isNursing;
    }),
  );
  protected readonly medicalRecords = computed(() =>
    this.filteredStaffRecords().filter((member) => {
      const area = member.areaName?.toLowerCase() ?? '';
      return area === 'doctores' || area.includes('doctores');
    }),
  );
  protected readonly summaries = computed<readonly StaffSummary[]>(() => [
    {
      title: 'Total de personal',
      value: String(this.filteredStaffRecords().length),
      detail: 'Total de empleados',
      tone: 'teal',
    },
    {
      title: 'Enfermeria en turno',
      value: String(this.nursingRecords().length),
      detail: this.getNursingShiftSummary(),
      tone: 'gold',
    },
    {
      title: 'Roles operativos',
      value: String(this.operationalRecords().length),
      detail: this.getOperationalRoleSummary(),
      tone: 'teal',
    },
    {
      title: 'Medicos',
      value: String(this.medicalRecords().length),
      detail: this.getMedicalRoleSummary(),
      tone: 'coral',
    },
  ]);
  protected readonly shifts = computed<ShiftItem[]>(() =>
    this.shiftRecords()
      .filter((shift) => this.selectedBranchFilter() === this.allBranchesValue || shift.branchId === this.selectedBranchFilter())
      .map((shift) => ({
        id: shift.id,
        name: shift.name,
        time: shift.rangeLabel || `${shift.startTime} - ${shift.endTime}`,
        branchName: shift.branchName || 'Sede no definida',
        lead: shift.responsibleName || 'Responsable pendiente',
      })),
  );

  protected readonly evaluations: readonly EvaluationItem[] = [
    {
      name: 'Daniela Ruiz',
      role: 'Jefa de turno matutino',
      score: '98%',
      highlight: 'Excelente control de medicacion y entrega de turno.',
      residents: '12 residentes de cuidado clinico directo',
      trend: 'up',
    },
    {
      name: 'Marta Salgado',
      role: 'Cuidadora senior',
      score: '95%',
      highlight: 'Alta adherencia en rutinas y trato familiar positivo.',
      residents: '8 residentes asignados',
      trend: 'steady',
    },
    {
      name: 'Paulina Cruz',
      role: 'Enfermera clinica',
      score: '89%',
      highlight: 'Buen cierre de incidencias, con oportunidad en tiempos de captura.',
      residents: '7 residentes con seguimiento',
      trend: 'watch',
    },
  ];

  protected readonly activeAssignments = computed<StaffTableRow[]>(() =>
    this.filteredStaffRecords().map((member) => ({
      id: member.id,
      name: member.name || 'Sin nombre',
      area: member.areaName || 'Area pendiente',
      role: member.jobTypeName || 'Puesto pendiente',
      shift: member.shiftName || member.shiftRangeLabel || member.shift || 'Sin turno',
      branch: member.branchName || 'Sin sede asignada',
      status: member.active === false ? 'Inactivo' : 'Activo',
    })),
  );

  protected changeBranchFilter(branchId: string) {
    this.branchContextService.setSelectedBranch(branchId || this.allBranchesValue);
    this.currentPage.set(1);
  }

  protected changeAreaFilter(areaId: string) {
    this.selectedAreaFilter.set(areaId || this.allAreasValue);
    this.currentPage.set(1);
  }

  protected changeShiftFilter(shiftLabel: string) {
    this.selectedShiftFilter.set(shiftLabel || this.allShiftsValue);
    this.currentPage.set(1);
  }

  protected getSelectedBranchFilterName(): string {
    if (this.selectedBranchFilter() === this.allBranchesValue) {
      return 'Todas las sedes';
    }

    return this.branchOptions().find((branch) => branch.id === this.selectedBranchFilter())?.name ?? 'Sede no definida';
  }

  protected getSelectedAreaFilterName(): string {
    if (this.selectedAreaFilter() === this.allAreasValue) {
      return 'Todas las areas';
    }

    return this.availableAreaFilters().find((area) => area.id === this.selectedAreaFilter())?.name ?? 'Area no definida';
  }

  protected getSelectedShiftFilterName(): string {
    if (this.selectedShiftFilter() === this.allShiftsValue) {
      return 'Todos los turnos';
    }

    return this.selectedShiftFilter();
  }

  protected paginatedActiveAssignments(): StaffTableRow[] {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.activeAssignments().slice(start, start + this.pageSize);
  }

  protected totalPages(): number {
    return Math.max(1, Math.ceil(this.activeAssignments().length / this.pageSize));
  }

  protected goToPreviousPage() {
    this.currentPage.update((page) => Math.max(1, page - 1));
  }

  protected goToNextPage() {
    this.currentPage.update((page) => Math.min(this.totalPages(), page + 1));
  }

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);

  constructor() {
    void this.loadProfile();
  }

  protected selectTab(tab: StaffTab) {
    this.selectedTab.set(tab);
  }

  protected async selectStaffArea(areaId: string) {
    this.staffDraft.areaId = areaId;
    this.staffDraft.jobTypeId = '';
    this.jobTypeOptions.set([]);

    const customerId = this.profile()?.customerId;

    if (!areaId || !customerId) {
      return;
    }

    await this.loadJobTypesByArea(customerId, areaId);
  }

  protected getStaffJobTypes(): JobPosition[] {
    return this.jobTypeOptions();
  }

  protected getSelectedAreaName(): string {
    return this.areaOptions().find((area) => area.id === this.staffDraft.areaId)?.name ?? 'Area pendiente';
  }

  protected getSelectedJobTypeName(): string {
    return this.jobTypeOptions().find((jobType) => jobType.id === this.staffDraft.jobTypeId)?.name ?? 'Puesto pendiente';
  }

  protected getSelectedStaffShiftLabel(): string {
    const shift = this.shiftRecords().find((item) => item.id === this.staffDraft.shiftTimeId);
    return shift?.name || shift?.rangeLabel || 'Turno pendiente';
  }

  protected getSelectedStaffBranchName(): string {
    return this.branchOptions().find((branch) => branch.id === this.staffDraft.branchId)?.name ?? 'Sede pendiente';
  }

  protected getSelectedShiftBranchName(): string {
    return this.branchOptions().find((branch) => branch.id === this.shiftDraft.branchId)?.name ?? 'Sede pendiente';
  }

  protected getSelectedShiftResponsibleName(): string {
    return this.staffRecords().find((staff) => staff.id === this.shiftDraft.responsibleId)?.name ?? 'Responsable pendiente';
  }

  protected getNursingShiftSummary(): string {
    const nursingByShift = new Map<string, number>();

    this.nursingRecords().forEach((member) => {
      const shiftLabel = member.shiftName || member.shiftRangeLabel || member.shift || 'Sin turno';
      nursingByShift.set(shiftLabel, (nursingByShift.get(shiftLabel) ?? 0) + 1);
    });

    if (nursingByShift.size === 0) {
      return 'Sin enfermeros activos';
    }

    return Array.from(nursingByShift.entries())
      .map(([shift, total]) => `${shift}: ${total}`)
      .join(' · ');
  }

  protected getOperationalRoleSummary(): string {
    const roles = new Map<string, number>();

    this.operationalRecords().forEach((member) => {
      const roleName = member.jobTypeName || 'Puesto pendiente';
      roles.set(roleName, (roles.get(roleName) ?? 0) + 1);
    });

    if (roles.size === 0) {
      return 'Sin personal operativo activo';
    }

    return Array.from(roles.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([role, total]) => `${role}: ${total}`)
      .join(' · ');
  }

  protected getMedicalRoleSummary(): string {
    const roles = new Map<string, number>();

    this.medicalRecords().forEach((member) => {
      const roleName = member.jobTypeName || 'Puesto pendiente';
      roles.set(roleName, (roles.get(roleName) ?? 0) + 1);
    });

    if (roles.size === 0) {
      return 'Sin medicos activos';
    }

    return Array.from(roles.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([role, total]) => `${role}: ${total}`)
      .join(' · ');
  }

  protected openAssignModal(staffId: string) {
    const staff = this.staffRecords().find((item) => item.id === staffId);

    if (!staff) {
      this.notificationService.warning('No se encontro el personal seleccionado.');
      return;
    }

    this.assigningStaffId.set(staffId);
    this.assignBranchId = staff.branchId || '';
  }

  protected closeAssignModal() {
    this.assigningStaffId.set(null);
    this.assignBranchId = '';
  }

  protected getAssigningStaff(): PersonalRecord | undefined {
    return this.staffRecords().find((item) => item.id === this.assigningStaffId());
  }

  protected getAssigningStaffShiftLabel(): string {
    const staff = this.getAssigningStaff();
    return staff?.shiftName || staff?.shiftRangeLabel || staff?.shift || 'Turno pendiente';
  }

  protected async confirmAssignStaffToBranch() {
    if (this.savingAssignment()) {
      return;
    }

    const currentUser = this.user();
    const profile = this.profile();
    const staff = this.getAssigningStaff();
    const branch = this.branchOptions().find((item) => item.id === this.assignBranchId);

    if (!currentUser || !profile?.customerId || !staff) {
      this.notificationService.error('No se pudo identificar el personal o el customer para asignar la sede.');
      return;
    }

    if (!branch) {
      this.notificationService.warning('Selecciona una sede para asignar al personal.');
      return;
    }

    this.savingAssignment.set(true);

    try {
      await this.personalService.assignStaffToBranch({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        updatedBy: currentUser.uid,
        staffId: staff.id,
        branchId: branch.id,
        branchName: branch.name,
        areaId: staff.areaId,
        areaName: staff.areaName,
        jobTypeId: staff.jobTypeId,
        jobTypeName: staff.jobTypeName,
        shiftLabel: staff.shiftName || staff.shiftRangeLabel || staff.shift || '',
        personName: staff.name,
        personPhone: staff.phone,
      });

      await this.loadStaff(profile.customerId);
      this.closeAssignModal();
      this.notificationService.success('Personal asignado correctamente a la sucursal.');
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo asignar el personal a la sucursal.${detail}`);
    } finally {
      this.savingAssignment.set(false);
    }
  }

  protected async deactivateStaff(staffId: string) {
    const currentUser = this.user();
    const profile = this.profile();
    const staff = this.staffRecords().find((item) => item.id === staffId);

    if (!currentUser || !profile?.customerId || !staff) {
      this.notificationService.error('No se pudo identificar el personal para cambiarlo a inactivo.');
      return;
    }

    try {
      await this.personalService.deactivatePersonal(profile.customerId, staffId, currentUser.uid);
      await this.loadStaff(profile.customerId);
      this.ensureValidPage();
      this.notificationService.success(`${staff.name} ahora esta marcado como inactivo.`);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo actualizar el estatus del personal.${detail}`);
    }
  }

  protected async editStaff(staffId: string) {
    const staff = this.staffRecords().find((item) => item.id === staffId);
    const customerId = this.profile()?.customerId;

    if (!staff || !customerId) {
      this.notificationService.warning('No se pudo cargar el personal seleccionado para editar.');
      return;
    }

    this.editingStaffId.set(staff.id);
    this.selectedTab.set('Agregar Personal');
    this.staffDraft = {
      name: staff.name || '',
      phone: staff.phone || '',
      email: staff.email || '',
      areaId: staff.areaId || '',
      jobTypeId: '',
      branchId: staff.branchId || '',
      shiftTimeId: staff.idstafftime || '',
    };

    if (staff.areaId) {
      await this.loadJobTypesByArea(customerId, staff.areaId);
      this.staffDraft.jobTypeId = staff.jobTypeId || '';
    }

    this.notificationService.info(`Editando personal: ${staff.name}`);
  }

  protected cancelStaffEdit() {
    this.editingStaffId.set(null);
    this.staffDraft = this.createEmptyStaffDraft();
  }

  protected async saveStaff() {
    if (this.savingStaff()) {
      return;
    }

    const currentUser = this.user();
    const profile = this.profile();
    const selectedArea = this.areaOptions().find((area) => area.id === this.staffDraft.areaId);
    const selectedJobType = this.jobTypeOptions().find((jobType) => jobType.id === this.staffDraft.jobTypeId);
    const selectedBranch = this.branchOptions().find((branch) => branch.id === this.staffDraft.branchId);
    const selectedShift = this.shiftRecords().find((shift) => shift.id === this.staffDraft.shiftTimeId);

    if (!currentUser || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer del administrador. Vuelve a iniciar sesion e intenta de nuevo.');
      return;
    }

    if (!this.staffDraft.name.trim() || !selectedArea || !selectedJobType || !selectedShift) {
      this.notificationService.warning('Completa nombre, area, puesto y horario para guardar el personal.');
      return;
    }

    this.savingStaff.set(true);

    try {
      await this.personalService.savePersonal({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        createdBy: currentUser.uid,
        name: this.staffDraft.name.trim(),
        phone: this.staffDraft.phone.trim(),
        email: this.staffDraft.email.trim(),
        areaId: selectedArea.id,
        areaName: selectedArea.name,
        jobTypeId: selectedJobType.id,
        jobTypeName: selectedJobType.name,
        shiftTimeId: selectedShift.id,
        shiftName: selectedShift.name,
        shiftRangeLabel: selectedShift.rangeLabel,
        branchId: selectedBranch?.id,
        branchName: selectedBranch?.name,
        id: this.editingStaffId() ?? undefined,
      });

      const editedStaff = this.editingStaffId();
      this.staffDraft = this.createEmptyStaffDraft();
      this.editingStaffId.set(null);
      this.currentPage.set(1);
      await this.loadStaff(profile.customerId);
      this.notificationService.success(editedStaff ? 'Personal actualizado correctamente en Firebase.' : 'Personal guardado correctamente en Firebase.');
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo guardar el personal en Firebase.${detail}`);
    } finally {
      this.savingStaff.set(false);
    }
  }

  protected async saveShift() {
    if (this.savingShift()) {
      return;
    }

    const currentUser = this.user();
    const profile = this.profile();
    const selectedBranch = this.branchOptions().find((branch) => branch.id === this.shiftDraft.branchId);
    const selectedResponsible = this.staffRecords().find((staff) => staff.id === this.shiftDraft.responsibleId);

    if (!currentUser || !profile?.customerId) {
      this.notificationService.error('No se pudo identificar el customer del administrador. Vuelve a iniciar sesion e intenta de nuevo.');
      return;
    }

    if (!this.shiftDraft.name.trim() || !this.shiftDraft.startTime || !this.shiftDraft.endTime || !selectedBranch || !selectedResponsible) {
      this.notificationService.warning('Completa nombre, rango horario, sede y responsable para guardar el turno.');
      return;
    }

    this.savingShift.set(true);

    try {
      await this.personalService.saveShiftTime({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        createdBy: currentUser.uid,
        name: this.shiftDraft.name.trim(),
        startTime: this.shiftDraft.startTime,
        endTime: this.shiftDraft.endTime,
        branchId: selectedBranch.id,
        branchName: selectedBranch.name,
        responsibleId: selectedResponsible.id,
        responsibleName: selectedResponsible.name,
      });

      this.shiftDraft = this.createEmptyShiftDraft();
      await this.loadShiftTimes(profile.customerId);
      this.notificationService.success('Turno guardado correctamente en Firebase.');
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo guardar el turno en Firebase.${detail}`);
    } finally {
      this.savingShift.set(false);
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
        this.loadAreas(profile.customerId),
        this.loadStaff(profile.customerId),
        this.loadBranches(profile.customerId),
        this.loadShiftTimes(profile.customerId),
      ]);
    }

    this.loading.set(false);
  }

  private async loadStaff(customerId: string) {
    try {
      const staff = await this.personalService.getPersonal(customerId);
      this.staffRecords.set(staff);
      this.ensureValidPage();
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar el personal registrado.${detail}`);
    }
  }

  private async loadBranches(customerId: string) {
    try {
      const branches = await this.branchService.getBranches<BranchOption>(customerId);
      this.branchOptions.set(branches.map((branch) => ({ id: branch.id, name: branch.name })));
      this.staffDraft = {
        ...this.staffDraft,
        branchId: this.staffDraft.branchId || this.branchOptions()[0]?.id || '',
      };
      this.shiftDraft = this.createEmptyShiftDraft();
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar las sedes.${detail}`);
    }
  }

  private async loadShiftTimes(customerId: string) {
    try {
      this.shiftRecords.set(await this.personalService.getShiftTimes(customerId));
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar los turnos guardados.${detail}`);
    }
  }

  private async loadAreas(customerId: string) {
    try {
      const areas = await this.configurationService.getAreas();

      this.areaOptions.set(areas);
      this.staffDraft = this.createEmptyStaffDraft();

      if (this.staffDraft.areaId) {
        await this.loadJobTypesByArea(customerId, this.staffDraft.areaId);
      }
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar areas.${detail}`);
    }
  }

  private async loadJobTypesByArea(customerId: string, areaId: string) {
    this.loadingJobTypes.set(true);

    try {
      const jobTypes = await this.configurationService.getJobPositionsByArea(customerId, areaId);
      this.jobTypeOptions.set(jobTypes);
      this.staffDraft.jobTypeId = jobTypes[0]?.id ?? '';
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar puestos para el area seleccionada.${detail}`);
    } finally {
      this.loadingJobTypes.set(false);
    }
  }

  private createEmptyStaffDraft() {
    const firstAreaId = this.areaOptions()[0]?.id ?? '';

    return {
      name: '',
      phone: '',
      email: '',
      areaId: firstAreaId,
      jobTypeId: '',
      branchId: this.branchOptions()[0]?.id ?? '',
      shiftTimeId: this.shiftRecords()[0]?.id ?? '',
    };
  }

  private createEmptyShiftDraft() {
    return {
      name: '',
      startTime: '',
      endTime: '',
      branchId: this.branchOptions()[0]?.id ?? '',
      responsibleId: this.staffRecords()[0]?.id ?? '',
    };
  }

  private ensureValidPage() {
    const totalPages = this.totalPages();
    this.currentPage.update((page) => Math.min(page, totalPages));
  }
}
