import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderScale } from '../src/resolution.ts'

test('one frame stall cannot lower quality, sustained load can and still views recover immediately', () => {
  const scale = renderScale()
  assert.equal(scale(0.35, true), 1)
  for (let i = 0; i < 29; i++) assert.equal(scale(1 / 30, true), 1)
  for (let i = 0; i < 5; i++) scale(1 / 30, true)
  assert.equal(scale(1 / 30, true), 0.7)
  assert.equal(scale(1 / 30, false), 1)
  assert.equal(scale(1 / 30, true), 0.7)
})

function simulateLoad() {
  const scale = renderScale()
  return (fps: number, seconds: number) => {
    for (let i = 1; i < fps * seconds; i++) scale(1 / fps, true)
    return scale(1 / fps, true)
  }
}

test('recovery requires several seconds of spare capacity and steps up one level at a time', () => {
  const run = simulateLoad()
  assert.equal(run(32, 2), 0.7)
  assert.equal(run(64, 5), 0.7)
  assert.equal(run(64, 1), 0.85)
  assert.equal(run(64, 6), 1)
})

test('a failed resolution increase delays the next attempt under sustained load', () => {
  const run = simulateLoad()
  assert.equal(run(32, 1), 0.7)
  assert.equal(run(64, 6), 0.85)
  assert.equal(run(32, 1), 0.7)
  assert.equal(run(64, 11), 0.7)
  assert.equal(run(64, 1), 0.85)
})

test('a slow stationary view stays sharp and prepares a lower driving resolution', () => {
  const scale = renderScale()
  for (let i = 0; i < 30; i++) assert.equal(scale(1 / 30, false), 1)
  assert.equal(scale(1 / 30, true), 0.7)
})

test('sustained overload below 10 fps still adapts and recovers in steps', () => {
  const run = simulateLoad()
  assert.equal(run(8, 2), 0.7)
  assert.equal(run(8, 2), 0.6)
  // Allow the mixed window to finish before six fully smooth windows.
  assert.equal(run(64, 7), 0.7)
})
