import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Html, Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import RaceAnimal from './RaceAnimal'
import type { GameSnapshot, PlayerInput, PlayerSnapshot } from '../network/types'

const TRACK_END_Z = 180
const TRACK_HALF_WIDTH = 6.4
const GAPS: Array<[number, number]> = [[54, 60], [108, 114]]
const OBSTACLES = [
  { z: 15, lane: -3.2, kind: 'crate' },
  { z: 22, lane: 2.8, kind: 'mud' },
  { z: 28, lane: -3, kind: 'barrel' },
  { z: 34, lane: 0, kind: 'hammer' },
  { z: 46, lane: -3.2, kind: 'ramp' },
  { z: 65, lane: 3.1, kind: 'crate' },
  { z: 73, lane: -2.8, kind: 'mud' },
  { z: 78, lane: 3, kind: 'rock' },
  { z: 87, lane: 0, kind: 'hammer' },
  { z: 96, lane: -3.1, kind: 'barrier' },
  { z: 102, lane: 3.1, kind: 'ramp' },
  { z: 121, lane: -3.1, kind: 'crate' },
  { z: 128, lane: 3, kind: 'barrel' },
  { z: 132, lane: 0, kind: 'hammer' },
  { z: 148, lane: -2.8, kind: 'mud' },
  { z: 160, lane: 3.1, kind: 'ramp' },
]

type MultiplayerSceneProps = {
  snapshot: GameSnapshot
  localSessionId: string
  touchInput: { x: number; z: number }
  touchBoost: boolean
  sensitivity: number
  invertSteering: boolean
  sendInput: (input: PlayerInput) => void
  sendJump: () => void
}

function trackCenter(z: number) {
  return 5.2 * Math.sin(z / 17) + 1.8 * Math.sin(z / 7.5)
}

function trackAngle(z: number) {
  const slope = (5.2 / 17) * Math.cos(z / 17) + (1.8 / 7.5) * Math.cos(z / 7.5)
  return Math.atan(slope)
}

function inGap(start: number, end: number) {
  return GAPS.some(([gapStart, gapEnd]) => start < gapEnd && end > gapStart)
}

function TrackTile({ z }: { z: number }) {
  const x = trackCenter(z)
  const angle = trackAngle(z)
  return (
    <group position={[x, 0, z]} rotation={[0, angle, 0]}>
      <mesh position={[0, -0.12, 0]} receiveShadow>
        <boxGeometry args={[TRACK_HALF_WIDTH * 2, 0.3, 6.25]} />
        <meshStandardMaterial color="#d5aa62" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (TRACK_HALF_WIDTH - 0.2), 0.05, 0]} receiveShadow>
          <boxGeometry args={[0.22, 0.12, 6.1]} />
          <meshStandardMaterial color="#79d6c1" roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 0.045, 0]}>
        <boxGeometry args={[0.12, 0.025, 2.2]} />
        <meshStandardMaterial color="#f4e4b7" roughness={0.7} />
      </mesh>
    </group>
  )
}

function HammerObstacle({
  z,
  lane,
  raceTimeMs,
  racing,
}: {
  z: number
  lane: number
  raceTimeMs: number
  racing: boolean
}) {
  const hammer = useRef<THREE.Group>(null)
  const clock = useRef({ raceTimeMs: 0, receivedAt: 0, racing: false })

  useEffect(() => {
    clock.current = { raceTimeMs, receivedAt: performance.now(), racing }
  }, [raceTimeMs, racing])

  useFrame(() => {
    if (!hammer.current) return
    const elapsed = clock.current.racing
      ? clock.current.raceTimeMs + performance.now() - clock.current.receivedAt
      : 0
    hammer.current.rotation.y = elapsed * 0.0014
  })

  return (
    <group position={[trackCenter(z) + lane, 1.05, z]} rotation={[0, trackAngle(z), 0]}>
      <mesh position={[0, -0.5, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.25, 1.1, 12]} />
        <meshStandardMaterial color="#405867" metalness={0.4} roughness={0.4} />
      </mesh>
      <group ref={hammer}>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[7.6, 0.28, 0.9]} />
          <meshStandardMaterial color="#627987" metalness={0.72} roughness={0.32} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 3.1, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.9, 0.86, 0.78]} />
              <meshStandardMaterial color="#ed7751" metalness={0.2} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0, 0.41]}>
              <boxGeometry args={[0.57, 0.12, 0.05]} />
              <meshStandardMaterial color="#ffe7a7" metalness={0.25} />
            </mesh>
            <mesh position={[0, 0, -0.41]}>
              <boxGeometry args={[0.57, 0.12, 0.05]} />
              <meshStandardMaterial color="#ffe7a7" metalness={0.25} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

