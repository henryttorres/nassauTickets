import {
  BrowserRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useEffect, useRef, type ReactElement } from "react";
import AudioControl from "./components/AudioControl";
import { useTickets } from "./hooks/useTickets";
import Atendimento from "./pages/Atendimento";
import Gestao from "./pages/Gestao";
import Login from "./pages/Login";
import Painel from "./pages/Painel";
import Relatorios from "./pages/Relatorios";
import Totem from "./pages/Totem";
import { ticketService } from "./services/ticketService";
import type { AttendantRole } from "./types/ticket";
import "./theme/app.css";

function RequireAuth({
  children,
  requiredRole,
}: {
  children: ReactElement;
  requiredRole?: AttendantRole;
}) {
  const { currentUser } = useTickets();
  const location = useLocation();

  if (!currentUser) {
    return (
      <Navigate to="/login" state={{ from: location.pathname }} replace />
    );
  }

  if (requiredRole && currentUser.role !== requiredRole) {
    return (
      <section className="surface access-denied" role="alert">
        <p className="eyebrow">Acesso restrito</p>
        <h1>Área exclusiva do gestor</h1>
        <p>
          Seu usuário atual (<strong>{currentUser.name}</strong>) possui perfil
          de Atendente. Conforme a regra do laboratório, apenas o único agente
          atendente com perfil de gestor pode acessar cadastros e relatórios.
        </p>
        <div className="actions-left">
          <NavLink className="primary link-btn" to="/atendimento">
            Ir para Atendimento
          </NavLink>
          <button
            type="button"
            className="secondary"
            onClick={() => void ticketService.logout()}
          >
            Trocar de usuário
          </button>
        </div>
      </section>
    );
  }

  return children;
}

function Shell() {
  const { available, open, scheduleMode, currentUser } = useTickets();
  const location = useLocation();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  const isManager = currentUser?.role === "GESTOR";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="app-header">
        <NavLink
          className="brand"
          to="/totem"
          aria-label="nassauTickets — início"
        >
          <span className="brand-icon" aria-hidden="true">
            n<span>+</span>
          </span>
          <span>
            nassau<strong>Tickets</strong>
            <small>Laboratório de análises clínicas</small>
          </span>
        </NavLink>

        <nav className="desktop-nav" aria-label="Áreas do sistema">
          <NavLink to="/totem">Totem</NavLink>
          <NavLink to="/atendimento">Atendimento</NavLink>
          <NavLink to="/painel">Painel</NavLink>
          <NavLink to="/relatorios">Relatórios</NavLink>
          <NavLink to="/gestao">Gestão</NavLink>
        </nav>

        <div className="header-right">
          {currentUser ? (
            <div className="session-pill">
              <span>
                {currentUser.username} ({isManager ? "Gestor" : "AA"})
              </span>
              <button
                type="button"
                className="link-reset"
                onClick={() => void ticketService.logout()}
              >
                Sair
              </button>
            </div>
          ) : (
            <NavLink className="login-pill" to="/login">
              Login AA
            </NavLink>
          )}
          <span className={`connection ${available ? "" : "offline"}`}>
            <i aria-hidden="true" />
            {available ? "Sistema ativo" : "Indisponível"}
          </span>
        </div>
      </header>

      <div className="demo-bar">
        <span>
          <b>nassauTickets</b> · Persistência local sincronizada entre abas ·
          Expediente {scheduleMode === "clock" ? "automático (7h–17h)" : "manual"}
        </span>
        <details>
          <summary>Controles da simulação</summary>
          <div className="demo-controls">
            <label>
              <input
                type="checkbox"
                checked={!available}
                onChange={(event) =>
                  ticketService.setAvailable(!event.target.checked)
                }
              />{" "}
              Simular indisponibilidade
            </label>
            <label>
              <input
                type="checkbox"
                checked={!open}
                onChange={(event) =>
                  ticketService.setOpen(!event.target.checked)
                }
              />{" "}
              Simular encerramento às 17h
            </label>
            <label>
              <input
                type="checkbox"
                checked={scheduleMode === "clock"}
                onChange={(event) =>
                  ticketService.setScheduleMode(
                    event.target.checked ? "clock" : "manual",
                  )
                }
              />{" "}
              Respeitar relógio real (07h às 17h)
            </label>
            <div className="demo-buttons">
              <button
                type="button"
                className="secondary"
                onClick={() => void ticketService.simulateBatch(20)}
              >
                Gerar lote estatístico (20 senhas)
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => ticketService.resetDemo()}
              >
                Reiniciar dados da sessão
              </button>
            </div>
          </div>
        </details>
      </div>

      {!available && (
        <div className="outage" role="alert">
          Serviço indisponível. Os dados exibidos podem estar desatualizados.
          Nenhuma operação será confirmada.
        </div>
      )}

      <main id="conteudo" ref={main} tabIndex={-1}>
        <Routes>
          <Route path="/totem" element={<Totem />} />
          <Route path="/painel" element={<Painel />} />
          <Route path="/login" element={<Login />} />
          <Route
            path="/atendimento"
            element={
              <RequireAuth>
                <Atendimento />
              </RequireAuth>
            }
          />
          <Route
            path="/relatorios"
            element={
              <RequireAuth requiredRole="GESTOR">
                <Relatorios />
              </RequireAuth>
            }
          />
          <Route
            path="/gestao"
            element={
              <RequireAuth requiredRole="GESTOR">
                <Gestao />
              </RequireAuth>
            }
          />
          <Route path="/" element={<Navigate to="/totem" replace />} />
          <Route
            path="*"
            element={
              <section className="surface">
                <h1>Página não encontrada</h1>
                <NavLink to="/totem">Voltar ao totem</NavLink>
              </section>
            }
          />
        </Routes>
      </main>

      <footer className="app-footer">
        <span>nassauTickets / Controle de Atendimento Laboratorial.</span>
        <AudioControl />
        <span>Projeto acadêmico · React + TypeScript</span>
      </footer>

      <nav className="mobile-nav" aria-label="Navegação rápida mobile">
        <NavLink to="/totem">Totem</NavLink>
        <NavLink to="/atendimento">Guichê</NavLink>
        <NavLink to="/painel">Painel</NavLink>
        <NavLink to="/relatorios">Relatórios</NavLink>
        <NavLink to="/gestao">Gestão</NavLink>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Shell />
    </BrowserRouter>
  );
}
