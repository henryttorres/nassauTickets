import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Heading from "../components/Heading";
import { useCommand, useTickets } from "../hooks/useTickets";
import { ticketService } from "../services/ticketService";

interface LocationState {
  from?: string;
}

export default function Login() {
  const { currentUser } = useTickets();
  const { busy, error, run } = useCommand();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState | null)?.from || "/atendimento";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");

  if (currentUser) {
    return <Navigate to={from} replace />;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim() || !password.trim()) {
      setFormError("Preencha o login e a senha do agente atendente.");
      return;
    }
    setFormError("");
    void run(
      () => ticketService.login(username, password),
      () => navigate(from, { replace: true }),
    );
  }

  function fillDemo(user: string, pass: string) {
    setUsername(user);
    setPassword(pass);
    setFormError("");
  }

  return (
    <>
      <Heading
        eyebrow="Acesso operacional"
        title="Entrar como atendente."
        description="O cliente utiliza o Totem e o Painel anonimamente. O login é exclusivo para Agentes Atendentes e para o único Gestor do laboratório."
      />
      <div className="login-layout">
        <section className="surface">
          <h2>Credenciais de acesso</h2>
          <form className="stack-form" onSubmit={handleSubmit} noValidate>
            <label className="field">
              <span>Login do atendente</span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                placeholder="Ex.: gestor ou atendente1"
                value={username}
                disabled={busy}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Senha</span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder="Digite sua senha"
                value={password}
                disabled={busy}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {(formError || error) && (
              <p className="error" role="alert">
                {formError || error}
              </p>
            )}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Autenticando…" : "Entrar no sistema"}
            </button>
          </form>
        </section>

        <aside className="surface info-card">
          <p className="eyebrow">Perfis disponíveis na demonstração</p>
          <h2>Um único gestor.</h2>
          <p className="small muted">
            Conforme a especificação do laboratório, apenas um agente atendente
            acumula o perfil de gestor para cadastros e relatórios.
          </p>
          <div className="preset-list">
            <button
              type="button"
              className="secondary"
              onClick={() => fillDemo("gestor", "123456")}
            >
              Preencher Gestora (gestor / 123456)
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => fillDemo("atendente1", "123456")}
            >
              Preencher Atendente 1 (atendente1 / 123456)
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => fillDemo("atendente2", "123456")}
            >
              Preencher Atendente 2 (atendente2 / 123456)
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