function WoodCrate({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, trackAngle(z), 0]}>
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 1.4, 1.3]} />
        <meshStandardMaterial color="#98623a" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0.72, side * 0.67]}>
          {[-1, 1].map((beam) => (
            <mesh key={beam} rotation={[0, 0, beam * 0.62]} castShadow>
              <boxGeometry args={[0.13, 1.65, 0.08]} />
              <meshStandardMaterial color="#d19a5e" roughness={0.86} />
            </mesh>
          ))}
          {[-1, 1].map((bolt) => (
            <mesh key={bolt} position={[bolt * 0.72, 0.54, side * 0.055]}>
              <sphereGeometry args={[0.045, 8, 8]} />
              <meshStandardMaterial color="#56616a" metalness={0.7} roughness={0.35} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

function Barrel({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, trackAngle(z), 0]}>
      <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.52, 0.58, 1.4, 16]} />
        <meshStandardMaterial color="#9d6337" roughness={0.84} />
      </mesh>
      {[0.25, 1.13].map((y) => (
        <mesh key={y} position={[0, y, 0]} castShadow>
          <cylinderGeometry args={[0.59, 0.59, 0.09, 16]} />
          <meshStandardMaterial color="#586974" metalness={0.7} roughness={0.38} />
        </mesh>
      ))}
      <mesh position={[0, 1.41, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.04, 16]} />
        <meshStandardMaterial color="#c28b56" roughness={0.9} />
      </mesh>
    </group>
  )
}

function Rock({ x, z }: { x: number; z: number }) {
  return (
    <mesh position={[x, 0.54, z]} rotation={[0.18, 0.3, -0.12]} castShadow receiveShadow>
      <icosahedronGeometry args={[0.82, 1]} />
      <meshStandardMaterial color="#777a73" roughness={0.98} flatShading />
    </mesh>
  )
}

function MetalBarrier({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, trackAngle(z), 0]}>
      {[-1.35, 1.35].map((post) => (
        <mesh key={post} position={[post, 0.58, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.13, 1.16, 10]} />
          <meshStandardMaterial color="#415761" metalness={0.72} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[3.4, 0.22, 0.22]} />
        <meshStandardMaterial color="#dc684f" metalness={0.16} roughness={0.55} />
      </mesh>
      {[-0.9, 0, 0.9].map((stripe) => (
        <mesh key={stripe} position={[stripe, 0.72, 0.12]} rotation={[0, 0, 0.45]}>
          <boxGeometry args={[0.14, 0.3, 0.035]} />
          <meshStandardMaterial color="#f4e3b2" roughness={0.55} />
        </mesh>
      ))}
    </group>
  )
}

