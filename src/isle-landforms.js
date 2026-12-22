import {islandSample} from '../Elsewhere/src/isles.js'
import {add,at,clamp,dir,dist,hash,inShape,lerp,normal,random,scale,segDist2,sub,TAU,unit} from './geo.js'
import {T} from './mesh.js'
import {seaStack} from './sea-stacks.js'
import {slab} from './talus.js'
import {weeds,tree} from './flora.js'
import {sections,ribbon,signboard} from './isle-craft.js'

function stack(tile,f){
  const {centre:p,height,radius}=f.isle
  if(!tile.owns(p))return
  const {rings,summit}=seaStack(f,tile.seed)
  const m=tile.base,r=random(hash(f.id+'/faces',tile.seed))
  const joints=f.p.map(()=>r(.86,1.12))
  let old
  for(const [j,ring] of rings.entries()){
    if(old){
      for(let i=0;i<ring.length;i++){
        const a=old[i],b=old[(i+1)%ring.length],c=ring[(i+1)%ring.length],d=ring[i]
        const tint=scale(0x726c66,joints[i]*r(.96,1.04))
        m.quad(a,b,c,d,tint,T.seaCliff,radius*.28,Math.abs(d[1]-a[1])*.33)
        if(j===2){
          const a2=[a[0],a[2]],b2=[b[0],b[2]]
          tile.solid(a2,b2,-1,height+1,null,.12)
          tile.glass.flat(a2,unit(sub(b2,a2)),.13,radius*.86,3.5,0xe9f6ef,T.foam,2,2,-1,-1)
        }
        if(j===rings.length-1)m.tri(d,c,summit,0x96917e,T.stone)
      }
    }
    old=ring
  }
}
function spring(tile,f){
  const {centre:p,radius:r}=f.isle
  if(!tile.owns(p))return
  const y=f.structure.start,m=tile.base
  for(let i=0;i<f.p.length;i++){
    const l=f.p[i],b=f.p[(i+1)%f.p.length]
    for(const [j,[a,c]] of [[.68,.93],[.93,1.05],[1.05,1.25],[1.25,1.43]].entries()){
      const h=y+.094+j*.023
      m.quad(at(lerp(p,l,a),h),at(lerp(p,b,a),h),at(lerp(p,b,c),h+.026),at(lerp(p,l,c),h+.026),
        [0x39b8af,0x8ed4ba,0xf3deb1,0xbe884a][j],j<2?T.water:T.stone,.44,.43)
    }
  }
  m.poly(f.p,y+.061,0x219d9a,T.basin)
  for(let j=0;j<9;j++){
    const q=add(p,dir(j*2.4),j*r*.065),d=r*(.37+.036*j)
    tile.glass.panel(q,dir(j*1.91),y-.4+j*.42,d*2,6+d,0xf7f4e6,T.foam,2,2,-1,-1)
    tile.glass.flat(q,dir(j*1.19),y+.105+j*.003,d,d,0xf8fff1,T.foam,2,2,-1,-1)
    for(let k=0;k<5;k++)tile.near.panel(add(p,dir(j*3+k),.27),dir(j),y+.168,.056,.13,0xd4ffef,T.spray,0,0,j*7+k,.62+.3*k)
  }
}
function plants(tile,f){
  const p=f.p[0],k=f.isle,y=f.structure.start,r=random(hash(f.id,tile.seed))
  if(!tile.owns(p))return
  const m=tile.base,h=k.height||4,colour=r.pick([0x557343,0x5c783a,0x46643d,0x678442])
  if(k.role==='palm'){
    const tip=add(p,dir(r(0,TAU)),r(.3,1.45))
    m.beam(at(p,y-.23),at(tip,y+h),.33,0x886442,T.bark,8,.16)
    for(let i=0;i<12;i++){
      const t=dir(i*2.4),v=normal(t),q=add(tip,t,r(1.46,2.47)),end=add(q,t,r(1.23,2.4))
      const z=y+h+r(-.51,1.62),a=at(add(q,v,.48),z),b=at(add(q,v,-.48),z)
      m.tri(at(tip,y+h),a,b,colour,T.frond)
      m.tri(a,at(end,z-1.63),b,colour,T.frond)
      if(i%3===0)tile.near.pole(add(tip,t,.29),y+h-.54,.51,.17,0xa84e25,T.leaf,7)
    }
  }else if(k.role==='cypress'){
    m.pole(p,y,h*.51,.18,0x695645,T.bark)
    for(let i=0;i<4;i++)m.pole(p,y+h*(.16+.14*i),h*.42,1.29-i*.139,0x2a523b,T.leaf,9,.13)
  }else{
    m.pole(p,y,h*.65,.155,0x6c4b38,T.bark)
    m.pole(p,y,.51,1.24,0x976348,T.brick,10,1.4)
    for(let j=0;j<6;j++){
      const q=add(p,dir(j*2.4),.91)
      const top=y+h*r(.79,1.12)
      m.beam(at(p,y+.91),at(q,top-.4),.081,0x644132,T.wood,5)
      m.pole(q,top-1.22,1.57,1.01,scale(colour,r(.91,1.1)),T.leaf,7,.53)
      for(let i=0;i<3;i++)tile.near.pole(add(q,dir(j*2.4+i-1),.88),top-r(.54,1.31),.176,.09,0xebba53,T.solid,6)
    }
  }
  tile.solid(p,p,y,h*.69,null,k.role==='orchard'?1.28:.24)
}
function watercourse(tile,f){
  const k=f.isle
  if(k.covered){
    const a=f.p[0],b=f.p.at(-1),u=unit(sub(b,a))
    for(const p of [a,b]){
      if(!tile.owns(p))continue
      const y=p===a?f.structure.start:f.structure.end
      tile.base.beam(at(add(p,u,-1.52),y+.14),at(add(p,u,1.52),y+.14),.91,0x928878,T.precast,13)
      tile.base.beam(at(add(p,u,-1.55),y+.14),at(add(p,u,1.55),y+.14),.697,0x283336,T.solid,13,.697,true)
    }
    return
  }
  sections(tile,f,8,e=>{
    const w=k.width,r=Math.abs(e.h-e.y)/e.len
    if(f.tags.waterway!=='river'&&r<.1){
      for(const s of [-1,1]){
        ribbon(tile.base,e,.23,.18,.46,0x928974,T.ashlar,s*(w*.5+.04))
      }
    }
    if(r>.04||w>5){
      for(const s of [-1,1]){
        const q=add(e.p,e.v,s*.25*w)
        tile.glass.flat(q,e.u,(e.h+e.y)*.5+.095,e.len*.68,w*.29,0xaddcd9,T.foam,2,2,-1,-1)
      }
    }
  })
}

