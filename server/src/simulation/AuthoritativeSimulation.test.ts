import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AuthoritativeSimulation,
  initializeRapier,
} from './AuthoritativeSimulation.js'

function trackAngle(z: number) {
  const slope = (5.2 / 17) * Math.cos(z / 17) + (1.8 / 7.5) * Math.cos(z / 7.5)
  return Math.atan(slope)
}

test('steering direction is signed and traffic does not move an idle racer', async () => {
  await initializeRapier()
  const simulation = new AuthoritativeSimulation()
  simulation.addPlayer('right', 0)
  simulation.addPlayer('idle', 1)
  simulation.addPlayer('left', 2)

  try {
    for (let frame = 0; frame < 20; frame++) {
      simulation.step(frame * 34)
    }

    const idleBefore = simulation.getPlayerTransform('idle')
    assert.ok(idleBefore)

    for (let frame = 20; frame < 65; frame++) {
      const now = frame * 34
      simulation.setInput('right', { steer: 1, throttle: 0.7, jump: false, boost: false }, now)
      simulation.setInput('left', { steer: -1, throttle: 0.7, jump: false, boost: false }, now)
      simulation.step(now)
    }

    const right = simulation.getPlayerTransform('right')
    const left = simulation.getPlayerTransform('left')
    const idleAfter = simulation.getPlayerTransform('idle')
    assert.ok(right && left && idleAfter)
    assert.ok(right.yaw < trackAngle(right.z), 'positive steering must turn toward screen-right')
    assert.ok(left.yaw > trackAngle(left.z), 'negative steering must turn toward screen-left')
    assert.ok(
      Math.hypot(idleAfter.x - idleBefore.x, idleAfter.y - idleBefore.y, idleAfter.z - idleBefore.z) < 0.01,
      'a stationary racer must not be displaced by nearby racers',
    )

    simulation.jump('right')
    simulation.step(65 * 34)
    const jumping = simulation.getPlayerTransform('right')
    assert.ok(jumping && jumping.y > right.y + 0.1, 'jump input must be applied by the server simulation')
  } finally {
    simulation.dispose()
  }
})
