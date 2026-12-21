import { CatmullRomCurve3, Vector3 } from 'three'
import type { Point } from './map.ts'

// Surveyed in the same XZ space as the lots. Breaks in the runs are the
// entrances to the houses, kitchen gardens, field paths and side streets.
type Boundary = [kind: 'stone' | 'terrace' | 'cedar' | 'bamboo' | 'hedge', ...corners: Point[]]
// prettier-ignore
export const boundaries: Boundary[] = [
  // North side, from the western bend to the bus shelter.
  ['bamboo', [191, 670], [188, 685], [209, 691]],
  ['stone', [212, 691], [225, 694], [238, 696]],
  ['cedar', [225, 694], [227, 677]],
  ['stone', [244, 697], [259, 699], [268, 700]],
  ['bamboo', [259, 699], [260, 682]],
  ['hedge', [274, 699], [285, 701], [288, 686]],
  ['cedar', [294.7, 702.95], [301, 704]],
  ['stone', [306, 704], [317, 708], [325, 710], [328, 698]],
  ['bamboo', [342, 716], [357, 722], [363, 713]],
  ['stone', [358, 723], [372, 728]],
  ['stone', [379, 730], [393, 735], [409, 738]],
  ['cedar', [395, 735], [399, 714]],
  ['hedge', [412, 738], [423, 740]],
  ['stone', [424, 740], [441, 743]],
  ['bamboo', [430, 740], [433, 720]],
  ['stone', [447, 744], [461, 746], [462, 735]],
  ['cedar', [487, 732], [487, 746], [495, 748]],
  ['stone', [495, 748], [503, 749]],
  ['stone', [510, 750], [524, 752], [527.3, 752.4]],
  ['stone', [532.7, 753], [539, 754]],
  ['bamboo', [524, 752], [526, 734]],
  ['hedge', [546, 755], [554, 756], [556, 744]],
  ['bamboo', [572, 755], [586, 757], [590, 744]],
  // Lake side. Leave the cart tracks down to both piers open.
  ['cedar', [197, 716], [192, 731]],
  ['bamboo', [225, 715], [237, 718], [235, 736]],
  ['stone', [237, 718], [252, 719]],
  ['hedge', [258, 720], [270, 721], [268, 742]],
  ['cedar', [271, 721], [283, 723]],
  ['bamboo', [288, 724], [305, 728], [300, 748]],
  ['stone', [307, 729], [317, 733]],
  ['stone', [323, 735], [333, 739]],
  ['stone', [340, 741], [354, 747]],
  ['cedar', [354, 747], [349, 762]],
  ['hedge', [357, 747], [368, 751]],
  ['bamboo', [375, 755], [389, 759], [387, 775]],
  ['stone', [402, 770], [403, 760], [413, 761]],
  ['hedge', [418, 762], [432, 764], [429, 783]],
  ['bamboo', [445, 778], [449, 764], [457, 765]],
  ['cedar', [460, 765], [464, 766], [463, 778]],
  ['bamboo', [505, 772], [511, 773], [508, 792]],
  ['stone', [521, 790], [523, 774], [538, 775]],
  ['hedge', [542, 776], [558, 778]],
  ['bamboo', [558, 778], [563, 779], [562, 795]],
  ['stone', [569, 779], [574, 780]],
  ['cedar', [582, 781], [595, 783], [594, 797]],
  // Smaller parcels behind the main street and alongside the three lanes.
  ['hedge', [239, 746], [219, 743], [218, 748]],
  ['bamboo', [265, 752], [290, 756], [297, 737]],
  ['hedge', [309, 766], [337, 776], [347, 780]],
  ['cedar', [390, 782], [389, 788]],
  ['cedar', [389, 795], [384, 808]],
  ['stone', [401, 787], [402, 800], [396, 817]],
  ['bamboo', [401, 805], [422, 809], [423, 803]],
  ['bamboo', [425, 797], [425, 794]],
  ['hedge', [436, 790], [430, 810]],
  ['stone', [436, 800], [432, 818], [437, 832]],
  ['cedar', [440, 804], [459, 808]],
  ['hedge', [457, 822], [486, 827], [502, 826]],
  ['bamboo', [499, 792], [501, 805]],
  ['cedar', [502, 815], [501, 828], [505, 845]],
  ['hedge', [517, 812], [515, 824], [519, 845]],
  ['bamboo', [521, 820], [544, 815]],
  ['hedge', [448, 862], [454, 877], [473, 880]],
  ['bamboo', [361, 841], [357, 845]],
  ['hedge', [352, 848], [326, 850]],
  ['hedge', [328, 808], [309, 812], [305, 831]],
  ['cedar', [234, 788], [264, 785], [264, 795]],
  ['bamboo', [336, 676], [355, 682], [366, 678]],
  ['hedge', [400, 693], [418, 686], [421, 703]],
  ['bamboo', [434, 680], [455, 674], [457, 691]],
  ['hedge', [465, 710], [485, 714], [500, 715]],
  ['cedar', [514, 705], [532, 709], [533, 720]],
  // Retaining banks follow the two contours above the cart track.
  ['stone', [432, 664.9], [451, 659], [459, 657.5]],
  ['stone', [464, 657], [479, 656.3], [498, 657.1], [512, 659.4]],
  ['bamboo', [470, 665], [478, 665.7]],
  ['stone', [485, 666], [498, 667], [515, 669]],
  ['stone', [346, 690], [355, 694], [368, 688.7], [376.5, 685.3]],
  // Retain the vegetable beds on the west side of the inn footpath.
  ['terrace', [317.64,734.2],[316.36,740.9],[315.5,745.9],[314.31,749.8]]
]

