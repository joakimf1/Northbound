import type { GameState } from '../save/session.ts'
import { lines, patrolled, run, safe, shortage, wanted } from '../economy/caravans.ts'

/** Spoken at the watch, the market and the two outposts. No stale rumour queue. */
export function roadNews(g:GameState) {
  if(shortage(g,'fish'))return 'Runa is rationing supper. Take dried fish to Ironwood. Six in store will put the full shift back to work.'
  if(shortage(g,'salt'))return 'The salt cart never reached Vikstrand. Torleif is buying salt at the quay.'
  if(shortage(g,'iron'))return 'No iron for the boatyard today. Eirik needs bars for the rivets in Ravnhavn.'
  if(wanted(g))return 'The watch has your description. Word travels fast on these roads.'
  const danger=lines.find(l=>!safe(g,l)&&!patrolled(g,l)&&!run(g,l)?.passed)
    ??lines.find(l=>!safe(g,l)&&!patrolled(g,l))
  if(!danger)return 'The roads are quiet. The last drivers came through without trouble.'
  const where={salt:'above the falls',fish:'by High Fell Refuge',iron:'near the Hearth in the Pass'}
  return 'Raiders spotted '+where[danger.id]+'. The watch offers nine silver to clear the '+danger.name.toLowerCase()+'.'
}
