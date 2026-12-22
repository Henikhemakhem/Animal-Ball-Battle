import RAPIER, {
  type Collider as RapierCollider,
  type RigidBody as RapierRigidBody,
  type World as RapierWorld,
} from '@dimforge/rapier3d-compat'
import type { PlayerInput } from '../types.js'

export const TRACK_END_Z = 180
export const TRACK_HALF_WIDTH = 6.4

const FIXED_STEP = 1 / 30
const TRACK_WIDTH = TRACK_HALF_WIDTH * 2
const BOOST_DURATION_MS = 700
const BOOST_COOLDOWN_MS = 3000
const RAMP_BOOST = 7
const PLAYER_GROUP = 0x0002
const PLAYER_FILTER = 0xffff ^ PLAYER_GROUP
const PLAYER_COLLISION_GROUPS = ((PLAYER_GROUP << 16) | PLAYER_FILTER) >>> 0
const MAX_STEER_ANGLE = 0.62

type ObstacleKind = 'crate' | 'barrel' | 'rock' | 'barrier' | 'mud' | 'ramp' | 'hammer'

type Obstacle = {
  z: number
  lane: number
  kind: ObstacleKind
  halfWidth: number
  halfLength: number
}

const OBSTACLES: Obstacle[] = [
  { z: 15, lane: -3.2, kind: 'crate', halfWidth: 0.9, halfLength: 0.65 },
  { z: 22, lane: 2.8, kind: 'mud', halfWidth: 2.5, halfLength: 1.8 },
  { z: 28, lane: -3, kind: 'barrel', halfWidth: 0.55, halfLength: 0.7 },
  { z: 34, lane: 0, kind: 'hammer', halfWidth: 3.8, halfLength: 0.55 },
  { z: 46, lane: -3.2, kind: 'ramp', halfWidth: 2.1, halfLength: 1.4 },
  { z: 65, lane: 3.1, kind: 'crate', halfWidth: 1.1, halfLength: 0.75 },
  { z: 73, lane: -2.8, kind: 'mud', halfWidth: 2.5, halfLength: 1.8 },
  { z: 78, lane: 3, kind: 'rock', halfWidth: 0.85, halfLength: 0.85 },
  { z: 87, lane: 0, kind: 'hammer', halfWidth: 3.8, halfLength: 0.55 },
  { z: 96, lane: -3.1, kind: 'barrier', halfWidth: 1.7, halfLength: 0.16 },
  { z: 102, lane: 3.1, kind: 'ramp', halfWidth: 2.1, halfLength: 1.4 },
  { z: 121, lane: -3.1, kind: 'crate', halfWidth: 1.1, halfLength: 0.75 },
  { z: 128, lane: 3, kind: 'barrel', halfWidth: 0.55, halfLength: 0.7 },
  { z: 132, lane: 0, kind: 'hammer', halfWidth: 3.8, halfLength: 0.55 },
  { z: 148, lane: -2.8, kind: 'mud', halfWidth: 2.5, halfLength: 1.8 },
  { z: 160, lane: 3.1, kind: 'ramp', halfWidth: 2.1, halfLength: 1.4 },
]

type SimulatedRacer = {
  body: RapierRigidBody
  collider: RapierCollider
  input: PlayerInput
  jumpRequested: boolean
  speed: number
  yaw: number
  checkpoint: number
  slowUntil: number
  lastObstacleAt: number
  boostUntil: number
  nextBoostAt: number
}

type ObstacleCollider = {
  kind: ObstacleKind
  z: number
}

type Spinner = {
  body: RapierRigidBody
  angle: number
  trackAngle: number
}

let rapierInitialization: Promise<void> | undefined

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function trackCenter(z: number) {
  return 5.2 * Math.sin(z / 17) + 1.8 * Math.sin(z / 7.5)
}

function trackSlope(z: number) {
  return (5.2 / 17) * Math.cos(z / 17) + (1.8 / 7.5) * Math.cos(z / 7.5)
}

function trackAngle(z: number) {
  return Math.atan(trackSlope(z))
}

const TRACK_DISTANCE_SAMPLES = [0]
for (let z = 0; z < TRACK_END_Z; z += 0.25) {
  const length = Math.hypot(trackSlope(z + 0.125), 1) * 0.25
  TRACK_DISTANCE_SAMPLES.push(TRACK_DISTANCE_SAMPLES[TRACK_DISTANCE_SAMPLES.length - 1] + length)
}

