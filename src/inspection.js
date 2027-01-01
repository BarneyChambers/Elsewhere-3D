import {beforeStation,stationBinding,stationFeature} from './world-depth/id/client/station.js'
import {holdingName} from './outskirts/arrival.js'
import {islandAt} from '../Elsewhere/src/isles.js'
import {fieldSurvey} from '../Elsewhere/app/field-survey.js'
import {karstSurvey} from './karst.js'
import {sounding} from '../Elsewhere/app/soundings.js'
import {formationReport} from './geomorphology.js'
import {fallNames} from '../Elsewhere/src/falls.js'
import {canyonAt,canyonSample,canyonPoint} from '../Elsewhere/src/canyons.js'
import {sedimentCoast} from '../Elsewhere/src/sediment.js'
import {waterscapeAt} from '../Elsewhere/src/waterscapes.js'
import {campusWalk} from '../Elsewhere/src/university.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {streetFeatures} from './street-lots.js'
import {stationSize} from './military-plan.js'
import {centerBox,dist,inShape,segDist2,width,sub,add,clamp,length,tile} from './geo.js'

const address=t=>[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ')
const kind=t=>t.building||t.shop||t.amenity||t.office||t.tourism||t.highway||t.public_transport||t.railway||t.aeroway||t.man_made||t.historic||t.place||t.water||t.waterway||t.leisure||t.landuse||t.natural||t.route||t.boundary||t.barrier||'feature'
const label=t=>t.name||address(t)||t.ref||String(kind(t)).replaceAll('_',' ')
// Only publish a complete map point. Copy the two coordinates here so
// malformed or inherited array entries cannot turn into a waypoint.
function waypoint(point,label,p){
  if(!Array.isArray(point)||point.length!==2)return
  const x=Object.getOwnPropertyDescriptor(point,0)?.value
  const z=Object.getOwnPropertyDescriptor(point,1)?.value
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>2**39||Math.abs(z)>2**39)return
  const at=[x,z]
  return {p:at,label,distance:dist(at,p)}
}

function distance(f,p){
  if(f.kind==='point')return dist(p,f.p[0])
  if(f.kind==='area'&&inShape(p,f))return 0
  let d=Infinity
  for(let i=f.kind==='area'?0:1;i<f.p.length;i++)d=Math.min(d,segDist2(p,f.p[i],f.p[i-1]||f.p.at(-1)))
  return Math.sqrt(d)
}

// A read-only view over the source features, including keys that need no 3D
// geometry (language variants, parcel tenure, access, governance, etc.).
function canyonSurvey(world,p){
  const site=canyonAt(world,...p),q=site&&canyonSample(site,...p)
  if(!q||q.weight<.03||Math.abs(q.lateral)>q.wall+45)return
  const {kind,name,rock,riverName,channel}=site
  const floor=canyonPoint(site,q.along)
  const level=world.groundAt(...floor)
  const rims=[-1,1].map(side=>{
    const bank=canyonSample(site,...add(floor,site.v,side))
    return world.groundAt(...add(floor,site.v,side*bank.wall))
  })
  const rise=world.groundAt(...p)-level
  const position=Math.abs(q.lateral)
  const flank=(position-q.width/2)/(q.wall-q.width/2)
  const place=position>=q.wall-2?'Rim':position<=q.width/2?kind==='slot'?'Dry wash':'River':
    kind==='gorge'&&position<q.width/2+22?'Bank':kind==='gorge'&&Math.abs(flank-.43)<.04?'Middle terrace':'Wall'
  return {id:site.id,kind,name,rock,channel,riverName,place,width:q.width,level,
    rise:Math.max(0,rise),depth:Math.max(...rims)-level}
}

// The postcard starts on high ground, often outside the feature being
// viewed. Show its survey within looking distance, but always read depth
// and the inundation threshold from the ground at the inspection point.
function waterSurvey(world,p,terrain){
  if(!terrain.waterscape)return
  const site=waterscapeAt(world,...p)
  if(!site)return
  const stop=site.stops.find(s=>dist(s.p,p)<=54)||
    site.stops.find(s=>s.feature.waterscape.code===terrain.waterscape)
  if(!stop)return
  const {code,facts}=stop.feature.waterscape
  const bands=new Map()
  for(const f of site.features){
    const {inundation,part}=f.waterscape
    if(inundation==null)continue
    bands.set(inundation,part==='marsh_edge'?'Marsh edges':f.tags.name)
  }
  // Use the complete survey rather than the nearest clipped map segment.
  // A dry gravel bar or the main channel must not inherit a side arm's data.
  const branch=terrain.water==='river'&&site.features.find(f=>
    f.waterscape.part==='bank'&&inShape(p,f))
  const profile=branch&&world.riverProfile(branch.id)
  const readings=profile?[['Channel',profile.name],['Side channel length',Math.round(profile.metres)+' m'],
    ['Fall along channel',profile.fall.toFixed(2)+' m'],...facts]:facts
  return {id:site.id,code,name:stop.name,facts:readings,description:stop.description,
    depth:terrain.depth,inundation:terrain.inundation,
    bands:[...bands].sort((a,b)=>a[0]-b[0])}
}

