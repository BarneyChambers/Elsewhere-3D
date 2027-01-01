import {militaryClearings} from './military-plan.js'
import {shireCrown,shireFan} from './shire-trees.js'
import {pollardHead,shireWillow} from './shire-willow.js'
import {treeHarvest,bushHarvest} from './stock/gathering.js'
import {planting,leaves,regionalTree} from './planting.js'
import {bankRegrowth,plantCover,stationAprons} from './ground-cover.js'
import {earthworkSampler} from '../Elsewhere/src/road-verge.js'
import {depositAt} from '../Elsewhere/src/sediment.js'
import {canyonSample} from '../Elsewhere/src/canyons.js'
import {formationCover} from './geomorphology.js'
import {sampleWaterscape} from '../Elsewhere/src/waterscapes.js'
import {ledges,buildLedges} from './ledges.js'
import {rock,slab,screePatch} from './talus.js'
import {terrainField,wildCover,columnar} from './habitat.js'
import {standProfile,windTuft,herbPatch} from './understory.js'
import {roadSpace} from './roadside.js'
import { BatchLayout,T,plus,norm,cross3,minus } from './mesh.js'
import { at,add,sub,unit,dir,dist2,normal,scale,clamp,hash,gridHash,random,roll,mix,TAU,noise,contains,inShape,inside,segments,segDist2,width,water,street,rect,centerBox,hits,pad,SIZE,HALF } from './geo.js'
import {russianTree} from './russian-trees.js'
import {vergeCover} from './verge-cover.js'
import {roadEdge} from './road-edge.js'
import {pavedGarden} from './park-plans.js'
import {pavedWell} from './chinese-court-roofs.js'
import {rearYard,yardStone} from './chinese-rear-plan.js'
import {plantedTree,trainedBoughs} from './chinese-trees.js'

// Trim foliage to neighbouring footprints while retaining the mapped trunk.
function clearance(tile,p,max){
  let d=max*max
  for(const block of tile.blocks){
    const b=block.box
    if(!block.tags.building||p[0]<b[0]-max||p[1]<b[1]-max||p[0]>b[2]+max||p[1]>b[3]+max)continue
    for(let i=0;i<block.p.length;i++)d=Math.min(d,segDist2(p,block.p[i],block.p[(i+1)%block.p.length]))
  }
  return Math.sqrt(d)
}
function leafFan(mesh,a,b,w,c,twist=0,floor=-Infinity,top=Infinity) {
  const v=norm(minus(b,a))
  const h=norm(cross3(v,Math.abs(v[1])>.98?[1,0,0]:[0,1,0]))
  const e=cross3(h,v)
  const u=plus(h.map(x=>x*Math.cos(twist)*w*.5),e,Math.sin(twist)*w*.5)
  // A tilted spray may reach far beyond its twig. Keep both corners
  // inside the crown without moving the junction on the branch.
  const limit=Math.max(0,Math.min(a[1]-floor,b[1]-floor,top-a[1],top-b[1]))
  u[1]=clamp(u[1],-limit,limit)
  // Shade the spray as a rounded mass facing out from the branch.
  // A shared world-space normal lights every tree from the same side.
  const n=norm([v[0],.565+.295*v[1],v[2]])
  mesh.quad(plus(a,u,-1),plus(a,u),plus(b,u),plus(b,u,-1),c,T.leaf,1,1,n)
}
export function onApron(tile,p,radius=1.45,groundCover=false){
  const aprons=tile.plantingAprons??=stationAprons(tile).concat(militaryClearings(tile))
  for(let i=0;i<aprons.length;i++){
    // Rail pads clear grass and weeds without moving saved trees or forage.
    if(aprons[i].rail&&!groundCover)continue
    const {p:c,u,w,d}=aprons[i],x=p[0]-c[0],z=p[1]-c[1]
    if(Math.abs(x*u[0]+z*u[1])<=w*.5+radius&&Math.abs(z*u[0]-x*u[1])<=d*.5+radius)return true
  }
  return false
}
// These sites grow their own plants on the surveyed ledges and banks.
// Exclude the identical footprint for both real trunks and aerial crowns.
function surveyedPlanting(tile,p){
  if(tile.waterscapes?.length)for(const site of tile.waterscapes){
    if(inside(p,site.box)&&sampleWaterscape(site,...p))return true
  }
  if(tile.canyons?.length)for(const site of tile.canyons){
    const s=canyonSample(site,...p)
    if(s&&s.weight>.02&&Math.abs(s.lateral)<s.wall+3)return true
  }
  return false
}

// Aerial crowns and rooted trees must share the exclusions of the same
// survey. Reject fresh rock or displaced soil even just outside the road
// reservation. A generation-local index avoids surveying the entire map.
function roadsideSection(tile,p){
  if(tile.bankSample===undefined)tile.bankSample=tile.world?.groundAt&&tile.box?
    earthworkSampler(tile.seed,tile.fs,tile.box):null
  if(!tile.bankSample)return null
  return tile.bankSample(p[0],p[1],(x,z)=>tile.world.groundAt(x,z))
}
function reservedBank(q){
  return q.part==='carriageway'||q.part==='toe drain'||q.part==='shoulder'
}
function bankDetail(tile,p,r,q){
  const lush=bankRegrowth(tile.seed,...p)
  if(q.depth>0&&r()<(.89-.72*lush)*q.exposure){
    // Small, partially buried fragments cannot block the lane. The
    // texture carries the finer debris beyond the individual chips.
    const size=r(.114,.342)
    rock(tile,p,r,size)
    const count=Math.floor(r(0,3.6))
    for(let i=0;i<count;i++){
      const at=add(p,dir(r()*TAU),r(.27,.96))
      if(tile.owns(at))rock(tile,at,r,r(.059,.154))
    }
  }else if(r()<.22+.81*lush){
    if(lush>.72&&r()<.21)bush(tile,p,r,r(.28,.71))
    else weeds(tile,p,r,r(.18,.43),r(.68,1.27),3)
  }
}

