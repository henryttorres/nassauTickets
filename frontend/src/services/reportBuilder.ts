import {
  TM_TARGETS,
  ticketTypes,
  type AttendantPerformance,
  type AuditReportRow,
  type CounterPerformance,
  type DetailedTicketRow,
  type PrioritySummary,
  type ReportBundle,
  type ReportPeriod,
  type Ticket,
  type TicketType,
} from "../types/ticket";

export function toLocalDateKey(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayMonthKey(now: Date = new Date()): string {
  return getTodayDateKey(now).slice(0, 7);
}

export function formatTime(isoDate?: string): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDateTime(isoDate?: string): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) {
    return `${Math.round(minutes * 60)} s`;
  }
  return `${minutes.toFixed(1).replace(".", ",")} min`;
}

export function getTicketServiceMinutes(ticket: Ticket): number | null {
  if (ticket.status !== "ATENDIDA") return null;
  if (typeof ticket.effectiveDurationSec === "number") {
    return ticket.effectiveDurationSec / 60;
  }
  if (!ticket.startedAt || !ticket.finishedAt) return null;
  const diffMs =
    new Date(ticket.finishedAt).getTime() - new Date(ticket.startedAt).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return null;
  return diffMs / 60000;
}

export function getTicketWaitMinutes(ticket: Ticket): number | null {
  if (!ticket.firstCallAt) return null;
  const diffMs =
    new Date(ticket.firstCallAt).getTime() - new Date(ticket.issuedAt).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return null;
  return diffMs / 60000;
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  const total = values.reduce((acc, item) => acc + item, 0);
  return Math.round((total / values.length) * 100) / 100;
}

export function formatCounterLabel(counter?: number): string {
  if (!counter) return "";
  return `Guichê ${String(counter).padStart(2, "0")}`;
}

