import { useCallback, useEffect, useRef, useState } from 'react'
import { Client, type Room as ColyseusRoom } from '@colyseus/sdk'
import MultiplayerScene from '../game/MultiplayerScene'
import TouchControls from './TouchControls'
import type { AnimalId, GameSnapshot, PlayerInput, PlayerSnapshot } from '../network/types'
import './OnlineSession.css'

type OnlineSessionProps = {
  onClose: () => void
}

type Screen = 'menu' | 'lobby' | 'game' | 'result'

const ANIMALS: Array<{ id: AnimalId; label: string; emoji: string }> = [
  { id: 'lion', label: 'Lion', emoji: '🦁' },
  { id: 'cat', label: 'Chat', emoji: '🐱' },
  { id: 'dog', label: 'Chien', emoji: '🐶' },
  { id: 'rabbit', label: 'Lapin', emoji: '🐰' },
  { id: 'panda', label: 'Panda', emoji: '🐼' },
  { id: 'fox', label: 'Renard', emoji: '🦊' },
  { id: 'tiger', label: 'Tigre', emoji: '🐯' },
  { id: 'bear', label: 'Ours', emoji: '🐻' },
]

function getServerEndpoint() {
  const defaultEndpoint = import.meta.env.PROD
    ? 'wss://animal-ball-battle-server.onrender.com'
    : 'ws://localhost:2567'
  return import.meta.env.VITE_SERVER_URL?.trim() || defaultEndpoint
}

function animalEmoji(animal: AnimalId) {
  return ANIMALS.find((entry) => entry.id === animal)?.emoji ?? '🐾'
}

function formatTime(timeMs: number | null) {
  if (timeMs === null) return 'DNF'
  const seconds = timeMs / 1000
  return `${seconds.toFixed(2)} s`
}

function formatPlace(rank: number) {
  return `${rank}${rank === 1 ? 'er' : 'e'}`
}

function rankedPlayers(players: PlayerSnapshot[]) {
  return [...players].sort((a, b) => {
    if (a.rank !== null && b.rank !== null) return a.rank - b.rank
    if (a.rank !== null) return -1
    if (b.rank !== null) return 1
    return b.progress - a.progress
  })
}