// Check mapped trees, orchard rows and decorative plantings against the
// same full-width roads before emitting geometry, collisions, loot or shade.
export function plantingSpace(tile,p,height=6){
  return !onApron(tile,p)&&cropSpace(tile,p,height)
}
export function cropSpace(tile,p,height=6,minimum=.56){
  if(surveyedPlanting(tile,p))return false
  const roots=clamp(height*.026,.079,.46)*2.96
  const margin=Math.max(minimum,roots-.1)
  if(!roadSpace(tile)(p,margin))return false
  const bank=roadsideSection(tile,p)
  if(bank&&(reservedBank(bank)||bank.exposure>.12||Math.abs(bank.depth)>1))return false
  // A tree rooted under a garden podium can emerge through the lawn or
  // through the steps. Its planters are grown at structural height instead.
  const planted=tile.podiums??=tile.fs.filter(f=>f.propertyId&&f.tags.leisure==='garden'||f.hydro?.kind==='apron')
  for(const f of planted){
    if(!inside(p,pad(f.box,1.74)))continue
    if(inShape(p,f)||f.p.some((v,i)=>segDist2(p,v,f.p.at(i-1))<1.74**2))return false
  }
  const areas=tile.roadAreas??=tile.fs.filter(f=>f.kind==='area'&&!f.tags.tunnel&&
    (f.tags.highway||f.tags['area:highway']||f.highwayStop||f.tags.aeroway==='runway'||f.tags.aeroway==='taxiway'))
  for(const f of areas){
    if(!inside(p,pad(f.box,margin)))continue
    if(inShape(p,f))return false
    for(let i=0;i<f.p.length;i++)if(segDist2(p,f.p[i],f.p[(i+1)%f.p.length])<=margin**2)return false
  }
  return true
}
// A flush soil well with a cast rim supports street planting. Keep
// the rim within the footway and out of a falling tree's vertex range.
export function treeBed(tile,p,u,space){
  const n=tile.near,v=normal(u),d=Math.min(.54,space-.01)
  n.drape(tile,p,u,.021,1.264,2*d-.102,0x534135,T.gravel)
  for(const s of [-1,1]){
    n.drape(tile,add(p,v,s*(d-.03)),u,.032,1.363,.06,0x45423c,T.metal)
    n.drape(tile,add(p,u,s*.654),u,.032,.057,2*d-.12,0x45423c,T.metal)
  }
}

