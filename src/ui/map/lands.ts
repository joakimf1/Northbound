// The lie of the known lands, for the chart only: coasts, ranges, woods and
// rivers as the shipmasters of Ravnhavn have them. A hundred units are one
// day's sail. All names beyond Hrafnfjord are working names (WORLD_LORE.md),
// and nothing here is walked on.
import type { Point } from './country.ts'

/** A day's sail with a fair wind, in units of the chart. */
export const day = 100
export const extent = { x0: 0, z0: 0, x1: 1500, z1: 1040 }

export interface Coast {
  id: string
  /** Corners, clockwise; the shore between them is broken up when drawn. */
  points: readonly Point[]
  /** How ragged: 1 for a coast of fjords. */
  broken: number
  /** The tint along its edge. */
  tint: readonly [number, number, number]
  /** Seen, not surveyed: a broken line and no colour. */
  doubtful?: boolean
}

export const coasts: readonly Coast[] = [
  {
    id: 'mainland', broken: 0.5, tint: [176, 178, 118],
    points: [
      // Nordheim's fjords from the south cape to the north.
      [884, 566], [862, 556], [840, 552], [826, 532], [838, 516], [848, 502], [834, 508], [818, 518], [804, 512], [808, 496], [794, 486], [812, 480], [832, 472], [854, 450], [830, 462], [810, 470], [792, 474],
      [786, 454], [806, 442], [826, 438], [848, 430], [870, 410], [846, 421], [824, 429], [804, 432], [780, 436], [776, 414], [798, 405], [822, 397], [798, 397], [774, 402], [770, 380], [794, 372], [816, 358], [792, 364], [768, 368],
      [768, 350], [788, 343], [812, 339], [840, 334], [868, 326], [892, 304], [872, 314], [842, 323], [812, 328], [788, 331], [764, 334],
      [762, 314], [788, 306], [814, 294], [788, 298], [764, 302], [766, 282], [792, 274], [816, 270], [838, 262], [858, 246], [834, 254], [812, 262], [790, 266], [770, 268], [774, 246], [804, 239], [782, 232], [784, 216], [812, 211], [838, 202], [862, 180], [836, 193], [812, 202], [792, 203],
      [798, 182], [828, 175], [808, 168], [814, 152], [840, 146], [874, 128], [842, 136], [824, 139], [834, 118], [864, 115], [848, 106], [856, 92], [884, 88], [868, 76], [892, 64], [920, 56], [938, 44], [966, 52], [990, 42], [1020, 60],
      // The White Bay and the shore of the ice.
      [1046, 92], [1034, 122], [1052, 158], [1078, 168], [1090, 132], [1112, 104], [1160, 96], [1186, 118], [1232, 84], [1290, 98], [1344, 72], [1420, 84], [1620, 60], [1620, 806],
      // The Middle Sea.
      [1496, 800], [1440, 826], [1392, 802], [1346, 822], [1312, 790], [1268, 806], [1250, 846], [1216, 856], [1204, 812], [1160, 792], [1118, 790], [1104, 812], [1122, 842], [1108, 878], [1086, 860], [1070, 822], [1040, 796], [1000, 790], [956, 806], [926, 838], [878, 846], [828, 862], [770, 868], [716, 856], [694, 822], [704, 782], [692, 748], [726, 734], [772, 738], [792, 712], [776, 690], [806, 680], [842, 684], [866, 664], [898, 668],
      // The strait, and round the Amber Sea.
      [912, 640], [904, 606], [918, 584], [936, 590], [932, 620], [946, 650], [990, 664], [1036, 648], [1084, 658], [1116, 628], [1112, 594], [1088, 578], [1100, 550], [1136, 536], [1196, 528], [1236, 512], [1200, 496], [1144, 498], [1116, 474], [1122, 430], [1100, 384], [1078, 330], [1052, 268], [1034, 244], [1016, 262], [1018, 312], [1000, 356], [1006, 392], [980, 420], [984, 456], [996, 480], [978, 516], [952, 532], [938, 560], [914, 550],
    ],
  },
  {
    id: 'westreach', broken: 0.8, tint: [120, 160, 158],
    points: [[395, 265], [424, 252], [445, 267], [468, 244], [502, 247], [531, 231], [559, 252], [580, 280], [567, 309], [538, 317], [515, 340], [479, 335], [458, 356], [424, 345], [408, 317], [382, 301]],
  },
  { id: 'west-skerries', broken: 0.7, tint: [120, 160, 158], points: [[350, 226], [368, 216], [378, 232], [364, 248], [346, 242]] },
  { id: 'south-skerries', broken: 0.7, tint: [120, 160, 158], points: [[506, 372], [524, 368], [530, 380], [514, 390], [500, 384]] },
  { id: 'far-skerry', broken: 0.7, tint: [120, 160, 158], points: [[330, 300], [343, 296], [345, 309], [334, 313]] },
  { id: 'halfway', broken: 0.8, tint: [150, 166, 130], points: [[640, 372], [656, 364], [664, 378], [652, 392], [638, 386]] },
  { id: 'halfway-2', broken: 0.8, tint: [150, 166, 130], points: [[664, 402], [674, 398], [678, 410], [666, 416]] },
  {
    id: 'sundara', broken: 0.35, tint: [204, 150, 92],
    points: [[520, 1200], [560, 1016], [604, 984], [662, 962], [716, 930], [770, 924], [812, 942], [860, 934], [908, 948], [948, 930], [990, 952], [1018, 984], [1060, 974], [1096, 940], [1150, 944], [1204, 930], [1256, 946], [1300, 920], [1360, 930], [1402, 906], [1470, 916], [1620, 900], [1620, 1200]],
  },
  { id: 'middle-isle', broken: 0.5, tint: [196, 164, 104], points: [[990, 850], [1010, 838], [1026, 852], [1018, 876], [998, 880], [986, 866]] },
  { id: 'middle-isle-2', broken: 0.5, tint: [196, 164, 104], points: [[1290, 868], [1322, 862], [1336, 872], [1310, 884], [1288, 880]] },
  {
    id: 'vinland', broken: 0.6, tint: [190, 176, 128], doubtful: true,
    points: [[-120, 150], [-10, 168], [34, 150], [62, 186], [48, 224], [92, 250], [84, 296], [118, 330], [96, 372], [110, 420], [74, 446], [92, 498], [60, 540], [74, 590], [40, 640], [54, 700], [10, 748], [-120, 780]],
  },
]