export function islandRocks(tile,f){
  const k=f.isle,p=f.p[0],y=f.structure?.start,m=tile.base
  if(k.role==='stack')stack(tile,f)
  if(k.role==='spring')spring(tile,f)
  if(k.role==='channel')watercourse(tile,f)
  if(['orchard','cypress','palm'].includes(k.role))plants(tile,f)
  if(k.role==='hazard')for(const [i,p] of f.p.entries()){
    const end=f.p[(i+1)%f.p.length],n=Math.ceil(dist(p,end)/8)
    for(let j=0;j<n;j++){
      const q=lerp(p,end,j/n)
      if(!tile.owns(q))continue
      const h=tile.h(q)
      m.pole(q,h-.3,1.74,.155,0xa74026,T.enamel,6)
      m.pole(q,h+.84,.21,.167,0xeee2c2,T.mark,6)
    }
  }
  if(!tile.owns(p))return
  if(k.role==='sign'){
    for(const s of [-1,1])m.pole(add(p,[1,0],1.15*s),y-.12,2.21,.081,0x4c4940,T.metal)
    signboard(tile,p,[1,0],y+1.58,k.text,0x235979,3.6)
    tile.solid(add(p,[1,0],-1.15),add(p,[1,0],1.15),y,2.45)
  }
  if(k.role==='cairn'||k.role==='stone'){
    const r=random(hash(f.id,tile.seed)),size=k.height||1.36
    for(let i=0;i<4;i++)slab(m,p,y+size*i*.22,r,dir(i+.61),size*(.58-.1*i),size*.37,
      k.role==='cairn'?0x958877:0xca9163,false)
    tile.solid(p,p,y,size,null,.41*size)
  }
}

