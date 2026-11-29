import { useMemo, useState } from "react";
import Heading from "../components/Heading";
import { StatusBadge, TypeBadge } from "../components/StatusBadge";
import { useCommand, useTickets } from "../hooks/useTickets";
import {
  exportReportJson,
  formatDateTime,
  formatDurationMinutes,
  getTodayDateKey,
  getTodayMonthKey,
} from "../services/reportBuilder";
import { ticketService } from "../services/ticketService";
import {
  TM_TARGETS,
  type ReportPeriod,
  type TicketType,
} from "../types/ticket";

export default function Relatorios() {
  const { tickets } = useTickets();
  const { busy, error, run } = useCommand();
  const [period, setPeriod] = useState<ReportPeriod>("daily");
  const [dayFilter, setDayFilter] = useState(() => getTodayDateKey());
  const [monthFilter, setMonthFilter] = useState(() => getTodayMonthKey());
  const [activeTab, setActiveTab] = useState<"detailed" | "audit">("detailed");

  const referenceDate = period === "daily" ? dayFilter : monthFilter;

  const report = useMemo(
    () => ticketService.getReports(period, referenceDate),
    // Recalcula sempre que a lista de senhas ou filtros mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tickets, period, referenceDate],
  );

  return (
    <>
      <Heading
        eyebrow="04 / Relatórios e auditoria"
        title="Indicadores do atendimento."
        description="Acompanhe quantitativos diários e mensais, tempo médio de atendimento (TM), detalhamento de senhas e trilha de auditoria."
      />

      <section className="surface filter-bar" aria-label="Filtros do relatório">
        <div className="filter-group">
          <div className="segmented" role="group" aria-label="Periodicidade">
            <button
              type="button"
              className={period === "daily" ? "primary" : "secondary"}
              onClick={() => setPeriod("daily")}
            >
              Relatório diário
            </button>
            <button
              type="button"
              className={period === "monthly" ? "primary" : "secondary"}
              onClick={() => setPeriod("monthly")}
            >
              Relatório mensal
            </button>
          </div>
          {period === "daily" ? (
            <label className="inline-field">
              <span>Data</span>
              <input
                type="date"
                value={dayFilter}
                onChange={(event) => setDayFilter(event.target.value)}
              />
            </label>
          ) : (
            <label className="inline-field">
              <span>Mês</span>
              <input
                type="month"
                value={monthFilter}
                onChange={(event) => setMonthFilter(event.target.value)}
              />
            </label>
          )}
        </div>

        <div className="filter-actions">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => void run(() => ticketService.simulateBatch(20))}
          >
            {busy ? "Simulando…" : "Simular lote (20 senhas)"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => exportReportJson(report)}
          >
            Exportar JSON
          </button>
        </div>
      </section>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="stats stats-4">
        <div>
          <span>Total emitidas</span>
          <strong>{String(report.summary.totalIssued).padStart(2, "0")}</strong>
        </div>
        <div>
          <span>Total atendidas</span>
          <strong>
            {String(report.summary.totalAttended).padStart(2, "0")}
          </strong>
        </div>
        <div>
          <span>Não compareceu (meta ~5%)</span>
          <strong>
            {report.summary.totalAbsent} (
            {report.performance.absenceRatePercent.toFixed(1)}%)
          </strong>
        </div>
        <div>
          <span>TM geral observado</span>
          <strong>
            {formatDurationMinutes(report.summary.averageDurationMinutes)}
          </strong>
        </div>
      </div>

      <div className="report-grid">
        <section className="surface">
          <h2>Quantitativo e TM por prioridade</h2>
          <p className="small muted">
            Comparativo entre emissão, atendimento realizado e meta de Tempo Médio
            (TM) da especificação.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Emitidas</th>
                  <th>Atendidas</th>
                  <th>Ausências</th>
                  <th>Descartadas</th>
                  <th>TM observado</th>
                  <th>TM esperado</th>
                </tr>
              </thead>
              <tbody>
                {(["SP", "SG", "SE"] as TicketType[]).map((type) => {
                  const row = report.summary.byPriority[type];
                  return (
                    <tr key={type}>
                      <td>
                        <TypeBadge type={type} />
                      </td>
                      <td>{row.issued}</td>
                      <td>{row.attended}</td>
                      <td>{row.absent}</td>
                      <td>{row.discarded}</td>
                      <td>
                        {formatDurationMinutes(row.averageDurationMinutes)}
                      </td>
                      <td>{TM_TARGETS[type].label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="surface">
          <h2>Desempenho operacional</h2>
          <p className="small muted">
            Indicadores de espera em fila, eficiência e produtividade por guichê e
            atendente.
          </p>
          <div className="kpi-list">
            <div className="kpi-row">
              <span>Taxa de conclusão</span>
              <strong>{report.performance.completionRatePercent.toFixed(1)}%</strong>
            </div>
            <div className="kpi-row">
              <span>Tempo médio de espera até 1ª chamada</span>
              <strong>
                {formatDurationMinutes(report.performance.averageWaitMinutes)}
              </strong>
            </div>
            <div className="kpi-row">
              <span>Senhas descartadas no expediente</span>
              <strong>{report.summary.totalDiscarded}</strong>
            </div>
          </div>

          {report.performance.byCounter.length > 0 && (
            <>
              <h3 className="sub-title">Por guichê</h3>
              <ul className="compact-list">
                {report.performance.byCounter.map((item) => (
                  <li key={item.counterLabel}>
                    <span>{item.counterLabel}</span>
                    <span>
                      {item.attended} atendidas · {item.absent} ausências
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {report.performance.byAttendant.length > 0 && (
            <>
              <h3 className="sub-title">Por atendente (AA)</h3>
              <ul className="compact-list">
                {report.performance.byAttendant.map((item) => (
                  <li key={item.attendantName}>
                    <span>{item.attendantName}</span>
                    <span>
                      {item.attended} atendidas · TM{" "}
                      {formatDurationMinutes(item.averageDurationMinutes)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="surface report-tabs-section">
        <div className="section-top">
          <div className="segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "detailed"}
              className={activeTab === "detailed" ? "primary" : "secondary"}
              onClick={() => setActiveTab("detailed")}
            >
              Relatório detalhado das senhas ({report.detailed.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "audit"}
              className={activeTab === "audit" ? "primary" : "secondary"}
              onClick={() => setActiveTab("audit")}
            >
              Relatório de auditoria ({report.audit.length})
            </button>
          </div>
        </div>

        {activeTab === "detailed" ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Senha</th>
                  <th>Tipo</th>
                  <th>Estado</th>
                  <th>Data/hora da emissão</th>
                  <th>Data/hora do atendimento</th>
                  <th>Guichê responsável</th>
                </tr>
              </thead>
              <tbody>
                {report.detailed.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-cell">
                      Nenhuma senha registrada neste período.
                    </td>
                  </tr>
                ) : (
                  report.detailed.map((row) => (
                    <tr key={row.id}>
                      <td className="mono">{row.id}</td>
                      <td>
                        <TypeBadge type={row.type} />
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td>{formatDateTime(row.issuedAt)}</td>
                      <td>
                        {row.attendedAt ? formatDateTime(row.attendedAt) : ""}
                      </td>
                      <td>{row.counterLabel}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Atendente (AA)</th>
                  <th>Guichê</th>
                  <th>Senha</th>
                  <th>1ª chamada</th>
                  <th>2ª chamada</th>
                  <th>Início do atendimento</th>
                  <th>Finalização</th>
                </tr>
              </thead>
              <tbody>
                {report.audit.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      Nenhum evento de chamada registrado neste período.
                    </td>
                  </tr>
                ) : (
                  report.audit.map((row) => (
                    <tr key={row.ticketId}>
                      <td>{row.attendantName}</td>
                      <td>{row.counterLabel}</td>
                      <td className="mono">{row.ticketId}</td>
                      <td>{formatDateTime(row.firstCallAt)}</td>
                      <td>
                        {row.secondCallAt ? formatDateTime(row.secondCallAt) : ""}
                      </td>
                      <td>
                        {row.startedAt ? formatDateTime(row.startedAt) : ""}
                      </td>
                      <td>
                        {row.finishedAt ? formatDateTime(row.finishedAt) : ""}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
