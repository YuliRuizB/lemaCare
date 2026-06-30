import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, PortalUserProfile } from './auth.service';
import { ClockService } from './services/clock.service';
import { BranchContextService } from './branch-context.service';
import { RESIDENT_EVENT_STRUCTURE, type ResidentEvent } from './interfaces/events';
import {
  CalendarService,
  type CalendarActiveResidentRecord,
  type CalendarEventRecord,
  type CalendarStaffRecord,
} from './services/calendar.service';
import { ResidentService, type ResidentTutorFamilyRecord } from './services/resident.service';
import { BranchService } from './services/branch.service';

interface CalendarBranchOption {
  id: string;
  name: string;
}

interface CalendarInternalAreaOption {
  id: string;
  name: string;
}

interface CalendarDayCell {
  date: Date;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  events: ResidentEvent[];
}

type CalendarViewTab = 'Calendario' | 'Agenda del Mes';
type CalendarEventModalTab = 'Evento' | 'Dirigido a';

@Component({
  selector: 'app-calendar-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './calendar.page.html',
  styleUrl: './calendar.page.css',
})
export class CalendarPage {
  protected readonly allBranchesValue = inject(BranchContextService).allBranchesValue;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly clock = inject(ClockService);
  private readonly branchService = inject(BranchService);
  private readonly branchContextService = inject(BranchContextService);
  private readonly calendarService = inject(CalendarService);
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

  protected readonly branchOptions = signal<CalendarBranchOption[]>([]);
  protected readonly selectedBranchId = this.branchContextService.selectedBranchId;
  protected readonly currentMonth = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  protected readonly selectedViewTab = signal<CalendarViewTab>('Calendario');
  protected readonly selectedEventModalTab = signal<CalendarEventModalTab>('Evento');
  protected readonly addEventModalOpen = signal(false);
  protected readonly editingEventId = signal<string | null>(null);
  protected readonly dayModalOpen = signal(false);
  protected readonly dayModalEvents = signal<ResidentEvent[]>([]);
  protected readonly dayModalLabel = signal('');
  protected readonly eventTypeOptions = RESIDENT_EVENT_STRUCTURE;
  protected readonly targetTypeOptions: Array<{ value: NonNullable<ResidentEvent['targetType']>; label: string; icon: string }> = [
    { value: 'resident', label: 'Residente', icon: '👤' },
    { value: 'group', label: 'Grupo', icon: '👥' },
    { value: 'groupFamily', label: 'Grupo + Familia', icon: '🏘️' },
    { value: 'family', label: 'Familiares', icon: '👨‍👩‍👧' },
    { value: 'internal', label: 'Interno', icon: '🏢' },
  ];
  protected readonly residentTargetOptions = signal<CalendarActiveResidentRecord[]>([]);
  protected readonly familyTargetOptions = signal<ResidentTutorFamilyRecord[]>([]);
  protected readonly internalAreaOptions = signal<CalendarInternalAreaOption[]>([]);
  protected readonly internalStaffOptions = signal<CalendarStaffRecord[]>([]);
  protected readonly agendaEvents = signal<CalendarEventRecord[]>([]);
  protected addEventDraft: ResidentEvent = this.calendarService.createEmptyEvent();
  protected readonly profile = signal<PortalUserProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly user = this.authService.user;
  protected selectedInternalAreaId = '';
  protected selectedInternalStaffIds: string[] = [];
  protected selectedGroupResidentIds: string[] = [];
  protected selectedGroupFamilyResidentIds: string[] = [];
  protected selectedFamilyIds: string[] = [];
  protected readonly guestList = signal<Array<{ uid: string; name: string; role: 'resident' | 'family' | 'internal' }>>([]);

  protected readonly displayedEvents = computed<ResidentEvent[]>(() => {
    const selectedBranchId = this.selectedBranchId();
    const monthDate = this.currentMonth();
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();

    return this.agendaEvents()
      .filter((event) => selectedBranchId === this.allBranchesValue || event.branchId === selectedBranchId)
      .filter((event) => {
        const eventDate = this.getEventStartDate(event);
        return eventDate.getMonth() === month && eventDate.getFullYear() === year;
      });
  });

