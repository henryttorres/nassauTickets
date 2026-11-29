export type TicketType = "SP" | "SG" | "SE";

export type TicketStatus =
  | "EMITIDA"
  | "AGUARDANDO"
  | "CHAMADA"
  | "CHAMADA_NOVAMENTE"
  | "EM_ATENDIMENTO"
  | "ATENDIDA"
  | "NÃO_COMPARECEU"
  | "DESCARTADA";

export type TicketAction = "recall" | "start" | "finish" | "absent";

export type AttendantRole = "ATENDENTE" | "GESTOR";

export type ScheduleMode = "manual" | "clock";

export type ReportPeriod = "daily" | "monthly";

export interface StateTransition {
  status: TicketStatus;
  at: string;
  attendantName?: string;
  counter?: number;
}

export interface Attendant {
  id: string;
  name: string;
  username: string;
  registration: string;
  role: AttendantRole;
  active: boolean;
}

export interface CreateAttendantInput {
  name: string;
  username: string;
  registration: string;
  password: string;
  role: AttendantRole;
}

export interface CounterConfig {
  id: number;
  label: string;
  active: boolean;
}

export interface Ticket {
  id: string;
  databaseId?: number;
  type: TicketType;
  status: TicketStatus;
  issuedAt: string;
  counter?: number;
  attendantId?: string;
  attendantName?: string;
  firstCallAt?: string;
  secondCallAt?: string;
  startedAt?: string;
  finishedAt?: string;
  effectiveDurationSec?: number;
  transitions?: StateTransition[];
}

export interface Call {
  id: number;
  ticketId: string;
  type: TicketType;
  counter: number;
  at: string;
  recall: boolean;
  attendantName?: string;
}

export interface Snapshot {
  tickets: Ticket[];
  calls: Call[];
  attendants: Attendant[];
  counters: CounterConfig[];
  currentUser: Attendant | null;
  available: boolean;
  open: boolean;
  scheduleMode: ScheduleMode;
  withinHours: boolean;
}

export interface PrioritySummary {
  type: TicketType;
  title: string;
  issued: number;
  attended: number;
  absent: number;
  discarded: number;
  pending: number;
  averageDurationMinutes: number | null;
  targetDescription: string;
}

export interface DetailedTicketRow {
  id: string;
  type: TicketType;
  status: TicketStatus;
  issuedAt: string;
  attendedAt: string;
  finishedAt: string;
  counterLabel: string;
}

export interface AuditReportRow {
  ticketId: string;
  type: TicketType;
  status: TicketStatus;
  attendantName: string;
  counterLabel: string;
  firstCallAt: string;
  secondCallAt: string;
  startedAt: string;
  finishedAt: string;
}

export interface AttendantPerformance {
  attendantName: string;
  attended: number;
  absent: number;
  averageDurationMinutes: number | null;
}

export interface CounterPerformance {
  counterLabel: string;
  attended: number;
  absent: number;
}

export interface PerformanceMetrics {
  completionRatePercent: number;
  absenceRatePercent: number;
  averageWaitMinutes: number | null;
  averageServiceMinutes: number | null;
  byAttendant: AttendantPerformance[];
  byCounter: CounterPerformance[];
}

export interface TicketReportSummary {
  totalIssued: number;
  totalAttended: number;
  totalAbsent: number;
  totalDiscarded: number;
  totalPending: number;
  averageDurationMinutes: number | null;
  byPriority: Record<TicketType, PrioritySummary>;
}

export interface ReportBundle {
  period: ReportPeriod;
  referenceDate: string;
  summary: TicketReportSummary;
  detailed: DetailedTicketRow[];
  audit: AuditReportRow[];
  performance: PerformanceMetrics;
}

export const ticketTypes: Record<
  TicketType,
  { title: string; description: string }
> = {
  SP: {
    title: "Atendimento prioritário",
    description: "Para quem tem direito a atendimento preferencial.",
  },
  SG: {
    title: "Atendimento geral",
    description: "Recepção, orientações e realização de exames.",
  },
  SE: {
    title: "Retirada de exames",
    description: "Para retirar os resultados dos seus exames.",
  },
};

export const statusLabels: Record<TicketStatus, string> = {
  EMITIDA: "Emitida",
  AGUARDANDO: "Aguardando",
  CHAMADA: "Chamada",
  CHAMADA_NOVAMENTE: "Última chamada",
  EM_ATENDIMENTO: "Em atendimento",
  ATENDIDA: "Atendida",
  NÃO_COMPARECEU: "Não compareceu",
  DESCARTADA: "Descartada",
};

export const TM_TARGETS: Record<
  TicketType,
  { expectedMinutes: number; minMinutes: number; maxMinutes: number; label: string }
> = {
  SP: {
    expectedMinutes: 15,
    minMinutes: 10,
    maxMinutes: 20,
    label: "15 min (±5 min: 10 a 20 min)",
  },
  SG: {
    expectedMinutes: 5,
    minMinutes: 2,
    maxMinutes: 8,
    label: "5 min (±3 min: 2 a 8 min)",
  },
  SE: {
    expectedMinutes: 1.2,
    minMinutes: 1,
    maxMinutes: 5,
    label: "< 2 min (95% em 1 min / 5% em 5 min)",
  },
};
