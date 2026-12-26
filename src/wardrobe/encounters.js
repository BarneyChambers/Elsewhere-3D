import {contains,dist2,hash,clamp,roll,segDist2} from '../geo.js'
import {celestial,forecast} from '../climate.js'
import {climate} from '../regions.js'
import {outfits} from '../professions.js'
import {presets} from './catalogue.js'
import {clothingKey,militaryPreset,selectPreset} from './distributions.js'
import {regions,regionFor,regionName} from './regions.js'
import {featureEnvironment,catchment,trades} from './sites.js'
export {featureEnvironment,catchment}

// Build once per owning sector. Use exact source IDs for household and
// gathering spawns before trying distance. Never inspect adjoining sectors.
const surveys=new WeakMap()
const generic=new Set(['residential','retail','financial'])
const enclosed=(p,f)=>contains(p,f.p)&&!f.holes?.some(h=>contains(p,h))
const restricted=t=>t.landuse==='military'||['barracks','military'].includes(t.building)||
  !!t.military&&!['no','abandoned','disused'].includes(t.military)
function survey(d){
  if(surveys.has(d))return surveys.get(d)
  const sites=[],areas=[],bases=[],byId=new Map()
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
    if(f.kind==='area'&&f.p?.length){
      areas.push({site,f,rank:tags.building?2:tags.landuse||tags.natural?0:1})
      if(restricted(tags))bases.push(f)
    }
  }
  for(const r of d.rooms||[]){
    const site=entry(r.id)
    site.brief=r.brief
    // A commercial shell may have a restaurant, bank or independent repair
    // shop. Use the tenant resolved by the interior planner where possible.
    const tenant=trades.get(r.workplace?.kind)||trades.get(r.business)
    if(!site.environment||generic.has(site.environment)||tenant&&!generic.has(tenant))
      site.environment=r.company===1?'airport':r.company===7?'entertainment':
        tenant||site.environment||(r.campus?'university':undefined)
  }
  for(const door of d.doors||[]){
    const site=entry(door.id)
    const purpose=featureEnvironment(door.tags||{})||trades.get(door.kind)
    if(!site.environment||purpose&&!generic.has(purpose))site.environment=purpose
    if(door.p&&(site.environment||site.brief))sites.push({site,p:door.p})
  }
  const survey={byId,sites,areas,bases}
  surveys.set(d,survey)
  return survey
}
export function inMilitaryZone(d,p){
  return !!d&&survey(d).bases.some(f=>enclosed(p,f))
}
function localSite(d,id,p,source){
  const {byId,sites,areas}=survey(d)
  const owner=byId.get(source??id.replace(/\/(front|resident)$/,''))
  let near,area,range=23**2,venue,influence=0
  const consider=(site,distance2)=>{
    const reach=catchment[site.environment]
    if(!reach||distance2>=reach**2)return
    const weight=1-Math.sqrt(distance2)/reach
    if(weight>influence||weight===influence&&site.id<venue?.id){venue=site;influence=weight}
  }
  const boundary=(site,points)=>{
    let closest=Infinity
    for(let i=0,j=points.length-1;i<points.length;j=i++)closest=Math.min(closest,segDist2(p,points[j],points[i]))
    consider(site,closest)
  }
  for(const v of d.nearbySites||[]){
    if(v.p.length===1)consider(v,dist2(p,v.p[0]))
    else boundary(v,v.p)
  }
  for(const s of sites){
    const dist=dist2(p,s.p)
    if(s.site!==owner)consider(s.site,dist)
    if(dist<range||dist===range&&s.site.id<near?.id){near=s.site;range=dist}
  }
  for(const candidate of areas){
    const {f,rank}=candidate
    const casts=catchment[candidate.site.environment]&&candidate.site!==owner
    const inside=casts&&enclosed(p,f)
    if(casts&&!inside)boundary(candidate.site,f.p)
    if(area&&(area.rank>rank||area.rank===rank&&area.f.id<f.id))continue
    if(casts?inside:enclosed(p,f))area=candidate
  }
  // A small shop inside a precinct can have its own workers. The sector's
  // military boundary takes priority over an anonymous storage building.
  const zone=area?.site
  const base=owner||near||zone
  const address=owner?.environment||zone?.environment
  // An open street through a land-use polygon can still be near a station.
  // Let distance govern this instead of switching to 100% at the 23 m
  // entrance lookup. Named workplaces and indoor residents take precedence.
  const openGround=area?.rank===0&&!owner?.environment&&zone.environment!=='military'
  const nearby=venue&&!id.endsWith('/resident')&&
    (openGround||!address||generic.has(address)||address==='wilderness')
  const environment=owner?.environment||(openGround&&near?.environment)||zone?.environment||near?.environment
  return {environment,nearby:nearby?venue.environment:undefined,proximity:nearby?influence:1,brief:base?.brief,
    hazard:base?.hazard||zone?.hazard,faction:base?.faction||zone?.faction}
}

