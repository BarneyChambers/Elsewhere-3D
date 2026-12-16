import {fabricFor} from '../Elsewhere/src/fabric.js'
import {at,hash,roll} from './geo.js'
import {onStair} from './stair-frame.js'
import {T} from './mesh.js'

// Preserve the well already tested by the circulation solver. Flight
// widths and runs can shrink inside that envelope. A shorter run leaves
// the surplus length on the half-landing, away from the entrance lobby.
export function dressStair(s,f){
  if(!s||!f.tags)return s
  const d=fabricFor(f.tags)
  if(!d)return s
  const key=hash(f.id+'/return',s.seed)
  const solid=d.structure==='earth'||d.structure==='masonry'
  s.railing=d.structure==='bamboo'?'cane':solid&&!d.renovated?'parapet':
    d.structure==='concrete'||d.structure==='steel'||d.renovated&&d.year>1930?'metal':'turned'
  const target=d.year<1870?.191:.174
  const steps=Math.min(Math.floor(s.run/.234),Math.ceil(s.rise/(target*2)))
  s.steps=Math.max(s.steps,steps)
  s.run=Math.max(s.steps*.233,s.run-.156*roll(key,1))
  s.half-=roll(key,2)*(d.type==='apartments'?.061:.132)
  return s
}

// The dogleg turns at a single newel. Its centre rail occupies one plane
// for both flights. The wall-mounted rail has separate metal brackets.
export function stairGuard(m,s,y){
  const {run:R,rise,half:W,steps,railing}=s
  const p=(x,z)=>onStair(s,x,z),pt=(x,z,h)=>at(p(x,z),y+h)
  const turned=railing==='turned',cane=railing==='cane',solid=railing==='parapet'
  const iron=0x343738,col=turned?0x694230:cane?0xb68e55:solid?0xb7a990:iron
  const material=turned||cane?T.wood:solid?T.slab:T.metal
  const rail=solid?0x684730:col,skin=solid?T.wood:material
  const middle=rise*.5,tread=R/steps
  const grip=.937
  for(const side of [-1,1]){
    const h=side>0?0:rise
    const z=side*(W-.093)
    for(const off of [0,z]){
      m.beam(pt(.047,off,h+grip),pt(R,off,middle+grip),.036,rail,skin,8,.036,true)
    }
    for(const t of [.14,.51,.88]){
      const x=.047+(R-.047)*t,b=h+(middle-h)*t+grip
      m.beam(pt(x,side*W,b-.113),pt(x,z,b-.03),.022,iron,T.metal,5)
    }
    if(solid){
      const a=pt(.048,0,h-.019),b=pt(R,0,middle-.019)
      m.quad(a,b,pt(R,0,middle+grip),pt(.048,0,h+grip),col,T.limewash,R/2,.361)
      continue
    }
    for(let i=0;i<steps;i++){
      const x=tread*(i+.5),t=(x-.047)/(R-.047)
      const top=h+(middle-h)*t+grip
      const foot=middle*(side>0?i+1:2*steps-i)/steps
      // The return rail converges on the lower rail at the landing.
      const bottom=side>0?foot:Math.max(foot,middle*t+grip)
      const height=top-bottom
      if(height<.043)continue
      const q=p(x,0)
      if(turned&&height>.54){
        m.pole(q,y+bottom,height*.29,.039,col,material,7,.021,false)
        m.pole(q,y+bottom+height*.29,height*.19,.021,col,material,7,.047,false)
        m.pole(q,y+bottom+height*.48,height*.52,.047,col,material,7,.025,false)
      }else{
        m.pole(q,y+bottom,height,cane?.033:.021,col,material,6)
        if(cane&&height>.3)m.pole(q,y+bottom+height*.41,.019,.041,0x855e34,T.wood,6)
      }
    }
  }
  for(const [x,b,h] of [[.071,0,rise+grip+.044],[R,middle,grip+.044]]){
    const q=p(x,0)
    if(cane)m.pole(q,y+b,h,.06,col,T.wood,7)
    else m.box(q,y+b,.125,h,.125,col,material,s.u,true)
    if(turned){
      m.pole(q,y+b,.094,.102,rail,skin,9,.079)
      m.box(q,y+b+h,.164,.048,.164,rail,skin,s.u,true)
      m.pole(q,y+b+h+.048,.082,.086,rail,skin,8,.018)
    }
  }
}
