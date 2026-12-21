import {add,dist2,hash,inShape,inside,pad,roll,segDist2,water} from './geo.js'
import {T} from './mesh.js'
import {architecture} from './regions.js'
import {yardFinds} from './yard-finds.js'
import {roadSpace} from './roadside.js'
import {obstructed} from './boundaries.js'
import {yardScene,serviceApron,levelPaving} from './yard-props.js'

// One spot per address. Only the central 90 cm may rise past the sill.
// Centre it on a real pier. Keep the whole entrance face free, even on
// long shop fronts and houses with a second garage opening.
function piers(room,seed){
  const spans=[]
  for(const [i,w] of room.walls.entries()){
    if(w.len<4.4||w.holes.some(h=>h.door||h.b<.75))continue
    let start=0
    const gap=end=>{
      const x=(start+end)/2
      if(end-start<1.13||x<2.07||x>w.len-2.07)return
      const out=[-w.inward[0],-w.inward[1]]
      spans.push({p:add(add(w.a,w.u,x),out,.92),u:w.u,out,span:Math.min(x,w.len-x),rank:hash(i+'/'+x,seed)})
    }
    for(const h of w.holes){
      gap(h.x-h.w/2)
      start=h.x+h.w/2
    }
    gap(w.len)
  }
  return spans.sort((a,b)=>a.rank-b.rank)
}

function occupied(tile,p){
  const near=(list,r)=>list?.some(v=>dist2(p,v.p)<r*r)
  if(near(tile.doors,3.7)||near(tile.fixtures,3.2)||near(tile.spawns,2.25)||
    near(tile.scenery,2.38)||near(tile.vehicles,4.8)||near(tile.wrecks,4.8)||
    near(tile.kerbside,4.8)||tile.cyclePitches?.some(b=>dist2(p,b.v.p)<5.6**2))return true
  if(tile.containers.some(c=>!c.room&&dist2(p,c.p)<3.25**2))return true
  if(tile.entrances.some(f=>dist2(p,f.p[0])<3.7**2))return true
  return tile.yardSpace.some(([q,x,z])=>dist2(p,q)<(1.78+Math.hypot(x,z))**2)
}

// The neighbour's rooms and garden solids may not be resident. Check the
// surveyed outlines as well as the current sector's final obstacle index.
function reservations(tile){
  const sites=[],owned=new Set(tile.rooms.map(r=>r.id))
  for(const f of tile.fs){
    if(f.kind!=='area')continue
    const t=f.tags
    if(t.building){
      if(!owned.has(f.id))sites.push({f,margin:7.8})
    }else if(f.propertyId||t.leisure==='pitch'||t.amenity==='parking'||t.aeroway||t.railway||t['area:highway']||water(t)){
      sites.push({f,margin:2.7})
    }
  }
  for(const v of sites)v.box=pad(v.f.box,v.margin)
  return p=>tile.blocks.some(f=>inShape(p,f))||sites.some(({f,margin,box})=>inside(p,box)&&
    (inShape(p,f)||f.p.some((a,i)=>segDist2(p,a,f.p.at(i-1))<margin*margin)))
}

function clear(tile,room,site){
  const {p,u,out}=site
  if(occupied(tile,p))return false
  const y=tile.h(p)
  if(y>room.y+.046||y<room.y-.47)return false
  // Leave an uninterrupted walking strip in front of the entire group.
  // Three overlapping discs cover the footprint and three cover the walk.
  for(const x of [0,-1,1]){
    const a=add(p,u,x),b=add(a,out,1.21)
    if(obstructed(tile,a,.737)||obstructed(tile,b,.976))return false
    for(const z of [-.42,.42,1.17])if(Math.abs(tile.h(add(a,out,z))-y)>.028)return false
  }
  return true
}

// Where planters take the space beneath the windows there can still be
// worn paving. Test the run piece by piece to catch oblique crossings.
function apronFits(tile,room,site,gap,reserved){
  const {p,u}=site
  for(let i=-2;i<=2;i++){
    const a=add(p,u,i*1.047)
    if(!gap(a,1.39)||reserved(a)||obstructed(tile,a,.809))return false
    if(Math.abs(tile.h(a)-room.y)>.41)return false
  }
  return levelPaving(tile,site)
}

