interface PlayerProfileCardProps {
  readonly participantId: string;
  readonly mark: 'X' | 'O';
  readonly label: 'You' | 'Opponent';
  readonly isActive: boolean;
}

const profileBaseUrl = 'https://www.free4talk.com/external-app-client.html';

function getProfileUrl(type: 'name' | 'avatar', participantId: string): string {
  const url = new URL(profileBaseUrl);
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
    url.searchParams.set('color', '#f3f7fc');
    url.searchParams.set('whiteSpace', 'nowrap');
    url.searchParams.set('textOverflow', 'ellipsis');
    url.searchParams.set('overflow', 'hidden');
  }

  return url.toString();
}

export function PlayerProfileCard({
  participantId,
  mark,
  label,
  isActive,
}: PlayerProfileCardProps) {
  return (
    <div
      className={`player-chip${isActive ? ' player-chip--active' : ''}`}
      role="group"
      aria-label={`${label}, mark ${mark}`}
      aria-current={isActive ? 'step' : undefined}
    >
      <iframe
        className="player-avatar-frame"
        src={getProfileUrl('avatar', participantId)}
        title={`Free4Talk avatar for ${label}`}
        sandbox="allow-scripts allow-same-origin"
        loading="lazy"
      />
      <div className="player-details">
        <iframe
          className="player-name-frame"
          src={getProfileUrl('name', participantId)}
          title={`Free4Talk profile name for ${label}`}
          sandbox="allow-scripts allow-same-origin"
          loading="lazy"
        />
        <div className="player-meta">
          <span
            className={`player-mark player-mark--${mark.toLowerCase()}`}
            aria-hidden="true"
          >
            {mark}
          </span>
          <span className="player-turn">{isActive ? 'Your turn' : 'Waiting'}</span>
        </div>
      </div>
    </div>
  );
}