function RaceTrack({ snapshot }: { snapshot: GameSnapshot }) {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.52, TRACK_END_Z / 2]} receiveShadow>
        <planeGeometry args={[100, TRACK_END_Z + 50]} />
        <meshStandardMaterial color="#518c58" roughness={1} />
      </mesh>
      {Array.from({ length: TRACK_END_Z / 6 + 1 }, (_, index) => {
        const start = (index - 1) * 6
        const end = start + 6
        if (inGap(start, end)) return null
        return <TrackTile key={start} z={start + 3} />
      })}
      <group position={[trackCenter(0), 0.08, 0]} rotation={[0, trackAngle(0), 0]}>
        {Array.from({ length: 14 }, (_, index) => (
          <mesh key={index} position={[-6 + index, 0, 0]}>
            <boxGeometry args={[1, 0.08, 0.65]} />
            <meshStandardMaterial color={index % 2 ? '#f5f0df' : '#e35f51'} />
          </mesh>
        ))}
        <Html position={[0, 0.25, 0.65]} center distanceFactor={14} transform>
          <span className="track-line-label">DÉPART</span>
        </Html>
      </group>
      <group position={[trackCenter(TRACK_END_Z), 0.08, TRACK_END_Z]} rotation={[0, trackAngle(TRACK_END_Z), 0]}>
        {Array.from({ length: 14 }, (_, index) => (
          <mesh key={index} position={[-6 + index, 0, 0]}>
            <boxGeometry args={[1, 0.08, 0.65]} />
            <meshStandardMaterial color={index % 2 ? '#f5f0df' : '#e35f51'} />
          </mesh>
        ))}
        <Html position={[0, 0.25, 0.65]} center distanceFactor={14} transform>
          <span className="track-line-label">ARRIVÉE</span>
        </Html>
      </group>
      {OBSTACLES.map((obstacle, index) => {
        const x = trackCenter(obstacle.z) + obstacle.lane
        if (obstacle.kind === 'hammer') {
          return (
            <HammerObstacle
              key={index}
              z={obstacle.z}
              lane={obstacle.lane}
              raceTimeMs={snapshot.raceTimeMs}
              racing={snapshot.phase === 'racing'}
            />
          )
        }
        if (obstacle.kind === 'crate') {
          return <WoodCrate key={index} x={x} z={obstacle.z} />
        }
        if (obstacle.kind === 'barrel') {
          return <Barrel key={index} x={x} z={obstacle.z} />
        }
        if (obstacle.kind === 'rock') {
          return <Rock key={index} x={x} z={obstacle.z} />
        }
        if (obstacle.kind === 'barrier') {
          return <MetalBarrier key={index} x={x} z={obstacle.z} />
        }
        if (obstacle.kind === 'mud') {
          return (
            <mesh key={index} position={[x, 0.055, obstacle.z]} rotation={[0, trackAngle(obstacle.z), 0]}>
              <boxGeometry args={[5, 0.04, 3.6]} />
              <meshStandardMaterial color="#79583b" roughness={0.95} />
            </mesh>
          )
        }
        if (obstacle.kind === 'ramp') {
          return (
            <mesh key={index} position={[x, 0.35, obstacle.z]} rotation={[-0.22, trackAngle(obstacle.z), 0]} castShadow>
              <boxGeometry args={[4.2, 0.7, 2.8]} />
              <meshStandardMaterial color="#f0bd56" roughness={0.62} />
            </mesh>
          )
        }
        return (
          <mesh key={index} position={[x, 0.72, obstacle.z]} rotation={[0, trackAngle(obstacle.z), 0]} castShadow>
            <boxGeometry args={[1.8, 1.4, 1.3]} />
            <meshStandardMaterial color="#db684f" roughness={0.58} />
          </mesh>
        )
      })}
    </>
  )
}

type TransformSample = {
  receivedAt: number
  x: number
  y: number
  z: number
  yaw: number
}

