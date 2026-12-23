import { type Car, slip } from './driving.ts'
import { afterfire } from './powertrain.ts'
import type { WetContact } from './ruts.ts'
import { clamp, moisture, smooth, surface } from './map.ts'

// The audio thread interpolates between these small physics snapshots. The
// visual preview has no engine, and a paused replay should be silent.
export function voice(car: Car, shade: number, rate = 1, patches?: WetContact[]) {
  const speed = Math.hypot(car.forward, car.sideways)
  const rolling = smooth(speed, 0.8, 11)
  const gravel = surface(car.s) === 'Gravel'
  // Shallow mud muffles the gravel. A tire crossing standing water
  // produces a sharper burst of hiss, even on an otherwise dry line.
  let wet = 0, pool = 0
  if (patches?.length) {
    for (const patch of patches) {
      wet += patch.wet
      pool = Math.max(pool, patch.pool)
    }
    wet /= patches.length
  } else if (gravel) wet = smooth(moisture(car.x, car.z), .27, .94)
  // Rolling straight backwards has a travel angle of 180° but no tire scrub.
  const angle = Math.abs(slip(car))
  const slide = Math.max(car.lock, smooth(Math.min(angle, Math.PI - angle), 0.04, 0.36))
  return {
    rpm: Math.max(655, car.rpm * rate),
    load: (car.gear ? car.gas : 0.43) * (1 - 0.84 * smooth(car.shiftTime, 0, 0.082)),
    shift: car.gear,
    boost: car.boost,
    nitro: Number(car.nitroTicks > 0),
    lift: car.boost * car.lift,
    // The first audible frame may catch only the start of the flame's rise.
    afterfire: afterfire(car) > 0 ? car.afterfireStrength : 0,
    speed: clamp(speed / 46, 0, 1.3),
    skid: rolling * slide * (gravel ? 0.32 : 1),
    woods: shade,
    impact: clamp(car.impact * 0.14, 0, 1.4),
    gravel: gravel ? rolling * (1 - 0.64 * wet) : 0,
    spray: rolling * (patches?.length ? .53 * wet + .74 * pool : wet),
    road: rolling * (0.18 + 0.36 * car.articulation + 0.27 * slide + 0.31 * smooth(speed, 5, 32))
  }
}

export function sound() {
  const button = document.querySelector<HTMLButtonElement>('#sound')!
  let context: AudioContext | undefined
  let voiceState: ReturnType<typeof voice> | undefined
  let node: AudioWorkletNode | undefined
  let muted = false,
    audible = false
  const supported = typeof AudioContext !== 'undefined' && typeof AudioWorkletNode !== 'undefined'
  button.hidden = !supported

  function label() {
    button.setAttribute('aria-pressed', String(!!context && !muted))
    button.title = (context && !muted ? 'Mute audio' : 'Enable audio') + ' (N)'
    button.setAttribute('aria-label', button.title)
  }
  label()

  // Only trusted driving or playback gestures request audio. A browser
  // without worklet support can still play every camera and drive the car.
  function unlock() {
    if (!supported || muted || button.hidden) return
    if (!context) {
      try {
        const ctx = (context = new AudioContext({ latencyHint: 'interactive' }))
        label()
        ctx.audioWorklet
          .addModule(new URL('./motor.js', import.meta.url))
          .then(() => {
            node = new AudioWorkletNode(ctx, 'straight-six', { numberOfInputs: 0, outputChannelCount: [2] })
            node.connect(ctx.destination)
          })
          .catch((error) => {
            button.hidden = true
            void ctx.close()
            console.warn('Driving audio unavailable', error)
          })
      } catch {
        button.hidden = true
        return
      }
    }
    if (context.state === 'suspended') void context.resume().catch(() => {})
  }

  function toggle() {
    muted = !!context && !muted
    if (!muted) unlock()
    label()
    button.blur()
  }
  button.addEventListener('click', toggle)
  return {
    unlock,
    toggle,
    update(car: Car | undefined, shade: number, rate: number, patches: WetContact[]) {
      if (!node) return
      if (!car || muted || document.hidden || !document.hasFocus()) {
        if (audible) node.port.postMessage({ ...voiceState, audible: false })
        audible = false
        return
      }
      audible = true
      voiceState = voice(car, shade, rate, patches)
      node.port.postMessage({ ...voiceState, audible })
    }
  }
}
