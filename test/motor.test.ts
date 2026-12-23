import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { spawn } from '../src/driving.ts'
import { voice } from '../src/sound.ts'

// Run the actual processor with the browser's audio clock and port stubbed out.
const source = readFileSync(new URL('../src/motor.js', import.meta.url), 'utf8')
function engine(sampleRate: number) {
  const clock = {
    sampleRate, currentTime: 0,
    AudioWorkletProcessor: class { port = {} },
    registerProcessor: (_: string, Processor: new () => unknown) => new Processor()
  }
  const motor = runInNewContext(source, clock)
  const car = { ...spawn(0), rpm: 6100, boost: 1, gas: 1 }
  function send(audible = true) {
    motor.port.onmessage({ data: { ...voice(car, 0), audible } })
  }
  function render(seconds: number) {
    const samples = Math.round(sampleRate * seconds)
    const channels = [new Float32Array(samples), new Float32Array(samples)]
    motor.process([], [channels])
    clock.currentTime += seconds
    assert.ok(channels.every(c => c.every(Number.isFinite)))
  }
  send()
  return { car, motor, send, render }
}

test('turbo flutter slows and fades on a single boosted lift across device sample rates', () => {
  for (const rate of [44100, 48000, 96000]) {
    const { car, motor, send, render } = engine(rate)
    car.gas = 0
    car.lift = 1
    send()
    render(.05)
    const first = motor.surge
    assert.ok(first > .7 && first < 1)
    send()
    assert.equal(motor.surge, first)
    const start = motor.flutterPhase
    render(.04)
    const early = (motor.flutterPhase - start + 1) % 1
    car.lift = 0
    send()
    render(.24)
    const later = motor.flutterPhase
    render(.04)
    assert.ok((motor.flutterPhase - later + 1) % 1 < early)
    assert.ok(motor.surge > 0 && motor.surge < first / 2)
    car.gas = 1
    send()
    render(.06)
    assert.equal(motor.surge, 0)
  }
})

test('shifting, partial lifts, low boost and replay resume do not start flutter', () => {
  const { car, motor, send } = engine(48000)
  car.gear++
  car.shiftTime = .14
  send()
  assert.equal(motor.surge, 0)
  car.shiftTime = 0
  car.lift = .3
  send()
  assert.equal(motor.surge, 0)
  car.boost = .2
  car.lift = 1
  send()
  assert.equal(motor.surge, 0)
  send(false)
  car.boost = 1
  send()
  assert.equal(motor.surge, 0)
})
