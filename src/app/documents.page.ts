import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';

interface DocumentSummary {
  title: string;
  value: string;
  detail: string;
  tone: 'teal' | 'gold' | 'coral';
}

interface PatientDocumentEntry {
  id: string;
  type: 'Receta' | 'Consentimiento' | 'Comprobante' | 'Archivo';
  title: string;
  date: string;
  uploadedBy: string;
  status: 'Vigente' | 'Pendiente de firma' | 'Archivado';
  note: string;
}

interface PatientDocumentLog {
  id: string;
  resident: string;
  room: string;
  family: string;
  lastUpdate: string;
  documents: PatientDocumentEntry[];
}

@Component({
  selector: 'app-documents-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './documents.page.html',
  styleUrl: './documents.page.css',
})
export class DocumentsPage {
  private readonly authService = inject(AuthService);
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

  protected readonly summaries: readonly DocumentSummary[] = [
    {
      title: 'Recetas activas',
      value: '18',
      detail: 'Indicaciones medicas vigentes con seguimiento por residente',
      tone: 'teal',
    },
    {
      title: 'Consentimientos',
      value: '9',
      detail: 'Documentos pendientes o recientemente firmados',
      tone: 'gold',
    },
    {
      title: 'Comprobantes',
      value: '14',
      detail: 'Pagos, cargos y respaldos financieros cargados al expediente',
      tone: 'coral',
    },
    {
      title: 'Archivos',
      value: '52',
      detail: 'Bitacora documental consolidada por residente',
      tone: 'teal',
    },
  ];

  protected readonly patientLogs = signal<PatientDocumentLog[]>([
    {
      id: 'doc-p-001',
      resident: 'Maria Elena Torres',
      room: 'Habitacion 08',
      family: 'Familia Torres',
      lastUpdate: '20 Abr 2026 · 08:40 AM',
      documents: [
        {
          id: 'd-001',
          type: 'Receta',
          title: 'Antihipertensivos de control diario',
          date: '20 Abr 2026',
          uploadedBy: 'Dr. Alonso Garza',
          status: 'Vigente',
          note: 'Se actualiza dosis matutina y observacion de presion.',
        },
        {
          id: 'd-002',
          type: 'Consentimiento',
          title: 'Autorizacion de valoracion cardiologica',
          date: '18 Abr 2026',
          uploadedBy: 'Coordinacion clinica',
          status: 'Pendiente de firma',
          note: 'Pendiente confirmacion digital por parte de la hija responsable.',
        },
        {
          id: 'd-003',
          type: 'Comprobante',
          title: 'Pago mensualidad abril',
          date: '19 Abr 2026',
          uploadedBy: 'Administracion',
          status: 'Archivado',
          note: 'Transferencia conciliada y asociada al estado de cuenta.',
        },
      ],
    },
    {
      id: 'doc-p-002',
      resident: 'Jose Manuel Rios',
      room: 'Habitacion 14',
      family: 'Familia Rios',
      lastUpdate: '20 Abr 2026 · 09:05 AM',
      documents: [
        {
          id: 'd-004',
          type: 'Receta',
          title: 'Plan de control glucemico',
          date: '20 Abr 2026',
          uploadedBy: 'Enf. Daniela Ruiz',
          status: 'Vigente',
          note: 'Se adjunta nueva indicacion de colacion y monitoreo.',
        },
        {
          id: 'd-005',
          type: 'Archivo',
          title: 'Reporte de incidencia de movilidad',
          date: '19 Abr 2026',
          uploadedBy: 'Supervision operativa',
          status: 'Archivado',
          note: 'Deslizamiento controlado sin lesion; queda en bitacora.',
        },
        {
          id: 'd-006',
          type: 'Comprobante',
          title: 'Convenio de pago parcial',
          date: '18 Abr 2026',
          uploadedBy: 'Administracion',
          status: 'Vigente',
          note: 'Convenio activo con fecha de revision a 7 dias.',
        },
      ],
    },
    {
      id: 'doc-p-003',
      resident: 'Rosa Amelia Navarro',
      room: 'Habitacion 03',
      family: 'Familia Navarro',
      lastUpdate: '20 Abr 2026 · 10:10 AM',
      documents: [
        {
          id: 'd-007',
          type: 'Consentimiento',
          title: 'Ingreso y valoracion inicial',
          date: '20 Abr 2026',
          uploadedBy: 'Coordinacion operativa',
          status: 'Vigente',
          note: 'Documentacion de ingreso validada por tutora principal.',
        },
        {
          id: 'd-008',
          type: 'Archivo',
          title: 'Estudio sociofamiliar',
          date: '20 Abr 2026',
          uploadedBy: 'Trabajo social',
          status: 'Archivado',
          note: 'Se integra como referencia para plan de acompanamiento.',
        },
      ],
    },
  ]);

  protected readonly selectedPatientId = signal('doc-p-001');

  protected readonly selectedPatient = computed<PatientDocumentLog | null>(() => {
    const logs = this.patientLogs();
    return logs.find((entry) => entry.id === this.selectedPatientId()) ?? logs[0] ?? null;
  });

  protected readonly recipeCount = computed(
    () => this.selectedPatient()?.documents.filter((item) => item.type === 'Receta').length ?? 0,
  );

  protected readonly consentCount = computed(
    () => this.selectedPatient()?.documents.filter((item) => item.type === 'Consentimiento').length ?? 0,
  );

  protected readonly receiptCount = computed(
    () => this.selectedPatient()?.documents.filter((item) => item.type === 'Comprobante').length ?? 0,
  );

  protected readonly archiveCount = computed(
    () => this.selectedPatient()?.documents.filter((item) => item.type === 'Archivo').length ?? 0,
  );

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);

  constructor() {
    void this.loadProfile();
  }

  protected selectPatient(id: string) {
    this.selectedPatientId.set(id);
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

    this.profile.set(await this.authService.getProfile(currentUser.uid));
    this.loading.set(false);
  }
}
