import { useEffect, useState } from 'react';
import { createFree4TalkBridge } from '@free4talk/free4talk-bridge';
import { gameCatalog } from '@free4talk/game-registry';
import { createInitialState, playMove, type Mark, type TicTacToeState } from '@free4talk/tic-tac-toe';

export function App() {
  const [hostStatus, setHostStatus] = useState('Standalone preview');
  const [state, setState] = useState<TicTacToeState>(() => createInitialState());

  useEffect(() => {
    const bridge = createFree4TalkBridge({
      onEvent(event) {
        if (event.cmd === 'ME') setHostStatus('Connected to Free4Talk');
        if (event.cmd === 'DISPLAY_MODE' && event.raw !== undefined) {
          // Audio lifecycle hooks belong here when a game adds sound.
        }
      },
      onProtocolWarning(message) {
        console.warn('[Free4Talk bridge]', message);
      },
    });
    bridge.connect();
    return () => bridge.disconnect();
  }, []);

  const play = (index: number) => {
    setState((current) => playMove(current, index));
  };
  const reset = () => setState(createInitialState());

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">FREE4TALK APP STORE</p>
          <h1>Games</h1>
          <p className="muted">A shared home for quick games and room activities.</p>
        </div>
        <span className="connection">{hostStatus}</span>
      </header>

      <section className="catalog" aria-label="Game catalogue">
        <article className="game-card">
          <div className="card-heading">
            <div>
              <span className="category">BOARD · 2 PLAYERS</span>
              <h2>Tic-Tac-Toe</h2>
            </div>
            <span className="tag">Demo game</span>
          </div>
          <p className="muted">The first example of a game package using shared game contracts.</p>
          <div className="board" role="group" aria-label="Tic-Tac-Toe board">
            {state.board.map((cell, index) => (
              <button
                className="cell"
                key={index}
                type="button"
                aria-label={`Cell ${index + 1}${cell ? `: ${cell}` : ': empty'}`}
                disabled={Boolean(cell) || state.status !== 'playing'}
                onClick={() => play(index)}
              >
                {cell ?? ''}
              </button>
            ))}
          </div>
          <div className="game-footer">
            <strong aria-live="polite">
              {state.status === 'won' ? `${state.winner} wins` : state.status === 'draw' ? 'Draw' : `${state.nextPlayer}'s turn`}
            </strong>
            <button className="secondary-button" type="button" onClick={reset}>New game</button>
          </div>
        </article>
        <aside className="info-card">
          <span className="category">COLLECTION</span>
          <h2>{gameCatalog.length} game registered</h2>
          <p className="muted">Games are added as independent workspace packages and discovered through the shared registry.</p>
          <ul>
            <li>Single-player and multiplayer capabilities</li>
            <li>Touch-first responsive UI</li>
            <li>Host integration kept outside game rules</li>
          </ul>
        </aside>
      </section>
      <footer className="footer">Early scaffold · Multiplayer transport is not enabled yet.</footer>
    </main>
  );
}
