import {
  CuboidCollider,
  CylinderCollider,
  RigidBody,
} from '@react-three/rapier'

const ARENA_RADIUS = 12

function CylinderFloor() {
  return (
    <>
      <CylinderCollider args={[0.275, ARENA_RADIUS]} position={[0, -0.275, 0]} />
      <mesh position={[0, -0.28, 0]} receiveShadow>
        <cylinderGeometry args={[ARENA_RADIUS, ARENA_RADIUS, 0.55, 64]} />
        <meshStandardMaterial color="#536b4c" roughness={0.95} />
      </mesh>
    </>
  )
}

export default function Arena() {
  const wallCount = 24

  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.55, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#182b31" roughness={1} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CylinderFloor />
      </RigidBody>

      {Array.from({ length: wallCount }, (_, index) => {
        const angle = (index / wallCount) * Math.PI * 2
        const radius = ARENA_RADIUS - 0.15
        const color = index % 2 === 0 ? '#e5a84c' : '#dc7749'
        return (
          <RigidBody
            key={index}
            type="fixed"
            colliders={false}
            position={[Math.sin(angle) * radius, 0.55, Math.cos(angle) * radius]}
            rotation={[0, angle, 0]}
          >
            <CuboidCollider args={[1.55, 0.65, 0.3]} />
            <mesh castShadow receiveShadow>
              <boxGeometry args={[3.1, 1.3, 0.6]} />
              <meshStandardMaterial color={color} roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.48, 0]}>
              <boxGeometry args={[2.8, 0.16, 0.65]} />
              <meshStandardMaterial color="#ffe0a0" roughness={0.4} />
            </mesh>
          </RigidBody>
        )
      })}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <circleGeometry args={[ARENA_RADIUS - 0.52, 64]} />
        <meshStandardMaterial color="#8ac65a" roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} receiveShadow>
        <ringGeometry args={[7.65, 7.82, 64]} />
        <meshStandardMaterial color="#c6df7a" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.027, 0]} receiveShadow>
        <ringGeometry args={[3.7, 3.82, 64]} />
        <meshStandardMaterial color="#c6df7a" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.029, 0]} receiveShadow>
        <circleGeometry args={[0.14, 32]} />
        <meshStandardMaterial color="#f3e5b6" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ARENA_RADIUS - 0.35, 0.09, 8, 96]} />
        <meshStandardMaterial color="#ffe0a0" roughness={0.48} />
      </mesh>
    </>
  )
}
