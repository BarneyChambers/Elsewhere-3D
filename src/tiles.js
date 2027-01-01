import {postMotel} from './world-depth/activities/episodes/quiet-hours.js'
import {addDepositMachines} from './deposit-machine.js'
import {counterPlacement} from './world-depth/id/client/counter.js'
import {militaryFoundations} from './military-ground.js'
import {militaryPost} from './military-plan.js'
import {surveySea} from './seafloor.js'
import {attachBoatSites} from './boat-sites.js'
import {buildStation} from './underworld-station.js'
import {buildTunnel} from './underworld-tunnel.js'
import {populateUnderground} from './underworld-encounters.js'
import {parkCycles} from './cycles/street.js'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {onIslandShelf} from '../Elsewhere/src/isles.js'
import {fieldSurvey} from '../Elsewhere/app/field-survey.js'
import {buildIsles} from './isles.js'
import {buildUtilities} from './utilities.js'
import {buildAbbey} from './abbey.js'
import {buildGhostTown} from './ghost.js'
import {buildHoldingPart} from './outskirts/build.js'
import {holdingPopulation} from './outskirts/encounters.js'
import {holdingSigns} from './outskirts/arrival.js'
import {buildLowlands} from './lowlands.js'
import {buildHydro} from './hydropower.js'
import {canyonIn} from '../Elsewhere/src/canyons.js'
import {buildFjord} from './fjord.js'
import {buildBankCover,buildRiverCover} from './bank-cover.js'
import {surveyBanks,updateShore} from './waterscapes.js'
import {riverSections} from './riverbed.js'
import {outsideBank} from './roadbed.js'
import {riverCrossings,buildRiverBridge} from './river-bridges.js'
import {buildCanyons} from './canyons.js'
import {buildVaults} from './vaults.js'
import {buildRunout} from './talus.js'
import {karstMouth} from './karst.js'
import {plungePool} from './falls.js'
import {localEditions,printEditions} from './print-editions.js'
import {LabelAtlas,signWidth,signHeight} from './label-atlas.js'
import {homeCensus} from './world-depth/reg/client/census.js'
import {cityAt,streetDistrict,streetPaving} from './regions.js'
import {holidayTraffic} from './caravan.js'
import {openParking} from './parking.js'
import {Batch,BatchLayout,T} from './mesh.js'
import {shoreMask} from './shore.js'
import {gathering,streetPopulation} from './outbreak.js'
import {localProfiles,waterProfiles,bankReach} from './basins.js'
import {airfields} from './airfield-grade.js'
import {airfield} from './airfield.js'
import {airportBuilding} from './airfield-buildings.js'
import {Relief} from './relief.js'
import {freightYards} from './freight-yard.js'
import {assignFleet} from './delivery.js'
import {streetFeatures} from './street-lots.js'
import {seatPiers} from './chinese-arcades.js'
import {building,serviceLocations} from './buildings.js'
import {venueIndex,nearbyVenues} from './wardrobe/sites.js'
import {parkHomeCars} from './garage-parking.js'
import {residentialDrives} from './garage-plans.js'
import {hillsideDwelling,propertyFloors} from './hillside.js'
import {buildCityLevels,publicFloors} from './city-levels.js'
import {buildPort} from './port.js'
import {buildUniversity} from './university.js'
import {mountainFloors,shapePasses} from './mountain-pass.js'
import {quaySurfaces,quayHeight} from './levels.js'
import {paint} from './ground.js'
import {parishGround} from './shire-church.js'
import {greenFixture} from './shire-green.js'
import {villageFixture} from './shire-village.js'
import {shireGarden} from './shire-gardens.js'
import {shopAprons} from './shop-aprons.js'
import {homeCourts} from './home-courts.js'
import {soilGrid} from './sediment.js'
import {groundCover,earthworkCover} from './ground-cover.js'
import {ways} from './streets.js'
import {buildLandings} from './chinese-landings.js'
import {backyards,vergeClumps} from './backyards.js'
import {StreetDebris} from './street-debris.js'
import {planJunctions} from './junctions.js'
import {junctionKerbs} from './roadside.js'
import {motorSite} from './motor-sites.js'
import {placeSign,pointFeature,siteFeature} from './sites.js'
import {vegetation,fruitStems} from './flora.js'
import {harvest} from './harvest.js'
import {forestFloor} from './forest-floor.js'
import {courtyards} from './courtyards.js'
import {furnishCourts} from './market.js'
import {gardens} from './gardens.js'
import {SIZE,HALF,GRID,unit,sub,dist,dist2,at,add,rect,normal,dir,width,tileKey,tileAt,tile,centerBox,pad,hits,inside,contains,water,surface,segments,street,lerp,clamp,noise,nearest,segDist2} from './geo.js'

