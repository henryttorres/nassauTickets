describe("Fluxo completo de atendimento", () => {
  it("emite no totem, autentica atendente, chama, apresenta no painel e finaliza", () => {
    cy.visit("/totem");
    cy.contains("button", "Atendimento prioritário").click();
    cy.contains("Pronto. Agora é só aguardar.").should("be.visible");
    cy.get(".ticket-number")
      .invoke("text")
      .then((number) => {
        cy.contains(".desktop-nav a", "Atendimento").click();
        cy.contains("button", "Preencher Gestora").click();
        cy.contains("button", "Entrar no sistema").click();
        cy.contains("button", "Chamar próxima senha").click();
        cy.contains("button", "Chamar novamente").click();
        cy.contains("button", "Cliente não compareceu").should("be.visible");
        cy.contains(".desktop-nav a", "Painel").click();
        cy.get(".call-display")
          .should("contain", number)
          .and("contain", "Última chamada");
        cy.get(".history li").should("have.length", 2);
        cy.contains(".desktop-nav a", "Atendimento").click();
        cy.contains("button", "Iniciar atendimento").click();
        cy.contains("button", "Finalizar atendimento").click();
        cy.contains("button", "Chamar próxima senha").should("be.disabled");
      });
  });
});
