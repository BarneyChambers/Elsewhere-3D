import {add,at,blocksWalk,centerBox,dist2,dot,hits,inShape,normal,segments,segDist2,street,sub,width} from './geo.js'
import {approaches,lights} from '../Elsewhere/src/traffic-rules.js'
import {T} from './mesh.js'
import {planJunctions,touchesJunction} from './junctions.js'

// The Elsewhere node marks an intersection of centre lines. Roads can be
// continuous through it, end on it, or be split into two independent ways.
export function signalPlan(node,fs,junctions){
  junctions??=planJunctions(fs,centerBox(node.p[0],node.controls?34:26))
  const fan=junctions.find(j=>j.arms&&dist2(j.centre,node.p[0])<.25&&j.arms.some(a=>a.fan))
  const box=centerBox(node.p[0],fan?35:node.controls?34:26)
  const roads=[],ways=[],areas=[],keepOut=[],walks=[]
  for(const f of fs){
    if(!hits(f.box,box)||f.tags.tunnel)continue
    const t=f.tags
    if(f.kind==='line'&&(f.roadAnchor||f.boarding||f.pavement))walks.push(f)
    if(f.kind==='area'&&(t.building||t.natural==='water'||t.waterway))areas.push(f)
    if(f.kind==='point'&&(f.cycleSign||t.entrance||t.natural==='tree'||t.amenity||t.highway==='street_lamp'||t.highway==='bus_stop'||t.highway==='crossing'))keepOut.push(f.p[0])
    if(f.kind!=='line'||!street(t)&&!t.railway&&t.highway!=='track'&&!t.waterway)continue
    const w=width(t)*.5
    segments(f,box,(a,b)=>roads.push({a,b,w}))
    if(t.highway)ways.push(f)
  }
  const posts=[],margins=walks.some(f=>f.pavement)?[.74,1.14,1.56,2.35]:[.74,1.14,1.56]
  const served=fan&&new Set()
  for(const approach of approaches(node,ways)){
    const {span,group,timing}=approach
    const arm=fan?.arms.find(a=>dot(a.u,approach.u)>.998)
    // The atlas orders wider approaches first. Both heads on a single
    // stop line must display that same through phase, never opposite cues.
    const shared=arm?.branch
    if(shared&&served.has(shared))continue
    if(shared)served.add(shared)
    const {origin,u,w}=shared||approach
    const axis=normal(u)
    // A splitter can push the first usable kerb beyond the usual 16 m.
    const stop=shared?shared.line:arm?dot(sub(add(arm.origin,arm.u,arm.line),origin),u):0
    const start=Math.max(3.7,Math.min(26,stop-2)),end=Math.min(29,Math.max(16,start+6),span-.6)
    // Walk back from the junction on the kerb of the inbound lane. Test
    // every road at skew junctions. A blocked corner may have no safe site.
    for(const side of [-1,1]){
      let found=false
      for(let s=start;s<=end&&!found;s+=.4){
        const line=add(origin,u,s)
        for(const margin of margins){
          const p=add(line,axis,side*(w+margin))
          if(shared&&dist2(p,node.p[0])>34**2)continue
          if(roads.some(r=>segDist2(p,r.a,r.b)<(r.w+.56)**2))continue
          if(walks.some(f=>blocksWalk(f,p,.56,.24)))continue
          if(touchesJunction(junctions,p,.56))continue
          if(keepOut.some(a=>dist2(a,p)<1.28**2)||posts.some(a=>dist2(a.p,p)<1.55**2))continue
          if(areas.some(f=>inShape(p,f)||f.p.some((a,i)=>segDist2(p,a,f.p[(i+1)%f.p.length])<.55**2)))continue
          posts.push({p,u:axis,group,timing,id:node.id})
          found=true
          break
        }
      }
      if(found&&!shared)break
    }
  }
  return posts
}

export function signalHead(tile,p,u,y,timing){
  const m=tile.base,n=tile.near,v=normal(u)
  const colour=0x1b2427
  m.box(p,y+2.397,.469,1.264,.302,colour,T.metal,u,true)
  n.box(add(p,v,-.147),y+2.362,.533,1.321,.049,0xd2c7a9,T.metal,u,true)
  n.box(add(p,v,-.175),y+2.398,.474,1.249,.029,colour,T.metal,u)
  const a=add(p,v,-.194),b=add(p,v,-.24)
  for(let i=0;i<3;i++){
    const h=y+3.405-i*.382
    m.beam(at(a,h),at(b,h),.135,timing+(i<<16),T.signal,12,.129,true)
    // Short curved hoods shade the inactive lenses.
    for(let j=0;j<6;j++){
      const lip=(k,t)=>{
        const theta=Math.PI*(k/6-.5)
        return at(add(add(a,u,Math.sin(theta)*.151),v,-t*(.114+.149*Math.cos(theta))),h+Math.cos(theta)*.152)
      }
      n.quad(lip(j,0),lip(j,1),lip(j+1,1),lip(j+1,0),colour,T.metal)
    }
  }
}

export const signalGlass=`
 if(m==90){
   // All heads on the junction share one offset. Opposite approaches
   // change together, with amber and an all-red interval before the turn.
   vec3 info=floor(vc*255.+.5);
   float cycle=max(2.,floor(info.g/16.));
   float elapsed=mod(time+info.b*${lights.shift}-mod(info.g,16.)*${lights.slot.toFixed(1)},${lights.slot.toFixed(1)}*cycle);
   float lens=elapsed<${lights.amber}?2.:elapsed<${lights.clearance}?1.:0.;
   vec3 bulb=info.r<.5?vec3(1.,.085,.025):info.r<1.5?vec3(1.,.58,.04):vec3(.061,.984,.536);
   bool lit=abs(info.r-lens)<.5;
   albedo=lit?bulb:vec3(.061,.082,.095)+bulb*.127;
   if(lit)emissive=1.55;
   spec=.18;
 }
`
