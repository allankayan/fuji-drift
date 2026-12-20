// Adapt to sustained load rather than individual frames spent compiling
// shaders or jumping to a new camera. Keep the HUD at native resolution.
export function renderScale() {
  let scale = 1
  let elapsed = 0
  let frames = 0
  let headroom = 0
  let recovery = 6
  let sinceIncrease = Infinity
  let slow = 0
  let stalls = 0
  let stationary = 0
  let samples = 0
  return (dt: number, moving: boolean) => {
    if (!moving) {
      elapsed = frames = headroom = slow = stalls = 0
      // Measure the cost of the full-resolution stationary view. If it
      // is already dropping frames, start the next bend at a safe scale.
      if (dt > 0 && dt < 0.1) {
        stationary += dt
        samples++
        if (stationary >= 0.6) {
          const fps = samples / stationary
          if (fps < 50) scale = Math.min(scale, fps < 43 ? 0.7 : 0.85)
          stationary = samples = 0
        }
      }
      return 1
    }
    stationary = samples = 0
    if (dt <= 0) return scale
    // Ignore isolated seeks. Consecutive frames above 100 ms are a
    // genuine overload and used to bypass adaptation indefinitely.
    stalls = dt > 0.1 ? stalls + 1 : 0
    if (stalls === 1) return scale
    elapsed += Math.min(dt, 0.2)
    frames++
    if (elapsed < 1) return scale
    const fps = frames / elapsed
    elapsed = frames = 0
    sinceIncrease++
    if (sinceIncrease > 20) recovery = 6
    headroom = fps > 58 ? headroom + 1 : 0
    slow = scale === 0.7 && fps < 46 ? slow + 1 : 0
    if ((fps < 56 && scale > 0.7) || slow >= 2) {
      // Reallocating the MSAA buffers is costly. Back off when a higher
      // resolution immediately causes another drop on the same stretch.
      if (sinceIncrease <= 5) recovery = Math.min(20, recovery * 2)
      scale = slow >= 2 ? 0.6 : fps < 43 || scale < 1 ? 0.7 : 0.85
    }
    if (scale < 1 && headroom >= recovery) {
      scale = scale === 0.6 ? 0.7 : scale === 0.7 ? 0.85 : 1
      sinceIncrease = 0
      headroom = 0
    }
    return scale
  }
}
