import {sampleWaterscape} from '../Elsewhere/src/waterscapes.js'
import {add,at,dir,dist2,dot,gridHash,hits,inShape,noise,normal,random,scale,sub,TAU,unit} from './geo.js'
import {norm,T} from './mesh.js'
import {slab} from './talus.js'
import {riverDepth,riverSample} from './riverbed.js'
import {roadSpace} from './roadside.js'

// A stream rounds its gravel, unlike the exposed, fractured crag on
// the shore. A low cap with a ring of washed shoulders needs 13 vertices.
function cobble(m,p,y,r,size,c){
  const h=size*r(.24,.56),theta=r(0,TAU),aspect=r(.56,.93)
  const axis=dir(theta),side=normal(axis)
  const k=m.vertex(at(p,y+h),[0,1,0],.5,.5,T.stone,c)
  for(let i=0;i<6;i++){
    const a=i*TAU/6+r(-.13,.13)
    const u=add([axis[0]*Math.cos(a),axis[1]*Math.cos(a)],side,Math.sin(a)*aspect)
    const w=r(.87,1.06)*size
    m.vertex(at(add(p,u,w*.73),y+h*r(.55,.83)),norm([u[0],.88,u[1]]),i/6,.45,T.stone,c)
    m.vertex(at(add(p,u,w),y-h*.61),norm([u[0],.09,u[1]]),i/6,0,T.stone,scale(c,.82))
    const j=k+1+i*2,next=k+1+(i+1)%6*2
    m.indices.push(k,next,j,j,next,next+1,j,next+1,j+1)
  }
}

function gravel(tile,p,y,r,axis,cover){
  const stone=cover==='bare_rock',shell=cover==='mud'||cover==='sand'
  const size=stone?r(.37,.88):shell?r(.052,.14):r(.12,.36)
  const c=r.pick(stone?[0x756e62,0x847a71,0x656461]:shell?
    [0xc1b29c,0x777b7d,0xeee4d0]:[0xb4ac95,0x777a7a,0x8f887b,0x736964,0xba976c])
  if(stone)slab(tile.base,p,y,r,axis,size,size*r(.32,.62),c,true)
  else cobble(size>.21?tile.base:tile.near,p,y,r,size,c)
  if(size>.19)tile.shadows.push([p,size*1.4,size*1.16,0])
  const n=r.int(1,5)
  for(let i=0;i<n;i++){
    const q=add(add(p,axis,r(-1.15,1.15)),normal(axis),r(-.4,.4))
    if(!tile.owns(q))continue
    cobble(tile.near,q,tile.h(q),r,size*r(.21,.61),scale(c,r(.73,1.37)))
  }
}

// Bleached wood collects in narrow strand lines. Follow the actual ground
// at each end, so even the broken heel touches a steeply shelving beach.
function driftwood(tile,p,y,r,u){
  const axis=unit(add(u,normal(u),r(-.43,.43))),v=normal(axis)
  const q=add(p,axis,r(.78,1.72)),a=add(p,axis,-r(.51,1.2))
  if(!tile.owns(q)||!tile.owns(a))return
  const c=r.pick([0x978473,0xb0a38a,0x796254]),k=r(.069,.13)
  const b=at(p,y+k*.82),end=at(q,tile.h(q)+k*.45)
  tile.base.beam(at(a,tile.h(a)+k*.63),b,k,c,T.bark,6,k*.84,true)
  tile.base.beam(b,end,k*.88,scale(c,1.13),T.bark,6,k*.48,true)
  for(const side of [-1,1]){
    const tip=add(add(q,axis,r(.19,.51)),v,side*r(.14,.41))
    tile.near.beam(end,at(tip,end[1]+r(.01,.23)),k*.41,c,T.bark,4,.014)
  }
  tile.near.beam(b,at(add(p,v,.41),b[1]+.27),k*.46,c,T.bark,5,.019,true)
}

const sedge=[0x727340,0x5d7e4d,0x899853,0x717e44]
const marram=[0xb4ab67,0xa3a557,0xb8ba82,0x999450]
const meadow=[0x7f974e,0x8d9e56,0x91ab52,0x9aaf70]
function tuft(tile,p,y,r,kind,wind){
  const reed=kind==='reed',dune=kind==='marram',flower=kind==='flower'
  const c=r.pick(dune?marram:reed||kind==='rush'?sedge:meadow)
  const h=reed?r(.94,1.68):dune?r(.41,.76):kind==='rush'?r(.38,.87):r(.23,.57)
  const spread=reed?h*.68:h*1.46,theta=r(0,TAU)
  for(let j=0;j<3;j++){
    const u=dir(theta+j*TAU/3)
    tile.base.panel(add(p,u,spread*.18),normal(u),y-h*.13,spread*1.28,h,scale(c,r(.88,1.18)),T.weeds)
  }
  const bloom=r.pick(flower?[0xf3dc8f,0xe7d9d0,0xcb9bba]:dune?[0xe4ca86,0xc7a969]:[0x834729,0x764629])
  for(let i=0;i<5;i++){
    const u=dir(theta+i*2.39),v=normal(u)
    const root=add(p,u,spread*r(.04,.34))
    const length=h*r(.71,1.18),w=(reed?.036:.024)*r(.68,1.23)
    const tip=add(add(root,u,length*r(.11,.46)),wind,length*(dune?.29:.11))
    tile.near.tri(at(add(root,v,-w),y-.063),at(add(root,v,w),y-.063),at(tip,y+length*.86),
      scale(c,r(.89,1.17)),T.solid)
    if(i>=2||!(flower||reed||dune))continue
    const stem=at(add(root,wind,length*(dune?.32:.1)),y+length)
    tile.near.beam(at(root,y-.04),stem,reed?.017:.009,scale(c,1.08),T.solid,3,.008)
    const top=at(add([stem[0],stem[2]],wind,dune?.08:.012),stem[1]+(reed?.19:dune?.11:.065))
    tile.near.beam(stem,top,flower?.051:.029,bloom,T.solid,5,dune?.009:flower?.022:.025,true)
  }
}