export default function OnlineSession({ onClose }: OnlineSessionProps) {
  const clientRef = useRef<Client | null>(null)
  const roomRef = useRef<ColyseusRoom | null>(null)
  const manualLeave = useRef(false)
  const [room, setRoom] = useState<ColyseusRoom | null>(null)
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null)
  const [screen, setScreen] = useState<Screen>('menu')
  const [playerName, setPlayerName] = useState('')
  const [animal, setAnimal] = useState<AnimalId>('panda')
  const [roomCode, setRoomCode] = useState('')
  const [error, setError] = useState('')
  const [connectionStatus, setConnectionStatus] = useState('')
  const [touchInput, setTouchInput] = useState({ x: 0, z: 0 })
  const [touchBoost, setTouchBoost] = useState(false)
  const [joystickSensitivity, setJoystickSensitivity] = useState(1)
  const [invertSteering, setInvertSteering] = useState(false)
  const [copied, setCopied] = useState(false)

  const bindRoom = useCallback((connectedRoom: ColyseusRoom) => {
    manualLeave.current = false
    roomRef.current = connectedRoom
    setRoom(connectedRoom)
    setConnectionStatus('Connecté')

    connectedRoom.onMessage<GameSnapshot>('snapshot', (nextSnapshot) => {
      setSnapshot(nextSnapshot)
      if (nextSnapshot.phase === 'lobby') setScreen('lobby')
      if (nextSnapshot.phase === 'countdown' || nextSnapshot.phase === 'racing') setScreen('game')
      if (nextSnapshot.phase === 'finished') setScreen('result')
    })
    connectedRoom.onMessage<{ message: string }>('room-error', (message) => setError(message.message))
    connectedRoom.onDrop(() => setConnectionStatus('Reconnexion…'))
    connectedRoom.onReconnect(() => {
      setConnectionStatus('Connecté')
      connectedRoom.send('request-snapshot')
    })
    connectedRoom.onLeave((_code, reason) => {
      if (manualLeave.current) return
      setConnectionStatus('Déconnecté')
      setError(reason || 'La connexion à la chambre a été interrompue.')
    })
    connectedRoom.send('request-snapshot')
  }, [])

  const connect = useCallback(async (action: 'create' | 'join') => {
    setError('')
    setConnectionStatus('Connexion…')
    try {
      const client = clientRef.current ?? new Client(getServerEndpoint())
      clientRef.current = client
      const options = { name: playerName.trim() || 'Joueur', animal }
      const connectedRoom = action === 'create'
        ? await client.create('animal_battle', options)
        : await client.joinById(roomCode.trim(), options)
      bindRoom(connectedRoom)
    } catch (reason) {
      setConnectionStatus('')
      setError(reason instanceof Error ? reason.message : 'Impossible de rejoindre cette chambre.')
    }
  }, [animal, bindRoom, playerName, roomCode])

  useEffect(() => () => {
    manualLeave.current = true
    void roomRef.current?.leave()
  }, [])

  const sendInput = useCallback((input: PlayerInput) => {
    roomRef.current?.send('input', input)
  }, [])
  const sendJump = useCallback(() => roomRef.current?.send('jump'), [])

  const leaveRoom = async () => {
    manualLeave.current = true
    const activeRoom = roomRef.current
    roomRef.current = null
    setRoom(null)
    setSnapshot(null)
    setScreen('menu')
    setConnectionStatus('')
    setTouchInput({ x: 0, z: 0 })
    setTouchBoost(false)
    if (activeRoom) await activeRoom.leave()
  }

  const copyRoomCode = async () => {
    if (!room) return
    try {
      await navigator.clipboard.writeText(room.roomId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('La copie automatique est indisponible sur cet appareil.')
    }
  }

  if (screen === 'menu' && !room) {
    return (
      <main className="online-shell">
        <div className="online-panel">
          <button className="online-back" type="button" onClick={onClose}>← Prototype local Animal Ball Battle</button>
          <div className="online-brand">🏁 <span>ANIMAL <em>RACING</em></span></div>
          <p className="online-eyebrow">COURSE MULTIJOUEUR</p>
          <h1>Prêts ? Partez !</h1>
          <p className="online-description">Choisis ton animal, crée une course ou rejoins un ami avec son code.</p>

          <label className="online-label" htmlFor="online-player-name">Ton nom</label>
          <input
            id="online-player-name"
            className="online-input"
            maxLength={20}
            value={playerName}
            onChange={(event) => setPlayerName(event.target.value)}
            placeholder="Joueur"
          />

          <span className="online-label">Choisis ton animal</span>
          <div className="animal-picker">
            {ANIMALS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={animal === entry.id ? 'animal-choice is-selected' : 'animal-choice'}
                aria-pressed={animal === entry.id}
                onClick={() => setAnimal(entry.id)}
              >
                <span>{entry.emoji}</span>
                <small>{entry.label}</small>
              </button>
            ))}
          </div>

          <button className="online-primary" type="button" onClick={() => void connect('create')}>
            Créer une course
          </button>
          <details className="driving-settings">
            <summary>Paramètres de conduite</summary>
            <label>
              <span>Sensibilité du joystick</span>
              <input
                type="range"
                min="50"
                max="150"
                step="10"
                value={joystickSensitivity * 100}
                onChange={(event) => setJoystickSensitivity(Number(event.target.value) / 100)}
              />
              <output>{Math.round(joystickSensitivity * 100)} %</output>
            </label>
            <label className="driving-invert">
              <input
                type="checkbox"
                checked={invertSteering}
                onChange={(event) => setInvertSteering(event.target.checked)}
              />
              <span>Inverser gauche et droite</span>
            </label>
          </details>
          <div className="online-or">OU REJOINDRE</div>
          <div className="join-room-row">
            <input
              className="online-input"
              aria-label="Code de la course"
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value)}
              placeholder="Code de la course"
            />
            <button
              className="online-secondary"
              type="button"
              disabled={!roomCode.trim()}
              onClick={() => void connect('join')}
            >
              Rejoindre
            </button>
          </div>
          {connectionStatus && <p className="connection-status">{connectionStatus}</p>}
          {error && <p className="online-error" role="alert">{error}</p>}
          <p className="online-server-note">Serveur : {getServerEndpoint()}</p>
        </div>
      </main>
    )
  }

  if (!room || !snapshot) {
    return (
      <main className="online-shell">
        <div className="online-panel">
          <p className="connection-status">{connectionStatus || 'Chargement de la course…'}</p>
          {error && <p className="online-error" role="alert">{error}</p>}
          <button className="online-secondary" type="button" onClick={() => void leaveRoom()}>Retour</button>
        </div>
      </main>
    )
  }

  const localPlayer = snapshot.players.find((player) => player.sessionId === room.sessionId)
  const isHost = snapshot.hostSessionId === room.sessionId
  const standings = rankedPlayers(snapshot.players)
  const localStanding = Math.max(0, standings.findIndex((player) => player.sessionId === room.sessionId)) + 1

  return (
    <main className="online-shell online-match">
      {screen === 'lobby' && (
        <section className="lobby-panel">
          <button className="online-back" type="button" onClick={() => void leaveRoom()}>← Quitter le salon</button>
          <p className="online-eyebrow">SALON ANIMAL RACING</p>
          <h1>La ligne de départ</h1>
          <div className="room-code-box">
            <span>CODE À PARTAGER AUX JOUEURS</span>
            <strong>{room.roomId}</strong>
            <button type="button" onClick={() => void copyRoomCode()}>{copied ? 'Copié !' : 'Copier'}</button>
          </div>
          <div className="lobby-heading">
            <strong>Coureurs inscrits</strong>
            <span>{snapshot.players.length}/5</span>
          </div>
          <ul className="lobby-player-list">
            {snapshot.players.map((player) => (
              <li key={player.sessionId}>
                <span className="lobby-animal">{animalEmoji(player.animal)}</span>
                <span className="lobby-player-name">
                  {player.name}
                  {player.sessionId === snapshot.hostSessionId && <small>HOST</small>}
                </span>
                <span className={player.connected ? 'connection-pill' : 'connection-pill is-offline'}>
                  {player.connected ? 'Sur la grille' : 'Reconnexion…'}
                </span>
              </li>
            ))}
          </ul>
          {isHost ? (
            <button
              className="online-primary"
              type="button"
              disabled={snapshot.players.filter((player) => player.connected).length < 2}
              onClick={() => room.send('start-game')}
            >
              Lancer la course
            </button>
          ) : (
            <p className="lobby-waiting">En attente du départ…</p>
          )}
          {error && <p className="online-error" role="alert">{error}</p>}
          <p className="connection-status">{connectionStatus}</p>
        </section>
      )}

      {screen === 'game' && (
        <>
          <MultiplayerScene
            snapshot={snapshot}
            localSessionId={room.sessionId}
            touchInput={touchInput}
            touchBoost={touchBoost}
            sensitivity={joystickSensitivity}
            invertSteering={invertSteering}
            sendInput={sendInput}
            sendJump={sendJump}
          />
          <header className="online-game-top">
            <button type="button" onClick={() => void leaveRoom()}>← Quitter</button>
            <span className="online-live"><i /> ANIMAL RACING · {snapshot.players.length}</span>
            <span>{connectionStatus}</span>
          </header>
          {snapshot.phase === 'countdown' && (
            <div className="race-countdown" role="status">{snapshot.countdown ?? 3}</div>
          )}
          {snapshot.phase === 'racing' && (
            <div className="race-hud">
              <strong>{localStanding}<small>/{snapshot.players.length}</small></strong>
              <span>POSITION</span>
              <div className="race-progress-track">
                <i style={{ width: `${Math.min(100, ((localPlayer?.progress ?? 0) / snapshot.trackLength) * 100)}%` }} />
              </div>
              <span>{Math.floor(localPlayer?.progress ?? 0)} / {Math.round(snapshot.trackLength)} m</span>
            </div>
          )}
          <aside className="online-roster race-leaderboard">
            <strong>CLASSEMENT</strong>
            {standings.map((player, index) => (
              <div key={player.sessionId} className={player.finished ? 'roster-player is-finished' : 'roster-player'}>
                <b>{formatPlace(player.rank ?? index + 1)}</b>
                <span>{animalEmoji(player.animal)}</span>
                <span>{player.name}</span>
                <small>{player.finished ? formatTime(player.finishTimeMs) : `${Math.floor(player.progress)}m`}</small>
              </div>
            ))}
          </aside>
          <div className="online-controls-hint race-controls-hint">
            <span><kbd>W</kbd><kbd>S</kbd> Accélérer / freiner</span>
            <span><kbd>A</kbd><kbd>D</kbd> Tourner</span>
            <span><kbd>ESPACE</kbd> Sauter</span>
            <span><kbd>SHIFT</kbd> Boost</span>
          </div>
          <TouchControls
            disabled={snapshot.phase !== 'racing' || Boolean(localPlayer?.finished)}
            onMove={(steer, throttle) => setTouchInput({ x: steer, z: throttle })}
            onJump={sendJump}
            onBoost={setTouchBoost}
          />
          {touchBoost && snapshot.phase === 'racing' && (
            <div className="boost-state" aria-hidden="true">BOOST</div>
          )}
        </>
      )}

      {screen === 'result' && (
        <section className="result-panel race-result-panel">
          <p className="online-eyebrow">COURSE TERMINÉE</p>
          <div className="result-animal">🏆</div>
          <h1>Podium Animal Racing</h1>
          <p>Tous les coureurs ont franchi l’arrivée ou quitté la course.</p>
          <ol className="race-results-list">
            {standings.map((player) => (
              <li key={player.sessionId}>
                <b>{player.rank ? `#${player.rank}` : '—'}</b>
                <span>{animalEmoji(player.animal)}</span>
                <strong>{player.name}</strong>
                <small>{player.rank ? formatTime(player.finishTimeMs) : 'Abandon'}</small>
              </li>
            ))}
          </ol>
          <button className="online-primary" type="button" onClick={() => void leaveRoom()}>
            Retour au menu
          </button>
        </section>
      )}
    </main>
  )
}
