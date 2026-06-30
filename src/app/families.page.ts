import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { addDoc, collection, getDocs, query, Timestamp, where } from 'firebase/firestore';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { db } from './firebase';
import { ResidentTutor } from './interfaces/residents';
import { BranchService } from './services/branch.service';
import { EmailService } from './services/email.service';
import { ResidentService } from './services/resident.service';

interface MailHistoryItem {
  id: string;
  to: string;
  subject: string;
  html: string;
  status: 'pending' | 'sent' | 'error';
  sentAt: Date | null;
  error?: string;
  expanded: boolean;
  resending: boolean;
}

type FamilyTab = 'Contactos' | 'Accesos';

interface FamilyBranchOption {
  id: string;
  name: string;
}

interface FamilyContactSlot {
  hasData: boolean;
  name: string;
  relation: string;
  phone: string;
  email: string;
  permissions: { viewInformation: boolean; receiveAlerts: boolean; pay: boolean };
  preferredContactMethod: { phone: boolean; email: boolean; sms: boolean };
  hasAccess: boolean;
  accessStatus: 'sin_acceso' | 'pin_generado' | 'activo' | 'suspendido';
  accessPin: string;
}

interface FamilyRow {
  residentId: string;
  residentName: string;
  branchId: string;
  branchName: string;
  tutor: FamilyContactSlot;
  emergency: FamilyContactSlot;
}

interface EditDraft {
  residentId: string;
  residentName: string;
  branchId: string;
  branchName: string;
  tutor: ResidentTutor;
  emergency: ResidentTutor;
}

@Component({
  selector: 'app-families-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './families.page.html',
  styleUrl: './families.page.css',
})
export class FamiliesPage {
  private readonly authService = inject(AuthService);
  private readonly branchService = inject(BranchService);
  private readonly residentService = inject(ResidentService);
  private readonly emailService = inject(EmailService);
  private readonly branchContextService = inject(BranchContextService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);

  protected sendingPinEmailKey = signal<string | null>(null);
  protected pinEmailSentKey = signal<string | null>(null);
  protected sendingDirectMailKey = signal<string | null>(null);
  protected directMailSentKey = signal<string | null>(null);

  protected mailModal = signal<{
    toEmail: string;
    contactName: string;
    residentName: string;
    branchName: string;
    row: FamilyRow;
    slot: 'tutor' | 'emergency';
  } | null>(null);
  protected mailDraft = { subject: '', body: '' };

  protected historyModal = signal<{ contactName: string; email: string } | null>(null);
  protected historyItems = signal<MailHistoryItem[]>([]);
  protected historyLoading = signal(false);

  protected readonly allBranchesValue = this.branchContextService.allBranchesValue;
  protected readonly selectedBranchId = this.branchContextService.selectedBranchId;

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

  protected readonly tabs: FamilyTab[] = ['Contactos', 'Accesos'];
  protected readonly selectedTab = signal<FamilyTab>('Contactos');
  protected readonly branchOptions = signal<FamilyBranchOption[]>([]);
  protected readonly rows = signal<FamilyRow[]>([]);
  protected readonly user = this.authService.user;
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly searchQuery = signal('');
  protected readonly savingAccessKey = signal<string | null>(null);
  protected readonly showEditModal = signal(false);
  protected readonly savingEdit = signal(false);
  protected editDraft: EditDraft | null = null;

  private readonly pageSize = 5;
  protected readonly currentPage = signal(1);

