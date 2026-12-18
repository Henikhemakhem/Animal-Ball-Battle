import { CloseCode, Room, type Client } from '@colyseus/core'
import {
  AuthoritativeSimulation,
  initializeRapier,
  type PlayerInput,
} from '../simulation/AuthoritativeSimulation.js'
import type {
  AnimalId,
  GameSnapshot,
  PlayerSnapshot,
} from '../types.js'

type RoomPhase = GameSnapshot['phase']

type PlayerRecord = {
  sessionId: string
  name: string
  animal: AnimalId
  eliminated: boolean
  connected: boolean
  lastInputAt: number
  lastJumpAt: number
}

const ANIMALS = new Set<AnimalId>(['panda', 'rabbit', 'fox', 'dog', 'cat'])
const MAX_PLAYERS = 5
const RECONNECT_SECONDS = 30
const INPUT_MIN_INTERVAL_MS = 30
const JUMP_MIN_INTERVAL_MS = 100

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function playerOptions(value: unknown) {
  const options = isRecord(value) ? value : {}
  const rawName = typeof options.name === 'string' ? options.name.trim() : ''
  const rawAnimal = options.animal
  const animal = ANIMALS.has(rawAnimal as AnimalId) ? (rawAnimal as AnimalId) : 'panda'
  return {
    name: rawName.slice(0, 20) || 'Joueur',
    animal,
  }
}

export class AnimalBattleRoom extends Room {
  maxClients = MAX_PLAYERS

  private phase: RoomPhase = 'lobby'
  private hostSessionId: string | null = null
  private winnerSessionId: string | null = null
  private winnerName: string | null = null
  private winnerAnimal: AnimalId | null = null
  private simulation: AuthoritativeSimulation | null = null
  private readonly players = new Map<string, PlayerRecord>()

  onAuth() {
    return this.phase === 'lobby'
  }

  async onCreate() {
    await initializeRapier()
    this.simulation = new AuthoritativeSimulation()
    this.setSimulationInterval(() => this.updateGame(), 1000 / 30)

    this.onMessage('request-snapshot', (client) => {
      client.send('snapshot', this.createSnapshot())
    })

    this.onMessage('start-game', (client) => {
      if (this.phase !== 'lobby' || client.sessionId !== this.hostSessionId) return
      const connectedPlayers = [...this.players.values()].filter((player) => player.connected)
      if (connectedPlayers.length < 2) {
        client.send('room-error', { message: 'Il faut au moins deux joueurs pour démarrer.' })
        return
      }

      this.phase = 'playing'
      this.winnerSessionId = null
      this.winnerName = null
      this.winnerAnimal = null
      connectedPlayers.forEach((player, index) => {
        player.eliminated = false
        this.simulation?.spawnPlayer(player.sessionId, index, connectedPlayers.length)
      })
      for (const player of this.players.values()) {
        if (!player.connected) {
          player.eliminated = true
          this.simulation?.eliminatePlayer(player.sessionId)
        }
      }
      this.broadcastSnapshot()
    })

    this.onMessage('input', (client, payload: unknown) => {
      if (this.phase !== 'playing') return
      const player = this.players.get(client.sessionId)
      if (!player || player.eliminated || !player.connected || !isRecord(payload)) return

      const x = payload.x
      const z = payload.z
      const turn = payload.turn
      const relativeToFacing = payload.relativeToFacing
      const sprint = payload.sprint
      const jump = payload.jump
      if (
        typeof x !== 'number' ||
        !Number.isFinite(x) ||
        typeof z !== 'number' ||
        !Number.isFinite(z) ||
        typeof turn !== 'number' ||
        !Number.isFinite(turn) ||
        typeof relativeToFacing !== 'boolean' ||
        typeof sprint !== 'boolean' ||
        typeof jump !== 'boolean'
      ) {
        return
      }

      const now = Date.now()
      if (now - player.lastInputAt < INPUT_MIN_INTERVAL_MS) return
      player.lastInputAt = now

      const input: PlayerInput = {
        x: Math.max(-1, Math.min(1, x)),
        z: Math.max(-1, Math.min(1, z)),
        turn: Math.max(-1, Math.min(1, turn)),
        relativeToFacing,
        sprint,
        jump,
      }
      this.simulation?.setInput(client.sessionId, input)
    })

    this.onMessage('attack', (client) => {
      if (this.phase !== 'playing') return
      const player = this.players.get(client.sessionId)
      if (!player || player.eliminated || !player.connected) return
      this.simulation?.attack(client.sessionId, Date.now())
    })

    this.onMessage('jump', (client) => {
      if (this.phase !== 'playing') return
      const player = this.players.get(client.sessionId)
      if (!player || player.eliminated || !player.connected) return
      const now = Date.now()
      if (now - player.lastJumpAt < JUMP_MIN_INTERVAL_MS) return
      player.lastJumpAt = now
      this.simulation?.jump(client.sessionId)
    })
  }

