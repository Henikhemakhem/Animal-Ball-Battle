import { CloseCode, Room, type Client } from '@colyseus/core'
import {
  AuthoritativeSimulation,
  initializeRapier,
  TRACK_END_Z,
  TRACK_LENGTH,
} from '../simulation/AuthoritativeSimulation.js'
import type {
  AnimalId,
  GameSnapshot,
  PlayerInput,
  PlayerSnapshot,
} from '../types.js'

type PlayerRecord = {
  sessionId: string
  name: string
  animal: AnimalId
  connected: boolean
  finished: boolean
  finishTimeMs: number | null
  rank: number | null
  lastInputAt: number
  lastJumpAt: number
}

const ANIMALS = new Set<AnimalId>([
  'lion', 'cat', 'dog', 'rabbit', 'panda', 'fox', 'tiger', 'bear',
])
const MAX_PLAYERS = 5
const RECONNECT_SECONDS = 30
const INPUT_MIN_INTERVAL_MS = 25
const JUMP_MIN_INTERVAL_MS = 180
const COUNTDOWN_MS = 3000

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

  private phase: GameSnapshot['phase'] = 'lobby'
  private hostSessionId: string | null = null
  private simulation: AuthoritativeSimulation | null = null
  private readonly players = new Map<string, PlayerRecord>()
  private countdownEndsAt: number | null = null
  private raceStartedAt: number | null = null

  onAuth() {
    return this.phase === 'lobby'
  }

  async onCreate() {
    await initializeRapier()
    this.simulation = new AuthoritativeSimulation()
    this.setSimulationInterval(() => this.updateRace(), 1000 / 30)

    this.onMessage('request-snapshot', (client) => {
      client.send('snapshot', this.createSnapshot())
    })

    this.onMessage('start-game', (client) => {
      if (this.phase !== 'lobby' || client.sessionId !== this.hostSessionId) return
      const connected = [...this.players.values()].filter((player) => player.connected)
      if (connected.length < 2) {
        client.send('room-error', { message: 'Il faut au moins deux joueurs pour démarrer.' })
        return
      }

      const now = Date.now()
      this.phase = 'countdown'
      this.countdownEndsAt = now + COUNTDOWN_MS
      this.raceStartedAt = null
      connected.forEach((player, index) => {
        player.finished = false
        player.finishTimeMs = null
        player.rank = null
        this.simulation?.spawnPlayer(player.sessionId, index)
      })
      for (const player of this.players.values()) {
        if (!player.connected) {
          player.finished = true
          this.simulation?.finishPlayer(player.sessionId)
        }
      }
      this.broadcastSnapshot()
    })

    this.onMessage('input', (client, payload: unknown) => {
      if (this.phase !== 'racing') return
      const player = this.players.get(client.sessionId)
      if (!player || player.finished || !player.connected || !isRecord(payload)) return

      const steer = payload.steer
      const throttle = payload.throttle
      const jump = payload.jump
      const boost = payload.boost
      if (
        typeof steer !== 'number' ||
        !Number.isFinite(steer) ||
        typeof throttle !== 'number' ||
        !Number.isFinite(throttle) ||
        typeof jump !== 'boolean' ||
        typeof boost !== 'boolean'
      ) {
        return
      }

      const now = Date.now()
      if (now - player.lastInputAt < INPUT_MIN_INTERVAL_MS) return
      player.lastInputAt = now

      const input: PlayerInput = {
        steer: Math.max(-1, Math.min(1, steer)),
        throttle: Math.max(-1, Math.min(1, throttle)),
        jump,
        boost,
      }
      this.simulation?.setInput(client.sessionId, input, now)
    })

    this.onMessage('jump', (client) => {
      if (this.phase !== 'racing') return
      const player = this.players.get(client.sessionId)
      if (!player || player.finished || !player.connected) return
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
      connected: true,
      finished: false,
      finishTimeMs: null,
      rank: null,
      lastInputAt: 0,
      lastJumpAt: 0,
    }
    this.players.set(client.sessionId, player)
    this.simulation?.addPlayer(client.sessionId, this.players.size - 1)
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

  private updateRace() {
    const now = Date.now()
    if (this.phase === 'countdown' && this.countdownEndsAt !== null && now >= this.countdownEndsAt) {
      this.phase = 'racing'
      this.raceStartedAt = now
    }
    if (this.phase !== 'racing' || !this.simulation || this.raceStartedAt === null) return

    this.simulation.step(now)
    const elapsed = now - this.raceStartedAt
    for (const player of this.players.values()) {
      if (player.finished) continue
      const transform = this.simulation.getPlayerTransform(player.sessionId)
      if (!transform || transform.z < TRACK_END_Z) continue

      player.rank = [...this.players.values()].filter((racer) => racer.finishTimeMs !== null).length + 1
      player.finished = true
      player.finishTimeMs = elapsed
      this.simulation.finishPlayer(player.sessionId)
    }

    if (this.players.size > 0 && [...this.players.values()].every((player) => player.finished)) {
      this.phase = 'finished'
    }
    this.broadcastSnapshot()
  }

  private removePlayer(sessionId: string) {
    const player = this.players.get(sessionId)
    if (!player) return

    if (this.phase === 'racing' || this.phase === 'countdown') {
      player.finished = true
      player.finishTimeMs = null
      this.simulation?.finishPlayer(sessionId)
    } else if (this.phase === 'lobby') {
      this.players.delete(sessionId)
      this.simulation?.removePlayer(sessionId)
    }

    if (this.hostSessionId === sessionId) {
      this.hostSessionId = [...this.players.values()]
        .find((candidate) => candidate.connected)?.sessionId ?? null
    }
    if (
      (this.phase === 'racing' || this.phase === 'countdown') &&
      this.players.size > 0 &&
      [...this.players.values()].every((candidate) => candidate.finished)
    ) {
      this.phase = 'finished'
    }
    this.broadcastSnapshot()
  }

  private createSnapshot(): GameSnapshot {
    const now = Date.now()
    const raceTimeMs = this.raceStartedAt === null
      ? 0
      : Math.max(0, now - this.raceStartedAt)
    const players: PlayerSnapshot[] = [...this.players.values()].map((player) => {
      const transform = this.simulation?.getPlayerTransform(player.sessionId)
      return {
        sessionId: player.sessionId,
        name: player.name,
        animal: player.animal,
        x: transform?.x ?? 0,
        y: transform?.y ?? 0,
        z: transform?.z ?? 0,
        yaw: transform?.yaw ?? 0,
        progress: transform?.progress ?? 0,
        speed: transform?.speed ?? 0,
        finished: player.finished,
        finishTimeMs: player.finishTimeMs,
        rank: player.rank,
        connected: player.connected,
      }
    })
    return {
      phase: this.phase,
      countdown: this.phase === 'countdown' && this.countdownEndsAt !== null
        ? Math.max(1, Math.ceil((this.countdownEndsAt - now) / 1000))
        : null,
      raceTimeMs,
      trackLength: TRACK_LENGTH,
      hostSessionId: this.hostSessionId,
      players,
    }
  }

  private broadcastSnapshot() {
    this.broadcast('snapshot', this.createSnapshot())
  }
}
