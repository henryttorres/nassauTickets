import { useState, type FormEvent } from "react";
import Heading from "../components/Heading";
import { useCommand, useTickets } from "../hooks/useTickets";
import { ticketService } from "../services/ticketService";
import type { AttendantRole } from "../types/ticket";

export default function Gestao() {
  const { attendants, counters, currentUser, open, scheduleMode, withinHours } =
    useTickets();
  const { busy, error, run } = useCommand();

  const [name, setName] = useState("");
  const [registration, setRegistration] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AttendantRole>("ATENDENTE");
  const [counterLabel, setCounterLabel] = useState("");
  const [feedback, setFeedback] = useState("");

  const hasManager = attendants.some((item) => item.role === "GESTOR");

  function handleCreateAttendant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    void run(
      () =>
        ticketService.createAttendant({
          name,
          registration,
          username,
          password,
          role,
        }),
      (created) => {
        setFeedback(`Atendente ${created.name} cadastrado com sucesso.`);
        setName("");
        setRegistration("");
        setUsername("");
        setPassword("");
        setRole("ATENDENTE");
      },
    );
  }

  function handleCreateCounter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    void run(
      () => ticketService.createCounter(counterLabel),
      (created) => {
        setFeedback(`${created.label} cadastrado e ativo.`);
        setCounterLabel("");
      },
    );
  }

  return (
    <>
      <Heading
        eyebrow="05 / Gestão e cadastros"
        title="Atendentes e guichês."
        description="Gerencie agentes atendentes, guichês ativos e o controle do expediente do laboratório."
      />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className="notice" role="status">
          {feedback}
        </p>
      )}

      <div className="operator-layout">
        <section className="surface">
          <h2>Agentes atendentes (AA)</h2>
          <p className="small muted">
            Regra do laboratório: apenas um atendente pode acumular o perfil
            adicional de gestor.
          </p>

          <form
            className="stack-form"
            onSubmit={handleCreateAttendant}
            noValidate
          >
            <div className="form-row">
              <label className="field">
                <span>Nome completo</span>
                <input
                  type="text"
                  value={name}
                  placeholder="Ex.: Fernanda Alves"
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Matrícula</span>
                <input
                  type="text"
                  value={registration}
                  placeholder="Ex.: 01850011"
                  disabled={busy}
                  onChange={(event) => setRegistration(event.target.value)}
                />
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                <span>Login</span>
                <input
                  type="text"
                  value={username}
                  placeholder="Ex.: atendente3"
                  disabled={busy}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </label>
              <label className="field">
                <span>Senha</span>
                <input
                  type="password"
                  value={password}
                  placeholder="Mínimo 4 caracteres"
                  disabled={busy}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span>Perfil de acesso</span>
              <select
                value={role}
                disabled={busy}
                onChange={(event) =>
                  setRole(event.target.value as AttendantRole)
                }
              >
                <option value="ATENDENTE">Agente Atendente (AA)</option>
                <option value="GESTOR" disabled={hasManager}>
                  Atendente + Gestor único (já atribuído)
                </option>
              </select>
            </label>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Salvando…" : "Cadastrar atendente"}
            </button>
          </form>

          <ul className="entity-list">
            {attendants.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <span>
                    Login: {item.username} · Matrícula: {item.registration} ·{" "}
                    {item.role === "GESTOR" ? "Gestor único" : "Atendente"}
                  </span>
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || item.id === currentUser?.id}
                  onClick={() =>
                    void run(() => ticketService.toggleAttendant(item.id))
                  }
                >
                  {item.active ? "Desativar" : "Ativar"}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="surface">
          <h2>Guichês de atendimento</h2>
          <p className="small muted">
            Qualquer guichê ativo pode atender senhas SP, SG e SE.
          </p>

          <form className="inline-form" onSubmit={handleCreateCounter}>
            <label className="field">
              <span>Identificação do novo guichê</span>
              <input
                type="text"
                value={counterLabel}
                placeholder={`Ex.: Guichê ${String(counters.length + 1).padStart(2, "0")}`}
                disabled={busy}
                onChange={(event) => setCounterLabel(event.target.value)}
              />
            </label>
            <button type="submit" className="primary" disabled={busy}>
              Adicionar guichê
            </button>
          </form>

          <ul className="entity-list">
            {counters.map((counter) => (
              <li key={counter.id}>
                <div>
                  <strong>{counter.label}</strong>
                  <span>{counter.active ? "Ativo para chamadas" : "Inativo"}</span>
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(() => ticketService.toggleCounter(counter.id))
                  }
                >
                  {counter.active ? "Desativar" : "Ativar"}
                </button>
              </li>
            ))}
          </ul>

          <div className="schedule-box">
            <p className="eyebrow">Expediente 07h às 17h</p>
            <p className="small muted">
              Horário atual do dispositivo:{" "}
              <strong>
                {withinHours ? "Dentro das 07h–17h" : "Fora das 07h–17h"}
              </strong>
            </p>
            <div className="actions-left">
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  ticketService.setScheduleMode(
                    scheduleMode === "clock" ? "manual" : "clock",
                  )
                }
              >
                {scheduleMode === "clock"
                  ? "Usar controle manual"
                  : "Ativar trava pelo relógio (7h–17h)"}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => ticketService.setOpen(!open)}
              >
                {open ? "Encerrar expediente agora" : "Reabrir expediente"}
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