// Independent sector streams and a border check keep old caches, road
// reservations and silhouettes stable as the player approaches a site.
export function islandCover(tile){
  const [x,z]=tile.origin,r=random(hash(tile.key+'/cover',tile.seed))
  const exclusions=tile.fs.filter(f=>f.isle&&(f.isle.role==='wall'||f.tags.highway||f.tags.railway||
    f.tags.building||['deck','service','gate','visit','paddock','parking','apron','pitch','refinery','steelworks','logistics'].includes(f.isle.role)))
  function free(p,width){
    for(const f of exclusions){
      const d=width+(f.isle.role==='parking'?5:(f.isle.width||0)*.5)
      if(p[0]<f.box[0]-d||p[0]>f.box[2]+d||p[1]<f.box[1]-d||p[1]>f.box[3]+d)continue
      if(f.kind==='point'||f.kind==='area'&&inShape(p,f))return false
      for(let i=1;i<f.p.length;i++)if(segDist2(p,f.p[i-1],f.p[i])<d*d)return false
    }
    return true
  }
  // Thin, chipped slabs follow the same strike along the headland.
  // A few tufts take hold in sheltered cracks away from the path.
  function shelf(q,y,i){
    const split=random(hash(tile.key+'/shelf/'+i,tile.seed))
    const strike=dir(.42+.26*Math.sin(q[1]*.064)),v=normal(strike)
    const sheltered=split()<.54
    for(let j=0;j<2;j++){
      const centre=add(q,strike,split(-.72,.72)+j*.56)
      if(!tile.owns(centre)||!free(centre,1.27))continue
      const level=tile.h(centre)
      if(Math.abs(level-y)>.28)continue
      const span=split(.39,1.21)*(1-.22*j)
      // Only the exposed lip and tilted top emerge from the turf.
      const rock=(x,z,h)=>{
        const p=add(add(centre,strike,x*span),v,z*span)
        return at(p,tile.h(p)+h*span)
      }
      const ink=scale(0x726c66,split(.73,1.16))
      const a=rock(-.88,-.51,-.08),b=rock(.75,-.33,-.08)
      const c=rock(.93,.31,.087),d=rock(-.63,.26,.183)
      const e=rock(.93,.31,-.07),f=rock(-.63,.26,-.07)
      tile.near.quad(a,d,c,b,ink,T.stone)
      tile.near.quad(f,e,c,d,scale(ink,.73),T.stone)
      tile.near.tri(a,f,d,ink,T.stone)
      tile.near.tri(b,c,e,ink,T.stone)
      if(sheltered){
        const tuft=add(centre,v,span*split(.56,1.03))
        if(tile.owns(tuft)&&free(tuft,.58)&&Math.abs(tile.h(tuft)-level)<.24)
          weeds(tile,tuft,split,split(.24,.42),split(.54,1.12))
      }
    }
  }
  for(let i=0;i<536;i++){
    const q=[x+r(-64,64),z+r(-64,64)],t=islandSample(tile.world,...q)
    if(!t||t.water||t.inundation||!free(q,1.45))continue
    const y=tile.h(q),c=t.cover,axis=dir(r(0,TAU))
    if(['scree','gravel','basalt','bare_rock','glacier'].includes(c)){
      const glacier=c==='glacier',lava=c==='basalt',bare=c==='bare_rock'
      const toe=t.slide==='runout',scar=t.slide==='scar'
      const big=i<(toe?258:scar?126:glacier?13:lava?181:bare?12:45)
      if(!big&&i>310)continue
      const size=big?(toe?r(.67,3.25):scar?r(.52,1.31):lava?r(.59,2.21):r(.59,1.74)):r(.09,.45)
      if(size>1.38&&!free(q,size+.2))continue
      const col=glacier?0xa2ccdc:lava?0x403333:toe?0x85796d:scar?0xb6a793:t.bedrock==='sandstone'?0xca854d:0x837c73
      const h=size*r(lava?.31:.43,glacier?1.98:lava?.75:.97)
      const grain=lava?dir(1.52+Math.sin(q[1]*.093)*.29):axis
      const cape=bare&&t.bedrock==='basalt'
      // A metre of map and a sloping terrain triangle can straddle
      // the lip together. Roll loose chips back onto the dry shelf
      // instead of pinning them halfway up a vertical face.
      let anchor=q
      if(cape&&!big&&Math.abs(t.h-y)>.75){
        for(const delta of [[2,0],[-2,0],[0,2],[0,-2]]){
          const p=add(q,delta)
          if(tile.owns(p)&&free(p,.95)&&Math.abs(tile.h(p)-t.h)<.55){
            anchor=p
            break
          }
        }
      }
      slab(big?tile.base:tile.near,anchor,anchor===q?y:tile.h(anchor),r,grain,size,h,scale(col,r(.77,1.32)),!big,
        cape?p=>tile.h(p):null)
      if(cape&&t.margin>3&&i%3===0&&free(q,2.4))shelf(q,y,i)
      if(big&&(lava||t.slide)){
        tile.shadows.push([q,size*1.25,size*.95,Math.atan2(grain[1],grain[0])])
        // Use an independent stream so grains and pioneer plants can
        // change at close range without relocating distant boulders.
        const scatter=random(hash(tile.key+'/talus/'+i,tile.seed))
        for(let j=0;j<2;j++){
          const a=add(q,dir(scatter(0,TAU)),size*scatter(.84,1.52))
          if(!tile.owns(a)||!free(a,.75))continue
          const rock=tile.h(a),radius=scatter(.17,.45)*size
          if(lava&&j===0&&scatter()<.16)weeds(tile,a,scatter,.27,.57)
          else slab(tile.near,a,rock,scatter,grain,radius,radius*.73,scale(col,scatter(.87,1.26)),true)
        }
      }
      if(big&&size>1.34)tile.solid(q,q,y-.29,h+.29,null,size*.61)
    }else if(c==='grassland'){
      if(i<18&&t.island!=='Meridian'&&free(q,4)&&t.margin>22&&t.canopy!==0)
        tree(tile,q,tile.key+'/wood/'+i,r(4.8,10.7),t.biome==='upland'?'fir':'broad',true)
      else if(i<300)weeds(tile,q,r,r(.18,.55),.9)
    }else if(c==='tundra'){
      if(i%3===0)slab(tile.near,q,y,r,axis,r(.17,.64),r(.08,.29),0x63574c,true)
      else weeds(tile,q,r,.29,.77)
    }else if(c==='field'){
      const u=[1,0]
      for(let j=-1;j<=1;j++){
        const p=add(q,u,j*.42)
        tile.near.panel(p,u,y-.06,.76,.94,0xbdac4e,T.weeds)
        tile.near.panel(p,[0,1],y-.06,.76,.88,0xbca23f,T.weeds)
      }
    }else if(c==='sand'&&i<33)weeds(tile,q,r,.21,.73)
  }
}
