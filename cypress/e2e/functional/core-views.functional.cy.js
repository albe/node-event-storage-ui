describe('Core views', () => {
  it('shows stream list and opens a stream detail', () => {
    cy.visit('/streams');
    cy.contains('h1', 'Streams').should('be.visible');
    cy.get('table tbody tr').its('length').should('be.greaterThan', 0);

    cy.get('table tbody tr a')
      .first()
      .then(($streamLink) => {
        const streamName = $streamLink.attr('title');
        cy.visit($streamLink.attr('href'));
        cy.contains('h1', streamName).should('be.visible');
      });
  });

  it('filters streams by name and shows matches inside of groups', () => {
    cy.visit('/streams');
    cy.get('input[type=search]').type('2026/03');
    cy.get('table tbody tr a[title]').should('have.length', 1).and('have.attr', 'title', 'requests/2026/03');
  });

  it('expands an event to its payload and metadata', () => {
    cy.visit('/streams/users');
    cy.get('table tbody button[aria-expanded=false]').first().click();
    cy.contains('.event-detail', 'committedAt').should('be.visible');
  });

  it('pages through a stream in both directions', () => {
    cy.visit('/streams/user-actions');
    cy.contains('156–180 of 180').should('be.visible');
    cy.contains('a', 'Next').click();
    cy.contains('131–155 of 180').should('be.visible');
    cy.contains('a', 'Oldest first').click();
    cy.contains('1–25 of 180').should('be.visible');
  });

  it('creates a consumer from the create page and opens its details', () => {
    const consumerName = Cypress._.uniqueId('cypress-core-');

    cy.visit('/consumers/create');
    cy.contains('h1', 'Create consumer').should('be.visible');
    cy.get('#streamName option')
      .first()
      .then(($option) => {
        cy.get('#streamName').select($option.val());
      });
    cy.get('#consumerName').type(consumerName);
    cy.contains('button', 'Create consumer').click();
    // Wait for the create action to finish before navigating away, or the request is aborted.
    cy.contains('[role=alert]', `${consumerName}" created`).should('be.visible');

    cy.visit('/consumers');
    cy.contains('h1', 'Consumers').should('be.visible');
    cy.contains('table tbody tr td a', `${consumerName}`).click();
    cy.url().should('contain', `.${consumerName}`)
    cy.contains('h1', consumerName).should('be.visible');
    cy.contains('Position').should('be.visible');
    cy.contains('State').should('be.visible');
  });
});

