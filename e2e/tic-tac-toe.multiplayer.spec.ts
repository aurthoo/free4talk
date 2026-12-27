import { expect, test, type Page } from '@playwright/test';

const gameOrigin = 'http://127.0.0.1:4174';
const hostOrigin = 'https://www.free4talk.com';
const hostUrl = `${hostOrigin}/e2e-room`;

type Participant = { id: string; role: 'OWNER' | 'GUEST' | 'SPECTATOR' };
type RelayMessage = { from: string; to: string; data: unknown };

interface HostClient {
  id: string;
  page: Page;
  setParticipants(participants: Participant[]): Promise<void>;
  close(): Promise<void>;
}

const hostHarness = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Free4Talk host E2E harness</title></head>
  <body>
    <iframe title="Tic-Tac-Toe game" src="${gameOrigin}"></iframe>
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
          send({ cmd: 'PARTICIPANT_LIST', data: participants });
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
  let peer: HostClient | null = null;

  await page.exposeBinding('relayGameMessage', async (_source, message: RelayMessage) => {
    if (!peer || !message.to.split('|').includes(peer.id)) return;
    await peer.page.evaluate((incoming) => {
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

  await page.route(`${hostOrigin}/**`, (route) =>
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
    setParticipants: async (nextParticipants) => {
      await page.evaluate((roster) => {
        const hostWindow = window as Window & {
          __setHostState?: (identity: Participant, participants: Participant[]) => void;
          __hostIdentity?: Participant;
        };
        const currentIdentity = (window as Window & { __hostIdentity?: Participant }).__hostIdentity;
        if (currentIdentity) hostWindow.__setHostState?.(currentIdentity, roster);
      }, nextParticipants);
    },
    close: async () => context.close(),
  };
}

function setPeer(client: HostClient, peer: HostClient) {
  return client.page.evaluate(() => {
    // The peer is wired by the binding callback in the test process.
    return true;
  }).then(() => {
    (client as HostClient & { peer?: HostClient }).peer = peer;
  });
}

test('two independent Free4Talk clients synchronize authorized moves', async ({ browser }) => {
  const roster: Participant[] = [
    { id: 'owner-1', role: 'OWNER' },
    { id: 'guest-1', role: 'GUEST' },
  ];
  const owner = await createHostClient(browser, 'owner-1', 'OWNER', roster);
  const guest = await createHostClient(browser, 'guest-1', 'GUEST', roster);
  (owner as HostClient & { peer?: HostClient }).peer = guest;
  (guest as HostClient & { peer?: HostClient }).peer = owner;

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
