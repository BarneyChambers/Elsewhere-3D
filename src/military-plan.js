import {HALF,SIZE,add,boxMid,centerBox,clip,dist,hash,hits,inside,inShape,lerp,normal,rect,tile,sub,water,width} from './geo.js'

// The atlas owns the outer installation. Each encampment and all its
// furnishings fit one streaming cell, including the grading feather.
// Keep the same four axes at any zoom and for either order of generation.
const axes=[[0,-1],[1,0],[0,1],[-1,0]]
const inner=['airlift','aid','barracks','transport']
const outer=['signals','stores','signals','stores']
export const stations={
  command:['00','COMMAND',['bunker','control','shelter','hangar']],
  airlift:['01','AIRLIFT',['hangar','landing','control','freight']],
  aid:['02','FIELD HOSPITAL',['triage','shelter','landing','triage']],
  barracks:['03','BARRACKS',['shelter','shelter','signals','freight']],
  transport:['04','MOTOR POOL',['hangar','motor','freight','motor']],
  signals:['05','SIGNALS',['signals','shelter']],
  stores:['06','SUPPLY',['freight','shelter']]
}
export const stationSize=52
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
function gate(f,centre,axis){
  let reach=Infinity
  for(let i=0,j=f.p.length-1;i<f.p.length;j=i++){
    const edge=sub(f.p[i],f.p[j]),offset=sub(f.p[j],centre),d=cross(axis,edge)
    if(Math.abs(d)<1e-8)continue
    const s=cross(offset,edge)/d,t=cross(offset,axis)/d
    if(s>0&&t>=0&&t<=1)reach=Math.min(reach,s)
  }
  return Number.isFinite(reach)?reach:0
}
function contained(p,f){
  return inShape(p,f)&&rect(p,[1,0],stationSize*2,stationSize*2).every(a=>inShape(a,f))
}
const surveys=new WeakMap()
export function militaryPlan(f){
  if(surveys.has(f))return surveys.get(f)
  const centre=boxMid(f.box).map(x=>tile(x)*SIZE)
  const camps=[],lanes=[]
  const put=(p,kind,key)=>{
    const [code,name,pads]=stations[kind]
    const planKey=key+'/'+centre,rotation=hash(planKey)%4
    const lots=pads.map((type,i)=>{
      // Every door opens into one of the two through aisles. Satellite
      // camps keep the opposite side of the lane as woodland.
      const k=(rotation+i)%4
      const x=k===0||k===3?-25:25,z=k<2?-25:25
      const u=(hash(planKey+'/'+i)&1)?[-Math.sign(z),0]:[0,Math.sign(x)]
      return {type,p:[p[0]+x,p[1]+z],u,index:i}
    })
    camps.push({p,kind,key,code,name,lots})
  }
  if(contained(centre,f)){
    put(centre,'command','centre')
    for(const [i,u] of axes.entries()){
      const length=gate(f,centre,u)
      if(!length)continue
      const end=add(centre,u,length)
      lanes.push({a:centre,b:end,u,v:normal(u),length})
      if(length<=SIZE+stationSize)continue
      const p=add(centre,u,SIZE)
      if(contained(p,f))put(p,inner[i],'inner'+i)
      for(let j=Math.floor((length-83)/SIZE);j>=2;j--){
        const edge=add(centre,u,SIZE*j)
        if(contained(edge,f)){put(edge,outer[i],'outer'+i);break}
      }
    }
  }
  const plan={centre,camps,lanes}
  surveys.set(f,plan)
  return plan
}

const plans=new WeakMap()

// Road physics and both maps receive clipped sectors. Use only the
// original ring for the fence and the four service roads. A sector line
// through the middle of an installation is never a fence or a gate.
export function militarySurvey(f){
  const ring=f.militaryRing
  if(!plans.has(ring))plans.set(ring,militaryPlan({id:f.id,p:ring,box:f.box}))
  return plans.get(ring)
}

// Exclude only the active hardstand and service strips. The stretches of
// woodland outside them remain useful concealment on the way to command.
export function militaryClearings(tile){
  const clear=[]
  for(const f of tile.fs||[]){
    if(!tile.origin||f.tags?.landuse!=='military'||!f.box||!f.p?.length)continue
    const {camps,lanes}=militaryPlan(f)
    for(const camp of camps)if(dist(camp.p,tile.origin)<1)
      clear.push({p:camp.p,u:[1,0],w:106,d:106})
    for(const {a,b,u,length} of lanes){
      const p=lerp(a,b,.5)
      if(Math.abs(tile.origin[0]-p[0])>HALF+8+Math.abs(u[0])*length*.5||
        Math.abs(tile.origin[1]-p[1])>HALF+8+Math.abs(u[1])*length*.5)continue
      clear.push({p,u,w:length+5,d:14})
    }
  }
  return clear
}
// A perimeter on the atlas is not enough to promise a base. The remote
// map search and the terrain builder must agree on which post wins a cell.
export function militaryPost(tile){
  for(const f of tile.fs){
    if(f.tags.landuse!=='military')continue
    const camp=stationAt(tile,f)
    if(camp)return {camp,f}
  }
}
export function stationAt(tile,f){
  const camp=militaryPlan(f).camps.find(s=>dist(s.p,tile.origin)<1)
  if(!camp)return
  const site=centerBox(camp.p,stationSize)
  // Give any future mapped structures and through routes priority.
  if(tile.fs.some(g=>g!==f&&conflict(g,camp.p,site)))return
  return camp
}

// A river or intercity road can have an envelope several kilometres
// across. Only the surveyed path or actual wet polygon can veto a pad.
function conflict(f,p,site){
  const t=f.tags
  if(!f.box||t.tunnel||!t.building&&!water(t)&&!t.highway&&!t.railway)return false
  if(f.kind==='line'){
    const b=centerBox(p,stationSize+width(t)*.5+1)
    return hits(f.box,b)&&f.p.some((q,i)=>i&&clip(f.p[i-1],q,b))
  }
  if(f.kind!=='area'||!hits(site,f.box))return false
  return inShape(p,f)||[f.p,...f.holes||[]].some(ring=>
    ring.some((q,i)=>inside(q,site)||clip(ring[i?i-1:ring.length-1],q,site)))
}
