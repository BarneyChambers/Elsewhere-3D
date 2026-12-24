import {buildingHeight,floorFinish} from '../Elsewhere/src/grade.js'
import {entry} from './buildings.js'
import {reserveCycle} from './cycles/street.js'
import {pierGate} from './boat-sites.js'
import {mountainStructure,mountainLink,passConnector} from './mountain-pass.js'
import {roadDistrict,streetFixtures} from './street-fixtures.js'
import {mastPins,mastPitch,wires} from './street-cables.js'
import {clearLamp} from './streetlights.js'
import {touchesJunction} from './junctions.js'
import {parkedShell,parkingRoom,roadworthy,streetBays} from './parking.js'
import {stoneRail,riverside} from './chinese-rivers.js'
import {quayHeight} from './levels.js'
import {signalHead} from './signals.js'
import {socket} from './lamp-impact.js'
import {roadSpace,metroAccess,guardRails,kerbs,travellers,roadSign,wreckModel} from './roadside.js'
import {poster} from './frontage.js'
import {roadEdge} from './road-edge.js'
import {villageLane} from './road-profile.js'
import {villageVerge} from './shire-lanes.js'
import { T } from './mesh.js'
import { tree,treeBed,bush,weeds,rock } from './flora.js'
import { at,add,sub,unit,dir,dist,dist2,dot,area,normal,clamp,hash,random,TAU,inside,inShape,segments,segDist2,width,water,street,lane,vergeWalk,linedRoute,rect,centerBox,hits,pad,SIZE,HALF,basis,lerp,nearest,heading,blocksWalk } from './geo.js'

