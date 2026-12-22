// Inland is +Z. Waypoints carry the road grade in metres above the fjord.
export const vik = { name: 'Vikstrand', x: 1160, z: 20, y: 2.4 }
export const iron = { name: 'Ironwood', x: 610, z: 1170, y: 92 }
export const landing = { x: vik.x, y: .88, z: -9 }
export const berth = { x: vik.x + 2.63, z: -9, yaw: 0 }
export const dock = { x: vik.x, z: -4, w: 2.6, d: 17, y: .78, h: .2 }
type Node = readonly [number, number, number]
const fork: Node = [205,520,56]
const pass: Node = [815,278,54]
export const roads: Node[][] = [
  [[0,380,34],[0,446,34],[71,491,49],fork],
  [fork,[301,470,69],[392,399,89],[497,376,98],[610,302,72],[702,326,68],pass,
    [904,199,39],[1010,173,29],[1108,99,14],[1160,70,6],[1160,20,2.4]],
  [fork,[263,610,72],[360,655,89],[388,765,110],[483,851,123],[527,971,111],
    [584,1044,102],[610,1110,92],[610,1170,92]],
  [pass,[869,413,83],[821,542,77],[854,682,101],[759,822,107],[749,952,118],
    [688,1060,99],[610,1110,92]],
]
export const seaLane = [[2.63,-4],[3,-86],[1162.63,-86],[1162.63,-9]] as const
export const stops = [
  ['fork','The Three Oars',201,512,'sign','The tarred oar points to Vikstrand. The iron-bound one leads uphill to Ironwood.'],
  ['kiln','Ashburn Camp',306,476,'kiln','Two charcoal burners left dry boards under the ash.'],
  ['widow','Widow’s Watch',389,392,'stone','A sailor cut nine names here. Only eight ships came home.'],
  ['broken','Broken Axle',500,383,'cart','A split wheel, a torn sailcloth and a few salvageable nails.'],
  ['sheep','Shepherd’s Fold',699,319,'camp','The shepherd offers supper for news from the road.'],
  ['gate','Wind Gate',821,272,'sign','Inland by the high road for iron. Follow the gulls downhill for salt.'],
  ['nets','Netmakers’ Rest',1007,166,'rack','Spare fishing line hangs beneath the net weights.'],
  ['salt','Salt Cache',1113,105,'cache','An oilskin still keeps the salt dry.'],
  ['wolf','Wolf Cairn',257,614,'stone','An iron wolf guards the old boundary. A coin lies beneath its paw.'],
  ['pine','Fallen Pine',365,649,'logs','A forester has marked the loose timber for travellers.'],
  ['hearth','Hearth in the Pass',382,770,'camp','A pot of barley stew still hangs over warm coals.'],
  ['cart','Ore Spill',489,845,'cart','A wagon lost some of its cargo on the descent.'],
  ['black','Black Kilns',520,974,'kiln','A charcoal burner shows you the steep cut to the mine.'],
  ['bell','The Silent Bell',878,410,'stone','The bell is gone. The miners still leave silver here.'],
  ['high','High Fell Refuge',846,686,'camp','A dry bench and a meal, left by the previous party.'],
  ['trail','Sawyers’ Yard',766,826,'logs','These planks carry the stamp of Ironwood.'],
  ['thief','Raven’s Hoard',742,948,'cache','A raven’s nest conceals a merchant’s silver.'],
  ['last','Last Sledge',695,1066,'cart','Abandoned runners, still bound with usable iron.'],
] as const
export const sites = stops.map(([id,name,x,z,kind,story]) => ({id,name,x,z,kind,story}))
export type Site = typeof sites[number]

