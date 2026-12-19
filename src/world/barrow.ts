import type { GameState } from '../save/session.ts'
import { ravenbite } from '../items/armoury.ts'
import { bautaStone } from './routes.ts'

const relic='ravnhavn:barrow/ravnebitt'
export const barrowHome={x:bautaStone.x+1.3,z:bautaStone.z+2.5}
type Spot={x:number;z:number}

// The axe waits for the player even if the pack was full when the warden fell.
export function barrow(game:GameState) {
  const near=(p:Spot)=>Math.hypot(p.x-bautaStone.x,p.z-bautaStone.z)<3.1
  function state() {
    const saved=game.deltas.get(relic)
    if (saved==='claimed'||saved==='open')return saved
    const h=game.clock.date.hour
    return h>=21 || h<5 ? 'awake' : 'asleep'
  }
  function claim(p:Spot){
    if(!near(p) || state()!=='open')return
    if(!game.bag.inventory.addAll({item:ravenbite,count:1}))return 'Make room for the axe, then try again.'
    game.deltas.set(relic,'claimed')
    return 'Ravnebitt · The silver ravens on the axe catch the light. Your parry lasts a little longer.'
  }
  return {
    state, claim,
    defeat(){ if (state()==='awake')game.deltas.set(relic,'open') },
    hint(p:Spot){
      if(!near(p))return ''
      switch(state()){
        case 'claimed':return ''
        case 'open':return 'N · Take Ravnebitt from the memorial stone'
        case 'awake':return 'The draug guards Ravnebitt · Draw a blade and guard with B'
        case 'asleep':return 'Two ravens cut into the stone · Return between 21:00 and 05:00'
      }
    },
  }
}