export function tree(tile,p,id,size,mode='broad',decor=false,bed=false,avenue,toWater){
  if(!plantingSpace(tile,p,size))return false
  const m=tile.base,n=tile.near
  const seed=hash(id,tile.seed),r=random(seed)
  const y=tile.h(p),h=size||r(6,13),willow=mode==='shireWillow'
  const rad=willow?clamp(h*.0197+r(.092,.11),.209,.312):clamp(h*r(.012,.026),.079,.46)
  const village=mode==='shireBroad'||tile.district?.shire
  mode=planting(tile.env,tile.district,p,tile.seed,mode)
  const rounded=village&&mode==='green'
  const ever=mode==='pine'||mode==='cypress'
  const white=r()<.18&&!ever,bare=mode==='bare'||mode==='broad'&&r()<.105
  const bark=white?0xb4ada0:r.pick([0x655240,0x5e5747,0x716358,0x544539,0x4e463c])
  const original=leaves[mode]?r.pick(leaves[mode]):mode==='garden'?r.pick([0x747b35,0x879439,0x6f8935,0x4e723a,0xaf6a29]):ever?0x525c40:tile.env.biome==='rainforest'?0x628043:r.pick([0xab5830,0xcc762d,0x976038,0xcb8d3d,0xb59841,0x797830,0xb28137,0x9e8041,0x7c7736])
  const local=!bare&&!willow&&tile.district?.lang==='zh'&&plantedTree(tile,p,mode,bed)
  const tint=willow?leaves[mode][(seed>>>0)%leaves[mode].length]:local?.colour??original
  const gap=clearance(tile,p,h*.81)
  const bearing=r(0,TAU),axis=willow&&toWater&&Math.hypot(...toWater)>.01?unit(toWater):dir(bearing)
  const lean=(willow?r(.044,.086):r(-.105,.105))*Math.min(1,gap/h*1.49)
  const trunk=t=>{
    const bend=h*lean*t*t
    return [p[0]+axis[0]*bend,y+t*h,p[1]+axis[1]*bend]
  }
  tile.solid(p,p,y,willow?pollardHead(h)+.317:h*.62,null,rad)
  const stand=mode==='pine'&&decor&&h>=5
  if(stand){
    const reach=.19*h+rad*2
    tile.shadows.push([p,reach,reach*.89,bearing,'pine'])
  }else tile.shadows.push([p,rad*6+.5,rad*6,0])
  const base=m.n,near=n.n
  function finish(){
    if(local)trainedBoughs(tile,local,mode,trunk,h,rad,gap)
    // Mature trunks over 63 cm across stay rigid. Otherwise remember
    // only the two vertex ranges, before adding the ground vegetation.
    if(rad<.315)tile.solids.at(-1).tree={base,near,n:m.n-base,m:n.n-near,h,lx:axis[0]*lean,lz:axis[1]*lean}
    if(!decor&&r()<.44){
      const spot=add(p,axis,willow?.737:.42)
      tile.loot(id+'/wood',spot,(willow?tile.h(spot):y)+.21,'woodland','Forage',null,
        {gathering:treeHarvest(id,tile.seed,bare?'bare':mode)})
    }
    if(!bed){
      const terrace=tile.homeCourts?.find(f=>inShape(p,f))
      if(terrace)treeBed(tile,p,unit(sub(terrace.p[1],terrace.p[0])),.55)
      weeds(tile,p,r,.36,.9,3)
    }
    if(!ever&&mode!=='palm'&&mode!=='date')tile.debris?.tree(id,p,h)
    return true
  }
  if(willow){
    // Keep variations in the drooping sprays independent of the forage roll.
    shireWillow(tile,random(hash(id+'/shoots',tile.seed)),trunk,gap,h,rad,tint,axis)
    return finish()
  }
  if(mode==='shireOak'||mode==='shireApple'){
    shireCrown(tile,mode,r,trunk,gap,h,rad,tint)
    return finish()
  }
  if(avenue&&decor&&!bare&&russianTree(tile,avenue,mode,trunk,r,h,rad,gap,tint,leafFan))return finish()
  if(regionalTree(tile,mode,r,trunk,gap,h,rad,tint))return finish()
  m.beam(trunk(-.024),trunk(.34),rad*1.32,bark,T.bark,7,rad*.8,'base')
  m.beam(trunk(.34),trunk(.7),rad*.84,bark,T.bark,6,rad*.42)
  m.beam(trunk(.7),trunk(rounded?.927:1),rad*.46,bark,T.bark,5,.021)
  if(stand){
    pineFoot(tile,p,y,r,rad,bark)
    pineCrown(tile,trunk,r,h,rad,gap,bark)
    return finish()
  }
  for(let i=0;i<4;i++){
    const d=dir(i*1.57+r())
    n.beam(trunk(.09),at(add(p,d,rad*2.9),y-.011),rad*.57,bark,T.bark,4,.044)
  }
  // The broad crown fills in at the shoulder. Conifers keep a low tier
  // and narrow towards the leader. Keep the random stream common with
  // standing timber so forage and nearby props keep the same identities.
  const floor=y+(rounded?Math.min(2.21,h*.307):.088*h),top=y+1.096*h
  const count=ever?16:(decor?8:12)
  for(let i=0;i<count;i++){
    const phase=(i+.25)/count
    const d=dir(i*2.399+r(-.35,.35)),v=normal(d)
    const t=(ever?.217:.265)+(ever?.742:.59)*phase
    const width=mode==='cypress'?.026+.068*Math.sin(.683+phase*2.44):
      ever?.231*(1-phase)+.035:r(.196,.279)*(.71+.33*Math.sin(.45+phase*3.53))
    const spread=Math.min(gap*.375,h*width)
    const a=trunk(t)
    const lift=ever?.014:r(.115,.231)*(1-.62*phase)
    const b=plus(a,[spread*d[0],h*lift,spread*d[1]])
    const mid=plus(a,minus(b,a),.56)
    mid[1]-=spread*(ever?.044:.132)
    m.beam(a,mid,rad*(1-t)*.64,bark,T.bark,4,rad*.22)
    n.beam(mid,b,rad*.25,bark,T.bark,3,.015)
    for(let j=-1;j<=1;j++){
      const arm=spread*j*(ever?.41:.54)
      const tip=ever?r(.0,.092):r(.052,.146)*(1-.57*phase)
      const c=plus(b,[v[0]*arm,tip*h,v[1]*arm])
      c[1]=Math.min(c[1],y+h*1.026)
      const end=plus(c,[d[0]*spread*.39,ever?-spread*.332:spread*r(.141,.561),d[1]*spread*.39])
      end[1]=Math.min(end[1],y+h*1.066)
      if(bare||j!==0)n.beam(mid,c,Math.max(.012,rad*.17),bark,T.bark,3,.009)
      if(bare){
        for(let k=-1;k<=1;k+=2)n.beam(c,plus(end,[v[0]*.47*k,.52,v[1]*.47*k]),.013,bark,T.bark,3,.003)
      }else{
        const colour=scale(tint,r(.802,1.105)*(.715+.34*phase)),roll=r(-.5,.5)
        if(rounded)shireFan(m,mid,end,d,v,spread,j,roll,colour,floor,top)
        else{
          const start=plus(mid,minus(c,mid),ever?-.51:-.38)
          leafFan(m,start,end,(ever?1.23:1.42)*spread,colour,j*1.02+roll,floor,top)
        }
        if(!decor&&j&&gap>1.16)narrowLeaves(n,c,end,spread,r,tint,floor,top)
      }
    }
  }
  if(!bare)leafFan(m,trunk(.689),trunk(1.074),Math.min(h*(mode==='cypress'?.102:ever?.175:rounded?.426:.307),gap*1.19),tint,r(-1,1),floor,top)
  return finish()
}
// Let the bark flare from the shaft in a single skirt. Each root has
// two hollows, a raised ridge and a toe buried in the actual slope.
function pineFoot(tile,p,y,r,rad,bark){
  const n=tile.near
  if(n instanceof BatchLayout){
    // Three vertices per spoke, with a duplicated seam and two quads
    // between adjacent spokes. Consume all four sets of root dimensions.
    n.n+=13*3
    n.indices.length+=12*12
    for(let i=0;i<12;i++)r()
    return
  }
  const root=()=>[r(-.22,.22),r(2.24,3.19),r(2.4,3.7)]
  const start=root(),dark=scale(bark,.59),mid=scale(bark,.81)
  for(let i=0;i<=4;i++){
    const [turn,length,rise]=i===0||i===4?start:root()
    for(let j=0;j<(i===4?1:3);j++){
      const angle=i%4*TAU/4+turn+(j-1)*.443,u=dir(angle),ridge=j===1
      const toe=add(p,u,rad*(ridge?length:1.57))
      const foot=Math.min(y+rad*.58,tile.h(toe))-.055
      const join=y+rise*rad
      const uv=(i*3+j)/12,k=n.n
      const outward=[u[0],0,u[1]]
      n.vertex(at(toe,foot),norm([u[0],ridge?1.18:.56,u[1]]),uv,0,T.bark,dark)
      n.vertex(at(add(p,u,rad*(ridge?1.74:1.28)),mix(foot,join,ridge?.44:.29)),
        norm([u[0],ridge?.46:.18,u[1]]),uv,.19,T.bark,mid)
      n.vertex(at(add(p,u,rad*.91),join),outward,uv,.43,T.bark,bark)
      if(i||j)n.indices.push(k-3,k-2,k+1,k-3,k+1,k,k-2,k-1,k+2,k-2,k+2,k+1)
    }
  }
}
// Pairs of drooping sprays give the low boughs depth against the sky.
// Each upper bough carries one banked spray. Stagger their inclinations
// so the crown stays full without stacking two sheets at every tip.
export function pineCrown(tile,trunk,r,h,rad,gap,bark){
  const m=tile.base,n=tile.near,floor=trunk(0)[1]+2.35
  const replay=m instanceof BatchLayout
  const hue=r.pick([0x636f42,0x66734b,0x586948,0x5e704f,0x747b51])
  const skirt=Math.max(3.15/h,r(.32,.51)),rings=Math.floor(r(7,10))
  const radius=Math.min(gap*.42,h*r(.191,.269))
  const sweep=r(.09,.51),bias=r(1.24,2.01)
  // Snapped lower twigs break up the bare shaft below the first live tier.
  for(let k=0;k<3;k++){
    const a=trunk(skirt*r(.46,.91)),u=dir(r(0,TAU)),length=radius*r(.13,.36)
    n.beam(a,plus(a,[u[0]*length,r(-.28,.13),u[1]*length]),rad*.23,bark,T.bark,3,.015)
  }
  let angle=r(0,TAU)
  for(let i=0;i<rings;i++){
    const t=i/(rings-1),level=mix(skirt,.945,t)
    const span=radius*(1-.7*t**bias),limbs=r()<.38?5:4
    const lift=.81+.47*t,stem=t<.32
    angle+=r(1.9,3)
    for(let j=0;j<limbs;j++){
      const heading=angle+j*TAU/limbs+r(-.22,.22)
      const length=span*r(.69,1.17),width=length*r(.322,.486)
      const seat=Math.min(.973,level+r(-.048,.048)),drop=length*(sweep+r(-.23,.36)-.39*t)
      const shade=r(.91,1.12)*(.88+.27*t),left=r(.44,1.2),right=r(.44,1.2)
      const folded=t<.24||t<.66&&(j+i)%2===0
      if(replay){
        m.quad()
        if(folded)m.quad()
        if(!stem)continue
      }
      const a=trunk(seat),u=dir(heading)
      const tip=[a[0]+u[0]*length,Math.max(floor,a[1]-drop),a[2]+u[1]*length]
      if(stem)n.beam(a,plus(a,minus(tip,a),.56),rad*(.31-.18*t),bark,T.bark,3,.012)
      if(replay)continue
      const tint=scale(hue,shade),v=normal(u)
      for(let side=folded?-1:1;side<=1;side+=2){
        const bank=folded?(side<0?left:right):(left<right?1:-1)*(.45+left*right*.53)
        const slope=folded?side*.61:bank*.46
        const light=norm([u[0]+v[0]*slope,lift,u[1]+v[1]*slope])
        const wing=[v[0]*width*side,-width*bank,v[1]*width*side]
        const inner=plus(a,wing,folded?-.31:-1),outer=plus(a,wing,folded?.63:1)
        const edge=plus(tip,wing,folded?.88:.68),ridge=plus(tip,wing,folded?-.02:-.68)
        inner[1]=Math.max(floor,inner[1])
        outer[1]=Math.max(floor,outer[1])
        edge[1]=Math.max(floor,edge[1])
        ridge[1]=Math.max(floor,ridge[1])
        m.quad(inner,outer,edge,ridge,tint,T.leaf,1,1,light,-2)
      }
    }
  }
  const top=trunk(r(1.004,1.052)),start=trunk(.798),w=Math.min(.097*h,radius*.47)
  for(let j=0;j<2;j++){
    const [x,z]=dir(angle+j*TAU/4),axis=[x*w,0,z*w]
    m.quad(plus(start,axis,-1),plus(start,axis),plus(top,axis,.19),plus(top,axis,-.19),
      scale(hue,1.23),T.leaf,1,1,[0,1,0],-2)
  }
}
function narrowLeaves(n,c,end,w,r,tint,floor,top){
  const d=plus(end,[r(-.55,.55),r(-.22,.51),r(-.55,.55)])
  d[1]=clamp(d[1],floor,top)
  const start=plus(c,minus(c,d),.8)
  start[1]=clamp(start[1],floor,top)
  leafFan(n,start,d,w*.856,scale(tint,r(.86,1.2)),r(-2,2),floor,top)
}
export function weeds(tile,p,r,h=.48,w=.87,count=2,clumps,colour){
  const sand=tile.playAreas?.some(f=>inShape(p,f))
  // Shared garden and verge streams must consume the same draws when a
  // plant is omitted. The jittered vegetation grid has one seed per site.
  const y=tile.h(p),hidden=onApron(tile,p,w*.65,true)||pavedGarden(tile,p)||
    tile.stoneWells?.some(ring=>contains(p,ring))||tile.houseYards?.some(yard=>yardStone(yard,p))||
    tile.homeCourts?.some(f=>inShape(p,f))
  for(let i=0;i<count;i++){
    const u=dir(r(0,TAU))
    const width=w*r(.84,1.3),height=h*r(.8,1.34),tint=r.pick([0x777644,0x616a43,0x777d46,0x9d8959,0x8d8254])
    const ink=colour??tint
    if(hidden||sand)continue
    if(clumps)clumps.push({p,u,y,width,height,ink})
    else tile.near.panel(p,u,y-.08,width,height,ink,T.weeds)
  }
}
export function bush(tile,p,r,h,solid=false,canopy,sprays,colour){
  const y=tile.h(p),m=tile.base
  h=Math.min(h,clearance(tile,p,h*1.72)*.581)
  if(h<.18)return
  // The tip reaches .76 h from the root and spreads another .66 h.
  // Prune the whole canopy, preserving the original plot random stream
  // even when a narrow gate leaves no room for any of the sprays.
  if(canopy)h*=([1,.76,.55,.36].find(s=>s*h>=.18&&canopy(p,s*h*1.42))??0)
  // A river landing is fitted after the foraging pass. Defer the leaf
  // fans only, keeping the draws and fruit positions of every wild bush.
  const leaves=(tile.landingSites||tile.quayBridges)&&sprays&&!solid?[]:null
  const tint=r.pick([0x777438,0x625b2e,0x7e4828,0x535e32,0x5b663c])
  const c=colour??tint,hidden=!h||onApron(tile,p,h*1.42)
  for(let i=0;i<7;i++){
    const d=dir(i*2.399),end=at(add(p,d,h*r(.18,.76)),y+h*r(.68,1.26))
    const ink=scale(c,r(.75,1.2))
    if(leaves)leaves.push([at(add(p,d,-.12),y-.13),end,h*1.32,ink,i*.7])
    else if(!hidden)leafFan(m,at(add(p,d,-.12),y-.13),end,h*1.32,ink,i*.7)
    if(sprays&&i<3)sprays.push([end[0]-p[0],end[1]-y,end[2]-p[1]])
  }
  if(hidden)return
  if(leaves)(tile.bankShrubs??=[]).push({p,r:h*1.42,draw(){
    for(const args of leaves)leafFan(m,...args)
    tile.shadows.push([p,h,h,0])
  }})
  else tile.shadows.push([p,h,h,0])
  if(solid)tile.solid(p,p,y,h,null,h*.56)
  return true
}
export {rock} from './talus.js'
// Salt keeps the exposed banks open. Reeds follow brackish hollows,
// marram grows in clumps on the dunes and wrack collects by the beach.
function coastGrowth(tile,p,cover,r){
  const y=tile.h(p)
  if(y<.12)return
  const patch=noise(tile.seed+1881,p[0]/23,p[1]/12)
  const fringe=noise(tile.seed+1882,p[0]/6,p[1]/5)
  const wet=cover==='wetland',sand=cover==='sand',beach=cover==='beach'
  if(beach&&y<1.72&&r()<.031){
    const axis=dir(r()*TAU),start=at(p,y+.076),q=add(p,axis,r(.74,2.3))
    tile.near.beam(start,at(q,tile.h(q)+.056),.092,0xb99a75,T.bark,5,.041,true)
    tile.near.beam(start,at(add(p,normal(axis),r(.3,.78)),y+.27),.055,0x95816d,T.bark,4,.022,true)
    return
  }
  if(r()>(beach?.019:sand?.31:wet?.7:.47)+patch*.41+fringe*.15)return
  if(!beach&&!wet&&r()<(sand?.047:.095)){
    bush(tile,p,r,r(.32,sand?.77:1.24))
    return
  }
  const h=wet?r(.72,1.64):r(.29,.77)
  const colour=wet?r.pick([0x867645,0x778041,0x797537]):r.pick([0x948f50,0xc8ad6c,0xbca161])
  const axis=dir(r()*TAU)
  const m=wet||patch>.37?tile.base:tile.near
  m.panel(p,axis,y-.074,1.2*h,h,colour,T.weeds)
  m.panel(p,normal(axis),y-.08,1.46*h,h*.94,colour,T.weeds)
  weeds(tile,add(p,axis,h*.55),r,.72*h,h)
}