// Rows run along local X. The open beds have room for a footway between
// rows. Covered beds have a clear aisle through both end doors.
export type Bed = [
  x: number,
  z: number,
  yaw: number,
  rows: number,
  length: number,
  crop?: 'seedlings' | 'fallow' | 'tunnel'
]
// prettier-ignore
export const gardens: Bed[] = [
  [201, 682, -0.26, 4, 12], [219, 684, -0.2, 4, 9], [296, 696, -0.19, 3, 10],
  [355, 713, -0.36, 3, 11], [415, 727, -0.17, 5, 16], [454, 736, -0.14, 3, 10],
  [532, 744, -0.12, 3, 10], [582, 748, -0.14, 4, 12],
  [227, 725, -0.19, 4, 10], [285, 734, -0.13, 5, 16], [311, 740, -0.35, 3, 9],
  [385, 764, -0.29, 3, 5], [453, 774, -0.15, 3, 10], [535, 786, -0.15, 5, 14],
  [225, 753, -0.1, 4, 12], [315, 779, -0.34, 4, 13], [325, 799, 0.12, 5, 15],
  [278, 826, 0.17, 5, 16], [411, 798, -0.16, 4, 14], [448, 816, -0.11, 4, 12],
  [490, 845, 0.08, 4, 11], [525, 825, 0.11, 3, 8], [445, 687, 0.25, 4, 13],
  [413, 704, 0.2, 4, 11], [475, 701, -0.12, 4, 11], [360, 661, 0.16, 4, 10],
  // Smaller holdings behind the row of houses, some recently turned.
  [411,695,.24,4,11,'fallow'], [425,721,-.17,4,12,'seedlings'], [445,696,.15,3,11,'seedlings'],
  [513,713,-.07,4,12,'fallow'], [541,712,-.07,3,10], [361,686,.46,3,11,'fallow'],
  [343,686,.15,3,8,'seedlings'], [289,674,-.07,3,10], [214,672,-.17,3,9,'seedlings'],
  [228,780,-.17,4,12], [255,794,-.33,3,9,'seedlings'], [304,801,.25,3,10,'fallow'],
  [330,786,-.33,4,12,'seedlings'], [345,786,-.12,3,9,'fallow'], [359,808,.29,4,12],
  [364,833,.15,3,10,'seedlings'], [374,803,.1,3,11,'seedlings'], [380,779,-.22,4,11,'fallow'],
  [416,818,-.07,4,12,'seedlings'], [407,841,-.3,3,10], [444,800,-.15,3,10,'fallow'],
  [459,827,-.14,4,12,'seedlings'], [469,851,-.12,3,10,'seedlings'], [491,833,-.12,3,11,'fallow'],
  [521,808,-.22,3,8,'seedlings'], [553,807,-.18,4,11,'seedlings'], [563,847,.15,3,11,'fallow'],
  [432,869,-.17,4,10,'seedlings'], [300,835,-.25,4,12], [202,742,-.15,3,10,'seedlings'],
  [392,691,.19,3,11,'tunnel'], [462,815,-.1,3,11,'tunnel'], [240,772,.32,3,9,'tunnel'],
  [182,666,-.14,3,10,'tunnel']
]

