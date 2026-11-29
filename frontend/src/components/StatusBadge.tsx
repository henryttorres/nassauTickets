import { statusLabels, type TicketStatus, type TicketType } from "../types/ticket";

export function TypeBadge({ type }: { type: TicketType }) {
  return <span className={`type-badge type-${type}`}>{type}</span>;
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  const modifier =
    status === "ATENDIDA"
      ? "is-success"
      : status === "NÃO_COMPARECEU" || status === "DESCARTADA"
        ? "is-danger"
        : status === "CHAMADA_NOVAMENTE"
          ? "is-warn"
          : "is-neutral";

  return (
    <span className={`status-pill ${modifier}`}>{statusLabels[status]}</span>
  );
}
