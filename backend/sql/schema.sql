-- Script DDL MySQL 8.0 para o sistema nassauTickets
CREATE DATABASE IF NOT EXISTS nassau_tickets
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE nassau_tickets;

CREATE TABLE IF NOT EXISTS atendentes (
  id VARCHAR(48) PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  login VARCHAR(60) NOT NULL UNIQUE,
  matricula VARCHAR(32) NOT NULL,
  senha_hash VARCHAR(255) NOT NULL,
  gestor BOOLEAN NOT NULL DEFAULT FALSE,
  gestor_unico TINYINT GENERATED ALWAYS AS (IF(gestor = 1, 1, NULL)) STORED UNIQUE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE IF NOT EXISTS guiches (
  id INT PRIMARY KEY AUTO_INCREMENT,
  identificacao VARCHAR(40) NOT NULL UNIQUE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE IF NOT EXISTS senhas (
  id VARCHAR(20) PRIMARY KEY,
  tipo ENUM('SP', 'SG', 'SE') NOT NULL,
  estado ENUM(
    'EMITIDA',
    'AGUARDANDO',
    'CHAMADA',
    'CHAMADA_NOVAMENTE',
    'EM_ATENDIMENTO',
    'ATENDIDA',
    'NÃO_COMPARECEU',
    'DESCARTADA'
  ) NOT NULL DEFAULT 'AGUARDANDO',
  guiche_id INT NULL,
  atendente_id VARCHAR(48) NULL,
  emitida_em DATETIME(3) NOT NULL,
  primeira_chamada_em DATETIME(3) NULL,
  segunda_chamada_em DATETIME(3) NULL,
  iniciada_em DATETIME(3) NULL,
  finalizada_em DATETIME(3) NULL,
  duracao_efetiva_seg INT NULL,
  INDEX idx_senhas_tipo_estado (tipo, estado, emitida_em),
  INDEX idx_senhas_emitida_em (emitida_em),
  CONSTRAINT fk_senhas_guiche FOREIGN KEY (guiche_id) REFERENCES guiches (id),
  CONSTRAINT fk_senhas_atendente FOREIGN KEY (atendente_id) REFERENCES atendentes (id)
);

CREATE TABLE IF NOT EXISTS eventos_atendimento (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  senha_id VARCHAR(20) NOT NULL,
  atendente_id VARCHAR(48) NULL,
  guiche_id INT NULL,
  estado_resultante VARCHAR(32) NOT NULL,
  ocorrido_em DATETIME(3) NOT NULL,
  INDEX idx_eventos_senha (senha_id, ocorrido_em),
  CONSTRAINT fk_eventos_senha FOREIGN KEY (senha_id) REFERENCES senhas (id),
  CONSTRAINT fk_eventos_atendente FOREIGN KEY (atendente_id) REFERENCES atendentes (id),
  CONSTRAINT fk_eventos_guiche FOREIGN KEY (guiche_id) REFERENCES guiches (id)
);

INSERT IGNORE INTO atendentes (id, nome, login, matricula, senha_hash, gestor, ativo) VALUES
  ('att-gestor', 'Ana Paula Mendes', 'gestor', '01781734', '123456', TRUE, TRUE),
  ('att-01', 'Carlos Eduardo', 'atendente1', '01852068', '123456', FALSE, TRUE),
  ('att-02', 'Mariana Costa', 'atendente2', '01792132', '123456', FALSE, TRUE);

INSERT IGNORE INTO guiches (id, identificacao, ativo) VALUES
  (1, 'Guichê 01', TRUE),
  (2, 'Guichê 02', TRUE),
  (3, 'Guichê 03', TRUE);
