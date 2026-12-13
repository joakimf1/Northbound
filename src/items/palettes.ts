// Pigment, contrasting inlay, timber, metal and cosmetic wear. Names are save IDs.
export const palettes = {
  Fjord: ['#1e4d71','#dbd0b0','#5b392a','#8fa2b2',.14],
  Pine: ['#23533d','#d99d44','#b7844a','#7d7368',.24],
  Ember: ['#882e22','#ecc16b','#683523','#a38268',.34],
  Frost: ['#d5d9cd','#24526a','#ab9372','#b0bec7',.06],
  Raven: ['#232434','#bdaf90','#483329','#737a85',.19],
  Heather: ['#623956','#e0bda2','#855843','#a69a9a',.08],
  Birch: ['#ead5a3','#34362a','#ca9d68','#999a8d',.28],
  Tide: ['#186263','#dbdda9','#704932','#80969a',.21],
  Sun: ['#cb8123','#742b21','#97572d','#ab8f69',.1],
  Moss: ['#4d572a','#dcba76','#735031','#84816e',.42],
  Storm: ['#424f67','#c3ccd2','#544439','#818997',.32],
  Madder: ['#70222c','#ead5ad','#7e422c','#998681',.12],
  Copper: ['#974b2f','#282c2b','#a86d40','#b17e60',.25],
  Midnight: ['#172f44','#dda854','#473328','#707981',.04],
} as const
export type Pattern = keyof typeof palettes
export type Finish = 'Original' | Pattern
export const finishNames: Finish[] = ['Original', ...Object.keys(palettes) as Pattern[]]
