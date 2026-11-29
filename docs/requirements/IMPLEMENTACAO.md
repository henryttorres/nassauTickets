# Decisões de Implementação — Fases 1 e 2

## Arquitetura Implementada

- **Frontend (`frontend/`):** React 19, TypeScript, Vite e React Router v6, estruturado em `types/`, `services/`, `hooks/`, `components/`, `pages/` e `theme/`.
- **Persistência e Sincronização:** `MockTicketService` persiste em `localStorage` e sincroniza múltiplas abas via `BroadcastChannel` e eventos `storage`. Quando `VITE_API_URL` está configurada, `RestTicketService` consome a API REST (`fetch` + JSON).
- **Backend (`backend/`):** API REST em Node.js LTS 22+ (`src/server.js`, `src/domain.js`) com DDL MySQL 8.0 (`sql/schema.sql`) e fallback JSON local.

## Regras Consolidadas

- **Máquina de estados:** `EMITIDA -> AGUARDANDO -> CHAMADA -> [CHAMADA_NOVAMENTE] -> EM_ATENDIMENTO -> ATENDIDA`, ou `CHAMADA_NOVAMENTE -> NÃO_COMPARECEU`, e `DESCARTADA` no encerramento de expediente para senhas não iniciadas.
- **Único Gestor:** garantido na camada de serviço (`MockTicketService` e `TicketDomainService`) e no DDL MySQL (`gestor_unico` gerado com índice `UNIQUE`).
- **Relatórios:** `buildReports` separa claramente **Relatório Detalhado** (campos de atendimento e guichê vazios quando `status !== "ATENDIDA"`) de **Relatório de Auditoria** (com AA, guichê e horários das chamadas, início e fim).
- **Simulação estatística:** `simulateBatch(20)` reproduz o padrão de ~5% de ausências após duas chamadas e distribuições de TM (`SP` 10–20 min, `SG` 2–8 min, `SE` 1 min em 95% e 5 min em 5%) para demonstração dos relatórios sem descartar clientes reais no fluxo manual.
