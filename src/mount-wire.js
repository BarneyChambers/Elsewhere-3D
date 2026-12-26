import {armedVehicle} from './mount-core.js'
import {releaseMount} from './mount-aim.js'
import {dist2} from './geo.js'

// Only button states cross the client boundary. The server binds a fresh
// command to the seat it actually owns, irrespective of messages in flight.
export const mountButtons=['mountSight','mountAuto','mountCycle','mountLoad','mountFire','mountHeavy']
const triggers=['mountFire','mountHeavy']
const timeout=150
export function queueMountInput(g,next,prev,now){
  const i=next.input
  if(next.paused)return releaseMount(g)
  const v=armedVehicle(g)
  if(!v){
    if(g.gunner)releaseMount(g)
    for(const key of mountButtons)delete i[key]
    return
  }
  const prior=prev?.mount
  const carry=prior&&prior.id===v.id&&now<prior.expires
  if(prior&&!carry)releaseMount(g)
  const pulse=carry&&prior.pulse||{}
  for(const key of triggers)if(i[key]&&(!carry||!prev.input[key]))pulse[key]=true
  for(const key of ['mountCycle','mountLoad']){
    if(i[key])pulse[key]=true
    delete i[key]
  }
  next.mount={id:v.id,expires:now+timeout,pulse}
}

// Preserve a click shorter than a server tick, but never turn it into a
// held burst. A lost release must cut fire well before movement times out.
export function applyMountInput(g,controls,state,now){
  const m=controls.mount
  if(!m){
    if(controls.paused)releaseMount(g)
    return
  }
  if(controls.paused||now>=m.expires||armedVehicle(g)?.id!==m.id){
    for(const key of mountButtons){
      delete state[key]
      delete controls.input[key]
    }
    delete controls.mount
    releaseMount(g)
    return
  }
  if(m.pulse){
    Object.assign(state,m.pulse)
    m.pulse=null
  }
}

const kinds=['cannon','rotary','grenade','rocket']
const reports=['fw187','fw100','fw182','fw180']
const surfaces=['air','wall','ground','water','actor']
const cm=n=>Math.round(n*100)
const metres=n=>n/100
const history=.24
export function sampleMount(g,grid){
  const shots=g.mountTraces
  if(shots?.length&&g.time-shots.at(-1).time<=history)(grid.mounts??=[]).push(g)
}

// One small tail on ordinary world frames. It survives coalesced frames,
// costs nothing on quiet streets and never carries a target or victim id.
export function recordMount(g,context,batch,channel){
  const start=context.mountStart??=g.time
  const s=g.gunner
  if(s?.notice&&s.until>g.time&&armedVehicle(g)?.id===s.id)
    channel('mountNotice',[s.id,s.notice,s.until])
  if(!g.mountTraces&&!batch?.mounts)return
  const rows=[]
  const collect=shots=>{
    if(!shots)return
    for(let i=shots.length-1;i>=0&&rows.length<16;i--){
      const e=shots[i]
      if(e.time<=start||g.time-e.time>history)break
      if(e.time>g.time)continue
      rows.push([e.vehicle,Math.round(e.time*1000),kinds.indexOf(e.kind),surfaces.indexOf(e.surface),
        e.hits,e.kills,...e.a.map(cm),...e.b.map(cm)])
    }
  }
  collect(g.mountTraces)
  if(batch?.mounts)for(const other of batch.mounts){
    if(other!==g&&dist2(g.p,other.p)<=185**2)collect(other.mountTraces)
  }
  if(rows.length)channel('mountBursts',rows.sort((a,b)=>a[1]-b[1]),6400)
}

const count=n=>Number.isSafeInteger(n)&&n>=0
export function validBurst(row,time){
  if(!Array.isArray(row)||row.length!==12)return false
  const [id,t,k,s,hits,kills,...coords]=row
  return typeof id==='string'&&id.length>0&&id.length<=256&&count(t)&&Math.abs(time-t*.001)<.26&&
    count(k)&&k<kinds.length&&count(s)&&s<surfaces.length&&count(hits)&&count(kills)&&kills<=hits&&
    coords.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=2**39*100)&&
    Math.hypot(coords[3]-coords[0],coords[4]-coords[1],coords[5]-coords[2])<=22000
}

export function receiveMount(g,f,context){
  const note=f.mountNotice
  if(note&&note[0]===g.gunner?.id){
    g.gunner.notice=note[1]
    g.gunner.until=note[2]
  }
  if(!f.mountBursts)return
  const since=context.lastBurst??-1
  for(const [vehicle,t,k,s,hits,kills,...coords] of f.mountBursts){
    if(t<=since)continue
    const a=coords.slice(0,3).map(metres),b=coords.slice(3).map(metres)
    const kind=kinds[k],surface=surfaces[s],source=reports[k],heavy=k>=2
    const traces=g.mountTraces??=[]
    if(traces.length>=16)traces.shift()
    traces.push({vehicle,a,b,kind,surface,hits,kills,time:Math.min(g.time,t*.001)})
    context.lastBurst=Math.max(t,context.lastBurst??-1)
    g.sound(source,[a[0],a[2]],heavy?1:.72,a[1])
    // Effects only. The authoritative detonation has already changed the
    // population, inventory, nearby vehicles, windows and hearing state.
    const p=[b[0],b[2]],y=b[1]
    if(heavy&&surface!=='air'&&g.space.get(p))g.effects.showBlast(g,{p,y,source,fast:true})
    else if(surface==='wall')g.sound('clang',p,.39,y)
    else if(surface==='water')g.sound('splash',p,.51,y)
  }
}
