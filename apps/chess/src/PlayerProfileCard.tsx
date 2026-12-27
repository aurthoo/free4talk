import type { ChessColor } from '@free4talk/chess';

interface PlayerProfileCardProps {
  readonly name: string;
  readonly label: string;
  readonly color: ChessColor;
  readonly clockLabel: string;
  readonly isActive: boolean;
  readonly participantId?: string;
  readonly isSynchronizing?: boolean;
}

const profileBaseUrl = 'https://www.free4talk.com/external-app-client.html';

function getProfileUrl(type: 'name' | 'avatar', participantId: string): string {
  const url = new globalThis.URL(profileBaseUrl);
  url.searchParams.set('type', type);
  url.searchParams.set('id', participantId);
  if (type === 'avatar') {
    url.searchParams.set('width', '40px');
    url.searchParams.set('height', '40px');
  } else {
    url.searchParams.set('width', '100%');
    url.searchParams.set('height', '20px');
    url.searchParams.set('fontSize', '13px');
    url.searchParams.set('fontWeight', '700');
    url.searchParams.set('color', '#f1f2e9');
    url.searchParams.set('whiteSpace', 'nowrap');
    url.searchParams.set('textOverflow', 'ellipsis');
    url.searchParams.set('overflow', 'hidden');
  }
  return url.toString();
}

export function PlayerProfileCard({
  name,
  label,
  color,
  clockLabel,
  isActive,
  participantId,
  isSynchronizing = false,
}: PlayerProfileCardProps) {
  const colorName = color === 'w' ? 'White' : 'Black';

  return (
    <div
      className={`player-card${isActive ? ' player-card--active' : ''}`}
      role="group"
      aria-label={`${label}, ${colorName}${isActive ? ', active' : ''}`}
      aria-current={isActive ? 'step' : undefined}
    >
      {participantId ? (
        <iframe
          className="player-avatar-frame"
          src={getProfileUrl('avatar', participantId)}
          title={`Free4Talk avatar for ${label}`}
          sandbox="allow-scripts allow-same-origin"
          loading="lazy"
        />
      ) : (
        <span className={`player-avatar player-avatar--${color}`} aria-hidden="true">
          {color === 'w' ? '♔' : '♚'}
        </span>
      )}
      <span className="player-copy">
        <span className="player-label">{label}</span>
        {participantId ? (
          <iframe
            className="player-name-frame"
            src={getProfileUrl('name', participantId)}
            title={`Free4Talk profile name for ${label}`}
            sandbox="allow-scripts allow-same-origin"
            loading="lazy"
          />
        ) : (
          <span className="player-name">{name}</span>
        )}
      </span>
      <span className="player-clock" aria-label={`${colorName} clock`}>
        {isSynchronizing ? 'Syncing' : clockLabel}
      </span>
    </div>
  );
}
