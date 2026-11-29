import { buildReports, getTodayDateKey, toLocalDateKey } from "./reportBuilder";
import type {
  Attendant,
  CounterConfig,
  CreateAttendantInput,
  ReportBundle,
  ReportPeriod,
  ScheduleMode,
  Snapshot,
  Ticket,
  TicketAction,
  TicketStatus,
  TicketType,
} from "../types/ticket";

export interface TicketService {
  getSnapshot: () => Snapshot;
  subscribe: (listener: () => void) => () => void;
  issue: (type: TicketType) => Promise<Ticket>;
  callNext: (counter: number) => Promise<Ticket>;
  act: (id: string, action: TicketAction) => Promise<Ticket>;
  login: (username: string, password: string) => Promise<Attendant>;
  logout: () => Promise<void>;
  createAttendant: (input: CreateAttendantInput) => Promise<Attendant>;
  toggleAttendant: (id: string) => Promise<Attendant>;
  createCounter: (label?: string) => Promise<CounterConfig>;
  toggleCounter: (id: number) => Promise<CounterConfig>;
  getReports: (period: ReportPeriod, referenceDate: string) => ReportBundle;
  simulateBatch: (count?: number) => Promise<Ticket[]>;
  setAvailable: (available: boolean) => void;
  setOpen: (open: boolean) => void;
  setScheduleMode: (mode: ScheduleMode) => void;
  reconnect: () => Promise<void>;
  resetDemo: () => void;
}

interface StoredAttendant extends Attendant {
  password: string;
}

interface PersistedData {
  tickets: Ticket[];
  calls: Snapshot["calls"];
  attendants: StoredAttendant[];
  counters: CounterConfig[];
  currentUserId: string | null;
  open: boolean;
  scheduleMode: ScheduleMode;
  lastWasPriority: boolean;
  lastCallDay: string;
  eventId: number;
}

const STORAGE_KEY = "nassautickets:state:v2";
const CHANNEL_NAME = "nassautickets-sync";

const VALID_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  EMITIDA: ["AGUARDANDO"],
  AGUARDANDO: ["CHAMADA", "DESCARTADA"],
  CHAMADA: ["CHAMADA_NOVAMENTE", "EM_ATENDIMENTO", "DESCARTADA"],
  CHAMADA_NOVAMENTE: ["EM_ATENDIMENTO", "NÃO_COMPARECEU", "DESCARTADA"],
  EM_ATENDIMENTO: ["ATENDIDA"],
  ATENDIDA: [],
  NÃO_COMPARECEU: [],
  DESCARTADA: [],
};

function createDefaultAttendants(): StoredAttendant[] {
  return [
    {
      id: "att-gestor",
      name: "Ana Paula Mendes",
      username: "gestor",
      registration: "01781734",
      role: "GESTOR",
      active: true,
      password: "123456",
    },
    {
      id: "att-01",
      name: "Carlos Eduardo",
      username: "atendente1",
      registration: "01852068",
      role: "ATENDENTE",
      active: true,
      password: "123456",
    },
    {
      id: "att-02",
      name: "Mariana Costa",
      username: "atendente2",
      registration: "01792132",
      role: "ATENDENTE",
      active: true,
      password: "123456",
    },
  ];
}

function createDefaultCounters(): CounterConfig[] {
  return [
    { id: 1, label: "Guichê 01", active: true },
    { id: 2, label: "Guichê 02", active: true },
    { id: 3, label: "Guichê 03", active: true },
  ];
}

function stripPassword(attendant: StoredAttendant): Attendant {
  return {
    id: attendant.id,
    name: attendant.name,
    username: attendant.username,
    registration: attendant.registration,
    role: attendant.role,
    active: attendant.active,
  };
}

export function isWithinBusinessHours(date: Date): boolean {
  const hour = date.getHours();
  return hour >= 7 && hour < 17;
}

