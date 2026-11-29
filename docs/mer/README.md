# MER — Banco de Dados MySQL 8.0

O script DDL completo encontra-se em [backend/sql/schema.sql](../../backend/sql/schema.sql).

```mermaid
erDiagram
    ATENDENTES ||--o{ SENHAS : atende
    GUICHES ||--o{ SENHAS : recebe
    SENHAS ||--o{ EVENTOS_ATENDIMENTO : registra
    ATENDENTES ||--o{ EVENTOS_ATENDIMENTO : executa
    GUICHES ||--o{ EVENTOS_ATENDIMENTO : vincula

    ATENDENTES {
        varchar id PK
        varchar nome
        varchar login UK
        varchar matricula
        varchar senha_hash
        boolean gestor
        tinyint gestor_unico UK
        boolean ativo
    }
    GUICHES {
        int id PK
        varchar identificacao UK
        boolean ativo
    }
    SENHAS {
        varchar id PK
        enum tipo
        enum estado
        int guiche_id FK
        varchar atendente_id FK
        datetime emitida_em
        datetime primeira_chamada_em
        datetime segunda_chamada_em
        datetime iniciada_em
        datetime finalizada_em
        int duracao_efetiva_seg
    }
    EVENTOS_ATENDIMENTO {
        bigint id PK
        varchar senha_id FK
        varchar atendente_id FK
        int guiche_id FK
        varchar estado_resultante
        datetime ocorrido_em
    }
```

A coluna gerada `gestor_unico` com restrição `UNIQUE` assegura em nível de banco de dados que exista no máximo um agente atendente com perfil adicional de gestor.