function NetworkRacer({
  player,
  running,
  local,
}: {
  player: PlayerSnapshot
  running: boolean
  local: boolean
}) {
  const model = useRef<THREE.Group>(null)
  const samples = useRef<TransformSample[]>([])

  useEffect(() => {
    const history = samples.current
    const next = {
      receivedAt: performance.now(),
      x: player.x,
      y: player.y - 0.82,
      z: player.z,
      yaw: player.yaw,
    }
    if (history.length === 0) {
      history.push(next)
      return
    }
    const previous = history[history.length - 1]
    const dx = next.x - previous.x
    const dy = next.y - previous.y
    const dz = next.z - previous.z
    const yawDelta = Math.atan2(
      Math.sin(next.yaw - previous.yaw),
      Math.cos(next.yaw - previous.yaw),
    )
    if (Math.hypot(dx, dz) < 0.015 && Math.abs(dy) < 0.025 && Math.abs(yawDelta) < 0.01) return

    history.push(next)
    if (history.length > 12) history.splice(0, history.length - 12)
  }, [player.x, player.y, player.z, player.yaw])

  useFrame(() => {
    if (!model.current) return
    const history = samples.current
    if (history.length === 0) return
    const renderAt = performance.now() - (local ? 50 : 100)
    while (history.length > 2 && history[1].receivedAt <= renderAt) history.shift()

    const from = history[0]
    const to = history[1]
    let alpha = 0
    if (to && renderAt > from.receivedAt) {
      alpha = THREE.MathUtils.clamp(
        (renderAt - from.receivedAt) / (to.receivedAt - from.receivedAt),
        0,
        1,
      )
    }

    if (to) {
      model.current.position.set(
        THREE.MathUtils.lerp(from.x, to.x, alpha),
        THREE.MathUtils.lerp(from.y, to.y, alpha),
        THREE.MathUtils.lerp(from.z, to.z, alpha),
      )
      const yawDelta = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw))
      model.current.rotation.y = from.yaw + yawDelta * alpha
    } else {
      model.current.position.set(from.x, from.y, from.z)
      model.current.rotation.y = from.yaw
    }
  })

  return (
    <group ref={model}>
      <RaceAnimal
        animal={player.animal}
        speed={running ? player.speed : 0}
        jumping={player.y > 1.2}
        finished={player.finished}
      />
      <Html position={[0, 2.3, 0]} center distanceFactor={12} occlude={false}>
        <span className="racer-name-tag">{player.name}{player.rank ? ` · ${player.rank}e` : ''}</span>
      </Html>
    </group>
  )
}

