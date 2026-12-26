import {hash} from '../geo.js'
import {items} from '../items.js'
import {esc} from '../icons.js'
import {phrase} from '../message-format.js'
import {canWear,withinReach} from '../vicinity.js'
import {packAction} from '../server-actions.js'
import {wornSlots} from '../wardrobe/loadout.js'
import {searchedWardrobe} from './packing.js'

// Only offer an explicit swap. Empty mounts already have Take and equip.
// Include both fabric selections and the old garment in the confirmation.
// A neighbouring row disappearing need not invalidate a different swap.
function swap(g,f,id){
  const home=searchedWardrobe(g,f)
  if(!home||!Object.hasOwn(items,id))return
  const {source}=home,slot=items[id].slot,old=g.equip[slot],n=g.cache[source.id][id]
  if(!wornSlots.includes(slot)||!n||old===id||!g.bag[old]||!canWear(g,id))return
  if(g.room!==g.space.room(g.p,g.y)||!withinReach(g,source,g.room))return
  const found=g.storedFabrics?.[source.id]?.[id],worn=g.fabrics?.[old]
  const mark=hash(JSON.stringify([source.id,id,n,found?.color,found?.pattern,old,worn?.color,worn?.pattern]))
  return {source,id,old,key:id+'.'+mark.toString(36)}
}

export function swapButton(g,f,id){
  const offer=swap(g,f,id)
  if(!offer)return ''
  const wear=phrase('household.wear','Wear')
  const note=phrase('household.wearOne','{item} · Keep {old} in your pack',{item:items[id].name,old:items[offer.old].name})
  return '<button type="button" class="wearSet" data-do="pressWear:'+esc(offer.key)+'"><strong>'+esc(wear)+'</strong>'+
    '<span dir="auto">'+esc(note)+'</span></button>'
}

// Dedicated play has a sequence acknowledgement. Peer play already has
// pending receipts. Neither should equip a garment before it is granted.
const waiting=new WeakMap()
function pending(g,online){
  const prior=waiting.get(g)
  if(prior&&prior.peer===online?.replica&&(prior.peer.ack??0)<prior.seq)return true
  if(prior)waiting.delete(g)
  const queued=g.coopWorld?.pending
  if(queued)for(const request of queued.values())if(request.mode==='wear'||request.mode==='outfit')return true
  return false
}

export function pressWear(app,draw,key){
  if(app.panelId!=='loot'||typeof key!=='string'||app.data?.fitting!=='wardrobe')return false
  const {game:g,online,data:f}=app
  const offer=swap(g,f,key.split('.')[0])
  if(!offer||offer.key!==key){
    g.message(phrase('household.changed','Check the wardrobe and your worn gear again.'))
    draw(app)
    return false
  }
  if(pending(g,online)){
    g.message(phrase('household.wait','Waiting for the previous outfit change.'))
    return false
  }
  const {id,source}=offer
  if(g.serverReplica||online?.dedicated){
    if(!online?.dedicated||!online.command(packAction('wear',id,source,true))){
      g.message(phrase('household.reconnect','Reconnect to change your outfit.'))
      return false
    }
    if(online.replica)waiting.set(g,{peer:online.replica,seq:online.seq})
    return true
  }
  const moved=g.wearFrom(source,id)
  if(!moved){
    if(pending(g,online))g.message(phrase('household.pending','Waiting for the garment.'))
    return false
  }
  if(!Object.keys(g.cache[source.id]||{}).length)app.resume()
  else draw(app)
  return true
}
