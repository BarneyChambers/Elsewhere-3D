import {contains,dist2,hash,clamp,roll} from '../geo.js'
import {celestial,forecast} from '../climate.js'
import {climate} from '../regions.js'
import {outfits} from '../professions.js'
import {presets} from './catalogue.js'
import {clothingKey,selectPreset} from './distributions.js'
import {regions,regionFor,regionName} from './regions.js'

// The atlas already has an extensible tag contract. Look at the purpose of
// a site before the shell of its building, then the surrounding land use.
const aliases={
  residential:'house apartments terrace residential detached semidetached_house bungalow',
  hospital:'hospital clinic veterinary medical pharmacy doctors dentist healthcare',
  airport:'airport terminal aerodrome helipad heliport hangar',
  military:'military barracks base naval_base airbase',
  construction:'construction builder builders_yard',
  police:'police police_station sheriff',
  prison:'prison jail detention_centre',
  farm:'farm farmhouse farmyard farmland orchard vineyard allotments barn stable meadow',
  restaurant:'restaurant pub cafe refectory dining canteen bakery kitchen',
  fast_food:'fast_food ice_cream',
  beach:'beach beach_resort swimming_pool',
  church:'church cathedral chapel abbey',
  ski:'ski ski_resort ski_school skiing snowboard snowboarding',
  financial:'financial financial_district bank office insurance commercial government',
  retail:'retail supermarket clothes electronics books mall marketplace convenience',
  industrial:'industrial factory workshop warehouse mill plant substation wastewater_plant',
  wedding:'wedding wedding_venue banquet_hall',
  stadium:'stadium sports_centre pitch ice_rink arena',
  research:'science research laboratory research_institute',
  spaceport:'spaceport cosmodrome launchpad space_centre',
  fire_station:'fire_station ambulance_station',
  university:'university college library school campus dormitory',
  mine:'mine mineshaft quarry',
  garage:'garage garages auto car_repair car_parts tyres car_wash fuel',
  maritime:'harbour marina pier dock lighthouse ferry_terminal shipyard port',
  post_office:'post_office post_box depot sorting_office',
  transit:'station subway_entrance bus_station train_station tram_stop bus_stop halt',
  gym:'gym fitness_centre martial_arts boxing',
  circuit:'raceway karting motocross motor',
  alpine:'alpine_hut mountain_pass',
  wilderness:'wood forest camp_site cabin nature_reserve ranger_station',
  festival:'festival fairground',
  costume_shop:'costume costume_shop fancy_dress',
  amusement_park:'amusement_park theme_park',
  entertainment:'bar cinema theatre studio nightclub concert_hall arts_centre music_venue',
  ceremonial:'memorial museum palace monument'
}
const trades=new Map()
for(const [environment,names] of Object.entries(aliases)){
  for(const name of names.split(' '))trades.set(name,environment)
}
export function featureEnvironment(t,feature={}){
  if(t.military||t.landuse==='military')return 'military'
  if(t.amenity==='place_of_worship'&&t.religion==='christian')return 'church'
  if(t.aeroway==='spaceport'||t['space:facility'])return 'spaceport'
  if(t.aeroway)return 'airport'
  if(t['piste:type']||t.aerialway)return 'ski'
  for(const value of [feature.campus?.role,t.amenity,t.shop,t.office,t.tourism,t.leisure,t.sport,
    t.man_made,t.highway,t.railway,t.building,t.natural,t.landuse,t.historic]){
    if(trades.has(value))return trades.get(value)
  }
  if(feature.port)return 'maritime'
  if(feature.campus)return 'university'
  if(t.shop)return 'retail'
  if(t.office)return 'financial'
  if(t.power)return 'industrial'
  if(t.railway)return 'transit'
}

// Build once per owning sector. Use exact source IDs for household and
// gathering spawns before trying distance. Never inspect adjoining sectors.
const surveys=new WeakMap()
function survey(d){
  if(surveys.has(d))return surveys.get(d)
  const sites=[],areas=[],byId=new Map()
  const entry=id=>{
    if(!byId.has(id))byId.set(id,{id})
    return byId.get(id)
  }
  for(const f of d.features||[]){
    const tags=f.tags||{},environment=featureEnvironment(tags,f)
    if(!environment&&!tags.hazard&&!tags.faction)continue
    const site=entry(f.id)
    Object.assign(site,{environment,hazard:tags.hazard,faction:tags.faction})
    if(f.kind==='point'&&f.p?.length)sites.push({site,p:f.p[0]})
    if(f.kind==='area'&&f.p?.length)areas.push({site,f,rank:tags.building?2:tags.landuse?0:1})
  }
  for(const r of d.rooms||[]){
    const site=entry(r.id)
    site.brief=r.brief
    // A commercial shell may have a restaurant, bank or independent repair
    // shop. Use the tenant resolved by the interior planner where possible.
    site.environment=r.company===1?'airport':r.company===7?'entertainment':
      trades.get(r.workplace?.kind)||trades.get(r.business)||site.environment||(r.campus?'university':undefined)
  }
  for(const door of d.doors||[]){
    const site=entry(door.id)
    site.environment??=featureEnvironment(door.tags||{})||trades.get(door.kind)
    if(door.p&&(site.environment||site.brief))sites.push({site,p:door.p})
  }
  const survey={byId,sites,areas}
  surveys.set(d,survey)
  return survey
}
function localSite(d,id,p,source){
  const {byId,sites,areas}=survey(d)
  const owner=byId.get(source??id.replace(/\/(front|resident)$/,''))
  let near,area,range=23**2
  for(const s of sites){
    const dist=dist2(p,s.p)
    if(dist<range||dist===range&&s.site.id<near?.id){near=s.site;range=dist}
  }
  for(const candidate of areas){
    const {f,rank}=candidate
    if(area&&(area.rank>rank||area.rank===rank&&area.f.id<f.id))continue
    if(contains(p,f.p)&&!f.holes?.some(h=>contains(p,h)))area=candidate
  }
  // A small shop inside a precinct can have its own workers. The sector's
  // military boundary takes priority over an anonymous storage building.
  const zone=area?.site
  const base=owner||near||zone
  const environment=owner?.environment||(area?.rank===0&&zone.environment!=='military'&&near?.environment)||
    zone?.environment||near?.environment
  return {environment,brief:base?.brief,hazard:base?.hazard||zone?.hazard,faction:base?.faction||zone?.faction}
}

