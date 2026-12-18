import RAPIER, {
  type Collider as RapierCollider,
  type RigidBody as RapierRigidBody,
  type World as RapierWorld,
} from '@dimforge/rapier3d-compat'

const ARENA_RADIUS = 12
const PLAYER_RADIUS = 0.42
const FIXED_STEP = 1 / 30
const TURN_SPEED = 4
const ATTACK_COOLDOWN_MS = 700
const ATTACK_WINDOW_MS = 280

export type PlayerInput = {
  x: number
  z: number
  turn: number
  relativeToFacing: boolean
  sprint: boolean
  jump: boolean
}

export type PlayerTransform = {
  x: number
  y: number
  z: number
  yaw: number
}

export type BallTransform = {
  x: number
  y: number
  z: number
  qx: number
  qy: number
  qz: number
  qw: number
}

type SimulatedPlayer = {
  body: RapierRigidBody
  collider: RapierCollider
  attackSensor: RapierCollider
  input: PlayerInput
  jumpRequested: boolean
  yaw: number
  lastAttackAt: number
  attackUntil: number
  hitTargets: Set<string>
}

let rapierInitialization: Promise<void> | undefined

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function normalizeAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export async function initializeRapier() {
  rapierInitialization ??= RAPIER.init()
  await rapierInitialization
}

