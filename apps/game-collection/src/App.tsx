import { gameCatalog } from '@free4talk/game-registry';
import { Panel } from '@free4talk/ui';

const gameDestinations: Readonly<Record<string, string | undefined>> = {
  'tic-tac-toe': import.meta.env.VITE_TIC_TAC_TOE_APP_URL,
};

export function App() {
  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">FREE4TALK APP STORE</p>
          <h1>Games</h1>
          <p className="muted intro">Small games. Shared moments. One room.</p>
        </div>
      </header>

      <section className="catalog" aria-label="Available games">
        {gameCatalog.map((game) => {
          const destination = gameDestinations[game.id];
          return (
            <Panel as="article" className="game-card" key={game.id}>
              <div className="card-heading">
                <div>
                  <span className="category">{game.categories.join(' · ').toUpperCase()}</span>
                  <h2>{game.name}</h2>
                </div>
                <span className="tag">v{game.version}</span>
              </div>
              <p className="muted">{game.description}</p>
              {destination ? (
                <a className="game-link" href={destination} target="_blank" rel="noreferrer">
                  Open {game.name}<span aria-hidden="true"> ↗</span>
                </a>
              ) : (
                <p className="muted destination-note" role="status">
                  This game is registered but its independent deployment URL is not configured yet.
                </p>
              )}
            </Panel>
          );
        })}
      </section>
      <footer className="footer">Each game is independently built and deployed.</footer>
    </main>
  );
}
