import {add,sub,unit,facing,dist,dist2,dot,random,hash} from './geo.js'

// Walking distance in metres on the local map. Switching regions never
// silently abandons the objective the player is working on.
const radioRange=2000
export function remoteSignal(g){
  if(g.mode!=='survival'||g.flight||g.mission?.phase>=4)return null
  const m=g.mission
  const p=m?.phase===0&&m.cachePos?m.cachePos:m?.tower
  if(p&&dist2(g.p,p)<=radioRange**2)return null
  return {p,retune:!m||m.phase<2}
}

function mastSite(g,r,forward){
  const s=g.space
  let reserve
  for(let i=0;i<36;i++){
    const dir=i<24?facing(g.camYaw+r(-.61,.61)):facing(r(-Math.PI,Math.PI))
    const q=s.safeSpot(add(g.p,dir,r(80,132)),2.31,true,14)
    if(!q)continue
    // Keep the mast clear of the highway and reject steep cuts.
    const h=s.height(q)
    if([[1,0],[-1,0],[0,1],[0,-1]].some(v=>{
      const side=add(q,v,1.26)
      return !s.get(side)||s.water(side)||Math.abs(s.height(side)-h)>.42
    }))continue
    const road=s.road(q)
    if(!road||road.d>8.4)return q
    if(!reserve&&road.d>5.4)reserve=q
  }
  return reserve||s.safeSpot(add(g.p,forward,47),1.5,true,40)
}

export function siteRelay(g){
  const s=g.space,previous=g.mission
  const forward=facing(g.camYaw),r=random(hash(g.seed,g.nonce))
  const tower=mastSite(g,r,forward)
  if(!tower)return false
  // A searched cache keeps its contents and the bonus is never issued
  // twice. Until both parts are found the journal points to local loot.
  const claimed=previous&&(previous.claimed||Object.hasOwn(g.cache,previous.cache))
  const equipped=!!(g.bag.cell&&g.bag.fuse)
  let cache
  if(!claimed&&!equipped){
    const score=f=>dist(f.p,g.p)+(1-dot(forward,unit(sub(f.p,g.p))))*28
    cache=s.nearby(g.p,'containers',75).filter(f=>!f.room&&!Object.hasOwn(g.cache,f.id)&&
      !['woodland','berry','crops'].includes(f.kind)&&dist2(f.p,g.p)>5**2&&!s.water(f.p))
      .sort((a,b)=>score(a)-score(b))[0]
    if(!cache){
      const p=s.safeSpot(add(g.p,forward,11),.44,true,24)||s.safeSpot(g.p,.44,true,70)
      if(!p)return false
      cache={p,kind:'crate',id:'signal/box',name:'Relay supplies',y:s.height(p)+.4}
    }
  }
  if(previous){
    if(previous.cache==='signal/box'&&!Object.hasOwn(g.cache,previous.cache)){
      g.drops=g.drops.filter(d=>d.id!==previous.cache)
    }
    if(g.marker&&[previous.cachePos,previous.tower].some(p=>p&&dist2(g.marker,p)<.04)){
      g.marker=g.route=g.directions=null
    }
  }
  if(cache?.id==='signal/box')g.drops.push(cache)
  g.mission={phase:equipped?1:0,cache:cache?.id,cachePos:cache?.p,cacheName:cache?.name,
    tower,y:s.height(tower),timer:60,claimed:!!claimed}
  return true
}

export function retune(g){
  if(!remoteSignal(g)?.retune||g.dead)return false
  if(g.swimming||!siteRelay(g)){
    g.message('Move to open ground on land to tune the radio',4)
    return false
  }
  g.reindex()
  g.updateContext()
  g.log('Tuned to a local relay near '+(g.street||g.town)+'.')
  g.sound('radio')
  g.message('Local signal found · '+g.objective().title,4)
  g.onSave()
  return true
}
