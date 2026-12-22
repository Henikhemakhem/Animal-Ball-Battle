import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AnimalId } from '../network/types'

const COLORS: Record<AnimalId, { fur: string; accent: string; belly: string }> = {
  lion: { fur: '#e9a43e', accent: '#a94f2e', belly: '#ffe1a0' },
  cat: { fur: '#c7cbd0', accent: '#69727c', belly: '#f5f0e9' },
  dog: { fur: '#b67a49', accent: '#603d2d', belly: '#f0d7b6' },
  rabbit: { fur: '#f1eee8', accent: '#d78996', belly: '#fffaf3' },
  panda: { fur: '#f4eee0', accent: '#252a30', belly: '#fffdf7' },
  fox: { fur: '#e77d3e', accent: '#612f28', belly: '#fff0d9' },
  tiger: { fur: '#ef9d3e', accent: '#342b27', belly: '#fff0d9' },
  bear: { fur: '#8b5d43', accent: '#51372d', belly: '#d9b795' },
}

type RaceAnimalProps = {
  animal: AnimalId
  speed: number
  jumping: boolean
  finished: boolean
}

export default function RaceAnimal({ animal, speed, jumping, finished }: RaceAnimalProps) {
  const body = useRef<THREE.Group>(null)
  const leftLeg = useRef<THREE.Group>(null)
  const rightLeg = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const stridePhase = useRef(0)
  const colors = COLORS[animal]
  const earsAreLong = animal === 'rabbit'
  const hasPointedEars = animal === 'cat' || animal === 'fox' || animal === 'tiger'
  const hasMane = animal === 'lion'

  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime
    const moving = speed > 0.12 && !finished
    const strideStrength = moving ? Math.min(1, speed / 3) : 0
    if (moving) stridePhase.current += delta * (4 + Math.min(speed, 10) * 1.15)
    const stride = Math.sin(stridePhase.current) * 0.62 * strideStrength
    if (body.current) {
      const targetBob = jumping ? 0.1 : moving ? Math.abs(Math.sin(stridePhase.current)) * 0.07 * strideStrength : 0
      body.current.position.y = THREE.MathUtils.damp(body.current.position.y, targetBob, 12, delta)
      body.current.rotation.x = THREE.MathUtils.damp(body.current.rotation.x, jumping ? -0.12 : 0, 8, delta)
    }
    if (leftLeg.current) leftLeg.current.rotation.x = stride
    if (rightLeg.current) rightLeg.current.rotation.x = -stride
    if (leftArm.current) leftArm.current.rotation.x = finished
      ? -1.6 + Math.sin(time * 5) * 0.35
      : -stride * 0.8
    if (rightArm.current) rightArm.current.rotation.x = finished
      ? -1.6 - Math.sin(time * 5) * 0.35
      : stride * 0.8
  })

  return (
    <group ref={body}>
      <mesh position={[0, 0.72, 0]} castShadow>
        <capsuleGeometry args={[0.38, 0.48, 5, 12]} />
        <meshStandardMaterial color={colors.fur} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.68, 0.325]} castShadow>
        <sphereGeometry args={[0.27, 16, 12]} />
        <meshStandardMaterial color={colors.belly} roughness={0.8} />
      </mesh>

      {hasMane && (
        <mesh position={[0, 1.48, -0.02]} castShadow>
          <sphereGeometry args={[0.64, 20, 16]} />
          <meshStandardMaterial color={colors.accent} roughness={0.82} />
        </mesh>
      )}
      <mesh position={[0, 1.48, 0.12]} castShadow>
        <sphereGeometry args={[hasMane ? 0.47 : 0.49, 24, 20]} />
        <meshStandardMaterial color={colors.fur} roughness={0.74} />
      </mesh>

      {animal === 'panda' && [-1, 1].map((side) => (
        <mesh key={`patch-${side}`} position={[side * 0.2, 1.52, 0.535]} rotation={[0, 0, side * -0.25]}>
          <sphereGeometry args={[0.14, 14, 12]} />
          <meshStandardMaterial color={colors.accent} roughness={0.82} />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <group key={`ear-${side}`} position={[side * 0.32, 1.82, 0.08]} rotation={[0, 0, side * -0.13]}>
          <mesh castShadow>
            {earsAreLong
              ? <capsuleGeometry args={[0.115, 0.45, 5, 12]} />
              : hasPointedEars
                ? <coneGeometry args={[0.18, 0.36, 4]} />
                : <sphereGeometry args={[animal === 'lion' ? 0.18 : 0.15, 14, 12]} />}
            <meshStandardMaterial color={animal === 'panda' ? colors.accent : colors.fur} roughness={0.8} />
          </mesh>
          {(earsAreLong || hasPointedEars) && (
            <mesh position={[0, earsAreLong ? 0.04 : -0.045, 0.09]} rotation={[0, 0, Math.PI]}>
              <coneGeometry args={[earsAreLong ? 0.065 : 0.075, earsAreLong ? 0.3 : 0.19, 12]} />
              <meshStandardMaterial color={colors.accent} roughness={0.75} />
            </mesh>
          )}
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={`eye-${side}`} position={[side * 0.19, 1.52, 0.555]}>
          <mesh>
            <sphereGeometry args={[animal === 'panda' ? 0.075 : 0.06, 12, 10]} />
            <meshStandardMaterial color={animal === 'panda' ? '#fffdf7' : '#252a30'} />
          </mesh>
          {animal === 'panda' && (
            <mesh position={[0, 0, 0.055]}>
              <sphereGeometry args={[0.037, 10, 8]} />
              <meshStandardMaterial color="#252a30" />
            </mesh>
          )}
          {animal !== 'panda' && (
            <mesh position={[0, 0, 0.05]}>
              <sphereGeometry args={[0.025, 8, 8]} />
              <meshBasicMaterial color="#fffdf7" />
            </mesh>
          )}
        </group>
      ))}

      <mesh position={[0, 1.32, 0.61]}>
        <sphereGeometry args={[0.19, 14, 12]} />
        <meshStandardMaterial color={colors.belly} roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.39, 0.77]}>
        <sphereGeometry args={[0.055, 10, 8]} />
        <meshStandardMaterial color={animal === 'dog' ? '#292326' : colors.accent} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={`arm-${side}`} ref={side < 0 ? leftArm : rightArm} position={[side * 0.43, 0.98, 0]}>
          <mesh position={[side * 0.03, -0.22, 0]} rotation={[0, 0, side * -0.2]} castShadow>
            <capsuleGeometry args={[0.13, 0.31, 4, 10]} />
            <meshStandardMaterial color={colors.fur} roughness={0.82} />
          </mesh>
          <mesh position={[side * 0.05, -0.41, 0.04]} castShadow>
            <sphereGeometry args={[0.15, 12, 10]} />
            <meshStandardMaterial color={colors.accent} roughness={0.82} />
          </mesh>
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={`leg-${side}`} ref={side < 0 ? leftLeg : rightLeg} position={[side * 0.2, 0.36, 0]}>
          <mesh position={[0, -0.13, 0]} castShadow>
            <capsuleGeometry args={[0.14, 0.24, 4, 10]} />
            <meshStandardMaterial color={colors.accent} roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.25, 0.09]} castShadow>
            <sphereGeometry args={[0.16, 12, 10]} />
            <meshStandardMaterial color={colors.accent} roughness={0.82} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