const segments = roads.flatMap(path => path.slice(1).map(([x,z,y],i) => {
  const [a,b,c] = path[i]!
  const dx=x-a, dz=z-b
  return {a,b,c,dx,dz,dy:y-c,inv:1/(dx*dx+dz*dz),
    left: Math.min(x,a)-32, right: Math.max(x,a)+32,
    bottom: Math.min(z,b)-32, top: Math.max(z,b)+32}
}))
export function road(x:number,z:number) {
  let distance=Infinity, level=0, offsetX=0, offsetZ=0
  if(x>=-32 && x<=1192 && z>=-12 && z<1203)
    for(const s of segments) {
      if(x<s.left || x>s.right || z<s.bottom || z>s.top) continue
      const u=x-s.a, v=z-s.b
      const t=Math.min(1,Math.max(0,(u*s.dx+v*s.dz)*s.inv))
      const d=(u-t*s.dx)**2+(v-t*s.dz)**2
      if(d<distance){ distance=d; level=s.c+t*s.dy; offsetX=u-t*s.dx; offsetZ=v-t*s.dz }
    }
  return {distance:Math.sqrt(distance),level,offsetX,offsetZ}
}
function ease(v:number) {
  const t=Math.max(0,Math.min(1,v))
  return t*t*(3-2*t)
}
export function graded(x:number,z:number,h:number) {
  if(x< -32 || x>1280) return h
  if (Math.abs(x)<7 && z>205 && z<246) {
    const blend=ease((z-205)/9)*ease((246-z)/9)*(1-ease((Math.abs(x)-2)/5))
    h+=(33.12+(z-214)*.244-h)*blend
  }
  const r=road(x,z)
  if(Math.abs(x)<32 && z<410) {
    // Keep the spring and its bed intact uphill of the existing waterfall.
    const bed=34+10*(1-ease((z-324)/67))
    return h+(bed-h)*ease((z-310)/16)*(1-ease((Math.abs(x)-3)/9))
  }
  if(r.distance<32) h+=(r.level-h)*(1-ease((r.distance-10)/22))
  const shore=Math.max(Math.abs(x-vik.x),Math.abs(z-vik.z))
  if(shore<98) {
    const beach=z<4 ? .88+(z-4)*.32 : Math.min(vik.y,.88+(z-4)*.16)
    h+=(Math.max(-8,beach)-h)*(1-ease((shore-40)/58))
  }
  const fell=Math.hypot(x-iron.x,z-iron.z)
  if(fell<98) h+=(iron.y-h)*(1-ease((fell-42)/56))
  return h
}
export function reserved(x:number,z:number) {
  return Math.hypot(x-vik.x,z-vik.z)<33 || Math.hypot(x-iron.x,z-iron.z)<38 ||
    sites.some(p=>Math.abs(p.x-x)<4 && Math.abs(p.z-z)<4)
}

export type House = {x:number;z:number;w:number;d:number;h:number;style:'fish'|'log';yaw:number}
function homes(place:typeof vik, style:House['style'], lots:number[][]):House[] {
  return lots.map(([dx=0,dz=0,w=5,d=6,h=3,yaw=0])=>
    ({x:place.x+dx,z:place.z+dz,w,d,h,yaw,style}))
}
export const houses = [
  ...homes(vik,'fish', [[-11,0,6,9,3.3,.11],[10,1,5,8,2.75,-.12],[-18,9,5,7,2.5,.23],
    [17,10,6,8,3.45,-.3],[-7,13,6.4,7,3,-.16],[7,17,5,7,2.85,.25],[-23,0,4,7,2.4],
    [-17,20,6,8,2.85,.18],[17,21,7,9,3.3,-.25],[-5,25,6,8,3.45,.12]]),
  ...homes(iron,'log',[[-11,-9,8,6,2.8,-.14],[13,-8,8,7,3.35,.23],[-16,5,7,9,3,.16],
    [15,6,8,8,3.1,-.18],[-10,16,7,6,2.65,-.27],[10,17,6,8,3.1,.18],
    [-22,-9,6,8,2.75,-.2],[24,-5,6,8,2.65,.19],[6,-22,7,8,3.2,2.95]]),
]
// Collision is owned by the tile containing the centre, including on seams.
export const solids = [
  {...dock,yaw:0},
  ...[603.7,606.85].flatMap(x => [1157.4,1162.35].map(z =>
    ({x,z,w:.23,d:.23,h:2.8,y:93.4,yaw:0}))),
  {x:1157.35,z:20.24,w:1.4,d:1.25,h:1.35,y:3.075,yaw:0},
  {x:605.7, z:1169.25, w:.78, d:.55, h:.83, y:92.415, yaw:0},
  {x:607, z:1180.3, w:2.2, d:1.2, h:.83, y:92.415, yaw:0},
  {x:1152.8, z:21, w:.3, d:3.5, h:2.1, y:3.45, yaw:0},
  ...[[1165,14.17],[1156,23.17],[616,1170.17]].map(([x=0,z=0])=>
    ({x,z,w:3.45,d:.73,h:1,y:(x>1000?vik.y:iron.y)+.5,yaw:0})),
  ...[[604,1171],[601,1173]].map(([x=0,z=0])=>({x,z,w:2,d:2.4,h:2.5,y:93.25,yaw:0})),
  ...[615.6,618,602.6].map(x=>({x,z:1159.4,w:1.3,d:2.76,h:.91,y:92.45,yaw:0})),
  ...houses.map(h=>({...h,y:(h.style==='fish'?vik.y:iron.y)+h.h/2})),
  ...[-1,1].map(side=>({x:iron.x+side*3.6,z:1193,w:4,d:11,h:5,y:94,yaw:0})),
  {x:iron.x,z:1199,w:11,d:1.6,h:6,y:94,yaw:0},
  {x:iron.x,z:1193,w:4,d:11,h:2,y:96,yaw:0},
]