// Small deciduous trees along the walls, with taller shelter belts behind.
// prettier-ignore
export const yardTrees: [x: number, z: number, height: number][] = [
  [194, 673, 11], [212, 677, 9], [224, 666, 15], [229, 687, 8], [255, 691, 8], [262, 670, 12],
  [290, 689, 11], [302, 684, 9], [297, 676, 13], [332, 700, 10], [337, 697, 7], [359, 707, 9],
  [368, 716, 8], [400, 721, 11], [405, 718, 7], [426, 733, 9], [437, 726, 11], [452, 728, 8],
  [459, 732, 7], [491, 742, 8], [496, 729, 9], [523, 744, 10], [528, 728, 13], [534, 731, 8],
  [553, 721, 10], [566, 742, 9], [573, 730, 12], [590, 736, 14],
  [192, 734, 9], [223, 739, 10], [239, 728, 8], [266, 739, 8], [273, 742, 12], [299, 746, 9],
  [315, 762, 11], [345, 754, 9], [351, 764, 7], [386, 771, 8], [402, 788, 10], [425, 775, 8],
  [447, 784, 9], [454, 781, 6], [488, 789, 10], [503, 792, 7], [525, 781, 9], [551, 789, 12],
  [556, 800, 8], [589, 801, 11],
  [176, 755, 14], [198, 753, 9], [211, 773, 12], [253, 775, 12], [269, 758, 7], [296, 763, 10],
  [300, 807, 9], [319, 814, 12], [351, 810, 8], [379, 784, 10], [382, 800, 9], [375, 837, 9],
  [404, 823, 13], [416, 840, 8], [429, 847, 12], [459, 819, 8], [465, 858, 9], [497, 861, 9],
  [549, 850, 12], [552, 841, 9], [573, 821, 10], [383, 859, 11], [427, 877, 9], [476, 885, 7],
  [224, 629, 12], [261, 649, 11], [288, 658, 16], [313, 648, 10], [336, 668, 13], [368, 702, 9],
  [383, 646, 14], [399, 695, 11], [427, 700, 12], [450, 641, 11], [463, 687, 12], [486, 651, 13],
  [507, 678, 12], [547, 680, 13]
]

export const orchardPath: Point[] = [
  [462, 661],
  [461.6, 657.2],
  [465, 651],
  [464, 644],
  [462, 622]
]

