import { ground, shop, type Point } from './map.ts'

type House = 'cottage' | 'workshop' | 'farm' | 'kura' | 'inn' | 'court' | 'shed' | 'town'
export type Lot = [
  kind: House,
  x: number,
  z: number,
  width: number,
  depth: number,
  yaw: number,
  mirrored?: boolean
]

// The grocery and the walled storehouse have bespoke elevations.
export const grocery: Lot = ['workshop', shop.x, shop.z, 14, 11, shop.yaw]
export const walledStore: Lot = ['kura', 497, 778, 13, 8.6, -0.117]

// Front doors face local +Z. The width includes the covered work bay or
// annex. Keep the two tall silhouettes off the sight line to the bridge.
export const lots: Lot[] = [
  // The shop bend and the two sides of the rally road.
  ['workshop', 206, 723, 18, 11, 2.87, true],
  ['farm', 254, 731, 17, 13, 3.04],
  ['town', 244, 682, 12, 14, -0.13],
  ['court', 273, 685, 18, 13, -0.08],
  ['cottage', 317, 694, 17, 11, -0.26],
  ['inn', 329, 753, 17, 12, 2.8],
  ['workshop', 370, 764, 19, 11, 2.82],
  ['farm', 386, 707, 19, 14, -0.38],
  ['court', 411, 775, 17, 14, 2.99],
  ['town', 449, 714, 13, 15, -0.15],
  ['cottage', 474, 740, 20, 12, -0.12],
  ['workshop', 476, 775, 21, 12, 2.96, false],
  ['farm', 509, 729, 18, 13, -0.1],
  ['kura', 547, 737, 11, 14, -0.28],
  ['court', 574, 792, 19, 13, 3.02],
  // Uphill gardens and the narrow lane below the orchards.
  ['shed', 311, 671, 16, 10, -0.3],
  ['court', 330, 648, 18, 12, 0.1],
  ['inn', 402, 647, 16, 12, 0.28],
  ['kura', 374, 669, 10, 13, 0.4],
  ['cottage', 426, 650, 16, 10, 0.25],
  ['town', 483, 680, 12, 12, 3.12],
  ['workshop', 524, 691, 17, 11, 2.87],
  ['cottage', 500, 699, 16, 10, -0.09],
  // The lakeside lanes. The last three sheds open towards the water.
  ['farm', 340, 825, 20, 15, -0.31],
  ['shed', 197, 778, 16, 11, 0.17],
  ['town', 277, 804, 12, 14, -0.31],
  ['court', 303, 789, 16, 12, 0.25],
  ['kura', 373, 820, 11, 13, 1.18],
  ['workshop', 454, 851, 16, 10, -1.26],
  ['farm', 532, 858, 16, 13, -1.82],
  ['town', 555, 822, 11, 13, -1.1],
  ['kura', 252, 753, 10, 13, -0.4],
  ['inn', 280, 769, 16, 12, 0.23],
  ['cottage', 359, 791, 16, 11, 1.23],
  ['kura', 462, 791, 11, 13, -1.3],
  ['inn', 487, 809, 18, 13, 1.7],
  ['shed', 537, 806, 17, 11, -1.36],
  ['town', 476, 836, 12, 14, 0.23],
  ['farm', 413, 859, 18, 14, 1.17],
  ['court', 485, 870, 17, 12, 1.46],
  ['workshop', 550, 869, 17, 10, 0.2],
  ['shed', 264, 839, 16, 11, 0.12],
  ['cottage', 535, 835, 16, 10, -1.75],
  ['shed', 493, 897, 15, 10, 0.28],
  ['shed', 439, 896, 16, 10, -0.27],
  ['workshop', 472, 897, 14, 11, -0.11]
]

export const lanes: [points: Point[], width: number][] = [
  [
    [
      [398, 749],
      [396, 792],
      [381, 840],
      [338, 855],
      [279, 858]
    ],
    6
  ],
  [
    [
      [443, 755],
      [426, 819],
      [449, 878],
      [462, 916]
    ],
    5
  ],
  [
    [
      [518, 763],
      [509, 823],
      [528, 917]
    ],
    4
  ],
  [
    [
      [330, 724],
      [355, 700],
      [407, 678],
      [464, 661],
      [525, 668],
      [562, 712]
    ],
    4
  ]
]

// Service equipment sits opposite the workshop annex. The raised timber
// veranda on a farmhouse leaves less wall to work with at the front.
export function serviceSite(lot:Lot, index:number) {
  const [kind,x,z,width,depth,angle,mirrored=index%2===1]=lot
  const side=mirrored?-1:1
  const tanks=kind==='farm'||(kind==='court'&&index%2===0)
  const fan=kind==='inn'||kind==='town'||(kind==='cottage'&&index%3===1)||(kind==='workshop'&&index%2===0)
  if(!tanks&&!fan) return
  const edge=(depth-(kind==='court'?3.3:0))/2
  const face=kind==='farm'?edge-1.84:edge
  const along=tanks?face-1.04:2.64-edge
  const u=-side*width/2
  const a=x+Math.cos(angle)*u+Math.sin(angle)*along
  const b=z-Math.sin(angle)*u+Math.cos(angle)*along
  const yaw=angle-side*Math.PI/2
  const level=ground(a+.5*Math.sin(yaw),b+.5*Math.cos(yaw))
  // Leave the last two metres clear beside the window for the tap and
  // chained cylinders. The condenser fits below the sill on gentler lots.
  const windowLimit=tanks?face-1.85:Infinity
  return {x:a,z:b,yaw,along,side,tanks,level,windowLimit,edge,face}
}
