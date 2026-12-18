export type AnimalId = 'panda' | 'rabbit' | 'fox' | 'dog' | 'cat'

export type PlayerSnapshot = {
  sessionId: string
  name: string
  animal: AnimalId
  x: number
  y: number
  z: number
  yaw: number
  eliminated: boolean
  connected: boolean
}

export type BallSnapshot = {
  x: number
  y: number
  z: number
  qx: number
  qy: number
  qz: number
  qw: number
}

export type GameSnapshot = {
  phase: 'lobby' | 'playing' | 'finished'
  hostSessionId: string | null
  players: PlayerSnapshot[]
  ball: BallSnapshot
  winnerSessionId: string | null
  winnerName: string | null
  winnerAnimal: AnimalId | null
}

export type PlayerInput = {
  x: number
  z: number
  turn: number
  relativeToFacing: boolean
  sprint: boolean
  jump: boolean
}