  protected readonly calendarDays = computed<CalendarDayCell[]>(() => {
    const current = this.currentMonth();
    const year = current.getFullYear();
    const month = current.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startWeekday);
    const today = new Date();

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);

      return {
        date,
        dayNumber: date.getDate(),
        inCurrentMonth: date.getMonth() === month,
        isToday:
          date.getDate() === today.getDate() &&
          date.getMonth() === today.getMonth() &&
          date.getFullYear() === today.getFullYear(),
        events: this.displayedEvents()
          .filter((event) => this.eventOccursOnDate(event, date, month))
          .sort((a, b) => this.getEventStartDate(a).getTime() - this.getEventStartDate(b).getTime()),
      };
    });
  });

  protected readonly highlightedEvents = computed(() => {
    const selectedBranchId = this.selectedBranchId();
    const current = this.currentMonth();
    const month = current.getMonth();
    const year = current.getFullYear();

    return this.agendaEvents()
      .filter((event) => selectedBranchId === this.allBranchesValue || event.branchId === selectedBranchId)
      .filter((event) => {
        console.log(event);
        
        const eventDate = this.getEventStartDate(event);
        return eventDate.getMonth() === month && eventDate.getFullYear() === year;
      })
      .slice()
      .sort((a, b) => this.getEventStartDate(a).getTime() - this.getEventStartDate(b).getTime());
  });

  protected readonly monthLabel = computed(() =>
    this.currentMonth().toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }),
  );

  protected readonly currentBranchLabel = computed(() => {
    if (this.selectedBranchId() === this.allBranchesValue) {
      return 'Todas las sedes';
    }

    return this.branchOptions().find((branch) => branch.id === this.selectedBranchId())?.name ?? 'Sede no definida';
  });

  protected readonly weekDays = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];

  constructor() {
    void this.loadProfile();
  }

  protected previousMonth() {
    const current = this.currentMonth();
    this.currentMonth.set(new Date(current.getFullYear(), current.getMonth() - 1, 1));
  }

  protected nextMonth() {
    const current = this.currentMonth();
    this.currentMonth.set(new Date(current.getFullYear(), current.getMonth() + 1, 1));
  }

  protected openAddEventModal() {
    this.prepareResidentEventDraft();
    this.editingEventId.set(null);
    this.selectedEventModalTab.set('Evento');
    this.addEventModalOpen.set(true);
  }

  protected openEditEventModal(event: ResidentEvent) {
    this.addEventDraft = {
      ...event,
    };
    this.editingEventId.set(event.id ?? null);
    this.selectedEventModalTab.set('Evento');
    this.addEventModalOpen.set(true);
  }

  protected closeAddEventModal() {
    this.editingEventId.set(null);
    this.addEventModalOpen.set(false);
  }

  protected openDayModal(day: CalendarDayCell) {
    this.dayModalEvents.set(day.events);
    this.dayModalLabel.set(
      day.date.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }),
    );
    this.dayModalOpen.set(true);
  }

  protected closeDayModal() {
    this.dayModalOpen.set(false);
  }

  protected async saveAddEventDraft() {
    console.log('Guardando evento:', this.addEventDraft);
    
    const currentUser = this.user();
    const profile = this.profile();

    if (!currentUser || !profile?.customerId) {
      window.alert('No se encontro la informacion del usuario para guardar el evento.');
      return;
    }

    if (!this.addEventDraft.title.trim()) {
      window.alert('Falta capturar el titulo del evento.');
      return;
    }

    if (!this.addEventDraft.type) {
      window.alert('Falta seleccionar el tipo de evento.');
      return;
    }

    if (!this.addEventDraft.subType) {
      window.alert('Falta seleccionar la subcategoria del evento.');
      return;
    }

    if (!this.addEventDraft.startAt) {
      window.alert('Falta seleccionar la fecha de inicio del evento.');
      return;
    }

    if (!this.addEventDraft.targetType) {
      window.alert('Falta seleccionar a quien va dirigido el evento.');
      return;
    }

    if (!this.guestList().length) {
      window.alert('Falta agregar al menos un invitado a la lista.');
      return;
    }

    const eventId = await this.calendarService.saveEvent({
      id: this.editingEventId() ?? undefined,
      customerId: profile.customerId,
      customerUid: currentUser.uid,
      createdBy: currentUser.uid,
      createdByName: profile.name || currentUser.displayName || 'Sin nombre',
      event: this.addEventDraft,
    });

    if (!this.editingEventId()) {
      const attendanceRecords = this.buildAttendanceRecords();

      for (const attendee of attendanceRecords) {
        await this.calendarService.saveAttendance({
          eventId,
          customerId: profile.customerId,
          customerUid: currentUser.uid,
          createdBy: currentUser.uid,
          createdByName: profile.name || currentUser.displayName || 'Sin nombre',
          attendee,
        });
      }
    }
    await this.reloadAgendaEvents(profile.customerId);

    this.closeAddEventModal();
    this.prepareResidentEventDraft();
  }

  protected updateEventType(type: ResidentEvent['type'] | '') {
    const nextType = type || this.addEventDraft.type;
    const firstSubType = this.eventTypeOptions.find((option) => option.key === nextType)?.subEvents[0]?.key;

    this.addEventDraft.type = nextType;
    if (firstSubType) {
      this.addEventDraft.subType = firstSubType;
    }
  }

  protected getEventSubTypeOptions() {
    return this.eventTypeOptions.find((option) => option.key === this.addEventDraft.type)?.subEvents ?? [];
  }

  protected getEventTimeLabel(event: ResidentEvent): string {
    return this.getEventStartDate(event).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  protected getEventDayLabel(event: ResidentEvent): string {
    return String(this.getEventStartDate(event).getDate());
  }

  protected getEventTypeLabel(event: ResidentEvent): string {
    return this.eventTypeOptions.find((option) => option.key === event.type)?.displayName ?? event.type;
  }

  protected getEventBranchLabel(event: ResidentEvent): string {
    return this.branchOptions().find((branch) => branch.id === event.branchId)?.name ?? 'Sede no definida';
  }

  protected async updateEventTargetType(targetType: ResidentEvent['targetType']) {
    this.addEventDraft.targetType = targetType;
    this.addEventDraft.uidResident = '';
    this.guestList.set([]);

    if (targetType === 'resident' || targetType === 'group' || targetType === 'groupFamily') {
      this.familyTargetOptions.set([]);
      this.internalAreaOptions.set([]);
      this.internalStaffOptions.set([]);
      this.selectedInternalAreaId = '';
      this.selectedInternalStaffIds = [];
      this.selectedGroupResidentIds = [];
      this.selectedGroupFamilyResidentIds = [];
      this.selectedFamilyIds = [];
      await this.loadResidentTargetOptions();
      return;
    }

    if (targetType === 'family') {
      this.residentTargetOptions.set([]);
      this.internalAreaOptions.set([]);
      this.internalStaffOptions.set([]);
      this.selectedInternalAreaId = '';
      this.selectedInternalStaffIds = [];
      this.selectedGroupResidentIds = [];
      this.selectedGroupFamilyResidentIds = [];
      this.selectedFamilyIds = [];
      await this.loadFamilyTargetOptions();
      return;
    }

    if (targetType === 'internal') {
      this.residentTargetOptions.set([]);
      this.familyTargetOptions.set([]);
      this.selectedInternalAreaId = '';
      this.selectedInternalStaffIds = [];
      this.selectedGroupResidentIds = [];
      this.selectedGroupFamilyResidentIds = [];
      this.selectedFamilyIds = [];
      this.internalStaffOptions.set([]);
      await this.loadInternalAreaOptions();
      return;
    }

    this.residentTargetOptions.set([]);
    this.familyTargetOptions.set([]);
    this.internalAreaOptions.set([]);
    this.internalStaffOptions.set([]);
    this.selectedInternalAreaId = '';
    this.selectedInternalStaffIds = [];
    this.selectedGroupResidentIds = [];
    this.selectedGroupFamilyResidentIds = [];
    this.selectedFamilyIds = [];
  }

  protected prepareResidentEventDraft() {
    const baseEvent = this.calendarService.createEmptyEvent();
    const currentUser = this.user();
    const selectedBranchId = this.selectedBranchId();
    const firstSubType = this.eventTypeOptions.find((option) => option.key === baseEvent.type)?.subEvents[0]?.key;

    this.addEventDraft = {
      ...baseEvent,
      uid: currentUser?.uid ?? '',
      branchId: selectedBranchId === this.allBranchesValue ? '' : selectedBranchId,
      subType: firstSubType ?? baseEvent.subType,
    };
    this.residentTargetOptions.set([]);
    this.familyTargetOptions.set([]);
    this.internalAreaOptions.set([]);
    this.internalStaffOptions.set([]);
    this.selectedInternalAreaId = '';
    this.selectedInternalStaffIds = [];
    this.selectedGroupResidentIds = [];
    this.selectedGroupFamilyResidentIds = [];
    this.selectedFamilyIds = [];
    this.guestList.set([]);
  }

  protected async changeBranch(branchId: string) {
    this.branchContextService.setSelectedBranch(branchId || this.allBranchesValue);

    if (
      this.addEventDraft.targetType === 'resident' ||
      this.addEventDraft.targetType === 'group' ||
      this.addEventDraft.targetType === 'groupFamily'
    ) {
      this.familyTargetOptions.set([]);
      this.internalAreaOptions.set([]);
      this.addEventDraft.uidResident = '';
      this.selectedGroupResidentIds = [];
      this.selectedGroupFamilyResidentIds = [];
      this.selectedFamilyIds = [];
      await this.loadResidentTargetOptions();
      return;
    }

    if (this.addEventDraft.targetType === 'family') {
      this.residentTargetOptions.set([]);
      this.internalAreaOptions.set([]);
      this.internalStaffOptions.set([]);
      this.selectedInternalAreaId = '';
      this.selectedInternalStaffIds = [];
      this.selectedGroupResidentIds = [];
      this.selectedGroupFamilyResidentIds = [];
      this.selectedFamilyIds = [];
      await this.loadFamilyTargetOptions();
      return;
    }

    if (this.addEventDraft.targetType === 'internal') {
      this.residentTargetOptions.set([]);
      this.familyTargetOptions.set([]);
      this.selectedInternalAreaId = '';
      this.selectedInternalStaffIds = [];
      this.selectedGroupResidentIds = [];
      this.selectedGroupFamilyResidentIds = [];
      this.selectedFamilyIds = [];
      this.internalStaffOptions.set([]);
      await this.loadInternalAreaOptions();
    }
  }

  protected async changeInternalArea(areaId: string) {
    this.selectedInternalAreaId = areaId || '';
    this.selectedInternalStaffIds = [];

    if (!this.selectedInternalAreaId) {
      this.internalStaffOptions.set([]);
      return;
    }

    await this.loadInternalStaffOptions(this.selectedInternalAreaId);
  }

  protected addResidentToGuestList() {
    const uid = this.addEventDraft.uidResident;
    if (!uid) return;
    const resident = this.residentTargetOptions().find((r) => r.id === uid);
    if (!resident || this.guestList().some((g) => g.uid === uid)) return;
    this.guestList.update((list) => [...list, { uid: resident.id, name: resident.name, role: 'resident' }]);
    this.addEventDraft.uidResident = '';
  }

  protected addGroupToGuestList() {
    const existing = this.guestList();
    const newGuests = this.residentTargetOptions()
      .filter((r) => this.selectedGroupResidentIds.includes(r.id) && !existing.some((g) => g.uid === r.id))
      .map((r) => ({ uid: r.id, name: r.name, role: 'resident' as const }));
    this.guestList.update((list) => [...list, ...newGuests]);
    this.selectedGroupResidentIds = [];
  }

  protected addGroupFamilyToGuestList() {
    const existing = this.guestList();
    const newGuests = this.residentTargetOptions()
      .filter((r) => this.selectedGroupFamilyResidentIds.includes(r.id) && !existing.some((g) => g.uid === r.id))
      .map((r) => ({ uid: r.id, name: r.name, role: 'resident' as const }));
    this.guestList.update((list) => [...list, ...newGuests]);
    this.selectedGroupFamilyResidentIds = [];
  }

  protected addFamilyToGuestList() {
    const existing = this.guestList();
    const newGuests = this.familyTargetOptions()
      .filter((f) => this.selectedFamilyIds.includes(f.uidResident) && !existing.some((g) => g.uid === f.uidResident))
      .map((f) => ({ uid: f.uidResident, name: f.familyName, role: 'family' as const }));
    this.guestList.update((list) => [...list, ...newGuests]);
    this.selectedFamilyIds = [];
  }

  protected addStaffToGuestList() {
    const existing = this.guestList();
    const newGuests = this.internalStaffOptions()
      .filter((s) => this.selectedInternalStaffIds.includes(s.id) && !existing.some((g) => g.uid === s.id))
      .map((s) => ({ uid: s.id, name: s.name, role: 'internal' as const }));
    this.guestList.update((list) => [...list, ...newGuests]);
    this.selectedInternalStaffIds = [];
  }

  protected removeFromGuestList(uid: string) {
    this.guestList.update((list) => list.filter((g) => g.uid !== uid));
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
        const branches = await this.branchService.getBranches<CalendarBranchOption>(profile.customerId);
        this.branchOptions.set(branches.map((branch) => ({ id: branch.id, name: branch.name })));
      } catch {
        this.branchOptions.set([]);
      }

      await this.reloadAgendaEvents(profile.customerId);
    }

    this.loading.set(false);
  }

  private async reloadAgendaEvents(customerId: string) {
    try {
      const events = await this.calendarService.getEvents();
      this.agendaEvents.set(events.filter((event) => event.customerId === customerId));
    } catch {
      this.agendaEvents.set([]);
    }
  }

  private buildAttendanceRecords() {
    return this.guestList().map((guest) => ({
      uid: guest.uid,
      name: guest.name,
      role: guest.role,
    }));
  }

  private getEventStartDate(event: ResidentEvent): Date {
    return event.startAt instanceof Date ? event.startAt : new Date(event.startAt);
  }

  private eventOccursOnDate(event: ResidentEvent, date: Date, month: number): boolean {
    const eventDate = this.getEventStartDate(event);
    return (
      eventDate.getDate() === date.getDate() &&
      eventDate.getMonth() === month &&
      eventDate.getFullYear() === date.getFullYear()
    );
  }

  private async loadResidentTargetOptions() {
    const selectedBranchId = this.selectedBranchId();

    if (!selectedBranchId || selectedBranchId === this.allBranchesValue) {
      this.residentTargetOptions.set([]);
      return;
    }

    try {
      const residents = await this.calendarService.getActiveResidentsByBranch(selectedBranchId);
      this.residentTargetOptions.set(
        residents.filter((resident) => resident.tab === 'Activos' || typeof resident.tab === 'undefined'),
      );
    } catch {
      this.residentTargetOptions.set([]);
    }
  }

  private async loadFamilyTargetOptions() {
    const selectedBranchId = this.selectedBranchId();

    if (!selectedBranchId || selectedBranchId === this.allBranchesValue) {
      this.familyTargetOptions.set([]);
      return;
    }

    try {
      const families = await this.residentService.getResidentTutorFamiliesByBranch(selectedBranchId);
      this.familyTargetOptions.set(families);
    } catch {
      this.familyTargetOptions.set([]);
    }
  }

  private async loadInternalAreaOptions() {
    try {
      const jobTypes = await this.calendarService.getJobTypes();
      const uniqueAreas = new Map<string, CalendarInternalAreaOption>();

      for (const jobType of jobTypes) {
        const areaId = jobType.areaId?.trim();
        const areaName = jobType.areaName?.trim();

        if (!areaId || !areaName || uniqueAreas.has(areaId)) {
          continue;
        }

        uniqueAreas.set(areaId, {
          id: areaId,
          name: areaName,
        });
      }

      this.internalAreaOptions.set(Array.from(uniqueAreas.values()).sort((a, b) => a.name.localeCompare(b.name)));
    } catch {
      this.internalAreaOptions.set([]);
    }
  }

  private async loadInternalStaffOptions(areaId: string) {
    const selectedBranchId = this.selectedBranchId();

    if (!selectedBranchId || selectedBranchId === this.allBranchesValue) {
      this.internalStaffOptions.set([]);
      return;
    }

    try {
      const staff = await this.calendarService.getStaffByBranchAndArea(selectedBranchId, areaId);
      this.internalStaffOptions.set(staff);
    } catch {
      this.internalStaffOptions.set([]);
    }
  }
}
