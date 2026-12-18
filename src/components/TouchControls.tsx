import { useRef, useState } from 'react'
import './TouchControls.css'

type TouchControlsProps = {
  disabled: boolean
  onMove: (x: number, z: number) => void
  onTurn: (direction: number) => void
  onJump: () => void
  onAttack: () => void
}

export default function TouchControls({
  disabled,
  onMove,
  onTurn,
  onJump,
  onAttack,
}: TouchControlsProps) {
  const movementPointerId = useRef<number | null>(null)
  const rotationPointerId = useRef<number | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const [rotationKnob, setRotationKnob] = useState(0)

  const updateMovement = (event: React.PointerEvent<HTMLDivElement>) => {
    if (movementPointerId.current !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const radius = bounds.width * 0.34
    const dx = event.clientX - (bounds.left + bounds.width / 2)
    const dy = event.clientY - (bounds.top + bounds.height / 2)
    const distance = Math.hypot(dx, dy)
    const scale = distance > radius ? radius / distance : 1
    const x = (dx * scale) / radius
    const y = (dy * scale) / radius
    setKnob({ x: dx * scale, y: dy * scale })
    onMove(x, -y)
  }

  const releaseMovement = (event: React.PointerEvent<HTMLDivElement>) => {
    if (movementPointerId.current !== event.pointerId) return
    movementPointerId.current = null
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  const updateRotation = (event: React.PointerEvent<HTMLDivElement>) => {
    if (rotationPointerId.current !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const radius = bounds.width * 0.34
    const dx = event.clientX - (bounds.left + bounds.width / 2)
    const turn = Math.max(-1, Math.min(1, dx / radius))
    setRotationKnob(turn * radius)
    onTurn(turn)
  }

  const releaseRotation = (event: React.PointerEvent<HTMLDivElement>) => {
    if (rotationPointerId.current !== event.pointerId) return
    rotationPointerId.current = null
    setRotationKnob(0)
    onTurn(0)
  }

  return (
    <div className={`mobile-game-controls${disabled ? ' is-disabled' : ''}`} aria-label="Commandes de jeu">
      <div
        className="virtual-joystick"
        role="group"
        aria-label="Joystick de déplacement"
        onPointerDown={(event) => {
          if (disabled) return
          movementPointerId.current = event.pointerId
          event.currentTarget.setPointerCapture(event.pointerId)
          updateMovement(event)
        }}
        onPointerMove={updateMovement}
        onPointerUp={releaseMovement}
        onPointerCancel={releaseMovement}
        onLostPointerCapture={releaseMovement}
      >
        <span
          className="joystick-knob"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>
      <div className="mobile-right-controls">
        <div className="rotation-control">
          <span className="rotation-label">TOURNER</span>
          <div
            className="rotation-pad"
            role="group"
            aria-label="Joystick de rotation"
            onPointerDown={(event) => {
              if (disabled) return
              rotationPointerId.current = event.pointerId
              event.currentTarget.setPointerCapture(event.pointerId)
              updateRotation(event)
            }}
            onPointerMove={updateRotation}
            onPointerUp={releaseRotation}
            onPointerCancel={releaseRotation}
            onLostPointerCapture={releaseRotation}
          >
            <span className="rotation-arrow rotation-arrow-left">↶</span>
            <span className="rotation-arrow rotation-arrow-right">↷</span>
            <span
              className="rotation-knob"
              style={{ transform: `translateX(${rotationKnob}px)` }}
            />
          </div>
          <div className="rotation-directions"><span>GAUCHE</span><span>DROITE</span></div>
        </div>
        <div className="mobile-action-buttons">
          <button type="button" className="mobile-jump" disabled={disabled} onClick={onJump}>
            SAUT
          </button>
          <button type="button" className="mobile-attack" disabled={disabled} onClick={onAttack}>
            ATTAQUER
          </button>
        </div>
      </div>
    </div>
  )
}
