import {T} from './mesh.js'
import {add,at,basis,clamp,dir,dist,dist2,dot,hash,inShape,lerp,normal,prevailingWind,random,segDist2,sub,TAU,unit} from './geo.js'
import {touchesJunction} from './junctions.js'
import {quayHeight} from './levels.js'
import {metroAccess,roadSpace} from './roadside.js'

// The two faces of a bridge abutment can be metres apart vertically.
// Keep a whole patch off the deck edge, the crossing and the doorway.
function clear(tile,p,r){
  if(touchesJunction(tile.junctions,p,r)||metroAccess(tile,p,r))return false
  if(tile.entrances.some(f=>dist2(p,f.p[0])<(r+1)**2)||tile.doors.some(d=>dist2(p,d.p)<(r+(d.w??1.5)/2+.38)**2))return false
  if(tile.blocks.some(f=>inShape(p,f)))return false
  if(tile.crossings||tile.quays?.length){
    for(const v of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
      const q=add(p,v,r)
      if(tile.crossings&&quayHeight(tile.crossings,q)!==undefined||tile.quays?.length&&quayHeight(tile.quays,q)!==undefined)return false
    }
  }
  return true
}

function leaves(tile,{id,p,u,kind},wind){
  const r=random(hash(id+'/leaves',tile.seed)),m=tile.near
  const gutter=kind==='drain',wall=kind==='wall'
  const w=gutter?r(.77,1.25):wall?r(1.38,2.07):r(1.92,3.35)
  const depth=gutter?.43:wall?.53:r(1.1,1.72)
  // A broad dark layer under a lighter, tighter curl of leaves. Each
  // pass samples ground height even where it crosses the sector seam.
  m.drape(tile,p,u,.021,w,depth,gutter?0x5f422b:0x775130,T.litter)
  const q=add(p,u,w*r(-.092,.092))
  m.drape(tile,q,u,.026,w*r(.61,.83),depth*.77,r.pick([0xa45f2d,0xbe8240,0x945028,0xbd9148]),T.litter,-1,1)
  const tail=wall||gutter?u:wind,side=normal(tail)
  const count=r.int(3,7)
  for(let i=0;i<count;i++){
    const pos=add(add(p,tail,w*r(-.42,.53)),side,r(-.41,.41)*depth)
    const curl=basis(pos,dir(r(0,TAU))),l=r(.038,.078),v=r(.021,.044)
    const leaf=(x,z,h)=>{const b=curl(x,z);return at(b,tile.h(b)+h)}
    m.quad(leaf(-l,0,.032),leaf(0,v,.046),leaf(l,0,.035),leaf(-l*.26,-v,.053),
      r.pick([0xba7736,0xa0642c,0x6e4524,0x936338,0xcb9050]),T.wood)
  }
}

// Material only. Neither the rubber nor a smashed packing case can
// narrow an existing opening in the collision or infected flow fields.
function impact(tile,shell,{axis,side,edge,behind}){
  const {id,u,p}=shell,r=random(hash(id+'/skid',tile.seed)),m=tile.near
  const forward=add([0,0],axis,-side),out=normal(add([0,0],axis,side))
  const verge=(x,z)=>add(add(p,forward,x),out,edge+z)
  const run=Math.min(behind-1.07,r(5.5,9.8))
  if(run<3.35)return false
  const start=add(add(p,forward,-run),out,-r(.57,1.03))
  const end=add(p,u,-1.42),mid=add(end,u,-run*.41)
  const spill=verge(2.86,.81)
  if(!clear(tile,start,1.1)||!clear(tile,spill,1.48))return false
  for(const wheel of [-.731,.731]){
    const a=add(start,normal(forward),wheel)
    const b=add(mid,normal(u),wheel),c=add(end,normal(u),wheel)
    let last=a
    for(let i=1;i<=7;i++){
      const t=i/7,next=lerp(lerp(a,b,t),lerp(b,c,t),t)
      const width=.07+.096*t
      m.drape(tile,lerp(last,next,.5),unit(sub(next,last)),.02,dist(last,next)*r(.83,1.02),width,
        t<.4?0x474446:0x343236,T.mark)
      last=next
    }
  }
  // An open flap, a folded side and packing slips fly outwards from
  // the nose. The boot and any searchable luggage keep their own IDs.
  const torn=basis(spill,forward)
  m.drape(tile,spill,forward,.022,.64,.51,0xa97c4d,T.wood)
  m.drape(tile,spill,forward,.025,.079,.514,0xd0b389,T.solid)
  const corner=(x,z,h)=>{const v=torn(x,z);return at(v,tile.h(v)+h)}
  m.quad(corner(.32,-.25,.024),corner(.51,-.22,.13),corner(.49,.23,.19),corner(.32,.25,.024),0x88613b,T.wood)
  for(let i=0;i<7;i++){
    const pos=verge(r(1.84,3.89),r(.26,1.56))
    if(!clear(tile,pos,.24))continue
    m.drape(tile,pos,dir(r(0,TAU)),.031,i<3?.203:r(.072,.229),i<3?.286:r(.058,.19),
      i<3?0xd4c9a8:r.pick([0x8c6038,0xca9362,0x8e753d]),i<3?T.paper:T.wood)
  }
  // Scuffed soil and swept, half-flat blades only on actual verge.
  // Look beyond the footway where one intervenes.
  const gap=roadSpace(tile)
  for(let i=0;i<6;i++){
    const x=1.18+i*.49
    for(const offset of [.93,1.61,2.28,3.17]){
      const v=verge(x,offset)
      if(!gap(v,.53)||!clear(tile,v,.53))continue
      m.drape(tile,v,forward,.017,.84,.57,0x685233,T.grime)
      const a=add(v,out,-.19),b=add(v,out,.19)
      const c=add(b,forward,.34),d=add(a,forward,.34)
      m.quad(at(a,tile.h(a)),at(b,tile.h(b)),at(c,tile.h(c)+.11),at(d,tile.h(d)+.11),0xa18a49,T.weeds)
      break
    }
  }
  return true
}

