describe('Query conditions', () => {
  it('adds a condition to the matcher', () => {
    cy.visit('/query?types=users');

    cy.get('[data-testid="matcher-path"]').type('payload.userId');
    cy.get('[data-testid="matcher-operator"]').select('$gte');
    cy.get('[data-testid="matcher-value"]').type('1');
    cy.get('[data-testid="matcher-add-rule"]').click();

    cy.contains('[role=listitem]', 'payload.userId').should('be.visible');
    cy.get('#matcher').invoke('val').should('include', '$gte');
  });

  it('returns 8 user-actions events for the ISO date range operator matcher', () => {
    // The seed data puts user action i at a random time within [2026-01-01T00:00Z + i * 15min, + (i + 1) * 15min),
    // so this range contains exactly the actions 10 to 17.
    const matcher = {
      payload: {
        at: {
          $gte: '2026-01-01T02:30:00.000Z',
          $lt: '2026-01-01T04:30:00.000Z'
        }
      }
    };

    cy.visit(`/query?types=user-actions&matcher=${encodeURIComponent(JSON.stringify(matcher))}`);
    cy.contains('Showing').should('be.visible');
    cy.contains('Showing 8 events').should('be.visible');
  });
});