  onJoin(client: Client, options: unknown) {
    const existing = this.players.get(client.sessionId)
    if (existing) {
      existing.connected = true
      this.broadcastSnapshot()
      return
    }

    const details = playerOptions(options)
    const player: PlayerRecord = {
      sessionId: client.sessionId,
      name: details.name,
      animal: details.animal,
      eliminated: false,
      connected: true,
      lastInputAt: 0,
      lastJumpAt: 0,
    }
    this.players.set(client.sessionId, player)
    this.simulation?.addPlayer(client.sessionId, this.players.size - 1, this.players.size)
    this.hostSessionId ??= client.sessionId
    this.broadcastSnapshot()
  }

  async onLeave(client: Client, code: number) {
    const player = this.players.get(client.sessionId)
    if (!player) return

    player.connected = false
    this.simulation?.clearInput(client.sessionId)
    this.broadcastSnapshot()

    if (code === CloseCode.CONSENTED) {
      this.removePlayer(client.sessionId)
      return
    }

    try {
      await this.allowReconnection(client, RECONNECT_SECONDS)
      player.connected = true
      this.broadcastSnapshot()
    } catch {
      this.removePlayer(client.sessionId)
    }
  }

  onDispose() {
    this.simulation?.dispose()
    this.simulation = null
  }

  private updateGame() {
    if (this.phase !== 'playing' || !this.simulation) return

    this.simulation.step()
    for (const player of this.players.values()) {
      if (player.eliminated) continue
      const position = this.simulation.getPlayerTransform(player.sessionId)
      if (!position) continue

      if (
        position.y < -1.5 ||
        Math.hypot(position.x, position.z) > 12.65
      ) {
        player.eliminated = true
        this.simulation.eliminatePlayer(player.sessionId)
      }
    }

    const remaining = [...this.players.values()].filter((player) => !player.eliminated)
    if (remaining.length <= 1) {
      this.phase = 'finished'
      this.setWinner(remaining[0])
    }
    this.broadcastSnapshot()
  }

  private removePlayer(sessionId: string) {
    const player = this.players.get(sessionId)
    if (!player) return

    if (this.phase === 'playing') {
      player.eliminated = true
      this.simulation?.eliminatePlayer(sessionId)
    } else {
      this.players.delete(sessionId)
      this.simulation?.removePlayer(sessionId)
    }

    if (this.hostSessionId === sessionId) {
      this.hostSessionId = [...this.players.values()].find((candidate) => candidate.connected)?.sessionId ?? null
    }

    if (this.phase === 'playing') {
      const remaining = [...this.players.values()].filter((candidate) => !candidate.eliminated)
      if (remaining.length <= 1) {
        this.phase = 'finished'
        this.setWinner(remaining[0])
      }
    }

    this.broadcastSnapshot()
  }

  private createSnapshot(): GameSnapshot {
    const players: PlayerSnapshot[] = [...this.players.values()].map((player) => {
      const transform = this.simulation?.getPlayerTransform(player.sessionId)
      return {
        ...player,
        x: transform?.x ?? 0,
        y: transform?.y ?? 0,
        z: transform?.z ?? 0,
        yaw: transform?.yaw ?? 0,
      }
    })
    return {
      phase: this.phase,
      hostSessionId: this.hostSessionId,
      players,
      ball: this.simulation?.getBallTransform() ?? {
        x: 0, y: 1.15, z: 0, qx: 0, qy: 0, qz: 0, qw: 1,
      },
      winnerSessionId: this.winnerSessionId,
      winnerName: this.winnerName,
      winnerAnimal: this.winnerAnimal,
    }
  }

  private setWinner(player: PlayerRecord | undefined) {
    this.winnerSessionId = player?.sessionId ?? null
    this.winnerName = player?.name ?? null
    this.winnerAnimal = player?.animal ?? null
  }

  private broadcastSnapshot() {
    this.broadcast('snapshot', this.createSnapshot())
  }
}