/** Mountains along a line: how thick on the ground and how high they stand. */
export interface Range {
  line: readonly Point[]
  every: number
  high: number
  spread: number
  snow: number
}
export const ranges: readonly Range[] = [
  { line: [[852, 524], [866, 470], [884, 420], [868, 370]], every: 12, high: 30, spread: 26, snow: 0.45 },
  { line: [[846, 300], [866, 240], [880, 190], [902, 146], [936, 104]], every: 11, high: 31, spread: 24, snow: 0.7 },
  { line: [[904, 440], [914, 390], [926, 296], [940, 256]], every: 17, high: 23, spread: 20, snow: 0.35 },
  { line: [[418, 292], [440, 314], [470, 318]], every: 12, high: 17, spread: 12, snow: 0.6 },
  { line: [[486, 262], [520, 258]], every: 14, high: 15, spread: 9, snow: 0.3 },
  { line: [[796, 800], [850, 784], [904, 770], [964, 756], [1020, 752]], every: 11, high: 31, spread: 22, snow: 0.6 },
  { line: [[1160, 730], [1210, 712], [1262, 724], [1300, 750]], every: 12, high: 26, spread: 24, snow: 0.2 },
  { line: [[1420, 180], [1432, 270], [1424, 360], [1440, 450], [1430, 520]], every: 11, high: 28, spread: 22, snow: 0.35 },
  { line: [[700, 1000], [780, 986], [860, 1000], [930, 1010]], every: 13, high: 26, spread: 20, snow: 0 },
  { line: [[1230, 1000], [1310, 984], [1390, 990]], every: 13, high: 25, spread: 20, snow: 0 },
  { line: [[14, 300], [40, 360], [30, 430]], every: 20, high: 20, spread: 24, snow: 0.2 },
]

/** Woods: middle, reach and whether they are of spruce or of leaf. */
export const woods: readonly (readonly [x: number, z: number, rx: number, rz: number, broad: boolean])[] = [
  [962, 160, 38, 60, false], [962, 330, 36, 70, false], [944, 470, 34, 46, false], [874, 540, 26, 10, false], [888, 400, 14, 40, false],
  [1180, 260, 80, 70, false], [1300, 200, 90, 60, false], [1230, 400, 90, 50, false], [1350, 380, 50, 90, false], [1280, 590, 90, 50, false], [1160, 640, 50, 30, true],
  [1000, 712, 60, 18, true], [880, 716, 44, 20, true], [760, 800, 40, 30, true], [1080, 716, 50, 28, true], [1390, 640, 60, 50, true], [1330, 760, 50, 24, true],
  [528, 288, 22, 12, true], [500, 296, 12, 8, true], [10, 540, 34, 60, true], [26, 230, 26, 24, false],
]
/** Palms of the south, in the same measure. */
export const palms: readonly (readonly [number, number, number, number])[] = [[760, 956, 34, 10], [1010, 1010, 40, 14], [1180, 978, 50, 16], [1420, 950, 44, 16], [640, 1000, 26, 12]]

