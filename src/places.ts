import { stackStones } from './stonework.ts'
import { fieldstone } from './materials.ts'
import { buildLookout } from './lookout.ts'
import { onFootway } from './gardens.ts'
import { landing } from './landing.ts'
import { bicycle } from './bicycle.ts'
import { shopBuilding, forecourt } from './market.ts'
import { drainage } from './drainage.ts'
import { gardenGates, shelter, bulletin, postbox } from './street.ts'
import { yards } from './yards.ts'
import { lanes } from './lots.ts'
import { village } from './village.ts'
import { fittings, powerLines } from './utilities.ts'
import { sawmill } from './sawmill.ts'
import { buildShrine } from './shrine.ts'
import { hillsideGate } from './wayside.ts'
import { farmHouses } from './farmHouses.ts'
import { irrigation } from './irrigation.ts'
import * as T from 'three'
import { jetties } from './jetty.ts'
import { Props, pick, V } from './geometry.ts'
import { castShade } from './light.ts'
import { cherryPier, ground, shrinePoint } from './map.ts'
import { lane } from './road.ts'

export function places(scene: T.Scene, props: Props) {
  lane(
    scene,
    props,
    [
      [130, 614],
      [86, 596],
      [32, 582],
      [-100, 570]
    ],
    7
  )
  lane(scene, props, [shrinePoint(0, 42), shrinePoint(0, 0), shrinePoint(0, -24)], 5, 0xbda891)
  for (const [points, width] of lanes) lane(scene, props, points, width, 0xf6f1e5, true)
  lane(
    scene,
    props,
    [
      [969, 231],
      [948, 306],
      [998, 411],
      [942, 505],
      [992, 648],
      [990, 723]
    ],
    3.5
  )
  lane(
    scene,
    props,
    [
      [989, 412],
      [884, 437],
      [831, 515],
      [906, 654],
      [876, 761]
    ],
    3
  )
  const feeds=village(props)
  yards(props)
  shopBuilding(props)
  // A dry stone edge follows the road past the neighbouring kitchen garden.
  stackStones(props.details, fieldstone, {
    seed: 183, length: 28.75, setting: 'garden', freestanding: true, plants: props,
    section: u => {
      const x = 182.375+u, z = 706+.29*(x-183)+.45*Math.sin((x-183)*.32)
      const y = ground(x,z)
      return { foot: new V(x,y-.22,z), crown: new V(x,y+.83+.07*Math.cos(u),z),
        outward: new V(-.29,0,1).normalize() }
    }
  })
  for (let i = 0; i < 23; i+=3) {
    const x = 183 + 1.25*i, z = 706+.29*(x-183)+.45*Math.sin(i*.4)
    props.place('branch', x, ground(x,z)+.85, z+1, 3.4, 2.4, 3, 0xa2c49c, i)
  }
  drainage(props)
  landing(props)
  gardenGates(props)
  postbox(props)
  shelter(props)
  bulletin(props, 340, 717, -0.95)
  bulletin(props, 449, 765, 3.55)
  // Small garden plots and boundary hedges around the village.
  for (const [x, z] of [
    [214, 651],
    [344, 681],
    [246, 805],
    [176, 773],
    [404, 628],
    [343, 582],
    [85, 712]
  ]) {
    for (let row = 0; row < 8; row++)
      for (let i = 0; i < 14; i++) {
        const u = x + i * 2 - 14,
          v = z + row * 3 - 12
        props.place('branch', u, ground(u, v) + 0.24, v, 2.6, 1.75, 2, pick([0xa3ce8b, 0xb9da87, 0xf2ea97]))
      }
    for (let i = -5; i <= 5; i++) {
      const u = x + i * 3
      props.place('branch', u, ground(u, z - 15) + 0.85, z - 15, 4.7, 3.8, 3, 0xa2c49c)
    }
  }
  for (const [x, z] of [
    [401, 897],
    [431, 885],
    [501, 803],
    [458, 712],
    [489, 728],
    [297, 828],
    [320, 861],
    [242, 745],
    [162, 716],
    [190, 711],
    [470, 901],
    [444, 900],
    [157, 718],
    [389, 773],
    [321, 730]
  ]) {
    for (let i = -2; i <= 2; i++) {
      const u = x + i * 2
      if (z>600 && onFootway(u,z,2.38)) continue
      props.place('hydrangea', u, ground(u, z) + 0.65, z, 2.9, 2, 2.5, 0xffffff, i)
    }
  }
  bicycle(props)
  forecourt(props)
  lane(scene, props, cherryPier.path, 4)
  jetties(scene)

  buildLookout(props)
  buildShrine(props)
  hillsideGate(props)
  farmHouses(props)
  sawmill(props)
  irrigation(scene,props)

  powerLines(scene, props, feeds)
  fittings(scene, props)
  vergeGardens(props)
}

// Small, mismatched pots grouped clear of the drains, garden walks and
// the turn into the fishing lane. Use the same plant mesh as the hedges.
function vergeGardens(props:Props){
  for (const [x,z,r,kind] of [
    [438.15,760.91,.612,0],[437.51,760.49,.453,1],[438.64,761.32,.37,2],
    [437.84,761.74,.684,3],[436.86,760.35,.485,2],
    [431.16,760.6,.372,2],[430.59,760.38,.589,1],[429.91,760.21,.69,3],
    [441.08,743.8,.51,1],[440.26,743.72,.624,0],[439.65,743.68,.372,3],
    [420.76,741.33,.68,2],[420.03,741.08,.389,1],
    [502.68,751.04,.571,0],[501.98,750.84,.654,3],
    [512.38,767.35,.624,2],[511.7,767.19,.416,1]
  ]){
    const y=props.cover.terrain.elevation(x,z)
    const tint=[0xa56342,0x554937,0x626e74,0x8c4c36][kind]
    props.place('planter',x,y+r*.51,z,r,r,r,tint,x)
    props.place('pole',x,y+r*.891,z,r*.858,.073,r*.858,0x37291b)
    const type=kind===2?'swordFern':kind===3?'satsukiBuds':'satsuki'
    const w=kind===2?r:r*1.98
    props.place(type,x,y+r*.901,z,w,w*(kind===3?1.53:.89),w,0xfffcf6,x-z)
    if(kind===3){
      for (const a of [-1,1]){
        const stem=new V(x+a*.1,y+r*.92,z)
        props.beam(stem,stem.clone().add(new V(.09*a,2.4*r,.034)),.033,0x987651,true)
      }
    }
    props.contact(x,z,r*.93,r*.97)
    props.cover.terrain.clear(x,z,r*.56,r*.56,0)
    castShade(x,z,r*1.63,.69)
  }
}
