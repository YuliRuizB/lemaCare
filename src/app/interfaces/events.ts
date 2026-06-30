export type ResidentEventType =
  | 'medical'
  | 'medication'
  | 'therapy'
  | 'meal'
  | 'social'
  | 'recreation'
  | 'behavior'
  | 'incident'
  | 'operation'
  | 'reminder';

export type ResidentEventSubType =
  | 'consulta'
  | 'revision'
  | 'urgencia'
  | 'hospitalizacion'
  | 'seguimiento'
  | 'toma_medicamento'
  | 'inyeccion'
  | 'cambio_tratamiento'
  | 'omision'
  | 'fisica'
  | 'ocupacional'
  | 'respiratoria'
  | 'psicologica'
  | 'rehabilitacion'
  | 'desayuno'
  | 'comida'
  | 'cena'
  | 'colacion'
  | 'hidratacion'
  | 'convivencia'
  | 'cumpleanos'
  | 'visita_familiar'
  | 'actividad'
  | 'evento_especial'
  | 'juego'
  | 'manualidad'
  | 'musica'
  | 'ejercicio_suave'
  | 'dinamica_grupal'
  | 'tranquilo'
  | 'ansioso'
  | 'agresivo'
  | 'desorientado'
  | 'deprimido'
  | 'caida'
  | 'lesion'
  | 'escape_intento'
  | 'conflicto'
  | 'emergencia'
  | 'traslado'
  | 'cambio_habitacion'
  | 'ingreso'
  | 'alta'
  | 'limpieza'
  | 'medicamento'
  | 'cita'
  | 'egreso'
  | 'higiene'
  | 'movilidad'
  | 'descanso'
  | 'pago';

export interface ResidentEventAttendee {
  uid: string;
  name: string;
  role?: string;
}

export interface ResidentSubEvent {
  id?: string;
  title: string;
  type: ResidentEventType;
  subType: ResidentEventSubType;
  branchId: string;
  active: boolean;
  uid: string;
  startAt: Date | string;
  endAt?: Date | string | null;
  uidResident?: string;
  attendees: ResidentEventAttendee[];
  evidenceUrls: string[];
  notes: string;
}

export interface ResidentEvent {
  id?: string;
  title: string;
  type: ResidentEventType;
  subType: ResidentEventSubType;
  branchId: string;
  active: boolean;
  allday: boolean;
  uid: string;
  startAt: Date | string;
  endAt?: Date | string | null;
  uidResident?: string;

  evidenceUrls: string[];
  notes: string;
  targetType?: 'resident' | 'group' | 'general' | 'family' | 'internal' | 'groupFamily';
}

export interface ResidentEventSubTypeOption {
  key: ResidentEventSubType;
  label: string;
}

export interface ResidentEventTypeOption {
  key: ResidentEventType;
  label: string;
  displayName: string;
  icon: string;
  subEvents: ResidentEventSubTypeOption[];
}

export const RESIDENT_EVENT_STRUCTURE: ResidentEventTypeOption[] = [
  {
    key: 'medical',
    label: 'Médico',
    displayName: 'Medico',
    icon: '🏥',
    subEvents: [
      { key: 'consulta', label: 'Consulta General Medica' },
      { key: 'revision', label: 'Revisión' },
      { key: 'urgencia', label: 'Urgencia' },
      { key: 'hospitalizacion', label: 'Hospitalización' },
      { key: 'seguimiento', label: 'Seguimiento' },
    ],
  },
  {
    key: 'medication',
    label: 'Medicación',
    displayName: 'Medicación',
    icon: '💊',
    subEvents: [
      { key: 'toma_medicamento', label: 'Toma de Medicamento' },
      { key: 'inyeccion', label: 'Inyección' },
      { key: 'cambio_tratamiento', label: 'Cambio de Tratamiento' },
      { key: 'omision', label: 'Omisión' },
    ],
  },
  {
    key: 'therapy',
    label: 'Terapia',
    displayName: 'Terapia',
    icon: '🧘',
    subEvents: [
      { key: 'fisica', label: 'Física' },
      { key: 'ocupacional', label: 'Ocupacional' },
      { key: 'respiratoria', label: 'Respiratoria' },
      { key: 'psicologica', label: 'Psicológica' },
      { key: 'rehabilitacion', label: 'Rehabilitación' },
    ],
  },
  {
    key: 'meal',
    label: 'Alimentación',
    displayName: 'Alimentación',
    icon: '🍽️',
    subEvents: [
      { key: 'desayuno', label: 'Desayuno' },
      { key: 'comida', label: 'Comida' },
      { key: 'cena', label: 'Cena' },
      { key: 'colacion', label: 'Colación' },
      { key: 'hidratacion', label: 'Hidratación' },
    ],
  },
  {
    key: 'social',
    label: 'Social',
    displayName: 'Social',
    icon: '🎉',
    subEvents: [
      { key: 'convivencia', label: 'Convivencia' },
      { key: 'cumpleanos', label: 'Cumpleaños' },
      { key: 'visita_familiar', label: 'Visita Familiar' },
      { key: 'actividad', label: 'Actividad' },
      { key: 'evento_especial', label: 'Evento Especial' },
    ],
  },
  {
    key: 'recreation',
    label: 'Recreativo',
    displayName: 'Recreativo',
    icon: '🎨',
    subEvents: [
      { key: 'juego', label: 'Juego' },
      { key: 'manualidad', label: 'Manualidad' },
      { key: 'musica', label: 'Música' },
      { key: 'ejercicio_suave', label: 'Ejercicio Suave' },
      { key: 'dinamica_grupal', label: 'Dinámica Grupal' },
    ],
  },
  {
    key: 'behavior',
    label: 'Comportamiento',
    displayName: 'Comportamiento',
    icon: '🧠',
    subEvents: [
      { key: 'tranquilo', label: 'Tranquilo' },
      { key: 'ansioso', label: 'Ansioso' },
      { key: 'agresivo', label: 'Agresivo' },
      { key: 'desorientado', label: 'Desorientado' },
      { key: 'deprimido', label: 'Deprimido' },
    ],
  },
  {
    key: 'incident',
    label: 'Incidente',
    displayName: 'Incidente',
    icon: '⚠️',
    subEvents: [
      { key: 'caida', label: 'Caída' },
      { key: 'lesion', label: 'Lesión' },
      { key: 'escape_intento', label: 'Escape Intento' },
      { key: 'conflicto', label: 'Conflicto' },
      { key: 'emergencia', label: 'Emergencia' },
    ],
  },
  {
    key: 'operation',
    label: 'Operativo',
    displayName: 'Operativo',
    icon: '🛎️',
    subEvents: [
      { key: 'traslado', label: 'Traslado' },
      { key: 'cambio_habitacion', label: 'Cambio de Habitación' },
      { key: 'ingreso', label: 'Ingreso' },
      { key: 'egreso', label: 'Egreso' },
      { key: 'higiene', label: 'Higiene' },
      { key: 'movilidad', label: 'Movilidad' },
      { key: 'descanso', label: 'Descanso' },
      { key: 'alta', label: 'Alta' },
      { key: 'limpieza', label: 'Limpieza' },
    ],
  },
  {
    key: 'reminder',
    label: 'Recordatorio',
    displayName: 'Recordatorio',
    icon: '⏰',
    subEvents: [
      { key: 'medicamento', label: 'Medicamento' },
      { key: 'cita', label: 'Cita' },
      { key: 'pago', label: 'Pago' },
      { key: 'actividad', label: 'Actividad' },
    ],
  },
];
