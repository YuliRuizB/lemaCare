import { Routes } from '@angular/router';
import { AlertsPage } from './alerts.page';
import { BranchesPage } from './branches.page';
import { verifiedAuthGuard } from './auth.guard';
import { AuthPortalPage } from './auth-portal.page';
import { CareOperationsPage } from './care-operations.page';
import { CalendarPage } from './calendar.page';
import { ConfigurationPage } from './configuration.page';
import { DocumentsPage } from './documents.page';
import { FamiliesPage } from './families.page';
import { FinancePage } from './finance.page';
import { HomePage } from './home.page';
import { PersonalPage } from './personal.page';
import { PaymentsPage } from './payments.page';
import { ReportsPage } from './reports.page';
import { ResidentsPage } from './residents.page';
import { VisitsPage } from './visits.page';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    component: AuthPortalPage,
    data: { mode: 'login' },
  },
  {
    path: 'register',
    component: AuthPortalPage,
    data: { mode: 'register' },
  },
  {
    path: 'home',
    component: HomePage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'visitas',
    component: VisitsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'residentes',
    component: ResidentsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'cuidado-operacion',
    component: CareOperationsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'alertas',
    component: AlertsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'personal',
    component: PersonalPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'reportes',
    component: ReportsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'finanzas',
    component: FinancePage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'pagos',
    component: PaymentsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'familias',
    component: FamiliesPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'documentos',
    component: DocumentsPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'calendario',
    component: CalendarPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'sucursales',
    component: BranchesPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: 'configuracion',
    component: ConfigurationPage,
    canActivate: [verifiedAuthGuard],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
