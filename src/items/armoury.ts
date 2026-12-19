// Metres in the grip frame. +Y runs along the haft, -Z toward the edge.
export const armoury = {
  'northbound:bearded-axe': { name:'Bearded axe', family:'axe', weight:1.05, tip:.62, start:.43 },
  'northbound:dane-axe': { name:'Dane axe', family:'twoHandedAxe', weight:1.65, tip:1.19, start:.93 },
  'northbound:hunting-spear': { name:'Hunting spear', family:'spear', weight:1.85, tip:1.54, start:1.26 },
  'northbound:javelin': { name:'Throwing spear', family:'spear', weight:.78, tip:.94, start:.76 },
  'northbound:ravenbite': { name:'Ravnebitt', family:'axe', weight:1.12, tip:.68, start:.47 },
} as const
export type Arm = keyof typeof armoury
export const twoHands = (id?: string) => id==='northbound:dane-axe' || id==='northbound:hunting-spear'
export const javelin = 'northbound:javelin'
export const ravenbite = 'northbound:ravenbite'
