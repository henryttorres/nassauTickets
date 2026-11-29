# nassauTickets

Sistema de Controle de Atendimento para um Laboratório de Análises Clínicas, desenvolvido como projeto acadêmico para gestão completa de emissão, priorização, chamada sonora/visual, operação de guichês, relatórios gerenciais e trilha de auditoria.

## Objetivo

Organizar o fluxo de atendimento laboratorial entre três agentes definidos na especificação:

- **AC (Agente Cliente):** interage anonimamente no Totem (`/totem`) para emitir senhas (`SP`, `SG`, `SE`) no padrão `YYMMDD-PPSQ` e acompanha as chamadas no Painel (`/painel`).
- **AA (Agente Atendente):** autentica-se em `/login` para operar guichês em `/atendimento`, chamar a próxima senha respeitando a priorização, iniciar, chamar novamente ("Última chamada"), finalizar ou confirmar ausência após duas chamadas.
- **AS (Agente Sistema):** centraliza a numeração diária por tipo, máquina de estados, regras de prioridade `[SP] -> [SE|SG]`, janela de expediente (`7h` às `17h`), proteção contra concorrência, relatórios diário/mensal e auditoria. Um único AA acumula o perfil de **Gestor** para acessar cadastros (`/gestao`) e relatórios (`/relatorios`).

## Funcionalidades implementadas

- **Totem anônimo (`/totem`):** emissão de senhas `SP` (Prioritária), `SG` (Geral) e `SE` (Retirada de Exames) no formato `YYMMDD-PPSQ` com reinício diário da sequência de 3 dígitos, exibição de TM estimado, estado `EMITIDA -> AGUARDANDO` e impressão do comprovante.
- **Atendimento operacional (`/atendimento`):** autenticação obrigatória de AA, seleção de guichê ativo, controle de estado da senha (`AGUARDANDO`, `CHAMADA`, `CHAMADA_NOVAMENTE`, `EM_ATENDIMENTO`, `ATENDIDA`, `NÃO_COMPARECEU`, `DESCARTADA`), confirmação de ausência somente após 2 chamadas e prevenção de duplo clique.
- **Painel de chamadas (`/painel`):** destaque da senha atual, indicação explícita de **"Última chamada"**, histórico das 5 últimas chamadas efetivadas (nunca antecipa a próxima senha), áudio sintetizado opcional em `pt-BR` (`speechSynthesis`) e modo de contingência visual com botão de reconexão em falhas do backend.
- **Login e perfis (`/login`):** autenticação exclusiva para AA, mantendo AC anônimo, com restrição estrita de um único atendente com perfil adicional de **Gestor**.
- **Relatórios e desempenho (`/relatorios`):** visão **Diária** e **Mensal** com quantitativos gerais e por prioridade, cálculo de **Tempo Médio de Atendimento (TM)** comparado às referências do laboratório (`SP` 15±5 min, `SG` 5±3 min, `SE` 1 min [95%] / 5 min [5%]), espera em fila, produtividade por guichê/atendente, **Relatório Detalhado** (mantendo campos de atendimento e guichê em branco para não atendidas), **Relatório de Auditoria** completo e simulador de lote estatístico (~5% de ausências).
- **Gestão e cadastros (`/gestao`):** cadastro e ativação/desativação de atendentes (garantindo único gestor), gestão dinâmica de guichês e controle de expediente (`Manual` ou automático pelo relógio `07h–17h`).
- **Persistência e API REST:** armazenamento local sincronizado entre abas (`localStorage` + `BroadcastChannel`) no modo local e adaptador `RestTicketService` (`fetch` + JSON) preparado para o backend Node.js + MySQL 8.0.

## Tecnologias utilizadas

### Frontend (`frontend/`)
- **React 19** + **TypeScript** + **Vite 8**
- **React Router v6** (`react-router-dom`)
- **CSS responsivo** próprio com tokens de alto contraste, navegação inferior mobile dedicada e suporte a impressão
- Base **Ionic 9 / Capacitor 8** preservada no projeto
- **Vitest**, **Testing Library**, **ESLint** e **Cypress**