export function buildReports(
  tickets: Ticket[],
  period: ReportPeriod,
  referenceDate: string,
): ReportBundle {
  const monthPrefix = referenceDate.slice(0, 7);
  const filtered = tickets.filter((ticket) => {
    const key = toLocalDateKey(ticket.issuedAt);
    if (!key) return false;
    return period === "daily"
      ? key === referenceDate
      : key.startsWith(monthPrefix);
  });

  const types: TicketType[] = ["SP", "SG", "SE"];
  const byPriority = {} as Record<TicketType, PrioritySummary>;

  for (const type of types) {
    const group = filtered.filter((item) => item.type === type);
    const attended = group.filter((item) => item.status === "ATENDIDA");
    const durations = attended
      .map(getTicketServiceMinutes)
      .filter((value): value is number => value !== null);

    byPriority[type] = {
      type,
      title: ticketTypes[type].title,
      issued: group.length,
      attended: attended.length,
      absent: group.filter((item) => item.status === "NÃO_COMPARECEU").length,
      discarded: group.filter((item) => item.status === "DESCARTADA").length,
      pending: group.filter((item) =>
        [
          "EMITIDA",
          "AGUARDANDO",
          "CHAMADA",
          "CHAMADA_NOVAMENTE",
          "EM_ATENDIMENTO",
        ].includes(item.status),
      ).length,
      averageDurationMinutes: average(durations),
      targetDescription: TM_TARGETS[type].label,
    };
  }

  const attendedTickets = filtered.filter((item) => item.status === "ATENDIDA");
  const absentTickets = filtered.filter(
    (item) => item.status === "NÃO_COMPARECEU",
  );
  const discardedTickets = filtered.filter(
    (item) => item.status === "DESCARTADA",
  );
  const pendingTickets = filtered.filter((item) =>
    [
      "EMITIDA",
      "AGUARDANDO",
      "CHAMADA",
      "CHAMADA_NOVAMENTE",
      "EM_ATENDIMENTO",
    ].includes(item.status),
  );

  const allDurations = attendedTickets
    .map(getTicketServiceMinutes)
    .filter((value): value is number => value !== null);
  const allWaits = filtered
    .map(getTicketWaitMinutes)
    .filter((value): value is number => value !== null);

  const detailed: DetailedTicketRow[] = filtered.map((ticket) => {
    const isAttended = ticket.status === "ATENDIDA";
    return {
      id: ticket.id,
      type: ticket.type,
      status: ticket.status,
      issuedAt: ticket.issuedAt,
      attendedAt: isAttended ? ticket.startedAt ?? "" : "",
      finishedAt: isAttended ? ticket.finishedAt ?? "" : "",
      counterLabel: isAttended ? formatCounterLabel(ticket.counter) : "",
    };
  });

  const audit: AuditReportRow[] = filtered
    .filter(
      (ticket) =>
        Boolean(ticket.firstCallAt) ||
        Boolean(ticket.attendantName) ||
        ticket.status === "ATENDIDA" ||
        ticket.status === "NÃO_COMPARECEU",
    )
    .map((ticket) => ({
      ticketId: ticket.id,
      type: ticket.type,
      status: ticket.status,
      attendantName: ticket.attendantName ?? "—",
      counterLabel: formatCounterLabel(ticket.counter) || "—",
      firstCallAt: ticket.firstCallAt ?? "",
      secondCallAt: ticket.secondCallAt ?? "",
      startedAt: ticket.startedAt ?? "",
      finishedAt: ticket.finishedAt ?? "",
    }));

  const attendantMap = new Map<
    string,
    { attended: number; absent: number; durations: number[] }
  >();
  const counterMap = new Map<string, { attended: number; absent: number }>();

  for (const ticket of filtered) {
    if (ticket.attendantName) {
      const current = attendantMap.get(ticket.attendantName) ?? {
        attended: 0,
        absent: 0,
        durations: [],
      };
      if (ticket.status === "ATENDIDA") {
        current.attended += 1;
        const duration = getTicketServiceMinutes(ticket);
        if (duration !== null) current.durations.push(duration);
      } else if (ticket.status === "NÃO_COMPARECEU") {
        current.absent += 1;
      }
      attendantMap.set(ticket.attendantName, current);
    }

    if (ticket.counter) {
      const label = formatCounterLabel(ticket.counter);
      const current = counterMap.get(label) ?? { attended: 0, absent: 0 };
      if (ticket.status === "ATENDIDA") current.attended += 1;
      else if (ticket.status === "NÃO_COMPARECEU") current.absent += 1;
      counterMap.set(label, current);
    }
  }

  const byAttendant: AttendantPerformance[] = Array.from(
    attendantMap.entries(),
  )
    .map(([attendantName, stats]) => ({
      attendantName,
      attended: stats.attended,
      absent: stats.absent,
      averageDurationMinutes: average(stats.durations),
    }))
    .sort((a, b) => b.attended - a.attended);

  const byCounter: CounterPerformance[] = Array.from(counterMap.entries())
    .map(([counterLabel, stats]) => ({
      counterLabel,
      attended: stats.attended,
      absent: stats.absent,
    }))
    .sort((a, b) => a.counterLabel.localeCompare(b.counterLabel));

  const totalIssued = filtered.length;
  const totalAttended = attendedTickets.length;
  const totalAbsent = absentTickets.length;

  return {
    period,
    referenceDate: period === "daily" ? referenceDate : monthPrefix,
    summary: {
      totalIssued,
      totalAttended,
      totalAbsent,
      totalDiscarded: discardedTickets.length,
      totalPending: pendingTickets.length,
      averageDurationMinutes: average(allDurations),
      byPriority,
    },
    detailed,
    audit,
    performance: {
      completionRatePercent: totalIssued
        ? Math.round((totalAttended / totalIssued) * 1000) / 10
        : 0,
      absenceRatePercent: totalIssued
        ? Math.round((totalAbsent / totalIssued) * 1000) / 10
        : 0,
      averageWaitMinutes: average(allWaits),
      averageServiceMinutes: average(allDurations),
      byAttendant,
      byCounter,
    },
  };
}

export function exportReportJson(bundle: ReportBundle): void {
  const payload = JSON.stringify(bundle, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `nassauTickets-relatorio-${bundle.period}-${bundle.referenceDate}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
