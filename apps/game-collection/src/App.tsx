import { useState } from 'react';
import { useFree4TalkHostSession } from './hooks/useFree4TalkHostSession';
import { getFree4TalkRoomStatus } from '@free4talk/free4talk-bridge';
import { useFree4TalkTicTacToeSession } from './hooks/useFree4TalkTicTacToeSession';
import { gameCatalog } from '@free4talk/game-registry';
import { Button, Panel, StatusBadge } from '@free4talk/ui';
import { useDeviceCapabilities } from '@free4talk/device-capabilities';
import { createInitialState, playMove, type TicTacToeState } from '@free4talk/tic-tac-toe';

export function App() {
  const [soloState, setSoloState] = useState<TicTacToeState>(() => createInitialState());
  const device = useDeviceCapabilities();
  const { bridge, snapshot: host } = useFree4TalkHostSession();
  const multiplayer = useFree4TalkTicTacToeSession(bridge, host);
  const state = multiplayer.snapshot?.state.game ?? soloState;
  const localMark = multiplayer.snapshot
    ? multiplayer.snapshot.state.players.X === host.me?.id ? 'X' : 'O'
    : null;
  const roomStatus = getFree4TalkRoomStatus(host);
  const hostStatus = roomStatus === 'standalone'
    ? 'Standalone preview'
    : roomStatus === 'connecting'
      ? 'Connecting to Free4Talk'
      : roomStatus === 'rejoining'
        ? 'Rejoining room'
        : roomStatus === 'owner-left'
          ? 'Host left'
          : roomStatus === 'waiting-for-opponent'
            ? 'Waiting for opponent'
            : multiplayer.isBootstrapping ? 'Starting room session'
            : multiplayer.isReady ? 'Multiplayer ready' : 'Synchronizing game';
  const canPlay = !host.connected || multiplayer.isReady;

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
  const rematchMessage = rematch?.status === 'pending'
    ? rematch.requestedBy === host.me?.id ? 'Waiting for opponent to accept' : 'Opponent requested a rematch'
    : null;

  const turnLabel = rematchMessage ?? (state.status === 'won'
    ? `${state.winner} wins`
    : state.status === 'draw'
      ? 'It is a draw'
      : multiplayer.isReady && localMark
        ? state.nextPlayer === localMark ? `Your turn · ${localMark}` : `Opponent’s turn · ${state.nextPlayer}`
        : `${state.nextPlayer}’s turn`);

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">F</span>
          <div>
            <p className="eyebrow">FREE4TALK APP STORE</p>
            <h1>Games</h1>
            <p className="muted intro">Small games. Shared moments. One room.</p>
          </div>
        </div>
        <StatusBadge tone={multiplayer.isReady ? 'positive' : 'neutral'} role="status">
          <span className="status-dot" aria-hidden="true" />
          {hostStatus}
        </StatusBadge>
      </header>

      <section className="catalog" aria-label="Game catalogue">
        <Panel as="article" className="game-card">
          <div className="card-heading">
            <div>
              <span className="category">BOARD GAME · 2 PLAYERS</span>
              <h2>Tic-Tac-Toe</h2>
            </div>
            <span className="tag">Featured</span>
          </div>
          <p className="muted">A quick classic to play together while you talk.</p>
          <div className="board" role="group" aria-label="Tic-Tac-Toe board">
            {state.board.map((cell, index) => (
              <button
                className={`cell${cell ? ` cell--${cell.toLowerCase()}` : ''}`}
                key={index}
                type="button"
                aria-label={`Cell ${index + 1}${cell ? `: ${cell}` : ': empty'}`}
                disabled={!canPlay || Boolean(cell) || state.status !== 'playing'}
                onClick={() => play(index)}
              >
                {cell ?? <span className="cell-hint" aria-hidden="true">{index + 1}</span>}
              </button>
            ))}
          </div>
          <div className="game-footer">
            <strong className="turn-status" aria-live="polite">
              {roomStatus === 'owner-left'
                ? 'The host left. Waiting for a new game host.'
                : roomStatus === 'rejoining'
                  ? 'Rejoining the room…'
                  : roomStatus === 'waiting-for-opponent'
                    ? 'Waiting for another player to join.'
                    : host.connected && host.ready && !multiplayer.isReady
                      ? multiplayer.isBootstrapping ? 'Establishing room session…' : multiplayer.isSynchronizing ? 'Synchronizing game state…' : multiplayer.snapshot ? 'Could not synchronize. Retry to reconnect.' : 'Waiting for a second player'
                      : turnLabel}
            </strong>
            {multiplayer.isReady && state.status !== 'playing' ? (
              rematch?.status === 'pending' ? (
                rematch.requestedBy === host.me?.id ? (
                  <Button variant="secondary" onClick={() => multiplayer.dispatch({ type: 'REMATCH_CANCEL' })}>Cancel request</Button>
                ) : (
                  <div className="rematch-actions">
                    <Button onClick={() => multiplayer.dispatch({ type: 'REMATCH_ACCEPT' })}>Accept rematch</Button>
                    <Button variant="secondary" onClick={() => multiplayer.dispatch({ type: 'REMATCH_DECLINE' })}>Decline</Button>
                  </div>
                )
              ) : (
                <Button onClick={() => multiplayer.dispatch({ type: 'REMATCH_REQUEST' })}>Request rematch</Button>
              )
            ) : host.connected && host.ready && multiplayer.snapshot && !multiplayer.isReady && !multiplayer.isSynchronizing ? (
              <Button onClick={multiplayer.retrySynchronization}>Retry sync</Button>
            ) : !host.connected ? (
              <Button variant="secondary" onClick={reset}>New game</Button>
            ) : null}
          </div>
        </Panel>

        <Panel as="aside" className="info-card">
          <span className="category">THE COLLECTION</span>
          <h2>{gameCatalog.length} game registered</h2>
          <p className="muted">Each game is an independent package, built on shared contracts and common interaction patterns.</p>
          <ul className="feature-list">
            <li><span aria-hidden="true">✓</span> Solo and multiplayer-ready foundations</li>
            <li><span aria-hidden="true">✓</span> Touch, mouse, and keyboard controls</li>
            <li><span aria-hidden="true">✓</span> Responsive layouts and accessible controls</li>
            <li><span aria-hidden="true">✓</span> Host integration separated from game rules</li>
          </ul>
          <div className="device-summary" aria-label="Device capabilities">
            <span className="category">THIS DEVICE</span>
            <div className="device-chips">
              <span>{device.touch ? 'Touch enabled' : 'Pointer input'}</span>
              <span>{device.orientation}</span>
              <span>{device.online ? 'Online' : 'Offline'}</span>
            </div>
            {device.reducedMotion && <p className="muted small-note">Reduced motion preference is enabled.</p>}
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
              <p className="muted">Recent connection and synchronization events. Participant details and message payloads are not recorded.</p>
              <Button variant="secondary" onClick={multiplayer.clearDiagnostics}>Clear</Button>
            </div>
            <ol className="diagnostics-list">
              {multiplayer.diagnostics.slice(-8).reverse().map((event) => (
                <li key={event.id} data-level={event.level}>
                  <span>{event.code}</span>
                  <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleTimeString()}</time>
                </li>
              ))}
            </ol>
          </div>
        </details>
      )}
      <footer className="footer">Designed for phones, tablets, laptops, and desktop screens.</footer>
    </main>
  );
}
