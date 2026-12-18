import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BallAppearance } from './Ball'
import type { BallSnapshot } from '../network/types'

export default function NetworkBall({ state }: { state: BallSnapshot }) {
  const visual = useRef<THREE.Group>(null)
  const targetPosition = useRef(new THREE.Vector3(state.x, state.y, state.z))
  const targetRotation = useRef(new THREE.Quaternion(state.qx, state.qy, state.qz, state.qw))

  useEffect(() => {
    targetPosition.current.set(state.x, state.y, state.z)
    targetRotation.current.set(state.qx, state.qy, state.qz, state.qw)
  }, [state])

  useFrame((_, delta) => {
    if (!visual.current) return
    const alpha = 1 - Math.exp(-14 * delta)
    visual.current.position.lerp(targetPosition.current, alpha)
    visual.current.quaternion.slerp(targetRotation.current, alpha)
  })

  return (
    <group ref={visual} position={[state.x, state.y, state.z]}>
      <BallAppearance />
    </group>
  )
}