/** Rivers from the hills to the sea. */
export const rivers: readonly (readonly Point[])[] = [
  [[902, 262], [926, 292], [958, 306], [990, 330], [1008, 352]],
  [[896, 392], [924, 414], [950, 440], [986, 452]],
  [[884, 326], [872, 322], [862, 322]],
  [[1380, 300], [1336, 330], [1290, 352], [1262, 420], [1250, 470], [1230, 514]],
  [[1410, 520], [1350, 560], [1320, 620], [1340, 690], [1330, 760], [1312, 792]],
  [[1230, 700], [1180, 680], [1130, 670], [1104, 650], [1086, 656]],
  [[934, 760], [904, 730], [876, 700], [846, 684]],
  [[856, 786], [832, 760], [800, 746], [776, 738]],
  [[1040, 752], [1090, 752], [1140, 770], [1158, 792]],
  [[1330, 210], [1290, 170], [1262, 130], [1240, 90]],
  [[470, 292], [488, 306], [506, 318], [512, 336]],
]

export interface Town {
  id: string
  x: number
  z: number
  name: string
  side: 'left' | 'right' | 'above' | 'below'
  size: number
}
export const ravnhavn: Point = [840, 339]
export const fossavik: Point = [513, 340]
export const towns: readonly Town[] = [
  { id: 'hrafnfjord', x: ravnhavn[0], z: ravnhavn[1], name: 'Ravnhavn', side: 'right', size: 18 },
  { id: 'westreach', x: fossavik[0], z: fossavik[1], name: 'Fossavik', side: 'right', size: 17 },
  { id: 'kaupang', x: 884, z: 566, name: 'Kaupang', side: 'below', size: 16 },
  { id: 'fairs', x: 864, z: 97, name: 'The northern fairs', side: 'left', size: 16 },
]
/** Strange towns whose names nobody at home can spell. */
export const strange: readonly Point[] = [[1006, 672], [1112, 596], [1236, 514], [780, 690], [708, 784], [928, 836], [1160, 794], [1312, 792], [770, 926], [1100, 942], [1300, 922], [1006, 954]]

/** Roads over the sea, from Ravnhavn. */
export const westward: readonly Point[] = [[838, 329], [812, 333], [788, 337], [752, 342], [700, 352], [630, 346], [580, 356], [545, 358], [520, 346]]
export const southward: readonly Point[] = [[752, 344], [752, 400], [766, 470], [790, 536], [836, 572], [876, 572]]
export const northward: readonly Point[] = [[752, 340], [750, 280], [772, 214], [800, 160], [834, 112], [858, 98]]

export const labels: readonly { text: string; x: number; z: number; size: number; kind: 'realm' | 'sea' | 'small'; angle?: number; spread?: number; from?: number }[] = [
  { text: 'Nordheim', x: 918, z: 196, size: 30, kind: 'realm', angle: -1.24, spread: 0.1 },
  { text: 'Ostmark', x: 1262, z: 316, size: 40, kind: 'realm', angle: -0.04, spread: 0.5 },
  { text: 'Valdoria', x: 936, z: 738, size: 36, kind: 'realm', angle: 0.04, spread: 0.36 },
  { text: 'Sundara', x: 1070, z: 1012, size: 40, kind: 'realm', spread: 0.7 },
  { text: 'Westreach', x: 478, z: 206, size: 30, kind: 'realm', spread: 0.22 },
  { text: 'The Western Ocean', x: 440, z: 572, size: 38, kind: 'sea', angle: -0.09, spread: 0.3 },
  { text: 'The Cold Sea', x: 486, z: 88, size: 30, kind: 'sea', angle: 0.03, spread: 0.3 },
  { text: 'The Amber Sea', x: 1054, z: 442, size: 19, kind: 'sea', angle: -1.36, spread: 0.08 },
  { text: 'The Middle Sea', x: 1168, z: 896, size: 22, kind: 'sea', spread: 0.16 },
  { text: 'Hrafnfjord', x: 806, z: 322, size: 9, kind: 'sea', angle: -0.14, from: 1.25 },
  { text: 'Land seen by men', x: 186, z: 172, size: 15.5, kind: 'small' },
  { text: 'driven off their course', x: 186, z: 192, size: 15.5, kind: 'small' },
]
