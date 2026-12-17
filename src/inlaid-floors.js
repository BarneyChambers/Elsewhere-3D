import {basis,dot,hash,normal,random,rect,sub} from './geo.js'
import {T} from './mesh.js'
import {insideFloor} from './floor-space.js'
import {inBay} from './garage-space.js'
import {reserved} from './stair-frame.js'
import {overlap} from './interior-space.js'

// Surface boundaries belong to the slab. Keep the small rectangles
// strictly inside the living area and disjoint so the surrounding floor
// can be triangulated with a real cut for each material change.
export function wetFloors(room){
  const main=room.finish,b=room.brief
  if(room.store||room.office||room.workplace||b.radial||room.type!=='home')return
  const r=random(hash('wet finishes',b.seed)),fields=[]
  function fit(p,u,w,d,role,tex,color){
    if(w<.39||d<.34||reserved(room.stairs,p,u,w,d,.026)||inBay(room.garage,p,u,w,d)||
      !insideFloor(room,p,u,w+.021,d+.021))return
    const box={p,u,w,d,role,tex,color}
    if(fields.some(f=>overlap(f,box,.019)))return
    if(role==='kitchen'&&room.zones.some(z=>z.door&&overlap(z,box,-.012)))return
    fields.push(box)
    return true
  }
  for(const z of room.zones)if(z.role==='bathroom'&&z.door){
    const recent=b.renovated||b.fittingsYear>=1974
    fit(z.p,z.u,z.w-.125,z.d-.089,z.role,recent?T.ceramic:T.terrazzo,
      r.pick([0xb3b4a8,0x879d9a,0xb2a28b,0xc5c2b6]))
  }
  const cook=room.fittings.find(f=>f.hob!=null&&!f.waterJar)
  if(cook){
    const {u,w,d}=cook,v=normal(u),q=basis(cook.p,u),island=room.fittings.find(f=>f.type==='island')
    const modern=b.renovated||b.fittingsYear>=1978
    const wood=['cane','log','tatami'].includes(b.craft)||!modern&&b.heat<.39
    const tex=wood?T.fir:b.craft==='zellij'||b.wet>.66?T.ceramic:
      r.pick(modern?[T.ceramic,T.terrazzo,T.fir]:[T.terrazzo,T.fir])
    const color=tex===T.fir?r.pick([0x9f7353,0x896043,0xb8885e]):tex===T.ceramic?
      r.pick([0x7b8481,0xa39a89,0x98948c,0x716f6b]):r.pick([0x746d64,0x9e9486,0x777977])
    // Project the return, island stool sweep and adjoining refrigerator
    // onto the wall run. Detached cabinets should not pull the kitchen
    // finish across a bedroom or through the opposite wall.
    let left=-w/2,right=w/2,end=d/2+1.12
    for(const f of room.fittings){
      if(f!==island&&f.type!=='worktop'&&f.type!=='fridge')continue
      const delta=sub(f.p,cook.p)
      if(f!==island&&(Math.abs(dot(delta,u))>w/2+.91||Math.abs(dot(delta,v))>1.62))continue
      for(const p of rect(f.p,f.u,f.w,f.d)){
        const a=sub(p,cook.p),x=dot(a,u)
        left=Math.min(left,x);right=Math.max(right,x);end=Math.max(end,dot(a,v))
      }
    }
    let placed=false
    for(const [a,h,e] of [[left-.15,right+.15,end+.41],[left-.04,right+.04,end+.16],
      [left,right,end],[-w/2,w/2,end],[-w/2,w/2,d/2+1.04],[-w/2,w/2,d/2+.39]]){
      const start=-d/2
      if(fit(q((a+h)/2,(start+e)/2),u,h-a,e-start,'kitchen',tex,color)){
        placed=true
        break
      }
    }
    if(island&&!fields.some(f=>f.role==='kitchen'&&overlap(island,f))){
      fit(island.p,island.u,island.w+.16,island.d+.16,'kitchen',tex,color)
    }
    if(main.tex===T.carpet&&(!placed||!fields.some(f=>f.role==='kitchen'&&f.d>=end+d/2-.01))){
      main.tex=T.fir
      main.color=0x976d4a
    }
  }
  if(fields.length)main.fields=fields
}
