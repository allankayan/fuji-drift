import { PerspectiveCamera, Vector2 } from 'three'
import { at, length } from './map.ts'

// One fixed, north-up exposure. Keep the menu's road coordinates in this
// frame, independent of screen shape, device pixel ratio and driving FOV.
export const mapWidth = 4608
export const mapHeight = 3072

export function mapCamera() {
  const camera = new PerspectiveCamera(28, mapWidth / mapHeight, 30, 11000)
  camera.position.set(709, 1779, 1405)
  camera.lookAt(709, 52, 520)
  camera.updateMatrixWorld()
  return camera
}

const camera = mapCamera()
export function mapPoint(station: number) {
  const pos = at(station).project(camera)
  return new Vector2((1 + pos.x) * mapWidth / 2, (1 - pos.y) * mapHeight / 2)
}

// Use the same polyline for the route trace and picking, including through
// the trees. Interpolate the station on the closest segment.
export const course = Array.from({ length: 1025 }, (_, i) => mapPoint(length * i / 1024))

export function pickRoad(point: Vector2, radius: number) {
  let nearest = radius ** 2
  let station: number | undefined
  const delta = new Vector2(), offset = new Vector2()
  for (let i = 1; i < course.length; i++) {
    const start = course[i - 1]
    delta.subVectors(course[i], start)
    offset.subVectors(point, start)
    const t = Math.max(0, Math.min(1, offset.dot(delta) / delta.lengthSq()))
    const distance = offset.addScaledVector(delta, -t).lengthSq()
    if (distance < nearest) {
      nearest = distance
      station = length * (i - 1 + t) / (course.length - 1)
    }
  }
  return station
}