  protected readonly filteredRows = computed(() => {
    const branchId = this.selectedBranchId();
    const query = this.searchQuery().trim().toLowerCase();

    return this.rows().filter((r) => {
      const matchesBranch = branchId === this.allBranchesValue || r.branchId === branchId;
      if (!matchesBranch) return false;
      if (!query) return true;

      return (
        r.residentName.toLowerCase().includes(query) ||
        r.tutor.name.toLowerCase().includes(query) ||
        r.emergency.name.toLowerCase().includes(query)
      );
    });
  });

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredRows().length / this.pageSize))
  );

  protected readonly pagedRows = computed(() => {
    const page = Math.min(this.currentPage(), this.totalPages());
    const start = (page - 1) * this.pageSize;
    return this.filteredRows().slice(start, start + this.pageSize);
  });

  protected goToPage(p: number) {
    this.currentPage.set(Math.max(1, Math.min(p, this.totalPages())));
  }

  protected readonly summaries = computed(() => {
    const list = this.filteredRows();
    const withPerms = list.filter(
      (r) =>
        r.tutor.permissions.viewInformation ||
        r.tutor.permissions.receiveAlerts ||
        r.tutor.permissions.pay ||
        r.emergency.permissions.viewInformation ||
        r.emergency.permissions.receiveAlerts ||
        r.emergency.permissions.pay,
    );
    const withAccess = list.filter((r) => r.tutor.hasAccess || r.emergency.hasAccess);

    return [
      { title: 'Residentes con contacto', value: String(list.length), detail: 'Con tutor o contacto de emergencia registrado' },
      { title: 'Con permisos activos', value: String(withPerms.length), detail: 'Al menos un permiso habilitado' },
      { title: 'Acceso a plataforma', value: String(withAccess.length), detail: 'PIN generado para app movil' },
    ];
  });

  constructor() {
    void this.loadData();
  }

  protected selectTab(tab: FamilyTab) {
    this.selectedTab.set(tab);
  }

  protected changeBranch(branchId: string) {
    this.branchContextService.setSelectedBranch(branchId || this.allBranchesValue);
    this.currentPage.set(1);
  }

  protected onSearch(q: string) {
    this.searchQuery.set(q);
    this.currentPage.set(1);
  }

  protected openEditModal(row: FamilyRow) {
    this.editDraft = {
      residentId: row.residentId,
      residentName: row.residentName,
      branchId: row.branchId,
      branchName: row.branchName,
      tutor: {
        name: row.tutor.name,
        phone: row.tutor.phone,
        email: row.tutor.email,
        relation: row.tutor.relation,
        permissions: { ...row.tutor.permissions },
        preferredContactMethod: { ...row.tutor.preferredContactMethod },
        hasAccess: row.tutor.hasAccess,
        accessStatus: row.tutor.accessStatus,
        accessPin: row.tutor.accessPin,
      },
      emergency: {
        name: row.emergency.name,
        phone: row.emergency.phone,
        email: row.emergency.email,
        relation: row.emergency.relation,
        permissions: { ...row.emergency.permissions },
        preferredContactMethod: { ...row.emergency.preferredContactMethod },
        hasAccess: row.emergency.hasAccess,
        accessStatus: row.emergency.accessStatus,
        accessPin: row.emergency.accessPin,
      },
    };
    this.showEditModal.set(true);
  }

  protected closeEditModal() {
    this.showEditModal.set(false);
    this.editDraft = null;
  }

  protected async saveEdit() {
    const draft = this.editDraft;
    const profile = this.profile();
    const currentUser = this.user();

    if (!draft || !profile?.customerId || !currentUser || this.savingEdit()) return;

    this.savingEdit.set(true);

    try {
      await this.residentService.saveResidentTutorContacts({
        residentId: draft.residentId,
        customerId: profile.customerId,
        customerUid: currentUser.uid,
        changedBy: currentUser.uid,
        changedByName: profile.name || currentUser.displayName || 'Administrador',
        branchId: draft.branchId,
        branchName: draft.branchName,
        tutor: draft.tutor,
        emergencyContact: draft.emergency,
      });

      this.rows.update((list) =>
        list.map((r) =>
          r.residentId === draft.residentId
            ? { ...r, tutor: this.buildSlot(draft.tutor), emergency: this.buildSlot(draft.emergency) }
            : r,
        ),
      );

      this.closeEditModal();
    } catch {
      // silently fail — keep modal open
    } finally {
      this.savingEdit.set(false);
    }
  }

  protected isSavingSlot(row: FamilyRow, slot: 'tutor' | 'emergency'): boolean {
    const field = slot === 'tutor' ? 'tutor' : 'emergencyContact';
    return this.savingAccessKey() === `${row.residentId}-${field}`;
  }

  protected async inviteSlot(row: FamilyRow, slot: 'tutor' | 'emergency') {
    const field = slot === 'tutor' ? 'tutor' : 'emergencyContact';
    const key = `${row.residentId}-${field}`;
    if (this.savingAccessKey() === key) return;

    this.savingAccessKey.set(key);
    const pin = this.generatePin();

    try {
      await this.residentService.saveResidentTutorAccess({
        residentId: row.residentId,
        field,
        hasAccess: true,
        accessStatus: 'pin_generado',
        accessPin: pin,
      });
      this.rows.update((list) =>
        list.map((r) =>
          r.residentId === row.residentId
            ? { ...r, [slot]: { ...r[slot], hasAccess: true, accessStatus: 'pin_generado', accessPin: pin } }
            : r,
        ),
      );
    } catch {
      // silently fail
    } finally {
      this.savingAccessKey.set(null);
    }
  }

  protected openMailModal(row: FamilyRow, slot: 'tutor' | 'emergency') {
    const contact = slot === 'tutor' ? row.tutor : row.emergency;
    this.mailDraft = { subject: '', body: '' };
    this.mailModal.set({
      toEmail: contact.email,
      contactName: contact.name,
      residentName: row.residentName,
      branchName: row.branchName,
      row,
      slot,
    });
  }

  protected closeMailModal() {
    this.mailModal.set(null);
  }

  protected async openHistoryModal(contactName: string, email: string) {
    this.historyModal.set({ contactName, email });
    this.historyItems.set([]);
    this.historyLoading.set(true);
    try {
      const snap = await getDocs(query(collection(db, 'mail'), where('to', '==', email)));
      const items: MailHistoryItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          const raw = data['sentAt'];
          return {
            id: d.id,
            to: String(data['to'] ?? email),
            subject: String(data['subject'] ?? '(sin asunto)'),
            html: String(data['html'] ?? ''),
            status: (data['status'] ?? 'pending') as MailHistoryItem['status'],
            sentAt: raw instanceof Timestamp ? raw.toDate() : null,
            error: data['error'] ? String(data['error']) : undefined,
            expanded: false,
            resending: false,
          };
        })
        .sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0));
      this.historyItems.set(items);
    } finally {
      this.historyLoading.set(false);
    }
  }

  protected closeHistoryModal() {
    this.historyModal.set(null);
    this.historyItems.set([]);
  }

  protected toggleHistoryItem(item: MailHistoryItem) {
    item.expanded = !item.expanded;
    this.historyItems.set([...this.historyItems()]);
  }

  protected async resendMail(item: MailHistoryItem) {
    if (item.resending) return;
    item.resending = true;
    this.historyItems.set([...this.historyItems()]);
    try {
      await addDoc(collection(db, 'mail'), {
        to: item.to,
        subject: item.subject,
        html: item.html,
        status: 'pending',
      });
    } finally {
      item.resending = false;
      this.historyItems.set([...this.historyItems()]);
    }
  }

  protected async submitMailModal() {
    const m = this.mailModal();
    if (!m || !this.mailDraft.subject.trim() || !this.mailDraft.body.trim()) return;
    if (this.sendingDirectMailKey() !== null) return;

    this.sendingDirectMailKey.set('modal');
    try {
      await this.emailService.sendCustomMessage({
        toEmail: m.toEmail,
        contactName: m.contactName,
        residentName: m.residentName,
        branchName: m.branchName,
        subject: this.mailDraft.subject.trim(),
        body: this.mailDraft.body.trim(),
      });
      this.mailModal.set(null);
    } finally {
      this.sendingDirectMailKey.set(null);
    }
  }

  protected async sendPinEmail(row: FamilyRow, slot: 'tutor' | 'emergency') {
    const contact = slot === 'tutor' ? row.tutor : row.emergency;
    if (!contact.email || !contact.accessPin) return;
    const key = `${row.residentId}-${slot}`;
    if (this.sendingPinEmailKey() === key) return;

    this.sendingPinEmailKey.set(key);
    try {
      await this.emailService.sendPinNotification({
        toEmail: contact.email,
        contactName: contact.name,
        residentName: row.residentName,
        pin: contact.accessPin,
        branchName: row.branchName,
      });
      this.pinEmailSentKey.set(key);
      setTimeout(() => this.pinEmailSentKey.set(null), 3000);
    } finally {
      this.sendingPinEmailKey.set(null);
    }
  }

  protected async revokeSlot(row: FamilyRow, slot: 'tutor' | 'emergency') {
    const field = slot === 'tutor' ? 'tutor' : 'emergencyContact';
    const key = `${row.residentId}-${field}`;
    if (this.savingAccessKey() === key) return;

    this.savingAccessKey.set(key);

    try {
      await this.residentService.saveResidentTutorAccess({
        residentId: row.residentId,
        field,
        hasAccess: false,
        accessStatus: 'suspendido',
        accessPin: '',
      });
      this.rows.update((list) =>
        list.map((r) =>
          r.residentId === row.residentId
            ? { ...r, [slot]: { ...r[slot], hasAccess: false, accessStatus: 'suspendido', accessPin: '' } }
            : r,
        ),
      );
    } catch {
      // silently fail
    } finally {
      this.savingAccessKey.set(null);
    }
  }

  protected async logout() {
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }

  private generatePin(): string {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  private buildSlot(contact: ResidentTutor): FamilyContactSlot {
    return {
      hasData: Boolean(contact.name.trim()),
      name: contact.name,
      relation: contact.relation,
      phone: contact.phone,
      email: contact.email,
      permissions: {
        viewInformation: contact.permissions?.viewInformation ?? false,
        receiveAlerts: contact.permissions?.receiveAlerts ?? false,
        pay: contact.permissions?.pay ?? false,
      },
      preferredContactMethod: {
        phone: contact.preferredContactMethod?.phone ?? false,
        email: contact.preferredContactMethod?.email ?? false,
        sms: contact.preferredContactMethod?.sms ?? false,
      },
      hasAccess: contact.hasAccess ?? false,
      accessStatus: contact.accessStatus ?? 'sin_acceso',
      accessPin: contact.accessPin ?? '',
    };
  }

  private emptyContact(): ResidentTutor {
    return {
      name: '',
      phone: '',
      email: '',
      relation: '',
      permissions: { viewInformation: false, receiveAlerts: false, pay: false },
      preferredContactMethod: { phone: false, email: false, sms: false },
    };
  }

  private async loadData() {
    const currentUser = this.user();
    if (!currentUser) {
      this.loading.set(false);
      return;
    }

    const profile = await this.authService.getProfile(currentUser.uid);
    this.profile.set(profile);

    if (!profile?.customerId) {
      this.loading.set(false);
      return;
    }

    try {
      const [branches, rawResidents] = await Promise.all([
        this.branchService.getBranches<Record<string, unknown>>(profile.customerId),
        this.residentService.getResidents<Record<string, unknown>>(profile.customerId),
      ]);

      this.branchOptions.set(
        branches.map((b) => ({
          id: String(b['id'] ?? ''),
          name: String(b['name'] ?? 'Sede sin nombre'),
        })),
      );

      const allRows: FamilyRow[] = [];

      for (const raw of rawResidents) {
        const personalData = (raw['personalData'] as Record<string, unknown> | undefined) ?? {};
        const operationalConfig = (raw['operationalConfig'] as Record<string, unknown> | undefined) ?? {};
        const residentId = String(raw['id'] ?? '');
        const residentName = String(raw['name'] ?? personalData['fullName'] ?? 'Residente sin nombre');
        const branchId = String(raw['branchId'] ?? operationalConfig['branchId'] ?? '');
        const branchName = String(raw['branchName'] ?? operationalConfig['branchName'] ?? 'Sede pendiente');

        const tutorRecord = await this.residentService.getResidentTutorCurrent(residentId);

        const tutor = this.buildSlot(tutorRecord?.tutor ?? this.emptyContact());
        const emergency = this.buildSlot(tutorRecord?.emergencyContact ?? this.emptyContact());

        if (!tutor.hasData && !emergency.hasData) continue;

        allRows.push({ residentId, residentName, branchId, branchName, tutor, emergency });
      }

      this.rows.set(allRows);
    } catch {
      this.rows.set([]);
      this.branchOptions.set([]);
    }

    this.loading.set(false);
  }
}
