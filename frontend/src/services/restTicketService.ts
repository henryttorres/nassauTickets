import { buildReports, getTodayDateKey } from "./reportBuilder";
import type { TicketService } from "./ticketService";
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
  TicketType,
} from "../types/ticket";

const DEFAULT_SNAPSHOT: Snapshot = {
  tickets: [],
  calls: [],
  attendants: [],
  counters: [
    { id: 1, label: "Guichê 01", active: true },
    { id: 2, label: "Guichê 02", active: true },
    { id: 3, label: "Guichê 03", active: true },
  ],
  currentUser: null,
  available: true,
  open: true,
  scheduleMode: "clock",
  withinHours: true,
};

export class RestTicketService implements TicketService {
  private state: Snapshot = DEFAULT_SNAPSHOT;
  private listeners = new Set<() => void>();
  private token: string | null = null;

  constructor(private baseUrl: string) {
    if (typeof window !== "undefined") {
      this.token = window.sessionStorage.getItem("nassautickets:token");
      void this.refreshSnapshot();
      window.setInterval(() => {
        void this.refreshSnapshot();
      }, 4000);
    }
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(next: Snapshot) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    try {
      const headers = new Headers(init.headers);
      headers.set("Content-Type", "application/json");
      if (this.token) {
        headers.set("Authorization", `Bearer ${this.token}`);
      }
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers,
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      } & T;
      if (!response.ok) {
        if (response.status >= 500) {
          this.publish({ ...this.state, available: false });
        }
        throw new Error(
          data.error || "Falha ao comunicar com a API do nassauTickets.",
        );
      }
      return data;
    } catch (cause) {
      if (cause instanceof TypeError) {
        this.publish({ ...this.state, available: false });
        throw new Error(
          "Falha de conexão com o backend. O painel exibirá os últimos dados recebidos.",
        );
      }
      throw cause;
    }
  }

  async refreshSnapshot() {
    try {
      const snapshot = await this.request<Snapshot>("/api/snapshot");
      this.publish({ ...snapshot, available: true });
    } catch {
      this.publish({ ...this.state, available: false });
    }
  }

  async issue(type: TicketType): Promise<Ticket> {
    const ticket = await this.request<Ticket>("/api/tickets", {
      method: "POST",
      body: JSON.stringify({ type }),
    });
    await this.refreshSnapshot();
    return ticket;
  }

  async callNext(counter: number): Promise<Ticket> {
    const ticket = await this.request<Ticket>("/api/tickets/call-next", {
      method: "POST",
      body: JSON.stringify({ counter }),
    });
    await this.refreshSnapshot();
    return ticket;
  }

  async act(id: string, action: TicketAction): Promise<Ticket> {
    const ticket = await this.request<Ticket>(`/api/tickets/${id}/actions`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    await this.refreshSnapshot();
    return ticket;
  }

  async login(username: string, password: string): Promise<Attendant> {
    const res = await this.request<{ user: Attendant; token?: string }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
    );
    if (res.token && typeof window !== "undefined") {
      this.token = res.token;
      window.sessionStorage.setItem("nassautickets:token", res.token);
    }
    await this.refreshSnapshot();
    return res.user;
  }

  async logout(): Promise<void> {
    await this.request("/api/auth/logout", { method: "POST" }).catch(
      () => undefined,
    );
    this.token = null;
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("nassautickets:token");
    }
    await this.refreshSnapshot();
  }

  async createAttendant(input: CreateAttendantInput): Promise<Attendant> {
    const created = await this.request<Attendant>("/api/attendants", {
      method: "POST",
      body: JSON.stringify(input),
    });
    await this.refreshSnapshot();
    return created;
  }

  async toggleAttendant(id: string): Promise<Attendant> {
    const updated = await this.request<Attendant>(
      `/api/attendants/${id}/toggle`,
      { method: "PATCH" },
    );
    await this.refreshSnapshot();
    return updated;
  }

  async createCounter(label?: string): Promise<CounterConfig> {
    const created = await this.request<CounterConfig>("/api/counters", {
      method: "POST",
      body: JSON.stringify({ label }),
    });
    await this.refreshSnapshot();
    return created;
  }

  async toggleCounter(id: number): Promise<CounterConfig> {
    const updated = await this.request<CounterConfig>(
      `/api/counters/${id}/toggle`,
      { method: "PATCH" },
    );
    await this.refreshSnapshot();
    return updated;
  }

  getReports = (
    period: ReportPeriod,
    referenceDate: string = getTodayDateKey(),
  ): ReportBundle => {
    return buildReports(this.state.tickets, period, referenceDate);
  };

  async simulateBatch(count = 20): Promise<Ticket[]> {
    const tickets = await this.request<Ticket[]>("/api/tickets/simulate", {
      method: "POST",
      body: JSON.stringify({ count }),
    });
    await this.refreshSnapshot();
    return tickets;
  }

  setAvailable = (available: boolean) => {
    this.publish({ ...this.state, available });
  };

  setOpen = (open: boolean) => {
    void this.request("/api/schedule/open", {
      method: "PATCH",
      body: JSON.stringify({ open }),
    }).then(() => this.refreshSnapshot());
  };

  setScheduleMode = (scheduleMode: ScheduleMode) => {
    void this.request("/api/schedule/mode", {
      method: "PATCH",
      body: JSON.stringify({ scheduleMode }),
    }).then(() => this.refreshSnapshot());
  };

  async reconnect(): Promise<void> {
    await this.refreshSnapshot();
  }

  resetDemo = () => {
    void this.request("/api/demo/reset", { method: "POST" }).then(() =>
      this.refreshSnapshot(),
    );
  };
}