export function align(tile,p) {
  let best=1e9,u=[1,0],v=[0,1]
  for(const f of tile.paths){
    if(!street(f.tags))continue
    segments(f,centerBox(p,25),(a,b,d,n)=>{
      const s=segDist2(p,a,b)
      if(s<best){
        best=s;u=d;v=n
        if((p[0]-a[0])*n[0]+(p[1]-a[1])*n[1]<0)v=[-n[0],-n[1]]
      }
    })
  }
  return {u,v,d:Math.sqrt(best)}
}
// The bracket, shade and bulb occupy the same slice of the static mesh as
// the column. Impacts can still bend it and switch off the light source.
function lampHead(tile,p,u,y,metal,lit){
  const g=tile.district?.family,m=tile.base,n=tile.near,end=add(p,u,1.21)
  const lens=lit?T.light:T.glass
  const c=lit?0xffce81:0xa9afab
  const brace=(a,b,d)=>n.beam(at(add(p,u,a[0]),y+a[1]),at(add(p,u,b[0]),y+b[1]),d,metal,T.metal,5)
  if(['stone','brick','tile','court','timber'].includes(g)){
    const colour=g==='tile'?0x315367:g==='court'?0x66452f:metal
    const sides=g==='brick'||g==='timber'?4:g==='court'?8:6
    m.beam(at(p,y-.093),at(end,y-.093),.052,colour,T.metal,6)
    brace([0,-.943],[.268,-.441],.035)
    brace([.268,-.441],[.66,-.196],.035)
    brace([.66,-.196],[1.11,-.089],.035)
    m.pole(end,y-.178,.168,.096,colour,T.metal,sides,.23)
    m.pole(end,y-.017,.535,.229,c,lens,sides,.33)
    m.pole(end,y+.5,.086,.394,colour,T.metal,sides,.41)
    m.pole(end,y+.581,g==='court'?.383:.235,.41,colour,T.metal,sides,.066)
    n.pole(end,y+.789,.22,.06,0xa0885c,T.brass,6,.016)
    for(let i=0;i<sides;i++){
      const a=dir(2*Math.PI*i/sides)
      n.beam(at(add(end,a,.224),y-.034),at(add(end,a,.334),y+.515),.019,colour,T.metal,4)
    }
    n.pole(p,y-.012,.303,.083,colour,T.metal,6,.009)
  }else if(g==='lantern'||g==='gallery'||g==='veranda'){
    m.beam(at(p,y-.06),at(end,y+.507),.052,metal,T.metal)
    brace([0,-.78],[.96,.396],.031)
    m.pole(end,y+.28,.253,.066,metal,T.metal,6)
    if(g==='lantern'){
      m.pole(end,y-.19,.531,.171,lit?0xff9a67:0xba5341,lit?T.light:T.slab,8,.21)
      for(const z of [-.236,.303])n.pole(end,y+z,.061,.22,metal,T.metal,8)
      m.pole(end,y+.358,.126,.293,metal,T.metal,8,.12)
    }else{
      m.pole(end,y+.08,.258,.469,0x37665e,T.metal,9,.108)
      n.pole(end,y+.061,.044,.48,0xd4bb87,T.brass,9)
      m.pole(end,y-.132,.202,.082,c,lens,8,.184)
    }
  }else{
    const sleek=g==='glass'
    m.beam(at(p,y-.13),at(end,y+.23),sleek?.087:.052,metal,T.metal)
    if(!sleek)brace([0,-.82],[1.21,.21],.026)
    m.box(end,y+.17,sleek?1.83:.92,sleek?.094:.19,.39,metal,T.metal,u,true)
    m.box(end,y+.12,sleek?1.72:.82,.07,.31,c,lit?T.light:T.metal,u,true)
    if(sleek)n.box(end,y+.221,1.839,.033,.403,0xcdad72,T.brass,u,true)
  }
  return end
}
export function lamp(tile,p,u,id,signal=false){
  if(metroAccess(tile,p,.45))return
  const m=tile.base,n=tile.near,y=tile.h(p),r=random(hash(id,tile.seed))
  const metal=r.pick([0x373e3b,0x40413c,0x434744]),h=signal?3.6:r(5.4,6.35)
  m.pole(p,y,socket,.173,metal,T.metal,8)
  n.pole(p,y+.09,.068,.182,metal,T.metal,8)
  const base=m.n,near=n.n
  const district=signal?null:roadDistrict(tile,id,p),local=streetFixtures(tile,district)
  if(local?.column)local.column(tile,p,u,y,h,district)
  else{
    m.pole(p,y+socket,h-socket,.094,metal,T.metal,7,.047)
    n.pole(p,y+socket,.77-socket,.168,metal,T.metal,8,.133)
    for(const z of [.72,.88,h-.2])n.pole(p,y+z,.068,.153,metal,T.metal,8)
  }
  if(signal){
    signalHead(tile,p,u,y,signal.timing)
    tile.solid(p,p,y,h,null,.16)
    tile.solids.at(-1).lamp={base,n:m.n-base,near,m:n.n-near,u,signal:id}
    return
  }
  const lit=r()<.29
  const end=(local?.lamp||lampHead)(tile,p,u,y+h,metal,lit,district)
  const source=lit?{p:end,y:y+h+.07,kind:'lamp'}:null
  if(source)tile.lights.push(source)
  tile.solid(p,p,y,h,null,.12)
  tile.solids.at(-1).lamp={base,n:m.n-base,near,m:n.n-near,u,source}
}
// Keep every support on its original station so spans still meet across
// sector seams. Only lift a foot that interrupts a direct walk through a
// mapped door. The building may belong to a neighbour or be built later.
const postRadius=.135
function mastFoot(tile,p,y){
  for(const pin of tile.entrances){
    if(dist2(p,pin.p[0])>2.1**2||!pin.id.endsWith('/door'))continue
    const f=tile.ids.get(pin.id.slice(0,-5))
    if(!f?.tags.building||f.kind!=='area'||f.wing||f.split||f.propertyId||Math.abs(area(f.p))<=8)continue
    const e=entry(tile,f),delta=sub(p,e.p)
    if(e.w<=2.48||dot(delta,e.out)<=0||segDist2(p,e.p,add(e.p,e.out,1.18))>=(.33+postRadius)**2)continue
    const floor=tile.relief.floor(f,tile.ids,tile.profiles,tile.airfields)+floorFinish
    const low=floor+3.55
    if(low-y<2.6||low-y>6)continue
    // A triangular bracket fits between shop signs and the window
    // boxes above. On a single storey the plate sits below the eaves.
    const a=add(e.p,e.u,dot(delta,e.u)),h=floor+Math.min(3.39,buildingHeight(f.tags)-.18)
    const iron=0x50575a,m=tile.base,seat=at(p,low+.01)
    m.box(a,h-.138,.23,.276,.154,iron,T.metal,e.u,true)
    m.beam(at(a,h-.094),seat,.056,iron,T.metal,6)
    m.beam(at(a,h+.094),seat,.044,iron,T.metal,6)
    return low
  }
  return y
}
function telegraph(tile,p,v,next,id){
  const m=tile.base,n=tile.near,y=tile.h(p),foot=mastFoot(tile,p,y)
  // A bracket over a working entrance keeps the short timber mast.
  const cut=foot-y,district=!cut&&roadDistrict(tile,id,p)
  const mast=!cut&&streetFixtures(tile,district)?.mast,pins=mastPins(tile,p,v)
  if(mast)mast(tile,p,v,y,pins,district)
  else{
    m.pole(p,foot,8.13-cut,.136-(.136-.088)*cut/8.13,0x66513d,T.wood,7,.088)
    const shift=Math.max(0,pins[3])-.72
    for(let i=0;i<2;i++)m.box(add(p,v,shift*.5),y+7.22+i*.52,1.65+shift,.13,.13,0x64533f,T.wood,v)
  }
  if(!mast)for(const k of pins)n.pole(add(p,v,k),y+7.79,.23,.072,0x969580,T.slab,6,.049)
  if(next)wires(tile,p,v,next,pins)
  tile.solid(p,p,foot,8-cut,null,postRadius)
}
export function bench(tile,p,u,id){
  if(metroAccess(tile,p,1)||tile.paths?.some(f=>blocksWalk(f,p,1)))return
  const y=tile.h(p),v=normal(u)
  const local=streetFixtures(tile)
  tile.prop('bench',p,u,y,local?.seat??0xb6a69e)
  local?.bench?.(tile,p,u,y)
  // The slats rise behind the seated pelvis. Give the seat and the
  // raked back their own heights, preserving the front approach.
  tile.obstacle(p,u,1.84,.653,y,.492)
  tile.obstacle(add(p,v,.225),u,1.84,.203,y+.492,.576)
  tile.shadows.push([p,1.32,.61,Math.atan2(u[1],u[0])])
  tile.fixtures.push({id,p,y:y+.492,floor:y,type:'seat',name:'Sit on bench',front:v.map(n=>-n),depth:.653,span:.49})
}
export function stop(tile,pad,u,f,paintOnly=false){
  // A bus shelter can stand across a train entrance even when its map
  // marker is clear. Keep the pad itself open and try either side for
  // the bench and bag. On a narrow verge retain just the stop sign.
  const clear=(p,r)=>!metroAccess(tile,p,r)&&!tile.paths.some(g=>blocksWalk(g,p,r,r<.25?.14:r))&&
    !tile.blocks.some(g=>g.tags.building&&inShape(p,g))
  const options=[1,-1].map(side=>({side,p:add(pad,u,-1.17*side),b:add(pad,u,2.6*side)}))
    .filter(s=>clear(s.p,.24))
  if(!options.length)return
  const shelter=options.find(s=>clear(s.b,1.72))
  const {p,b,side}=shelter||options[0]
  const local=streetFixtures(tile)
  if(local?.plate&&shelter)(tile.busPads??=[]).push({p:add(pad,u,side*1.295),u,w:5.73,d:1.68})
  if(paintOnly)return
  const y=tile.h(p),m=tile.base,v=normal(u)
  if(local?.plate){
    local.plate(tile,p,u,y,f.tags.name,f)
    if(!shelter)return
    bench(tile,b,u,f.id)
    local.shelter(tile,b,u,y,f)
    return lostBag(tile,b,u,side,f)
  }
  m.pole(p,y,3.08,.05,0x383d3c,T.metal)
  tile.solid(p,p,y,3.08,null,.05)
  m.box(p,y+2.23,.83,.85,.1,0x99452f,T.metal,u,true)
  const lang=tile.district?.lang
  const service=lang==='zh'?'公交':lang==='ru'?'А':lang==='ar'?'حافلة':'BUS'
  tile.label(add(p,v,-.061),u,y+2.36,.8,.54,service,0x883e28,-1,null,true)
  m.panel(add(p,v,-.065),u,y+1.12,.48,.77,0xd4d0b8,T.paper)
  if(f.tags.name)tile.label(add(p,v,-.061),u,y+2.14,1.26,.24,f.tags.name,0x293635,-1,null,true)
  if(!shelter)return
  bench(tile,b,u,f.id)
  for(const s of [-1,1])m.pole(add(add(b,u,s*1.31),v,.53),y,2.36,.065,0x364840,T.metal)
  m.box(b,y+2.35,3.01,.134,1.62,0x384639,T.metal,u,true)
  const screen=add(b,v,.54)
  m.panel(screen,u,y+.16,2.64,2.14,0x465e5d,T.glass)
  // The rear glazing and its posts share a line. Both ends stay open.
  tile.solid(add(screen,u,-1.31),add(screen,u,1.31),y,2.36,null,.075)
  const fare=hash(f.id+'/ticket',tile.seed)%4
  for(const sign of [-1,1]){
    const side=add(add(b,v,.54),u,sign*.642)
    m.box(side,y+.263,1.092,1.597,.047,0x142929,T.metal,u,true)
    for(const s of [-1,1])poster(m,add(side,v,s*.029),u,y+.291,1.023,(fare+(sign===1?1:0))%4,s)
  }
  tile.near.box(b,y+2.307,1.74,.045,.121,0xffcf84,T.light,u,true)
  lostBag(tile,b,u,side,f)
}
function lostBag(tile,b,u,side,f){
  const bag=add(b,u,1.253*side),base=tile.h(bag)
  tile.loot(f.id+'/lost',bag,base+.23,'bag','Abandoned bag')
  tile.obstacle(bag,u,.524,.415,base,.337,f.id+'/lost')
  tile.near.box(bag,base+.015,.524,.319,.374,0x5f6047,T.cloth,u)
  for(const sign of [-1,1]){
    tile.near.box(add(bag,u,sign*.143),base+.009,.043,.337,.391,0x393a33,T.cloth,u)
    tile.near.box(add(bag,u,sign*.091),base+.319,.023,.098,.027,0x393a33,T.cloth,u)
  }
  tile.near.box(bag,base+.411,.203,.031,.029,0x34322f,T.cloth,u)
}
// Collision segments and loot refer to the same generated instance. The
// worker's structured clone preserves these shared references across tiles.
function loose(tile,prop,stock=null){
  prop.mobile=true
  if(stock)prop.contents=stock
  for(let i=1;i<=4;i++)tile.solids.at(-i).loose=prop
}
function bin(tile,p,u,id,r){
  const y=tile.h(p)
  tile.prop('bin',p,u,y,r.pick([0xd4cac3,0x90a4fe,0xfdb699,0xb4aa88]))
  for(let i=0;i<2;i++){
    const a=add(p,u,r(.64,1.1)*(i===0?-1:1))
    tile.prop('sack',a,dir(hash(id+'/'+i)),tile.h(a),0xffffff,i?.096:-.05,i?.95:.8)
  }
  tile.shadows.push([p,1.36,.71,Math.atan2(u[1],u[0])])
  tile.loot(id,p,y+.99,'scrap','Salvage bin')
  tile.obstacle(p,u,.71,.76,y,1.17)
  loose(tile,tile.scenery.at(-3),tile.containers.at(-1))
}
function notice(tile,p,u,id,r,text){
  const y=tile.h(p),m=tile.base
  const local=streetFixtures(tile)
  if(local?.plaque){
    local.plaque(tile,p,u,y,text)
    return tile.solid(p,p,y,2.5,null,.063)
  }
  m.pole(p,y,2.66,.042,0x4c5250,T.metal,6)
  const w=clamp(text.length*.123,1.55,3.3)
  m.box(p,y+2.13,w,.461,.067,0x293a35,T.metal,u,true)
  for(const s of [-1,1])tile.label(add(p,normal(u),.04*s),u,y+2.154,w-.045,.412,text,0x243c37,s,null,true)
  tile.solid(p,p,y,2.5,null,.063)
}
export function crate(tile,p,u,y){
  tile.prop('box',p,u,y,0xac9585)
  tile.shadows.push([p,.7,.57,Math.atan2(u[1],u[0])])
}
export function barrier(tile,p,u,id){
  if(metroAccess(tile,p,1.36))return
  const y=tile.h(p)
  tile.prop('rail',p,u,y,0xc6bfb7)
  tile.prop('cone',add(p,u,1.66),dir(hash(id)))
  tile.obstacle(p,u,2.55,.39,y,1.08)
  loose(tile,tile.scenery.at(-2))
}
export function placeCar(tile,p,u,id,r,drivable=false,wreck){
  const y=tile.h(p)
  if(drivable){
    tile.vehicles.push({id,p,y,yaw:heading(u),model:r.int(0,3),paint:r.pick([0x59665e,0x984d35,0xb8a488,0x456171])})
    return
  }
  const model=wreck??r.int(0,3)
  parkedShell(tile,{id,p,y,u,model})
  if(roadworthy(tile,p,id,wreck===undefined)){
    const running=tile.roadworthy??=new Set()
    running.add(id)
    // Every street pitch has its own stream. Parking lots share one
    // with neighbouring spaces, so keep the old vegetation draws there.
    if(wreck!==undefined)return
  }
  if(tile.explore&&wreck!==undefined)return
  if(r()<.6)weeds(tile,add(p,normal(u),.93),r,.54,1.4)
  if(r()<.34)bush(tile,add(p,u,2),r,.88)
}
function clear(tile,p,r=0,path=false){
  if(metroAccess(tile,p,r))return false
  if(path&&touchesJunction(tile.junctions,p,Math.max(1.15,r)))return false
  if(tile.stations.some(f=>dist2(f.p[0],p)<(3.6+r)**2))return false
  for(const line of tile.tracks)for(let i=1;i<line.p.length;i++)
    if(segDist2(p,line.p[i-1],line.p[i])<(1.96+r)**2)return false
  for(const f of tile.blocks)if(inShape(p,f))return false
  if(path)for(const f of tile.paths){
    // A refuse skip reaches 1.10 m from its centre at each outer corner.
    if(blocksWalk(f,p,Math.max(r,1.16)))return false
    const driveway=f.tags.service==='driveway'
    if(!driveway&&!f.campus&&!lane(f.tags))continue
    // Utility poles and the widest pavement props must clear garages too.
    const w=width(f.tags)/2+(driveway||f.campus?Math.max(r,1.12):r)
    for(let i=1;i<f.p.length;i++)if(segDist2(p,f.p[i-1],f.p[i])<w*w)return false
  }
  return true
}
// Three equal rectangles cover the collision hull. A circle reaching
// the corners of each third includes the .055 m shell used by Space.
const third=4.41/3,parkingRadius=Math.hypot(third/2,1.87/2)+.055
const probes=[-third,0,third]
function intervals(tile,id,s,e,len){
  // Anchor object intervals to the original feature, never to the clipping window.
  return (pitch,margin,fn,halo=0)=>{
    const offset=margin+pitch*random(hash(id+'/'+pitch,tile.seed))()*.78
    for(let j=Math.max(0,Math.floor((s-halo-offset)/pitch));offset+j*pitch<Math.min(e+halo,len-margin);j++){
      const z=offset+j*pitch,r=random(hash(id+'/'+pitch+'/'+j,tile.seed))
      fn(z,r,id+'/'+pitch+'/'+j,j)
    }
  }
}