// Large water boundaries and forests can run for kilometres. Only edges
// meeting this sector's north/south extent can cross a planting sample.
// Preserve the original vertices, ring direction and crossing arithmetic.
export function plantingArea(f,box){
  if(f.p.length<48)return f
  const scanEdges=[]
  let a=f.p.at(-1)
  for(const b of f.p){
    if(Math.max(a[1],b[1])>box[1]&&Math.min(a[1],b[1])<=box[3])scanEdges.push(a,b)
    a=b
  }
  return {...f,scanEdges}
}
export function plantedInside(p,f){
  if(!f.scanEdges)return inShape(p,f)
  if(!inside(p,f.box))return false
  let yes=false
  for(let i=0;i<f.scanEdges.length;i+=2){
    const a=f.scanEdges[i],b=f.scanEdges[i+1]
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes
  }
  return yes&&!f.holes?.some(r=>contains(p,r))
}

function freeSite(tile,p,obstacles,roads){
  for(let i=0;i<obstacles.length;i++)if(plantedInside(p,obstacles[i]))return false
  for(let i=0;i<roads.length;i++){
    const q=roads[i]
    if(p[0]>=q.x0&&p[0]<=q.x1&&segDist2(p,q.a,q.b)<q.rr)return false
  }
  const {courts,yardSpace,stations}=tile
  if(courts)for(let i=0;i<courts.length;i++)if(inShape(p,courts[i].area))return false
  if(yardSpace)for(let i=0;i<yardSpace.length;i++){
    const yard=yardSpace[i],c=yard[0],u=yard[3]
    const dx=p[0]-c[0],dz=p[1]-c[1]
    if(Math.abs(dx*u[0]+dz*u[1])<=yard[1]+.3&&Math.abs(dz*u[0]-dx*u[1])<=yard[2]+.3)return false
  }
  for(let i=0;i<stations.length;i++)if(dist2(stations[i].p[0],p)<4.1**2)return false
  return true
}

