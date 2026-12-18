import { useRef, useState } from 'react'
import GameScene, { type GameActions } from './game/GameScene'
import OnlineSession from './components/OnlineSession'
import './App.css'

function App() {
  const actions = useRef<GameActions>(null)
  const [notice, setNotice] = useState('')
  const [onlineMode, setOnlineMode] = useState(false)

  if (onlineMode) {
    return <OnlineSession onClose={() => setOnlineMode(false)} />
  }

  return (
    <main className="game-shell">
      <GameScene actions={actions} />

      <header className="topbar">
        <a className="brand" href="/" aria-label="Animal Ball Battle, accueil">
          <span className="brand-mark">🐾</span>
          <span>
            <strong>ANIMAL BALL</strong>
            <small>BATTLE</small>
          </span>
        </a>
        <div className="prototype-badge">
          <span className="live-dot" />
          PROTOTYPE SOLO
        </div>
        <button className="online-entry-button" type="button" onClick={() => setOnlineMode(true)}>
          MULTIJOUEUR
        </button>
        <button
          className="icon-button sound-button"
          type="button"
          aria-label="Son bientôt disponible"
          title="Le son arrive bientôt"
          onClick={() => setNotice('Les réglages audio arrivent bientôt.')}
        >
          ♫
        </button>
      </header>

      <section className="match-card" aria-label="État de la partie">
        <div className="match-kicker"><span /> MATCH D’ENTRAÎNEMENT</div>
        <div className="match-title">Pousse-la<br /><em>à fond !</em></div>
        <div className="match-divider" />
        <div className="score-row">
          <span className="score-avatar panda-avatar">🐼</span>
          <div className="score-copy">
            <strong>Toi</strong>
            <small>PANDA PUGILISTE</small>
          </div>
          <span className="score-value">00</span>
        </div>
        <div className="score-row">
          <span className="score-avatar ball-avatar">●</span>
          <div className="score-copy">
            <strong>Balle géante</strong>
            <small>AU CENTRE DE L’ARÈNE</small>
          </div>
          <span className="score-value score-dash">—</span>
        </div>
        <div className="match-footnote">Les autres joueurs arrivent bientôt</div>
      </section>

      <div className="round-card">
        <span className="round-label">TEMPS DE JEU</span>
        <strong>∞ <small>LIBRE</small></strong>
      </div>

      <section className="player-card" aria-label="Joueur local">
        <span className="player-avatar">🐼</span>
        <span className="player-name"><strong>Panda</strong><small>JOUEUR LOCAL</small></span>
        <span className="online-indicator" title="En local" />
      </section>

      <div className="controls-hint">
        <span className="hint-label">COMMANDES</span>
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Bouger</span>
        <span><kbd>ESPACE</kbd> Sauter</span>
        <span><kbd>SHIFT</kbd> Sprint</span>
        <span><kbd>CLIC</kbd> Coup de patte</span>
      </div>

      <div className="touch-controls" aria-label="Commandes tactiles">
        <div className="touch-dpad" aria-label="Déplacement">
          <button type="button" aria-label="Avancer" onClick={() => actions.current?.move('forward')}>↑</button>
          <button type="button" aria-label="Aller à gauche" onClick={() => actions.current?.move('left')}>←</button>
          <button type="button" aria-label="Reculer" onClick={() => actions.current?.move('back')}>↓</button>
          <button type="button" aria-label="Aller à droite" onClick={() => actions.current?.move('right')}>→</button>
        </div>
        <div className="touch-action-buttons">
          <button className="touch-jump" type="button" onClick={() => actions.current?.jump()}>SAUT</button>
          <button className="touch-attack" type="button" onClick={() => actions.current?.attack()}>COUP !</button>
        </div>
      </div>

      <footer className="bottom-note">
        <span>ARÈNE D’ENTRAÎNEMENT</span>
        <span className="footer-separator">•</span>
        <span>MODE LOCAL — MULTIJOUEUR À VENIR</span>
      </footer>

      {notice && (
        <div className="toast" role="status">
          {notice}
          <button type="button" aria-label="Fermer" onClick={() => setNotice('')}>×</button>
        </div>
      )}
    </main>
  )
}

export default App