// A patch can straddle a sector. Keep the anchors in metre cells and
// trim them against the actual slope, structures and mapped rights of way.
export function buildRiverCover(tile,occupied){
  const [x0,z0,x1,z1]=tile.box,step=2.29
  const clear=roadSpace(tile)
  for(let i=Math.floor(x0/step);i*step<x1;i++)for(let j=Math.floor(z0/step);j*step<z1;j++){
    const seed=gridHash(tile.seed+391,i,j)
    const p=[(i+.14+.72*(seed&255)/255)*step,(j+.14+.72*((seed>>8)&255)/255)*step]
    if(!tile.owns(p))continue
    const h=-riverDepth(tile,p)
    if(!h||h<-.16||h>2.24)continue
    const s=riverSample(tile.riverRows,...p)
    if(!s||s.gap>5.4||s.gap< -1.6||!clear(p,1.23))continue
    if(occupied?.(p,1.86)||tile.blocks.some(b=>b.tags.building&&inShape(p,b)))continue
    const r=random(seed),patch=noise(tile.seed+799,p[0]/15,p[1]/13)
    if(r()>.89+.43*patch)continue
    const y=tile.h(p),u=unit([s.row.dx,s.row.dz])
    if(h<.82&&r()>.54+patch*.44){
      gravel(tile,p,y,r,u,r()<.09?'bare_rock':'gravel')
      if(h>.16&&r()<.071)driftwood(tile,p,y,r,u)
    }else{
      const kind=h<.72&&patch>.19?'reed':h<1.24?'rush':'grass'
      tuft(tile,p,y,r,kind,u)
      if(patch>-.13&&r()<.73){
        const q=add(p,u,r(.49,1.27))
        if(tile.owns(q)&&riverDepth(tile,q)<.07)tuft(tile,q,tile.h(q),r,'rush',u)
      }
    }
  }
}

function scatter(tile,site,p,s,r,foreground){
  const y=tile.h(p),cover=s.cover,wind=site.u
  const meadowFlower=()=>tuft(tile,p,y,r,foreground||r()<.29?'flower':'grass',wind)
  if(cover==='gravel'){
    gravel(tile,p,y,r,wind,cover)
    if(foreground||r()<.043)driftwood(tile,p,y,r,wind)
  }else if(cover==='bare_rock'){
    if(foreground||r()<.52)gravel(tile,p,y,r,wind,cover)
    else meadowFlower()
  }else if(cover==='sand'){
    if(s.height>.89)tuft(tile,p,y,r,'marram',wind)
    else if(r()<.16)driftwood(tile,p,y,r,wind)
    else gravel(tile,p,y,r,wind,cover)
  }else if(cover==='mud'){
    if(r()<.083)driftwood(tile,p,y,r,wind)
    else gravel(tile,p,y,r,wind,cover)
  }else if(cover==='wetland'){
    tuft(tile,p,y,r,site.channel&&!foreground?'reed':'rush',wind)
  }else if(s.bankWater==='lake'&&s.bankDistance<9){
    tuft(tile,p,y,r,'reed',wind)
  }else if(s.bankWater==='river'&&s.bankDistance<6){
    if(r()<.12)driftwood(tile,p,y,r,wind)
    else gravel(tile,p,y,r,wind,'gravel')
  }else meadowFlower()
}

function density(s){
  if(s.cover==='gravel')return .75
  if(s.cover==='wetland')return .64
  if(s.cover==='bare_rock'||s.cover==='mud')return .26
  if(s.cover==='sand')return s.height>.9?.38:.24
  if(s.bankDistance<9)return .76
  return s.part==='meadow'||s.part==='levee'?.35:.19
}

export function buildBankCover(tile,site){
  const banks=site.banks?.filter(b=>hits(b.f.box,tile.box))
  if(banks&&!banks.length)return
  const [x0,z0,x1,z1]=tile.box,step=5.6
  const views=site.stops.map(({p,look})=>({p,u:unit(sub(look,p))}))
  // Salting world cells keeps patches intact when a streamed boundary
  // cuts a band of reeds. The anchor belongs to exactly one sector.
  for(let i=Math.floor(x0/step);i*step<x1;i++)for(let j=Math.floor(z0/step);j*step<z1;j++){
    const seed=gridHash(site.seed+884,i,j),r=random(seed)
    const p=[(i+r(.05,.95))*step,(j+r(.05,.95))*step]
    if(!tile.owns(p))continue
    const s=sampleWaterscape(site,...p,0)
    if(!s||s.water)continue
    const patch=noise(site.seed+413,p[0]/24,p[1]/19)
    if(r()>density(s)*(.88+patch*.96))continue
    if(views.some(({p:q,u})=>{
      const d=dist2(p,q)
      return d<12||d<150&&dot(sub(p,q),u)>.85*Math.sqrt(d)
    }))continue
    scatter(tile,site,p,s,r,false)
  }
  // Small foreground details at either side of a viewpoint frame the
  // approach without a collision cylinder or stems across the sight line.
  for(const [i,{p,u}] of views.entries())for(const side of [-1,1]){
    const r=random(gridHash(site.seed+491,i,side))
    const q=add(add(p,u,r(4.1,6.2)),normal(u),side*r(2.3,3.15))
    if(!tile.owns(q))continue
    const s=sampleWaterscape(site,...q,0)
    if(s&&!s.water)scatter(tile,site,q,s,r,true)
  }
}