// Worn footways through the gates. The wider lanes stay in lots.ts.
// prettier-ignore
export const footways: Point[][] = [
  [[292, 703], [291.5, 706.4]],
  [[530, 753], [529.5, 757.5]],
  [[215, 719], [217, 713], [217, 710]],
  [[240, 701], [241, 696], [242, 690]],
  [[255, 723], [256, 719], [256, 715]],
  [[270, 704], [271, 699], [272, 693]],
  [[301, 708], [304, 702], [306, 695], [306, 685], [307, 678]],
  [[337, 733], [335, 739], [332, 746]],
  [[372, 746], [371, 751], [368, 757]],
  [[374, 734], [375, 728], [379, 722], [383, 714]],
  [[415, 757], [415, 762], [414, 767]],
  [[444, 747], [445, 741], [446, 731], [447, 722]],
  [[472, 767], [473, 764]],
  [[506, 754], [507, 749], [508, 737]],
  [[543, 759], [543, 754], [545, 745]],
  [[563, 760], [563, 757]],
  [[578, 775], [577, 781], [577, 785]],
  [[223, 716], [219, 729], [210, 744], [207, 765], [207, 784]],
  [[210, 744], [215, 756], [226, 759], [241, 760], [252, 761], [265, 774], [278, 779]],
  [[278, 779], [291, 778], [288, 799], [292, 809], [284, 816], [264, 818], [249, 839], [248, 849], [264, 848], [284, 858]],
  [[323, 725], [320, 734], [316, 751], [303, 767], [291, 778]],
  [[316, 751], [318, 763], [336, 769], [363, 776], [370, 790], [394, 791]],
  [[394, 819], [380, 823]],
  [[345, 836], [348, 837], [359, 839], [373, 843]],
  [[411, 784], [414, 789], [421, 795], [423, 798], [430, 800]],
  [[437, 788], [446, 789], [454, 793]],
  [[433, 835], [447, 849]],
  [[435, 839], [427, 854], [423, 862]],
  [[510, 808], [496, 808]],
  [[514, 796], [525, 800], [531, 807]],
  [[516, 859], [521, 859]],
  [[517, 849], [529, 846], [538, 845], [550, 861]],
  [[518, 869], [495, 869]],
  [[456, 898], [447, 905], [439, 903]],
  [[460, 908], [466, 906.5], [476, 906], [490, 905]],
  [[350, 705], [334, 690], [316, 687], [306, 685], [300, 672], [285, 663]],
  [[334, 690], [329, 658]],
  [[386, 686], [379, 683], [377, 677]],
  [[404, 679], [405, 654]],
  [[428, 672], [428, 656]],
  orchardPath,
  [[481, 662], [482, 672]],
  [[520, 666], [523, 683]]
]

// Use the very same arc-length samples for the drawn paths and for
// leaving openings in front garden borders, even on a tight turn.
export const walks = footways.map(points => {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))
  const samples = curve.getSpacedPoints(Math.ceil(curve.getLength()))
  return { curve, samples, orchard: points === orchardPath }
})
const steps = walks.flatMap(walk => walk.samples)
export function onFootway(x: number, z: number, radius = 1.69) {
  return steps.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < radius ** 2)
}

type Placement = [x: number, z: number, yaw: number]

// The sign posts and low pots sit behind the outer kerb, clear of the lane mouths.
export const cornerMaples: [x: number, z: number, height: number, phase: number][] = [
  [420.46, 759.03, 10.37, .64],
  [447.23, 761.48, 8.67, 1.24]
]
export const gardenCan: Placement = [435.8,760.34,3.65]
export const directions: Placement[] = [
  [510.12, 771.22, 2.76],
  [393.28, 755.67, 2.71]
]

// prettier-ignore
export const vergePots: [x: number, z: number, diameter: number, variety: number][] = [
    [438.15,760.91,.612,0],[437.51,760.49,.453,1],[436.96,761.07,.37,2],
    [437.84,761.74,.684,3],[436.86,760.35,.485,2],
    [431.16,760.6,.372,2],[430.59,760.38,.589,1],[429.91,760.21,.69,3],
    [441.08,743.8,.51,1],[440.26,743.72,.624,0],[439.65,743.68,.372,3],
    [420.76,741.33,.68,2],[420.03,741.08,.389,1],
    [502.68,751.04,.571,0],[501.98,750.84,.654,3],
    [511.85,770.85,.624,2],[511.18,770.69,.416,1]
  ]
