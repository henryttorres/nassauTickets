# nassauTickets — Backend

Backend REST para o frontend React do projeto acadêmico nassauTickets.

## Stack

- Node.js LTS / ESM
- Express 5
- MySQL 8 (`mysql2/promise`)
- Zod
- JWT + bcryptjs
- Helmet + CORS + express-rate-limit
- Pino HTTP

## Arquitetura

```text
src/
├── config/          # ambiente e pool MySQL
├── controllers/     # HTTP
├── middlewares/     # autenticação, validação e erros
├── models/          # SQL/repositórios
├── routes/          # contrato REST
├── services/        # regras de negócio e transações
└── utils/           # erros, datas e mapeamento
server.js
schema.sql
```

## Instalação e execução

1. Instale Node.js LTS e MySQL 8.
2. Entre em `backend/`.
3. Execute `npm install`.
4. Crie `.env` a partir de `.env.example`.
5. Crie o banco:

```bash
mysql -u root -p < schema.sql
```

6. Gere os usuários de demonstração:

```bash
node scripts/seed.js
```

7. Inicie o servidor:

```bash
npm run dev
```

API disponível em `http://localhost:3001`.

## Usuários de demonstração (MySQL seed)

- `atendente@nassau.com` / `123456`
- `gestor@nassau.com` / `123456`

## Rotas principais

| Método | Rota | Acesso |
|---|---|---|
| GET | `/api/health` | público |
| POST | `/api/auth/login` | público |
| GET | `/api/auth/me` | autenticado |
| POST | `/api/tickets/emissao` | público / totem |
| POST | `/api/tickets/chamar-proximo` | atendente/gestor |
| PATCH | `/api/tickets/:id/status` | atendente/gestor |
| GET | `/api/tickets/painel` | público |
| GET | `/api/tickets/snapshot` | público |
| GET | `/api/relatorios?period=day` | gestor |
| GET | `/api/relatorios?period=month` | gestor |

## Concorrência e integração com o frontend

A emissão usa `sequencias_diarias` com linha bloqueada por data/tipo. A chamada usa `controle_fila` + seleção de ticket com `FOR UPDATE` em transação MySQL.

Para conectar o frontend à API MySQL real, configure `VITE_API_URL=http://localhost:3001/api` em `frontend/.env`. Sem `VITE_API_URL`, o frontend opera automaticamente em modo local persistente (`localStorage` + `BroadcastChannel`).
