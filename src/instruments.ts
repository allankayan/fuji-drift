import type { Car, Input } from './driving.ts'

const speed = document.querySelector('#speed')!
const sweep = document.querySelector('#sweep')!
const needle = document.querySelector('#needle')!
const gear = document.querySelector('#gear')!
const leading = document.querySelector('#leading')!
const boost = document.querySelector('#boost-needle')!
const nitro = document.querySelector('#nitro')!

// The tachometer spans 0–8500 RPM across 272 degrees.
const angle = (rpm: number) => .032 * rpm - 136
const ticks = document.querySelector('#ticks')!
for (let rpm = 0; rpm <= 8500; rpm += 250) {
  const major = rpm % 1000 === 0
  const degrees = angle(rpm)
  const tick = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  tick.setAttribute('transform', `rotate(${degrees})`)
  tick.setAttribute('d', 'M0 -112v' + (major ? 12 : rpm % 500 ? 4 : 7))
  tick.setAttribute('stroke-width', major ? '2' : '1')
  ticks.append(tick)
  if (major) {
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text')
    label.setAttribute('transform', `rotate(${degrees}) translate(0 -87) rotate(${-degrees})`)
    label.textContent = String(rpm / 1000)
    ticks.append(label)
  }
}

export function readout(element: Element, value: string) {
  if (element.textContent !== value) element.textContent = value
}

export function updateInstruments(car: Car, brake: Input['brake']) {
  const kmh = String(Math.round(Math.hypot(car.forward, car.sideways) * 3.6))
  readout(leading, '00'.slice(kmh.length - 1))
  readout(speed, kmh)
  sweep.setAttribute('stroke-dasharray', car.rpm + ' 8500')
  needle.setAttribute('transform', `rotate(${angle(car.rpm)})`)
  boost.setAttribute('transform', `rotate(${75 * car.boost - 37.5})`)
  readout(gear, car.gear ? String(car.gear) : 'R')

  // Only a fresh press with the foot brake released can fire another burst.
  const available = !car.cooldownTicks && !car.nitroHeld && !brake && car.forward >= 0
  if (nitro.classList.contains('available') !== available) {
    nitro.classList.toggle('available', available)
    nitro.setAttribute('aria-label', available ? 'Nitro available' : 'Nitro unavailable')
  }
}
