import type { Wall } from './buildings.ts'
import { flutes } from './farmSurfaces.ts'

const fascia = 0xb18a6c,
  soot = 0x7b6050

// Each pitch is laid from the drip edge upward, with short, overlapping
// sheets. Only the washers and the small brackets fade out of the near view.
export function sheetRoof(
  wall: Wall,
  centre: number,
  start: number,
  height: number,
  width: number,
  run: number,
  slope: number,
  seed: number
) {
  const pitch = Math.atan(slope)
  const columns = Math.round(width / 1.48),
    rows = Math.ceil(run / 3.75)
  const span = width / columns,
    step = run / rows
  const factor = Math.hypot(1, slope)
  const y = (v: number) => height - (v - start) * slope
  for (let i = 0; i < columns; i++) {
    const u = centre + (i + 0.5 - columns / 2) * span
    for (let j = 0; j < rows; j++) {
      const phase = seed * 27.3 + i * 11.87 + j * 7.36
      const end = start + (j + 1) * step + 0.022 * Math.sin(phase)
      const lift = 0.055 * (rows - 1 - j)
      const v = (end + start + j * step) / 2
      // A replacement panel or a row of exposed zinc in older sheeting.
      const bare = Math.cos(phase * 8.15) > 0.84 || (seed % 4 === 0 && (i + 2 * j) % 5 === 1)
      const tint = bare
        ? 0xbfe5ff
        : [0xe8c9b8, 0xffecdf, 0xfffcf4, 0xe1e0df, 0xe1cec6][Math.floor(2.49 + 2.49 * Math.sin(phase * 3.93))]
      wall(u, y(v) + lift, v, span, 1, (2 * (end - v) + 0.087) * factor, tint, pitch, 'totan')
      for (let k = 1; k < flutes; k += 3) {
        const t = end - 0.19
        wall(
          u + (k / flutes - 0.5) * span,
          y(t) + lift + 0.031,
          t,
          0.057,
          0.032,
          0.057,
          0x645b51,
          pitch,
          'washer'
        )
      }
    }
  }
  // Soffit and purlins sit behind the corrugated lip, leaving its
  // underside and the scalloped ends visible against the sky.
  const mid = start + run * 0.5
  wall(centre, y(mid) - 0.115, mid, width - 0.34, 0.134, (run - 0.19) * factor, soot, pitch, 'board')
  for (const f of [0.07, 0.52, 0.946]) {
    const v = start + run * f
    wall(centre, y(v) - 0.234, v, width - 0.17, 0.177, 0.173, fascia, pitch, 'board')
  }
  const tails = Math.ceil(width / 0.76)
  for (let i = 0; i <= tails; i++) {
    const u = centre + (i / tails - 0.5) * (width - 0.28)
    wall(
      u,
      y(mid) - 0.235,
      mid,
      0.115,
      0.18,
      run * factor - 0.208,
      i % 3 ? 0x9d816d : 0xbda387,
      pitch,
      'joinery'
    )
  }
  for (const side of [-1, 1]) {
    const u = centre + side * (width / 2 - 0.085)
    wall(u, y(mid) - 0.117, mid, 0.152, 0.27, run * factor + 0.06, fascia, pitch, 'board')
    wall(u, y(mid) + 0.053, mid, 0.165, 0.062, run * factor + 0.12, 0x846658, pitch)
  }
}