### Backend e Banco de Dados (`backend/`)
- **Node.js LTS 22+ (Express)** e **MySQL 8.0** (`backend/sql/schema.sql`), com persistência JSON local imediata para desenvolvimento sem banco externo.
- **Justificativa técnica:** entre as opções da infraestrutura do laboratório (Node.js 22 com Express, Java 21 com Spring Boot ou Python 3.14 com Flask/FastAPI), adotou-se **Node.js LTS 22 com Express + MySQL 8.0** pela unificação da linguagem TypeScript/JavaScript entre frontend e backend, compartilhamento direto do modelo de domínio e máquina de estados, baixo consumo de memória em APIs I/O-bound e facilidade de execução local com `node src/server.js`.

## Estrutura do repositório

```text
nassauTickets/
├── backend/
│   ├── sql/schema.sql       # DDL MySQL 8.0 (tabelas, índices e único gestor)
│   ├── src/domain.js        # Regras de negócio, concorrência e estados
│   ├── src/server.js        # API REST HTTP/JSON
│   ├── src/domain.test.js   # Testes automatizados do backend
│   └── package.json
├── docs/
│   ├── branding/            # Direção visual e identidade
│   ├── mer/                 # Modelo Entidade-Relacionamento
│   ├── mockups/             # Fluxos e capturas verificadas
│   ├── models/uml/          # Máquina de estados e diagramas UML
│   └── requirements/        # Requisitos RF/RNF, regras e decisões
├── frontend/
│   ├── public/              # Favicon vetorial/PNG e manifest PWA
│   ├── src/components/      # Componentes reutilizáveis (AudioControl, Heading, StatusBadge)
│   ├── src/hooks/           # Hooks de estado sincronizado e comandos
│   ├── src/pages/           # Totem, Atendimento, Painel, Login, Relatórios, Gestão
│   ├── src/services/        # TicketService, MockTicketService, RestTicketService, reportBuilder
│   ├── src/theme/           # Estilos clínicos responsivos (desktop e mobile)
│   └── src/types/           # Modelos e contratos TypeScript
├── .gitignore
├── LICENSE
└── README.md
```

## Instalação e execução

### 1. Executar o frontend

```sh
cd frontend
npm install
npm run dev
```

Acesse o endereço exibido pelo Vite (por padrão `http://localhost:5173`).

Comandos de validação do frontend:

```sh
npm run lint
npm run test.unit -- --run
npm run build
```

### 2. Executar o backend (opcional — modo API REST)

Em outro terminal:

```sh
cd backend
npm start
```

Para conectar o frontend diretamente ao backend REST, configure a variável de ambiente `VITE_API_URL=http://localhost:3001` em `frontend/.env` antes de iniciar o Vite. Para executar os testes do backend:

```sh
cd backend
npm test
```

### Credenciais de demonstração

| Usuário | Senha | Perfil | Acesso |
| :--- | :--- | :--- | :--- |
| `gestor` | `123456` | AA + Gestor único | Atendimento, Relatórios e Gestão |
| `atendente1` | `123456` | Agente Atendente (AA) | Atendimento no guichê |
| `atendente2` | `123456` | Agente Atendente (AA) | Atendimento no guichê |

## Branches e fluxo Git

- **`dev`**: branch principal de desenvolvimento, com commits pequenos e descritivos em português.
- **`main`**: branch estável integrada a partir de `dev` via merge ao final das entregas.

## Licença

Projeto licenciado sob a licença MIT. Consulte o arquivo [LICENSE](LICENSE).

## Membros

| Nome | Matrícula | Papel |
| :--- | :--- | :--- |
| Joelly Fernanda | 01781734 | Scrum Master |
| Henry Torres | 01852068 | Desenvolvedor |
| Danilo Gabriel | 01792132 | Desenvolvedor |
| Lucas Silva | 01798602 | Documentador |
| Luiz Eduardo | 01803321 | Testador |
| Laryssa Eduarda Nascimento | 01814379 | Documentador |
| Maria Eduarda Aguiar | 01810256 | Testador |