export class MockTicketService implements TicketService {
  private attendants: StoredAttendant[] = createDefaultAttendants();
  private currentUserId: string | null = null;
  private state: Snapshot;
  private listeners = new Set<() => void>();
  private lastWasPriority = false;
  private lastCallDay = "";
  private eventId = 0;
  private mutex: Promise<unknown> = Promise.resolve();
  private channel: BroadcastChannel | null = null;
  private persist: boolean;

  constructor(
    private now: () => Date = () => new Date(),
    private latency = 140,
    options: { persist?: boolean } = {},
  ) {
    this.persist = Boolean(options.persist);
    this.state = this.buildInitialSnapshot();

    if (this.persist && typeof window !== "undefined") {
      this.hydrateFromStorage();
      this.setupCrossTabSync();
    }
  }

  private buildInitialSnapshot(): Snapshot {
    const withinHours = isWithinBusinessHours(this.now());
    return {
      tickets: [],
      calls: [],
      attendants: this.attendants.map(stripPassword),
      counters: createDefaultCounters(),
      currentUser: null,
      available: true,
      open: true,
      scheduleMode: "manual",
      withinHours,
    };
  }

  private setupCrossTabSync() {
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = () => {
        this.hydrateFromStorage();
      };
    }

    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY) {
        this.hydrateFromStorage();
      }
    });
  }

  private hydrateFromStorage() {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (Array.isArray(parsed.attendants) && parsed.attendants.length) {
        this.attendants = parsed.attendants;
      }
      this.currentUserId = parsed.currentUserId ?? null;
      this.lastWasPriority = Boolean(parsed.lastWasPriority);
      this.lastCallDay = parsed.lastCallDay ?? "";
      this.eventId = typeof parsed.eventId === "number" ? parsed.eventId : 0;

      const currentUser = this.findCurrentUser();
      const scheduleMode = parsed.scheduleMode ?? "manual";
      const withinHours = isWithinBusinessHours(this.now());

      this.state = {
        tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
        calls: Array.isArray(parsed.calls) ? parsed.calls : [],
        attendants: this.attendants.map(stripPassword),
        counters:
          Array.isArray(parsed.counters) && parsed.counters.length
            ? parsed.counters
            : createDefaultCounters(),
        currentUser,
        available: this.state?.available ?? true,
        open: typeof parsed.open === "boolean" ? parsed.open : true,
        scheduleMode,
        withinHours,
      };
      this.listeners.forEach((listener) => listener());
    } catch {
      // Ignora estado corrompido no armazenamento local.
    }
  }

  private saveToStorage() {
    if (!this.persist || typeof window === "undefined" || !window.localStorage) {
      return;
    }
    try {
      const payload: PersistedData = {
        tickets: this.state.tickets,
        calls: this.state.calls,
        attendants: this.attendants,
        counters: this.state.counters,
        currentUserId: this.currentUserId,
        open: this.state.open,
        scheduleMode: this.state.scheduleMode,
        lastWasPriority: this.lastWasPriority,
        lastCallDay: this.lastCallDay,
        eventId: this.eventId,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      this.channel?.postMessage({ updatedAt: Date.now() });
    } catch {
      // Ignora falha de quota em modo privado.
    }
  }

  private findCurrentUser(): Attendant | null {
    if (!this.currentUserId) return null;
    const found = this.attendants.find(
      (item) => item.id === this.currentUserId && item.active,
    );
    return found ? stripPassword(found) : null;
  }

  private isServiceOpen(now: Date): boolean {
    if (!this.state.open) return false;
    if (this.state.scheduleMode === "clock") {
      return isWithinBusinessHours(now);
    }
    return true;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.mutex.then(task, task);
    this.mutex = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(patch: Partial<Snapshot>) {
    this.state = {
      ...this.state,
      ...patch,
      attendants: this.attendants.map(stripPassword),
      currentUser: this.findCurrentUser(),
      withinHours: isWithinBusinessHours(this.now()),
    };
    this.saveToStorage();
    this.listeners.forEach((listener) => listener());
  }

  private async ready() {
    if (this.latency > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latency));
    }
    if (!this.state.available) {
      throw new Error(
        "Serviço indisponível. Nenhuma operação foi realizada. Restaure a conexão e tente novamente.",
      );
    }
  }

  private assertManager() {
    const user = this.findCurrentUser();
    if (!user) {
      throw new Error("Autentique-se como gestor para realizar esta ação.");
    }
    if (user.role !== "GESTOR") {
      throw new Error(
        "Acesso restrito ao atendente com perfil adicional de gestor.",
      );
    }
    return user;
  }

  private assertCanTransition(from: TicketStatus, to: TicketStatus) {
    if (!VALID_TRANSITIONS[from]?.includes(to)) {
      throw new Error("Esta ação não é permitida no estado atual da senha.");
    }
  }

  setAvailable = (available: boolean) => {
    this.publish({ available });
  };

  setOpen = (open: boolean) => {
    const nowIso = this.now().toISOString();
    const tickets = open
      ? this.state.tickets
      : this.state.tickets.map((ticket) => {
          if (
            ["AGUARDANDO", "CHAMADA", "CHAMADA_NOVAMENTE"].includes(
              ticket.status,
            )
          ) {
            return {
              ...ticket,
              status: "DESCARTADA" as const,
              transitions: [
                ...(ticket.transitions ?? []),
                { status: "DESCARTADA" as const, at: nowIso },
              ],
            };
          }
          return ticket;
        });
    this.publish({ open, tickets });
  };

  setScheduleMode = (scheduleMode: ScheduleMode) => {
    this.publish({ scheduleMode });
  };

  async reconnect() {
    await new Promise((resolve) => setTimeout(resolve, this.latency));
    this.publish({ available: true });
  }

  resetDemo = () => {
    this.attendants = createDefaultAttendants();
    this.currentUserId = null;
    this.lastWasPriority = false;
    this.lastCallDay = "";
    this.eventId = 0;
    if (this.persist && typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    this.state = this.buildInitialSnapshot();
    this.saveToStorage();
    this.listeners.forEach((listener) => listener());
  };

  async login(username: string, password: string): Promise<Attendant> {
    return this.enqueue(async () => {
      await this.ready();
      const normalized = username.trim().toLowerCase();
      if (!normalized || !password.trim()) {
        throw new Error("Informe usuário e senha para entrar.");
      }
      const found = this.attendants.find(
        (item) => item.username.toLowerCase() === normalized,
      );
      if (!found || found.password !== password) {
        throw new Error("Usuário ou senha inválidos.");
      }
      if (!found.active) {
        throw new Error("Este agente atendente está inativo no momento.");
      }
      this.currentUserId = found.id;
      const profile = stripPassword(found);
      this.publish({ currentUser: profile });
      return profile;
    });
  }

  async logout(): Promise<void> {
    return this.enqueue(async () => {
      this.currentUserId = null;
      this.publish({ currentUser: null });
    });
  }

  async createAttendant(input: CreateAttendantInput): Promise<Attendant> {
    return this.enqueue(async () => {
      await this.ready();
      this.assertManager();

      const name = input.name.trim();
      const username = input.username.trim().toLowerCase();
      const registration = input.registration.trim();
      const password = input.password.trim();

      if (!name || !username || !registration || password.length < 4) {
        throw new Error(
          "Preencha nome, matrícula, login e senha (mínimo 4 caracteres).",
        );
      }

      if (
        this.attendants.some(
          (item) => item.username.toLowerCase() === username,
        )
      ) {
        throw new Error("Já existe um atendente com este login.");
      }

      if (
        input.role === "GESTOR" &&
        this.attendants.some((item) => item.role === "GESTOR")
      ) {
        throw new Error(
          "A especificação permite apenas um único atendente com perfil adicional de gestor.",
        );
      }

      const created: StoredAttendant = {
        id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name,
        username,
        registration,
        role: input.role,
        active: true,
        password,
      };
      this.attendants = [...this.attendants, created];
      this.publish({});
      return stripPassword(created);
    });
  }

  async toggleAttendant(id: string): Promise<Attendant> {
    return this.enqueue(async () => {
      await this.ready();
      const manager = this.assertManager();
      const target = this.attendants.find((item) => item.id === id);
      if (!target) {
        throw new Error("Atendente não encontrado.");
      }
      if (target.id === manager.id && target.active) {
        throw new Error("Não é possível desativar o único gestor ativo.");
      }
      this.attendants = this.attendants.map((item) =>
        item.id === id ? { ...item, active: !item.active } : item,
      );
      const updated = this.attendants.find((item) => item.id === id)!;
      this.publish({});
      return stripPassword(updated);
    });
  }

  async createCounter(label?: string): Promise<CounterConfig> {
    return this.enqueue(async () => {
      await this.ready();
      this.assertManager();
      const nextId =
        this.state.counters.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      const counter: CounterConfig = {
        id: nextId,
        label: label?.trim() || `Guichê ${String(nextId).padStart(2, "0")}`,
        active: true,
      };
      this.publish({ counters: [...this.state.counters, counter] });
      return counter;
    });
  }

  async toggleCounter(id: number): Promise<CounterConfig> {
    return this.enqueue(async () => {
      await this.ready();
      this.assertManager();
      const target = this.state.counters.find((item) => item.id === id);
      if (!target) {
        throw new Error("Guichê não encontrado.");
      }
      if (
        target.active &&
        this.state.tickets.some(
          (ticket) =>
            ticket.counter === id &&
            ["CHAMADA", "CHAMADA_NOVAMENTE", "EM_ATENDIMENTO"].includes(
              ticket.status,
            ),
        )
      ) {
        throw new Error(
          "Conclua a senha em andamento neste guichê antes de desativá-lo.",
        );
      }
      const activeCount = this.state.counters.filter((c) => c.active).length;
      if (target.active && activeCount <= 1) {
        throw new Error("Mantenha pelo menos um guichê ativo.");
      }
      const counters = this.state.counters.map((item) =>
        item.id === id ? { ...item, active: !item.active } : item,
      );
      this.publish({ counters });
      return counters.find((item) => item.id === id)!;
    });
  }

  async issue(type: TicketType): Promise<Ticket> {
    return this.enqueue(async () => {
      await this.ready();
      const now = this.now();
      if (!this.isServiceOpen(now)) {
        throw new Error(
          "Expediente encerrado. A emissão está disponível das 7h às 17h.",
        );
      }
      const day = [
        String(now.getFullYear()).slice(-2),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("");
      const prefix = `${day}-${type}`;
      const sequence =
        this.state.tickets.filter((ticket) => ticket.id.startsWith(prefix))
          .length + 1;
      if (sequence > 999) {
        throw new Error(
          "Limite diário da sequência atingido. Procure a recepção.",
        );
      }
      const issuedAt = now.toISOString();
      this.assertCanTransition("EMITIDA", "AGUARDANDO");
      const ticket: Ticket = {
        id: `${prefix}${String(sequence).padStart(3, "0")}`,
        type,
        status: "AGUARDANDO",
        issuedAt,
        transitions: [
          { status: "EMITIDA", at: issuedAt },
          { status: "AGUARDANDO", at: issuedAt },
        ],
      };
      this.publish({ tickets: [...this.state.tickets, ticket] });
      return ticket;
    });
  }

  async callNext(counter: number): Promise<Ticket> {
    return this.enqueue(async () => {
      await this.ready();
      const now = this.now();
      if (!this.isServiceOpen(now)) {
        throw new Error(
          "Expediente encerrado. Conclua apenas os atendimentos já iniciados.",
        );
      }
      const counterEntry = this.state.counters.find(
        (item) => item.id === counter && item.active,
      );
      if (!counterEntry) {
        throw new Error("Guichê inválido.");
      }
      if (
        this.state.tickets.some(
          (ticket) =>
            ticket.counter === counter &&
            ["CHAMADA", "CHAMADA_NOVAMENTE", "EM_ATENDIMENTO"].includes(
              ticket.status,
            ),
        )
      ) {
        throw new Error("Conclua a senha atual antes de chamar a próxima.");
      }

      const todayKey = toLocalDateKey(now.toISOString());
      if (this.lastCallDay && this.lastCallDay !== todayKey) {
        this.lastWasPriority = false;
      }

      const waiting = this.state.tickets.filter(
        (ticket) => ticket.status === "AGUARDANDO",
      );
      const priority = waiting.find((ticket) => ticket.type === "SP");
      const regular =
        waiting.find((ticket) => ticket.type === "SE") ??
        waiting.find((ticket) => ticket.type === "SG");
      const next = this.lastWasPriority
        ? (regular ?? priority)
        : (priority ?? regular);
      if (!next) {
        throw new Error("Nenhuma senha aguardando.");
      }

      this.assertCanTransition(next.status, "CHAMADA");
      this.lastWasPriority = next.type === "SP";
      this.lastCallDay = todayKey;

      const at = now.toISOString();
      const operator = this.findCurrentUser();
      const attendantName = operator?.name ?? "Operador de guichê";

      const updated: Ticket = {
        ...next,
        counter,
        attendantId: operator?.id,
        attendantName,
        status: "CHAMADA",
        firstCallAt: at,
        transitions: [
          ...(next.transitions ?? []),
          { status: "CHAMADA", at, attendantName, counter },
        ],
      };

      this.publish({
        tickets: this.state.tickets.map((ticket) =>
          ticket.id === next.id ? updated : ticket,
        ),
        calls: [
          {
            id: ++this.eventId,
            ticketId: next.id,
            type: next.type,
            counter,
            at,
            recall: false,
            attendantName,
          },
          ...this.state.calls,
        ].slice(0, 5),
      });
      return updated;
    });
  }

  async act(id: string, action: TicketAction): Promise<Ticket> {
    return this.enqueue(async () => {
      await this.ready();
      const ticket = this.state.tickets.find((item) => item.id === id);
      if (!ticket) {
        throw new Error("Senha não encontrada.");
      }
      const at = this.now().toISOString();
      const operator = this.findCurrentUser();
      const attendantName =
        operator?.name ?? ticket.attendantName ?? "Operador de guichê";

      let nextStatus: TicketStatus;
      let patch: Partial<Ticket>;

      if (action === "recall" && ticket.status === "CHAMADA") {
        nextStatus = "CHAMADA_NOVAMENTE";
        patch = { status: nextStatus, secondCallAt: at, attendantName };
      } else if (
        action === "start" &&
        ["CHAMADA", "CHAMADA_NOVAMENTE"].includes(ticket.status)
      ) {
        nextStatus = "EM_ATENDIMENTO";
        patch = { status: nextStatus, startedAt: at, attendantName };
      } else if (action === "finish" && ticket.status === "EM_ATENDIMENTO") {
        nextStatus = "ATENDIDA";
        patch = { status: nextStatus, finishedAt: at, attendantName };
      } else if (
        action === "absent" &&
        ticket.status === "CHAMADA_NOVAMENTE"
      ) {
        nextStatus = "NÃO_COMPARECEU";
        patch = { status: nextStatus, attendantName };
      } else {
        throw new Error("Esta ação não é permitida no estado atual da senha.");
      }

      this.assertCanTransition(ticket.status, nextStatus);

      const updated: Ticket = {
        ...ticket,
        ...patch,
        transitions: [
          ...(ticket.transitions ?? []),
          {
            status: nextStatus,
            at,
            attendantName,
            counter: ticket.counter,
          },
        ],
      };

      this.publish({
        tickets: this.state.tickets.map((item) =>
          item.id === id ? updated : item,
        ),
        calls:
          action === "recall"
            ? [
                {
                  id: ++this.eventId,
                  ticketId: id,
                  type: ticket.type,
                  counter: ticket.counter!,
                  at,
                  recall: true,
                  attendantName,
                },
                ...this.state.calls,
              ].slice(0, 5)
            : this.state.calls,
      });
      return updated;
    });
  }

  getReports = (
    period: ReportPeriod,
    referenceDate: string = getTodayDateKey(this.now()),
  ): ReportBundle => {
    return buildReports(this.state.tickets, period, referenceDate);
  };

  async simulateBatch(count = 20): Promise<Ticket[]> {
    return this.enqueue(async () => {
      await this.ready();
      const baseNow = this.now();
      const dayStart = new Date(
        baseNow.getFullYear(),
        baseNow.getMonth(),
        baseNow.getDate(),
        8,
        0,
        0,
      );
      const dayCode = [
        String(dayStart.getFullYear()).slice(-2),
        String(dayStart.getMonth() + 1).padStart(2, "0"),
        String(dayStart.getDate()).padStart(2, "0"),
      ].join("");

      const activeCounters = this.state.counters.filter((c) => c.active);
      const activeAttendants = this.attendants.filter((a) => a.active);
      const sequenceByType: Record<TicketType, number> = {
        SP: this.state.tickets.filter((t) => t.id.startsWith(`${dayCode}-SP`))
          .length,
        SG: this.state.tickets.filter((t) => t.id.startsWith(`${dayCode}-SG`))
          .length,
        SE: this.state.tickets.filter((t) => t.id.startsWith(`${dayCode}-SE`))
          .length,
      };

      const pattern: TicketType[] = ["SP", "SE", "SP", "SG", "SG", "SE"];
      const absentCount = Math.max(1, Math.round(count * 0.05));
      const created: Ticket[] = [];
      let cursorMs = dayStart.getTime();

      for (let index = 0; index < count; index++) {
        const type = pattern[index % pattern.length];
        sequenceByType[type] += 1;
        const id = `${dayCode}-${type}${String(sequenceByType[type]).padStart(3, "0")}`;

        const issuedAt = new Date(cursorMs).toISOString();
        const waitSec = 60 + (index % 4) * 45;
        const firstCallAt = new Date(cursorMs + waitSec * 1000).toISOString();
        const counter =
          activeCounters[index % activeCounters.length]?.id ?? 1;
        const attendant =
          activeAttendants[index % activeAttendants.length] ??
          this.attendants[0];

        const isAbsent =
          index === count - 1 || (index > 0 && index < absentCount);

        if (isAbsent) {
          const secondCallAt = new Date(
            cursorMs + (waitSec + 45) * 1000,
          ).toISOString();
          created.push({
            id,
            type,
            status: "NÃO_COMPARECEU",
            issuedAt,
            counter,
            attendantId: attendant.id,
            attendantName: attendant.name,
            firstCallAt,
            secondCallAt,
            transitions: [
              { status: "EMITIDA", at: issuedAt },
              { status: "AGUARDANDO", at: issuedAt },
              {
                status: "CHAMADA",
                at: firstCallAt,
                attendantName: attendant.name,
                counter,
              },
              {
                status: "CHAMADA_NOVAMENTE",
                at: secondCallAt,
                attendantName: attendant.name,
                counter,
              },
              {
                status: "NÃO_COMPARECEU",
                at: secondCallAt,
                attendantName: attendant.name,
                counter,
              },
            ],
          });
        } else {
          const startedMs = cursorMs + (waitSec + 20) * 1000;
          const startedAt = new Date(startedMs).toISOString();
          let durationMin = 5;
          if (type === "SP") {
            durationMin = 10 + ((index * 3) % 11);
          } else if (type === "SG") {
            durationMin = 2 + ((index * 2) % 7);
          } else {
            durationMin = index % 20 === 0 ? 5 : 1;
          }
          const durationSec = durationMin * 60;
          const finishedAt = new Date(
            startedMs + durationSec * 1000,
          ).toISOString();

          created.push({
            id,
            type,
            status: "ATENDIDA",
            issuedAt,
            counter,
            attendantId: attendant.id,
            attendantName: attendant.name,
            firstCallAt,
            startedAt,
            finishedAt,
            effectiveDurationSec: durationSec,
            transitions: [
              { status: "EMITIDA", at: issuedAt },
              { status: "AGUARDANDO", at: issuedAt },
              {
                status: "CHAMADA",
                at: firstCallAt,
                attendantName: attendant.name,
                counter,
              },
              {
                status: "EM_ATENDIMENTO",
                at: startedAt,
                attendantName: attendant.name,
                counter,
              },
              {
                status: "ATENDIDA",
                at: finishedAt,
                attendantName: attendant.name,
                counter,
              },
            ],
          });
        }

        cursorMs += 4 * 60 * 1000;
      }

      const recentCalls = created.slice(-5).reverse().map((ticket) => ({
        id: ++this.eventId,
        ticketId: ticket.id,
        type: ticket.type,
        counter: ticket.counter ?? 1,
        at: ticket.secondCallAt ?? ticket.firstCallAt ?? ticket.issuedAt,
        recall: Boolean(ticket.secondCallAt),
        attendantName: ticket.attendantName,
      }));

      this.publish({
        tickets: [...this.state.tickets, ...created],
        calls: [...recentCalls, ...this.state.calls].slice(0, 5),
      });
      return created;
    });
  }
}

export class ApiTicketService implements TicketService {
  private fallback = new MockTicketService(() => new Date(), 0, {
    persist: true,
  });
  private state: Snapshot;
  private listeners = new Set<() => void>();
  private token: string | null = null;

  constructor(
    private readonly apiRoot = "http://localhost:3001/api",
    private readonly pollMs = 2000,
  ) {
    this.state = {
      ...this.fallback.getSnapshot(),
      available: true,
      open: true,
    };
    if (typeof window !== "undefined") {
      this.token = window.sessionStorage.getItem("nassautickets:token");
      void this.refresh();
      window.setInterval(() => {
        void this.refresh();
      }, this.pollMs);
    }
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(patch: Partial<Snapshot>) {
    this.state = {
      ...this.state,
      ...patch,
      withinHours: isWithinBusinessHours(new Date()),
    };
    this.listeners.forEach((listener) => listener());
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    const response = await fetch(`${this.apiRoot}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init?.headers ?? {}),
      },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        payload?.error ?? payload?.message ?? "Operação indisponível.",
      );
    }
    return payload as T;
  }

  private async refresh() {
    try {
      const snapshot = await this.request<Partial<Snapshot>>("/tickets/snapshot");
      this.emit({
        tickets: snapshot.tickets ?? [],
        calls: snapshot.calls ?? [],
        available: snapshot.available ?? true,
        open: snapshot.open ?? true,
      });
    } catch {
      this.emit({
        available: false,
      });
    }
  }

  async issue(type: TicketType): Promise<Ticket> {
    const ticket = await this.request<Ticket>("/tickets/emissao", {
      method: "POST",
      body: JSON.stringify({ tipo: type }),
    });
    await this.refresh();
    return ticket;
  }

  async callNext(counter: number): Promise<Ticket> {
    const attendantNumericId = Number(this.state.currentUser?.id) || 1;
    const ticket = await this.request<Ticket>("/tickets/chamar-proximo", {
      method: "POST",
      body: JSON.stringify({
        guiche_id: counter,
        atendente_id: attendantNumericId,
      }),
    });
    await this.refresh();
    return ticket;
  }

  async act(id: string, action: TicketAction): Promise<Ticket> {
    const match = this.state.tickets.find((ticket) => ticket.id === id);
    const databaseId = match?.databaseId ?? Number(id);
    if (!Number.isFinite(databaseId) || databaseId <= 0) {
      throw new Error("Senha não encontrada.");
    }
    const attendantNumericId = Number(this.state.currentUser?.id) || 1;
    const ticket = await this.request<Ticket>(`/tickets/${databaseId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ acao: action, atendente_id: attendantNumericId }),
    });
    await this.refresh();
    return ticket;
  }

  async login(username: string, password: string): Promise<Attendant> {
    try {
      const email = username.includes("@")
        ? username
        : `${username.trim().toLowerCase()}@nassau.com`;
      const res = await this.request<{
        token?: string;
        user?: { id?: number | string; nome?: string; name?: string; email?: string; perfil?: string; role?: string };
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, senha: password, password }),
      });
      if (res.token && typeof window !== "undefined") {
        this.token = res.token;
        window.sessionStorage.setItem("nassautickets:token", res.token);
      }
      const role =
        (res.user?.perfil ?? res.user?.role ?? "").toUpperCase() === "GESTOR"
          ? "GESTOR"
          : "ATENDENTE";
      const profile: Attendant = {
        id: String(res.user?.id ?? "1"),
        name: res.user?.nome ?? res.user?.name ?? username,
        username: username.trim().toLowerCase(),
        registration: "API",
        role,
        active: true,
      };
      this.emit({ currentUser: profile });
      return profile;
    } catch {
      const localUser = await this.fallback.login(username, password);
      this.emit({
        currentUser: localUser,
        attendants: this.fallback.getSnapshot().attendants,
      });
      return localUser;
    }
  }

  async logout(): Promise<void> {
    this.token = null;
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("nassautickets:token");
    }
    await this.fallback.logout();
    this.emit({ currentUser: null });
  }

  async createAttendant(input: CreateAttendantInput): Promise<Attendant> {
    const created = await this.fallback.createAttendant(input);
    this.emit({ attendants: this.fallback.getSnapshot().attendants });
    return created;
  }

  async toggleAttendant(id: string): Promise<Attendant> {
    const updated = await this.fallback.toggleAttendant(id);
    this.emit({ attendants: this.fallback.getSnapshot().attendants });
    return updated;
  }

  async createCounter(label?: string): Promise<CounterConfig> {
    const created = await this.fallback.createCounter(label);
    this.emit({ counters: this.fallback.getSnapshot().counters });
    return created;
  }

  async toggleCounter(id: number): Promise<CounterConfig> {
    const updated = await this.fallback.toggleCounter(id);
    this.emit({ counters: this.fallback.getSnapshot().counters });
    return updated;
  }

  getReports = (
    period: ReportPeriod,
    referenceDate: string = getTodayDateKey(),
  ): ReportBundle => {
    return buildReports(this.state.tickets, period, referenceDate);
  };

  async simulateBatch(count = 20): Promise<Ticket[]> {
    const created = await this.fallback.simulateBatch(count);
    this.emit({
      tickets: [...this.state.tickets, ...created],
      calls: this.fallback.getSnapshot().calls,
    });
    return created;
  }

  setAvailable = (available: boolean) => {
    this.emit({ available });
  };

  setOpen = (open: boolean) => {
    this.emit({ open });
  };

  setScheduleMode = (scheduleMode: ScheduleMode) => {
    this.emit({ scheduleMode });
  };

  async reconnect(): Promise<void> {
    await this.refresh();
  }

  resetDemo = () => {
    this.fallback.resetDemo();
    void this.refresh();
  };
}

const envMeta =
  typeof import.meta !== "undefined"
    ? (import.meta as unknown as {
        env?: { MODE?: string; VITE_API_URL?: string };
      }).env
    : undefined;

const isTestEnv = envMeta?.MODE === "test";
const apiUrl = envMeta?.VITE_API_URL?.trim();

function normalizeApiRoot(raw: string): string {
  const clean = raw.replace(/\/$/, "");
  return clean.endsWith("/api") ? clean : `${clean}/api`;
}

export const ticketService: TicketService =
  !isTestEnv && apiUrl
    ? new ApiTicketService(normalizeApiRoot(apiUrl))
    : new MockTicketService(() => new Date(), 140, {
        persist: !isTestEnv,
      });