// Temporary records, discarded after the near batch. Sample actual
// grates, surviving tree trunks and the final road parking survey.
// Independent streams leave all scenery, access and loot rolls intact.
export class StreetDebris {
  constructor(seed){
    this.wind=dir(prevailingWind(seed))
    this.roads=[]
    this.sources=[]
    this.crashes=new Map()
  }
  road(id,a,b,u,len,radius,urban){
    this.roads.push({a,b,limit:(radius+5.5)**2})
    // On an exposed shoulder, channelled wind catches a drift at the
    // upstream end of a cut. The intervening stretches stay bare.
    const along=dot(this.wind,u)
    if(urban||len<16||Math.abs(along)<.93)return
    const v=normal(u),side=dot(this.wind,v)>0?-1:1
    const near=add(along>0?a:b,u,Math.sign(along)*Math.min(len*.2,6.4))
    this.sources.push({id,p:add(near,v,side*(radius+.21)),u,kind:'cut'})
  }
  drain(id,c,u,side){
    const up=dot(this.wind,u)<0?1:-1
    const p=add(add(c,u,.94*up),normal(u),.055*side)
    this.sources.push({id,p,u,kind:'drain'})
  }
  tree(id,p,h){
    const down=add(p,this.wind,clamp(h*.182,.74,2.85))
    this.sources.push({id,p:down,u:this.wind,kind:'tree'})
  }
  incident(id,axis,side,edge,behind){
    this.crashes.set(id,{axis,side,edge,behind})
  }
  near(p){
    return this.roads.some(s=>segDist2(p,s.a,s.b)<s.limit)
  }
  walls(tile){
    for(const f of tile.rooms){
      if(!f.box||!f.p||f.propertyId||!tile.ids.get(f.id)?.tags.building)continue
      const r=random(hash(f.id+'/wall-drift',tile.seed))
      if(r()>.54)continue
      for(let i=0;i<f.p.length;i++){
        const a=f.p.at(i-1),b=f.p[i]
        if(dist2(a,b)<4.5**2)continue
        const u=unit(sub(b,a)),v=normal(u),blow=dot(v,this.wind)
        if(Math.abs(blow)<.44)continue
        const p=add(lerp(a,b,r()<.5?.29:.71),v,-Math.sign(blow)*.285)
        if(!tile.owns(p)||inShape(p,f)||!this.near(p))continue
        this.sources.push({id:f.id,p,u,kind:'wall'})
        break
      }
    }
  }
  finish(tile){
    if(!this.roads.length)return
    this.walls(tile)
    const placed=[]
    for(const site of this.sources){
      const {id,p,kind}=site
      // Each grate is emitted once, even when its pile belongs just
      // across the border. A tree is likewise owned by its trunk.
      if(kind==='cut'&&!tile.owns(p))continue
      if(kind==='tree'&&(hash(id+'/shed',tile.seed)%10<3||!this.near(p)))continue
      if(kind==='drain'&&hash(id+'/clog',tile.seed)%10<4)continue
      if(placed.some(q=>dist2(p,q)<2.19**2))continue
      if(!clear(tile,p,kind==='drain'?.82:1.81))continue
      placed.push(p)
      leaves(tile,site,this.wind)
    }
    if(tile.explore||!this.crashes.size)return
    const candidates=tile.wrecks.filter(v=>this.crashes.has(v.id)&&!tile.roadworthy?.has(v.id))
    const rank=v=>hash(v.id+'/impact',tile.seed)
    for(const v of candidates.sort((a,b)=>rank(a)-rank(b))){
      if(impact(tile,v,this.crashes.get(v.id)))break
    }
  }
}
