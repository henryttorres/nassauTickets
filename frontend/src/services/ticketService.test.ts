import { beforeEach, describe, expect, it } from "vitest";
import { MockTicketService } from "./ticketService";
import type { TicketType } from "../types/ticket";

let service: MockTicketService;
let now: Date;

beforeEach(() => {
  now = new Date(2026, 9, 3, 10);
  service = new MockTicketService(() => now, 0);
});

async function finishNext() {
  const next = await service.callNext(1);
  await service.act(next.id, "start");
  await service.act(next.id, "finish");
  return next;
}

describe("serviço demonstrativo de senhas", () => {
  it("numera por tipo, registra EMITIDA -> AGUARDANDO e reinicia a sequência no próximo dia", async () => {
    const first = await service.issue("SP");
    expect(first.id).toBe("261003-SP001");
    expect(first.transitions?.map((item) => item.status)).toEqual([
      "EMITIDA",
      "AGUARDANDO",
    ]);
    expect((await service.issue("SG")).id).toBe("261003-SG001");
    expect((await service.issue("SP")).id).toBe("261003-SP002");
    now = new Date(2026, 9, 4, 10);
    expect((await service.issue("SP")).id).toBe("261004-SP001");
  });

  it("alterna SP com SE/SG, preservando FIFO dentro de cada tipo", async () => {
    for (const type of ["SG", "SP", "SE", "SP", "SE"] as TicketType[])
      await service.issue(type);
    const order = [];
    for (let i = 0; i < 5; i++) order.push((await finishNext()).id);
    expect(order).toEqual([
      "261003-SP001",
      "261003-SE001",
      "261003-SP002",
      "261003-SE002",
      "261003-SG001",
    ]);
  });

  it("atende a fila disponível quando não existe a prioridade alternada", async () => {
    await service.issue("SP");
    await service.issue("SP");
    expect((await finishNext()).type).toBe("SP");
    expect((await finishNext()).type).toBe("SP");
    await service.issue("SG");
    expect((await finishNext()).type).toBe("SG");
  });

  it("não permite iniciar ou finalizar antes da chamada", async () => {
    const ticket = await service.issue("SG");
    await expect(service.act(ticket.id, "start")).rejects.toThrow(
      "não é permitida",
    );
    await expect(service.act(ticket.id, "finish")).rejects.toThrow(
      "não é permitida",
    );
    await service.callNext(1);
    await expect(service.act(ticket.id, "finish")).rejects.toThrow(
      "não é permitida",
    );
    await service.act(ticket.id, "start");
    expect((await service.act(ticket.id, "finish")).status).toBe("ATENDIDA");
    await expect(service.act(ticket.id, "finish")).rejects.toThrow(
      "não é permitida",
    );
  });

  it("só registra ausência após duas chamadas, sem campos de atendimento", async () => {
    const ticket = await service.issue("SE");
    await service.callNext(1);
    await expect(service.act(ticket.id, "absent")).rejects.toThrow();
    await service.act(ticket.id, "recall");
    await expect(service.act(ticket.id, "recall")).rejects.toThrow();
    const absent = await service.act(ticket.id, "absent");
    expect(absent.status).toBe("NÃO_COMPARECEU");
    expect(absent.firstCallAt).toBeDefined();
    expect(absent.secondCallAt).toBeDefined();
    expect(absent.startedAt).toBeUndefined();
    expect(absent.finishedAt).toBeUndefined();
  });

  it("permite atendimento na segunda chamada e registra horários", async () => {
    const ticket = await service.issue("SG");
    await service.callNext(2);
    await service.act(ticket.id, "recall");
    now = new Date(2026, 9, 3, 10, 2);
    await service.act(ticket.id, "start");
    now = new Date(2026, 9, 3, 10, 5);
    const done = await service.act(ticket.id, "finish");
    expect(done.counter).toBe(2);
    expect(done.startedAt).not.toBe(done.finishedAt);
  });

  it("não duplica a senha entre comandos concorrentes dentro deste mock", async () => {
    await service.issue("SG");
    await service.issue("SG");
    const [one, two] = await Promise.all([
      service.callNext(1),
      service.callNext(2),
    ]);
    expect(one.id).not.toBe(two.id);
    await expect(service.callNext(1)).rejects.toThrow("Conclua");
  });

  it("bloqueia duas chamadas simultâneas para o mesmo guichê", async () => {
    await service.issue("SG");
    await service.issue("SG");
    const results = await Promise.allSettled([
      service.callNext(1),
      service.callNext(1),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      service
        .getSnapshot()
        .tickets.filter((ticket) => ticket.status === "AGUARDANDO"),
    ).toHaveLength(1);
  });

  it("mantém só cinco chamadas efetivadas, contando a segunda chamada", async () => {
    await service.issue("SP");
    expect(service.getSnapshot().calls).toHaveLength(0);
    await service.callNext(1);
    await service.act("261003-SP001", "recall");
    expect(service.getSnapshot().calls[0].recall).toBe(true);
    await service.act("261003-SP001", "absent");
    for (let i = 0; i < 5; i++) {
      await service.issue("SG");
      await finishNext();
    }
    expect(service.getSnapshot().calls).toHaveLength(5);
    expect(service.getSnapshot().calls[0].ticketId).toBe("261003-SG005");
  });

  it("em falha, preserva estado e permite retomar após reconexão", async () => {
    await service.issue("SP");
    service.setAvailable(false);
    await expect(service.issue("SG")).rejects.toThrow("indisponível");
    await expect(service.callNext(1)).rejects.toThrow("indisponível");
    expect(service.getSnapshot().tickets).toHaveLength(1);
    expect(service.getSnapshot().calls).toHaveLength(0);
    service.setAvailable(true);
    expect((await service.callNext(1)).type).toBe("SP");
  });

  it("encerra fila e chamadas não iniciadas, mas deixa concluir o atendimento", async () => {
    const one = await service.issue("SG");
    await service.callNext(1);
    await service.act(one.id, "start");
    await service.issue("SG");
    await service.callNext(2);
    await service.issue("SP");
    service.setOpen(false);
    expect(
      service
        .getSnapshot()
        .tickets.filter((ticket) => ticket.status === "DESCARTADA"),
    ).toHaveLength(2);
    await expect(service.issue("SG")).rejects.toThrow("encerrado");
    await expect(service.callNext(3)).rejects.toThrow("encerrado");
    expect((await service.act(one.id, "finish")).status).toBe("ATENDIDA");
  });

  it("recusa fila vazia e guichê inexistente", async () => {
    await expect(service.callNext(1)).rejects.toThrow("Nenhuma senha");
    await expect(service.callNext(4)).rejects.toThrow("inválido");
  });

  it("autentica atendente e gestor e garante apenas um único gestor", async () => {
    await expect(service.login("gestor", "errada")).rejects.toThrow("inválidos");
    const operator = await service.login("atendente1", "123456");
    expect(operator.role).toBe("ATENDENTE");

    await expect(
      service.createAttendant({
        name: "Novo Atendente",
        username: "atendente3",
        registration: "01859999",
        password: "123456",
        role: "ATENDENTE",
      }),
    ).rejects.toThrow("restrito");

    await service.logout();
    const manager = await service.login("gestor", "123456");
    expect(manager.role).toBe("GESTOR");

    await expect(
      service.createAttendant({
        name: "Segundo Gestor",
        username: "gestor2",
        registration: "01850000",
        password: "123456",
        role: "GESTOR",
      }),
    ).rejects.toThrow("único atendente");

    const created = await service.createAttendant({
      name: "Fernanda Alves",
      username: "atendente3",
      registration: "01850010",
      password: "123456",
      role: "ATENDENTE",
    });
    expect(created.role).toBe("ATENDENTE");

    const counter = await service.createCounter("Guichê 04");
    expect(counter.id).toBe(4);
  });

  it("controla expediente 7h-17h no modo relógio", async () => {
    service.setScheduleMode("clock");
    now = new Date(2026, 9, 3, 6, 59);
    await expect(service.issue("SP")).rejects.toThrow("Expediente encerrado");

    now = new Date(2026, 9, 3, 7, 0);
    const ticket = await service.issue("SP");
    await service.callNext(1);
    await service.act(ticket.id, "start");

    now = new Date(2026, 9, 3, 17, 0);
    await expect(service.issue("SG")).rejects.toThrow("Expediente encerrado");
    expect((await service.act(ticket.id, "finish")).status).toBe("ATENDIDA");
  });

  it("gera relatórios diário e mensal deixando campos em branco para não atendidas", async () => {
    await service.login("gestor", "123456");
    const attended = await service.issue("SP");
    await service.callNext(1);
    now = new Date(2026, 9, 3, 10, 12);
    await service.act(attended.id, "start");
    now = new Date(2026, 9, 3, 10, 27);
    await service.act(attended.id, "finish");

    const absent = await service.issue("SG");
    await service.callNext(2);
    await service.act(absent.id, "recall");
    await service.act(absent.id, "absent");

    const daily = service.getReports("daily", "2026-10-03");
    expect(daily.summary.totalIssued).toBe(2);
    expect(daily.summary.totalAttended).toBe(1);
    expect(daily.summary.totalAbsent).toBe(1);
    expect(daily.summary.averageDurationMinutes).toBe(15);

    const absentRow = daily.detailed.find((row) => row.id === absent.id)!;
    expect(absentRow.attendedAt).toBe("");
    expect(absentRow.counterLabel).toBe("");

    const attendedRow = daily.detailed.find((row) => row.id === attended.id)!;
    expect(attendedRow.attendedAt).toBeTruthy();
    expect(attendedRow.counterLabel).toBe("Guichê 01");

    const auditAbsent = daily.audit.find((row) => row.ticketId === absent.id)!;
    expect(auditAbsent.attendantName).toBe("Ana Paula Mendes");
    expect(auditAbsent.secondCallAt).toBeTruthy();
    expect(auditAbsent.startedAt).toBe("");

    const monthly = service.getReports("monthly", "2026-10");
    expect(monthly.summary.totalIssued).toBe(2);
  });
});