export function clothingContext(d,id,p,source){
  const {environment,brief={},hazard,faction}=localSite(d,id,p,source)
  const {town,language,metro}=d.census||{}
  const {biome,temperature,moisture,elevation}=d.env||{}
  const rural=brief.rural??(!metro&&!d.doors?.length)
  const density=brief.density??clamp((d.streets?.residents||0)/850+(metro?.3:0))
  return {environment:environment||(d.planes?.length?'airport':d.quays?.length?'maritime':
    d.pass||biome==='alpine'?'alpine':['forest','taiga'].includes(biome)?'wilderness':'residential'),
    town,language,density,rural,wealth:brief.wealth,coast:brief.coast||!!d.quays?.length,
    activity:brief.activity,hazard,faction,biome,temperature,moisture,elevation}
}

// 10 bits for the preset, 5 for the regional supplier, 2 each for thermal
// band and purchasing power, one each for precipitation and rural dress.
// Persist only the choices that could drift when an actor changes sector.
const bands=['mild','cold','hot','arid']
const known=new Set(presets.map(row=>row.id))
export function validAttire(code){
  return Number.isSafeInteger(code)&&code>0&&code<2**21&&known.has(code&1023)&&
    !!regionName(code>>10&31)&&(code>>17&3)!==3
}
export function unpackAttire(code){
  return {preset:code&1023,region:regionName(code>>10&31),band:bands[code>>15&3],
    budget:code>>17&3,wet:!!(code&1<<19),rural:!!(code&1<<20)}
}
function thermalBand(c){
  const local=climate(c)
  const degrees=(c.degrees??((c.temperature??.53)*56-14.5))+
    (c.season==='winter'?-8:c.season==='summer'?4:0)
  if(local.frozen||degrees<8||c.weather==='Snow'||c.climate==='arctic'||c.climate==='alpine')return 'cold'
  if(local.arid||c.climate==='desert')return 'arid'
  return local.hot||degrees>24||c.climate==='tropical'?'hot':'mild'
}
export function attireCode(seed,id,c={}){
  const key=clothingKey(seed,id),band=thermalBand(c)
  const region=regionFor(c,typeof seed==='number'?seed:hash(seed))
  const preset=selectPreset(c,key,band,region)
  if(!known.has(preset)||preset<1||preset>=1024)throw Error('Invalid population preset '+preset)
  const budget=c.wealth<.32?0:c.wealth>.69?2:1
  const wet=['Rain','Storm','Snow'].includes(c.weather)||c.rain>.18
  return preset|regions[region].code<<10|bands.indexOf(band)<<15|budget<<17|+wet<<19|+!!c.rural<<20
}
export function infectionStage(key,days){
  // Stagger transitions across the population without rolling back a stage.
  const age=(days+.7*roll(key,71))*(.68+.93*roll(key,72))
  return age<.45?0:age<1.4?1:age<4?2:age<11?3:age<30?4:5
}
export function spawnAttire(g,d,id,p,occupation,source){
  const c=d?clothingContext(d,id,p,source):{}
  const seed=g.seedInt
  // An infected resident still wears what they had at outbreak. Returning
  // after a storm must not see them change into a different profession.
  const clock=occupation?480:(g.clock??480)
  const {sunrise,sunset}=celestial(seed,clock,p[1])
  const {sky,degrees,rain}=forecast(seed,clock,p,d?.env)
  return attireCode(seed,id,{...c,occupation,infected:!!occupation,rare:!!outfits[occupation]?.rare,
    days:occupation?0:g.mode==='survival'?Math.floor(clock/1440):0,
    season:sunset-sunrise<630?'winter':sunset-sunrise>795?'summer':'mild',
    weather:!occupation&&g.mode==='explore'&&g.climateControl?.sky||sky,degrees,rain})
}
