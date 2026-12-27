import { useEffect, useState } from 'react';
import { Button, Panel, StatusBadge } from '@free4talk/ui';
import { getFree4TalkRoomStatus } from '@free4talk/free4talk-bridge';
import {
  createInitialChessState,
  playChessMove,
  type ChessColor,
  type ChessMove,
  type ChessState,
} from '@free4talk/chess';
import type { ChessMultiplayerState, ChessTimeControl } from '@free4talk/chess/multiplayer';
import { useFree4TalkHostSession } from './hooks/useFree4TalkHostSession';
import { useFree4TalkChessSession } from './hooks/useFree4TalkChessSession';
import { ChessBoard } from './ChessBoard';
import { NewGamePanel } from './NewGamePanel';
import { PlayerProfileCard } from './PlayerProfileCard';

function formatClock(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function resultMessage(state: ChessMultiplayerState): string {
  const { result } = state;
  if (result.reason === 'draw' || result.reason === 'agreement') return 'The game is a draw';
  if (result.reason === 'timeout')
    return `${result.winner === 'w' ? 'White' : 'Black'} wins on time`;
  if (result.reason === 'resignation')
    return `${result.winner === 'w' ? 'White' : 'Black'} wins by resignation`;
  if (result.reason === 'checkmate')
    return `${result.winner === 'w' ? 'White' : 'Black'} wins by checkmate`;
  return 'Game finished';
}

function gameMessage(game: ChessState): string {
  if (game.status === 'checkmate')
    return `${game.winner === 'w' ? 'White' : 'Black'} wins by checkmate`;
  if (game.status === 'draw') return 'The game is a draw';
  return game.turn === 'w' ? 'White to move' : 'Black to move';
}

function roomStatusLabel(
  connected: boolean,
  ready: boolean,
  roomStatus: ReturnType<typeof getFree4TalkRoomStatus>,
  hasAssignment: boolean,
  isBootstrapping: boolean,
  isReady: boolean,
  isSynchronizing: boolean,
  bootstrapFailed: boolean,
): string {
  if (!connected) return 'Standalone preview';
  if (!ready) return 'Connecting to Free4Talk';
  if (roomStatus === 'owner-left') return 'OWNER left';
  if (roomStatus === 'waiting-for-opponent') return 'Waiting for opponent';
  if (!hasAssignment && roomStatus === 'ready') return 'Unsupported room';
  if (!hasAssignment) return 'Waiting for room roster';
  if (bootstrapFailed) return 'Room connection failed';
  if (isBootstrapping) return 'Starting room session';
  if (isSynchronizing) return 'Synchronizing game';
  return isReady ? 'Multiplayer ready' : 'Connecting to room';
}

function roomNotice(
  connected: boolean,
  ready: boolean,
  roomStatus: ReturnType<typeof getFree4TalkRoomStatus>,
  participantCount: number,
  assignmentAvailable: boolean,
): string {
  if (!connected) return '';
  if (!ready) return 'Waiting for the Free4Talk room to finish connecting.';
  if (roomStatus === 'owner-left') {
    return 'The OWNER left. This match has ended; start a new room to play again.';
  }
  if (roomStatus === 'waiting-for-opponent') return 'Waiting for one GUEST to join the room.';
  if (participantCount > 2 || (roomStatus === 'ready' && !assignmentAvailable)) {
    return 'Chess supports one OWNER and one GUEST in a room.';
  }
  return 'Waiting for a current OWNER and GUEST roster.';
}

export function App() {
  const [soloGame, setSoloGame] = useState<ChessState>(() => createInitialChessState());
  const [selectedMinutes, setSelectedMinutes] = useState<ChessTimeControl>(5);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const { bridge, snapshot: host } = useFree4TalkHostSession();
  const multiplayer = useFree4TalkChessSession(bridge, host);
  const multiplayerState = multiplayer.snapshot?.state ?? null;
  const game = multiplayerState?.game ?? soloGame;
  const standalone = !host.connected;
  const assignment = multiplayer.assignment;
  const isOwner = assignment?.local.id === assignment?.owner.id;
  const localColor: ChessColor | null = assignment ? (isOwner ? 'w' : 'b') : null;
  const roomStatus = getFree4TalkRoomStatus(host);
  const headerStatus = roomStatusLabel(
    host.connected,
    host.ready,
    roomStatus,
    assignment !== null,
    multiplayer.isBootstrapping,
    multiplayer.isReady,
    multiplayer.isSynchronizing,
    multiplayer.bootstrapFailed,
  );
  const shownMinutes = multiplayerState?.timeControlMinutes ?? selectedMinutes;
  const currentColor = game.turn;
  const canMove = standalone
    ? soloGame.status === 'playing'
    : multiplayer.isReady &&
      !multiplayer.isSynchronizing &&
      multiplayerState?.phase === 'playing' &&
      localColor === currentColor;
  const shouldShowBoard =
    standalone || multiplayerState?.phase === 'playing' || multiplayerState?.phase === 'finished';

  useEffect(() => {
    if (multiplayerState?.phase !== 'playing') return;
    const timer = globalThis.setInterval(() => setClockNow(Date.now()), 250);
    return () => globalThis.clearInterval(timer);
  }, [multiplayerState?.phase, multiplayerState?.turnStartedAtMs]);

  const handleMove = (move: ChessMove) => {
    if (standalone) {
      setSoloGame((current) => playChessMove(current, move));
      return;
    }
    if (canMove) multiplayer.dispatch({ type: 'MOVE', move });
  };

  const getClockLabel = (color: ChessColor): string => {
    if (!multiplayerState?.timeControlMinutes) return formatClock(shownMinutes * 60_000);
    let remaining = color === 'w' ? multiplayerState.whiteMs : multiplayerState.blackMs;
    if (
      multiplayerState.phase === 'playing' &&
      multiplayerState.game.turn === color &&
      multiplayerState.turnStartedAtMs !== null
    ) {
      remaining -= Math.max(0, clockNow - multiplayerState.turnStartedAtMs);
    }
    return formatClock(remaining);
  };

  const startOrChallenge = () => {
    if (standalone) {
      setSoloGame(createInitialChessState());
      return;
    }
    if (isOwner && multiplayer.isReady) {
      multiplayer.dispatch({ type: 'CHALLENGE', timeControlMinutes: selectedMinutes });
    }
  };

  const titleStatus =
    multiplayerState?.phase === 'finished'
      ? resultMessage(multiplayerState)
      : multiplayerState?.phase === 'playing'
        ? `${localColor === currentColor ? 'Your turn' : 'Opponent’s turn'} · ${currentColor === 'w' ? 'White' : 'Black'}`
        : multiplayerState?.phase === 'challenge-pending'
          ? 'Waiting for challenge response'
          : gameMessage(game);

  return (
    <main className="chess-shell">
      <header className="chess-header">
        <div className="brand-lockup">
          <span className="brand-icon" aria-hidden="true">
            ♞
          </span>
          <div>
            <p className="eyebrow">FREE4TALK GAMES</p>
            <h1>Chess</h1>
          </div>
        </div>
        <StatusBadge tone={multiplayer.isReady ? 'positive' : 'neutral'} role="status">
          <span className="status-dot" aria-hidden="true" />
          {headerStatus}
        </StatusBadge>
      </header>

      <div className="chess-layout">
        <aside className="setup-column">
          {standalone ? (
            <NewGamePanel
              selectedMinutes={selectedMinutes}
              opponent={null}
              onTimeControlChange={setSelectedMinutes}
              onStart={startOrChallenge}
            />
          ) : assignment &&
            multiplayer.isReady &&
            multiplayerState &&
            (multiplayerState.phase === 'lobby' || multiplayerState.phase === 'finished') &&
            isOwner ? (
            <NewGamePanel
              selectedMinutes={selectedMinutes}
              opponent={{ id: assignment.guest.id }}
              onTimeControlChange={setSelectedMinutes}
              onStart={startOrChallenge}
              actionLabel={
                multiplayerState.phase === 'finished' ? 'Challenge again' : 'Challenge opponent'
              }
            />
          ) : assignment &&
            multiplayer.isReady &&
            multiplayerState?.phase === 'challenge-pending' ? (
            <Panel className="room-action-panel" aria-label="Chess challenge">
              <p className="eyebrow">CHALLENGE</p>
              <h2>Chess challenge</h2>
              {isOwner ? (
                <>
                  <p className="panel-description">
                    Waiting for the GUEST to accept the {multiplayerState.timeControlMinutes}-minute
                    game.
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => multiplayer.dispatch({ type: 'CANCEL_CHALLENGE' })}
                  >
                    Cancel challenge
                  </Button>
                </>
              ) : (
                <>
                  <p className="panel-description">
                    The OWNER challenged you to a {multiplayerState.timeControlMinutes}-minute game.
                    The clock starts after you accept.
                  </p>
                  <div className="room-action-buttons">
                    <Button onClick={() => multiplayer.dispatch({ type: 'ACCEPT_CHALLENGE' })}>
                      Accept challenge
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => multiplayer.dispatch({ type: 'DECLINE_CHALLENGE' })}
                    >
                      Decline
                    </Button>
                  </div>
                </>
              )}
            </Panel>
          ) : assignment && multiplayer.isReady && multiplayerState?.phase === 'lobby' ? (
            <Panel className="room-action-panel" aria-label="Room status">
              <p className="eyebrow">ROOM MATCH</p>
              <h2>Ready when you are</h2>
              <p className="panel-description">
                The OWNER can challenge the GUEST to begin a match.
              </p>
            </Panel>
          ) : assignment && multiplayer.isReady && multiplayerState?.phase === 'playing' ? (
            <Panel className="room-action-panel" aria-label="Match controls">
              <p className="eyebrow">MATCH CONTROLS</p>
              <h2>Play fair</h2>
              {multiplayerState.drawOfferBy === null ? (
                <Button
                  variant="secondary"
                  onClick={() => multiplayer.dispatch({ type: 'OFFER_DRAW' })}
                >
                  Offer draw
                </Button>
              ) : multiplayerState.drawOfferBy === host.me?.id ? (
                <p className="panel-description">Draw offer sent. Waiting for your opponent.</p>
              ) : (
                <div className="room-action-buttons">
                  <Button onClick={() => multiplayer.dispatch({ type: 'ACCEPT_DRAW' })}>
                    Accept draw
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => multiplayer.dispatch({ type: 'DECLINE_DRAW' })}
                  >
                    Decline draw
                  </Button>
                </div>
              )}
              <Button
                className="resign-button"
                variant="destructive"
                onClick={() => multiplayer.dispatch({ type: 'RESIGN' })}
              >
                Resign
              </Button>
            </Panel>
          ) : assignment && multiplayer.isReady && multiplayerState?.phase === 'finished' ? (
            <Panel className="room-action-panel" aria-label="Match finished">
              <p className="eyebrow">MATCH FINISHED</p>
              <h2>{resultMessage(multiplayerState)}</h2>
              {!isOwner && (
                <p className="panel-description">Waiting for the OWNER to start another game.</p>
              )}
            </Panel>
          ) : (
            <Panel className="room-action-panel" role="status">
              <p className="eyebrow">ROOM STATUS</p>
              <h2>{headerStatus}</h2>
              <p className="panel-description">
                {multiplayer.bootstrapFailed
                  ? 'Could not establish this room session. Retry to connect.'
                  : multiplayer.isSynchronizing
                    ? 'Your board is read-only until the OWNER snapshot arrives.'
                    : roomNotice(
                        host.connected,
                        host.ready,
                        roomStatus,
                        host.participants.length,
                        assignment !== null,
                      )}
              </p>
              {multiplayer.bootstrapFailed && (
                <Button onClick={multiplayer.retryBootstrap}>Retry connection</Button>
              )}
              {multiplayer.snapshot && !multiplayer.isReady && !multiplayer.isSynchronizing && (
                <Button onClick={multiplayer.retrySynchronization}>Retry sync</Button>
              )}
            </Panel>
          )}

          {multiplayer.diagnostics.length > 0 && (
            <details className="diagnostics">
              <summary>Multiplayer diagnostics ({multiplayer.diagnostics.length})</summary>
              <div className="diagnostics-content">
                <p className="panel-description">
                  Recent connection and synchronization events. Message payloads are not recorded.
                </p>
                <Button variant="secondary" onClick={multiplayer.clearDiagnostics}>
                  Clear
                </Button>
                <ol className="diagnostics-list">
                  {multiplayer.diagnostics
                    .slice(-8)
                    .reverse()
                    .map((event) => (
                      <li key={event.id}>
                        <span>{event.code}</span>
                        <time dateTime={new Date(event.at).toISOString()}>
                          {new Date(event.at).toLocaleTimeString()}
                        </time>
                      </li>
                    ))}
                </ol>
              </div>
            </details>
          )}
        </aside>

        {shouldShowBoard ? (
          <section className="match-panel" aria-label="Chess match">
            <div className="match-heading">
              <div>
                <p className="eyebrow">{standalone ? 'LOCAL PREVIEW' : 'ROOM MATCH'}</p>
                <h2>
                  {standalone
                    ? 'Play both sides'
                    : multiplayerState?.phase === 'finished'
                      ? 'Game over'
                      : 'Your match'}
                </h2>
              </div>
              <span className="clock-mode">{shownMinutes} minute clock</span>
            </div>
            <div className="player-strip" role="group" aria-label="Players">
              {standalone ? (
                <>
                  <PlayerProfileCard
                    label="White"
                    name="You"
                    color="w"
                    clockLabel={formatClock(shownMinutes * 60_000)}
                    isActive={game.turn === 'w' && game.status === 'playing'}
                  />
                  <PlayerProfileCard
                    label="Black"
                    name="Local opponent"
                    color="b"
                    clockLabel={formatClock(shownMinutes * 60_000)}
                    isActive={game.turn === 'b' && game.status === 'playing'}
                  />
                </>
              ) : assignment && multiplayerState ? (
                <>
                  <PlayerProfileCard
                    label="OWNER · White"
                    name="Free4Talk player"
                    participantId={assignment.owner.id}
                    color="w"
                    clockLabel={getClockLabel('w')}
                    isActive={
                      multiplayerState.game.turn === 'w' && multiplayerState.phase === 'playing'
                    }
                    isSynchronizing={
                      multiplayer.isSynchronizing && multiplayerState.game.turn === 'w'
                    }
                  />
                  <PlayerProfileCard
                    label="GUEST · Black"
                    name="Free4Talk player"
                    participantId={assignment.guest.id}
                    color="b"
                    clockLabel={getClockLabel('b')}
                    isActive={
                      multiplayerState.game.turn === 'b' && multiplayerState.phase === 'playing'
                    }
                    isSynchronizing={
                      multiplayer.isSynchronizing && multiplayerState.game.turn === 'b'
                    }
                  />
                </>
              ) : null}
            </div>
            <Panel className="board-panel">
              <ChessBoard
                state={game}
                orientation={localColor ?? 'w'}
                canMove={canMove}
                onMove={handleMove}
              />
              <div className="match-footer">
                <strong className="match-status" aria-live="polite">
                  {multiplayerState?.phase === 'finished'
                    ? resultMessage(multiplayerState)
                    : titleStatus}
                </strong>
                {!standalone && multiplayer.isSynchronizing && (
                  <span className="sync-note">Synchronizing</span>
                )}
                {standalone && game.status !== 'playing' && (
                  <Button variant="secondary" onClick={startOrChallenge}>
                    New game
                  </Button>
                )}
              </div>
            </Panel>
          </section>
        ) : (
          <section className="match-panel match-empty" aria-label="Chess board pending">
            <div className="empty-board-mark" aria-hidden="true">
              ♞
            </div>
            <h2>
              {multiplayerState?.phase === 'challenge-pending'
                ? 'Waiting for acceptance'
                : 'Your board is ready'}
            </h2>
            <p>
              {multiplayerState?.phase === 'challenge-pending'
                ? 'The board and clocks appear when the GUEST accepts.'
                : 'A match begins when the OWNER challenges the GUEST.'}
            </p>
          </section>
        )}
      </div>

      <footer className="chess-footer">
        By <strong>Aurtho</strong>
      </footer>
    </main>
  );
}
