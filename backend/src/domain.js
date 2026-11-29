import fs from "node:fs";
import path from "node:path";

const VALID_TRANSITIONS = {
  EMITIDA: ["AGUARDANDO"],
  AGUARDANDO: ["CHAMADA", "DESCARTADA"],
  CHAMADA: ["CHAMADA_NOVAMENTE", "EM_ATENDIMENTO", "DESCARTADA"],
  CHAMADA_NOVAMENTE: ["EM_ATENDIMENTO", "NÃO_COMPARECEU", "DESCARTADA"],
  EM_ATENDIMENTO: ["ATENDIDA"],
  ATENDIDA: [],
  NÃO_COMPARECEU: [],
  DESCARTADA: [],
};

function defaultAttendants() {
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

function defaultCounters() {
  return [
    { id: 1, label: "Guichê 01", active: true },
    { id: 2, label: "Guichê 02", active: true },
    { id: 3, label: "Guichê 03", active: true },
  ];
}

function stripPassword(attendant) {
  const { password: _removed, ...safe } = attendant;
  return safe;
}

export function toLocalDateKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function isWithinBusinessHours(date) {
  const hour = date.getHours();
  return hour >= 7 && hour < 17;
}

export class TicketDomainService {
  constructor({ dataFile = null, now = () => new Date() } = {}) {
    this.dataFile = dataFile;
    this.now = now;
    this.mutex = Promise.resolve();
    this.sessions = new Map();
    this.resetState();
    this.loadFromDisk();
  }

  resetState() {
    this.state = {
      tickets: [],
      calls: [],
      attendants: defaultAttendants(),
      counters: defaultCounters(),
      open: true,
      scheduleMode: "manual",
      lastWasPriority: false,
      lastCallDay: "",
      eventId: 0,
    };
  }

  loadFromDisk() {
    if (!this.dataFile || !fs.existsSync(this.dataFile)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.dataFile, "utf-8"));
      this.state = { ...this.state, ...parsed };
    } catch {
      // Mantém estado inicial caso o arquivo esteja inválido.
    }
  }

  saveToDisk() {
    if (!this.dataFile) return;
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
    fs.writeFileSync(this.dataFile, JSON.stringify(this.state, null, 2));
  }

  enqueue(task) {
    const run = this.mutex.then(task, task);
    this.mutex = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  getUserFromToken(token) {
    if (!token) return null;
    const userId = this.sessions.get(token);
    if (!userId) return null;
    const found = this.state.attendants.find(
      (item) => item.id === userId && item.active,
    );
    return found ? stripPassword(found) : null;
  }

  getSnapshot(token = null) {
    return {
      tickets: this.state.tickets,
      calls: this.state.calls,
      attendants: this.state.attendants.map(stripPassword),
      counters: this.state.counters,
      currentUser: this.getUserFromToken(token),
      available: true,
      open: this.state.open,
      scheduleMode: this.state.scheduleMode,
      withinHours: isWithinBusinessHours(this.now()),
    };
  }

  isServiceOpen(now) {
    if (!this.state.open) return false;
    if (this.state.scheduleMode === "clock") {
      return isWithinBusinessHours(now);
    }
    return true;
  }

  assertCanTransition(from, to) {
    if (!VALID_TRANSITIONS[from]?.includes(to)) {
      const error = new Error(
        "Esta ação não é permitida no estado atual da senha.",
      );
      error.status = 400;
      throw error;
    }
  }

  assertManager(token) {
    const user = this.getUserFromToken(token);
    if (!user) {
      const error = new Error("Autentique-se para continuar.");
      error.status = 401;
      throw error;
    }
    if (user.role !== "GESTOR") {
      const error = new Error(
        "Acesso restrito ao atendente com perfil adicional de gestor.",
      );
      error.status = 403;
      throw error;
    }
    return user;
  }

  async login(username, password) {
    return this.enqueue(async () => {
      const normalized = String(username || "")
        .trim()
        .toLowerCase();
      const found = this.state.attendants.find(
        (item) => item.username.toLowerCase() === normalized,
      );
      if (!found || found.password !== String(password || "")) {
        const error = new Error("Usuário ou senha inválidos.");
        error.status = 401;
        throw error;
      }
      if (!found.active) {
        const error = new Error("Este agente atendente está inativo.");
        error.status = 403;
        throw error;
      }
      const token = `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      this.sessions.set(token, found.id);
      return { user: stripPassword(found), token };
    });
  }

  async logout(token) {
    if (token) this.sessions.delete(token);
  }

  async issue(type) {
    return this.enqueue(async () => {
      if (!["SP", "SG", "SE"].includes(type)) {
        const error = new Error("Tipo de senha inválido.");
        error.status = 400;
        throw error;
      }
      const now = this.now();
      if (!this.isServiceOpen(now)) {
        const error = new Error(
          "Expediente encerrado. A emissão está disponível das 7h às 17h.",
        );
        error.status = 409;
        throw error;
      }
      const day = [
        String(now.getFullYear()).slice(-2),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("");
      const prefix = `${day}-${type}`;
      const sequence =
        this.state.tickets.filter((t) => t.id.startsWith(prefix)).length + 1;
      if (sequence > 999) {
        const error = new Error("Limite diário da sequência atingido.");
        error.status = 409;
        throw error;
      }
      const issuedAt = now.toISOString();
      this.assertCanTransition("EMITIDA", "AGUARDANDO");
      const ticket = {
        id: `${prefix}${String(sequence).padStart(3, "0")}`,
        type,
        status: "AGUARDANDO",
        issuedAt,
        transitions: [
          { status: "EMITIDA", at: issuedAt },
          { status: "AGUARDANDO", at: issuedAt },
        ],
      };
      this.state.tickets.push(ticket);
      this.saveToDisk();
      return ticket;
    });
  }

  async callNext(counter, token = null) {
    return this.enqueue(async () => {
      const now = this.now();
      if (!this.isServiceOpen(now)) {
        const error = new Error(
          "Expediente encerrado. Conclua apenas os atendimentos já iniciados.",
        );
        error.status = 409;
        throw error;
      }
      const counterObj = this.state.counters.find(
        (c) => c.id === Number(counter) && c.active,
      );
      if (!counterObj) {
        const error = new Error("Guichê inválido.");
        error.status = 400;
        throw error;
      }
      if (
        this.state.tickets.some(
          (t) =>
            t.counter === counterObj.id &&
            ["CHAMADA", "CHAMADA_NOVAMENTE", "EM_ATENDIMENTO"].includes(
              t.status,
            ),
        )
      ) {
        const error = new Error(
          "Conclua a senha atual antes de chamar a próxima.",
        );
        error.status = 409;
        throw error;
      }

      const todayKey = toLocalDateKey(now.toISOString());
      if (this.state.lastCallDay && this.state.lastCallDay !== todayKey) {
        this.state.lastWasPriority = false;
      }

      const waiting = this.state.tickets.filter(
        (t) => t.status === "AGUARDANDO",
      );
      const priority = waiting.find((t) => t.type === "SP");
      const regular =
        waiting.find((t) => t.type === "SE") ??
        waiting.find((t) => t.type === "SG");
      const next = this.state.lastWasPriority
        ? (regular ?? priority)
        : (priority ?? regular);
      if (!next) {
        const error = new Error("Nenhuma senha aguardando.");
        error.status = 404;
        throw error;
      }

      this.assertCanTransition(next.status, "CHAMADA");
      this.state.lastWasPriority = next.type === "SP";
      this.state.lastCallDay = todayKey;

      const at = now.toISOString();
      const operator = this.getUserFromToken(token);
      const attendantName = operator?.name ?? "Operador de guichê";

      next.counter = counterObj.id;
      next.attendantId = operator?.id;
      next.attendantName = attendantName;
      next.status = "CHAMADA";
      next.firstCallAt = at;
      next.transitions.push({
        status: "CHAMADA",
        at,
        attendantName,
        counter: counterObj.id,
      });

      this.state.calls = [
        {
          id: ++this.state.eventId,
          ticketId: next.id,
          type: next.type,
          counter: counterObj.id,
          at,
          recall: false,
          attendantName,
        },
        ...this.state.calls,
      ].slice(0, 5);

      this.saveToDisk();
      return next;
    });
  }

  async act(id, action, token = null) {
    return this.enqueue(async () => {
      const ticket = this.state.tickets.find((t) => t.id === id);
      if (!ticket) {
        const error = new Error("Senha não encontrada.");
        error.status = 404;
        throw error;
      }

      const at = this.now().toISOString();
      const operator = this.getUserFromToken(token);
      const attendantName =
        operator?.name ?? ticket.attendantName ?? "Operador de guichê";

      let nextStatus;
      if (action === "recall" && ticket.status === "CHAMADA") {
        nextStatus = "CHAMADA_NOVAMENTE";
        ticket.secondCallAt = at;
      } else if (
        action === "start" &&
        ["CHAMADA", "CHAMADA_NOVAMENTE"].includes(ticket.status)
      ) {
        nextStatus = "EM_ATENDIMENTO";
        ticket.startedAt = at;
      } else if (action === "finish" && ticket.status === "EM_ATENDIMENTO") {
        nextStatus = "ATENDIDA";
        ticket.finishedAt = at;
      } else if (
        action === "absent" &&
        ticket.status === "CHAMADA_NOVAMENTE"
      ) {
        nextStatus = "NÃO_COMPARECEU";
      } else {
        const error = new Error(
          "Esta ação não é permitida no estado atual da senha.",
        );
        error.status = 400;
        throw error;
      }

      this.assertCanTransition(ticket.status, nextStatus);
      ticket.status = nextStatus;
      ticket.attendantName = attendantName;
      ticket.transitions.push({
        status: nextStatus,
        at,
        attendantName,
        counter: ticket.counter,
      });

      if (action === "recall") {
        this.state.calls = [
          {
            id: ++this.state.eventId,
            ticketId: ticket.id,
            type: ticket.type,
            counter: ticket.counter,
            at,
            recall: true,
            attendantName,
          },
          ...this.state.calls,
        ].slice(0, 5);
      }

      this.saveToDisk();
      return ticket;
    });
  }

  async createAttendant(input, token) {
    return this.enqueue(async () => {
      this.assertManager(token);
      const name = String(input.name || "").trim();
      const username = String(input.username || "")
        .trim()
        .toLowerCase();
      const registration = String(input.registration || "").trim();
      const password = String(input.password || "").trim();
      const role = input.role === "GESTOR" ? "GESTOR" : "ATENDENTE";

      if (!name || !username || !registration || password.length < 4) {
        const error = new Error(
          "Preencha nome, matrícula, login e senha (mínimo 4 caracteres).",
        );
        error.status = 400;
        throw error;
      }
      if (
        this.state.attendants.some(
          (a) => a.username.toLowerCase() === username,
        )
      ) {
        const error = new Error("Já existe um atendente com este login.");
        error.status = 409;
        throw error;
      }
      if (
        role === "GESTOR" &&
        this.state.attendants.some((a) => a.role === "GESTOR")
      ) {
        const error = new Error(
          "A especificação permite apenas um único atendente com perfil adicional de gestor.",
        );
        error.status = 409;
        throw error;
      }

      const created = {
        id: `att-${Date.now()}`,
        name,
        username,
        registration,
        role,
        active: true,
        password,
      };
      this.state.attendants.push(created);
      this.saveToDisk();
      return stripPassword(created);
    });
  }

  async toggleAttendant(id, token) {
    return this.enqueue(async () => {
      const manager = this.assertManager(token);
      const target = this.state.attendants.find((a) => a.id === id);
      if (!target) {
        const error = new Error("Atendente não encontrado.");
        error.status = 404;
        throw error;
      }
      if (target.id === manager.id && target.active) {
        const error = new Error(
          "Não é possível desativar o único gestor ativo.",
        );
        error.status = 409;
        throw error;
      }
      target.active = !target.active;
      this.saveToDisk();
      return stripPassword(target);
    });
  }

  async createCounter(label, token) {
    return this.enqueue(async () => {
      this.assertManager(token);
      const nextId =
        this.state.counters.reduce((max, item) => Math.max(max, item.id), 0) +
        1;
      const counter = {
        id: nextId,
        label:
          String(label || "").trim() ||
          `Guichê ${String(nextId).padStart(2, "0")}`,
        active: true,
      };
      this.state.counters.push(counter);
      this.saveToDisk();
      return counter;
    });
  }

  async toggleCounter(id, token) {
    return this.enqueue(async () => {
      this.assertManager(token);
      const target = this.state.counters.find((c) => c.id === Number(id));
      if (!target) {
        const error = new Error("Guichê não encontrado.");
        error.status = 404;
        throw error;
      }
      const activeCount = this.state.counters.filter((c) => c.active).length;
      if (target.active && activeCount <= 1) {
        const error = new Error("Mantenha pelo menos um guichê ativo.");
        error.status = 409;
        throw error;
      }
      target.active = !target.active;
      this.saveToDisk();
      return target;
    });
  }

  setOpen(open) {
    const nowIso = this.now().toISOString();
    this.state.open = Boolean(open);
    if (!this.state.open) {
      this.state.tickets = this.state.tickets.map((ticket) => {
        if (
          ["AGUARDANDO", "CHAMADA", "CHAMADA_NOVAMENTE"].includes(ticket.status)
        ) {
          return {
            ...ticket,
            status: "DESCARTADA",
            transitions: [
              ...(ticket.transitions || []),
              { status: "DESCARTADA", at: nowIso },
            ],
          };
        }
        return ticket;
      });
    }
    this.saveToDisk();
  }

  setScheduleMode(mode) {
    this.state.scheduleMode = mode === "clock" ? "clock" : "manual";
    this.saveToDisk();
  }
}
