# Contexto atual — nassauTickets

Atualização: 29/11/2026. Branch de desenvolvimento: `dev`. Remotos: `origin` (`henryttorres/nassauTickets.git`) e `upstream` (`joellyf/nassauTickets.git`).

## Entrega implementada

Sistema completo para as Fases 1 e 2. No `frontend/` (React 19, TypeScript, Vite 8, React Router v6), foram implementados: Totem anônimo (`/totem`) com emissão `YYMMDD-PPSQ`, estado `EMITIDA -> AGUARDANDO`, TM estimado e impressão; Atendimento (`/atendimento`) autenticado com seleção dinâmica de guichês ativos, trilha de estados, segunda chamada, início, finalização e ausência após 2 chamadas; Painel (`/painel`) com 5 últimas chamadas, áudio `pt-BR` ("Última chamada") e contingência visual com reconexão; Login (`/login`) exclusivo para AA com único Gestor; Relatórios (`/relatorios`) diário e mensal (totais gerais/por tipo, TM real vs meta, detalhamento com campos em branco para não atendidas, auditoria completa e simulador estatístico de ~5% ausências); e Gestão (`/gestao`) de atendentes, guichês e modo de expediente (`07h–17h` ou manual).

Estado local persiste em `localStorage` com sincronização entre abas via `BroadcastChannel`, além de adaptador `RestTicketService` (`fetch`/JSON) e favicon/manifesto próprios do `nassauTickets`.

Em `backend/`, criada API REST Node.js 22 (`src/server.js`, `src/domain.js`) com persistência JSON local, lock de concorrência e DDL MySQL 8.0 (`sql/schema.sql`) garantindo único gestor.

## Validação

Em 29/11/2026: `npm run lint`, `npm run test.unit -- --run` (18/18 testes passando) e `npm run build` no frontend, além de `node --test src/domain.test.js` no backend (2/2 passando).

## Limites e próximo passo

Testes Cypress E2E atualizados no código e dependentes de servidor ativo para execução completa. Próximo passo: publicar `dev`, integrar em `main` e configurar ambiente MySQL 8.0 quando implantado no servidor do laboratório.
