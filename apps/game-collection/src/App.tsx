import { gameCatalog } from '@free4talk/game-registry';
import { gameDestinations } from './config/app-config';
import { Panel } from '@free4talk/ui';

export function App() {
  return (
    <main className="shell min-h-screen">
      <h1 className="catalog-title">Games</h1>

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
                  Open {game.name}
                  <span aria-hidden="true"> ↗</span>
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
      <footer className="footer">By Aurtho · Independent games, one catalog.</footer>
    </main>
  );
}
