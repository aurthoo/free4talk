import { expect, test, type Page } from '@playwright/test';
import { TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND } from '../packages/multiplayer/src/room-generation';

const hostOrigin = 'https://www.free4talk.com';
const gameOrigin = hostOrigin;
const gameDevServer = 'http://127.0.0.1:4174';
const hostUrl = `${hostOrigin}/e2e-room`;
const hostDiagnostics: string[] = [];

test.beforeEach(() => {
  hostDiagnostics.length = 0;
});

test.afterEach(async ({}, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus && hostDiagnostics.length > 0) {
    await testInfo.attach('host-iframe-diagnostics', {
      body: hostDiagnostics.join('\n'),
      contentType: 'text/plain',
    });
  }
});

type Participant = { id: string; role: 'OWNER' | 'GUEST' | 'SPECTATOR' };
type RelayMessage = { from: string; to: string; data: unknown };

interface HostClient {
  id: string;
  page: Page;
  connectPeer(peer: HostClient): void;
  setBootstrapResponseDelivery(enabled: boolean): void;
  close(): Promise<void>;
}

function isBootstrapResponse(data: unknown): boolean {
  return typeof data === 'object' && data !== null &&
    (data as { kind?: unknown }).kind === TIC_TAC_TOE_ROOM_BOOTSTRAP_KIND &&
    (data as { type?: unknown }).type === 'RESPONSE';
}

const hostHarness = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Free4Talk host E2E harness</title></head>
  <body>
    <iframe title="Tic-Tac-Toe game" src="${gameOrigin}/"></iframe>
    <script>
      (() => {
        const frame = document.querySelector('iframe');
        let identity = null;
        let participants = [];
        const send = (event) => frame.contentWindow.postMessage(event, '${gameOrigin}');
        window.__sendHost = send;
        window.__setHostState = (nextIdentity, nextParticipants) => {
          identity = nextIdentity;
          participants = nextParticipants;
          send({ cmd: 'ME', data: identity });
          // Production Free4Talk hosts report remote participants only; the
          // local participant is identified exclusively through ME. Mirror
          // that contract so the suite exercises the real host shape.
          send({
            cmd: 'PARTICIPANT_LIST',
            data: participants.filter((p) => p.id !== nextIdentity.id),
          });
          send({ cmd: 'READY' });
        };
        window.addEventListener('message', (event) => {
          if (event.source !== frame.contentWindow || event.origin !== '${gameOrigin}') return;
          if (!event.data || typeof event.data !== 'object') return;
          if (event.data.cmd === 'READY' && identity) {
            window.__setHostState(identity, participants);
            return;
          }
          if (event.data.cmd === 'MESSAGE' && event.data.protocol === 'TCP') {
            window.relayGameMessage({
              from: identity.id,
              to: event.data.to,
              data: event.data.data,
            });
          }
        });
      })();
    </script>
  </body>
