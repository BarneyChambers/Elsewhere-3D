import {add,at,basis,hash,lerp,random,scale,segments,sub,unit} from './geo.js'
import {norm,T} from './mesh.js'
import {villageBicycle} from './shire-bicycle.js'

const iron=0x343530,brass=0xab8a4f
const stones=[0x95846c,0xa39174,0xaf9f81,0x988768,0x918474]
const plants=[0x465b28,0x405123,0x4a5e2c,0x536329,0x374c23,0x586330]

function solid(tile,a,b,low,h,r){
  tile.solid(a,b,low,h,null,r)
  tile.solids.at(-1).garden=true
}

function pillar(tile,f,p,u,y,h,stone,r){
  const {base:m,near:n}=tile
  const s=h+.207,top=y+s
  m.box(p,y-.213,.416,s+.213,.418,stone,T.limestone,u)
  n.box(p,top-.11,.454,.1,.454,scale(stone,1.15),T.dressedStone,u)
  m.box(p,top-.014,.503,.082,.509,scale(stone,.94),T.dressedStone,u)
  m.pole(p,top+.056,.086,.294,stone,T.slab,4,.139)
  solid(tile,p,p,y-.18,s+.285,.231)

  // Leave the painted garden gate folded back along the path. Its short
  // leaf and latch stay on the post side of the original access strip.
  const v=f.shire.inward
  if(f.id.endsWith('/gate1')){
    const paint=r.pick([0x354737,0x625946,0x665342,0x637163,0x324748])
    const wood=r()<.51,c=wood?paint:iron,t=wood?T.woodwork:T.metal
    const d=1.189
    const line=(x,z=0)=>add(add(p,v,x),u,z)
    const end=line(d+.182),g=tile.h(end)
    if(Math.abs(y-g)<.271){
      const low=Math.max(g,y)+.116,upper=low+Math.min(.797,h-.035)
      for(const b of [low+.068,upper-.083])m.box(line(.202+d/2),b,d,.052,.068,c,t,v)
      for(let i=0;i<8;i++){
        const spot=line(.252+(d-.087)*i/7)
        const peak=upper+.076*Math.sin(i*Math.PI/7)
        if(wood){
          n.box(spot,low,.106,peak-low,.037,c,t,v)
          n.beam(at(spot,peak-.007),at(spot,peak+.081),.062,c,t,4,.005)
        }else{
          n.pole(spot,low,peak-low,.014,c,t,4)
          n.pole(spot,peak-.02,.089,.041,c,t,4,.006)
        }
      }
      m.beam(at(line(.216),low+.072),at(end,upper-.067),wood?.039:.016,c,t,4)
      n.pole(line(d+.156),upper-.094,.117,.036,brass,T.brass,5)
      solid(tile,line(.204),end,low,upper-low,.054)
    }
  }else{
    n.box(add(p,v,-.219),top-.311,.233,.126,.036,iron,T.metal,u)
    n.panel(add(p,v,-.244),u,top-.267,.188,.038,brass,T.brass)
  }
}

// The coping follows the same grade as the masonry, even when a block
// straddles a survey station or streaming seam. Independent height
// samples at stone centres can leave bright steps in mid-air on a bank.
function coping(tile,seed,h,c,lo,hi,len,u,q,field,y,z){
  const n=tile.near,count=Math.max(1,Math.round(len/(field?.575:.37))),pitch=len/count
  const grade=x=>h+y+(z-y)*(x-lo)/(hi-lo)
  for(let j=Math.max(0,Math.floor(lo/pitch));j<Math.min(count,Math.ceil(hi/pitch));j++){
    const start=j*pitch+.007,end=(j+1)*pitch-.007
    const a=Math.max(start,lo),b=Math.min(end,hi)
    if(b-a<.0001)continue
    const r=random(hash(j,seed)),height=r(.103,.164),d=r(.383,.418)*.5
    const stone=scale(c,r(.842,1.151)),span=b-a
    const cut=(x,side)=>{
      const p=q(x,side*d),low=grade(x)-.054
      return [at(p,low),at(p,low+height)]
    }
    const [A,B]=cut(a,-1),[C,D]=cut(b,-1),[E,F]=cut(b,1),[G,H]=cut(a,1)
    n.quad(A,B,D,C,stone,T.dressedStone,span,height)
    n.quad(E,F,H,G,stone,T.dressedStone,span,height)
    n.quad(H,F,D,B,stone,T.dressedStone,span,2*d)
    if(a===start)n.quad(G,H,B,A,stone,T.dressedStone,2*d,height)
    if(b===end)n.quad(C,D,F,E,stone,T.dressedStone,2*d,height)
    const x=(j+.5)*pitch
    if(j%3===1&&x>=lo&&x<hi){
      const ss=r()<.5?1:-1
      n.panel(q(x,ss*.208),u,grade(x)-.054-r(.16,.304),.596,.283,0x5a672e,T.ivy)
    }
  }
}

