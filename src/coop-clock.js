import {coolExpiry} from './food/freshness.js'
import {batteryMinutes,settleFridge,stationLead,stationMinutes} from './household.js'
import {shelterDelay} from './shelter-care.js'
import {rackLeft,rackMinutes} from './camp/rack-time.js'

// Only called for a validated private save or the guest's own live state.
// Carry the time remaining into an older room. Forward jumps keep their
// absolute dates, so time spent away still ages food and unattended camps.
export function rewindPrivate(g,clock,previous,publicStock){
  const before=g.clock
  // The two simulations can run a fraction of a tick apart. If the host
  // progressed normally and we're at most one sample ahead, only bound a
  // newly started timer. Moving every deadline on each jittering packet
  // would burn fuel twice. A handoff, sleep or older host is a real jump.
  const correction=previous!==undefined&&previous<=clock&&before-clock<=clock-previous
  const remaining=until=>Math.max(0,clock+(until-before))
  // Subtracting two late-campaign timestamps can leave a few extra bits
  // of a minute. Use the same upper bound as the native reader.
  const due=(until,end)=>Math.min(correction?until:remaining(until),until<=before?clock:end)
  for(const s of g.shelter||[])if(s.stage!==3)
    s.next=Math.max(Number.EPSILON,due(s.next,clock+shelterDelay(s.stage)))
  for(const key in g.hearths)g.hearths[key]=due(g.hearths[key],clock+420)
  for(const key in g.floorSupply)g.floorSupply[key]=due(g.floorSupply[key],clock+stationMinutes+stationLead)
  if(correction)return

  const w=g.wellbeing
  if(w){
    for(const key of ['protein','starch','produce','until'])w[key]=remaining(w[key])
    if(!w.until)w.focus=''
  }
  const shoals=g.harvest.shoals
  for(const key in shoals)shoals[key]=remaining(shoals[key])
  // An unloaded fridge can still owe credit for time on the previous
  // supply. Settle it once, before translating the unit and its contents.
  for(const [key,unit] of Object.entries(g.fridges)){
    settleFridge(g,key)
    unit.checked=remaining(unit.checked)
    if(unit.station!==undefined)unit.station=Math.min(remaining(unit.station),unit.checked+stationMinutes+stationLead)
    if(unit.backup!==undefined)unit.backup=Math.min(remaining(unit.backup),unit.checked+batteryMinutes)
  }
  const shift=(dates,minimum)=>{
    for(const id in dates)dates[id]=coolExpiry(dates[id],clock-before,minimum)
  }
  shift(g.perishable)
  // A guest can harvest beyond the streamed host ring. Only these
  // pending public rows appear in the private file. A live client also
  // has confirmed host rows, which already use the correct calendar.
  const pending=key=>!g.space||g.coopDirty?.stock.has(key)
  for(const key in g.storedExpiry){
    if(!publicStock(g,key))shift(g.storedExpiry[key])
    // Peer stock cannot predate minute zero. Batches that expired
    // before day one merge into one stale portion at that boundary.
    else if(pending(key))shift(g.storedExpiry[key],0)
  }
  const regrowth=g.harvest.regrowth
  for(const key in regrowth)if(pending(key)||!publicStock(g,key))regrowth[key]=remaining(regrowth[key])
  for(const b of g.structures){
    if(b.type==='plot'&&Number.isFinite(b.created))b.created+=clock-before
    if(b.type!=='fire')continue
    let until=remaining(b.until)
    if(b.rack){
      const r=b.rack
      const left=rackLeft(g,b),duration=rackMinutes(r.id,r.n)
      // A cold rack stops when quenched. Its two dates can both precede
      // day one after the move. Keep their gap while staying cold, or a
      // completed tray can unexpectedly need a second fire.
      until=Math.max(until,Math.min(clock,duration-left))
      r.end=Math.max(duration,Math.min(clock,until)+left)
    }
    b.until=until
  }
}