export function clothingContext(d,id,p,source){
  const {environment,nearby,proximity,brief={},hazard,faction}=localSite(d,id,p,source)
  const militaryZone=inMilitaryZone(d,p)
  const {town,language,metro}=d.census||{}
  const {biome,temperature,moisture,elevation}=d.env||{}
  const rural=brief.rural??(!metro&&!d.doors?.length)
  const density=brief.density??clamp((d.streets?.residents||0)/850+(metro?.3:0))
  const place=militaryZone?'military':environment==='military'?undefined:environment
  return {environment:place||(d.planes?.length?'airport':d.quays?.length?'maritime':
    d.pass||biome==='alpine'?'alpine':['forest','taiga'].includes(biome)?'wilderness':'residential'),
    militaryZone,nearby,proximity,town,language,density,rural,wealth:brief.wealth,coast:brief.coast||!!d.quays?.length,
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
// Branch guards are tied to their own underground deck. A street over
// Signals Command must never supply military dress to a civilian.
function signalsGuard(d,id,slot){
  if(!slot?.metro||!slot.military||slot.id!==id||!id.startsWith(slot.metro+'/'))return false
  return d?.underground?.some(f=>f.military&&f.branch===slot.metro)
}
function signalsUniform(id,branch){
  const post=id.slice(branch.length+1)
  if(post==='black6')return 60
  if(post==='detail5'||post==='red1')return 49
  if(post==='watch4'||post==='works7'||post==='detail1'||post==='red3')return 48
  return [41,41,45,46,50,57][hash(id)%6]
}
export function spawnAttire(g,d,id,p,occupation,source,placed=p,slot){
  const c=d?clothingContext(d,id,p,source):{}
  // Resolve a gathering's identity at the original site, but enforce the
  // military boundary at the final walkable position after collision tests.
  const destination=g.space?.get(placed)??d
  if(placed!==p||destination!==d)c.militaryZone=inMilitaryZone(destination,placed)
  if(occupation&&signalsGuard(d,id,slot)){
    c.militaryZone=true
    c.preset=signalsUniform(id,slot.metro)
  }else if(occupation&&slot?.preset&&c.militaryZone&&militaryPreset(slot.preset)){
    c.preset=slot.preset
  }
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
export function restoredAttire(g,d,z,p,source){
  // A new deployment may be in a different town. Only an out-of-place
  // military uniform needs replacing. Active movement never calls this.
  if(z.attire&&(!militaryPreset(z.attire&1023)||!d||inMilitaryZone(d,p)))return z.attire
  const slot=z.metro&&d?.spawns?.find(s=>s.id===z.id&&(z.metro===true||s.metro===z.metro))
  if(z.attire&&signalsGuard(d,z.id,slot))return z.attire
  // A guest can first see a pursuer across a boundary. Confirm the
  // original duty post by stable ID before keeping the uniform in solo
  // play. Redeploying a wave still uses its new location.
  if(z.attire&&g.mode==='survival'&&z.home&&dist2(p,z.home)<.01&&g.space?.sectors){
    if(z.metro){
      for(const sector of g.space.sectors.values()){
        const post=sector.spawns?.find(s=>s.id===z.id&&(z.metro===true||s.metro===z.metro))
        if(signalsGuard(sector,z.id,post))return z.attire
      }
    }else if(z.id.startsWith('group/')){
      const owner=g.space.sectors.get(z.id.split('/')[1])
      const post=owner?.garrison&&owner.cluster?.spots.find(s=>s.id===z.id)
      if(post&&inMilitaryZone(owner,post.p))return z.attire
    }
  }
  return spawnAttire(g,d,z.id,p,z.outfit,source,p,slot)
}