export class AuthoritativeSimulation {
  private readonly world: RapierWorld
  private readonly eventQueue: RAPIER.EventQueue
  private readonly ball: RapierRigidBody
  private readonly players = new Map<string, SimulatedPlayer>()
  private readonly playerColliders = new Map<number, string>()
  private readonly attackSensors = new Map<number, string>()

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.eventQueue = new RAPIER.EventQueue(true)
    this.world.timestep = FIXED_STEP
    this.createArena()
    this.ball = this.createBall()
  }

  addPlayer(sessionId: string, index: number, total: number) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.9, 0).setLinearDamping(0.1),
    )
    body.setEnabledRotations(false, false, false, true)
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.42, PLAYER_RADIUS).setFriction(0.9),
      body,
    )
    const attackSensor = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.78)
        .setTranslation(0, 0.12, 1.02)
        .setSensor(true)
        .setEnabled(false)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    )

    this.players.set(sessionId, {
      body,
      collider,
      attackSensor,
      input: { x: 0, z: 0, turn: 0, relativeToFacing: false, sprint: false, jump: false },
      jumpRequested: false,
      yaw: Math.PI,
      lastAttackAt: 0,
      attackUntil: 0,
      hitTargets: new Set(),
    })
    this.playerColliders.set(collider.handle, sessionId)
    this.attackSensors.set(attackSensor.handle, sessionId)
    this.spawnPlayer(sessionId, index, total)
  }

  spawnPlayer(sessionId: string, index: number, total: number) {
    const player = this.players.get(sessionId)
    if (!player) return

    const angle = (index / Math.max(total, 1)) * Math.PI * 2
    const radius = 6
    player.body.setEnabled(true)
    player.body.setTranslation(
      { x: Math.sin(angle) * radius, y: 0.9, z: Math.cos(angle) * radius },
      true,
    )
    player.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    player.body.setRotation(
      { x: 0, y: Math.sin((angle + Math.PI) / 2), z: 0, w: Math.cos((angle + Math.PI) / 2) },
      true,
    )
    player.attackSensor.setEnabled(false)
    player.input = { x: 0, z: 0, turn: 0, relativeToFacing: false, sprint: false, jump: false }
    player.jumpRequested = false
    player.yaw = Math.atan2(Math.sin(angle + Math.PI), Math.cos(angle + Math.PI))
    player.attackUntil = 0
    player.hitTargets.clear()
  }

  setInput(sessionId: string, input: PlayerInput) {
    const player = this.players.get(sessionId)
    if (!player || !player.body.isEnabled()) return

    const length = Math.hypot(input.x, input.z)
    const scale = length > 1 ? 1 / length : 1
    player.input = {
      x: input.x * scale,
      z: input.z * scale,
      turn: clamp(input.turn, -1, 1),
      relativeToFacing: input.relativeToFacing,
      sprint: input.sprint,
      jump: false,
    }
    if (input.jump) player.jumpRequested = true
  }

  jump(sessionId: string) {
    const player = this.players.get(sessionId)
    if (player?.body.isEnabled()) player.jumpRequested = true
  }

  clearInput(sessionId: string) {
    const player = this.players.get(sessionId)
    if (player) {
      player.attackSensor.setEnabled(false)
      player.attackUntil = 0
      player.hitTargets.clear()
      player.input = {
        x: 0,
        z: 0,
        turn: 0,
        relativeToFacing: false,
        sprint: false,
        jump: false,
      }
      player.jumpRequested = false
    }
  }

  attack(sessionId: string, now: number) {
    const player = this.players.get(sessionId)
    if (!player || !player.body.isEnabled() || now - player.lastAttackAt < ATTACK_COOLDOWN_MS) {
      return false
    }
    player.lastAttackAt = now
    player.attackUntil = now + ATTACK_WINDOW_MS
    player.hitTargets.clear()
    player.attackSensor.setEnabled(true)

    const playerPosition = player.body.translation()
    const ballPosition = this.ball.translation()
    const dx = ballPosition.x - playerPosition.x
    const dz = ballPosition.z - playerPosition.z
    const distance = Math.hypot(dx, dz)
    if (distance <= 3.6 && distance >= 0.01) {
      const strength = 15 + Math.max(0, 3.6 - distance) * 3
      this.ball.applyImpulse(
        { x: (dx / distance) * strength, y: 2.4, z: (dz / distance) * strength },
        true,
      )
    }
    return true
  }

  step() {
    const now = Date.now()
    for (const player of this.players.values()) {
      if (!player.body.isEnabled()) continue

      const { x, z, turn, relativeToFacing, sprint } = player.input
      if (player.attackUntil !== 0 && now >= player.attackUntil) {
        player.attackSensor.setEnabled(false)
        player.attackUntil = 0
        player.hitTargets.clear()
      }

      if (Math.abs(turn) > 0.001) {
        player.yaw = normalizeAngle(player.yaw - turn * TURN_SPEED * FIXED_STEP)
      } else if (!relativeToFacing && Math.hypot(x, z) > 0.05) {
        const targetYaw = Math.atan2(x, z)
        const yawDelta = normalizeAngle(targetYaw - player.yaw)
        player.yaw = normalizeAngle(player.yaw + clamp(yawDelta, -TURN_SPEED * FIXED_STEP, TURN_SPEED * FIXED_STEP))
      }
      player.body.setRotation(
        { x: 0, y: Math.sin(player.yaw / 2), z: 0, w: Math.cos(player.yaw / 2) },
        true,
      )

      const worldX = relativeToFacing
        ? x * Math.cos(player.yaw) + z * Math.sin(player.yaw)
        : x
      const worldZ = relativeToFacing
        ? -x * Math.sin(player.yaw) + z * Math.cos(player.yaw)
        : z
      const speed = sprint ? 9 : 6
      const velocity = player.body.linvel()
      const targetX = worldX * speed
      const targetZ = worldZ * speed
      const acceleration = Math.hypot(x, z) > 0.02 ? 18 : 10
      const blend = 1 - Math.exp(-acceleration * FIXED_STEP)
      const nextX = velocity.x + (targetX - velocity.x) * blend
      const nextZ = velocity.z + (targetZ - velocity.z) * blend
      if (player.jumpRequested && player.body.translation().y <= 1.02) {
        player.body.setLinvel({ x: nextX, y: 7.3, z: nextZ }, true)
        player.jumpRequested = false
      } else {
        player.body.setLinvel({ x: nextX, y: velocity.y, z: nextZ }, true)
      }
    }

    this.world.step(this.eventQueue)
    this.eventQueue.drainCollisionEvents((handle1, handle2, started) => {
      if (!started) return
      this.handleAttackCollision(handle1, handle2, now)
    })
  }

  getPlayerTransform(sessionId: string): PlayerTransform | undefined {
    const player = this.players.get(sessionId)
    if (!player) return undefined
    const position = player.body.translation()
    return { x: position.x, y: position.y, z: position.z, yaw: player.yaw }
  }

  getBallTransform(): BallTransform {
    const position = this.ball.translation()
    const rotation = this.ball.rotation()
    return {
      x: position.x,
      y: position.y,
      z: position.z,
      qx: rotation.x,
      qy: rotation.y,
      qz: rotation.z,
      qw: rotation.w,
    }
  }

  eliminatePlayer(sessionId: string) {
    const player = this.players.get(sessionId)
    if (!player) return
    player.body.setEnabled(false)
    this.clearInput(sessionId)
  }

  removePlayer(sessionId: string) {
    const player = this.players.get(sessionId)
    if (!player) return
    this.playerColliders.delete(player.collider.handle)
    this.attackSensors.delete(player.attackSensor.handle)
    this.world.removeRigidBody(player.body)
    this.players.delete(sessionId)
  }

  dispose() {
    this.eventQueue.free()
    this.world.free()
  }

  private handleAttackCollision(handle1: number, handle2: number, now: number) {
    const attackerId = this.attackSensors.get(handle1) ?? this.attackSensors.get(handle2)
    const targetId = this.playerColliders.get(handle1) ?? this.playerColliders.get(handle2)
    if (!attackerId || !targetId || attackerId === targetId) return

    const attacker = this.players.get(attackerId)
    const target = this.players.get(targetId)
    if (
      !attacker ||
      !target ||
      !attacker.body.isEnabled() ||
      !target.body.isEnabled() ||
      now >= attacker.attackUntil ||
      attacker.hitTargets.has(targetId)
    ) {
      return
    }

    attacker.hitTargets.add(targetId)
    const attackerPosition = attacker.body.translation()
    const targetPosition = target.body.translation()
    let dx = targetPosition.x - attackerPosition.x
    let dz = targetPosition.z - attackerPosition.z
    let distance = Math.hypot(dx, dz)
    if (distance < 0.01) {
      dx = Math.sin(attacker.yaw)
      dz = Math.cos(attacker.yaw)
      distance = 1
    }

    const attackerVelocity = attacker.body.linvel()
    const attackSpeed = Math.min(8, Math.hypot(attackerVelocity.x, attackerVelocity.z))
    const strength = 12 + attackSpeed * 1.25
    target.body.applyImpulse(
      {
        x: (dx / distance) * strength,
        y: 1.4 + attackSpeed * 0.12,
        z: (dz / distance) * strength,
      },
      true,
    )
  }

  private createArena() {
    const floor = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.275, 0),
    )
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.275, ARENA_RADIUS).setFriction(1),
      floor,
    )

    const wallCount = 24
    const wallRadius = ARENA_RADIUS - 0.15
    for (let index = 0; index < wallCount; index += 1) {
      const angle = (index / wallCount) * Math.PI * 2
      const wall = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(Math.sin(angle) * wallRadius, 0.55, Math.cos(angle) * wallRadius)
          .setRotation({
            x: 0,
            y: Math.sin(angle / 2),
            z: 0,
            w: Math.cos(angle / 2),
          }),
      )
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.55, 0.65, 0.3), wall)
    }
  }

  private createBall() {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, 1.15, 0)
        .setLinearDamping(0.65)
        .setAngularDamping(0.4)
        .setCcdEnabled(true),
    )
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.95).setRestitution(0.68).setFriction(0.75),
      body,
    )
    return body
  }
}
