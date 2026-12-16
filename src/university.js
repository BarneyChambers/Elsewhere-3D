import {add,at,dist,lerp,middle,mix,normal,sub,unit,width} from './geo.js'
import {T,span} from './mesh.js'

// These uses also drive searchable stock and the rooms above the entrance.
// Student flats keep their domestic furniture on every floor.
export const collegeUse={
  senate:{business:'office',type:'library'},
  library:{business:'library',type:'library'},
  science:{business:'university',type:'library'},
  arts:{business:'university',type:'library'},
  engineering:{business:'workshop',type:'tools'},
  theatre:{business:'theatre',type:'library',hall:'lecture'},
  research:{business:'laboratory',type:'parts'},
  residence:{business:'dormitory',type:'home'},
  union:{business:'cafe',type:'food'},
  dining:{business:'restaurant',type:'food'},
  pavilion:{business:'sports_centre',type:'clothes'}
}

const ivory=0xe6cf9e,slate=0x355457,green=0x104847,brass=0xc8974a,stone=0xb89c73,iron=0x243e3d
function lantern(tile,p,y){
  const m=tile.near
  m.pole(p,y+.31,.11,.24,iron,T.metal,6,.055)
  m.pole(p,y,.32,.146,0xffdc9a,T.light,6,.18)
  m.pole(p,y-.07,.08,.068,iron,T.metal,6,.174)
  tile.lights.push({p,y:y+.17,kind:'lamp'})
}

function column(tile,p,u,top,r){
  const y=tile.h(p)-.25,m=tile.base
  m.box(p,y,2.5*r,.68,2.5*r,stone,T.ashlar,u)
  m.box(p,y+.62,2.69*r,.12,2.69*r,ivory,T.slab,u)
  m.pole(p,y+.74,top-y-1.05,r,ivory,T.ashlar,10,r*.83)
  m.pole(p,top-.34,.192,r*.88,stone,T.slab,10,1.29*r)
  m.box(p,top-.17,2.66*r,.175,2.66*r,ivory,T.slab,u)
  tile.obstacle(p,u,2.46*r,2.46*r,y,top-y)
}

function entranceGate(tile,f){
  const {main,u:into,name}=f.campus,p=f.p[0],u=normal(into),m=tile.base
  const w=f.campus.span,y=tile.h(p)+(main?5.57:3.62)
  if(!w)return
  for(const sign of [-1,1]){
    const q=add(p,u,sign*w/2),low=tile.h(q)-.26
    m.box(q,low,1.28,y-low+.96,1.28,0x9a533f,T.brick,u)
    m.box(q,low,1.51,1.12,1.51,stone,T.ashlar,u)
    tile.obstacle(q,u,1.42,1.42,low,y-low+1.14)
    for(const h of [low+1.07,y-.17,y+.93])m.box(q,h,1.6,.19,1.6,ivory,T.slab,u,true)
    m.pole(q,y+1.12,.32,.394,stone,T.slab,8,.23)
    lantern(tile,q,y+1.5)
  }
  m.box(p,y,w,.97,.52,green,T.metal,u,true)
  for(const h of [y-.04,y+.87])m.box(p,h,w,.11,.68,brass,T.brass,u,true)
  tile.solid(add(p,u,-w/2),add(p,u,w/2),y,1)
  for(const sign of [-1,1]){
    const t=sign<0?(main?name:f.tags.name):f.campus.street
    tile.label(add(p,into,.274*sign),u,y+.079,w-1.58,.78,t,green,-sign,{ink:0xffecbb})
  }
}

