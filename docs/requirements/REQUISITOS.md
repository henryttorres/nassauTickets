# Matriz de Requisitos e Regras de Negócio — nassauTickets

Fonte: especificações **Controle de Atendimento** (Fase 1) e **Atividade — Projeto nassauTickets** (Fase 2).

## Requisitos Funcionais (RF)

| ID | Descrição | Rota / Camada | Status |
| :--- | :--- | :--- | :--- |
| RF01 | Emissão anônima pelo cliente (AC) para `SP`, `SG` e `SE` sem solicitar dados pessoais | `/totem` | Atendido |
| RF02 | Numeração `YYMMDD-PPSQ` com sequência de 3 dígitos por tipo e reinício diário | `TicketService` / API | Atendido |
| RF03 | Priorização `[SP] -> [SE\|SG]` alternada com fallback automático e FIFO por tipo | `TicketService` / API | Atendido |
| RF04 | Qualquer guichê ativo atende qualquer tipo de senha (`SP`, `SG`, `SE`) | `/atendimento`, `/gestao` | Atendido |
| RF05 | Operações do atendente: chamar próxima, iniciar, chamar novamente, finalizar | `/atendimento` | Atendido |
| RF06 | Registrar `NÃO_COMPARECEU` somente após duas chamadas sem comparecimento | `/atendimento` | Atendido |
| RF07 | Expediente `07h–17h`, conclusão de iniciados e descarte da fila não iniciada | `TicketService` / `/gestao` | Atendido |
| RF08 | Painel com as 5 últimas chamadas efetivadas, sem exibir próxima senha | `/painel` | Atendido |
| RF09 | Máquina de estados (`EMITIDA`, `AGUARDANDO`, `CHAMADA`, `CHAMADA_NOVAMENTE`, `EM_ATENDIMENTO`, `ATENDIDA`, `NÃO_COMPARECEU`) + `DESCARTADA` | `TicketService` / `domain.js` | Atendido |
| RF10 | Relatórios diário e mensal (totais gerais, por tipo, TM, detalhado e auditoria) | `/relatorios` | Atendido |
| RF11 | Relatório detalhado deixando atendimento e guichê em branco para não atendidas | `/relatorios` | Atendido |
| RF12 | Relatório de auditoria com AA, guichê, senha, 1ª/2ª chamada, início e fim | `/relatorios` | Atendido |
| RF13 | Login exclusivo para AA e um único AA com perfil adicional de Gestor | `/login`, `RequireAuth` | Atendido |
| RF14 | Cadastros de atendentes e guichês sob responsabilidade do Gestor único | `/gestao` | Atendido |
| RF15 | Áudio de chamada (`pt-BR`) com prioridade, senha, guichê e prefixo "Última chamada" | `AudioControl` | Atendido |
| RF16 | Tratamento de concorrência entre atendentes sem duplicidade de senha | Mutex em `TicketService` e `domain.js` | Atendido |
| RF17 | Contingência visual no frontend e painel quando backend/banco falhar | `App.tsx`, `Painel.tsx` | Atendido |
| RF18 | Indicadores de desempenho (TM observado vs meta, espera, conclusão, produtividade) | `/relatorios` | Atendido |

## Requisitos Não Funcionais (RNF) e Legislação

- **Segurança e LGPD:** AC permanece anônimo no totem e painel; autenticação baseada em usuário/senha para AA; senhas nunca expostas em snapshots públicos ou relatórios; autorização estrita por papel (`GESTOR` único).
- **Disponibilidade:** aviso imediato de indisponibilidade, preservação do último estado exibido no painel e botão de reconexão sem bloquear a leitura da tela.
- **Auditoria e Concorrência:** registro cronológico de transições (`transitions`), serialização atômica por fila de exclusão mútua e restrição de guichê ocupado.
- **Desempenho e Acessibilidade:** interface responsiva (mobile e desktop), foco visível, `aria-live`, rótulos claros, navegação inferior mobile confortável e contraste >= 4,5:1.

## Casos de Uso Principais

- **UC01 — Emitir Senha (AC):** cliente escolhe `SP`, `SG` ou `SE` no Totem, sistema gera `YYMMDD-PPSQ`, passa por `EMITIDA -> AGUARDANDO` e exibe comprovante.
- **UC02 — Autenticar Operador (AA/Gestor):** atendente informa credenciais; sistema valida perfil e libera guichê (e `/relatorios`/`/gestao` apenas para o único Gestor).
- **UC03 — Chamar e Atender Senha (AA):** operador chama próxima senha, aciona painel/áudio, pode repetir com "Última chamada", inicia atendimento e finaliza ou confirma ausência.
- **UC04 — Consultar Relatórios e Gerenciar Cadastros (Gestor):** gestor filtra período diário/mensal, analisa TM e auditoria, e mantém atendentes e guichês.