const food=new Set(['cafe','deli','restaurant','pub','bar','fast_food','greengrocer','convenience','supermarket','bakery'])
const trade=new Set(['hardware','car_repair','bicycle','mechanic','car','warehouse','industrial','garage'])
function scenes(room,city){
  if(food.has(room.business))return ['bottles','dispatch','bottles','cartons']
  if(trade.has(room.business))return ['repair','dispatch','paint']
  if(room.store)return ['dispatch','paint','dispatch','cartons']
  if(city.frozen)return ['wood','paint','game','wood','wash','repair']
  if(room.garage&&room.tier<=0)return ['repair','paint','pots','wash']
  if(city.arid||city.family==='court')return ['game','pots','wash','game','paint']
  return ['pots','game','wash','paint','pots','repair']
}

// Hash order spreads a limited detail budget over a busy sector, independent
// of worker query order and without advancing any existing gameplay stream.
export function backyards(tile){
  if(!tile.rooms.length||!tile.district)return []
  const places=[],bounds=pad(tile.box,-3.6)
  const rooms=[]
  for(const room of tile.rooms){
    if(!room.walls||!room.architecture||room.hall||room.propertyId||room.fabricPlan==='radial'||room.fabricPlan==='ring')continue
    if(room.tier===undefined&&!room.store)continue
    const f=tile.ids.get(room.id)
    if(!f||f.split||f.port||f.campus||f.ghost||f.abbey||f.polder||f.highwayStop)continue
    rooms.push({room,f,seed:hash(room.id+'/yard',tile.seed)})
  }
  if(!rooms.length)return places
  const gap=roadSpace(tile),reserved=reservations(tile)
  // Budget six thousand triangles across both batches. Reserve room for
  // the most complex group, including when one batch is only a layout.
  const start=tile.base.indices.length+tile.near.indices.length
  let attempts=0,groups=0,aprons=0
  address: for(const {room,f,seed} of rooms.sort((a,b)=>a.seed-b.seed)){
    if(groups>=15&&aprons>=9||tile.base.indices.length+tile.near.indices.length-start>5400*3)break
    const corners=[]
    for(const site of piers(room,seed)){
      if(++attempts>144)return places
      const {p}=site
      if(!inside(p,bounds)||places.some(b=>dist2(p,b.p)<8.6**2)||!gap(p,2.49)||reserved(p))continue
      if(groups>=15||!clear(tile,room,site)){
        if(aprons<9&&site.span>=2.74)corners.push(site)
        continue
      }
      const style=architecture(tile.world,f)
      const choices=scenes(room,style.city)
      for(let i=0;i<choices.length;i++){
        const kind=choices[(seed+i)%choices.length]
        if(places.some(b=>b.kind===kind&&dist2(p,b.p)<33**2))continue
        yardScene(tile,site,kind,style,seed)
        // One persistent stash per address. Keep the ID stable even
        // when later decoration changes move the same scene along a wall.
        const supply='yard-'+kind,{at:[x,z,h],name}=yardFinds[supply]
        const front=add(add(p,site.u,x),site.out,z)
        tile.loot(room.id+'/yard',front,tile.h(p)+h,supply,name)
        places.push({p,u:site.u,kind})
        groups++
        continue address
      }
    }
    // Prefer a service strip close to the corner where downpipes finish.
    if(!corners.length)continue
    const apron=corners.sort((a,b)=>a.span-b.span).find(s=>apronFits(tile,room,s,gap,reserved))
    if(apron){
      const chalk=!room.store&&roll(seed,1)<.29&&!places.some(b=>b.kind==='chalk'&&dist2(apron.p,b.p)<33**2)
      serviceApron(tile,apron,chalk,seed)
      places.push({p:apron.p,u:apron.u,kind:chalk?'chalk':'apron'})
      aprons++
    }
  }
  return places
}

// The split worker must see the same grass and count the same vertices.
// Decide on the jittered grid as usual, then trim only free-growing
// tufts once the actual yard surfaces and their walking sides are known.
export function vergeClumps(tile,clumps,yards){
  next:for(const {p,u,y,width,height,ink} of clumps){
    for(const site of yards){
      const x=p[0]-site.p[0],z=p[1]-site.p[1]
      if(x*x+z*z>25)continue
      const [a,b]=site.u
      const paved=site.kind==='apron'||site.kind==='chalk'
      const margin=width*.5
      if(Math.abs(a*x+b*z)<(paved?2.61:1.4)+margin&&Math.abs(b*x-a*z)<(paved?.78:1.04)+margin)continue next
    }
    tile.near.panel(p,u,y-.08,width,height,ink,T.weeds)
  }
}
