import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

describe('PlayerProfileCard', () => {
  it('uses encoded Free4Talk profile URLs and keeps mark and turn visible', async () => {
    const cardModule = await import('./PlayerProfileCard').catch(() => null);
    expect(cardModule).not.toBeNull();
    if (!cardModule) return;

    const markup = renderToString(
      createElement(cardModule.PlayerProfileCard, {
        participantId: 'guest&role=OWNER',
        mark: 'O',
        label: 'You',
        isActive: true,
      }),
    );

    expect(markup).toContain(
      'src="https://www.free4talk.com/external-app-client.html?type=avatar&amp;id=guest%26role%3DOWNER&amp;width=40px&amp;height=40px"',
    );
    expect(markup).toContain(
      'src="https://www.free4talk.com/external-app-client.html?type=name&amp;id=guest%26role%3DOWNER&amp;width=100%25&amp;height=20px&amp;fontSize=13px&amp;fontWeight=700&amp;color=%23f3f7fc&amp;whiteSpace=nowrap&amp;textOverflow=ellipsis&amp;overflow=hidden"',
    );
    expect(markup).toContain('title="Free4Talk avatar for You"');
    expect(markup).toContain('title="Free4Talk profile name for You"');
    expect(markup).toContain('sandbox="allow-scripts allow-same-origin"');
    expect(markup).toContain('aria-label="You, mark O"');
    expect(markup).toContain('player-mark--o');
    expect(markup).toContain('Your turn');
  });

  it('shows a waiting state for the inactive player', async () => {
    const cardModule = await import('./PlayerProfileCard').catch(() => null);
    expect(cardModule).not.toBeNull();
    if (!cardModule) return;

    const markup = renderToString(
      createElement(cardModule.PlayerProfileCard, {
        participantId: 'owner-1',
        mark: 'X',
        label: 'Opponent',
        isActive: false,
      }),
    );

    expect(markup).toContain('player-chip');
    expect(markup).toContain('player-mark--x');
    expect(markup).toContain('Waiting');
    expect(markup).not.toContain('aria-current="step"');
  });
});
