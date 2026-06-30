import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';

type ReportTab = 'Reportes' | 'Indicadores';

interface ReportSummary {
  title: string;
  value: string;
  detail: string;
  tone: 'teal' | 'gold' | 'coral';
}

interface BranchMetric {
  branch: string;
  occupancy: string;
  medication: string;
  routines: string;
  incidents: string;
}

interface CaregiverMetric {
  name: string;
  role: string;
  score: string;
  note: string;
  trend: 'up' | 'steady' | 'watch';
}

interface IndicatorCard {
  title: string;
  value: string;
  detail: string;
  progress: number;
}

@Component({
  selector: 'app-reports-page',
  imports: [CommonModule, RouterLink],
  templateUrl: './reports.page.html',
  styleUrl: './reports.page.css',
})
export class ReportsPage {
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

  protected readonly tabs: ReportTab[] = ['Reportes', 'Indicadores'];
  protected readonly selectedTab = signal<ReportTab>('Reportes');

  protected readonly summaries: readonly ReportSummary[] = [
    {
      title: 'Cumplimiento de medicacion',
      value: '96%',
      detail: 'Adherencia consolidada del dia entre matutino, vespertino y nocturno',
      tone: 'teal',
    },
    {
      title: 'Cumplimiento de rutinas',
      value: '93%',
      detail: 'Higiene, movilidad, descanso y alimentacion documentados a tiempo',
      tone: 'gold',
    },
    {
      title: 'Incidencias registradas',
      value: '11',
      detail: 'Eventos operativos y asistenciales con trazabilidad del turno',
      tone: 'coral',
    },
    {
      title: 'Metricas por sucursal',
      value: '4',
      detail: 'Comparativo entre unidades con foco en desempeño y ocupacion',
      tone: 'teal',
    },
  ];

  protected readonly branchMetrics: readonly BranchMetric[] = [
    {
      branch: 'Lema Care Monterrey Centro',
      occupancy: '95%',
      medication: '97%',
      routines: '94%',
      incidents: '2 abiertas',
    },
    {
      branch: 'Lema Care San Jeronimo',
      occupancy: '88%',
      medication: '95%',
      routines: '91%',
      incidents: '3 abiertas',
    },
    {
      branch: 'Lema Care Cumbres',
      occupancy: '92%',
      medication: '98%',
      routines: '96%',
      incidents: '1 abierta',
    },
    {
      branch: 'Lema Care Valle Oriente',
      occupancy: '84%',
      medication: '93%',
      routines: '90%',
      incidents: '5 abiertas',
    },
  ];

  protected readonly caregiverMetrics: readonly CaregiverMetric[] = [
    {
      name: 'Daniela Ruiz',
      role: 'Jefa de turno matutino',
      score: '98%',
      note: 'Mayor adherencia clinica y cierres oportunos de seguimiento.',
      trend: 'up',
    },
    {
      name: 'Marta Salgado',
      role: 'Cuidadora senior',
      score: '95%',
      note: 'Excelente cumplimiento de rutinas y trato familiar consistente.',
      trend: 'steady',
    },
    {
      name: 'Paulina Cruz',
      role: 'Enfermera clinica',
      score: '89%',
      note: 'Buen control de incidencias con oportunidad en tiempos de captura.',
      trend: 'watch',
    },
  ];

  protected readonly indicators: readonly IndicatorCard[] = [
    {
      title: 'Adherencia global de medicacion',
      value: '96%',
      detail: 'Meta institucional 95%',
      progress: 96,
    },
    {
      title: 'Rutinas completadas por residente',
      value: '93%',
      detail: 'Meta institucional 92%',
      progress: 93,
    },
    {
      title: 'Desempeño promedio por cuidador',
      value: '94%',
      detail: 'Promedio entre cuidado directo, captura y seguimiento',
      progress: 94,
    },
    {
      title: 'Resolucion de incidencias',
      value: '82%',
      detail: 'Incidencias cerradas dentro de la ventana operativa',
      progress: 82,
    },
  ];

  protected readonly topNarrative = computed(() =>
    this.selectedTab() === 'Reportes'
      ? 'Aquí vendes el valor real del sistema con resultados claros de medicacion, rutinas, incidencias y desempeño.'
      : 'Vista institucional para seguir indicadores clave, comparar sucursales y medir ejecucion operativa.',
  );

  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);

  constructor() {
    void this.loadProfile();
  }

  protected selectTab(tab: ReportTab) {
    this.selectedTab.set(tab);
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
