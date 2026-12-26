import {dist2} from './geo.js'

// Reserve most of each seat's eight slots for reports and lures. A
// scatter of debris or several simultaneous fuses may replace a quieter
// incidental hit, never the shot or blast that produced it. Keep the last
// explicit alarm intact for wildlife and instruments.
export function impactNoise(g,p,y,radius,source,height){
  const sounds=g.horde?.sounds
  if(g.serverReplica||!sounds)return
  const list=sounds.events
  let active=0,taps=0,weak=-1,value=Infinity
  for(let i=0;i<list.length;i++){
    const e=list[i]
    if(e.until<=g.time)continue
    active++
    if(!e.impact)continue
    taps++
    if(g.time-e.at<.11&&e.radius>=radius&&Math.abs(e.y-y)<1&&dist2(e.p,p)<.5**2)return
    const weight=e.radius*(e.until-g.time)
    if(weight<value){value=weight;weak=i}
  }
  const duration=.48
  if(taps>=3||active>=8){
    if(weak<0||value>=radius*duration)return
    list.splice(weak,1)
  }
  const e=sounds.emit(g,p,radius,duration,false,y,source?.vehicle)
  e.impact=true
  // Traced rounds and panes have a known point of contact. Let the
  // report and the surface sound travel from their separate origins.
  if(height!=null){e.propagates=true;e.height=height}
  if(source?.world)e.world=true
  if(source?.instigator)e.instigator=source.instigator
  if(source?.squad)e.squad=source.squad
  return e
}

// Use the final intercepted ray. The mix supplies a separate surface
// contact for these rounds. A body, a projectile still in flight or a
// ray ending in open air has no impact on the scenery behind it.
export function shotImpact(g,fx,origin=g){
  const {surface,point,id}=fx
  if(!point||id==='fw188'||id==='fw189'||g.serverReplica)return
  const radius=surface==='wall'?12:surface==='water'?8:surface==='ground'?5:0
  if(!radius||dist2(origin.p,point.p)+(origin.y-point.y)**2<4**2||!g.space.get(point.p))return
  const y=surface==='wall'?Math.max(point.y-1.21,g.space.ground(point.p,point.y-.91)):point.y
  impactNoise(g,point.p,y,radius,null,point.y)
}
