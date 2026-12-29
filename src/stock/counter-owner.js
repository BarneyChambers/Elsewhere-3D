import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {viewWorldKey} from '../../Elsewhere/app/view-link.js'
import {resolveRole as lookup} from '../../Elsewhere/src/world-depth/resolve.js'
import {readResolveRole} from '../../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../saves.js'
import {soloCounter,ledgerBuyer,counterSeat} from '../world-depth/cash/client/bind.js'
import {localCounter,marketDay} from '../trade.js'
import {costOf} from './prices.js'

const owners=new WeakMap()
const retained=new WeakSet()
const deny=reason=>({ok:false,reason})
export const retainedMarket=g=>retained.has(g)

// Game owns the solo survivor. Capture the verified worker start and the
// independently checked game gitlink once. Never infer either from a shop.
export function openCounterOwner(g,start,files){
  if(!soloCounter(g)||owners.has(g)||retained.has(g))return
  if(!files&&!('generator' in start)&&!('planKey' in start)){
    retained.add(g)
    return
  }
  owners.set(g,deny('version_conflict'))
  const {atlasPin,release}=files??{}
  if(release?.format!==gameFormat||release.generator!==GENERATOR_ID||
    !/^[a-f0-9]{40}(?:-modified)?$/.test(release.source)||
    files.build!==release.build||files.build!==undefined&&!/^[a-f0-9]{64}$/.test(files.build)||
    start.generator!==release.generator||start.seed!==g.seed||
    !/^[a-f0-9]{40}$/.test(atlasPin)||release.atlas!==atlasPin||
    start.planKey!==viewWorldKey(start.seed,start.generator))return
  const {seed,planKey}=start,{mode,nonce}=g
  const pair=Object.freeze({game:release.source,atlas:release.atlas,pin:atlasPin,generator:release.generator})
  const version=Object.freeze({format:release.format,...files.build&&{build:files.build}})
  const payer=JSON.stringify([planKey,mode,nonce])
  owners.set(g,{pair,version,planKey,seed,mode,nonce,payer,sites:new WeakMap()})
}

export const verifiedCounterOwner=g=>!!owners.get(g)?.sites

// Consume the worker's original placement at integration. Retain only the
// resolved immutable receipt, never the caller's proposed position or ID.
export function acceptCounterSites(g,sector){
  const host=owners.get(g)
  if(!host?.sites||sector.seed!==g.seedInt)return
  const {seed,planKey,pair}=host
  for(const f of sector.containers){
    const origin=f.counterPlacement
    if(!f.counter||origin?.seed!==seed||origin.generatorId!==pair.generator)continue
    let receipt=origin.receipt
    if(origin.plan){
      const input={planKey,schema:1,role:'counter',entity:f.id,level:0,slot:0}
      const answer=readResolveRole({planKey,revision:0},input,{pair,world:origin,plan:origin.plan,lookup})
      if(!answer.ok)continue
      receipt=answer.receipt
    }
    if(receipt?.planKey!==planKey||receipt.schema!==1||receipt.role!=='counter'||
      receipt.entity!==f.id||receipt.siteId!==(f.room||f.id)||receipt.level!==0||receipt.slot!==0||
      !Array.isArray(receipt.at)||receipt.at.length!==3)continue
    host.sites.set(f,{sector,at:receipt.at.slice(),siteId:receipt.siteId,
      identity:Object.freeze({planKey,schema:receipt.schema,role:receipt.role,entity:receipt.entity,slot:receipt.slot})})
  }
}

export function counterQuote(g,counter,ticket,item,quantity){
  const host=owners.get(g)
  if(!host)return deny('missing_provider')
  if(host.reason)return host
  if(!ledgerBuyer(g)||g.dead||g.trainTrip||g.seed!==host.seed||
    g.nonce!==host.nonce||g.mode!==host.mode)return deny('access_denied')
  const site=host.sites.get(counter)
  if(!site||site.sector!==g.space.sectors.get(site.sector.key)||
    site.identity.entity!==counter.id||site.siteId!==(counter.room||counter.id)||
    site.at[0]!==counter.p[0]||site.at[1]!==counter.y||site.at[2]!==counter.p[1])return deny('binding_conflict')
  const active=localCounter(g)
  if(active!==counter)return deny('access_denied')
  const current=marketDay(g,active)
  if(!ticket?.shelf||ticket.day!==current.day||ticket.float!==current.float||
    Object.keys(current.shelf).length!==Object.keys(ticket.shelf).length||
    Object.keys(current.shelf).some(k=>current.shelf[k]!==ticket.shelf[k]))return deny('market_day_conflict')
  const {pair,seed,version}=host,seat=counterSeat(g)
  const payer=seat?JSON.stringify([host.planKey,g.mode,g.nonce,seat]):host.payer
  return {ok:true,ticket:current,context:{pair,seed,payer,version,identity:site.identity,target:site.identity.entity,
    authority:'host',access:active===counter,reason:'purchase',price:costOf(item)*quantity}}
}
