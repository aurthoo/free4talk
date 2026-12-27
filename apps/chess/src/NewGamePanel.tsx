import { Button } from '@free4talk/ui';
import type { ChessTimeControl } from '@free4talk/chess/multiplayer';

interface NewGamePanelProps {
  readonly selectedMinutes: ChessTimeControl;
  readonly opponent: { readonly id: string } | null;
  readonly onTimeControlChange: (minutes: ChessTimeControl) => void;
  readonly onStart: () => void;
  readonly actionLabel?: string;
}

const timeControls: readonly ChessTimeControl[] = [3, 5, 10];

export function NewGamePanel({
  selectedMinutes,
  opponent,
  onTimeControlChange,
  onStart,
  actionLabel = 'Start game',
}: NewGamePanelProps) {
  return (
    <section className="new-game-panel" aria-labelledby="new-game-title">
      <div className="panel-heading">
        <p className="eyebrow">NEW GAME</p>
        <h2 id="new-game-title">Choose your game</h2>
      </div>
      <p className="panel-description">Pick a clock, then start a fresh match.</p>
      <div className="control-group">
        <span className="control-label" id="time-control-label">TIME CONTROL</span>
        <div className="time-options" role="group" aria-labelledby="time-control-label">
          {timeControls.map((minutes) => (
            <Button
              key={minutes}
              className="time-option"
              variant={selectedMinutes === minutes ? 'primary' : 'secondary'}
              aria-label={`${minutes} minutes`}
              aria-pressed={selectedMinutes === minutes}
              onClick={() => onTimeControlChange(minutes)}
            >
              {minutes} min
            </Button>
          ))}
        </div>
      </div>
      <div className="opponent-choice">
        <span className="control-label">OPPONENT</span>
        <div className="opponent-placeholder">
          <span className="opponent-indicator" aria-hidden="true" />
          {opponent ? 'Room player ready' : 'Local preview'}
        </div>
      </div>
      <Button className="start-game-button" onClick={onStart}>
        {actionLabel}
      </Button>
    </section>
  );
}