</html>`;

async function createHostClient(
  browser: import('@playwright/test').Browser,
  id: string,
  role: Participant['role'],
  participants: Participant[],
): Promise<HostClient> {
  const context = await browser.newContext();
  const page = await context.newPage();
  let peerClient: HostClient | null = null;
  let bootstrapDelivery = true;

  page.on('requestfailed', (request) => {
    hostDiagnostics.push(`Request failed: ${request.method()} ${request.url()} (${request.failure()?.errorText ?? 'unknown'})`);
  });
  page.on('pageerror', (error) => hostDiagnostics.push(`Page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') hostDiagnostics.push(`Console error: ${message.text()}`);
  });

  await page.exposeBinding('relayGameMessage', async (_source, message: RelayMessage) => {
    if (!peerClient || !message.to.split('|').includes(peerClient.id)) return;
    if (!bootstrapDelivery && isBootstrapResponse(message.data)) return;
    await peerClient.page.evaluate((incoming) => {
      const hostWindow = window as Window & {
        __sendHost?: (event: unknown) => void;
      };
      hostWindow.__sendHost?.({
        cmd: 'MESSAGE',
        from: incoming.from,
        data: incoming.data,
      });
    }, message);
  });

  // Serve the Vite app through the official HTTPS origin so the host bridge's
  // strict origin checks remain active without mixed-content iframe blocking.
  const proxyGameRequest = async (route: import('@playwright/test').Route) => {
    const requestUrl = new URL(route.request().url());
    const targetUrl = `${gameDevServer}${requestUrl.pathname}${requestUrl.search}`;
    const response = await route.fetch({
      url: targetUrl,
      headers: { ...route.request().headers(), host: '127.0.0.1:4174' },
    });
    if (!response.ok()) {
      hostDiagnostics.push(`Proxy ${requestUrl.href} -> ${targetUrl} returned ${response.status()}`);
    }
    await route.fulfill({ response });
  };

  await page.route(`${hostOrigin}/**`, proxyGameRequest);
  await page.route(`${hostOrigin}/`, proxyGameRequest);
  await page.route(`${hostOrigin}/external-app-client.html**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body><div aria-label="Free4Talk profile placeholder"></div></body></html>',
    }),
  );
  await page.route(hostUrl, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: hostHarness }),
  );
  await page.goto(hostUrl);
  await page.locator('iframe[title="Tic-Tac-Toe game"]').waitFor();

  await page.evaluate(({ id: participantId, role: participantRole, roster }) => {
    const hostWindow = window as Window & {
      __setHostState?: (identity: Participant, participants: Participant[]) => void;
    };
    hostWindow.__setHostState?.(
      { id: participantId, role: participantRole } as Participant,
      roster,
    );
  }, { id, role, roster: participants });

  return {
    id,
    page,
    connectPeer: (peer) => { peerClient = peer; },
    setBootstrapResponseDelivery: (enabled) => { bootstrapDelivery = enabled; },
    close: async () => context.close(),
  };
}

test('two independent Free4Talk clients synchronize authorized moves', async ({ browser }) => {
  const roster: Participant[] = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
  ];
  const owner = await createHostClient(browser, 'owner-1', 'OWNER', roster);
  const guest = await createHostClient(browser, 'guest-1', 'GUEST', roster);
  owner.connectPeer(guest);
  guest.connectPeer(owner);

  try {
    const ownerGame = owner.page.frameLocator('iframe');
    const guestGame = guest.page.frameLocator('iframe');

    await expect(ownerGame.getByRole('status')).toContainText('Multiplayer ready');
    await expect(guestGame.getByRole('status')).toContainText('Multiplayer ready');
    await expect(ownerGame.getByRole('group', { name: 'Player turn status' })).toContainText('You');
    await expect(guestGame.getByRole('group', { name: 'Player turn status' })).toContainText('You');

    const ownerFirstCell = ownerGame.getByRole('button', { name: 'Cell 1: empty' });
    await expect(ownerFirstCell).toBeEnabled();
    await ownerFirstCell.click();

    await expect(ownerGame.getByRole('button', { name: 'Cell 1: X' })).toBeVisible();
    await expect(guestGame.getByRole('button', { name: 'Cell 1: X' })).toBeVisible();
    await expect(guestGame.getByRole('button', { name: 'Cell 4: empty' })).toBeEnabled();

    await guestGame.getByRole('button', { name: 'Cell 4: empty' }).click();
    await expect(ownerGame.getByRole('button', { name: 'Cell 4: O' })).toBeVisible();
    await expect(guestGame.getByRole('button', { name: 'Cell 4: O' })).toBeVisible();

    await expect(ownerGame.getByRole('button', { name: 'Cell 2: empty' })).toBeEnabled();
    await expect(guestGame.getByRole('button', { name: 'Cell 2: empty' })).toBeDisabled();
  } finally {
    await owner.close();
    await guest.close();
  }
});

test('a reconnected guest recovers the live game and completes rematch decisions', async ({ browser }) => {
  const roster: Participant[] = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
  ];
  const owner = await createHostClient(browser, 'owner-1', 'OWNER', roster);
  let guest = await createHostClient(browser, 'guest-1', 'GUEST', roster);
  owner.connectPeer(guest);
  guest.connectPeer(owner);

  try {
    const ownerGame = owner.page.frameLocator('iframe');
    let guestGame = guest.page.frameLocator('iframe');

    await expect(ownerGame.getByRole('status')).toContainText('Multiplayer ready');
    await expect(guestGame.getByRole('status')).toContainText('Multiplayer ready');

    await ownerGame.getByRole('button', { name: 'Cell 1: empty' }).click();
    await expect(guestGame.getByRole('button', { name: 'Cell 1: X' })).toBeVisible();
    await guestGame.getByRole('button', { name: 'Cell 4: empty' }).click();
    await expect(ownerGame.getByRole('button', { name: 'Cell 4: O' })).toBeVisible();

    await guest.close();
    guest = await createHostClient(browser, 'guest-1', 'GUEST', roster);
    owner.connectPeer(guest);
    guest.connectPeer(owner);
    guestGame = guest.page.frameLocator('iframe');

    await expect(guestGame.getByRole('status')).toContainText('Multiplayer ready');
    await expect(guestGame.getByRole('button', { name: 'Cell 1: X' })).toBeVisible();
    await expect(guestGame.getByRole('button', { name: 'Cell 4: O' })).toBeVisible();

    await ownerGame.getByRole('button', { name: 'Cell 2: empty' }).click();
    await guestGame.getByRole('button', { name: 'Cell 5: empty' }).click();
    await ownerGame.getByRole('button', { name: 'Cell 3: empty' }).click();
    await expect(guestGame.getByRole('button', { name: 'Cell 3: X' })).toBeVisible();

    await ownerGame.getByRole('button', { name: 'Request rematch' }).click();
    await expect(guestGame.getByRole('button', { name: 'Accept rematch' })).toBeVisible();
    await guestGame.getByRole('button', { name: 'Decline' }).click();
    await expect(ownerGame.getByRole('button', { name: 'Request rematch' })).toBeVisible();
    await expect(ownerGame.getByRole('button', { name: 'Cell 1: X' })).toBeVisible();

    await ownerGame.getByRole('button', { name: 'Request rematch' }).click();
    await expect(ownerGame.getByRole('button', { name: 'Cancel request' })).toBeVisible();
    await ownerGame.getByRole('button', { name: 'Cancel request' }).click();
    await expect(guestGame.getByRole('button', { name: 'Request rematch' })).toBeVisible();

    await ownerGame.getByRole('button', { name: 'Request rematch' }).click();
    await guestGame.getByRole('button', { name: 'Accept rematch' }).click();
    await expect(ownerGame.getByRole('button', { name: 'Cell 1: empty' })).toBeEnabled();
    await expect(guestGame.getByRole('button', { name: 'Cell 1: empty' })).toBeDisabled();
  } finally {
    await owner.close();
    await guest.close();
  }
});

test('a spectator without a host-authorized player assignment cannot make moves', async ({ browser }) => {
  const roster: Participant[] = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
    { id: 'spectator-1', role: 'SPECTATOR' },
  ];
  const spectator = await createHostClient(browser, 'spectator-1', 'SPECTATOR', roster);

  try {
    const game = spectator.page.frameLocator('iframe');
    await expect(game.getByRole('button', { name: 'Cell 1: empty' })).toBeVisible();
    await expect(game.getByRole('button', { name: 'Cell 1: empty' })).toBeDisabled();
    await expect(game.getByRole('group', { name: 'Player turn status' })).toHaveCount(0);
  } finally {
    await spectator.close();
  }
});

test('a guest recovers from timed-out bootstrap responses after a manual retry', async ({ browser }) => {
  // The bounded retry window is ~15s plus browser startup; 60s keeps CI headroom.
  test.setTimeout(60_000);
  const roster: Participant[] = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
  ];
  const owner = await createHostClient(browser, 'owner-1', 'OWNER', roster);
  // Arm suppression before peers connect so the first bootstrap round-trip
  // cannot complete; the guest must exhaust its bounded retry window.
  owner.setBootstrapResponseDelivery(false);
  const guest = await createHostClient(browser, 'guest-1', 'GUEST', roster);
  owner.connectPeer(guest);
  guest.connectPeer(owner);

  try {
    const ownerGame = owner.page.frameLocator('iframe');
    const guestGame = guest.page.frameLocator('iframe');

    // The OWNER does not bootstrap through responses, so it is unaffected.
    await expect(ownerGame.getByRole('status')).toContainText('Multiplayer ready');

    // Ten 1.5-second attempts must exhaust before the failure state appears.
    await expect(guestGame.getByRole('status'))
      .toContainText('Room connection failed', { timeout: 45_000 });
    await expect(guestGame.getByText('Could not establish a room session')).toBeVisible();
    const retryButton = guestGame.getByRole('button', { name: 'Retry connection' });
    await expect(retryButton).toBeVisible();

    owner.setBootstrapResponseDelivery(true);
    await retryButton.click();
    await expect(guestGame.getByRole('status')).toContainText('Multiplayer ready', { timeout: 15_000 });
    await expect(ownerGame.getByRole('status')).toContainText('Multiplayer ready');
  } finally {
    await owner.close();
    await guest.close();
  }
});