function representation(f) {
  const t=f.tags
  if(f.canyon||f.waterscape||f.formation)return 'landscape'
  if(t.building)return 'structure'
  if(t.place||t.boundary)return 'geography'
  if(t.aeroway)return 'airfield'
  if(t.man_made||t.historic||t.tourism==='artwork')return 'landmark'
  if(t.entrance)return 'entrance'
  if(t.shop||t.amenity||t.office||t.tourism)return 'site'
  if(t.highway||t.railway||t.route||t.public_transport||t['area:highway'])return 'transport'
  if(water(t)||f.fall)return 'water'
  if(t.barrier)return 'barrier'
  if(t.natural||t.landuse||t.leisure||t.sport||t.surface)return 'landscape'
  return 'map'
}
// Big areas (oceans, basins, whole forests) are clipped in metre space for
// collision and the local map. The source geometry remains in the atlas.
function crop(points,box){
  for(let side=0;side<4;side++){
    const axis=side%2,limit=box[side],test=p=>side<2?p[axis]>=limit:p[axis]<=limit
    if(!points.length)break
    const next=[]
    let last=points.at(-1),inLast=test(last)
    for(const p of points){
      const cur=test(p)
      if(cur!==inLast){
        const t=(limit-last[axis])/(p[axis]-last[axis])
        const joint=lerp(last,p,t)
        // A clipped river deck carries a third coordinate for its grade.
        if(p.length===3)joint[2]=last[2]+t*(p[2]-last[2])
        joint[axis]=limit
        next.push(joint)
      }
      if(cur)next.push(p)
      last=p;inLast=cur
    }
    points=next
  }
  return points
}
export function mapRecords(fs,box,canyons=[]){
  const items=[]
  const gorge=canyons.find(site=>site.kind==='gorge')
  for(const f of fs){
    // A shoulder or bank may cross a sector seam before its centreline.
    const surveyed=f.widths&&(f.cataract||f.waterscape||gorge&&f.id===gorge.channel)
    const clip=f.kind==='line'&&(f.tags.highway||f.tags.man_made==='breakwater')?pad(box,width(f.tags)/2+2.1):
      surveyed?pad(box,Math.max(...f.widths)/2):
      f.karst?.kind==='stream'||f.delta?.kind==='branch'||f.polder&&f.tags.waterway?pad(box,width(f.tags)/2):box
    if(f.localDrive||!hits(clip,f.box)||f.underworld?.kind==='station')continue
    const t=f.tags
    const entry={id:f.id,kind:f.kind,tags:t,group:representation(f)}
    if(f.fringe?.part==='yard')Object.assign(entry,{fringe:f.fringe,focus:f.focus})
    if(f.fringe?.part==='trail')entry.fringe=f.fringe
    // Preserve the 18 survey points for the field chart. The cropped
    // land-use polygon alone would put false gates on sector seams.
    if(t.landuse==='military'&&f.kind==='area')entry.militaryRing=f.p
    if(f.surface==='field'&&t['elsewhere:village']==='english')entry.surface='field'
    if(f.viewing)Object.assign(entry,{arrival:f.arrival,viewing:f.viewing})
    if(f.lift)Object.assign(entry,{lift:f.lift,stratum:f.stratum})
    if(f.boardingId){
      const {airportId,terminalId,boardingId,gateId,standId,headId,boardingPath}=f
      Object.assign(entry,{airportId,terminalId,boardingId,gateId,standId,headId,boardingPath})
    }
    if(f.underworld?.kind==='tunnel'){
      const {line,lining,from,to}=f.underworld
      entry.underworld={colour:line.colour,ref:line.ref,lining,from,to}
    }
    if(f.isle){
      entry.isle=f.isle
      if(f.stratum)entry.stratum=f.stratum
    }
    if(f.mainline)entry.mainline=f.mainline
    if(f.railStop?.platforms?.length)entry.arrival=f.railStop.platforms[0].p
    if(f.pass)entry.pass=f.pass
    if(f.rotary)entry.rotary={kind:f.rotary.kind}
    if(f.roadSurface)entry.roadSurface=f.roadSurface
    if(f.pavedVerge)entry.pavedVerge=true
    if(f.structure&&!f.karst)entry.structure=f.structure
    if(f.karst)entry.karst=f.karst
    if(f.formation){
      entry.formation=f.formation
      if(['section','passage','runout'].includes(f.formation.part)){
        // The local map displays the clipped path. Profiles for the full
        // path belong to the atlas, not every sector the line traverses.
        entry.tags=Object.fromEntries(Object.entries(t).filter(([k])=>
          !k.endsWith(':profile')&&k!=='structure:marker'&&k!=='sediment:thickness'))
      }
    }
    if(f.canyon){
      // Workers send the clipped local line. Keep the full section and
      // station array in the atlas instead of duplicating them per tile.
      const {id,kind,part,side,name,rock,depth,width,channel}=f.canyon
      entry.canyon={id,kind,part,side,name,rock,depth,width,channel}
    }
    if(f.fall)entry.fall=f.fall
    if(f.cataract)entry.cataract=f.cataract
    if(t.water==='plunge_pool')entry.level=f.level
    if(f.waterscape){
      const {id,code,part,centre,facts,inundation}=f.waterscape
      entry.waterscape={id,code,part,centre,facts,inundation}
      if(f.width)entry.width=f.width
    }
    if(f.delta)entry.delta=f.delta
    if(f.abbey){
      const {kind,centre,steps,index}=f.abbey
      entry.abbey={kind,centre,steps,index}
    }
    if(f.yard){
      const {id,type,code,centre}=f.yard
      entry.yard={id,type,code,centre}
    }
    if(f.ghost){
      const {kind,centre,condition}=f.ghost
      entry.ghost={kind,centre,condition}
    }
    if(f.polder){
      const {kind,centre,code,index}=f.polder
      entry.polder={kind,centre,code,index}
    }
    if(f.hydro){
      const {kind,c,centre}=f.hydro
      entry.hydro={kind,anchor:c||centre||f.centre||f.p[0]}
    }
    if(f.campus){
      const {kind,code,role,centre}=f.campus
      entry.campus={kind,code,role,centre}
    }
    if(f.port){
      const {kind,code,count,cranes,deck}=f.port
      entry.port={kind,code,count,cranes,deck}
    }
    if(f.split)entry.split=f.split
    if(f.propertyId)entry.propertyId=f.propertyId
    if(f.transit){
      const {kind,platform,concourse,ground,name,metres}=f.transit
      entry.transit={kind,platform,concourse,ground,name,metres}
      if(f.stratum)entry.stratum=f.stratum
    }
    if(f.highwayStop)entry.highwayStop=f.highwayStop
    if(t.amenity==='parking')entry.motor=motorSite(f)
    if(f.kind==='point')items.push({...entry,p:f.p})
    else if(f.kind==='line'){
      let prev
      segments(f,clip,(a,b,u,v,s,e,len,i)=>{
        const c=add(a,u,s),d=add(a,u,e)
        if(prev&&dist2(prev.p.at(-1),c)<.00001)prev.p.push(d)
        else {prev={...entry,p:[c,d]};items.push(prev)}
        // Keep the signed S1 distances aligned with the clipped road,
        // including fragments which enter this sector midway round a bend.
        if(f.isle?.loop){
          const {marks,metres}=f.isle.loop
          const first=marks[i-1],slope=(marks[i]-first)/len
          if(prev.isle===f.isle)prev.isle={...f.isle,loop:{metres,marks:[first+s*slope]}}
          prev.isle.loop.marks.push(first+e*slope)
        }
        if(surveyed){
          const w=f.widths[i-1],slope=(f.widths[i]-w)/len
          prev.widths??=[w+s*slope]
          prev.widths.push(w+e*slope)
        }
      })
    }else{
      const p=crop(f.p,box)
      if(p.length<3)continue
      const holes=f.holes?.map(h=>crop(h,box)).filter(h=>h.length>=3)
      items.push({...entry,p,holes,box:f.box})
    }
  }
  return items
}
function sectorFeatures(fs,box,sample=pad(box,48)){
  return fs.filter(f=>!f.transit&&hits(f.box,f.delta?.kind==='branch'?pad(box,72):sample))
}
class Sector {
  constructor(w,relief,i,j,region,pass,mazeNonce){
    this.mazeNonce=mazeNonce
    const {fs,profiles}=region
    this.boarding=region.boarding
    this.origin=[i*SIZE,j*SIZE];this.box=centerBox(this.origin,HALF)
    this.key=tileKey(i,j)
    this.seed=w.s
    this.world=w
    this.serviceLocations=region.services
    this.venues=region.venues
    this.env=w.terrainAt(...this.origin)
    this.relief=relief
    this.base=pass==='near'?new BatchLayout(this.origin):new Batch(this.origin)
    this.near=pass==='coarse'?new BatchLayout(this.origin):new Batch(this.origin)
    if(pass!=='near')this.kerbRuns=[]
    this.glass=pass==='near'?new BatchLayout(this.origin):new Batch(this.origin)
    const sample=pad(this.box,48)
    // Use the atlas features before refitting lots, adding service areas
    // and applying visual road finishes. Each sector owns its actual lanes.
    // The detail replay needs the same pull-in exclusions for roadside props.
    this.streets=streetPatch(region.source.filter(f=>hits(f.box,sample)),this.box)
    this.isles=onIslandShelf(w,this.box)
    this.formations=this.isles?[]:w.formationsIn(this.box)
    this.canyons=this.isles?[]:canyonIn(w,sample)
    this.waterscapes=this.isles?[]:w.waterscapesIn(sample)
    this.vertical=fs.filter(f=>f.transit&&hits(f.box,pad(this.box,64)))
    this.fs=sectorFeatures(fs,this.box,sample)
    this.quays=quaySurfaces(this.fs)
    this.riverRows=region.rows.filter(s=>hits(this.box,s.bounds))
    this.riverDecks=region.decks
    if(this.riverDecks){
      this.crossings=[]
      for(const deck of this.riverDecks.values())if(deck&&hits(sample,deck.surface.box))this.crossings.push(deck.surface)
      if(!this.crossings.length)this.crossings=null
    }
    this.courts=this.isles?[]:courtyards(this.fs,region,this.seed,this.box)
    this.ids=new Map(this.fs.map(f=>[f.id,f]))
    this.profiles=localProfiles(profiles,sample)
    this.airfields=this.isles?[]:airfields(region.fs,pad(this.box,34))
    this.heights=relief.grid(this.origin,this.fs,this.ids,this.profiles,this.airfields,this)
    if(this.fs.some(f=>f.pass))shapePasses(this)
    if(this.fs.some(f=>f.tags.landuse==='military'))militaryFoundations(this)
    this.entrances=this.fs.filter(f=>f.tags.entrance)
    this.pois=this.fs.filter(f=>f.kind==='point'&&(f.tags.shop||f.tags.amenity||f.tags.tourism))
    this.tracks=this.fs.filter(f=>f.kind==='line'&&f.tags.railway==='rail'&&!f.tags.tunnel)
    this.stations=this.fs.filter(f=>f.kind==='point'&&(f.tags.railway||f.tags.amenity==='ferry_terminal'))
    for(const f of this.vertical)if(f.kind==='point')this.stations.push(f)
    this.lampPoints=this.fs.filter(f=>f.tags.highway==='street_lamp')
    this.paths=this.fs.filter(f=>f.kind==='line'&&f.tags.highway)
    // Use the full regional survey once. A shared approach can begin in
    // the next sector, outside the ordinary 48 metre prop margin.
    const apron=pad(this.box,6)
    this.junctions=this.isles?[]:region.junctions.filter(j=>hits(j.box,apron))
    this.blocks=this.fs.filter(f=>f.kind==='area'&&(f.tags.building||water(f.tags)))
    if(this.isles)this.garages=new Map()
    else{
      this.district=streetDistrict(w,this.blocks,this.origin)
      localEditions(this)
      residentialDrives(this,region)
    }
    for(const name of ['solids','rooms','doors','containers','fixtures','labels','lights','outlets','shadows','spawns','vehicles','wrecks','scenery'])this[name]=[]
  }
  h(p){
    if(this.crossings){
      const h=quayHeight(this.crossings,p)
      if(h!==undefined)return h
    }
    if(this.quays.length){
      const h=quayHeight(this.quays,p)
      if(h!==undefined)return h
    }
    return inside(p,this.box)?surface(this.heights,this.origin,...p):outsideBank(this,p)
  }
  owns(p){return tileAt(p)===this.key}
  solid(a,b,y,h,door=null,r=.055){
    this.solids.push({a,b,y,h,door,r})
  }
  obstacle(p,u,w,d,y,h,entity){
    const ps=rect(p,u,w,d)
    for(let i=0;i<4;i++){
      this.solid(ps[i],ps[(i+1)%4],y,h)
      if(entity)this.solids.at(-1).entity=entity
      if(h<=1.25)this.solids.at(-1).shape=ps
    }
  }
  label(p,u,y,w,h,text,c,side=-1,style=null,route=false){
    if(!text)return
    const aspect=style?.vertical?h/w:w/h
    const atlas=this.labelAtlas??=new LabelAtlas(this.labels)
    const critical=!!(route||style?.metro||style?.routes||/[←→↑↓]/.test(text))
    return atlas.submit(text,c,aspect,style,critical,cell=>this.signPanel(cell,p,u,y,w,h,side,style))
  }
  signPanel(cell,p,u,y,w,h,side,style,mesh=this.base){
    const v=side===1?u:[-u[0],-u[1]]
    // Half-texel inset keeps adjacent sign colours out of the outer pixels.
    const ox=(cell.x+.5)/signWidth,oy=1-(cell.y+signHeight-.5)/signWidth
    const du=(cell.span-1)/signWidth,dv=(signHeight-1)/signWidth
    const material=style?.glow?T.neon:T.sign
    if(style?.rake){
      const vSide=normal(v)
      const edge=(x,z)=>add(add(p,v,x*w*.5),vSide,z)
      mesh.quad(at(edge(-1,0),y),at(edge(1,0),y),at(edge(1,-style.rake),y+h),
        at(edge(-1,-style.rake),y+h),0xffffff,material,du,dv,null,ox,oy)
    }else if(style?.vertical){
      // Long axis of the atlas cell runs down the board. The canvas
      // rotates the individual glyphs back upright before upload.
      const l=add(p,v,-w*.5),r=add(p,v,w*.5)
      mesh.quad(at(l,y+h),at(l,y),at(r,y),at(r,y+h),0xffffff,material,du,dv,null,ox,oy)
    }else mesh.panel(p,v,y,w,h,0xffffff,material,du,dv,ox,oy)
    return true
  }
  loot(id,p,y,kind,name,room,info){
    const fixture={p,y,kind,name,id,room,...info}
    if(fixture.counter)fixture.counterPlacement=counterPlacement(this.world,fixture)
    this.containers.push(fixture)
  }
  prop(key,p,u,y=this.h(p),tone=0xffffff,tilt=0,scale=1){
    const theta=Math.PI-Math.atan2(u[1],u[0])
    this.scenery.push({key,p,y,theta,scale,tone,tilt})
  }
  build(detail,pass,mode){
    this.explore=mode==='explore'
    if(this.isles){
      const mask=buildIsles(this,detail)
      return pass==='near'?this.near.bake():this.finish(mask)
    }
    if(this.paths.length){
      this.debris=new StreetDebris(this.seed)
      const stone=homeCourts(this)
      if(stone.length)this.homeCourts=stone
    }
    // Reserve a label for each market stall before filling the per-sector
    // sign atlas with street numbers on the surrounding shops.
    this.buildMetro(mode)
    furnishCourts(this)
    buildCityLevels(this)
    buildPort(this,crop)
    buildUniversity(this)
    buildHydro(this)
    buildCanyons(this)
    if(this.formations.length){
      buildVaults(this)
      buildRunout(this)
    }
    buildLowlands(this)
    buildAbbey(this)
    buildGhostTown(this)
    buildUtilities(this)
    airfield(this)
    const box=pad(this.box,35)
    for(const f of this.fs){
      if(f.canyon||f.yard||f.waterscape||f.formation||f.underworld)continue
      if(f.ghost&&f.ghost.condition!=='roofed')continue
      if(f.delta||(f.port||f.hydro||f.abbey||f.polder&&f.polder.kind!=='tree')&&!f.tags.building||!hits(box,f.box))continue
      if(f.fringe&&buildHoldingPart(this,f))continue
      if(f.parish){parishGround(this,f);continue}
      if(f.shire){
        if(f.shire.kind==='pump'||f.shire.kind==='seat')greenFixture(this,f)
        else if(f.kind==='point'&&f.shire.kind!=='tree')villageFixture(this,f)
        else shireGarden(this,f)
        continue
      }
      if(f.karst){
        if(f.kind==='point')karstMouth(this,f)
        continue
      }
      if(f.tags.water==='plunge_pool'){
        // The same clipped shoreline sets the edge of the swim surface.
        plungePool(this,f,crop(f.p,this.box))
        continue
      }
      if(f.tags.bridge&&this.riverDecks?.has(f.id))buildRiverBridge(this,this.riverDecks.get(f.id),crop)
      else if(f.split)hillsideDwelling(this,f)
      else if(f.propertyId)continue
      else if(f.kind==='point')pointFeature(this,f)
      else if(f.kind==='area'&&f.tags.building){
        if(!airportBuilding(this,f,crop))building(this,f)
      }
      else{
        if(f.kind==='line')ways(this,f)
        siteFeature(this,f)
      }
    }
    junctionKerbs(this)
    if(this.crossings)for(const deck of this.riverDecks.values()){
      if(deck?.extension&&hits(this.box,deck.surface.box))buildRiverBridge(this,deck,crop)
    }
    freightYards(this)
    assignFleet(this)
    parkHomeCars(this)
    gardens(this)
    holdingSigns(this)
    this.cover=earthworkCover(this,groundCover(this))
    const banks=this.landingSites||this.quayBridges
    const clumps=this.district&&this.rooms.length?[]:null
    forestFloor(this,vegetation(this,null,clumps))
    fruitStems(this)
    this.debris?.finish(this)
    if(this.riverFlow&&!banks)buildRiverCover(this)
    for(const site of this.waterscapes){
      if(site.stops[0].feature.waterscape.code==='fjord')buildFjord(this,site)
      else buildBankCover(this,site)
    }
    this.banks=surveyBanks(this)
    if(this.signs)for(const sign of this.signs)placeSign(this,sign)
    streetPopulation(this)
    holdingPopulation(this)
    if(this.metroSites?.length)populateUnderground(this)
    const yards=backyards(this)
    if(clumps&&!banks)vergeClumps(this,clumps,yards)
    harvest(this)
    if(banks){
      const occupied=buildLandings(this)
      if(this.bankShrubs)for(const bush of this.bankShrubs){
        if(!occupied(bush.p,bush.r)||this.containers.some(c=>c.p===bush.p))bush.draw()
      }
      if(clumps)vergeClumps(this,clumps.filter(c=>!occupied(c.p,c.width*.5)),yards)
      if(this.riverFlow)buildRiverCover(this,occupied)
    }
    if(this.arcadePiers)seatPiers(this)
    if(this.exteriorDetails)for(const draw of this.exteriorDetails)draw(this)
    if(pass==='near'){
      if(this.base.edition?.prints.length)this.finishSigns()
      return this.near.bake()
    }
    this.depositMachines=addDepositMachines(this,mode)
    if(!this.isles)this.shopAprons=shopAprons(this)
    return this.finish(paint(this,detail))
  }
  buildMetro(mode){
    const fs=this.fs.filter(f=>f.underworld&&hits(f.box,pad(this.box,8)))
    if(!fs.length)return
    this.underground=[]
    this.metroSites=[]
    this.cutouts=[]
    for(const f of fs){
      const s=f.underworld,first=this.solids.length
      if(s.version!==1)throw Error('Incompatible metro survey '+s.version)
      if(s.kind==='station'){
        buildStation(this,s)
        if(this.owns(s.centre)){
          ;(this.metroStops??=[]).push(s)
          this.fixtures.push({id:s.id+'/board',type:'transit',service:'Metro',name:'Read network map · '+s.name,
            metro:s.id,town:s.town,ref:s.lines[0].ref,p:add(s.centre,s.entry?unit(sub(s.centre,s.entry)):s.u,11.39),y:s.y+7.76})
        }
      }
      if(s.kind==='tunnel')buildTunnel(this,f)
      // Preserve the existing rail tour in Explore. There are no working
      // metro trains or fast travel points in the outbreak simulation.
      if(s.kind==='entrance'&&this.owns(f.p[0])){
        const p=f.p[0],tour=(this.explore||mode==null)&&f.id.includes('/metro/')
        this.fixtures.push({id:f.id,p,y:this.h(p)+1.34,type:'transit',service:'Metro',town:s.station.town,
          metro:tour?undefined:s.station.id,ref:f.tags.ref,
          name:(tour?'Metro departures · ':'Read network map · ')+s.station.name})
      }
      for(let i=first;i<this.solids.length;i++){
        const wall=this.solids[i]
        if(s.kind==='tunnel'||wall.y+wall.h<s.ground-1)wall.metro=true
      }
    }
  }
  finishSigns(){
    this.labelAtlas?.finish()
    printEditions(this)
  }
  finish(mask){
    this.finishSigns()
    // Append transparent outer panes after all breakable window slots.
    if(this.weatherGlass)for(const pane of this.weatherGlass)this.glass.panel(...pane)
    const out={caravans:holidayTraffic(this),base:this.base.bake(),near:this.near.bake(),glass:this.glass.bake(),mask,features:mapRecords(this.fs,this.box,this.canyons)}
    if(this.labelAtlas?.omitted){
      out.omittedSigns=this.labelAtlas.omitted
      out.omittedDirections=this.labelAtlas.criticalOmitted
    }
    if(this.underground?.length)out.underground=this.underground
    if(this.metroStops)out.metroStops=this.metroStops
    if(this.shopAprons?.length)out.shopAprons=this.shopAprons
    if(this.shireWalks?.length)out.shireWalks=this.shireWalks
    if(this.homeCourts)out.homeCourts=this.homeCourts
    if(this.cutouts?.length)out.cutouts=this.cutouts
    if(!out.near)out.detailLayout=[this.near.n,this.near.indices.length]
    if(mask)out.terrainMaterials=this.terrainMaterials
    if(this.formations.length)out.formations=this.formations
    openParking(this,out.caravans)
    parkCycles(this,out)
    // Keep the existing field for consumers of single-terminal packets.
    if(this.depositMachines?.length){
      out.depositMachine=this.depositMachines[0]
      if(this.depositMachines.length>1)out.depositMachines=this.depositMachines
    }
    out.streets=this.streets
    if(this.junctions.length)out.junctions=this.junctions.filter(j=>hits(j.box,this.box)).map(({p,box,surface,centre,core,apron,circle})=>
      circle?{p,box,surface,centre,core,apron}:{p,box,surface})
    out.fieldwork=fieldSurvey(this.world,this.origin)
    for(const name of ['key','seed','origin','heights','env','solids','rooms','doors','containers','fixtures','labels','lights','outlets','spawns','vehicles','wrecks','scenery'])out[name]=this[name]
    if(this.planes)out.planes=this.planes
    if(this.cover)out.cover=this.cover
    if(!this.isles&&!this.env.ocean)out.soil=soilGrid(this)
    if(this.socks)out.socks=this.socks
    // Farm fronts already know their language. Resolve other isolated
    // workplaces once, keeping presentation data off the room and save.
    let languages=this.roomLanguages
    for(const room of this.rooms){
      if(!room.workplace||room.marketRegion||languages?.[room.id])continue
      const lang=cityAt(this.world,room.id,room.center)?.lang
      if(lang==='ru'||lang==='zh'||lang==='ar')(languages??={})[room.id]=lang
    }
    if(languages)out.roomLanguages=languages
    out.paving=streetPaving(this)
    if(this.kerbRuns?.length)out.kerbRuns=new Float32Array(this.kerbRuns)
    if(this.district){
      const {key,lang,metro,center}=this.district
      // Only the capital's own sector carries its region. Adjacent
      // districts and older worlds keep their local address language.
      const home=center&&this.owns(center)&&this.world.home
      const survey=home&&this.district===cityAt(this.world,home.id,home.p)&&homeCensus(this.world)
      out.census=survey?.ok?{town:key,language:survey.language,metro,region:survey.region,planKey:survey.planKey}:
        {town:key,language:lang,metro}
      if(this.district.shire){
        const {name,center,radius}=this.district
        out.village={name,center,radius}
      }
    }
    const nearby=nearbyVenues(this.venues,this.box)
    if(nearby.length)out.nearbySites=nearby
    out.surfaces=this.islandFloors??propertyFloors(this).concat(publicFloors(this))
    if(out.surfaces.some(s=>s.kind==='observation'))out.observation=true
    if(this.fs.some(f=>f.pass)){
      out.pass=true
      if(this.openings)out.openings=this.openings
      out.surfaces.push(...mountainFloors(this.fs))
    }
    if(this.isles)out.isles=true
    if(this.motion?.length)out.motion=this.motion
    if(this.lines.length)out.lines=this.lines
    if(this.boarding.length)out.features.push(...mapRecords(this.boarding,this.box))
    if(this.vertical.length)out.features.push(...mapRecords(this.vertical,this.box))
    out.squares=this.courts.filter(c=>this.owns(c.p)).map(({p,kind,nodes})=>({
      p,kind,stalls:nodes.filter(n=>n.type==='stall').length
    }))
    if(this.quays.length)out.quays=this.quays
    if(this.quayLadders)out.quayLadders=this.quayLadders
    const bed=!this.isles&&surveySea(this.world,this.origin,this.fs)
    if(bed)out.seafloor=bed
    if(this.riverDepth)out.riverDepth=this.riverDepth
    if(this.riverFlow)out.riverFlow=this.riverFlow
    if(this.riverRoad)out.riverRoad=this.riverRoad
    if(this.crossings)out.crossings=this.crossings
    out.shore=this.isles?new Uint8Array(SIZE*SIZE):shoreMask(out)
    if(this.banks){
      out.bands=this.banks.bands
      if(this.banks.waterColumns)out.waterColumns=this.banks.waterColumns
      if(this.banks.inletEstimates)out.inletEstimates=this.banks.inletEstimates
      if(this.banks.waterCurrent)out.waterCurrent=this.banks.waterCurrent
      out.stages=this.banks.stages
      out.shore??=new Uint8Array(SIZE*SIZE)
      updateShore(out,0)
    }
    if(this.garrison){
      const {camp:{name,kind,code,lots},f}=this.garrison
      out.garrison={id:f.id,name:(f.tags.name||'Military')+' · '+name,kind,code,lots}
    }
    out.cluster=gathering({...out,seed:this.seed})
    if(!out.census&&(out.cluster||out.spawns.length||out.streets?.residents)){
      const language=this.world.languageAt?.(...this.origin)?.code
      if(language)out.census={language}
    }
    // A second door is not a second address for outdoor encounters.
    if(this.shutters)out.doors.push(...this.shutters)
    if(this.metroDoors)out.doors.push(...this.metroDoors)
    if(this.garages.size)out.drives=Array.from(this.garages.values(),job=>job.path).filter(f=>hits(f.box,pad(this.box,2)))
    attachBoatSites(this,out)
    if(this.explore)postMotel(this,out)
    return out
  }
}
export class Land {
  constructor(w){
    this.w=w;this.relief=new Relief(w)
    this.regions=new Map()
  }
  region(i,j,survey=false){
    // Nearby tiles share a zoom-19 query with a halo for lake banks. Main-thread work is
    // limited to buffer upload and indexing, independent of settlement planning.
    const a=Math.floor((i+1)/3),b=Math.floor((j+1)/3),key=tileKey(a,b)
    if(!this.regions.has(key)){
      const bounds=centerBox([a*3*SIZE,b*3*SIZE],SIZE*1.5+64+bankReach)
      // The airfield owns private boarding paths. A generic road profile
      // would flatten the elevated span and add a second set of barriers.
      const raw=this.w.query(bounds,19),boarding=raw.filter(f=>f.boardingPath)
      const source=boarding.length?raw.filter(f=>!f.boardingPath):raw
      const fs=streetFeatures(this.w,bounds,19,source)
      // A distant chart lookup should neither evict a resident region nor
      // build river meshes, junctions and private interiors for its streets.
      if(survey)return {fs}
      if(this.regions.size>=9)this.regions.delete(this.regions.keys().next().value)
      const islands=onIslandShelf(this.w,bounds)
      const rows=islands?[]:riverSections(this.relief,fs,bounds)
      const decks=islands?null:riverCrossings(this.relief,fs,rows,bounds)
      const services=islands?null:serviceLocations(fs,this.w.s)
      const venues=venueIndex(fs,services)
      const junctions=islands?[]:planJunctions(fs,centerBox([a*3*SIZE,b*3*SIZE],SIZE*1.5))
      this.regions.set(key,{source,fs,boarding,services,venues,junctions,profiles:islands?[]:waterProfiles(this.relief,fs),rows,decks})
    }
    return this.regions.get(key)
  }
  // Use the same street lots and exclusions as the live sector without
  // building meshes, drawing a texture or generating loot for a map pin.
  post(i,j){
    const origin=[i*SIZE,j*SIZE]
    const fs=sectorFeatures(this.region(i,j,true).fs,centerBox(origin,HALF))
    return militaryPost({fs,origin})
  }
  generate(i,j,detail=1024,mode,pass=mode==='near'||mode==='coarse'?mode:'full',mazeNonce=0){
    const data=new Sector(this.w,this.relief,i,j,this.region(i,j),pass,mazeNonce).build(detail,pass,mode)
    // A district check may start far from the capital. Supply the atlas's
    // public settlement ID, never a caller-selected or previously saved ID.
    // A near pass returns the mesh alone. Keep it identical to the mesh
    // inside the full sector. Only sector packets participate in access.
    if(pass!=='near'&&mode==='explore'&&this.w.home?.id)data.districtRoot=this.w.home.id
    return data
  }
}
export function transferList(d){
  const result=[d.heights.buffer,d.base.data.buffer,d.base.indices.buffer,d.glass.data.buffer,d.glass.indices.buffer]
  if(d.near)result.push(d.near.data.buffer,d.near.indices.buffer)
  if(d.shore)result.push(d.shore.buffer)
  if(d.seafloor)result.push(d.seafloor.buffer)
  if(d.riverDepth)result.push(d.riverDepth.buffer)
  if(d.riverFlow)result.push(d.riverFlow.buffer)
  if(d.bands)result.push(d.bands.buffer)
  if(d.waterColumns)result.push(d.waterColumns.buffer)
  if(d.inletEstimates)result.push(d.inletEstimates.buffer)
  if(d.waterCurrent)result.push(d.waterCurrent.buffer)
  if(d.cover)result.push(d.cover.buffer)
  if(d.soil)result.push(d.soil.buffer)
  if(d.kerbRuns)result.push(d.kerbRuns.buffer)
  if(d.mask)result.push(d.mask.buffer)
  return result
}
