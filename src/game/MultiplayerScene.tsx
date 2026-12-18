import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Sparkles } from '@react-three/drei'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import Arena from './Arena'
import NetworkBall from './NetworkBall'
import Panda from './Panda'
import type { GameSnapshot, PlayerInput, PlayerSnapshot } from '../network/types'

type MultiplayerSceneProps = {
  snapshot: GameSnapshot
  localSessionId: string
  spectatorTargetId: string | null
  touchInput: { x: number; z: number }
  touchTurn: number
  sendInput: (input: PlayerInput) => void
  sendJump: () => void
  sendAttack: () => void
}

function NetworkPlayer({ player }: { player: PlayerSnapshot }) {
  const model = useRef<THREE.Group>(null)
  const targetPosition = useRef(new THREE.Vector3(player.x, player.y - 0.8, player.z))
  const targetYaw = useRef(player.yaw)

  useEffect(() => {
    targetPosition.current.set(player.x, player.y - 0.8, player.z)
    targetYaw.current = player.yaw
  }, [player.x, player.y, player.z, player.yaw])

  useFrame((_, delta) => {
    if (!model.current) return
    const alpha = 1 - Math.exp(-14 * delta)
    model.current.position.lerp(targetPosition.current, alpha)
    const yawDelta = Math.atan2(
      Math.sin(targetYaw.current - model.current.rotation.y),
      Math.cos(targetYaw.current - model.current.rotation.y),
    )
    model.current.rotation.y += yawDelta * alpha
  })

  return (
    <group ref={model} visible={!player.eliminated}>
      <Panda />
    </group>
  )
}

function NetworkScene({
  snapshot,
  localSessionId,
  spectatorTargetId,
  touchInput,
  touchTurn,
  sendInput,
  sendJump,
  sendAttack,
}: MultiplayerSceneProps) {
  const cameraYaw = useRef(0)
  const keys = useRef(new Set<string>())
  const lastSentAt = useRef(0)
  const jumpRequested = useRef(false)
  const lastPointer = useRef<{ x: number; y: number } | null>(null)
  const callbacks = useRef({ sendInput, sendJump, sendAttack })
  const { camera, gl } = useThree()

  useEffect(() => {
    callbacks.current = { sendInput, sendJump, sendAttack }
  }, [sendInput, sendJump, sendAttack])

  const localPlayer = snapshot.players.find((player) => player.sessionId === localSessionId)
  const activePlayer = localPlayer && !localPlayer.eliminated
    ? localPlayer
    : snapshot.players.find((player) => player.sessionId === spectatorTargetId && !player.eliminated)
      ?? snapshot.players.find((player) => !player.eliminated)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault()
      }
      if (key === ' ' && !event.repeat) jumpRequested.current = true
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

  useEffect(() => {
    const element = gl.domElement
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      lastPointer.current = { x: event.clientX, y: event.clientY }
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!lastPointer.current || event.buttons === 0) return
      cameraYaw.current -= (event.clientX - lastPointer.current.x) * 0.004
      lastPointer.current = { x: event.clientX, y: event.clientY }
    }
    const onPointerUp = (event: PointerEvent) => {
      const origin = lastPointer.current
      if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 8) {
        callbacks.current.sendAttack()
      }
      lastPointer.current = null
    }
    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerup', onPointerUp)
    element.addEventListener('pointercancel', onPointerUp)
    return () => {
      element.removeEventListener('pointerdown', onPointerDown)
      element.removeEventListener('pointermove', onPointerMove)
      element.removeEventListener('pointerup', onPointerUp)
      element.removeEventListener('pointercancel', onPointerUp)
    }
  }, [gl])

  useFrame((state, delta) => {
    const now = state.clock.elapsedTime * 1000
    const alive = snapshot.phase === 'playing' && localPlayer && !localPlayer.eliminated
    const keySet = keys.current
    if (alive && now - lastSentAt.current >= 50) {
      const keyboardForward = Number(keySet.has('w') || keySet.has('z') || keySet.has('arrowup'))
        - Number(keySet.has('s') || keySet.has('arrowdown'))
      const keyboardRight = Number(keySet.has('d') || keySet.has('arrowright'))
        - Number(keySet.has('a') || keySet.has('q') || keySet.has('arrowleft'))
      const usingTouch = Math.hypot(touchInput.x, touchInput.z) > 0.02
        || Math.abs(touchTurn) > 0.02
      let x = usingTouch ? touchInput.x : keyboardRight
      let z = usingTouch ? touchInput.z : -keyboardForward
      const length = Math.hypot(x, z)
      if (length > 1) {
        x /= length
        z /= length
      }

      const yaw = cameraYaw.current
      const inputX = usingTouch ? x : x * Math.cos(yaw) + z * Math.sin(yaw)
      const inputZ = usingTouch ? z : -x * Math.sin(yaw) + z * Math.cos(yaw)
      callbacks.current.sendInput({
        x: inputX,
        z: inputZ,
        turn: usingTouch ? touchTurn : 0,
        relativeToFacing: usingTouch,
        sprint: !usingTouch && keySet.has('shift'),
        jump: false,
      })
      if (jumpRequested.current) callbacks.current.sendJump()
      jumpRequested.current = false
      lastSentAt.current = now
    } else if (!alive) {
      jumpRequested.current = false
      keys.current.clear()
    }

    if (!activePlayer) return
    const modelY = activePlayer.y - 0.8
    const cameraTarget = new THREE.Vector3(
      activePlayer.x - Math.sin(cameraYaw.current) * 3.8,
      modelY + 1.35,
      activePlayer.z - Math.cos(cameraYaw.current) * 3.8,
    )
    const cameraPosition = new THREE.Vector3(
      activePlayer.x + Math.sin(cameraYaw.current) * 8.5,
      modelY + 6.2,
      activePlayer.z + Math.cos(cameraYaw.current) * 8.5,
    )
    camera.position.lerp(cameraPosition, 1 - Math.exp(-4 * delta))
    camera.lookAt(cameraTarget)
  })

  return (
    <>
      <color attach="background" args={['#101b25']} />
      <fog attach="fog" args={['#101b25', 24, 48]} />
      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#fff1d2', '#426b5a', 1.5]} />
      <directionalLight
        position={[-8, 14, 9]}
        intensity={2.2}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.00015}
      />
      <Environment preset="sunset" />
      <Sparkles count={70} scale={[25, 8, 25]} size={2.1} speed={0.25} color="#f6d794" opacity={0.4} />
      <Physics gravity={[0, -9.81, 0]} timeStep="vary">
        <Arena />
      </Physics>
      <NetworkBall state={snapshot.ball} />
      {snapshot.players.map((player) => (
        <NetworkPlayer key={player.sessionId} player={player} />
      ))}
    </>
  )
}

export default function MultiplayerScene(props: MultiplayerSceneProps) {
  return (
    <Canvas
      className="game-canvas"
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 6, 12], fov: 42, near: 0.1, far: 100 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <NetworkScene {...props} />
    </Canvas>
  )
}
