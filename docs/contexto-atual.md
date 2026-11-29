# Contexto atual — nassauTickets

Atualização: 29/11/2026. Branch de desenvolvimento: `dev`. Remotos: `origin` (`henryttorres/nassauTickets.git`) e `upstream` (`joellyf/nassauTickets.git`).

## Entrega integrada

Merge concluído entre a API real Express/MySQL 8 da equipe (`upstream/main`) e a entrega completa da Fase 2 no frontend (`HEAD`):

- **Backend (`backend/`):** Express 5, MySQL 8 (`schema.sql`, `scripts/seed.js`), autenticação JWT + bcryptjs, validação Zod, Helmet/CORS/rate-limit, emissão sequencial diária e chamada concorrente com transação `FOR UPDATE`.
- **Frontend (`frontend/`):** React 19, TypeScript, Vite 8 e React Router v6 com Totem anônimo (`/totem`, `EMITIDA -> AGUARDANDO`, impressão), Login exclusivo de AA e único Gestor (`/login`), Atendimento autenticado (`/atendimento`), Painel com 5 últimas chamadas, áudio `pt-BR` e contingência (`/painel`), Relatórios diário/mensal/TM/detalhado/auditoria (`/relatorios`), Gestão de atendentes/guichês/expediente (`/gestao`), favicon/manifest próprios e barra inferior mobile.
- **Serviço híbrido:** `ApiTicketService` conecta-se à API Express/MySQL quando `VITE_API_URL` está definida; sem `VITE_API_URL` (ou em testes), `MockTicketService` mantém persistência local (`localStorage` + `BroadcastChannel`).

## Validação

Em 29/11/2026: conflitos de merge resolvidos; `npm run lint`, `npm run test.unit -- --run` e `npm run build` validados no frontend com 0 erros.

## Pendências

Gravar e adicionar o vídeo de apresentação (máximo 1 minuto, MP4) na raiz do repositório antes da entrega final no Teams.
