import {T} from './mesh.js'
import {add,sub,normal,dist,dot,unit,at,scale,lerp,middle,hash,random,segDist2,Grid,centerBox} from './geo.js'
import {weeds,bush} from './flora.js'

const paints=[0xe0c896,0xd8c6aa,0x8a573a,0x466965,0x74442a,0xbfa469]
export function wallStyle(r){
  const kind=r.pick(['rail','stone','hedge','picket','picket','rail','brick','hedge','rail'])
  const color=kind==='brick'?r.pick([0xb95a3b,0x82503f,0xa25438]):kind==='stone'?0x9f957b:
    kind==='hedge'?r.pick([0x455b2a,0x606b2d,0x496039,0x485634]):r.pick(paints)
  const h=kind==='hedge'?r(.89,1.13):kind==='rail'?.92:r(.68,.975)
  return {kind,color,h}
}
function pier(tile,p,u,style,y,gate){
  const {h,kind}=style
  const color=kind==='hedge'?0x765941:style.color
  if(kind==='hedge'&&!gate)return
  const c=kind==='brick'||kind==='stone'||kind==='iron',w=c?gate?.383:.29:gate?.18:.119
  const m=tile.base,level=h+(gate?.19:.062)
  m.box(p,y-.106,w,level+.106,w,color,c?T.brick:T.wood,u)
  if(c||gate){
    m.box(p,y+level,w+.072,.08,w+.072,c?0xb8ad94:scale(color,1.08),c?T.slab:T.wood,u)
    if(gate)m.box(p,y+level+.079,w*.79,.042,w*.79,c?0x958773:scale(color,.76),c?T.slab:T.wood,u)
  }
}
// The clipped interior carries the silhouette beyond the detail ring.
// Six points per cross section round the shoulders. Keep just enough
// space between adjacent caps to avoid coincident faces when intact.
function hedge(tile,a,b,u,v,y,z,h,len,c,r){
  const m=tile.base,n=tile.near
  // A garden can reach beyond its sector's graded ground grid. Allow
  // for a lower neighbouring surface without moving the fence or path.
  const seam=tile.owns&&(!tile.owns(a)||!tile.owns(b))
  const rootDepth=seam?.66:.26
  const trim=random(hash(a.join('/')+'/clip',tile.seed))
  const ground=t=>y+(z-y)*t/len
  const q=(t,w,lift)=>at(add(add(a,u,t),v,w),ground(t)+lift)
  const width=trim(.194,.221),shoulder=trim(.59,.78)
  const leaf=trim(.81,1.03),rise=trim(-.052,.051)
  const caps=[]
  for(let i=0;i<4;i++){
    const end=!i||i===3
    const t=[.003,len*.23,len*.79,len-.003][i]
    const w=width*(end?.71:trim(.95,1.06)),level=h+rise+(end?-.21:trim(-.14,-.065))
    const start=m.n,row=end?[]:null
    for(let k=0;k<6;k++){
      const side=k<3?-1:1,tier=k<3?k:5-k
      const lift=tier===0?-rootDepth:tier===1?level*shoulder:level+side*rise*.52
      const spread=w*side*(tier===0?.79:tier===1?1:.62)
      const pos=q(t,spread,lift)
      const axis=tier===2?.45:1,cap=(!i?-.48:i===3?.48:0)
      const facing=[v[0]*axis*side+u[0]*cap,tier===2?.9:tier===1?.28:0,v[1]*axis*side+u[1]*cap]
      m.vertex(pos,facing,t,lift,T.hedge,scale(c,(.74+tier*.27)*leaf))
      if(end)row.push(pos)
      if(i&&k){
        const b=start+k
        m.indices.push(b-7,b,b-1,b-7,b-6,b)
      }
    }
    if(end)caps.push(i?row:row.reverse())
  }
  // Keep the four profiles contiguous for the strips above. Each cap
  // has a flat normal and shares its vertices across the end fan.
  for(let i=0;i<2;i++){
    const start=m.n,sign=i?1:-1,facing=[sign*u[0],0,sign*u[1]]
    for(const p of caps[i])m.vertex(p,facing,0,0,T.hedge,c)
    for(let k=1;k<5;k++)m.indices.push(start,start+k,start+k+1)
  }
  // Keep the five original rolls per spray, including spacing. Gate
  // placement and every later gap on the property use this same stream.
  for(let t=.19;t<len;t+=r(.28,.53)){
    const stagger=r(-.24,.24),size=r(.55,.83),height=r(.44,.68),ink=scale(c,r(.84,1.42))
    const x=Math.min(len-.19,t),half=Math.min(size*.43,x,len-x)
    for(const side of [-1,1]){
      // The cutout is narrowest at the stem. Bury the stem and splay
      // its two sides so the lower leaves meet the ground unevenly.
      const root=width*1.14*side,tip=side*.291,a=x-half,b=x+half
      const level=.095-rootDepth+stagger*side*.41,top=h+stagger*side*.48+(height-.6)*.45
      n.quad(q(a,root,level),q(b,root*.86,level-.095),q(b,tip,top),q(a,tip,top),ink,
        T.leaf,1,1,[v[0]*side,.29,v[1]*side],8)
    }
    // Two sloping sprays drape out from the trimmed crown. Never
    // extend past the gate or expose a continuous horizontal snow cap.
    const top=h+stagger*.38+rise*.37
    for(const sign of [-1,1]){
      const shoulder=top+height*.28-.27+sign*stagger*.21
      n.quad(q(x-half,-sign*.13,top),q(x+half,-sign*.13,top+.04),
        q(x+half,sign*.29,shoulder),q(x-half,sign*.29,shoulder-.04),
        scale(ink,1.09),T.leaf,1,1,[v[0]*sign*.42,.83,v[1]*sign*.42],8)
    }
  }
  for(const sign of [-1,1]){
    const from=sign<0?.022:len-.022,to=sign<0?-.012:len+.012
    const edge=from-sign*.092
    n.quad(q(from,-.233,-.124),q(from,.233,-.124),q(edge,.267,h-.043),q(to,-.276,h-.145),
      scale(c,1.21),T.leaf,1,1,[sign*u[0],.39,sign*u[1]],8)
    n.quad(q(edge,-.276,-.089),q(edge,.276,-.089),q(to,.287,h*.84),q(from,-.274,h*.67),
      scale(c,1.07),T.leaf,1,1,[sign*u[0],.21,sign*u[1]],8)
    for(const side of [-1,1]){
      const along=from-sign*.27
      n.quad(q(edge,side*.12,h*.32),q(along,side*.2,h*.31),
        q(along,side*.27,h+.074),q(to,side*.25,h-.027),
        scale(c,1.23),T.leaf,1,1,[u[0]*sign+v[0]*side,.73,u[1]*sign+v[1]*side],8)
    }
  }
}
function section(tile,a,b,y,z,style,u,v,r){
  const {kind,h,color:c}=style
  const m=tile.base,n=tile.near,len=dist(a,b)
  const ribbon=(offset,low,top,color,tex,w=1,ht=1)=>m.quad(at(add(a,v,offset),y+low),at(add(b,v,offset),z+low),
    at(add(b,v,offset),z+top),at(add(a,v,offset),y+top),color,tex,w,ht)
  const top=(width,height,c,mat,st=1)=>m.quad(at(add(a,v,-width),y+height),at(add(a,v,width),y+height),
    at(add(b,v,width),z+height),at(add(b,v,-width),z+height),c,mat,width*2,st,[0,1,0])
  const c0=scale(c,r(.92,1.067))
  if(kind==='picket'||kind==='rail'){
    const bars=kind==='rail'
    for(const d of [.282,h-.176]){
      if(bars){
        for(const sign of [-1,1])ribbon(.039*sign,d-.024,d+.097,c0,T.wood,len*.51,.083)
        top(.04,d+.097,scale(c,1.08),T.wood,len*.5)
      }else ribbon(.025,d,d+.082,scale(c0,.72),T.wood,len*.48,.071)
    }
    if(!bars)ribbon(-.031,.064,h,c,T.fence,Math.round(len/.176))
    if(bars&&r()<.21)n.beam(at(a,y+.245),at(b,z+h-.148),.046,c0,T.wood,4)
  }else if(kind==='iron'){
    const foot=h*.373
    for(const side of [-1,1]){
      ribbon(.146*side,-.19,foot,c0,T.brick,len*.33,foot*.35)
      ribbon(.169*side,foot-.032,foot+.074,0xc4b299,T.slab,len*.58,.07)
    }
    top(.17,foot+.074,0xaf9f86,T.slab,len*.58)
    ribbon(0,foot+.054,h,0x323632,T.iron,Math.round(len/.153))
  }else if(kind==='hedge'){
    hedge(tile,a,b,u,v,y,z,h,len,c0,r)
  }else{
    const brick=kind==='brick',w=brick?.109:.14
    for(const side of [-1,1]){
      ribbon(w*side,-.115,h-.074,c0,T.brick,len/(brick?2.23:3.06),h/(brick?2.23:3.06))
      ribbon((w+.029)*side,h-.084,h,0xb5aa93,T.slab,len*.59,.05)
    }
    top(w+.029,h,0xbdb3a0,T.slab,len*.57)
  }
  if(r()<.38)weeds(tile,add(lerp(a,b,r(.2,.8)),v,-.233),r,r(.27,.55),.78)
  const mid=middle(a,b)
  tile.shadows.push([mid,len*.83,kind==='hedge'?.95:.56,Math.atan2(u[1],u[0])])
  tile.solid(a,b,Math.min(y,z)-.036,h+Math.abs(y-z)+.036,null,kind==='hedge'?.266:kind==='brick'||kind==='stone'||kind==='iron'?.14:.066)
  tile.solids.at(-1).garden=true
  tile.solids.at(-1).fence=h
}
// Use a continuous, terrain-following line of posts. Preserve cut-outs at
// a path or at the entrance, and leave occasional visibly broken returns.
export function boundary(tile,plan,start,end,style,gate=false){
  const total=dist(start,end)
  if(total<.83)return
  const r=random(hash(plan.id+'/edge/'+start.join('/'),tile.seed))
  const count=Math.ceil(total/(style.kind==='iron'?3.32:2.47)),u=unit(sub(end,start)),v=normal(u)
  let connected=false
  for(let i=0;i<count;i++){
    const a=lerp(start,end,i/count),b=lerp(start,end,(i+1)/count)
    const margin=style.kind==='hedge'?.32:.19
    const y=tile.h(a),z=tile.h(b)
    if(!plan.clear(a,margin)||!plan.clear(b,margin)||!plan.clear(middle(a,b),margin)||
       Math.abs(y-z)>.43||r()<(gate?.018:.055)){
      connected=false
      continue
    }
    // Keep the gatepost and letterbox standing, even if the first span goes.
    const post=gate&&!i
    if(post)pier(tile,a,u,style,y,true)
    const first=tile.base.indices.length,detail=tile.near.indices.length
    if(!connected&&!post)pier(tile,a,u,style,y,false)
    section(tile,a,b,y,z,style,u,v,r)
    pier(tile,b,u,style,z,false)
    if(['rail','picket','hedge'].includes(style.kind)){
      // Index runs in the two existing batches, with no extra draw per panel.
      const s=tile.solids.at(-1)
      s.span=[style.kind,style.color,first,tile.base.indices.length-first,detail,tile.near.indices.length-detail]
    }
    // Root a short shrub against the inside of an occasional post.
    // Keep it outside the destructible span so a broken fence leaves
    // the plant rooted in the garden, and preserve the yard's rolls.
    if(style.kind!=='hedge'&&plan.canopy){
      const plant=random(hash(plan.id+'/post/'+b.join('/'),tile.seed))
      if(plant()<.38){
        const inside=dot(sub(plan.o,b),v)>0?1:-1
        const p=add(b,v,inside*plant(.066,.127))
        bush(tile,p,plant,style.h*plant(.35,.49),false,plan.canopy)
      }
    }
    connected=true
    if(gate&&i===0){
      if(style.kind==='hedge'&&r()<.66)bush(tile,a,r,.94,false,plan.canopy)
      returnGate(tile,plan,a,style,y)
    }
  }
}
function returnGate(tile,plan,a,style,y){
  if(plan.post||!plan.f)return
  plan.post=a
  const {u,out,facing,f}=plan
  const no=f.tags['addr:housenumber']
  const v=dot(sub(a,plan.o),u)>0?1:-1
  const p=add(a,out,style.kind==='hedge'?.29:.172)
  const c=plan.r.pick([0x862821,0x224658,0x23473a,0x9d3426])
  const mid=y+style.h*.73,front=add(p,out,.108)
  tile.base.box(p,mid-.159,.438,.322,.202,c,T.metal,u)
  tile.base.box(p,mid+.148,.488,.039,.246,scale(c,1.32),T.metal,u)
  tile.near.box(front,mid+.069,.303,.025,.014,0x1a2726,T.metal,u)
  if(no)tile.label(add(p,out,.125),facing,mid-.123,.36,.157,no,c,-1)
  const hinge=add(p,u,.245*v)
  tile.near.pole(hinge,mid,.33,.01,0x95623a,T.metal,4)
  tile.near.box(add(hinge,out,.042),mid+.226,.018,.092,.112,0xdd3920,T.metal,u)
  if(plan.r()<.45)tile.loot(plan.id+'/post',front,mid,'library','Letterbox')
}
export function obstructed(tile,p,r){
  // Garden props add their own colliders as we go. Index just the new
  // segments before the next test, so a neighbouring yard sees them too.
  const cache=tile.yardObstacles??={index:new Grid(6),count:0}
  while(cache.count<tile.solids.length){
    const s=tile.solids[cache.count++]
    if(s.h<=.4)continue
    const {a,b,r}=s
    cache.index.add([Math.min(a[0],b[0])-r,Math.min(a[1],b[1])-r,Math.max(a[0],b[0])+r,Math.max(a[1],b[1])+r],s)
  }
  return cache.index.test(centerBox(p,r),s=>segDist2(p,s.a,s.b)<(s.r+r)**2)
}
