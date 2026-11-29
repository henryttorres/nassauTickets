# Diagramas UML — Estados e Fluxo de Atendimento

## Máquina de estados da senha

```mermaid
stateDiagram-v2
    [*] --> EMITIDA: emissão solicitada no totem
    EMITIDA --> AGUARDANDO: registro confirmado na fila
    AGUARDANDO --> CHAMADA: atendente chama próxima
    CHAMADA --> EM_ATENDIMENTO: cliente comparece na 1ª chamada
    CHAMADA --> CHAMADA_NOVAMENTE: botão Chamar Novamente
    CHAMADA_NOVAMENTE --> EM_ATENDIMENTO: cliente comparece na última chamada
    CHAMADA_NOVAMENTE --> NÃO_COMPARECEU: ausência confirmada após 2 chamadas
    EM_ATENDIMENTO --> ATENDIDA: finalizar atendimento
    AGUARDANDO --> DESCARTADA: encerrar expediente (17h)
    CHAMADA --> DESCARTADA: encerrar expediente (17h)
    CHAMADA_NOVAMENTE --> DESCARTADA: encerrar expediente (17h)
    ATENDIDA --> [*]
    NÃO_COMPARECEU --> [*]
    DESCARTADA --> [*]
```

## Diagrama de casos de uso

```mermaid
flowchart LR
    AC["Agente Cliente (Anônimo)"] --> UC1["Emitir Senha (SP / SG / SE)"]
    AC --> UC2["Acompanhar Painel e Áudio"]
    AA["Agente Atendente"] --> UC3["Autenticar Login"]
    AA --> UC4["Chamar / Repetir / Iniciar / Finalizar"]
    AA --> UC5["Confirmar Ausência (2 chamadas)"]
    G["AA Gestor Único"] --> UC3
    G --> UC6["Consultar Relatórios e Auditoria"]
    G --> UC7["Gerenciar Atendentes e Guichês"]
```