function islandReport(world,p,fs){
  const site=islandAt(world,...p)
  if(!site)return
  const visit=site.stops.reduce((a,b)=>dist(a.p,p)<=dist(b.p,p)?a:b)
  const k=visit.feature.isle
  const nearby=fs.filter(f=>f.isle&&f.structure&&distance(f,p)<(f.isle.width||0)*.5+1.25)
  const levels=new Set(nearby.filter(f=>f.tags.highway||f.tags.building||['deck','service'].includes(f.isle.role))
    .map(f=>Math.round(10*structureAt(f.structure,p))/10))
  const station=fs.find(f=>f.isle?.role==='station'&&dist(f.p[0],p)<12)
  const route=station&&site.features.find(f=>f.id===station.isle.route)
  const tide=fs.find(f=>f.isle?.role==='tidal')
  return {island:site.name,name:visit.name,id:visit.feature.id,number:k.number,slug:k.slug,hint:k.hint,
    description:k.description,metres:Math.round(dist(p,visit.p)),levels:[...levels].sort((a,b)=>a-b),
    stations:route?.isle.stops.map(s=>s.name),line:route?.tags.ref,threshold:tide?.isle.inundation}
}

function postDirectory(land,p,id){
  const post=land?.post(tile(p[0]),tile(p[1]))
  if(!post||post.f.id!==id)return
  const {camp}=post
  if(Math.max(...sub(p,camp.p).map(Math.abs))>stationSize)return
  const names={bunker:'Bunker',control:'Control tower',shelter:'Field tents',hangar:'Hangar',
    landing:'Helipad',freight:'Stores',motor:'Vehicle bay',triage:'Triage tent',signals:'Radio mast'}
  return {station:camp.code+' · '+camp.name,buildings:[...new Set(camp.lots.map(l=>names[l.type]))].join(' · ')}
}