function parking(tile,f,u,q,len,k,each,record){
  const t=f.tags,w=width(t),id=f.id+'/'+k
  const rural=!vergeWalk(t)&&linedRoute(t),sides=[]
  each(22,7,(x,r,ref,j)=>{
    const side=r()<.5?-1:1
    const offset=Math.max(1.5,w/2-1.16+side*r(-.24,.27))
    const p=q(x,side*offset)
    if(!tile.owns(p)){
      // A neighbouring sector owns this station. Reserve its potential
      // kerb on narrow streets, without creating another copy of the car.
      if(!record&&w<7.1&&r()>=.26)sides[j]=side
      return
    }
    if(w<5.2||!clear(tile,p))return
    const occupied=r()
    if(occupied<.26)return
    const d=r()<.83?r(-.102,.102):r(-.7,.7)
    const angle=Math.atan2(u[1],u[0])+(side===1?Math.PI:0)
    const ax=dir(angle+d)
    const drive=r()<.115
    if(!drive&&(record||villageLane(t)||rural&&occupied<.76))return
    // A parked car spans several metres. Keep its end caps and the
    // centre clear of crossings, path mouths and other roads. Try
    // nearby stations in the same pitch to preserve the car and loot ID.
    const gap=roadSpace(tile)
    const fits=(spot,axis)=>probes.every(d=>gap(add(spot,axis,d),parkingRadius,f.id,k))&&
      rect(spot,axis,4.7,2.1).every(q=>clear(tile,q))
    // A parked saloon can project a corner into the walking line even if
    // its centre is well clear. Reserve a 90 cm passage beside the whole
    // 4.46 × 1.93 m collision hull, including its 5 cm shell. Keep the
    // same survey and angles when replaying the drivable pitches.
    const open=turn=>offset>=2.23*Math.abs(Math.sin(turn))+.965*Math.cos(turn)+.505
    const angles=w<8.5&&Math.abs(d)>.104?[d*.123,d]:[d]
    if(!open(d))angles.push(d*.7,d*.4,0)
    for(const step of [0,3.13,-3.13,5.91,-5.91]){
      const spot=add(p,u,step)
      if(!tile.owns(spot)||x+step<3.76||x+step>len-3.76)continue
      if(!fits(spot,ax))continue
      const turn=angles.find(t=>open(t)&&(t===d||fits(spot,dir(angle+t))))
      if(turn===undefined)continue
      if(record)record(ref,spot,r)
      else{
        sides[j]=side
        const facing=turn===d?ax:dir(angle+turn)
        placeCar(tile,spot,facing,ref,r,drive,wreckModel(id,j,tile.seed))
        if(!drive&&!tile.explore&&!tile.roadworthy?.has(ref))
          tile.debris?.incident(ref,u,side,w/2-offset,side===1?len-x-step:x+step)
        // Oblique, displaced and kerb-hugging cars already occupy a
        // specific clearance pocket. Keep those surveyed positions.
        if(!drive&&!step&&Math.abs(d)<.104&&Math.abs(offset-w/2+1.16)<.18&&tile.roadworthy?.has(ref))
          parkingRoom(tile,f,k,u,spot,x,len,ref,facing,clear)
        if(!drive&&(!tile.explore||tile.roadworthy?.has(ref)))travellers(tile,f,q,x+step,side,u,ref)
      }
      break
    }
  },record?0:11)
  return sides
}