// The last stretch of the middle lane opens onto the working beach.
// Hull lengths include the raked bow. Racks face into the open yard.
export const skiffs: [...Placement, length: number, blue: boolean][] = [
  [455.3, 911.28, 0.53, 5.25, false],
  [466.35, 911.98, -0.501, 5.8, true]
]
// Half beam along the curved gunwale, from the transom to the stem.
export function skiffBeam(t: number) {
  return 1.14 * (1 - t ** 3.25 - 0.3 * (1 - t) ** 3)
}
export const netRacks: [...Placement, covered: boolean][] = [
  [450.21, 896.94, 1.81, false],
  [462.71, 897.22, -1.92, true]
]
export const fishCrates: [...Placement, count: number][] = [
  [451.56, 896.6, 1.74, 3],
  [451.8, 898.13, 1.96, 2],
  [461.12, 896.33, -1.89, 2]
]

export const stands: Placement[] = [
  [292, 702, -0.15],
  [530, 752, -0.12]
]
export const lines: Placement[] = [
  [232, 690, -0.3],
  [282, 695, 0.16],
  [324, 741, 2.85],
  [357, 756, -0.29],
  [406, 733, -0.22],
  [455, 730, -0.12],
  [495, 744, 0.16],
  [549, 750, -0.22],
  [590, 791, 2.82],
  [278, 757, -0.08],
  [404, 814, 1.2],
  [459, 800, -0.35],
  [482, 852, -0.16],
  [544, 842, 0.14],
  [354, 831, -0.15]
]
export const orchardPile: Placement = [491, 664.75, 3.09]
export const logPiles: Placement[] = [
  [231, 732, 2.87],
  [298, 700.8, -0.16],
  [349, 768, 2.9],
  [459.6, 741, -1.69],
  [489, 738, 1.46],
  [541, 794, 2.98],
  [464, 809, -1.5],
  [349, 794, 1.12],
  orchardPile
]

// Entrances straddle the footways. The yaw points the tiled eaves along
// the adjoining fence, and the posts leave a clear 2.8 unit opening.
export const gates: Placement[] = [
  [241, 696, -0.15],
  [304, 702, -0.23],
  [375, 728, -0.34],
  [415, 762, 3.02],
  [445, 741, -0.14],
  [507, 749, -0.12],
  [577, 781, 3.02]
]

// Short contour rows behind the north lane. Stagger the rootstocks and
// leave an occasional missing tree without consuming the forest's seed.
export function* orchardRows(): Generator<[x: number, z: number, index: number]> {
  let index = 0
  for (const [left, top, across, deep, slope] of [
    [440, 654, 12, 6, -0.084],
    [345, 671, 6, 5, -0.32],
    [256, 657, 8, 4, -0.14],
    [184, 661, 5, 3, 0.18]
  ]) {
    for (let j = 0; j < deep; j++) {
      for (let k = 0; k < across; k++) {
        index++
        if (index % 17 === 0) continue
        const u = k * 7.12 + Math.sin(index * 3.7) * 0.54
        yield [left + u + j * slope * 6.8, top + slope * u - j * 6.8 + 0.51 * Math.cos(index * 8.2), index]
      }
    }
  }
}

// A wire may span two neighbouring trees only when it stays in one row
// and the whole run clears every path, building and established tree.
export function trainingSpan(
  a: { x: number; z: number },
  b: { x: number; z: number },
  site: { occupied(x: number, z: number): boolean | undefined }
) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  if (dx < 4 || dx > 9.6 || Math.abs(dz) > 4) return false
  for (let i = 1; i < 12; i++) if (site.occupied(a.x + (dx * i) / 12, a.z + (dz * i) / 12)) return false
  return true
}
