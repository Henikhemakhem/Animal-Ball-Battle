export type AnimalId =
  | 'lion'
  | 'cat'
  | 'dog'
  | 'rabbit'
  | 'panda'
  | 'fox'
  | 'tiger'
  | 'bear'

export type PlayerSnapshot = {
  sessionId: string
  name: string
  animal: AnimalId
  x: number
  y: number
  z: number
  yaw: number
  progress: number
  speed: number
  finished: boolean
  finishTimeMs: number | null
  rank: number | null
  connected: boolean
}

export type GameSnapshot = {
  phase: 'lobby' | 'countdown' | 'racing' | 'finished'
  countdown: number | null
  raceTimeMs: number
  trackLength: number
  hostSessionId: string | null
  players: PlayerSnapshot[]
}

export type PlayerInput = {
  steer: number
  throttle: number
  jump: boolean
  boost: boolean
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
