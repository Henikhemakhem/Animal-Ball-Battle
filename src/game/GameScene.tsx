import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Sparkles } from '@react-three/drei'
import {
  CapsuleCollider,
  Physics,
  RigidBody,
  type RapierRigidBody,
} from '@react-three/rapier'
import * as THREE from 'three'
import Arena from './Arena'
import Ball from './Ball'
import Panda from './Panda'

type Direction = 'forward' | 'back' | 'left' | 'right'

export type GameActions = {
  jump: () => void
  attack: () => void
  move: (direction: Direction) => void
}

type GameSceneProps = {
  actions: React.MutableRefObject<GameActions | null>
}

function Player({
  bodyRef,
  ballRef,
  cameraYaw,
  actionsRef,
}: {
  bodyRef: React.RefObject<RapierRigidBody | null>
  ballRef: React.RefObject<RapierRigidBody | null>
  cameraYaw: React.MutableRefObject<number>
  actionsRef: React.MutableRefObject<GameActions | null>
}) {
  const keys = useRef(new Set<string>())
  const tapDirection = useRef<[number, number]>([0, 0])
  const attackRequested = useRef(false)
  const { camera } = useThree()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault()
      }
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
    actionsRef.current = {
      jump: () => {
        const body = bodyRef.current
        if (body && body.translation().y < 0.2) {
          body.setLinvel({ ...body.linvel(), y: 7.3 }, true)
        }
      },
      attack: () => {
        attackRequested.current = true
      },
      move: (direction) => {
        const directions: Record<Direction, [number, number]> = {
          forward: [0, -1],
          back: [0, 1],
          left: [-1, 0],
          right: [1, 0],
        }
        tapDirection.current = directions[direction]
        window.setTimeout(() => {
          tapDirection.current = [0, 0]
        }, 170)
      },
    }
    return () => {
      actionsRef.current = null
    }
  }, [actionsRef, bodyRef])

  useFrame((_, delta) => {
    const body = bodyRef.current
    if (!body) return

    const keySet = keys.current
    const forward = Number(keySet.has('w') || keySet.has('z') || keySet.has('arrowup'))
      - Number(keySet.has('s') || keySet.has('arrowdown'))
    const right = Number(keySet.has('d') || keySet.has('arrowright'))
      - Number(keySet.has('a') || keySet.has('q') || keySet.has('arrowleft'))
    let inputX = right + tapDirection.current[0]
    let inputZ = -forward + tapDirection.current[1]
    const inputLength = Math.hypot(inputX, inputZ)
    if (inputLength > 1) {
      inputX /= inputLength
      inputZ /= inputLength
    }

    const yaw = cameraYaw.current
    const moveX = inputX * Math.cos(yaw) + inputZ * Math.sin(yaw)
    const moveZ = -inputX * Math.sin(yaw) + inputZ * Math.cos(yaw)
    const speed = keySet.has('shift') ? 9 : 6
    const velocity = body.linvel()
    body.setLinvel({
      x: moveX * speed,
      y: velocity.y,
      z: moveZ * speed,
    }, true)

    if (inputLength > 0.1) {
      const heading = Math.atan2(moveX, moveZ)
      body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), true)
      if (keySet.has(' ') && body.translation().y < 0.2) {
        body.setLinvel({ ...body.linvel(), y: 7.3 }, true)
        keySet.delete(' ')
      }
    } else if (keySet.has(' ') && body.translation().y < 0.2) {
      body.setLinvel({ ...body.linvel(), y: 7.3 }, true)
      keySet.delete(' ')
    }

    if (attackRequested.current) {
      attackRequested.current = false
      const ballBody = ballRef.current
      if (ballBody) {
        const ballPosition = ballBody.translation()
        const position = body.translation()
        const dx = ballPosition.x - position.x
        const dz = ballPosition.z - position.z
        const distance = Math.hypot(dx, dz)
        if (distance < 3.6 && distance > 0.01) {
          const impulseStrength = 15 + Math.max(0, 3.6 - distance) * 3
          ballBody.applyImpulse({
            x: (dx / distance) * impulseStrength,
            y: 2.4,
            z: (dz / distance) * impulseStrength,
          }, true)
        }
      }
    }

    const position = body.translation()
    const cameraOffset = new THREE.Vector3(
      Math.sin(yaw) * 8.5,
      6.2,
      Math.cos(yaw) * 8.5,
    )
    const cameraTarget = new THREE.Vector3(
      position.x - Math.sin(yaw) * 3.8,
      position.y + 0.65,
      position.z - Math.cos(yaw) * 3.8,
    )
    const cameraPosition = new THREE.Vector3(position.x, position.y + 0.7, position.z).add(cameraOffset)
    camera.position.lerp(cameraPosition, 1 - Math.exp(-4 * delta))
    camera.lookAt(cameraTarget)
  })

  return (
    <RigidBody
      ref={bodyRef}
      position={[0, 0.08, 4]}
      rotation={[0, Math.PI, 0]}
      colliders={false}
      linearDamping={0}
      angularDamping={5}
      enabledRotations={[false, true, false]}
      friction={0.8}
      restitution={0.05}
      ccd
    >
      <CapsuleCollider args={[0.42, 0.42]} position={[0, 0.72, 0]} />
      <Panda />
    </RigidBody>
  )
}

function Scene({ actions }: GameSceneProps) {
  const playerRef = useRef<RapierRigidBody>(null)
  const ballRef = useRef<RapierRigidBody>(null)
  const cameraYaw = useRef(0)
  const lastPointer = useRef<{ x: number; y: number } | null>(null)
  const { gl } = useThree()

  useEffect(() => {
    const element = gl.domElement
    const onPointerDown = (event: PointerEvent) => {
      lastPointer.current = { x: event.clientX, y: event.clientY }
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!lastPointer.current || event.buttons === 0) return
      const dx = event.clientX - lastPointer.current.x
      cameraYaw.current -= dx * 0.004
      lastPointer.current = { x: event.clientX, y: event.clientY }
    }
    const onPointerUp = (event: PointerEvent) => {
      const start = lastPointer.current
      if (start && event.button === 0 && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) {
        actions.current?.attack()
      }
      lastPointer.current = null
    }
    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerup', onPointerUp)
    return () => {
      element.removeEventListener('pointerdown', onPointerDown)
      element.removeEventListener('pointermove', onPointerMove)
      element.removeEventListener('pointerup', onPointerUp)
    }
  }, [actions, gl])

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
        <Ball bodyRef={ballRef} />
        <Player bodyRef={playerRef} ballRef={ballRef} cameraYaw={cameraYaw} actionsRef={actions} />
      </Physics>
    </>
  )
}

export default function GameScene({ actions }: GameSceneProps) {
  return (
    <Canvas
      className="game-canvas"
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 6, 12], fov: 42, near: 0.1, far: 100 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <Scene actions={actions} />
    </Canvas>
  )
}