export function inspect(world,p,land,selection){
  if(selection)beforeStation(world,selection)
  const fs=streetFeatures(world,centerBox(p,88))
  const features=[]
  // The logical stop and platform live below the street. Give both the
  // same surface waypoint without moving the feature being inspected.
  const entries=new Map()
  for(const {underworld:s} of fs)if(s?.kind==='station'&&s.entry)entries.set(s.id,s.entry)
  let works,equipment,levels,limestone,coast,freight,college,hydro,polder,abbey,ghost,waterfall
  for(const f of fs){
    const t=f.tags
    let d=distance(f,p)
    if(f.fall){
      const {type,lip,foot,pool,radius,steps,width,rock,head,tail}=f.fall
      d=Math.max(0,Math.min(Math.sqrt(segDist2(p,lip,foot))-width/2,dist(p,pool)-radius))
      if(d<=21&&d<(waterfall?.distance??Infinity)){
        waterfall={id:f.id,name:t.name,form:fallNames[type],rock,head,tail,width,run:steps.at(-1)[0],
          diameter:2*radius,distance:d}
      }
    }
    if(f.delta){
      const near=f.kind==='line'?Math.max(0,d-width(t)*.5):d
      const priority=near+(f.kind==='point'?0:f.kind==='line'?1:f.tags.name?3:2)
      if(near<=21&&priority<(coast?.priority??Infinity)){
        const site=sedimentCoast(world),delta=f.delta
        coast={priority,name:site.name,kind:delta.kind,percent:delta.percent,ref:delta.ref,
          span:f.kind==='line'?length(f.p):delta.span,arms:site.arms.length,
          bars:site.deposits.filter(d=>d.barrier).length}
      }
      if(near>21)continue
    }else if(d>21)continue
    if(f.yard?.code){
      if(f.yard.type==='lot'&&d<(works?.d??Infinity))works={code:f.yard.code,d,anchor:f.yard.centre}
      else if(f.yard.type!=='lot'&&f.yard.type!=='road'&&t.name&&d<(equipment?.d??10))
        equipment={d,name:t.name,code:f.yard.code,height:t.height}
    }
    if(f.ghost){
      const {kind}=f.ghost
      const priority=d+({door:6,town:28,green:11,yard:18,pit:5,walk:6,lane:3,haul:1}[kind]??0)
      if(!ghost||priority<ghost.priority){
        ghost={...f.ghost,priority,place:t.name||label(t),height:t.height,anchor:f.p[0]}
      }
    }
    if(f.abbey){
      const {kind}=f.abbey
      const priority=d+({door:5,close:18,court:11,shelf:12,forecourt:13,walk:4,gallery:2}[kind]??0)
      if(!abbey||priority<abbey.priority){
        abbey={...f.abbey,priority,place:t.name||(kind==='gallery'?'Covered cloister':label(t)),
          at:structureAt(f.structure,p),anchor:f.p[0]}
      }
    }
    if(f.campus){
      const priority=d+({building:0,gate:1,arcade:3,quad:6,circuit:4,pitch:3}[f.campus.kind]??15)
      if(!college||priority<college.priority)college={f,priority}
    }
    if(f.hydro){
      const a=f.hydro,priority=d+({dam:0,crest:1,hall:1,door:2,spillway:2,pool:9,yard:14,apron:15}[a.kind]??3)
      if(!hydro||priority<hydro.priority)hydro={...a,priority,place:f.tags.name}
    }
    if(f.polder){
      const a=f.polder
      const priority=d+({stop:0,bridge:1,pump:1,door:6,quay:9,isle:18,polder:34,quarter:35,waterbus:8}[a.kind]??3)
      if(!polder||priority<polder.priority){
        polder={...a,priority,place:t.name||t.ref,feature:f.id}
      }
    }
    if(f.port){
      const priority=d+({deck:14,access:6,lane:4,bore:12}[f.port.kind]||0)
      if(!freight||priority<freight.priority)freight={f,priority}
    }
    if(f.karst){
      const priority=d+(f.karst.stream?0:f.kind==='line'?1:3)
      if(!limestone||priority<limestone.priority)limestone={f,priority}
    }
    if(f.transit&&d<(levels?.distance??15)){
      const {kind,platform,concourse,ground,name,raise}=f.transit
      if(platform||kind==='viaduct')levels={distance:d,name:name||f.tags.name,ground,platform,concourse,raise}
    }
    const offset=f.kind==='line'?width(t)*.5:0,near=Math.max(0,d-offset)
    // A quay is drawn over a sea polygon. Keep the water in the feature
    // list, below the things actually occupying the deck.
    // A named installation sits above the underlying scrub or grass.
    // Report its actual facilities only on a confirmed hardstand.
    const post=t.landuse==='military'&&!d&&postDirectory(land,p,f.id)
    const holding=f.fringe?.part==='yard'
    const weight=holding?.45:post ? .5 : t.landuse==='military'?3:f.waterscape?.inundation!=null ? .2 : f.waterscape?.facts ? .4 :
      f.hydro?.kind==='dam'?0:f.port?.kind==='deck'?1.5:f.port&&t.name?.05:
      f.campus?.kind==='campus'?7:t.building?.1:t.shop||t.amenity?.3:t.highway||t.railway||t.aeroway?1:t.place?2:t.landuse?9:5
    const platform=f.railStop?.platforms?.[0]
    // The water runway is offshore. Only the public walking approach
    // can supply a pier marker for an active or seasonal seaplane base.
    const air=f.aviation
    const pier=air?.type==='seaplane'&&air.access==='public'&&
      (air.status==='active'||air.status==='seasonal')&&air.arrival?.walk
    const arrival=(holding&&waypoint(f.focus,'Site entrance',p))||waypoint(f.arrival,'Public frontage',p)||
      (platform?.p&&waypoint(platform.p,'Platform '+platform.number,p))||
      waypoint(pier,'Public pier',p)||
      waypoint(entries.get(f.underworld?.id||f.id),'Street entrance',p)
    features.push({id:f.id,name:holding?holdingName(f.fringe):f.mainline?'Railway switch · '+f.mainline.length+' routes':label(t),kind:kind(t),d,rank:near*1.39+weight+(t.entrance?3:0),tags:t,
      ...(arrival&&{arrival}),...(post&&{post})})
  }
  features.sort((a,b)=>a.rank-b.rank||a.d-b.d)
  for(const item of features.slice(0,42)){
    const entry=fs.find(f=>f.id===item.id&&stationFeature(f))
    if(!entry)continue
    // A lift at the boundary of the inspected area can have its station
    // just outside the box. Read that placement from this same World.
    const all=fs.some(f=>f.id===entry.transit.station)?fs:world.query(centerBox(entry.p[0],192),19)
    const prior=selection?.id===item.id?selection.roleClaim:undefined
    item.stationRole=stationBinding(world,entry,all,'inspector',prior).receipt
  }
  if(selection&&!features.slice(0,42).some(f=>f.id===selection.id&&f.stationRole))
    throw Error('missing_required_role')
  let campus,port
  let utility
  if(works){
    const site=world.utilityDistrict(works.anchor),plot=site?.plots.find(a=>a.code===works.code)
    if(plot)utility={code:works.code,name:plot.name,road:site.roadName,facts:plot.facts,
      equipment:equipment?.code===works.code?equipment:undefined}
  }
  if(ghost){
    const site=world.ghostTown(ghost.anchor)
    ghost.road=site.roadName
    ghost.ruins=site.ruins.length
    ghost.roofs=site.survivors.length
    ghost.at=world.groundAt(...p)
  }
  if(abbey){
    const s=world.monastery(abbey.anchor)
    abbey.ascent=s.distance
    abbey.total=s.steps
    abbey.flights=s.count
  }
  if(polder){
    const site=world.lowlands()
    const path=world.drainageRoute(polder.feature)
    polder.lift=path?.lift
    polder.ditch=path?.sections[0].tags.name
    polder.pump=site.pump.tags.name
    polder.circuit=site.waterbus.polder.metres
    polder.stops=site.stops.map(f=>f.stop.tags.name)
    polder.bridges=site.bridges.length
  }
  if(college){
    const site=world.universityAt(college.f.campus.centre||college.f.p[0])
    if(site){
      const building=site.buildings.find(f=>f.id===college.f.id)
      const walks=building?site.gates.map(g=>({gate:g.feature.tags.name,metres:campusWalk(site,building,g)?.metres}))
        .filter(g=>g.metres!=null).sort((a,b)=>a.metres-b.metres):[]
      campus={name:site.name,buildings:site.buildings.length,gates:site.gates.length,ground:world.groundAt(...p),
        place:college.f.campus.kind==='campus'?undefined:college.f.tags.name,
        code:building?.tags.ref,levels:building?.tags['building:levels'],
        clock:building?.campus.clock?.top,circuit:site.track&&length(site.track.p),walks}
    }
  }
  if(freight){
    const site=world.containerPort(),a=freight.f.port
    const berth=site.terminals.find(t=>t.deck.id===a.deck)
    const vessel=berth&&site.ship?.port.deck===berth.deck.id?site.ship:null,rail=site.rail?.bore.port
    port={name:site.name,berth:a.code,berths:site.terminals.length,cranes:berth?.cranes.length,
      deck:berth?.deck.structure.start,containers:berth?.count??site.count,
      aboard:vessel?.port.count,vessel:vessel?.tags.name,stack:a.kind==='stack'?a.count:undefined,
      line:rail?.line,spur:rail?.metres}
  }
  const isle=islandReport(world,p,fs)
  const canyon=canyonSurvey(world,p),formation=formationReport(world,p)
  const terrain=world.terrainAt(...p),waterscape=waterSurvey(world,p,terrain)
  const parcels=world.parcelsIn(centerBox(p,1.8))
  const lot=parcels.find(f=>inShape(p,f))||parcels.find(f=>f.buildingId===features[0]?.id)
  const c=world.countryAt(...p),l=world.languageAt(...p),h=world.habitatAt(...p),w=world.watercourseAt(...p)
  return {
    p,seed:world.seed,region:world.region(...p),terrain,habitat:h.natural,fieldwork:fieldSurvey(world,p),
    hillside:world.hillsideAt(...p),earthwork:world.earthworkAt(...p,fs),
    country:c?.name,capital:c?.capital?.name,language:l.native===l.name?l.name:l.name+' · '+l.native,
    water:w&&{name:w.name||w.water,width:w.width,elevation:w.elevation,
      ...(w.drainage&&{drainage:w.drainage,drainsTo:w.drainsTo,sillDistance:w.sill&&Math.hypot(w.sill[0]-p[0],w.sill[1]-p[1])})},
    lot:lot&&{area:Math.round(lot.area),tenure:lot.ownership,use:lot.landuse,frontage:lot.frontage,id:lot.id,split:lot.split},
    ...(limestone&&{karst:karstSurvey(world,limestone.f,p)}),
    ...(coast&&{coast}),
    ...(port&&{port}),
    ...(campus&&{campus}),
    ...(hydro&&{hydro}),
    ...(polder&&{polder}),
    ...(abbey&&{abbey}),
    ...(utility&&{utility}),
    ...(ghost&&{ghost}),
    ...(waterfall&&{waterfall}),
    ...(canyon&&{canyon}),
    ...(terrain.seafloor&&{seafloor:sounding(world,p)}),
    ...(formation&&{formation}),
    ...(isle&&{isle}),
    ...(waterscape&&{waterscape}),
    ...(levels&&{levels}),features:features.slice(0,42)
  }
}
export function inspectionPoint(g){
  if(g.room||!g.aim)return g.p.slice()
  const {p,axis,y}=g.aim
  const dir=[axis[0],axis[2]]
  const reach=42*g.space.cast(p,y,add(p,dir,42),y+axis[1]*42,.03,g.driving)
  for(let d=.24;d<reach;d+=.21){
    const q=add(p,dir,d)
    if(g.space.height(q)>=y+axis[1]*d)return q
  }
  return add(p,dir,reach+.045)
}
