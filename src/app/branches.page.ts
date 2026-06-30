import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { NotificationService } from './notification.service';
import { BranchRoomRecord, BranchService, BranchStaffAssignmentRecord } from './services/branch.service';
import { AreaOption, ConfigurationService, JobPosition } from './services/configuration.service';
import { PersonalRecord, PersonalService } from './services/personal.service';
import { ResidentService } from './services/resident.service';

type BranchTab = 'Operacion' | 'Capacidad' | 'Alertas' | 'Alta de sucursal';
type BranchFormTab = 'Informacion' | 'Ubicacion' | 'Contacto' | 'Capacidad' | 'Costos' | 'Personal' | 'Documentos';
type BranchStatus = 'Activa' | 'Inactiva';
type SiteType = 'Residencia geriatrica' | 'Centro de dia' | 'Unidad especializada';
type BranchShift = 'Matutino' | 'Nocturno';

interface BranchSummary {
  title: string;
  value: string;
  detail: string;
  tone: 'teal' | 'gold' | 'coral';
}

interface BranchRoom {
  id: string;
  name: string;
  beds: number | null;
  hasWindows: boolean;
  floor: string;
  hasDresser: boolean;
  hasPrivateBathroom: boolean;
}

interface BranchAssignedStaff {
  id: string;
  areaId: string;
  areaName: string;
  jobTypeId: string;
  jobTypeName: string;
  shift: string;
  personId: string;
  personName: string;
  personPhone?: string;
}

interface BranchShiftConfig {
  shift: BranchShift;
  assignedAdmin: string;
  careCoordinator: string;
  financeResponsible: string;
  nurses: string[];
  kitchenStaff: string[];
  emergencyDoctors: string[];
  staffAreaId?: string;
  staffJobTypeId?: string;
  staffPersonId?: string;
  staffAssignments?: BranchAssignedStaff[];
}

interface BranchRecord {
  id: string;
  name: string;
  internalKey: string;
  siteType: SiteType;
  branchStatus: BranchStatus;
  openingDate: string;
  city: string;
  address: string;
  country: string;
  state: string;
  municipality: string;
  neighborhood: string;
  street: string;
  zipCode: string;
  references: string;
  mapLocation: string;
  mainPhone: string;
  branchEmail: string;
  branchResponsibleId: string;
  branchResponsible: string;
  responsibleAreaId: string;
  responsibleAreaName: string;
  responsibleJobTypeId: string;
  responsibleJobTypeName: string;
  responsibleShift: string;
  responsiblePosition: string;
  directMobile: string;
  rooms: BranchRoom[];
  roomCount: number;
  bedsPerRoom: number;
  isSingleResidentRoom: boolean;
  totalSpaces: number;
  occupiedSpaces: number;
  availableSpaces: number;
  careTypes: string[];
  assignedAdmin: string;
  careCoordinator: string;
  financeResponsible: string;
  shiftConfigs: BranchShiftConfig[];
  enablePaymentsModule: boolean;
  enableFamilyPortal: boolean;
  enableAdvancedAlerts: boolean;
  documents: BranchDocuments;
  costs: BranchCosts;
  occupancy: string;
  residents: string;
  staff: string;
  status: string;
  score: string;
}

interface BranchAlert {
  branch: string;
  title: string;
  detail: string;
  severity: 'Alta' | 'Media' | 'Baja';
  time: string;
}

interface BranchDocuments {
  license: string;
  permits: string;
  contractModel: string;
  internalAdminDocuments: string;
}

interface BranchCosts {
  sharedRoom: number | null;
  individualRoom: number | null;
  dailyDay: number | null;
  dailyNight: number | null;
  hourly: number | null;
  penalty: number | null;
}

interface CapacityResidentRecord {
  id: string;
  name: string;
  age?: number | null;
  branchId: string;
  roomId: string;
  roomName: string;
  status: string;
}

interface BranchCapacityRow {
  roomId: string;
  roomName: string;
  floor: string;
  capacity: number;
  occupied: number;
  available: number;
  residents: CapacityResidentRecord[];
}

interface SelectedCapacityRoomDetail {
  branchId: string;
  branchName: string;
  room: BranchCapacityRow;
}

interface BranchAdmission {
  name: string;
  internalKey: string;
  siteType: SiteType;
  branchStatus: BranchStatus;
  openingDate: string;
  country: string;
  state: string;
  municipality: string;
  city: string;
  neighborhood: string;
  street: string;
  zipCode: string;
  references: string;
  mapLocation: string;
  address: string;
  mainPhone: string;
  branchEmail: string;
  branchResponsibleId: string;
  branchResponsible: string;
  responsibleAreaId: string;
  responsibleAreaName: string;
  responsibleJobTypeId: string;
  responsibleJobTypeName: string;
  responsibleShift: string;
  responsiblePosition: string;
  directMobile: string;
  rooms: BranchRoom[];
  shiftConfigs: BranchShiftConfig[];
  enablePaymentsModule: boolean;
  enableFamilyPortal: boolean;
  enableAdvancedAlerts: boolean;
  documents: BranchDocuments;
  costs: BranchCosts;
}