function NetworkScene({
  snapshot,
  localSessionId,
  touchInput,
  touchBoost,
  sensitivity,
  invertSteering,
  sendInput,
  sendJump,
}: MultiplayerSceneProps) {
  const keys = useRef(new Set<string>())
  const lastSentAt = useRef(0)
  const lastSentInput = useRef<PlayerInput | null>(null)
  const smoothedInput = useRef({ steer: 0, throttle: 0 })
  const jumpRequested = useRef(false)
  const callbacks = useRef({ sendInput, sendJump })
  const { camera } = useThree()
  const localPlayer = snapshot.players.find((player) => player.sessionId === localSessionId)
  const activePlayer = localPlayer && !localPlayer.finished
    ? localPlayer
    : [...snapshot.players]
      .filter((player) => !player.finished)
      .sort((a, b) => b.progress - a.progress)[0]
      ?? localPlayer
      ?? snapshot.players[0]

  useEffect(() => {
    callbacks.current = { sendInput, sendJump }
  }, [sendInput, sendJump])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault()
      }
      if ((key === ' ' || key === 'arrowup') && !event.repeat) jumpRequested.current = true
      keys.current.add(key)
    }
    const onKeyUp = (event: KeyboardEvent) => keys.current.delete(event.key.toLowerCase())
    const onBlur = () => keys.current.clear()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  useFrame((state, delta) => {
    const now = state.clock.elapsedTime * 1000
    const canDrive = snapshot.phase === 'racing' && localPlayer && !localPlayer.finished
    const keySet = keys.current
    if (canDrive && now - lastSentAt.current >= 50) {
      const keyboardSteer = Number(keySet.has('d') || keySet.has('arrowright'))
        - Number(keySet.has('a') || keySet.has('arrowleft'))
      const keyboardThrottle = Number(keySet.has('w') || keySet.has('z') || keySet.has('arrowup'))
        - Number(keySet.has('s') || keySet.has('arrowdown'))
      const useTouch = Math.hypot(touchInput.x, touchInput.z) > 0.02
      const invert = invertSteering ? -1 : 1
      const targetSteer = THREE.MathUtils.clamp(
        (useTouch ? touchInput.x : keyboardSteer) * sensitivity * invert,
        -1,
        1,
      )
      const targetThrottle = useTouch ? touchInput.z : keyboardThrottle
      const smoothing = 1 - Math.exp(-14 * delta)
      smoothedInput.current.steer += (targetSteer - smoothedInput.current.steer) * smoothing
      smoothedInput.current.throttle += (targetThrottle - smoothedInput.current.throttle) * smoothing
      const neutralTarget = Math.abs(targetSteer) < 0.001
        && Math.abs(targetThrottle) < 0.001
        && !touchBoost
        && !keySet.has('shift')
      if (
        neutralTarget &&
        Math.abs(smoothedInput.current.steer) < 0.02 &&
        Math.abs(smoothedInput.current.throttle) < 0.02
      ) {
        smoothedInput.current = { steer: 0, throttle: 0 }
      }
      const input: PlayerInput = {
        steer: smoothedInput.current.steer,
        throttle: smoothedInput.current.throttle,
        jump: false,
        boost: touchBoost || keySet.has('shift'),
      }
      const previous = lastSentInput.current
      const changed = !previous
        || Math.abs(input.steer - previous.steer) > 0.015
        || Math.abs(input.throttle - previous.throttle) > 0.015
        || input.boost !== previous.boost
      const mustSendStop = input.steer === 0
        && input.throttle === 0
        && !input.boost
        && previous !== null
        && (previous.steer !== 0 || previous.throttle !== 0 || previous.boost)
      const stillDriving = Math.abs(input.steer) > 0.015
        || Math.abs(input.throttle) > 0.015
        || input.boost
      if (changed || mustSendStop || (stillDriving && now - lastSentAt.current >= 100)) {
        callbacks.current.sendInput(input)
        lastSentInput.current = input
        lastSentAt.current = now
      }
      if (jumpRequested.current) callbacks.current.sendJump()
      jumpRequested.current = false
    } else if (!canDrive) {
      jumpRequested.current = false
      keys.current.clear()
      smoothedInput.current = { steer: 0, throttle: 0 }
      lastSentInput.current = null
    }

    if (!activePlayer) return
    const behind = 8.5
    const cameraPosition = new THREE.Vector3(
      activePlayer.x - Math.sin(activePlayer.yaw) * behind,
      activePlayer.y + 6.1,
      activePlayer.z - Math.cos(activePlayer.yaw) * behind,
    )
    const cameraTarget = new THREE.Vector3(
      activePlayer.x,
      activePlayer.y + 1.1,
      activePlayer.z + Math.cos(activePlayer.yaw) * 5,
    )
    camera.position.lerp(cameraPosition, 1 - Math.exp(-3.8 * delta))
    camera.lookAt(cameraTarget)
  })

  return (
    <>
      <color attach="background" args={['#9bd8e6']} />
      <fog attach="fog" args={['#9bd8e6', 45, 170]} />
      <hemisphereLight args={['#f5f3df', '#3c7047', 1.6]} />
      <directionalLight
        position={[-12, 22, 6]}
        intensity={2}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={25}
        shadow-camera-bottom={-12}
      />
      <Environment preset="sunset" />
      <Sparkles count={45} scale={[40, 10, TRACK_END_Z]} size={1.8} speed={0.2} color="#fff4c2" opacity={0.4} />
      <RaceTrack snapshot={snapshot} />
      {snapshot.players.map((player) => (
        <NetworkRacer
          key={player.sessionId}
          player={player}
          running={snapshot.phase === 'racing' && !player.finished && player.speed > 0.5}
          local={player.sessionId === localSessionId}
        />
      ))}
    </>
  )
}

export default function MultiplayerScene(props: MultiplayerSceneProps) {
  return (
    <Canvas
      className="game-canvas"
      shadows
      dpr={[1, 1.35]}
      camera={{ position: [0, 7, -9], fov: 48, near: 0.1, far: 240 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
    >
      <NetworkScene {...props} />
    </Canvas>
  )
}
