import { expect, test, type Browser, type Page } from '@playwright/test';

const hostOrigin = 'https://www.free4talk.com';
const chessDevServer = 'http://127.0.0.1:4175';
const hostUrl = `${hostOrigin}/e2e-chess-room`;
const hostDiagnostics: string[] = [];

type Participant = { id: string; role: 'OWNER' | 'GUEST' };
type RelayMessage = { from: string; to: string; data: unknown };

interface ChessClient {
  readonly id: string;
  readonly page: Page;
  connectPeer(peer: ChessClient): void;
  close(): Promise<void>;
}

const hostHarness = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Free4Talk Chess E2E</title>
    <style>html, body { margin: 0; } iframe { display: block; width: 100%; height: 100vh; border: 0; }</style>
  </head>
  <body>
    <iframe title="Chess game" src="${hostOrigin}/"></iframe>
    <script>
      (() => {
        const frame = document.querySelector('iframe');
        let identity = null;
        let participants = [];
        const send = (event) => frame.contentWindow.postMessage(event, '${hostOrigin}');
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
          if (event.source !== frame.contentWindow || event.origin !== '${hostOrigin}') return;
          if (!event.data || typeof event.data !== 'object') return;
          if (event.data.cmd === 'READY' && identity) {
            window.__setHostState(identity, participants);
            return;
          }
          if (event.data.cmd === 'MESSAGE' && event.data.protocol === 'TCP') {
            window.relayChessMessage({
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

test.beforeEach(() => {
  hostDiagnostics.length = 0;
});

test.afterEach(async ({}, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus && hostDiagnostics.length > 0) {
    await testInfo.attach('chess-host-diagnostics', {
      body: hostDiagnostics.join('\n'),
      contentType: 'text/plain',
    });
  }
});

async function createChessClient(
  browser: Browser,
  id: string,
  role: Participant['role'],
  participants: Participant[],
): Promise<ChessClient> {
  const context = await browser.newContext();
  const page = await context.newPage();
  let peer: ChessClient | null = null;

  page.on('requestfailed', (request) => {
    hostDiagnostics.push(`Request failed: ${request.method()} ${request.url()} (${request.failure()?.errorText ?? 'unknown'})`);
  });
  page.on('pageerror', (error) => hostDiagnostics.push(`Page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') hostDiagnostics.push(`Console error: ${message.text()}`);
  });

  await page.exposeBinding('relayChessMessage', async (_source, message: RelayMessage) => {
    if (!peer || !message.to.split('|').includes(peer.id)) return;
    await peer.page.evaluate((incoming) => {
      const hostWindow = globalThis.window as Window & {
        __sendHost?: (event: unknown) => void;
      };
      hostWindow.__sendHost?.({
        cmd: 'MESSAGE',
        from: incoming.from,
        data: incoming.data,
      });
    }, message);
  });

  const proxyChessRequest = async (route: import('@playwright/test').Route) => {
    const requestUrl = new URL(route.request().url());
    const targetUrl = `${chessDevServer}${requestUrl.pathname}${requestUrl.search}`;
    const response = await route.fetch({
      url: targetUrl,
      headers: { ...route.request().headers(), host: '127.0.0.1:4175' },
    });
    if (!response.ok()) hostDiagnostics.push(`Proxy returned ${response.status()} for ${requestUrl.pathname}`);
    await route.fulfill({ response });
  };

  await page.route(`${hostOrigin}/**`, proxyChessRequest);
  await page.route(`${hostOrigin}/external-app-client.html**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body><span>Free4Talk profile</span></body></html>',
    }),
  );
  await page.route(hostUrl, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: hostHarness }),
  );
  await page.goto(hostUrl);
  await page.locator('iframe[title="Chess game"]').waitFor();
  await page.evaluate(({ participantId, participantRole, roster }) => {
    const hostWindow = globalThis.window as Window & {
      __setHostState?: (identity: Participant, participants: Participant[]) => void;
    };
    hostWindow.__setHostState?.(
      { id: participantId, role: participantRole },
      roster,
    );
  }, { participantId: id, participantRole: role, roster: participants });

  return {
    id,
    page,
    connectPeer: (other) => { peer = other; },
    close: () => context.close(),
  };
}

async function createRoom(browser: Browser): Promise<{ owner: ChessClient; guest: ChessClient }> {
  const participants: Participant[] = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
  ];
  const owner = await createChessClient(browser, 'owner-1', 'OWNER', participants);
  const guest = await createChessClient(browser, 'guest-1', 'GUEST', participants);
  owner.connectPeer(guest);
  guest.connectPeer(owner);
  return { owner, guest };
}

function gameFrame(client: ChessClient) {
  return client.page.frameLocator('iframe[title="Chess game"]');
}

async function move(game: ReturnType<typeof gameFrame>, from: string, to: string): Promise<void> {
  await game.getByRole('button', { name: new RegExp(`^${from}, `) }).click();
  await game.getByRole('button', { name: new RegExp(`^${to}, `) }).click();
}

async function beginMatch(owner: ReturnType<typeof gameFrame>, guest: ReturnType<typeof gameFrame>): Promise<void> {
  await expect(owner.locator('header').getByRole('status')).toContainText('Multiplayer ready');
  await expect(guest.locator('header').getByRole('status')).toContainText('Multiplayer ready');
  await owner.getByRole('button', { name: 'Challenge opponent' }).click();
  await expect(guest.getByRole('button', { name: 'Accept challenge' })).toBeVisible();
  await guest.getByRole('button', { name: 'Accept challenge' }).click();
  await expect(owner.getByRole('group', { name: 'Chess board' })).toBeVisible();
  await expect(guest.getByRole('group', { name: 'Chess board' })).toBeVisible();
}

test('OWNER challenge, GUEST acceptance, alternating moves, and checkmate synchronize', async ({ browser }) => {
  const { owner, guest } = await createRoom(browser);
  try {
    const ownerGame = gameFrame(owner);
    const guestGame = gameFrame(guest);
    await beginMatch(ownerGame, guestGame);
    await expect(guestGame.getByRole('button', { name: /^e2, white pawn/ })).toBeDisabled();
    await expect(ownerGame.getByRole('group', { name: /OWNER · White, White, active/ })).toBeVisible();

    await move(ownerGame, 'f2', 'f3');
    await expect(guestGame.getByRole('button', { name: /^f3, white pawn/ })).toBeVisible();
    await expect(guestGame.getByRole('group', { name: /GUEST · Black, Black, active/ })).toBeVisible();

    await move(guestGame, 'e7', 'e5');
    await expect(ownerGame.getByRole('button', { name: /^e5, black pawn/ })).toBeVisible();
    await move(ownerGame, 'g2', 'g4');
    await expect(guestGame.getByRole('button', { name: /^g4, white pawn/ })).toBeVisible();
    await move(guestGame, 'd8', 'h4');

    await expect(ownerGame.getByRole('button', { name: /^h4, black queen/ })).toBeVisible();
    await expect(guestGame.getByRole('button', { name: /^h4, black queen/ })).toBeVisible();
    await expect(ownerGame.getByRole('region', { name: 'Chess match' })).toContainText('Black wins by checkmate');
    await expect(guestGame.getByRole('region', { name: 'Chess match' })).toContainText('Black wins by checkmate');
    await expect(ownerGame.getByRole('group', { name: 'Chess board' }).getByRole('button').first()).toBeDisabled();
  } finally {
    await owner.close();
    await guest.close();
  }
});

test('board stays operable at 320px and reachable in short landscape', async ({ browser }) => {
  const { owner, guest } = await createRoom(browser);
  try {
    const viewportWidth = owner.page.viewportSize()?.width;
    expect(await owner.page.evaluate(() => globalThis.innerWidth)).toBe(viewportWidth);
    expect(await gameFrame(owner).locator('html').evaluate((html) => html.clientWidth)).toBe(viewportWidth);
    const ownerGame = gameFrame(owner);
    const guestGame = gameFrame(guest);
    await beginMatch(ownerGame, guestGame);
    await owner.page.setViewportSize({ width: 320, height: 740 });

    const board = ownerGame.getByRole('group', { name: 'Chess board' });
    await expect(board).toBeVisible();
    const fitsViewport = await ownerGame.locator('body').evaluate(
      (body) => body.scrollWidth <= globalThis.innerWidth,
    );
    expect(fitsViewport).toBe(true);

    const from = ownerGame.getByRole('button', { name: /^e2, white pawn/ });
    await from.focus();
    await from.press('Enter');
    const to = ownerGame.getByRole('button', { name: /^e4, empty/ });
    await to.focus();
    await to.press('Enter');
    await expect(guestGame.getByRole('button', { name: /^e4, white pawn/ })).toBeVisible();

    await owner.page.setViewportSize({ width: 740, height: 320 });
    const landscapeLayout = await ownerGame.locator('body').evaluate((body) => ({
      contentWidth: body.scrollWidth,
      viewportHeight: globalThis.innerHeight,
      viewportWidth: globalThis.innerWidth,
    }));
    await board.scrollIntoViewIfNeeded();
    const boardBounds = await board.boundingBox();
    expect(landscapeLayout.contentWidth).toBeLessThanOrEqual(landscapeLayout.viewportWidth);
    expect(boardBounds).not.toBeNull();
    if (boardBounds === null) throw new Error('Chess board is missing in short landscape.');
    expect(boardBounds.y + boardBounds.height).toBeLessThanOrEqual(landscapeLayout.viewportHeight);
  } finally {
    await owner.close();
    await guest.close();
  }
});
