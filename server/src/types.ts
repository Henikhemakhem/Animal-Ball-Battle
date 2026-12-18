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

export type GameSnapshot = {
  phase: 'lobby' | 'playing' | 'finished'
  hostSessionId: string | null
  players: PlayerSnapshot[]
  ball: {
    x: number
    y: number
    z: number
    qx: number
    qy: number
    qz: number
    qw: number
  }
  winnerSessionId: string | null
  winnerName: string | null
  winnerAnimal: AnimalId | null
}