// Sample a seed-stable jittered lattice. Every test is against actual land cover,
// rights of way, water and building polygons, including across the tile margin.
export function vegetation(tile,treesOnly=null,clumps){
  const {fs,origin,seed,env}=tile
  const mouths=fs.filter(f=>f.karst?.stream||f.karst?.kind==='tower')
  const tidal=fs.some(f=>f.delta&&f.kind==='area')
  const occupied=[],layers=[],paths=[],gaps=[]
  for(const f of fs)if(f.kind==='area'&&hits(tile.box,f.box)){
    const t=f.tags
    // Include paving across a streaming seam even when the opposite
    // sector owns the house. Only the weed cards are excluded here.
    if(!treesOnly&&pavedWell(f))(tile.stoneWells??=[]).push(f.holes[0])
    if(!treesOnly&&t.building&&f.p.length===8){
      const yard=rearYard(f)
      if(yard)(tile.houseYards??=[]).push(yard)
    }
    if(t.building||f.shire||f.yard||f.fringe?.part==='yard'||f.abbey||f.ghost||f.hydro||f.polder&&f.polder.kind!=='dunes'||t.amenity==='parking'||t.landuse==='religious'&&(t['elsewhere:village']==='english'||['paved','paving_stones','cobblestone','concrete'].includes(t.surface))
      ||t.aeroway||water(t)||t.leisure==='pitch'||t['area:highway'])occupied.push(plantingArea(f,tile.box))
    else if(t.landuse||t.natural||t.leisure)layers.push(plantingArea(f,tile.box))
  }
  for(const f of fs)if(f.kind==='line'&&(f.tags.highway||f.tags.railway||f.tags.waterway&&!f.tags.tunnel||f.tags.aeroway)){
    const gap=width(f.tags)/2+(f.abbey?4.6:street(f.tags)?roadEdge(f).planting:.56)
    segments(f,pad(tile.box,gap+4),(a,b,u,v,s,e)=>{
      const p=add(a,u,s),q=add(a,u,e)
      paths.push({a:p,b:q,channel:!!(f.tags.waterway||f.tags.aeroway),rr:gap*gap,x0:Math.min(p[0],q[0])-gap,x1:Math.max(p[0],q[0])+gap,
        z0:Math.min(p[1],q[1])-gap,z1:Math.max(p[1],q[1])+gap})
    })
  }
  if(!treesOnly&&tile.paths?.length){
    const reserved=paths.filter(q=>q.channel)
    const details=tile.exteriorDetails??=[]
    details.push(t=>vergeCover(t,p=>freeSite(t,p,occupied,reserved)&&!onApron(t,p,.82,true)&&!surveyedPlanting(t,p)))
  }
  const needles=['taiga','tundra','upland','alpine'].includes(env.biome)
  const arid=['desert','dunes','steppe','savanna','scrub'].includes(env.biome)
  const groups=tile.ledges=ledges(tile)
  if(!treesOnly&&groups.length)buildLedges(tile,groups)
  function onRock(p){
    for(const group of groups)if(dist2(group.p,p)<group.r*group.r)return true
    return false
  }
  const q={},profile={}
  let field=tile.habitat
  const pick=plantCover(tile)
  const maxDensity=.22*(arid?.35:1)
  const spacing=4
  // Reuse one sampler per sector. Reset its seed and counter for each
  // candidate, preserving the same draw order as random(h).
  let h,draw
  const r=(a=0,b=1)=>mix(a,b,roll(h,++draw))
  r.pick=a=>a[Math.floor(r()*a.length)]
  const x0=origin[0]-HALF,z0=origin[1]-HALF
  // Each four-metre row only needs the structures and road segments it touches.
  const obstacles=[],roads=[]
  for(let z=z0;z<z0+SIZE;z+=spacing){
    obstacles.length=0;roads.length=0
    for(const f of occupied)if(f.box[3]>=z&&f.box[1]<=z+spacing)obstacles.push(f)
    for(const q of paths)if(q.z1>=z&&q.z0<=z+spacing)roads.push(q)
    for(let x=x0;x<x0+SIZE;x+=spacing){
      h=gridHash(seed+3757,x/spacing,z/spacing)
      draw=0
      // Distant crowns use draws three and four for selection and height.
      // Check selection before allocating the two jitter coordinates.
      const v=treesOnly?roll(h,3):undefined
      if(treesOnly&&v>=maxDensity)continue
      const p=[x+r(.22,3.78),z+r(.22,3.78)]
      if(groups.length&&onRock(p))continue
      if(!freeSite(tile,p,obstacles,roads)||surveyedPlanting(tile,p)||onApron(tile,p))continue
      const bank=roadsideSection(tile,p)
      if(bank){
        if(reservedBank(bank))continue
        if(bank.exposure>.12||Math.abs(bank.depth)>1){
          if(!treesOnly)bankDetail(tile,p,r,bank)
          continue
        }
      }
      if(mouths.length&&mouths.some(f=>dist2(f.p[0],p)<(f.karst.stream?12:3.2)**2))continue
      if(tidal){
        const deposit=depositAt(tile.world,...p)
        if(deposit){
          if(!treesOnly)coastGrowth(tile,p,deposit.cover,r)
          continue
        }
      }
      let kind=env.biome,area
      for(const f of layers)if(plantedInside(p,f)){
        area=f
        kind=f.tags.leisure||f.tags.landuse||f.tags.natural
      }
      if(pick)kind=pick(p,h,kind,area)
      if(tile.formations?.length){
        const cover=formationCover(tile.formations,p)
        if(cover==='water'||cover==='ice'||cover==='snow'||cover==='passage'||cover==='runout')continue
        if(cover)kind=cover
      }
      // Keep a clear strip along the wire and irregular belts of cover
      // between the paved compounds. The same lattice drives distant
      // crowns, so a clump never moves as the player approaches it.
      let rangeDensity
      if(kind==='military'&&area){
        let margin=Infinity
        for(let i=0,j=area.p.length-1;i<area.p.length;j=i++)
          margin=Math.min(margin,segDist2(p,area.p[i],area.p[j]))
        if(margin>5.5**2){
          const grove=noise(seed+7769,p[0]/57,p[1]/53)
          const copse=!arid&&grove>.65,scrub=grove>(arid?.47:.39)
          kind=copse?'wood':arid?'scrub':'meadow'
          rangeDensity=copse?.11:scrub?.034:.004
        }
      }
      if(!tile.formations?.length&&(kind==='sand'||kind==='desert'||kind==='dunes'||kind==='bare_rock'||kind==='alpine'||kind==='scree')){
        field??=tile.habitat=terrainField(seed,origin)
        const plan=wildCover(env,kind,field(p[0],p[1],q),h)
        if(!plan){
          // Do not advance the tree, loot or collision streams. Work only on
          // vacant mineral sites that passed the same exclusions as roots.
          if(!treesOnly&&(!area||area.surface==='cover')&&!tile.landingSites&&!tile.quayBridges&&
            (kind==='scree'||kind==='bare_rock'||env.biome==='desert'||env.biome==='dunes'))
            screePatch(tile,p,h,q)
          continue
        }
        const {type,height:s,colour}=plan
        if(type==='tree'){
          if(treesOnly)treesOnly(p,s,plan.style,h)
          else tree(tile,p,'thorn/'+x+'/'+z,s,plan.style,true)
        }else if(type==='cactus'||type==='shrub'){
          if(treesOnly){
            if(s>=.93)treesOnly(p,s,type,h,colour)
          }else if(type==='cactus')columnar(tile,p,plan,r)
          else bush(tile,p,r,s,false,null,null,colour)
        }else if(!treesOnly){
          if(type==='tuft')windTuft(tile,p,plan,r)
          else if(type==='grass')weeds(tile,p,r,s,s*2.4,2,clumps,colour)
          else{
            const y=tile.h(p),rise=s*r(.36,.8)
            slab(s<.24?tile.near:tile.base,p,y,r,dir(r(0,TAU)),s,rise,colour,true)
            if(s>.24)tile.shadows.push([p,s*1.32,s*.91,0])
            if(rise>.31)tile.solid(p,p,y,rise,null,s*.76)
          }
        }
        continue
      }
      const dry=arid||kind==='steppe'
      const woods=['wood','forest','taiga','rainforest'].includes(kind)
      const park=['garden','park','recreation_ground','grass','meadow','orchard','vineyard','grassland','heath','scrub'].includes(kind)
      const hard=['ocean','water','lake','pond','glacier','ice','military','pitch','flowerbed','sand','beach','farmyard','retail','commercial','industrial','farmland','allotments'].includes(kind)
      if(hard&&(treesOnly||r()>(kind==='ice'||kind==='glacier'?.21:.06)))continue
      const boulders=['bare_rock','scree','alpine','desert','dunes','glacier','sand','beach','ice'].includes(kind)
      // Grazed paddocks have only occasional trees in the open. The
      // tall oaks belong to the hedge lines and are separately mapped.
      const village=area?.tags['elsewhere:village']==='english'
      const grazed=village&&area.tags.landuse==='meadow'
      const green=village&&area.tags.landuse==='grass'
      const tended=green||grazed||village&&kind==='residential'
      const local=rangeDensity??(grazed?.0022:green?.021:woods?.22:park?.071:kind==='residential'?.026:.013)
      let stand
      if(!village&&!hard&&!boulders&&rangeDensity===undefined&&
        (!area||area.tags.natural||area.tags.landuse==='meadow'||area.tags.landuse==='forest')){
        field??=tile.habitat=terrainField(seed,origin)
        stand=standProfile(env,kind,field(p[0],p[1],q),h,profile)
      }
      const potential=local*(dry?.35:1)
      const density=potential*(stand?.density??1)
      // A mapped wood can straddle a dry sector and a taiga sector.
      // Keep the survey species on both sides, including in the panorama.
      const conifers=woods&&area?.tags.leaf_type==='needleleaved'
      const style=village&&!conifers?(grazed||h%3===1?'shireOak':'shireBroad'):needles||conifers?'pine':dry?'bare':'broad'
      if(treesOnly){
        if(!boulders&&v<density)treesOnly(p,mix(5.3,woods?16:11,roll(h,4))*(stand?.height??1),style,h)
        continue
      }
      const choice=r()
      if(boulders){
        const cluster=noise(seed+8389,p[0]/25,p[1]/19)
        const shore=kind==='sand'||kind==='beach'||kind==='dunes'
        if(choice<(shore?.024:.018+cluster*cluster*.29)){
          const limit=Math.min(shore?.56:2.08,clearance(tile,p,3.6)*.71)
          if(limit>.16){
            const size=.119+Math.pow(r(),1.55)*(limit-.119)
            if(tile.formations?.length){
              const [x,z]=p
              const dx=tile.h([x+size,z])-tile.h([x-size,z])
              const dz=tile.h([x,z+size])-tile.h([x,z-size])
              if(Math.hypot(dx,dz)>1.36*size)continue
            }
            rock(tile,p,r,size)
          }
        }else if(!hard&&choice<.14&&kind!=='alpine')weeds(tile,p,r,.28,.87,2,clumps)
      }else if(!hard&&choice<density){
        tree(tile,p,'oak/'+x+'/'+z,r(5.3,woods?16:11)*(stand?.height??1),style,true)
      }else if(tended){
        // Greens are kept mown around the seats and pump. Taller meadow
        // flowers grow in loose drifts, without dry roadside shrubbery.
        if(!hard&&choice<(grazed?.068:green?.032:.072))weeds(tile,p,r,r(.157,grazed?.36:.237),r(.53,1.05),2,clumps)
      }else if(!hard&&choice>=potential&&choice<(woods?.31:park?.144:.084)){
        const sprays=[],visible=bush(tile,p,r,r(.45,1.54),false,null,sprays,stand?.leaf)
        if(r()<.12&&visible){
          const id='bush/'+x+'/'+z,y=tile.h(p)
          tile.loot(id,p,y+.45,'berry','Gather wild fruit',null,
            {gathering:bushHarvest(id,seed,env,kind),sprays})
        }
      }else if(!hard&&choice<.16+(noise(seed+551,p[0]/21,p[1]/21)*.35+.52)){
        weeds(tile,p,r,stand?r(.58,1.24)*stand.ground:r(.22,.81),r(.6,1.62),2,clumps,stand?.tuft)
        if(stand&&stand.under>.2&&!clumps&&roll(h,523)<(env.biome==='wetland'?.096:env.biome==='rainforest'?.054:.032)&&
          !onApron(tile,p,1.2,true)&&!pavedGarden(tile,p))herbPatch(tile,p,env.biome,r,stand)
      }
      // Keep a sample of unoccupied woodland sites without advancing
      // any of the streams for trees, fruit or the aerial survey.
      if(woods&&choice>=.31&&roll(h,95)<.19)gaps.push({p,h,x,z})
      if(!boulders&&!tended&&r()<.14&&kind!=='ice')tile.near.flat(p,dir(r()*TAU),tile.h(p)+.035,r(.85,2.2),r(.6,2.4),0xcd9656,T.litter)
    }
  }
  return gaps
}

// Finish the stationary branches after trunks and ground cover. The
// harvest and its regrowth never shift another tree's geometry ranges.
export function fruitStems(tile){
  for(const {p,y:height,sprays} of tile.containers){
    if(!sprays)continue
    const y=height-.45
    // The leaves can be almost transparent against snow. Connect the
    // fruit to a visible stem which stays behind when it is picked.
    for(const [dx,dy,dz] of sprays){
      const tip=[p[0]+dx,y+dy,p[1]+dz]
      tile.near.beam(at(p,y),tip,.017,0x60452d,T.bark,4,.008)
      for(const side of [-1,1]){
        const end=[tip[0]+side*.112,tip[1]+.033,tip[2]+side*.055]
        tile.near.beam(tip,end,.039,side===1?0x557b38:0x799346,T.slab,4,.008)
      }
    }
  }
}