@Component({
  selector: 'app-branches-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './branches.page.html',
  styleUrl: './branches.page.css',
})
export class BranchesPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly notificationService = inject(NotificationService);
  private readonly branchService = inject(BranchService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly personalService = inject(PersonalService);
  private readonly residentService = inject(ResidentService);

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

  protected readonly tabs: BranchTab[] = ['Operacion', 'Capacidad', 'Alertas', 'Alta de sucursal'];
  protected readonly selectedTab = signal<BranchTab>('Operacion');
  protected readonly branchFormTabs: BranchFormTab[] = [
    'Informacion',
    'Ubicacion',
    'Contacto',
    'Capacidad',
    'Costos',
    'Personal',
    'Documentos',
  ];
  protected readonly selectedBranchFormTab = signal<BranchFormTab>('Informacion');
  protected readonly siteTypeOptions: SiteType[] = ['Residencia geriatrica', 'Centro de dia', 'Unidad especializada'];
  protected readonly branchStatusOptions: BranchStatus[] = ['Activa', 'Inactiva'];
  protected readonly financeResponsibleOptions: readonly string[] = [
    'Carolina Medina',
    'Mariana Leal',
    'Luis Davila',
    'Paola Santos',
    'Administracion central',
  ];
  protected readonly emergencyDoctorOptions: readonly string[] = [
    'Dr. Alonso Garza',
    'Dra. Marcela Trevino',
    'Dr. Roberto Leal',
    'Dra. Irene Cantu',
    'Medico de guardia externo',
  ];

  protected readonly nurseOptions: readonly string[] = [
    'Carmen Rodriguez',
    'Dario Trevino',
    'Raul Leal',
    'Rodolfo Cantu',
    'Marisol Sanchez',
  ];

  protected readonly kitchenOptions: readonly string[] = [
    'Eduardo Rodriguez',
    'Roberto Trevino',
    'Daniel Leal',
    'Claudia Cantu',
    'Georgina Sanchez',
  ];
  protected readonly shiftOptions: readonly BranchShift[] = ['Matutino', 'Nocturno'];
  protected readonly responsibleShiftOptions: readonly string[] = ['Matutino', 'Vespertino', 'Nocturno'];
  protected branchDraft: BranchAdmission = this.createEmptyBranch();
  protected readonly selectedShiftConfig = signal<BranchShift>('Matutino');
  protected readonly responsibleStaffOptions = signal<PersonalRecord[]>([]);
  protected readonly staffAssignmentOptions = signal<Record<string, PersonalRecord[]>>({});
  protected readonly loadingResponsibleStaff = signal(false);

  protected readonly summaries = computed<readonly BranchSummary[]>(() => {
    const branches = this.branches();
    const averageOccupancy = branches.length
      ? Math.round(
          branches.reduce((total, branch) => {
            const occupancy = branch.totalSpaces ? (branch.occupiedSpaces / branch.totalSpaces) * 100 : 0;
            return total + occupancy;
          }, 0) / branches.length,
        )
      : 0;
    const aboveGoal = branches.filter((branch) => {
      const occupancy = branch.totalSpaces ? (branch.occupiedSpaces / branch.totalSpaces) * 100 : 0;
      return occupancy >= 90;
    }).length;
    const availableSpaces = branches.reduce((total, branch) => total + branch.availableSpaces, 0);

    return [
      {
        title: 'Listado de sedes',
        value: `${branches.length}`,
        detail: 'Unidades activas bajo el ecosistema Lema Care',
        tone: 'teal',
      },
      {
        title: 'Ocupacion promedio',
        value: `${averageOccupancy}%`,
        detail: 'Promedio corporativo de residentes entre sucursales',
        tone: 'gold',
      },
      {
        title: 'Espacios disponibles',
        value: `${availableSpaces}`,
        detail: 'Camas disponibles entre todas las sedes registradas',
        tone: 'coral',
      },
    ];
  });

  protected readonly branches = signal<BranchRecord[]>([
    {
      id: 'branch-001',
      name: 'Lema Care Monterrey Centro',
      internalKey: 'MTY-CTR-01',
      siteType: 'Residencia geriatrica',
      branchStatus: 'Activa',
      openingDate: '2021-03-10',
      city: 'Monterrey',
      address: 'Av. Padre Mier 1200, Centro, Monterrey',
      country: 'Mexico',
      state: 'Nuevo Leon',
      municipality: 'Monterrey',
      neighborhood: 'Centro',
      street: 'Av. Padre Mier 1200',
      zipCode: '64000',
      references: 'Cerca de zona medica centro',
      mapLocation: '',
      mainPhone: '81 1000 2200',
      branchEmail: 'centro@lemacare.mx',
      branchResponsibleId: '',
      branchResponsible: 'Fernanda Solis',
      responsibleAreaId: '',
      responsibleAreaName: '',
      responsibleJobTypeId: '',
      responsibleJobTypeName: '',
      responsibleShift: '',
      responsiblePosition: 'Directora de sede',
      directMobile: '81 2222 1001',
      rooms: this.createRooms('Habitacion', 30, 2),
      roomCount: 30,
      bedsPerRoom: 2,
      isSingleResidentRoom: false,
      totalSpaces: 60,
      occupiedSpaces: 57,
      availableSpaces: 3,
      careTypes: ['independiente', 'asistida', 'especializada'],
      assignedAdmin: 'Admin Centro',
      careCoordinator: 'Daniela Ruiz',
      financeResponsible: 'Carolina Medina',
      shiftConfigs: [
        {
          shift: 'Matutino',
          assignedAdmin: 'Fernanda Solis',
          careCoordinator: 'Daniela Ruiz',
          financeResponsible: 'Carolina Medina',
          nurses: ['Daniela Ruiz', 'Enfermero matutino 2', 'Enfermero matutino 3'],
          kitchenStaff: ['Cocina turno matutino 1', 'Cocina turno matutino 2'],
          emergencyDoctors: ['Dr. Alonso Garza'],
        },
        {
          shift: 'Nocturno',
          assignedAdmin: 'Carlos Meza',
          careCoordinator: 'Paulina Cruz',
          financeResponsible: 'Administracion central',
          nurses: ['Paulina Cruz'],
          kitchenStaff: ['Cocina turno nocturno 1'],
          emergencyDoctors: ['Dra. Marcela Trevino', 'Medico de guardia externo'],
        },
      ],
      enablePaymentsModule: true,
      enableFamilyPortal: true,
      enableAdvancedAlerts: true,
      documents: this.createCompleteDocuments(),
      costs: {
        sharedRoom: 1850,
        individualRoom: 2450,
        dailyDay: 950,
        dailyNight: 1100,
        hourly: 180,
        penalty: 350,
      },
      occupancy: '95%',
      residents: '57 residentes',
      staff: '18 en turno',
      status: 'Operacion estable',
      score: '97%',
    },
    {
      id: 'branch-002',
      name: 'Lema Care San Jeronimo',
      internalKey: 'MTY-SJ-01',
      siteType: 'Residencia geriatrica',
      branchStatus: 'Activa',
      openingDate: '2022-06-01',
      city: 'Monterrey',
      address: 'Av. San Jeronimo 880, Monterrey',
      country: 'Mexico',
      state: 'Nuevo Leon',
      municipality: 'Monterrey',
      neighborhood: 'San Jeronimo',
      street: 'Av. San Jeronimo 880',
      zipCode: '64640',
      references: 'Zona poniente',
      mapLocation: '',
      mainPhone: '81 1000 2300',
      branchEmail: 'sanjeronimo@lemacare.mx',
      branchResponsibleId: '',
      branchResponsible: 'Roberto Alanis',
      responsibleAreaId: '',
      responsibleAreaName: '',
      responsibleJobTypeId: '',
      responsibleJobTypeName: '',
      responsibleShift: '',
      responsiblePosition: 'Administrador de sede',
      directMobile: '81 2222 1002',
      rooms: this.createRooms('Habitacion', 28, 2),
      roomCount: 28,
      bedsPerRoom: 2,
      isSingleResidentRoom: false,
      totalSpaces: 56,
      occupiedSpaces: 49,
      availableSpaces: 7,
      careTypes: ['independiente', 'asistida'],
      assignedAdmin: 'Admin San Jeronimo',
      careCoordinator: 'Paulina Cruz',
      financeResponsible: 'Mariana Leal',
      shiftConfigs: [
        {
          shift: 'Matutino',
          assignedAdmin: 'Fernanda Solis',
          careCoordinator: 'Marta Salgado',
          financeResponsible: 'Mariana Leal',
          nurses: ['Daniela Ruiz', 'Enfermero matutino 2', 'Enfermero matutino 3'],
          kitchenStaff: ['Cocina turno matutino 1', 'Cocina turno matutino 2'],
          emergencyDoctors: ['Dr. Roberto Leal'],
        },
        {
          shift: 'Nocturno',
          assignedAdmin: 'Carlos Meza',
          careCoordinator: 'Paulina Cruz',
          financeResponsible: 'Administracion central',
          nurses: ['Paulina Cruz'],
          kitchenStaff: ['Cocina turno nocturno 1'],
          emergencyDoctors: ['Dra. Irene Cantu'],
        },
      ],
      enablePaymentsModule: true,
      enableFamilyPortal: true,
      enableAdvancedAlerts: true,
      documents: this.createCompleteDocuments(),
      costs: {
        sharedRoom: 1725,
        individualRoom: 2325,
        dailyDay: 900,
        dailyNight: 1050,
        hourly: 170,
        penalty: 300,
      },
      occupancy: '88%',
      residents: '49 residentes',
      staff: '16 en turno',
      status: 'Seguimiento operativo',
      score: '92%',
    },
    {
      id: 'branch-003',
      name: 'Lema Care Cumbres',
      internalKey: 'MTY-CMB-01',
      siteType: 'Residencia geriatrica',
      branchStatus: 'Activa',
      openingDate: '2023-01-15',
      city: 'Monterrey',
      address: 'Paseo de los Leones 2400, Cumbres',
      country: 'Mexico',
      state: 'Nuevo Leon',
      municipality: 'Monterrey',
      neighborhood: 'Cumbres',
      street: 'Paseo de los Leones 2400',
      zipCode: '64610',
      references: 'Frente a plaza comercial',
      mapLocation: '',
      mainPhone: '81 1000 2400',
      branchEmail: 'cumbres@lemacare.mx',
      branchResponsibleId: '',
      branchResponsible: 'Andrea Villarreal',
      responsibleAreaId: '',
      responsibleAreaName: '',
      responsibleJobTypeId: '',
      responsibleJobTypeName: '',
      responsibleShift: '',
      responsiblePosition: 'Directora de sede',
      directMobile: '81 2222 1003',
      rooms: this.createRooms('Habitacion', 29, 2),
      roomCount: 29,
      bedsPerRoom: 2,
      isSingleResidentRoom: false,
      totalSpaces: 58,
      occupiedSpaces: 53,
      availableSpaces: 5,
      careTypes: ['asistida', 'especializada'],
      assignedAdmin: 'Admin Cumbres',
      careCoordinator: 'Marta Salgado',
      financeResponsible: 'Luis Davila',
      shiftConfigs: [
        {
          shift: 'Matutino',
          assignedAdmin: 'Fernanda Solis',
          careCoordinator: 'Daniela Ruiz',
          financeResponsible: 'Luis Davila',
          nurses: ['Daniela Ruiz', 'Enfermero matutino 2', 'Enfermero matutino 3'],
          kitchenStaff: ['Cocina turno matutino 1', 'Cocina turno matutino 2'],
          emergencyDoctors: ['Dr. Alonso Garza'],
        },
        {
          shift: 'Nocturno',
          assignedAdmin: 'Carlos Meza',
          careCoordinator: 'Paulina Cruz',
          financeResponsible: 'Administracion central',
          nurses: ['Paulina Cruz'],
          kitchenStaff: ['Cocina turno nocturno 1'],
          emergencyDoctors: ['Medico de guardia externo'],
        },
      ],
      enablePaymentsModule: true,
      enableFamilyPortal: true,
      enableAdvancedAlerts: true,
      documents: this.createCompleteDocuments(),
      costs: {
        sharedRoom: 1900,
        individualRoom: 2550,
        dailyDay: 980,
        dailyNight: 1150,
        hourly: 190,
        penalty: 375,
      },
      occupancy: '92%',
      residents: '53 residentes',
      staff: '17 en turno',
      status: 'Operacion estable',
      score: '96%',
    },
    {
      id: 'branch-004',
      name: 'Lema Care Valle Oriente',
      internalKey: 'SP-VO-01',
      siteType: 'Unidad especializada',
      branchStatus: 'Activa',
      openingDate: '2023-09-20',
      city: 'San Pedro',
      address: 'Av. Lazaro Cardenas 3100, Valle Oriente',
      country: 'Mexico',
      state: 'Nuevo Leon',
      municipality: 'San Pedro Garza Garcia',
      neighborhood: 'Valle Oriente',
      street: 'Av. Lazaro Cardenas 3100',
      zipCode: '66269',
      references: 'Zona corporativa Valle Oriente',
      mapLocation: '',
      mainPhone: '81 1000 2500',
      branchEmail: 'valleoriente@lemacare.mx',
      branchResponsibleId: '',
      branchResponsible: 'Sofia Garza',
      responsibleAreaId: '',
      responsibleAreaName: '',
      responsibleJobTypeId: '',
      responsibleJobTypeName: '',
      responsibleShift: '',
      responsiblePosition: 'Administradora de sede',
      directMobile: '81 2222 1004',
      rooms: this.createRooms('Habitacion', 27, 2),
      roomCount: 27,
      bedsPerRoom: 2,
      isSingleResidentRoom: false,
      totalSpaces: 54,
      occupiedSpaces: 46,
      availableSpaces: 8,
      careTypes: ['asistida', 'especializada'],
      assignedAdmin: 'Admin Valle Oriente',
      careCoordinator: 'Carlos Meza',
      financeResponsible: 'Paola Santos',
      shiftConfigs: [
        {
          shift: 'Matutino',
          assignedAdmin: 'Fernanda Solis',
          careCoordinator: 'Daniela Ruiz',
          financeResponsible: 'Paola Santos',
          nurses: ['Daniela Ruiz', 'Enfermero matutino 2', 'Enfermero matutino 3', 'Enfermero matutino 4'],
          kitchenStaff: ['Cocina turno matutino 1', 'Cocina turno matutino 2'],
          emergencyDoctors: ['Dra. Marcela Trevino'],
        },
        {
          shift: 'Nocturno',
          assignedAdmin: 'Carlos Meza',
          careCoordinator: 'Paulina Cruz',
          financeResponsible: 'Administracion central',
          nurses: ['Paulina Cruz', 'Enfermero nocturno 2'],
          kitchenStaff: ['Cocina turno nocturno 1'],
          emergencyDoctors: ['Dr. Roberto Leal', 'Medico de guardia externo'],
        },
      ],
      enablePaymentsModule: true,
      enableFamilyPortal: true,
      enableAdvancedAlerts: true,
      documents: this.createCompleteDocuments(),
      costs: {
        sharedRoom: 2100,
        individualRoom: 2850,
        dailyDay: 1150,
        dailyNight: 1325,
        hourly: 220,
        penalty: 420,
      },
      occupancy: '84%',
      residents: '46 residentes',
      staff: '15 en turno',
      status: 'Ajuste de cobertura',
      score: '89%',
    },
  ]);

  protected readonly alerts: readonly BranchAlert[] = [
    {
      branch: 'Valle Oriente',
      title: 'Cobertura nocturna ajustada',
      detail: 'Se requiere refuerzo de 1 cuidador para mantener meta de supervision.',
      severity: 'Alta',
      time: 'Hace 20 min',
    },
    {
      branch: 'San Jeronimo',
      title: 'Rezago en registros del turno',
      detail: 'Faltan 4 capturas de rutina en residentes de seguimiento.',
      severity: 'Media',
      time: 'Hace 42 min',
    },
    {
      branch: 'Monterrey Centro',
      title: 'Alerta clinica controlada',
      detail: 'Evento de saturacion baja estabilizado y documentado.',
      severity: 'Baja',
      time: 'Hace 1 h',
    },
  ];

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadingBranches = signal(false);
  protected readonly loadingCapacityResidents = signal(false);
  protected readonly savingBranch = signal(false);
  protected readonly editingBranchId = signal<string | null>(null);
  protected readonly areaOptions = signal<AreaOption[]>([]);
  protected readonly jobTypeOptions = signal<JobPosition[]>([]);
  protected readonly capacityResidents = signal<CapacityResidentRecord[]>([]);
  protected readonly selectedCapacityRoomDetail = signal<SelectedCapacityRoomDetail | null>(null);
  protected readonly capacityRowsByBranch = computed<Record<string, BranchCapacityRow[]>>(() => {
    const residents = this.capacityResidents();

    return this.branches().reduce<Record<string, BranchCapacityRow[]>>((accumulator, branch) => {
      const rows = branch.rooms.map<BranchCapacityRow>((room) => {
        const assignedResidents = residents.filter((resident) => resident.branchId === branch.id && resident.roomId === room.id);
        const capacity = room.beds ?? 0;
        const occupied = assignedResidents.length;

        return {
          roomId: room.id,
          roomName: room.name,
          floor: room.floor || 'Planta baja',
          capacity,
          occupied,
          available: Math.max(capacity - occupied, 0),
          residents: assignedResidents,
        };
      });

      accumulator[branch.id] = rows;
      return accumulator;
    }, {});
  });

  constructor() {
    this.branches.set([]);
    void this.loadProfile();
  }

  protected selectTab(tab: BranchTab) {
    this.selectedTab.set(tab);
  }

  protected selectBranchFormTab(tab: BranchFormTab) {
    this.selectedBranchFormTab.set(tab);
  }

  protected selectShiftConfig(shift: BranchShift) {
    this.selectedShiftConfig.set(shift);
  }

  protected selectBranchResponsible(staffId: string) {
    const selectedStaff = this.responsibleStaffOptions().find((staff) => staff.id === staffId);

    if (!selectedStaff) {
      this.branchDraft.branchResponsibleId = '';
      this.branchDraft.branchResponsible = '';
      this.branchDraft.directMobile = '';
      return;
    }

    this.branchDraft.branchResponsibleId = selectedStaff.id;
    this.branchDraft.branchResponsible = selectedStaff.name;
    this.branchDraft.directMobile = selectedStaff.phone || '';
  }

  protected selectResponsibleArea(areaId: string) {
    const selectedArea = this.areaOptions().find((area) => area.id === areaId);

    this.branchDraft.responsibleAreaId = areaId;
    this.branchDraft.responsibleAreaName = selectedArea?.name ?? '';
    this.branchDraft.responsibleJobTypeId = '';
    this.branchDraft.responsibleJobTypeName = '';
    this.branchDraft.responsibleShift = '';
    this.branchDraft.responsiblePosition = '';
    this.branchDraft.branchResponsibleId = '';
    this.branchDraft.branchResponsible = '';
    this.branchDraft.directMobile = '';
    this.responsibleStaffOptions.set([]);
  }

  protected async selectResponsibleJobType(jobTypeId: string) {
    const selectedJobType = this.jobTypeOptions().find((jobType) => jobType.id === jobTypeId);

    this.branchDraft.responsibleJobTypeId = jobTypeId;
    this.branchDraft.responsibleJobTypeName = selectedJobType?.name ?? '';
    this.branchDraft.responsiblePosition = selectedJobType?.name ?? '';
    this.branchDraft.responsibleShift = '';
    this.branchDraft.branchResponsibleId = '';
    this.branchDraft.branchResponsible = '';
    this.branchDraft.directMobile = '';
    this.responsibleStaffOptions.set([]);
  }

  protected async selectResponsibleShift(shift: string) {
    this.branchDraft.responsibleShift = shift;
    this.branchDraft.branchResponsibleId = '';
    this.branchDraft.branchResponsible = '';
    this.branchDraft.directMobile = '';

    if (!this.branchDraft.responsibleJobTypeId || !shift) {
      this.responsibleStaffOptions.set([]);
      return;
    }

    await this.loadResponsibleStaff(this.branchDraft.responsibleJobTypeId);
  }

  protected getResponsibleJobTypes(): JobPosition[] {
    const areaId = this.branchDraft.responsibleAreaId;

    if (!areaId) {
      return [];
    }

    return this.jobTypeOptions().filter((jobType) => jobType.areaId === areaId);
  }

  protected selectStaffArea(config: BranchShiftConfig, areaId: string) {
    config.staffAreaId = areaId;
    config.staffJobTypeId = '';
    config.staffPersonId = '';
    this.setStaffAssignmentOptions(config.shift, []);
  }

  protected async selectStaffJobType(config: BranchShiftConfig, jobTypeId: string) {
    config.staffJobTypeId = jobTypeId;
    config.staffPersonId = '';
    this.setStaffAssignmentOptions(config.shift, []);

    if (!jobTypeId) {
      return;
    }

    await this.loadStaffAssignmentOptions(config);
  }

  protected getStaffJobTypes(config: BranchShiftConfig): JobPosition[] {
    if (!config.staffAreaId) {
      return [];
    }

    return this.jobTypeOptions().filter((jobType) => jobType.areaId === config.staffAreaId);
  }

  protected getStaffAssignmentOptions(config: BranchShiftConfig): PersonalRecord[] {
    return this.staffAssignmentOptions()[config.shift] ?? [];
  }

  protected addStaffAssignment(config: BranchShiftConfig) {
    const area = this.areaOptions().find((option) => option.id === config.staffAreaId);
    const jobType = this.jobTypeOptions().find((option) => option.id === config.staffJobTypeId);
    const person = this.getStaffAssignmentOptions(config).find((option) => option.id === config.staffPersonId);

    if (!area || !jobType || !person) {
      this.notificationService.warning('Selecciona area, puesto y persona antes de agregar personal.');
      return;
    }

    if ((config.staffAssignments ?? []).some((assignment) => assignment.personId === person.id)) {
      this.notificationService.warning('Este empleado ya esta asignado en el turno seleccionado.');
      return;
    }

    config.staffAssignments = [
      ...(config.staffAssignments ?? []),
      {
        id: `staff-${Date.now()}-${config.staffAssignments?.length ?? 0}`,
        areaId: area.id,
        areaName: area.name,
        jobTypeId: jobType.id,
        jobTypeName: jobType.name,
        shift: config.shift,
        personId: person.id,
        personName: person.name,
        personPhone: person.phone,
      },
    ];
    config.staffPersonId = '';
  }

  protected removeStaffAssignment(config: BranchShiftConfig, index: number) {
    config.staffAssignments = (config.staffAssignments ?? []).filter((_, assignmentIndex) => assignmentIndex !== index);
  }

  protected editBranch(branch: BranchRecord) {
    this.editingBranchId.set(branch.id);
    this.branchDraft = {
      name: branch.name,
      internalKey: branch.internalKey,
      siteType: branch.siteType,
      branchStatus: branch.branchStatus,
      openingDate: branch.openingDate === 'Fecha pendiente' ? '' : branch.openingDate,
      country: branch.country,
      state: branch.state,
      municipality: branch.municipality,
      city: branch.city,
      neighborhood: branch.neighborhood,
      street: branch.street,
      zipCode: branch.zipCode,
      references: branch.references,
      mapLocation: branch.mapLocation,
      address: branch.address,
      mainPhone: branch.mainPhone,
      branchEmail: branch.branchEmail,
      branchResponsibleId: branch.branchResponsibleId,
      branchResponsible: branch.branchResponsible,
      responsibleAreaId: branch.responsibleAreaId,
      responsibleAreaName: branch.responsibleAreaName,
      responsibleJobTypeId: branch.responsibleJobTypeId,
      responsibleJobTypeName: branch.responsibleJobTypeName,
      responsibleShift: branch.responsibleShift,
      responsiblePosition: branch.responsiblePosition,
      directMobile: branch.directMobile,
      rooms: branch.rooms.length ? branch.rooms.map((room) => ({ ...room })) : [this.createEmptyRoom(1)],
      shiftConfigs: this.normalizeShiftConfigs(branch.shiftConfigs),
      enablePaymentsModule: branch.enablePaymentsModule,
      enableFamilyPortal: branch.enableFamilyPortal,
      enableAdvancedAlerts: branch.enableAdvancedAlerts,
      documents: { ...branch.documents },
      costs: { ...branch.costs },
    };
    this.selectedBranchFormTab.set('Informacion');
    this.selectedTab.set('Alta de sucursal');
    void this.loadResponsibleStaffForDraft();
    this.notificationService.info(`Editando sucursal: ${branch.name}`);
  }

  protected async saveBranch() {
    if (!this.branchDraft.name.trim()) {
      this.notificationService.warning('Completa al menos el nombre de la sucursal para guardar el alta inicial.');
      return;
    }

    if (this.savingBranch()) {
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

    this.savingBranch.set(true);

    const totalSpaces = this.calculateTotalSpaces(this.branchDraft);
    const occupiedSpaces = 0;
    const availableSpaces = Math.max(totalSpaces - occupiedSpaces, 0);
    const occupancy = totalSpaces ? Math.round((occupiedSpaces / totalSpaces) * 100) : 0;
    const newBranch: BranchRecord = {
      id: this.editingBranchId() ?? '',
      name: this.branchDraft.name.trim(),
      internalKey: this.getDraftInternalKey(),
      siteType: this.branchDraft.siteType,
      branchStatus: this.branchDraft.branchStatus,
      openingDate: this.branchDraft.openingDate || 'Fecha pendiente',
      city: this.branchDraft.city.trim() || this.branchDraft.municipality.trim() || 'Ciudad no definida',
      address: this.buildAddress(),
      country: this.branchDraft.country.trim(),
      state: this.branchDraft.state.trim(),
      municipality: this.branchDraft.municipality.trim(),
      neighborhood: this.branchDraft.neighborhood.trim(),
      street: this.branchDraft.street.trim(),
      zipCode: this.branchDraft.zipCode.trim(),
      references: this.branchDraft.references.trim(),
      mapLocation: this.branchDraft.mapLocation.trim(),
      mainPhone: this.branchDraft.mainPhone.trim(),
      branchEmail: this.branchDraft.branchEmail.trim(),
      branchResponsibleId: this.branchDraft.branchResponsibleId,
      branchResponsible: this.branchDraft.branchResponsible.trim(),
      responsibleAreaId: this.branchDraft.responsibleAreaId,
      responsibleAreaName: this.branchDraft.responsibleAreaName,
      responsibleJobTypeId: this.branchDraft.responsibleJobTypeId,
      responsibleJobTypeName: this.branchDraft.responsibleJobTypeName,
      responsibleShift: this.branchDraft.responsibleShift,
      responsiblePosition: this.branchDraft.responsiblePosition.trim(),
      directMobile: this.branchDraft.directMobile.trim(),
      rooms: this.branchDraft.rooms.map((room) => ({
        ...room,
        beds: room.beds ?? 1,
      })),
      roomCount: this.branchDraft.rooms.length,
      bedsPerRoom: this.getAverageBedsPerRoom(this.branchDraft.rooms),
      isSingleResidentRoom: this.branchDraft.rooms.every((room) => (room.beds ?? 0) === 1),
      totalSpaces,
      occupiedSpaces,
      availableSpaces,
      careTypes: ['Por definir'],
      assignedAdmin: this.branchDraft.shiftConfigs[0]?.assignedAdmin.trim() ?? '',
      careCoordinator: this.branchDraft.shiftConfigs[0]?.careCoordinator.trim() ?? '',
      financeResponsible: this.branchDraft.shiftConfigs[0]?.financeResponsible.trim() ?? '',
      shiftConfigs: this.branchDraft.shiftConfigs.map((config) => ({ ...config })),
      enablePaymentsModule: true,
      enableFamilyPortal: true,
      enableAdvancedAlerts: true,
      documents: { ...this.branchDraft.documents },
      costs: { ...this.branchDraft.costs },
      occupancy: `${occupancy}%`,
      residents: `${occupiedSpaces} residentes`,
      staff: '0 en turno',
      status: availableSpaces > 0 ? 'Operacion con espacios disponibles' : 'Capacidad completa',
      score: 'Pendiente',
    };

    try {
      const editingBranchId = this.editingBranchId();
      let savedBranch: BranchRecord;
      const { rooms: draftRooms, ...branchToSave } = newBranch;
      branchToSave.shiftConfigs = branchToSave.shiftConfigs.map((config) => ({
        ...config,
        staffAssignments: [],
        staffPersonId: '',
      }));

      if (editingBranchId) {
        savedBranch = { ...newBranch, id: editingBranchId };
        await this.branchService.updateBranch({
          branchId: editingBranchId,
          updatedBy: currentUser.uid,
          branch: branchToSave,
        });
      } else {
        const branchId = await this.branchService.createBranch({
          customerId: profile.customerId,
          customerUid: profile.customerUid || profile.customerId,
          customerName: profile.customerName || 'Customer sin nombre',
          createdBy: currentUser.uid,
          branch: branchToSave,
        });
        savedBranch = { ...newBranch, id: branchId };
      }

      const savedRooms = await this.branchService.saveBranchRooms({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        branchId: savedBranch.id,
        branchName: savedBranch.name,
        updatedBy: currentUser.uid,
        rooms: draftRooms,
      });
      const savedAssignments = await this.branchService.saveBranchStaffAssignments({
        customerId: profile.customerId,
        customerUid: profile.customerUid || profile.customerId,
        branchId: savedBranch.id,
        branchName: savedBranch.name,
        updatedBy: currentUser.uid,
        assignments: this.getDraftStaffAssignments(),
      });
      savedBranch = { ...savedBranch, rooms: this.mapRoomRecords(savedRooms) };
      savedBranch.shiftConfigs = this.mergeSavedStaffAssignments(savedBranch.shiftConfigs, savedAssignments);

      if (editingBranchId) {
        this.branches.update((branches) => branches.map((branch) => (branch.id === editingBranchId ? savedBranch : branch)));
      } else {
        this.branches.update((branches) => [savedBranch, ...branches]);
      }

      this.branchDraft = this.createEmptyBranch();
      this.editingBranchId.set(null);
      this.selectedShiftConfig.set('Matutino');
      this.selectedTab.set('Operacion');
      this.notificationService.success(
        editingBranchId
          ? `La sucursal ${savedBranch.name} se actualizó en Firebase.`
          : `La sucursal ${savedBranch.name} se guardó en Firebase y quedó lista para operar.`,
      );
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo guardar la sucursal en Firebase.${detail}`);
    } finally {
      this.savingBranch.set(false);
    }
  }

  protected getDraftTotalSpaces(): number {
    return this.calculateTotalSpaces(this.branchDraft);
  }

  protected getDraftAvailableSpaces(): number {
    return this.getDraftTotalSpaces();
  }

  protected getDraftInternalKey(): string {
    return this.generateInternalKey(this.branchDraft);
  }

  protected getCapacityResidentNames(residents: CapacityResidentRecord[]): string {
    return residents.length ? residents.map((resident) => resident.name).join(', ') : 'Sin residentes asignados';
  }

  protected openCapacityRoomDetail(branch: BranchRecord, room: BranchCapacityRow) {
    this.selectedCapacityRoomDetail.set({
      branchId: branch.id,
      branchName: branch.name,
      room,
    });
  }

  protected closeCapacityRoomDetail() {
    this.selectedCapacityRoomDetail.set(null);
  }

  protected addRoom() {
    const nextNumber = this.branchDraft.rooms.length + 1;
    this.branchDraft.rooms.push(this.createEmptyRoom(nextNumber));
  }

  protected removeRoom(index: number) {
    if (this.branchDraft.rooms.length === 1) {
      this.branchDraft.rooms = [this.createEmptyRoom(1)];
      return;
    }

    this.branchDraft.rooms.splice(index, 1);
  }

  protected addEmergencyDoctor(config: BranchShiftConfig) {
    config.emergencyDoctors.push('');
  }

  protected removeEmergencyDoctor(config: BranchShiftConfig, index: number) {
    if (config.emergencyDoctors.length === 1) {
      config.emergencyDoctors = [''];
      return;
    }

    config.emergencyDoctors.splice(index, 1);
  }

  protected addKitchenStaff(config: BranchShiftConfig) {
    config.kitchenStaff.push('');
  }

  protected removeKitchenStaff(config: BranchShiftConfig, index: number) {
    if (config.kitchenStaff.length === 1) {
      config.kitchenStaff = [''];
      return;
    }

    config.kitchenStaff.splice(index, 1);
  }

  protected addNurse(config: BranchShiftConfig) {
    config.nurses.push('');
  }

  protected removeNurse(config: BranchShiftConfig, index: number) {
    if (config.nurses.length === 1) {
      config.nurses = [''];
      return;
    }

    config.nurses.splice(index, 1);
  }

  protected uploadBranchDocument(documentKey: keyof BranchDocuments, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.branchDraft.documents[documentKey] = file.name;
    this.notificationService.info(`Documento cargado: ${file.name}`);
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
      await this.loadConfigurationCatalogs(profile.customerId);
      await this.loadBranches(profile.customerId);
      await this.loadCapacityResidents(profile.customerId);
    }

    this.loading.set(false);
  }

  private async loadBranches(customerId: string) {
    this.loadingBranches.set(true);

    try {
      const branches = await this.branchService.getBranches<Partial<BranchRecord> & { id?: string }>(customerId);
      const normalizedBranches = await Promise.all(
        branches.map(async (branch) => {
          const [rooms, assignments] = branch.id
            ? await Promise.all([
                this.branchService.getRoomsByBranch(branch.id),
                this.branchService.getStaffAssignmentsByBranch(branch.id),
              ])
            : [[], []];
          const normalizedBranch = this.normalizeBranchRecord({
            ...branch,
            rooms: rooms.length ? this.mapRoomRecords(rooms) : branch.rooms,
          });

          return {
            ...normalizedBranch,
            shiftConfigs: this.mergeSavedStaffAssignments(normalizedBranch.shiftConfigs, assignments),
          };
        }),
      );

      this.branches.set(normalizedBranches);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar el listado de sedes desde Firebase.${detail}`);
    } finally {
      this.loadingBranches.set(false);
    }
  }

  private async loadCapacityResidents(customerId: string) {
    this.loadingCapacityResidents.set(true);

    try {
      const residents = await this.residentService.getResidents<Record<string, unknown> & { id: string }>(customerId);
      const normalizedResidents = residents
        .map((resident) => {
          const personalData = (resident['personalData'] as Record<string, unknown> | undefined) ?? {};
          const operationalConfig = (resident['operationalConfig'] as Record<string, unknown> | undefined) ?? {};
          const branchId = this.readString(resident['branchId']) || this.readString(operationalConfig['branchId']);
          const roomId = this.readString(resident['roomId']) || this.readString(operationalConfig['roomId']);
          const roomName = this.readString(resident['room']) || this.readString(operationalConfig['roomName']);

          return {
            id: String(resident.id),
            name: this.readString(resident['name']) || this.readString(personalData['fullName']) || 'Residente sin nombre',
            age: typeof resident['age'] === 'number' ? resident['age'] : typeof personalData['age'] === 'number' ? personalData['age'] : null,
            branchId,
            roomId,
            roomName: roomName || 'Habitacion pendiente',
            status: this.readString(resident['tab']) || this.readString(operationalConfig['residentStatusTab']) || 'Pendiente',
          } satisfies CapacityResidentRecord;
        })
        .filter((resident) => Boolean(resident.branchId && resident.roomId));

      this.capacityResidents.set(normalizedResidents);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar la capacidad por habitaciones.${detail}`);
    } finally {
      this.loadingCapacityResidents.set(false);
    }
  }

  private async loadResponsibleStaff(jobTypeId: string) {
    const customerId = this.profile()?.customerId;

    if (!customerId) {
      this.responsibleStaffOptions.set([]);
      return;
    }

    this.loadingResponsibleStaff.set(true);

    try {
      const staff = await this.personalService.getPersonalByJobType(customerId, jobTypeId);
      const selectedShift = this.branchDraft.responsibleShift;
      this.responsibleStaffOptions.set(
        selectedShift
          ? staff.filter((person) => (person.shiftName || person.shift) === selectedShift)
          : [],
      );
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar el personal para este puesto.${detail}`);
    } finally {
      this.loadingResponsibleStaff.set(false);
    }
  }

  private async loadResponsibleStaffForDraft() {
    if (!this.branchDraft.responsibleJobTypeId) {
      this.responsibleStaffOptions.set([]);
      return;
    }

    await this.loadResponsibleStaff(this.branchDraft.responsibleJobTypeId);
  }

  private async loadStaffAssignmentOptions(config: BranchShiftConfig) {
    const customerId = this.profile()?.customerId;

    if (!customerId || !config.staffJobTypeId) {
      this.setStaffAssignmentOptions(config.shift, []);
      return;
    }

    try {
      const staff = await this.personalService.getPersonalByJobType(customerId, config.staffJobTypeId);
      this.setStaffAssignmentOptions(
        config.shift,
        staff.filter((person) => (person.shiftName || person.shift) === config.shift),
      );
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudo cargar personal para asignar a la sucursal.${detail}`);
    }
  }

  private setStaffAssignmentOptions(shift: BranchShift, options: PersonalRecord[]) {
    this.staffAssignmentOptions.update((currentOptions) => ({
      ...currentOptions,
      [shift]: options,
    }));
  }

  private async loadConfigurationCatalogs(customerId: string) {
    try {
      const [areas, jobTypes] = await Promise.all([
        this.configurationService.getAreas(),
        this.configurationService.getJobPositions(customerId),
      ]);

      this.areaOptions.set(areas);
      this.jobTypeOptions.set(jobTypes);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      this.notificationService.error(`No se pudieron cargar areas y puestos desde configuracion.${detail}`);
    }
  }

  private normalizeBranchRecord(branch: Partial<BranchRecord> & { id?: string }): BranchRecord {
    const rooms = Array.isArray(branch.rooms)
      ? branch.rooms.map((room, index) => ({
          id: room.id || `room-${branch.id ?? 'firebase'}-${index + 1}`,
          name: room.name || `Habitacion ${String(index + 1).padStart(2, '0')}`,
          beds: room.beds ?? 1,
          hasWindows: room.hasWindows ?? false,
          floor: room.floor || 'Planta baja',
          hasDresser: room.hasDresser ?? false,
          hasPrivateBathroom: room.hasPrivateBathroom ?? false,
        }))
      : [];
    const totalSpaces = branch.totalSpaces ?? rooms.reduce((total, room) => total + Math.max(room.beds ?? 0, 0), 0);
    const occupiedSpaces = branch.occupiedSpaces ?? 0;
    const availableSpaces = branch.availableSpaces ?? Math.max(totalSpaces - occupiedSpaces, 0);
    const occupancy = branch.occupancy ?? `${totalSpaces ? Math.round((occupiedSpaces / totalSpaces) * 100) : 0}%`;

    return {
      id: branch.id || `branch-${Date.now()}`,
      name: branch.name || 'Sucursal sin nombre',
      internalKey: branch.internalKey || 'SIN-CLAVE',
      siteType: branch.siteType || 'Residencia geriatrica',
      branchStatus: branch.branchStatus || 'Activa',
      openingDate: branch.openingDate || 'Fecha pendiente',
      city: branch.city || branch.municipality || 'Ciudad no definida',
      address: branch.address || 'Direccion no definida',
      country: branch.country || 'Mexico',
      state: branch.state || '',
      municipality: branch.municipality || '',
      neighborhood: branch.neighborhood || '',
      street: branch.street || '',
      zipCode: branch.zipCode || '',
      references: branch.references || '',
      mapLocation: branch.mapLocation || '',
      mainPhone: branch.mainPhone || '',
      branchEmail: branch.branchEmail || '',
      branchResponsibleId: branch.branchResponsibleId || '',
      branchResponsible: branch.branchResponsible || '',
      responsibleAreaId: branch.responsibleAreaId || '',
      responsibleAreaName: branch.responsibleAreaName || '',
      responsibleJobTypeId: branch.responsibleJobTypeId || '',
      responsibleJobTypeName: branch.responsibleJobTypeName || '',
      responsibleShift: branch.responsibleShift || '',
      responsiblePosition: branch.responsiblePosition || '',
      directMobile: branch.directMobile || '',
      rooms,
      roomCount: branch.roomCount ?? rooms.length,
      bedsPerRoom: branch.bedsPerRoom ?? this.getAverageBedsPerRoom(rooms),
      isSingleResidentRoom: branch.isSingleResidentRoom ?? rooms.every((room) => (room.beds ?? 0) === 1),
      totalSpaces,
      occupiedSpaces,
      availableSpaces,
      careTypes: branch.careTypes?.length ? branch.careTypes : ['Por definir'],
      assignedAdmin: branch.assignedAdmin || '',
      careCoordinator: branch.careCoordinator || '',
      financeResponsible: branch.financeResponsible || '',
      shiftConfigs: this.normalizeShiftConfigs(branch.shiftConfigs),
      enablePaymentsModule: branch.enablePaymentsModule ?? true,
      enableFamilyPortal: branch.enableFamilyPortal ?? true,
      enableAdvancedAlerts: branch.enableAdvancedAlerts ?? true,
      documents: {
        license: branch.documents?.license || '',
        permits: branch.documents?.permits || '',
        contractModel: branch.documents?.contractModel || '',
        internalAdminDocuments: branch.documents?.internalAdminDocuments || '',
      },
      costs: {
        sharedRoom: this.toNullableNumber(branch.costs?.sharedRoom),
        individualRoom: this.toNullableNumber(branch.costs?.individualRoom),
        dailyDay: this.toNullableNumber(branch.costs?.dailyDay),
        dailyNight: this.toNullableNumber(branch.costs?.dailyNight),
        hourly: this.toNullableNumber(branch.costs?.hourly),
        penalty: this.toNullableNumber(branch.costs?.penalty),
      },
      occupancy,
      residents: branch.residents || `${occupiedSpaces} residentes`,
      staff: branch.staff || '0 en turno',
      status: branch.status || (availableSpaces > 0 ? 'Operacion con espacios disponibles' : 'Capacidad completa'),
      score: branch.score || 'Pendiente',
    };
  }

  private mapRoomRecords(rooms: BranchRoomRecord[]): BranchRoom[] {
    return rooms.map((room) => ({
      id: room.id,
      name: room.name,
      beds: room.capacity ?? room.beds ?? 1,
      hasWindows: room.hasWindows ?? false,
      floor: room.floor || 'Planta baja',
      hasDresser: room.hasDresser ?? false,
      hasPrivateBathroom: room.hasPrivateBathroom ?? false,
    }));
  }

  private getDraftStaffAssignments(): BranchAssignedStaff[] {
    return this.branchDraft.shiftConfigs.flatMap((config) =>
      (config.staffAssignments ?? []).map((assignment) => ({
        ...assignment,
        shift: config.shift,
      })),
    );
  }

  private mergeSavedStaffAssignments(
    shiftConfigs: BranchShiftConfig[],
    assignments: BranchStaffAssignmentRecord[],
  ): BranchShiftConfig[] {
    return shiftConfigs.map((config) => ({
      ...config,
      staffAssignments: assignments
        .filter((assignment) => assignment.shift === config.shift)
        .map((assignment) => ({
          id: assignment.id,
          areaId: assignment.areaId,
          areaName: assignment.areaName,
          jobTypeId: assignment.jobTypeId,
          jobTypeName: assignment.jobTypeName,
          shift: assignment.shift,
          personId: assignment.personId,
          personName: assignment.personName,
          personPhone: assignment.personPhone,
        })),
    }));
  }

  private createEmptyBranch(): BranchAdmission {
    return {
      name: '',
      internalKey: '',
      siteType: 'Residencia geriatrica',
      branchStatus: 'Activa',
      openingDate: '',
      country: 'Mexico',
      state: '',
      municipality: '',
      city: '',
      neighborhood: '',
      street: '',
      zipCode: '',
      references: '',
      mapLocation: '',
      address: '',
      mainPhone: '',
      branchEmail: '',
      branchResponsibleId: '',
      branchResponsible: '',
      responsibleAreaId: '',
      responsibleAreaName: '',
      responsibleJobTypeId: '',
      responsibleJobTypeName: '',
      responsibleShift: '',
      responsiblePosition: '',
      directMobile: '',
      rooms: [this.createEmptyRoom(1)],
      shiftConfigs: this.createDefaultShiftConfigs(),
      enablePaymentsModule: true,
      enableFamilyPortal: true,
      enableAdvancedAlerts: true,
      documents: {
        license: '',
        permits: '',
        contractModel: '',
        internalAdminDocuments: '',
      },
      costs: {
        sharedRoom: null,
        individualRoom: null,
        dailyDay: null,
        dailyNight: null,
        hourly: null,
        penalty: null,
      },
    };
  }

  private calculateTotalSpaces(branch: BranchAdmission): number {
    return branch.rooms.reduce((total, room) => total + Math.max(room.beds ?? 0, 0), 0);
  }

  private generateInternalKey(branch: BranchAdmission): string {
    const citySource = branch.municipality || branch.city || branch.state || 'SED';
    const zoneSource = branch.neighborhood || branch.name || branch.siteType;
    const cityCode = this.toKeySegment(citySource, 3);
    const zoneCode = this.toKeySegment(zoneSource, 3);
    const baseKey = `${cityCode}-${zoneCode}`;
    const existingMatches = this.branches().filter((item) => item.internalKey.startsWith(baseKey)).length;

    return `${baseKey}-${String(existingMatches + 1).padStart(2, '0')}`;
  }

  private toKeySegment(value: string, length: number): string {
    const normalized = value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .toUpperCase();
    const words = normalized.split(/\s+/).filter(Boolean);
    const compact = words.length > 1 ? words.map((word) => word[0]).join('') : normalized.replace(/\s/g, '');

    return (compact || 'SED').slice(0, length).padEnd(length, 'X');
  }

  private readString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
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

  private buildAddress(): string {
    const parts = [
      this.branchDraft.street,
      this.branchDraft.neighborhood,
      this.branchDraft.municipality || this.branchDraft.city,
      this.branchDraft.state,
      this.branchDraft.country,
      this.branchDraft.zipCode,
    ]
      .map((part) => part.trim())
      .filter(Boolean);

    return parts.join(', ') || this.branchDraft.address.trim();
  }

  private createCompleteDocuments(): BranchDocuments {
    return {
      license: 'licencia-operativa.pdf',
      permits: 'permisos-sanitarios.pdf',
      contractModel: 'contrato-modelo.pdf',
      internalAdminDocuments: 'documentos-administrativos.pdf',
    };
  }

  private createDefaultShiftConfigs(): BranchShiftConfig[] {
    return this.shiftOptions.map((shift) => ({
      shift,
      assignedAdmin: '',
      careCoordinator: '',
      financeResponsible: '',
      nurses: [''],
      kitchenStaff: [''],
      emergencyDoctors: [''],
      staffAreaId: '',
      staffJobTypeId: '',
      staffPersonId: '',
      staffAssignments: [],
    }));
  }

  private normalizeShiftConfigs(configs?: BranchShiftConfig[]): BranchShiftConfig[] {
    const source = Array.isArray(configs) ? configs : [];

    return this.createDefaultShiftConfigs().map((defaultConfig) => {
      const savedConfig = source.find((config) => config.shift === defaultConfig.shift);

      if (!savedConfig) {
        return defaultConfig;
      }

      return {
        ...defaultConfig,
        ...savedConfig,
        nurses: savedConfig.nurses?.length ? savedConfig.nurses : [''],
        kitchenStaff: savedConfig.kitchenStaff?.length ? savedConfig.kitchenStaff : [''],
        emergencyDoctors: savedConfig.emergencyDoctors?.length ? savedConfig.emergencyDoctors : [''],
        staffAreaId: savedConfig.staffAreaId ?? '',
        staffJobTypeId: savedConfig.staffJobTypeId ?? '',
        staffPersonId: savedConfig.staffPersonId ?? '',
        staffAssignments: savedConfig.staffAssignments ?? [],
      };
    });
  }

  private createEmptyRoom(index: number): BranchRoom {
    return {
      id: `room-${Date.now()}-${index}`,
      name: `Habitacion ${String(index).padStart(2, '0')}`,
      beds: 1,
      hasWindows: false,
      floor: 'Planta baja',
      hasDresser: false,
      hasPrivateBathroom: false,
    };
  }

  private createRooms(prefix: string, count: number, beds: number): BranchRoom[] {
    return Array.from({ length: count }, (_, index) => ({
      id: `${prefix.toLowerCase()}-${index + 1}`,
      name: `${prefix} ${String(index + 1).padStart(2, '0')}`,
      beds,
      hasWindows: false,
      floor: 'Planta baja',
      hasDresser: false,
      hasPrivateBathroom: false,
    }));
  }

  private getAverageBedsPerRoom(rooms: BranchRoom[]): number {
    if (rooms.length === 0) {
      return 0;
    }

    return Math.round(this.calculateTotalSpaces({ ...this.branchDraft, rooms }) / rooms.length);
  }
}
