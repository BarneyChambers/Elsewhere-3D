import {hash} from './geo.js'
import {Space} from './space.js'
import {stockFor} from './local-stock.js'
import {specialtyFor} from './stock/specialties.js'
import {withinReach} from './vicinity.js'

export function parcelSurvivor(g){
  return g?.space instanceof Space&&g.ready&&g.mode==='survival'&&!g.coopWorld&&!g.coopLive&&
    !g.parcelReaders&&!g.serverReplica&&!g.replica&&!g.guest&&g.seatId==null&&g.roadSeat==null&&
    !g.dead&&g.health>0&&!g.swimming&&!g.seat&&!g.support&&!!g.cache
}

export function parcelFitting(f,id,seed){
  return f?.room===id&&f.kind==='parts'&&f.fitting==='rack'&&f.business==='post_office'&&
    !f.pickup&&!f.counter&&!f.storage&&!f.vehicle&&!f.reserve&&!f.stall&&!f.post&&
    !f.stockId&&!f.story&&specialtyFor(f)==='sorting'&&
    stockFor(f,seed).parcel===1&&stockFor(f,seed,10).parcel===1
}

// Read only a searched, loaded public fitting in the player's own room.
// The private role survey never runs from a menu. A journal delivery,
// skill-only roll or parcel on display is a different source.
export function parcelOffice(g,f){
  if(f?.business!=='post_office'||f.fitting!=='rack'||!f.room||!parcelSurvivor(g)||
    !Object.hasOwn(g.cache,f.id)||g.cache[f.id]?.parcel!==1||g.mission?.cache===f.id||
    g.seedInt!==hash(g.seed))return
  const tile=g.space.get(f.p)
  if(!tile||tile.seed!==g.seedInt||!withinReach(g,f))return
  const matches=tile.containers.filter(c=>c.id===f.id)
  if(matches.length!==1||matches[0]!==f||!parcelFitting(f,f.room,g.seedInt))return
  const rooms=tile.rooms.filter(r=>r.id===f.room)
  if(rooms.length===1&&rooms[0].business==='post_office'&&!rooms[0].level&&rooms[0].name?.trim())
    return rooms[0].name
}