// Classifieds replay only the private-car pitches of a segment. In a
// streamed tile the same callback sequence also places the wrecks.
export function parkedOn(tile,f,record){
  if(!lane(f.tags)||f.tags.tunnel||f.tags.bridge||f.rotary)return
  segments(f,pad(tile.box,width(f.tags)/2+5),(a,b,u,v,s,e,len,k)=>{
    parking(tile,f,u,basis(a,u),len,k,intervals(tile,f.id+'/'+k,s,e,len),record)
  })
}

// Leave the surveyed sweep clear of newspaper boxes, bins and trees.
function inPullIn(tile,p){
  if(!tile.streets)return false
  tile.pullIns??=tile.streets.lanes.flatMap(l=>[...l.fwdBays||[],...l.revBays||[]])
  return tile.pullIns.some(b=>dist2(b.p,p)<8.35**2)
}

function occupyRoad(tile,f,a,b,u,v,s,e,len,k){
  const t=f.tags,w=width(t),id=f.id+'/'+k
  const q=basis(a,u),n=tile.near
  const each=intervals(tile,id,s,e,len)
  const urban=vergeWalk(t),rural=!urban&&linedRoute(t),edge=roadEdge(f),walk=edge.walk
  if(!t.bridge&&!t.tunnel){
    if(villageLane(t)){
      // Keep the private cars and classifieds in step. The parish has
      // its own mapped lights and signs, with no extra kerbside fleet.
      if(w>=5.2)parking(tile,f,u,q,len,k,each)
      return villageVerge(tile,f,a,b,u,v,s,e,len,k)
    }
    tile.debris?.road(id,a,b,u,len,w/2,urban)
    if(walk)kerbs(tile,f,u,q,s,e,len,k)
    else if(rural&&f.detour)guardRails(tile,f,u,v,q,s,e,len,k)
    const sides=parking(tile,f,u,q,len,k,each)
    streetBays(tile,f,k,u,q,s,e,len,clear,sides)
    if(!rural)each(14,4,(x,r,ref)=>{
      const side=r()<.5?-1:1,ax=side===1?u:[-u[0],-u[1]]
      const offset=r(.78,1.71),p=q(x,side*(w/2+offset))
      if(!tile.owns(p)||inPullIn(tile,p)||!clear(tile,p,.18,true)||!roadSpace(tile)(p,.64,f.id,k))return
      const a=r()
      if(a<.19)bin(tile,p,ax,ref,r)
      else if(a<.34){
        crate(tile,p,ax,tile.h(p)); tile.loot(ref,p,tile.h(p)+.7,'crate','Supply crate')
        tile.obstacle(p,ax,.84,.67,tile.h(p),.65)
        loose(tile,tile.scenery.at(-1),tile.containers.at(-1))
      }
      else if(a<.4&&t.name)notice(tile,p,ax,ref,r,t.ref?t.ref+' · '+t.name:t.name)
      else{
        const planted=a<.78?tree(tile,p,ref,r(6.4,12.2),tile.env.biome==='taiga'?'pine':'broad',true,walk,f.id):
          bush(tile,p,r,r(.44,1.23))
        if(walk&&planted)treeBed(tile,p,ax,edge.margin-offset)
      }
    })
    if(!rural)each(29,5,(x,r,ref)=>{
      if(r()>.7||!tile.blocks.length)return
      const side=r()<.5?-1:1,ax=side===1?u:[-u[0],-u[1]]
      const p=q(x,side*(w/2+1.13))
      if(!tile.owns(p)||inPullIn(tile,p)||!clear(tile,p,.42,true))return
      if(tile.entrances.some(f=>dist2(f.p[0],p)<3.8**2))return
      if(tile.scenery.some(f=>dist2(f.p,p)<2.1**2)||tile.lampPoints.some(f=>dist2(f.p[0],p)<2**2))return
      if(!rect(p,ax,2.23,1.48).every(q=>clear(tile,q)))return
      const k=r.pick(['service','papers','hydrant','pallet','bike','dumpster','cone'])
      const y=tile.h(p),angle=Math.atan2(ax[1],ax[0])
      if(k==='bike'){
        reserveCycle(tile,ref,p,ax,true)
        return
      }else if(k==='pallet'){
        tile.prop(k,p,dir(angle+r(-.14,.14)),y,0xc8b9a2)
        if(r()<.61)tile.prop(k,p,dir(angle+r(-.32,.32)),y+.147,0xc1b097)
        tile.loot(ref,p,y+.24,'crate','Abandoned pallet',null,{fitting:'pallet',stock:'pallet'})
      }else if(k==='cone'){
        tile.prop(k,p,ax,y,0xc6c2b9)
        tile.prop(k,add(p,ax,.63),ax,y+.197,0xd2cabd,Math.PI*.5)
      }else {
        const [width,depth,height,kind,label]={
          service:[.827,.594,1.27,'parts','Street cabinet'],
          papers:[.637,.618,1.103,'library','Newspaper box'],
          dumpster:[1.854,1.17,1.33,'scrap','Refuse skip'],
          hydrant:[.475,.49,.963]
        }[k]
        tile.prop(k,p,ax,y,0xd0c6bc)
        tile.obstacle(p,ax,width,depth,y,height)
        if(kind)tile.loot(ref,add(p,normal(ax),-depth*.45),y+height*.72,kind,label)
        if(k==='hydrant'||k==='papers')loose(tile,tile.scenery.at(-1),kind&&tile.containers.at(-1))
        if(k==='dumpster')tile.prop('sack',add(p,ax,1.15),dir(r(0,6.28)))
      }
      tile.shadows.push([p,k==='dumpster'?1.37:.75,.61,angle])
    })
    if((urban||rural||lane(t))&&!['motorway','trunk'].includes(t.highway))each(rural?173:69,6,(x,r,ref)=>{
      if(r()>(rural?.364:.81))return
      const side=r()<.5?-1:1,ax=side===1?u:[-u[0],-u[1]]
      const p=q(x,side*(w/2+(rural?1.89:1.11)))
      if(!tile.owns(p)||inPullIn(tile,p)||!clear(tile,p,.58,true))return
      if(tile.entrances.some(f=>dist2(f.p[0],p)<4**2)||tile.lampPoints.some(f=>dist2(f.p[0],p)<2**2))return
      // The lane check alone allows parking across the centre of a
      // parallel footway. Clear the full length against every other path.
      const gap=roadSpace(tile)
      if(![-.93,0,.93].every(n=>gap(add(p,ax,n),.71,f.id,k)))return
      if(!rect(p,ax,2.88,1.36).every(q=>clear(tile,q)))return
      reserveCycle(tile,ref,p,ax,false,rural,()=>{
        const chair=add(p,normal(ax),1.02)
        return clear(tile,chair,.66,true)&&!inPullIn(tile,chair)&&
          tile.entrances.every(f=>dist2(f.p[0],chair)>=4**2)&&
          tile.lampPoints.every(f=>dist2(f.p[0],chair)>=2**2)&&
          [-.93,0,.93].every(n=>gap(add(chair,ax,n),.71,f.id,k))&&
          rect(chair,ax,2.92,1.36).every(q=>clear(tile,q))
      })
    })
    each(89,10,(x,r,ref)=>roadSign(tile,f,q,x,u,ref,r))
    each(26,4,(x,r)=>{
      if(w<4.8||r()>.745)return
      const d=r()<.5?-1:1,p=q(x,d*r(.598,w*.33))
      if(!tile.owns(p)||touchesJunction(tile.junctions,p,1.65))return
      if(r()<.48)n.drape(tile,p,dir(r()*TAU),.017,.872,.872,0x665846,T.hatch)
      else n.drape(tile,p,u,.013,r(1.04,3.21),r(.875,1.453),0x4c4949,T.patch)
    })
    if(!rural)each(mastPitch,4,(x,r,ref,j)=>{
      if(hash(f.id)%4===1)return
      const p=q(x,w/2+1.7)
      if(!tile.owns(p)||!clear(tile,p,.55,true))return
      const next=q(x+mastPitch,w/2+1.7)
      telegraph(tile,p,v,x+mastPitch<len-4&&clear(tile,next,.55,true)?next:null,f.id)
      if(j){
        const prev=q(x-mastPitch,w/2+1.7)
        if(!tile.owns(prev)&&clear(tile,prev,.55,true))wires(tile,prev,v,p,mastPins(tile,prev,v))
      }
    })
    if(urban)each(39,9,(x,r,ref)=>{
      const p=q(x,-w/2-.82)
      if(tile.owns(p)&&!touchesJunction(tile.junctions,p,.58)&&!tile.stations.some(g=>g.transit&&dist2(g.p[0],p)<3.4**2)&&clearLamp(p,tile.fs)&&!tile.lampPoints.some(g=>dist2(g.p[0],p)<16**2))lamp(tile,p,v,ref)
    })
    // Upright grass belongs on a clear shoulder, independent of where
    // the wind carries the leaves. Check the full crossed blade panels.
    each(9.7,2,(x,r)=>{
      if(r()>(urban?.32:.73))return
      const side=r()<.5?-1:1,span=r(.48,1.41)
      const p=q(x,side*(w/2+(walk?edge.margin+.66*span+.09:1.68)))
      if(!tile.owns(p)||tile.crossings&&quayHeight(tile.crossings,q(x,0))!==undefined)return
      if(roadSpace(tile)(p,.66*span)&&clear(tile,p,.7*span))
        weeds(tile,p,r,r(.18,.5),span,2)
    })
  }
}
export function ways(tile,f){
  // The terminal distributor owns its refuges, signs and unbroken paths.
  if(f.rotary)return
  // No deck at this crossing. Rail meshes and their solids would cut
  // straight across the traffic lanes below the mapped span.
  if(f.atGrade){
    if(villageLane(f.tags))return segments(f,pad(tile.box,width(f.tags)/2+5),
      (...segment)=>villageVerge(tile,f,...segment))
    if(vergeWalk(f.tags,true))segments(f,pad(tile.box,width(f.tags)/2+5),(a,b,u,v,s,e,len,k)=>{
      kerbs(tile,f,u,basis(a,u),s,e,len,k)
    })
    return
  }
  const t=f.tags,w=width(t),m=tile.base,n=tile.near
  if(f.pass&&(t.bridge||t.tunnel))return mountainStructure(tile,f)
  if(f.pass&&passConnector(tile,f))return mountainLink(tile,f)
  const period=tile.district?.chinese
  if(period==='wharf'&&t.waterway)riverside(tile,f)
  segments(f,pad(tile.box,w/2+5),(a,b,u,v,s,e,len,k)=>{
    const q=basis(a,u),id=f.id+'/'+k
    if(lane(t)&&!t.tunnel)occupyRoad(tile,f,a,b,u,v,s,e,len,k)
    if(t.barrier||t.bridge||t.man_made==='pier'||t.man_made==='breakwater'||t.railway==='rail'&&!t.tunnel||t.highway==='steps'||t.tunnel&&t.highway){
      const size=t.barrier?2.6:4
      for(let x=Math.floor(s/size)*size;x<e;x+=size){
        const p=q(x,0),end=q(Math.min(len,x+size),0)
        if(!tile.owns(p))continue
        const y=tile.h(p),hy=tile.h(end),r=random(hash(id+'/'+x,tile.seed))
        if(t.railway==='rail'&&!t.tunnel){
          for(const z of [-.73,.73])m.beam(at(q(x,z),y+.084),at(add(end,v,z),hy+.084),.075,0x676562,T.metal,5)
          if(x%36===0&&t.electrified)n.pole(q(x,2.09),y,6,.115,0x666466,T.metal)
        }
        if(t.barrier&&!metroAccess(tile,lerp(p,end,.5),1.57)){
          const d=dist(p,end),c=lerp(p,end,.5)
          if(t.barrier==='hedge'){bush(tile,p,r,1.37);bush(tile,c,r,1.29)}
          else{
            m.pole(p,y,2.18,.066,0x444f47,T.metal)
            for(let j=0;j<3;j++)m.beam(at(p,y+.46+j*.72),at(end,hy+.46+j*.72),.039,0x55594f,T.metal)
            for(let j=0;j<8;j++)n.pole(lerp(p,end,j/8),y+(hy-y)*j/8,1.98,.015,0x545b57,T.metal,4)
          }
          if(d>0){
            const height=t.barrier==='hedge'?1.31:1.98
            tile.solid(p,end,Math.min(y,hy),height+Math.abs(hy-y))
            tile.solids.at(-1).fence=height
          }
        }
        if(t.bridge||t.man_made==='pier'){
          for(const z of [-w/2,w/2]){
            const vv=q(x,z),qq=add(end,v,z)
            if(t.man_made==='pier'&&pierGate(tile,f,k,x,Math.sign(z))){
              // Retain both guard rails up to a marked, 1.84 m opening.
              const left=q(x+1.08,z),right=q(x+2.92,z)
              for(const [a,b] of [[vv,left],[right,qq]]){
                for(const h of [.46,.99])m.beam(at(a,y+h),at(b,hy+h),.061,0x6f7877,T.metal,5)
                tile.solid(a,b,y,1.04)
              }
              for(const post of [vv,left,right]){
                m.pole(post,y-.29,1.32,.092,0x51595a,T.metal)
                m.pole(post,y+.79,.22,.097,0xe3ad46,T.mark)
              }
              continue
            }
            if(t.highway&&t.bridge&&w<=12&&(period==='wharf'||period==='lane'))stoneRail(tile,vv,qq,y,hy,true)
            else{
              m.pole(vv,y-.29,1.32,.083,0x737b79,T.metal)
              for(const h of [.46,.99])m.beam(at(vv,y+h),at(qq,hy+h),.061,0x6f7877,T.metal,5)
            }
            tile.solid(vv,qq,y,1.04)
          }
        }
        if(t.man_made==='breakwater')rock(tile,p,r,r(.65,1.52))
        if(t.tunnel&&t.highway){
          for(const z of [-w/2,w/2])m.wall(q(x,z),add(end,v,z),y,5,0x716f66,T.concrete)
          m.box(lerp(p,end,.5),y+4.86,dist(p,end)+.1,.48,w+.3,0x655f58,T.concrete,u,true)
        }
        if(t.highway==='steps')for(let j=0;j<10;j++){
          const a=lerp(p,end,j*.1)
          n.box(a,tile.h(a),.39,.085,w,0x827c70,T.concrete,u)
        }

      }
    }
  })
}