function wall(tile,ref,lo,hi,c,h,q,seed,u,field){
  const a=q(lo,0),b=q(hi,0),y=tile.h(a),z=tile.h(b)
  const m=tile.base,span=hi-lo
  // Follow incised banks closely. A single collider over a long steep
  // section would also block a walker well above the visible wall.
  const mid=(lo+hi)*.5,below=tile.h(q(mid,0))
  if(span>.72&&(Math.abs(z-y)>.32||Math.abs(below-(z+y)*.5)>.09)){
    wall(tile,ref,lo,mid,c,h,q,seed,u,field)
    wall(tile,ref,mid,hi,c,h,q,seed,u,field)
    return
  }
  const drop=.236+Math.max(0,(y+z)*.5-below)
  const base=Math.min(y,z)-drop
  for(const s of [-1,1]){
    const A=q(lo,s*.216),B=q(hi,s*.216)
    // A slight batter on the faces. Continuous UVs avoid fresh joints
    // every time the terrain or a tile edge subdivides the wall.
    m.quad(at(A,y-drop),at(B,z-drop),at(q(hi,s*.169),z+h),at(q(lo,s*.169),y+h),
      c,T.limestone,span,h+drop,null,lo,-drop)
  }
  m.quad(at(q(lo,-.169),y+h),at(q(hi,-.169),z+h),at(q(hi,.169),z+h),at(q(lo,.169),y+h),scale(c,.916),T.dressedStone,span,.343)
  solid(tile,a,b,base,Math.max(y,z)-base+h+.084,.203)
  if(lo<.001||hi>=ref-.001)for(const x of [lo,hi]){
    if(x>.001&&x<ref-.001)continue
    const k=x===lo?y:z
    m.quad(at(q(x,-.216),k-drop),at(q(x,.216),k-drop),at(q(x,.169),k+h),at(q(x,-.169),k+h),c,T.limestone,.436,h+drop)
  }
  coping(tile,seed,h,c,lo,hi,ref,u,q,field,y,z)
}

// A shaded, continuous interior behind the translucent hawthorn sprays.
// Width, height and lean are in metres along the surveyed edge. Even a
// section introduced by a streaming boundary gets identical normals.
const profile=[
  [-.712,0,-.46,.546],[-1,.32,-.122,.767],[-.958,.683,.196,.884],
  [-.762,.913,.79,.963],[-.329,.984,2.81,1.054],
  [.266,.992,3.17,1.063],[.713,.896,.896,.998],
  [.959,.714,.238,.904],[1,.333,-.104,.796],[.783,0,-.46,.563]
]

function hedgeSample(tile,s,q,height,field,x){
  const p=q(x,0),y=tile.h(p)
  const z=height+(field?.142:.067)*Math.sin(x*1.39+s%17)+.039*Math.sin(x*3.18)
  const w=(field?.495:.314)+(field?.057:.033)*Math.sin(x*2.828+s%11)
  const lean=(field?.078:.037)*Math.sin(x*1.913+s%7)
  return {p,y,z,w,lean}
}

function hedgeRing(tile,seed,q,h,field,x,v,c){
  const a=hedgeSample(tile,seed,q,h,field,x),{y,z,w,lean}=a
  const m=tile.base
  a.ring=m.n
  for(const [d,t,r,l] of profile){
    const b=d*w+t*lean,k=t?z*t-.34*d*lean:-.188
    const face=norm([v[0]*Math.sign(d),r,v[1]*Math.sign(d)])
    m.vertex(at(q(x,b),y+k),face,x,k,T.fieldHedge,scale(c,l))
  }
  return a
}

function hedge(tile,a,b,full,c,lo,hi,u,field){
  const m=tile.base,count=profile.length
  // Share each ring between successive spans. Close the underside and
  // the *entire* fan at a real end, including the low edge below grade.
  for(let i=0;i<count;i++){
    const j=(i+1)%count
    m.indices.push(a.ring+i,a.ring+j,b.ring+j,a.ring+i,b.ring+j,b.ring+i)
  }
  function cap(end,s){
    const atEnd=at(add(end.p,u,-s*Math.min(.086,full*.125)),end.y+.472*end.z)
    const id=m.vertex(atEnd,[s*u[0],0,s*u[1]],0,0,T.fieldHedge,scale(c,.842))
    for(let i=0;i<count;i++){
      const a=end.ring+i,b=end.ring+(i+1)%count
      if(s===1)m.indices.push(id,a,b)
      else m.indices.push(id,b,a)
    }
  }
  if(lo<.0001)cap(a,-1)
  if(hi>=full-.0001)cap(b,1)
  const low=Math.min(a.y,b.y)-.118
  solid(tile,a.p,b.p,low,Math.max(a.y+a.z,b.y+b.z)-low,field?.427:.309)
}

