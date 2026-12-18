import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BallCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'

type BallProps = {
  bodyRef: React.RefObject<RapierRigidBody | null>
}

export function BallAppearance() {
  return (
    <>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[0.95, 36, 28]} />
        <meshStandardMaterial color="#f1a94d" roughness={0.25} metalness={0.08} />
        <mesh>
          <sphereGeometry args={[0.88, 24, 20]} />
          <meshBasicMaterial color="#ffd68a" wireframe transparent opacity={0.14} />
        </mesh>
      </mesh>
      <mesh position={[0, 0, 0.94]} scale={[0.28, 0.28, 0.02]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#fff0bd" />
      </mesh>
    </>
  )
}

function BallBody({ bodyRef }: BallProps) {
  return (
    <RigidBody
      ref={bodyRef}
      position={[0, 1.15, 0]}
      colliders={false}
      restitution={0.68}
      friction={0.75}
      linearDamping={0.65}
      angularDamping={0.4}
      ccd
    >
      <BallCollider args={[0.95]} />
    </RigidBody>
  )
}

export default function Ball({ bodyRef }: BallProps) {
  const visual = useRef<THREE.Mesh>(null)

  useFrame(() => {
    const body = bodyRef.current
    if (!body || !visual.current) return
    const position = body.translation()
    const rotation = body.rotation()
    visual.current.position.set(position.x, position.y, position.z)
    visual.current.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
  })

  return (
    <>
      <BallBody bodyRef={bodyRef} />
      <group ref={visual} position={[0, 1.15, 0]}>
        <BallAppearance />
      </group>
    </>
  )
}
