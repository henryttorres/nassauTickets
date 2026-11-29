# Backend — nassauTickets

API REST em Node.js LTS 22+ preparada para integração com MySQL 8.0 (`sql/schema.sql`) e persistência local em JSON para execução imediata em desenvolvimento.

## Execução rápida

```sh
cd backend
npm start
```

O servidor inicia por padrão em `http://localhost:3001`. Para executar os testes automatizados do domínio:

```sh
npm test
```

## Banco de dados MySQL 8.0

O script DDL completo encontra-se em `sql/schema.sql`, contemplando as tabelas `atendentes` (com restrição de único gestor via coluna gerada única), `guiches`, `senhas` e `eventos_atendimento`.
