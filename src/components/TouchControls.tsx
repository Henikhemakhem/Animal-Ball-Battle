import { useEffect, useRef, useState } from 'react'
import './TouchControls.css'

type TouchControlsProps = {
  disabled: boolean
  onMove: (steer: number, throttle: number) => void
  onJump: () => void
  onBoost: (active: boolean) => void
}

const DEAD_ZONE = 0.12

export default function TouchControls({
  disabled,
  onMove,
  onJump,
  onBoost,
}: TouchControlsProps) {
  const pointerId = useRef<number | null>(null)
  const boostPointerId = useRef<number | null>(null)
  const callbacks = useRef({ onMove, onBoost })
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  useEffect(() => {
    callbacks.current = { onMove, onBoost }
  }, [onBoost, onMove])

  useEffect(() => {
    if (!disabled) return
    pointerId.current = null
    boostPointerId.current = null
    callbacks.current.onMove(0, 0)
    callbacks.current.onBoost(false)
  }, [disabled])

  const updateJoystick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const radius = Math.min(bounds.width, bounds.height) * 0.34
    const dx = event.clientX - (bounds.left + bounds.width / 2)
    const dy = event.clientY - (bounds.top + bounds.height / 2)
    const distance = Math.hypot(dx, dy)
    const scale = distance > radius ? radius / distance : 1
    const limitedX = dx * scale
    const limitedY = dy * scale
    const rawMagnitude = Math.min(1, distance / radius)
    const magnitude = rawMagnitude <= DEAD_ZONE
      ? 0
      : (rawMagnitude - DEAD_ZONE) / (1 - DEAD_ZONE)
    const directionX = distance > 0 ? dx / distance : 0
    const directionY = distance > 0 ? dy / distance : 0
    setKnob({ x: limitedX, y: limitedY })
    onMove(directionX * magnitude, -directionY * magnitude)
  }

  const releaseJoystick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== event.pointerId) return
    pointerId.current = null
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  return (
    <div className={`mobile-game-controls${disabled ? ' is-disabled' : ''}`} aria-label="Commandes de course">
      <div
        className="virtual-joystick"
        role="group"
        aria-label="Joystick de conduite"
        onPointerDown={(event) => {
          if (disabled || pointerId.current !== null) return
          event.preventDefault()
          pointerId.current = event.pointerId
          event.currentTarget.setPointerCapture(event.pointerId)
          updateJoystick(event)
        }}
        onPointerMove={updateJoystick}
        onPointerUp={releaseJoystick}
        onPointerCancel={releaseJoystick}
        onLostPointerCapture={releaseJoystick}
      >
        <span className="joystick-label joystick-label-forward">AVANCER</span>
        <span className="joystick-label joystick-label-back">RECULER</span>
        <span
          className="joystick-knob"
          style={{
            transform: `translate(${disabled ? 0 : knob.x}px, ${disabled ? 0 : knob.y}px)`,
          }}
        />
      </div>
      <div className="mobile-action-buttons">
        <button
          type="button"
          className="mobile-jump"
          disabled={disabled}
          onPointerDown={(event) => {
            if (disabled) return
            event.preventDefault()
            onJump()
          }}
          onClick={(event) => {
            if (event.detail === 0 && !disabled) onJump()
          }}
        >
          SAUTER
        </button>
        <button
          type="button"
          className="mobile-boost"
          disabled={disabled}
          onPointerDown={(event) => {
            if (disabled || boostPointerId.current !== null) return
            event.preventDefault()
            boostPointerId.current = event.pointerId
            event.currentTarget.setPointerCapture(event.pointerId)
            onBoost(true)
          }}
          onPointerUp={(event) => {
            if (boostPointerId.current !== event.pointerId) return
            boostPointerId.current = null
            onBoost(false)
          }}
          onPointerCancel={(event) => {
            if (boostPointerId.current !== event.pointerId) return
            boostPointerId.current = null
            onBoost(false)
          }}
          onLostPointerCapture={(event) => {
            if (boostPointerId.current !== event.pointerId) return
            boostPointerId.current = null
            onBoost(false)
          }}
        >
          BOOST
        </button>
      </div>
    </div>
  )
}
