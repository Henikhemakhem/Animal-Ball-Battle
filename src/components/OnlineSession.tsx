import { useCallback, useEffect, useRef, useState } from 'react'
import { Client, type Room as ColyseusRoom } from '@colyseus/sdk'
import MultiplayerScene from '../game/MultiplayerScene'
import TouchControls from './TouchControls'
import type { GameSnapshot, PlayerInput } from '../network/types'
import './OnlineSession.css'

type OnlineSessionProps = {
  onClose: () => void
}

type Screen = 'menu' | 'lobby' | 'game' | 'result'

function getServerEndpoint() {
  const defaultEndpoint = import.meta.env.PROD
    ? 'wss://animal-ball-battle-server.onrender.com'
    : 'ws://localhost:2567'
  return import.meta.env.VITE_SERVER_URL?.trim() || defaultEndpoint
}

function animalEmoji(animal: string) {
  const animals: Record<string, string> = {
    panda: '🐼',
    rabbit: '🐰',
    fox: '🦊',
    dog: '🐶',
    cat: '🐱',
  }
  return animals[animal] ?? '🐾'
}

export default function OnlineSession({ onClose }: OnlineSessionProps) {
  const clientRef = useRef<Client | null>(null)
  const roomRef = useRef<ColyseusRoom | null>(null)
  const manualLeave = useRef(false)
  const [room, setRoom] = useState<ColyseusRoom | null>(null)
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null)
  const [screen, setScreen] = useState<Screen>('menu')
  const [playerName, setPlayerName] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [error, setError] = useState('')
  const [connectionStatus, setConnectionStatus] = useState('')
  const [touchInput, setTouchInput] = useState({ x: 0, z: 0 })
  const [touchTurn, setTouchTurn] = useState(0)
  const [spectatorTargetId, setSpectatorTargetId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const bindRoom = useCallback((connectedRoom: ColyseusRoom) => {
    manualLeave.current = false
    roomRef.current = connectedRoom
    setRoom(connectedRoom)
    setConnectionStatus('Connecté')

    connectedRoom.onMessage<GameSnapshot>('snapshot', (nextSnapshot) => {
      setSnapshot(nextSnapshot)
      if (nextSnapshot.phase === 'lobby') setScreen('lobby')
      if (nextSnapshot.phase === 'playing') setScreen('game')
      if (nextSnapshot.phase === 'finished') setScreen('result')
    })
    connectedRoom.onMessage<{ message: string }>('room-error', (message) => {
      setError(message.message)
    })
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
      const options = { name: playerName.trim() || 'Joueur', animal: 'panda' }
      const connectedRoom = action === 'create'
        ? await client.create('animal_battle', options)
        : await client.joinById(roomCode.trim(), options)
      bindRoom(connectedRoom)
    } catch (reason) {
      setConnectionStatus('')
      setError(reason instanceof Error ? reason.message : 'Impossible de rejoindre cette chambre.')
    }
  }, [bindRoom, playerName, roomCode])

  useEffect(() => () => {
    manualLeave.current = true
    void roomRef.current?.leave()
  }, [])

  const sendInput = useCallback((input: PlayerInput) => {
    roomRef.current?.send('input', input)
  }, [])
  const sendJump = useCallback(() => {
    roomRef.current?.send('jump')
  }, [])
  const sendAttack = useCallback(() => {
    roomRef.current?.send('attack')
  }, [])

  const leaveRoom = async () => {
    manualLeave.current = true
    const activeRoom = roomRef.current
    roomRef.current = null
    setRoom(null)
    setSnapshot(null)
    setScreen('menu')
    setConnectionStatus('')
    setTouchInput({ x: 0, z: 0 })
    setTouchTurn(0)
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

  const localPlayer = snapshot?.players.find((player) => player.sessionId === room?.sessionId)
  const livingPlayers = snapshot?.players.filter((player) => !player.eliminated) ?? []
  const activeSpectatorTargetId = livingPlayers.some((player) => player.sessionId === spectatorTargetId)
    ? spectatorTargetId
    : livingPlayers[0]?.sessionId ?? null

  const cycleSpectator = (step: number) => {
    if (livingPlayers.length === 0) return
    const currentIndex = livingPlayers.findIndex((player) => player.sessionId === activeSpectatorTargetId)
    const startIndex = currentIndex < 0 ? 0 : currentIndex
    const nextIndex = (startIndex + step + livingPlayers.length) % livingPlayers.length
    setSpectatorTargetId(livingPlayers[nextIndex].sessionId)
  }

  if (screen === 'menu' && !room) {
    return (
      <main className="online-shell">
        <div className="online-panel">
          <button className="online-back" type="button" onClick={onClose}>← Retour au jeu local</button>
          <div className="online-brand">🐾 <span>ANIMAL BALL <em>BATTLE</em></span></div>
          <p className="online-eyebrow">MODE MULTIJOUEUR</p>
          <h1>Joue avec tes amis</h1>
          <p className="online-description">Crée une chambre ou rejoins un ami avec son identifiant de chambre.</p>

          <label className="online-label" htmlFor="online-player-name">Ton nom</label>
          <input
            id="online-player-name"
            className="online-input"
            maxLength={20}
            value={playerName}
            onChange={(event) => setPlayerName(event.target.value)}
            placeholder="Joueur"
          />

          <button className="online-primary" type="button" onClick={() => void connect('create')}>
            Créer une chambre
          </button>
          <div className="online-or">OU REJOINDRE</div>
          <div className="join-room-row">
            <input
              className="online-input"
              aria-label="Identifiant de chambre"
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value)}
              placeholder="Identifiant de chambre"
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
          <p className="connection-status">{connectionStatus || 'Chargement de la chambre…'}</p>
          {error && <p className="online-error" role="alert">{error}</p>}
          <button className="online-secondary" type="button" onClick={() => void leaveRoom()}>Retour</button>
        </div>
      </main>
    )
  }

  const isEliminated = Boolean(localPlayer?.eliminated)
  const isHost = snapshot.hostSessionId === room.sessionId

  return (
    <main className="online-shell online-match">
      {screen === 'lobby' && (
        <section className="lobby-panel">
          <button className="online-back" type="button" onClick={() => void leaveRoom()}>← Quitter la chambre</button>
          <p className="online-eyebrow">SALON MULTIJOUEUR</p>
          <h1>Chambre privée</h1>
          <div className="room-code-box">
            <span>IDENTIFIANT DE CHAMBRE</span>
            <strong>{room.roomId}</strong>
            <button type="button" onClick={() => void copyRoomCode()}>{copied ? 'Copié !' : 'Copier'}</button>
          </div>
          <div className="lobby-heading">
            <strong>Joueurs connectés</strong>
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
                  {player.connected ? 'Connecté' : 'Reconnexion…'}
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
              Démarrer la partie
            </button>
          ) : (
            <p className="lobby-waiting">En attente du Host…</p>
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
            spectatorTargetId={activeSpectatorTargetId}
            touchInput={touchInput}
            touchTurn={touchTurn}
            sendInput={sendInput}
            sendJump={sendJump}
            sendAttack={sendAttack}
          />
          <header className="online-game-top">
            <button type="button" onClick={() => void leaveRoom()}>← Quitter</button>
            <span className="online-live"><i /> EN LIGNE · {snapshot.players.length}/5</span>
            <span>{connectionStatus}</span>
          </header>
          <aside className="online-roster">
            <strong>JOUEURS</strong>
            {snapshot.players.map((player) => (
              <div key={player.sessionId} className={player.eliminated ? 'roster-player is-eliminated' : 'roster-player'}>
                <span>{animalEmoji(player.animal)}</span>
                <span>{player.name}</span>
                {player.eliminated && <small>ÉLIMINÉ</small>}
              </div>
            ))}
          </aside>
          {isEliminated && (
            <>
              <div className="eliminated-banner" role="status">Vous avez perdu !</div>
              {livingPlayers.length > 0 && (
                <div className="spectator-switcher">
                  <button type="button" aria-label="Spectateur précédent" onClick={() => cycleSpectator(-1)}>‹</button>
                  <span>SPECTATEUR · {livingPlayers.find((player) => player.sessionId === activeSpectatorTargetId)?.name}</span>
                  <button type="button" aria-label="Spectateur suivant" onClick={() => cycleSpectator(1)}>›</button>
                </div>
              )}
            </>
          )}
          {!isEliminated && (
            <div className="online-controls-hint">
              <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Bouger</span>
              <span><kbd>ESPACE</kbd> Sauter</span>
              <span><kbd>SHIFT</kbd> Sprint</span>
              <span><kbd>CLIC</kbd> Attaquer</span>
            </div>
          )}
          <TouchControls
            disabled={isEliminated || snapshot.phase !== 'playing'}
            onMove={(x, z) => setTouchInput({ x, z })}
            onTurn={setTouchTurn}
            onJump={sendJump}
            onAttack={sendAttack}
          />
        </>
      )}

      {screen === 'result' && (
        <section className="result-panel">
          <p className="online-eyebrow">PARTIE TERMINÉE</p>
          <div className="result-animal">
            {snapshot.winnerAnimal ? animalEmoji(snapshot.winnerAnimal) : '🏁'}
          </div>
          <h1>
            {snapshot.winnerSessionId === room.sessionId ? 'Victoire !' : 'Vous avez perdu !'}
          </h1>
          <p>
            {snapshot.winnerName && snapshot.winnerAnimal
              ? `${snapshot.winnerName} (${animalEmoji(snapshot.winnerAnimal)} ${snapshot.winnerAnimal}) remporte la partie.`
              : 'Tous les joueurs ont été éliminés.'}
          </p>
          <button className="online-primary" type="button" onClick={() => void leaveRoom()}>
            Quitter la chambre
          </button>
        </section>
      )}
    </main>
  )
}