function sprays(tile,field,seed,start,end,len,h,c,q,v){
  const count=Math.max(1,Math.round(len/(field?.924:.548))),pitch=len/count
  const m=tile.base,n=tile.near,margin=field?.642:.42
  for(let j=Math.max(0,Math.floor(start/pitch));j<Math.min(count,Math.ceil(end/pitch));j++){
    const x=pitch*(j+.5)
    if(!tile.owns(q(x,0)))continue
    const {y,z,w,lean}=hedgeSample(tile,seed,q,h,field,x)
    const r=random(hash(j+17,seed)),s=r()<.5?1:-1
    // Keep even the loose ends inside the mapped stile or gateway.
    const half=Math.min(pitch*r(.684,.991),x,len-x)
    const f=(t,d,b)=>at(q(x+half*t,d),y+b*z)
    const light=(side,k)=>norm([side*v[0],k,side*v[1]])
    for(const side of [-1,1]){
      const shade=scale(c,r(.946,1.249)),edge=side*Math.min(margin,w+r(.062,.121))
      const trunk=w*side,high=r(.819,.981)
      const face=light(side,r(.211,.613))
      // Slant in opposite directions on the two flanks. With the crown
      // between them, these leaves also carry the outline at middle range.
      m.quad(f(-1,trunk,.147),f(.917,edge,.238),f(.791,edge,high),f(-.882,edge,high+.093*side),
        shade,T.leaf,1,1,face,8)
      n.quad(f(-.732,edge,.064),f(.714,trunk,.162),f(.638,edge,high-.219),f(-.592,edge,high-.285),
        scale(shade,.92),T.leaf,1,1,face,8)
      if(side===s)n.quad(f(-.713,trunk,.713),f(.873,trunk,.761),f(.663,edge,1.094),f(-.436,edge,1.062),
        scale(shade,1.145),T.leaf,1,1,light(side,.871),8)
    }
    // The end fan sits just behind a few short shoots growing across
    // the cut face. Their tips stop at the surveyed end of the hedge.
    if(j===0||j===count-1)for(const hand of [-1,1]){
      if(hand<0?j!==0:j!==count-1)continue
      const edge=hand<0?0:len
      const a=hedgeSample(tile,seed,q,h,field,edge)
      const face=norm([hand*v[1],.295,-hand*v[0]])
      const tip=(d,b,t)=>at(q(edge-hand*Math.min(.073,len*.1)*t,d*a.w+b*a.lean),a.y+a.z*b)
      m.quad(tip(-.94,.057,.29),tip(.818,.094,.15),tip(.98,.886,.083),tip(-.853,.926,0),
        scale(c,1.148),T.leaf,1,1,face,8)
      n.quad(tip(-.846,.54,.182),tip(.935,.61,.328),tip(.751,1.031,0),tip(-.764,1.12,.03),
        scale(c,1.291),T.leaf,1,1,face,8)
    }
    const shoulder=s*w*.732,high=1+r(.083,field?.218:.163)
    m.quad(f(-.974,lean-shoulder,.913),f(.842,lean-shoulder,.978),
      f(.93,lean+shoulder,high),f(-.671,lean+shoulder,high-.043),
      scale(c,r(1.123,1.378)),T.leaf,1,1,light(s,1.772),8)
  }
}

// Clip along the original line, not independently generated tile chords.
// Compute joint positions and ornament numbers from the uncut edge.
export function shireBoundary(tile,f){
  if(f.shire.bicycle)villageBicycle(tile,f)
  const h=+f.tags.height,live=f.tags.barrier==='hedge',field=!!f.shire.field
  const seed=hash(f.id,tile.seed),r=random(seed)
  const c=r.pick(live?plants:stones)
  segments(f,tile.box,(a,b,u,v,s,e,len)=>{
    if(e-s<.001||!tile.owns(lerp(a,b,(s+e)/(2*len))))return
    const q=basis(a,u),step=live?field?1.402:.855:2.63
    const count=Math.max(1,Math.ceil(len/step)),d=len/count
    let lo=s,last=live&&hedgeRing(tile,seed,q,h,field,s,v,c)
    for(let i=Math.floor(s/d)+1;i<=count&&lo<e-.0001;i++){
      const hi=Math.min(e,i*d)
      if(hi-lo<.0001)continue
      if(live){
        const next=hedgeRing(tile,seed,q,h,field,hi,v,c)
        hedge(tile,last,next,len,c,lo,hi,u,field)
        last=next
      }else wall(tile,len,lo,hi,c,h,q,seed,u,field)
      lo=hi
    }
    if(live)sprays(tile,field,seed,s,e,len,h,c,q,v)
  })
  if(f.shire.gate&&f.shire.inward&&tile.owns(f.p[1])){
    const [a,p]=f.p,u=unit(sub(p,a))
    pillar(tile,f,p,u,tile.h(p),h,live?r.pick(stones):c,r)
  }
}
