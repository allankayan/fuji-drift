import type { Wall } from './buildings.ts'

const band = 0x6a5a4f

// The trough is open to the sky. Its two rolled edges are continuous
// along the eave, interrupted only by the wider clips under the joints.
export function gutter(wall: Wall, width: number, y: number, z: number, zinc: number) {
  const horizontal = Math.PI / 2
  wall(0, y, z, 0.265, width, 0.228, zinc, 0, 'gutter', horizontal)
  for (const s of [-1, 1])
    wall(0, y, z + s * 0.114, 0.027, width + 0.014, 0.027, zinc, 0, 'drainPipe', horizontal)
  const count = Math.ceil(width / 1.65)
  for (let i = 0; i <= count; i++) {
    const x = (width - 0.2) * (i / count - 0.5)
    wall(x, y - 0.009, z, 0.295, i % 3 ? 0.041 : 0.083, 0.246, band, 0, 'gutter', horizontal)
    wall(x, y - 0.043, z - 0.09 * Math.sign(z), 0.041, 0.033, 0.193, band, 0, 'steelwork')
  }
}

// Bend from the offset collector to the post, then out over the splash
// block. The shoe is clear of the vertical pipe by half a diameter.
export function downspout(wall: Wall, u: number, y: number, lip: number, z: number, zinc: number) {
  const sign = Math.sign(lip - z)
  const angle = Math.atan2(lip - z, 0.46)
  const run = Math.hypot(lip - z, 0.46)
  wall(u, y - 0.137, lip, 0.194, 0.28, 0.194, zinc, 0, 'drainPipe')
  wall(u, y - 0.069, lip, 0.245, 0.144, 0.247, band, 0, 'steelwork')
  wall(u, y - 0.253, lip, 0.189, 0.084, 0.189, band, 0, 'drainPipe')
  wall(u, y - 0.47, (lip + z) / 2, 0.132, run + 0.087, 0.132, zinc, angle, 'drainPipe')
  for (const s of [-1, 1]) {
    const f = s * 0.43
    wall(u, y - 0.47 + f * 0.46, (lip + z) / 2 + f * (lip - z), 0.159, 0.088, 0.159, band, angle, 'drainPipe')
  }
  wall(u, y / 2 - 0.186, z, 0.133, y - 0.906, 0.133, zinc, 0, 'drainPipe')
  wall(u, y - 0.694, z, 0.156, 0.168, 0.156, zinc, 0, 'drainPipe')
  for (let h = 0.58; h < y - 0.87; h += 1.84) {
    wall(u, h, z, 0.175, 0.064, 0.175, band, 0, 'drainPipe')
    wall(u, h, z - sign * 0.134, 0.064, 0.041, 0.184, band, 0, 'steelwork')
    wall(u, h, z + sign * 0.087, 0.028, 0.034, 0.028, 0xb3a38b, Math.PI / 2, 'peg')
  }
  wall(u, 0.21, z + sign * 0.132, 0.134, 0.413, 0.134, zinc, -sign * 0.92, 'drainPipe')
  wall(u, 0.119, z + sign * 0.264, 0.159, 0.059, 0.159, band, -sign * 0.92, 'drainPipe')
  wall(u, 0.095, z + sign * 0.296, 0.107, 0.013, 0.107, 0x211d1a, -sign * 0.92, 'peg')
}
