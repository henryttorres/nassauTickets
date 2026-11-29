import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TicketDomainService } from "./domain.js";

describe("backend domain service", () => {
  it("numera senhas, alterna SP com SE/SG e evita colisão concorrente", async () => {
    const service = new TicketDomainService({
      now: () => new Date(2026, 9, 3, 10, 0, 0),
    });

    const sg = await service.issue("SG");
    const sp = await service.issue("SP");
    const se = await service.issue("SE");

    assert.equal(sg.id, "261003-SG001");
    assert.equal(sp.id, "261003-SP001");
    assert.equal(se.id, "261003-SE001");
    assert.deepEqual(
      sp.transitions.map((t) => t.status),
      ["EMITIDA", "AGUARDANDO"],
    );

    const [first, second] = await Promise.all([
      service.callNext(1),
      service.callNext(2),
    ]);
    assert.equal(first.id, "261003-SP001");
    assert.equal(second.id, "261003-SE001");
  });

  it("impede cadastro de segundo gestor e respeita expediente no modo clock", async () => {
    let clock = new Date(2026, 9, 3, 10, 0, 0);
    const service = new TicketDomainService({ now: () => clock });
    const { token } = await service.login("gestor", "123456");

    await assert.rejects(
      service.createAttendant(
        {
          name: "Outro Gestor",
          username: "gestor2",
          registration: "999999",
          password: "123456",
          role: "GESTOR",
        },
        token,
      ),
      /único atendente/,
    );

    service.setScheduleMode("clock");
    clock = new Date(2026, 9, 3, 18, 0, 0);
    await assert.rejects(service.issue("SG"), /Expediente encerrado/);
  });
});