// The arcade roof and voussoirs slope with the surveyed paving. A single
// sector owns each pier, and the sector owning a bay owns its whole arch.
function arch(m,a,b,axis,v,y,z){
  const d=dist(a,b)
  const profile=t=>{
    const p=lerp(a,b,t),h=mix(y,z,t)
    const bottom=h-1.91+1.25*Math.sqrt(Math.max(0,4*t*(1-t)))
    return [-.154,.154].map(s=>{
      const q=add(p,v,s)
      return [at(q,h-.19),at(q,bottom)]
    })
  }
  let prev=profile(0)
  for(let i=1;i<=12;i++){
    const next=profile(i/12),color=i%2?ivory:0xdac196
    for(let j=0;j<2;j++){
      const [p,q]=prev[j],[r,s]=next[j]
      m.quad(p,q,s,r,color,T.ashlar,d/25,.52)
    }
    m.quad(prev[0][1],prev[1][1],next[1][1],next[0][1],stone,T.slab)
    prev=next
  }
  m.box(middle(a,b),(y+z)*.5-.79,.38,.64,.414,stone,T.ashlar,axis)
}
function colonnade(tile,f){
  const {piers,width:w,rise}=f.campus.canopy
  const axis=unit(sub(f.p.at(-1),f.p[0])),v=normal(axis),m=tile.base
  const half=width(f.tags)/2
  for(const {p,eaves} of piers)if(tile.owns(p)){
    for(const sign of [-1,1])column(tile,add(p,v,sign*half),axis,eaves-1.84,.257)
    m.box(p,eaves-.43,w-.39,.21,.21,slate,T.wood,v,true)
  }
  for(let i=1;i<piers.length;i++){
    const {p:a,eaves:y}=piers[i-1],{p:b,eaves:z}=piers[i],p=middle(a,b)
    if(!tile.owns(p))continue
    const roof=(q,h,sign)=>at(add(q,v,w*.5*sign),h)
    for(const sign of [-1,1]){
      const l=add(a,v,sign*half),r=add(b,v,sign*half)
      arch(m,l,r,axis,v,y,z)
      span(m,l,r,v,y,z,.61,.25,stone,T.ashlar)
      span(m,add(a,v,sign*w*.5),add(b,v,sign*w*.5),v,y+.079,z+.079,.14,.19,slate)
      m.quad(roof(a,y,sign),roof(b,z,sign),at(b,z+rise),at(a,y+rise),slate,T.seam,1.93,1.14)
      if(i===1||i===piers.length-1){
        const q=i===1?a:b,h=i===1?y:z
        m.tri(roof(q,h,0),roof(q,h,sign),at(q,h+rise),slate,T.wood)
      }
    }
    span(m,a,b,v,y-.044,z-.044,w-.06,.14,0xc78a56,T.wood)
    span(m,a,b,v,y+rise+.06,z+rise+.06,.19,.19,iron)
    tile.solid(a,b,Math.min(y,z)-.19,Math.abs(y-z)+rise+.26,null,half)
    if(i%2){
      const h=(y+z)*.5
      m.pole(p,h-.51,.39,.033,iron,T.metal)
      lantern(tile,p,h-.91)
    }
  }
}

export function buildUniversity(tile){
  for(const f of tile.fs){
    const kind=f.campus?.kind
    if(kind==='arcade')colonnade(tile,f)
    else if(kind==='gate'&&tile.owns(f.p[0]))entranceGate(tile,f)
  }
}

export function collegeEntrance(tile,f,e,y,top){
  const {role,code}=f.campus,out=e.out,u=normal(out),m=tile.base
  const q=(x,z)=>add(add(e.p,u,x),out,z)
  const senate=role==='senate',ink=role==='residence'?0x573659:role==='theatre'?0x7e3129:green
  const b=y+2.85,depth=senate?3.3:1.64
  m.box(q(0,depth/2),b,6.83,.21,depth,slate,T.metal,u,true)
  m.box(q(0,depth),b-.17,6.74,.712,.185,ink,T.metal,u,true)
  tile.label(q(0,depth+.107),u,b-.131,6.55,.624,code+'   ·   '+f.tags.name,ink,-1,{ink:0xfff1cf})
  for(const h of [-.19,.514])m.box(q(0,depth),b+h,6.83,.056,.21,brass,T.brass,u)
  for(const sign of [-1,1]){
    m.pole(q(sign*2.9,depth-.33),b-.28,.33,.024,iron,T.metal)
    lantern(tile,q(sign*2.9,depth-.33),b-.67)
  }
  if(!senate)return
  for(const x of [-8.3,-5.38,-3.95,3.95,5.38,8.3])column(tile,q(x,3.88),u,top-.44,.438)
  m.box(q(0,2.15),top-.53,18.7,.76,4.37,stone,T.ashlar,u,true)
  m.box(q(0,2.25),top+.15,19.5,.27,4.68,ivory,T.slab,u,true)
  for(const z of [0,4.48])m.tri(at(q(-9.33,z),top+.4),at(q(9.33,z),top+.4),at(q(0,z),top+3.28),ivory,T.ashlar,6.6,1.22)
  for(const sign of [-1,1]){
    const l=at(q(9.82*sign,-.21),top+.31),r=at(q(9.82*sign,4.83),top+.31)
    const a=at(q(0,-.21),top+3.41),d=at(q(0,4.83),top+3.41)
    m.quad(l,r,d,a,slate,T.seam,2,4)
    m.beam(r,d,.146,stone,T.ashlar,6)
  }
  m.box(q(0,4.5),top+.86,7.58,1.04,.181,green,T.metal,u)
  tile.label(q(0,4.61),u,top+.899,7.34,.943,f.campus.name,green,-1,{ink:0xffedba})
}