function trackProgress(z: number) {
  const boundedZ = clamp(z, 0, TRACK_END_Z)
  const sampleIndex = Math.min(Math.floor(boundedZ / 0.25), TRACK_DISTANCE_SAMPLES.length - 1)
  const remaining = boundedZ - sampleIndex * 0.25
  if (remaining <= 0 || sampleIndex === TRACK_DISTANCE_SAMPLES.length - 1) {
    return TRACK_DISTANCE_SAMPLES[sampleIndex]
  }
  const extraDistance = Math.hypot(trackSlope(sampleIndex * 0.25 + remaining / 2), 1) * remaining
  return TRACK_DISTANCE_SAMPLES[sampleIndex] + extraDistance
}

export const TRACK_LENGTH = TRACK_DISTANCE_SAMPLES[TRACK_DISTANCE_SAMPLES.length - 1]

export async function initializeRapier() {
  rapierInitialization ??= RAPIER.init()
  await rapierInitialization
}

export class AuthoritativeSimulation {
  private readonly world: RapierWorld
  private readonly eventQueue: RAPIER.EventQueue
  private readonly racers = new Map<string, SimulatedRacer>()
  private readonly racerColliders = new Map<number, string>()
  private readonly obstacleColliders = new Map<number, ObstacleCollider>()
  private readonly spinners: Spinner[] = []

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -18, z: 0 })
    this.eventQueue = new RAPIER.EventQueue(true)
    this.world.timestep = FIXED_STEP
    this.createTrack()
  }

  addPlayer(sessionId: string, index: number) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, 0.8, 0)
        .setLinearDamping(0.35)
        .setCcdEnabled(true),
    )
    body.setEnabledRotations(false, false, false, true)
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.42, 0.38)
        .setFriction(0.85)
        .setCollisionGroups(PLAYER_COLLISION_GROUPS)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    )
    this.racers.set(sessionId, {
      body,
      collider,
      input: { steer: 0, throttle: 0, jump: false, boost: false },
      jumpRequested: false,
      speed: 0,
      yaw: 0,
      checkpoint: 2,
      slowUntil: 0,
      lastObstacleAt: 0,
      boostUntil: 0,
      nextBoostAt: 0,
    })
    this.racerColliders.set(collider.handle, sessionId)
    this.spawnPlayer(sessionId, index)
  }

  spawnPlayer(sessionId: string, index: number) {
    const racer = this.racers.get(sessionId)
    if (!racer) return

    const lanes = [-3.3, 0, 3.3]
    const lane = lanes[index % lanes.length]
    const row = Math.floor(index / lanes.length)
    const z = -2 - row * 2.2
    racer.body.setEnabled(true)
    racer.body.setTranslation({ x: trackCenter(z) + lane, y: 0.8, z }, true)
    racer.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    racer.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
    racer.input = { steer: 0, throttle: 0, jump: false, boost: false }
    racer.jumpRequested = false
    racer.speed = 0
    racer.yaw = trackAngle(z)
    racer.checkpoint = z
    racer.slowUntil = 0
    racer.lastObstacleAt = 0
    racer.boostUntil = 0
    racer.nextBoostAt = 0
  }

  setInput(sessionId: string, input: PlayerInput, now: number) {
    const racer = this.racers.get(sessionId)
    if (!racer || !racer.body.isEnabled()) return

    racer.input = {
      steer: clamp(input.steer, -1, 1),
      throttle: clamp(input.throttle, -1, 1),
      jump: false,
      boost: input.boost,
    }
    if (input.jump) racer.jumpRequested = true
    if (input.boost && now >= racer.nextBoostAt) {
      racer.boostUntil = now + BOOST_DURATION_MS
      racer.nextBoostAt = now + BOOST_COOLDOWN_MS
    }
  }

  jump(sessionId: string) {
    const racer = this.racers.get(sessionId)
    if (racer?.body.isEnabled()) racer.jumpRequested = true
  }

  clearInput(sessionId: string) {
    const racer = this.racers.get(sessionId)
    if (!racer) return
    racer.input = { steer: 0, throttle: 0, jump: false, boost: false }
    racer.jumpRequested = false
  }

  step(now: number) {
    for (const spinner of this.spinners) {
      spinner.angle += 1.4 * FIXED_STEP
      const angle = spinner.trackAngle + spinner.angle
      spinner.body.setNextKinematicRotation({
        x: 0,
        y: Math.sin(angle / 2),
        z: 0,
        w: Math.cos(angle / 2),
      })
    }

    for (const racer of this.racers.values()) {
      if (!racer.body.isEnabled()) continue

      const position = racer.body.translation()
      const slope = trackSlope(position.z)
      const inMud = now < racer.slowUntil
      const boosting = now < racer.boostUntil
      const maximumSpeed = (boosting ? 13 : 9) * (inMud ? 0.48 : 1)
      const targetSpeed = racer.input.throttle * maximumSpeed
      const acceleration = Math.abs(racer.input.throttle) > 0.02 ? 10 : 5
      racer.speed += clamp(targetSpeed - racer.speed, -acceleration * FIXED_STEP, acceleration * FIXED_STEP)

      const targetYaw = Math.atan(slope) - racer.input.steer * MAX_STEER_ANGLE
      const yawDelta = Math.atan2(
        Math.sin(targetYaw - racer.yaw),
        Math.cos(targetYaw - racer.yaw),
      )
      racer.yaw += yawDelta * (1 - Math.exp(-10 * FIXED_STEP))
      const velocity = racer.body.linvel()
      const targetX = Math.sin(racer.yaw) * racer.speed
      const targetZ = Math.cos(racer.yaw) * racer.speed
      const blend = 1 - Math.exp(-12 * FIXED_STEP)
      const nextX = velocity.x + (targetX - velocity.x) * blend
      const nextZ = velocity.z + (targetZ - velocity.z) * blend
      racer.body.setRotation({
        x: 0,
        y: Math.sin(racer.yaw / 2),
        z: 0,
        w: Math.cos(racer.yaw / 2),
      }, true)

      if (racer.jumpRequested && position.y <= 1.05) {
        racer.body.setLinvel({ x: nextX, y: 8.2, z: nextZ }, true)
        racer.jumpRequested = false
      } else {
        racer.body.setLinvel({ x: nextX, y: velocity.y, z: nextZ }, true)
      }

      if (position.z - racer.checkpoint >= 12) {
        racer.checkpoint = Math.floor(position.z / 12) * 12
      }
    }

    this.world.step(this.eventQueue)
    this.eventQueue.drainCollisionEvents((first, second, started) => {
      if (!started) return
      const sessionId = this.racerColliders.get(first) ?? this.racerColliders.get(second)
      const obstacle = this.obstacleColliders.get(first) ?? this.obstacleColliders.get(second)
      if (sessionId && obstacle) this.handleObstacleHit(sessionId, obstacle, now)
    })
    this.recoverRacers()
  }

  getPlayerTransform(sessionId: string) {
    const racer = this.racers.get(sessionId)
    if (!racer) return undefined
    const position = racer.body.translation()
    const rotation = racer.body.rotation()
    const yaw = Math.atan2(2 * (rotation.w * rotation.y), 1 - 2 * rotation.y * rotation.y)
    return {
      x: position.x,
      y: position.y,
      z: position.z,
      yaw,
      progress: trackProgress(position.z),
      speed: Math.abs(racer.speed),
    }
  }

  finishPlayer(sessionId: string) {
    const racer = this.racers.get(sessionId)
    if (!racer) return
    this.clearInput(sessionId)
    racer.speed = 0
    racer.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    racer.body.setEnabled(false)
  }

  removePlayer(sessionId: string) {
    const racer = this.racers.get(sessionId)
    if (!racer) return
    this.racerColliders.delete(racer.collider.handle)
    this.world.removeRigidBody(racer.body)
    this.racers.delete(sessionId)
  }

  dispose() {
    this.eventQueue.free()
    this.world.free()
  }

  private createTrack() {
    const gapRanges: Array<[number, number]> = [[54, 60], [108, 114]]
    for (let start = -6; start < TRACK_END_Z; start += 6) {
      const end = Math.min(start + 6, TRACK_END_Z)
      const isGap = gapRanges.some(([gapStart, gapEnd]) => start < gapEnd && end > gapStart)
      if (isGap) continue

      const middle = (start + end) / 2
      const angle = Math.atan(trackSlope(middle))
      const floor = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(trackCenter(middle), -0.3, middle)
          .setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) }),
      )
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(TRACK_WIDTH / 2 + 0.5, 0.3, (end - start) / 2 + 0.1).setFriction(1),
        floor,
      )
    }

    OBSTACLES.forEach((obstacle) => {
      if (obstacle.kind === 'mud' || obstacle.kind === 'ramp') {
        const angle = Math.atan(trackSlope(obstacle.z))
        const sensorBody = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(
            trackCenter(obstacle.z) + obstacle.lane,
            0.35,
            obstacle.z,
          ).setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) }),
        )
        const sensor = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(obstacle.halfWidth, 0.45, obstacle.halfLength)
            .setSensor(true)
            .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
          sensorBody,
        )
        this.obstacleColliders.set(sensor.handle, obstacle)
        return
      }

      const angle = Math.atan(trackSlope(obstacle.z))
      if (obstacle.kind === 'hammer') {
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.kinematicPositionBased()
            .setTranslation(trackCenter(obstacle.z) + obstacle.lane, 1.05, obstacle.z)
            .setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) }),
        )
        const collider = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(obstacle.halfWidth, 0.18, obstacle.halfLength)
            .setRestitution(0.18)
            .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
          body,
        )
        this.obstacleColliders.set(collider.handle, obstacle)
        this.spinners.push({ body, angle: 0, trackAngle: angle })
        return
      }

      const bodyY = obstacle.kind === 'barrel'
        ? obstacle.halfLength
        : obstacle.kind === 'rock'
          ? obstacle.halfWidth * 0.65
          : obstacle.kind === 'barrier'
            ? 0.55
            : 0.65
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(trackCenter(obstacle.z) + obstacle.lane, bodyY, obstacle.z)
          .setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) }),
      )
      const collider = obstacle.kind === 'barrel'
        ? RAPIER.ColliderDesc.cylinder(obstacle.halfLength, obstacle.halfWidth)
        : obstacle.kind === 'rock'
          ? RAPIER.ColliderDesc.ball(obstacle.halfWidth)
          : RAPIER.ColliderDesc.cuboid(
            obstacle.halfWidth,
            obstacle.kind === 'barrier' ? 0.55 : 0.65,
            obstacle.halfLength,
          )
      const obstacleCollider = this.world.createCollider(
        collider
          .setFriction(0.8)
          .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        body,
      )
      this.obstacleColliders.set(obstacleCollider.handle, obstacle)
    })
  }

  private handleObstacleHit(sessionId: string, obstacle: ObstacleCollider, now: number) {
    const racer = this.racers.get(sessionId)
    if (!racer || !racer.body.isEnabled() || now - racer.lastObstacleAt < 500) return
    racer.lastObstacleAt = now

    if (obstacle.kind === 'mud') {
      racer.slowUntil = now + 1400
      return
    }

    if (obstacle.kind === 'ramp') {
      const velocity = racer.body.linvel()
      racer.body.setLinvel({ x: velocity.x, y: Math.max(velocity.y, RAMP_BOOST), z: velocity.z }, true)
      return
    }

    const velocity = racer.body.linvel()
    const direction = velocity.z >= 0 ? -1 : 1
    const crateImpact = obstacle.kind === 'crate' || obstacle.kind === 'barrel'
    racer.body.applyImpulse({
      x: -velocity.x * (crateImpact ? 0.35 : 0.5),
      y: crateImpact ? 0.6 : 1.5,
      z: direction * (crateImpact ? 2 : 4),
    }, true)
    if (crateImpact) racer.slowUntil = now + 650
    racer.speed *= crateImpact ? 0.68 : 0.4
  }

  private recoverRacers() {
    for (const racer of this.racers.values()) {
      if (!racer.body.isEnabled()) continue
      const position = racer.body.translation()
      const lateral = position.x - trackCenter(position.z)
      if (position.y < -1.2 || Math.abs(lateral) > TRACK_HALF_WIDTH) {
        const recoveryZ = clamp(racer.checkpoint, 0, TRACK_END_Z - 1)
        const recoveryLane = clamp(lateral, -TRACK_HALF_WIDTH + 1, TRACK_HALF_WIDTH - 1)
        racer.body.setTranslation(
          { x: trackCenter(recoveryZ) + recoveryLane, y: 0.8, z: recoveryZ },
          true,
        )
        racer.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        racer.speed = 0
        racer.input = { steer: 0, throttle: 0, jump: false, boost: false }
        racer.checkpoint = recoveryZ
      }
    }
  }
}
