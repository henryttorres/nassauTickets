import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import App from "./App";
import { ticketService } from "./services/ticketService";

beforeEach(() => {
  ticketService.resetDemo();
  window.history.pushState({}, "", "/totem");
});

test("emite no totem, autentica operador, chama no guichê, exibe no painel e conclui", async () => {
  render(<App />);
  const issue = screen.getByRole("button", {
    name: /SP Atendimento prioritário/,
  });
  fireEvent.click(issue);
  fireEvent.click(issue);
  await screen.findByText("Pronto. Agora é só aguardar.");
  const number = screen.getByText(/^[0-9]{6}-SP001$/).textContent!;

  fireEvent.click(screen.getAllByRole("link", { name: "Painel" })[0]);
  expect(screen.queryByText(number)).toBeNull();

  fireEvent.click(screen.getAllByRole("link", { name: "Atendimento" })[0]);
  await screen.findByText("Entrar como atendente.");
  fireEvent.click(
    screen.getByRole("button", { name: /Preencher Gestora/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));

  await screen.findByRole("button", { name: "Chamar próxima senha" });
  fireEvent.click(screen.getByRole("button", { name: "Chamar próxima senha" }));
  await screen.findByRole("button", { name: "Iniciar atendimento" });
  fireEvent.click(screen.getByRole("button", { name: "Chamar novamente" }));
  await screen.findByRole("button", { name: "Cliente não compareceu" });

  fireEvent.click(screen.getAllByRole("link", { name: "Painel" })[0]);
  expect(screen.getAllByText(number).length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByText(/Última chamada/).length).toBeGreaterThanOrEqual(2);

  fireEvent.click(screen.getAllByRole("link", { name: "Atendimento" })[0]);
  fireEvent.click(screen.getByRole("button", { name: "Iniciar atendimento" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Finalizar atendimento" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Chamar próxima senha" }),
    ).toBeDisabled(),
  );
  expect(screen.getByText(`${number}: Atendida.`)).toBeDefined();

  fireEvent.click(screen.getAllByRole("link", { name: "Relatórios" })[0]);
  await screen.findByText("Indicadores do atendimento.");
  expect(screen.getAllByText(number).length).toBeGreaterThanOrEqual(1);
});

test("restringe acesso de atendente comum às rotas de gestão e relatórios", async () => {
  render(<App />);
  fireEvent.click(screen.getAllByRole("link", { name: "Gestão" })[0]);
  await screen.findByText("Entrar como atendente.");
  fireEvent.click(
    screen.getByRole("button", { name: /Preencher Atendente 1/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Entrar no sistema" }));
  await screen.findByText("Área exclusiva do gestor");
});
