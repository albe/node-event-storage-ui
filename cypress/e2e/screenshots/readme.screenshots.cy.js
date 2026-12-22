const dashboardScreenshotDelayMs = 100000;

describe('README screenshots', () => {
  beforeEach(() => cy.setCookie('theme', 'dark'));

  function visitQueryForFirstStream() {
    cy.visit('/streams');
    cy.contains('h1', 'Streams', { timeout: 20000 }).should('be.visible');

    cy.get('table tbody tr a', { timeout: 20000 })
      .first()
      .then(($streamLink) => {
        const href = $streamLink.attr('href');
        const streamName = decodeURIComponent(href.split('/').pop().split('?')[0]);
        cy.visit(`/query?types=${encodeURIComponent(streamName)}`);
      });
  }

  it('captures dashboard screenshot', () => {
    cy.visit('/');
    cy.contains('h1', 'Dashboard', { timeout: 20000 }).should('be.visible');
    cy.wait(dashboardScreenshotDelayMs);
    cy.screenshot('dashboard', { overwrite: true });
  });

  it('captures event stream screenshot', () => {
    cy.visit('/streams');
    cy.contains('h1', 'Streams', { timeout: 20000 }).should('be.visible');

    cy.get('table tbody tr a', { timeout: 20000 })
      .first()
      .then(($streamLink) => {
        cy.visit($streamLink.attr('href'));
      });

    cy.get('table.events', { timeout: 20000 }).should('be.visible');
    cy.screenshot('event-stream', { overwrite: true });
  });

  it('captures query page screenshot', () => {
    visitQueryForFirstStream();

    cy.contains('h1', 'Query', { timeout: 20000 }).should('be.visible');
    cy.screenshot('query-page', { overwrite: true });
  });

  it('captures query matcher screenshot', () => {
    visitQueryForFirstStream();

    cy.contains('button', 'Edit as JSON').click();
    cy.get('#matcher').type(
      JSON.stringify(
        {
          payload: {
            amount: {
              $gte: 100
            }
          }
        },
        null,
        2
      ),
      { parseSpecialCharSequences: false }
    );
    cy.contains('Run query').should('be.visible');
    cy.screenshot('query-matcher', { overwrite: true });
  });

  it('captures consumers preview screenshot', () => {
    cy.visit('/consumers/create');
    cy.contains('h1', 'Create consumer', { timeout: 20000 }).should('be.visible');
    cy.contains('button', 'Preview').click();
    cy.get('.json-view', { timeout: 20000 }).should('be.visible');
    cy.screenshot('consumers-preview-executed', { overwrite: true });
  });

  it('captures consumer browser screenshot', () => {
    cy.visit('/consumers/create');
    cy.get('#streamName').select('users');
    cy.get('#consumerName').type('user-count');
    cy.contains('button', 'Create consumer').click();
    cy.contains('[role=alert]', 'created').should('be.visible');

    cy.visit('/consumers');
    cy.contains('h1', 'Consumers', { timeout: 20000 }).should('be.visible');
    cy.get('table tbody tr', { timeout: 20000 }).its('length').should('be.greaterThan', 0);
    cy.screenshot('consumers-list', { overwrite: true });
  });

  it('captures consumer detail screenshot', () => {
    cy.visit('/consumers');
    cy.contains('h1', 'Consumers', { timeout: 20000 }).should('be.visible');
    cy.get('table tbody tr td a', { timeout: 20000 }).first().click();
    cy.contains('h2', 'State', { timeout: 20000 }).should('be.visible');
    cy.screenshot('consumers-detail', { overwrite: true });
  });

  it('captures commit-events screenshot', () => {
    cy.visit('/commit-events');
    cy.get('#streamName').type('orders');
    cy.get('#events').type(
      JSON.stringify(
        [{ type: 'OrderPlaced', orderId: 'abc-123', amount: 99.99, currency: 'USD' }],
        null,
        2
      ),
      { parseSpecialCharSequences: false }
    );
    cy.contains('OrderPlaced').should('be.visible');
    cy.screenshot('write-events-filled', { overwrite: true });
  });
});
