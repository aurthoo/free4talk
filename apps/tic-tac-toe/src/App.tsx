import { useState } from 'react';
import { useFree4TalkHostSession } from './hooks/useFree4TalkHostSession';
import { getFree4TalkRoomStatus } from '@free4talk/free4talk-bridge';
import { useFree4TalkTicTacToeSession } from './hooks/useFree4TalkTicTacToeSession';
import { Button, Panel, StatusBadge } from '@free4talk/ui';
import { useDeviceCapabilities } from '@free4talk/device-capabilities';
import { createInitialState, playMove, type TicTacToeState } from '@free4talk/tic-tac-toe';
import { isLocalPlayerTurn } from './turn-access';
import { getPlayerStatus } from './player-status';
import { PlayerProfileCard } from './PlayerProfileCard';

export function App() {
  const [soloState, setSoloState] = useState<TicTacToeState>(() => createInitialState());
  const device = useDeviceCapabilities();
  const { bridge, snapshot: host } = useFree4TalkHostSession();
  const multiplayer = useFree4TalkTicTacToeSession(bridge, host);
  const multiplayerSnapshot = multiplayer.snapshot;
  const state = multiplayerSnapshot?.state.game ?? soloState;
  const localMark = multiplayerSnapshot
    ? multiplayerSnapshot.state.players.X === host.me?.id
      ? 'X'
      : 'O'
    : null;
  const roomStatus = getFree4TalkRoomStatus(host);
  const hostStatus =
    roomStatus === 'standalone'
      ? 'Standalone preview'
      : roomStatus === 'connecting'
        ? 'Connecting to Free4Talk'
        : roomStatus === 'rejoining'
          ? 'Rejoining room'
          : roomStatus === 'owner-left'
            ? 'Host left'
            : roomStatus === 'waiting-for-opponent'
              ? 'Waiting for opponent'
              : multiplayer.bootstrapFailed
                ? 'Room connection failed'
                : multiplayer.isBootstrapping
                    ? 'Starting room session'
                  : multiplayer.isReady
                    ? 'Multiplayer ready'
                    : 'Synchronizing game';
  const canPlay = !host.connected || multiplayer.isReady;
  const isTurnAvailable = isLocalPlayerTurn({
    multiplayerReady: multiplayer.isReady,
    localMark,
    nextPlayer: state.nextPlayer,
  });

  const play = (index: number) => {
    if (!canPlay) return;
    if (multiplayer.isReady) multiplayer.dispatch({ type: 'MOVE', index });
    else setSoloState((current) => playMove(current, index));
    if (device.vibration) device.vibrate(8);
  };
  const reset = () => {
    if (!multiplayer.isReady) setSoloState(createInitialState());
  };

  const rematch = multiplayer.snapshot?.state.rematch;
  const rematchMessage =
    rematch?.status === 'pending'
      ? rematch.requestedBy === host.me?.id
        ? 'Waiting for opponent to accept'
        : 'Opponent requested a rematch'
      : null;

  const playerStatus =
    multiplayer.isReady && localMark
      ? getPlayerStatus(localMark, state.nextPlayer, state.status)
      : null;
  const playerProfiles =
    playerStatus && multiplayerSnapshot
      ? playerStatus.map((player) => ({
          ...player,
          participantId: multiplayerSnapshot.state.players[player.mark],
        }))
      : null;

  const turnLabel =
    rematchMessage ??
    (state.status === 'won'
      ? `${state.winner} wins`
      : state.status === 'draw'
        ? 'It is a draw'
        : multiplayer.isReady && localMark
          ? state.nextPlayer === localMark
            ? `Your turn · ${localMark}`
            : `Opponent’s turn · ${state.nextPlayer}`
          : `${state.nextPlayer}’s turn`);

  return (
    <main className="shell min-h-screen">
      <header className="topbar">
        <StatusBadge tone={multiplayer.isReady ? 'positive' : 'neutral'} role="status">
          <span className="status-dot" aria-hidden="true" />
          {hostStatus}
        </StatusBadge>
      </header>

      <section className="catalog" aria-label="Game catalogue">
        <Panel as="article" className="game-card">
          {/* <p className="muted">A quick classic to play together while you talk.</p> */}
          {playerProfiles && (
            <div className="player-strip" role="group" aria-label="Player turn status">
              {playerProfiles.map((player) => (
                <PlayerProfileCard
                  key={player.label}
                  participantId={player.participantId}
                  mark={player.mark}
                  label={player.label}
                  isActive={player.isActive}
                />
              ))}
            </div>
          )}
          <div className="board" role="group" aria-label="Tic-Tac-Toe board">
            {state.board.map((cell, index) => (
              <button
                className={`cell${cell ? ` cell--${cell.toLowerCase()}` : ''}`}
                key={index}
                type="button"
                aria-label={`Cell ${index + 1}${cell ? `: ${cell}` : ': empty'}`}
                disabled={
                  !canPlay || !isTurnAvailable || Boolean(cell) || state.status !== 'playing'
                }
                onClick={() => play(index)}
              >
                {cell ?? (
                  <span className="cell-hint" aria-hidden="true">
                    {index + 1}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="game-footer">
            <strong className="turn-status" aria-live="polite">
              {roomStatus === 'owner-left'
                ? 'The host left. This game session has ended. Start a new room to play again.'
                : roomStatus === 'rejoining'
                  ? 'Rejoining the room…'
                  : roomStatus === 'waiting-for-opponent'
                    ? 'Waiting for another player to join.'
                    : host.connected && host.ready && !multiplayer.isReady
                      ? multiplayer.bootstrapFailed
                        ? 'Could not establish a room session. Retry to connect.'
                        : multiplayer.isBootstrapping
                          ? 'Establishing room session…'
                          : multiplayer.isSynchronizing
                          ? 'Synchronizing game state…'
                          : multiplayer.snapshot
                            ? 'Could not synchronize. Retry to reconnect.'
                            : 'Waiting for a second player'
                      : turnLabel}
            </strong>
            {multiplayer.isReady && state.status !== 'playing' ? (
              rematch?.status === 'pending' ? (
                rematch.requestedBy === host.me?.id ? (
                  <Button
                    variant="secondary"
                    onClick={() => multiplayer.dispatch({ type: 'REMATCH_CANCEL' })}
                  >
                    Cancel request
                  </Button>
                ) : (
                  <div className="rematch-actions">
                    <Button onClick={() => multiplayer.dispatch({ type: 'REMATCH_ACCEPT' })}>
                      Accept rematch
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => multiplayer.dispatch({ type: 'REMATCH_DECLINE' })}
                    >
                      Decline
                    </Button>
                  </div>
                )
              ) : (
                <Button onClick={() => multiplayer.dispatch({ type: 'REMATCH_REQUEST' })}>
                  Request rematch
                </Button>
              )
            ) : host.connected &&
              host.ready &&
              multiplayer.snapshot &&
              !multiplayer.isReady &&
              !multiplayer.isSynchronizing ? (
              <Button onClick={multiplayer.retrySynchronization}>Retry sync</Button>
            ) : host.connected && host.ready && multiplayer.bootstrapFailed ? (
              <Button onClick={multiplayer.retryBootstrap}>Retry connection</Button>
            ) : !host.connected ? (
              <Button variant="secondary" onClick={reset}>
                New game
              </Button>
            ) : null}
          </div>
        </Panel>
      </section>
      {multiplayer.diagnostics.length > 0 && (
        <details className="diagnostics">
          <summary>
            Multiplayer diagnostics
            <span className="diagnostics-count">{multiplayer.diagnostics.length}</span>
          </summary>
          <div className="diagnostics-content" aria-live="polite">
            <div className="diagnostics-heading">
              <p className="muted">
                Recent connection and synchronization events. Participant details and message
                payloads are not recorded.
              </p>
              <Button variant="secondary" onClick={multiplayer.clearDiagnostics}>
                Clear
              </Button>
            </div>
            <ol className="diagnostics-list">
              {multiplayer.diagnostics
                .slice(-8)
                .reverse()
                .map((event) => (
                  <li key={event.id} data-level={event.level}>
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
      <footer className="footer">
        By <strong>Aurtho</strong>
      </footer>
    </main>
  );
}
