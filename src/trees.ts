import { Props, color, pick, random } from './geometry.ts'
import { field } from './land.ts'
import { frame, ground, length, nearby, river, shore, width } from './map.ts'

export function plant(props: Props) {
  function tree(x: number, z: number, h: number, cherry = false) {
    const y = ground(x, z)
    props.place('pole', x, y + h * 0.25, z, h * 0.058, h * 0.72, h * 0.058, 0x563e32)
    if (cherry || random() < 0.24) {
      const size = h * (cherry ? 0.79 : 0.65)
      const palette = cherry
        ? [0xffbbd0, 0xffd0db, 0xf397b4, 0xffe6e9]
        : [0x72a939, 0x91b73b, 0x53883a, 0x659637]
      for (let j = 0; j < 5; j++) {
        const a = j * 1.57 + random(),
          r = j === 4 ? 0 : size * 0.34
        props.place(
          'rock',
          x + r * Math.cos(a),
          y + h * (j === 4 ? 0.85 : 0.57 + random() * 0.13),
          z + r * Math.sin(a),
          size * 0.86,
          size * 0.64,
          size * 0.82,
          pick(palette),
          a
        )
      }
    } else {
      const c = pick([0x286347, 0x1d614b, 0x458238, 0x448748, 0x31743f, 0x316940, 0x23614a])
      const r = h * (0.28 + random() * 0.21)
      for (let j = 0; j < 3; j++) {
        const w = r * (1 - j * 0.19)
        props.place(
          'pine',
          x,
          y + h * (0.45 + j * 0.17),
          z,
          w,
          h * 0.48,
          w,
          color(c, 0.69 + j * 0.24),
          random() * 6
        )
      }
    }
  }
  for (let i = 0; i < 23700; i++) {
    const x = random() * 1920 - 235,
      z = random() * 1150 - 230
    if (shore(x) - z < 19 || Math.abs(x - river(z)) < width(z) + 8) continue
    if (x > 75 && x < 754 && z > 557 + 39 * Math.cos(x * 0.033) && (x < 540 || z > 639)) continue
    if (z > 557 && Math.abs(x - river(z)) < 35) continue
    if (x >= 754 && z > 225 + 50 * Math.cos(x * 0.023) && x < 1360 + 40 * Math.sin(z * 0.023)) continue
    if (z > 490 && z < 569 && x > 257 && x < 475 && Math.abs(z - 539) < 20) continue
    if (x > 414 && x < 535 && z > 120 && z < 277) continue
    if (x > 831 && x < 1057 && z > 74 && z < 183) continue
    const { d } = nearby(x, z)
    if (d < 17 || (d < 23 && random() < 0.63)) continue
    tree(x, z, 12 + random() * 17 + 3 * Math.sin(x * 0.1))
  }
  for (let i = 0; i < 1900; i++) {
    const x = random() * 1450,
      z = random() * 820
    if (shore(x) - z < 12 || nearby(x, z).d < 12) continue
    if (
      Math.abs(Math.abs(x - river(z)) - width(z) - 16) < 11 ||
      (x > 741 && z > 270 && !field(x, z) && random() < 0.36)
    )
      tree(x, z, 7 + random() * 9)
  }
  for (const [x, z] of [
    [289, 601],
    [151, 734],
    [550, 847],
    [489, 520],
    [439, 564],
    [219, 586],
    [317, 891],
    [198, 746],
    [548, 787],
    [572, 874],
    [553, 684],
    [1251, 732],
    [1291, 742],
    [380, 178],
    [430, 150]
  ])
    tree(x, z, 16 + random() * 6, true)
  for (const [x, z] of [
    [142, 733],
    [205, 764],
    [234, 828],
    [271, 819],
    [290, 745],
    [225, 674],
    [313, 618],
    [409, 600],
    [365, 640],
    [527, 641],
    [460, 628],
    [559, 671],
    [461, 684],
    [492, 790],
    [381, 810],
    [535, 892],
    [304, 841],
    [405, 808],
    [510, 853],
    [373, 868],
    [762, 752],
    [715, 820],
    [878, 829],
    [1092, 807],
    [1161, 780],
    [1179, 754],
    [1068, 675],
    [987, 567],
    [965, 496],
    [981, 390],
    [455, 510],
    [371, 521],
    [392, 556],
    [330, 547],
    [315, 516],
    [350, 554],
    [408, 516],
    [431, 565]
  ]) {
    for (let i = 0; i < 4; i++) tree(x + random() * 11 - 5, z + random() * 10 - 5, 8 + random() * 8)
  }
  for (let i = 0; i < 16; i++) {
    const p = frame(nearby(975, 728).s + i * 15).offset(-12 - random() * 9)
    tree(p.x, p.z, 13 + random() * 7, true)
  }
  // Flower heads above the gold fields and smaller grass clumps along the verges.
  for (let i = 0; i < 11500; i++) {
    const x = 745 + random() * 660,
      z = 245 + random() * 510
    if (field(x, z) !== 0xffc526 || nearby(x, z).d < 12) continue
    const y = ground(x, z) + 1.2 + random()
    props.place('pine', x, y - 1, z, 0.88, 2.4, 0.88, 0x708c22)
    props.place('tuft', x, y, z, 1.3, 1.15, 1.1, pick([0xffc411, 0xffdb14, 0xffac0b]))
  }
  for (let s = 0; s < length; s += 1.2) {
    const p = frame(s).offset(pick([-1, 1]) * (7.6 + random() * 7))
    if (Math.abs(p.x - river(p.z)) < width(p.z) + 25) continue
    const y = ground(p.x, p.z)
    props.place('tuft', p.x, y, p.z, 1.8, random() * 1.7 + 0.3, 1.35, pick([0x7ca637, 0x98be36, 0x648f27]), s)
    if (random() < 0.36) {
      props.place('pole', p.x, y + 0.34, p.z, 0.045, 0.68, 0.045, 0x668523)
      props.place('tuft', p.x, y + 0.64, p.z, 0.36, 0.33, 0.32, pick([0xffeb74, 0xfffaf0]))
    }
  }
}
