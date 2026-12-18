import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export default function Panda() {
  const bodyBob = useRef<THREE.Group>(null)
  const leftPaw = useRef<THREE.Group>(null)
  const rightPaw = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    if (bodyBob.current) bodyBob.current.position.y = Math.sin(time * 8) * 0.035
    if (leftPaw.current) leftPaw.current.rotation.x = Math.sin(time * 8) * 0.24
    if (rightPaw.current) rightPaw.current.rotation.x = -Math.sin(time * 8) * 0.24
  })

  return (
    <group ref={bodyBob}>
      <mesh position={[0, 0.64, 0]} castShadow>
        <sphereGeometry args={[0.56, 24, 20]} />
        <meshStandardMaterial color="#f4eee0" roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.37, -0.08]} castShadow>
        <sphereGeometry args={[0.56, 28, 24]} />
        <meshStandardMaterial color="#f8f3e7" roughness={0.72} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.4, 1.77, -0.1]} rotation={[0, 0, side * -0.16]}>
          <mesh castShadow>
            <sphereGeometry args={[0.2, 18, 16]} />
            <meshStandardMaterial color="#232a31" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0.105]}>
            <sphereGeometry args={[0.105, 16, 12]} />
            <meshStandardMaterial color="#e98b89" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.24, 1.36, 0.4]} rotation={[0.1, 0, side * -0.12]}>
          <mesh castShadow>
            <sphereGeometry args={[0.19, 18, 16]} />
            <meshStandardMaterial color="#293039" roughness={0.72} />
          </mesh>
          <mesh position={[0, 0, 0.145]}>
            <sphereGeometry args={[0.105, 16, 14]} />
            <meshStandardMaterial color="#fffdf7" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.23]}>
            <sphereGeometry args={[0.052, 14, 12]} />
            <meshStandardMaterial color="#20252c" roughness={0.35} />
          </mesh>
          <mesh position={[0.03, 0.03, 0.273]}>
            <sphereGeometry args={[0.016, 10, 8]} />
            <meshBasicMaterial color="white" />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 1.12, 0.43]} castShadow>
        <sphereGeometry args={[0.22, 18, 14]} />
        <meshStandardMaterial color="#fffdf7" roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.2, 0.625]} castShadow>
        <sphereGeometry args={[0.075, 14, 12]} />
        <meshStandardMaterial color="#34343a" roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.035, 0.61]}>
        <sphereGeometry args={[0.09, 14, 12]} />
        <meshStandardMaterial color="#ee9990" roughness={0.55} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side} ref={side < 0 ? leftPaw : rightPaw} position={[side * 0.54, 0.95, 0]}>
          <mesh position={[side * 0.08, -0.27, 0]} rotation={[0, 0, side * -0.22]} castShadow>
            <capsuleGeometry args={[0.18, 0.46, 5, 12]} />
            <meshStandardMaterial color="#262d35" roughness={0.8} />
          </mesh>
          <mesh position={[side * 0.08, -0.54, 0.045]} castShadow>
            <sphereGeometry args={[0.21, 16, 12]} />
            <meshStandardMaterial color="#262d35" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.32, 0.22, 0.02]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.18, 0.35, 5, 12]} />
            <meshStandardMaterial color="#262d35" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.22, 0.13]} castShadow>
            <sphereGeometry args={[0.22, 16, 12]} />
            <meshStandardMaterial color="#262d35" roughness={0.82} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
