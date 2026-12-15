import {structureAt} from '../Elsewhere/src/grade.js'
import {add,at,normal,random,hash,scale} from './geo.js'
import {T} from './mesh.js'
import {rock} from './talus.js'

// The stream footprint is the atlas waterway. The roof and talus sit
// around the last wet sample, leaving a dark recess above the water.
// The remainder of the flooded conduit stays below the height field.
export function karstMouth(tile,f){
  const a=f.karst,p=f.p[0]
  if(!a.stream||!tile.owns(p))return
  const m=tile.base,n=tile.near,r=random(hash(f.id,tile.seed))
  const u=a.axis,v=normal(u),y=tile.h(p)
  const width=+(tile.ids.get(a.stream)?.tags.width||8)/2
  const q=(x,z)=>add(add(p,v,x),u,z)
  const lip=a.kind==='source'||a.kind==='sink'?2.15:3.27
  const sill=y-.84,high=lip*r(1.09,1.44),steps=19
  const rows=[[],[],[],[],[]],colour=r.pick([0xada997,0x9da09b,0xaaa590])
  for(let i=0;i<=steps;i++){
    const angle=i*Math.PI/steps
    const s=-Math.cos(angle),h=Math.sin(angle)
    const x=s*width*r(.84,.996)+.4*h,z=r(.03,1.12)-h*.69
    const b=sill+high*h*r(.88,1.1)
    rows[0].push(at(q(x*.74,width*.94),sill+(b-sill)*.81))
    rows[1].push(at(q(x,z),b))
    rows[2].push(at(q(x*1.46,z+r(-.38,.7)),b+h*r(1.2,2.7)))
    rows[3].push(at(q(s*width*1.85,r(3.7,5.3)),sill+h*(high+r(2.2,4.1))))
    const outer=q(s*width*2.11,r(8.6,11.9))
    rows[4].push(at(outer,tile.h(outer)-.62))
  }
  const centre=at(q(0,width*.94),sill)
  for(let i=0;i<steps;i++){
    m.tri(centre,rows[0][i+1],rows[0][i],0x111b19)
    for(let k=0;k<4;k++){
      const a=rows[k],b=rows[k+1],tint=k?scale(colour,r(.72,1.066)):0x30332c
      m.quad(a[i],a[i+1],b[i+1],b[i],tint,T.stone,.73,k===1?.81:1.33)
    }
    if(i>3&&i<steps-4&&r()<.57){
      const c=rows[1][i]
      n.beam(c,[c[0]+.04,c[1]-r(.21,.77),c[2]],r(.08,.24),0xb6ae8f,T.stone,5,.014,true)
    }
  }
  // Leave the approach and the stream mouth open, stop at the back.
  tile.solid(q(-width,width*.88),q(width,width*.88),sill,high+1,null,.22)
  for(const sign of [-1,1]){
    tile.solid(q(sign*width*.9,0),q(sign*width*.7,width*.88),sill,high,null,.37)
    for(let i=0;i<10;i++){
      const x=sign*width*r(1.18,1.91),z=r(-2.14,7.5)
      rock(tile,q(x,z),r,r(.7,2.22))
    }
    for(let i=0;i<15;i++)rock(tile,q(sign*(width+r(.27,1.8)),r(-8.5,-1.27)),r,r(.11,.63))
  }
  tile.shadows.push([p,width*1.14,2.1,Math.atan2(v[1],v[0])])
}

// Local surveying reports the same measured section as the atlas.
// A buried river below the observer is not open water at their feet.
export function karstSurvey(world,f,p){
  const {kind,name,rise,stream}=f.karst
  if(rise)return {name,kind:rise>0?'Limestone tower':'Doline',rise}
  if(!stream&&f.kind!=='line')return
  const course=world.traceRiver(stream||f.id)
  if(!course)return
  const cave=course.sections.find(s=>s.underground)
  const site={name,kind:{source:'Head spring',spring:'Resurgence',swallow:'Swallow hole',sink:'Blind valley',
    conduit:'Flooded conduit',stream:'Losing stream'}[kind],length:course.metres,fall:course.fall,cave:cave?.metres}
  if(kind==='conduit')site.depth=Math.max(0,world.groundAt(...p)-structureAt(f.structure,p))
  return site
}
