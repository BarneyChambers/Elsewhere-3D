import {seamAdvanceCalendar} from './world-depth/clock/client/index.js'
import {advanceVitals} from './metabolism.js'
import {projection} from './outlook/projection.js'
import {closedRide,streetCover} from './weather-cover.js'
import {clamp,mix,noise,roll,TAU,decay,SIZE,tileKey,prevailingWind} from './geo.js'
import {garmentFit} from './garment-care.js'
import {exerting} from './condition-guide.js'
import {issued} from './wardrobe/ratings.js'

export const skies=['Clear','Cloudy','Mist','Rain','Storm','Snow']
export const MINUTES_PER_SECOND=1.19
const smooth=(a,b,v)=>{
  const t=clamp((v-a)/(b-a))
  return t*t*(3-2*t)
}
const period=227,dayLength=1440
const phase=t=>t-Math.floor(t)
const latitude=south=>clamp(-south/7500000,-1.065,1.065)
const tiltAt=(seed,date)=>.278*Math.sin(TAU*(roll(seed+1291)+date/96))
const halfDay=(lat,tilt)=>dayLength*Math.acos(-Math.tan(lat)*Math.tan(tilt))/TAU

// Declination changes while the clock runs. Solve for the actual crossing
// of the horizon, so tomorrow's dawn doesn't jump at midnight. The latitude
// bound keeps the fixed point contractive even at the edge of the atlas.
export function horizon(seed,day,south,sunset){
  const lat=latitude(south),noon=(day+.5)*dayLength,sign=sunset?1:-1
  let at=noon+sign*360
  for(let i=0;i<6;i++)at=noon+sign*halfDay(lat,tiltAt(seed,at/dayLength))
  return at
}

// Ground is [east, south] in Elsewhere metres. A bounded latitude keeps a
// sunrise and sunset at every playable coordinate, even on faraway seeds.
export function celestial(seed,clock,south=0){
  const date=clock/dayLength,hour=(phase(date)-.5)*TAU
  const lat=latitude(south)
  const c=Math.cos(lat),s=Math.sin(lat)
  const declination=tiltAt(seed,date)
  const direction=(angle,tilt)=>{
    const meridian=Math.cos(angle)*Math.cos(tilt),pole=Math.sin(tilt)
    return [-Math.sin(angle)*Math.cos(tilt),c*meridian+s*pole,s*meridian-c*pole]
  }
  const sun=direction(hour,declination)
  const cycle=phase(.477+roll(seed,944)*.087+date/29.53)
  const moon=direction(hour-cycle*TAU,Math.cos(cycle*TAU)*declination+.088*Math.sin(date*TAU/27))
  const half=halfDay(lat,declination)
  return {sun,moon,phase:cycle,day:smooth(-.141,.21,sun[1]),sunrise:720-half,sunset:720+half,
    tilt:lat,sidereal:phase(date*1.00273791+roll(seed+482))*TAU}
}

// Neighbouring fronts overlap. First interpolate moisture, cloud depth
// and wind velocity, then classify the local precipitation. A cold ridge
// under a shared rain system can be snowing while the port gets rain.
function front(seed,index,x,z,humidity){
  const pressure=roll(seed+6484,index)+noise(seed+index,x-index*.4,z)*.083
  const wet=.055+humidity*.34
  const rain=1-smooth(wet-.087,wet+.047,pressure)
  const squall=roll(seed+326,index)
  const charge=rain*smooth(.568,.945,squall)
  const haze=smooth(wet-.01,wet+.125,pressure)*(1-smooth(.156+humidity*.39,.247+humidity*.39,pressure))
  const cover=1-smooth(.38+humidity*.19,.83+humidity*.14,pressure)
  const clouds=mix(.127+roll(seed+3,index)*.118,.666+rain*.214+charge*.101,cover)
  const speed=1.62+roll(seed+761,index)*3.97+rain*3.44+charge*6.31-haze*1.45
  const angle=prevailingWind(seed)+(roll(seed+96,index)-.5)*2.07
  return {clouds,haze,rain,charge,east:speed*Math.cos(angle),south:speed*Math.sin(angle)}
}
export function forecast(seed,clock,p,env={}){
  const x=p[0]/62000,z=p[1]/62000
  const ice=env.biome==='ice'||env.biome==='glacier'
  const mountain=ice||env.biome==='alpine'
  const warm=env.temperature??.53,moisture=env.moisture??.54
  const t=clock/period+noise(seed+7617,x,z)*.051
  const i=Math.floor(t-.5)
  const a=front(seed,i,x,z,moisture),b=front(seed,i+1,x,z,moisture)
  const f=smooth(.265,.735,t-i-.5)
  const blend=k=>mix(a[k],b[k],f)
  const clouds=blend('clouds')
  const local=phase(clock/dayLength)
  const sun=Math.cos(TAU*(local-.633))
  const ambient=warm*56-14.5+sun*(7.4-moisture*4.1)-blend('rain')*1.2-(mountain?2.7:0)
  const degrees=Math.round((ice?Math.min(-3,ambient):ambient)*10)/10
  const frozen=ice?1:clamp((-degrees+1.9)/9)*(mountain?.78:.46)
  const gust=.77+.23*noise(seed+66,x*8+clock*.045,z*8-clock*.021)
  const precipitation=clamp(blend('rain')*(gust+.094))
  const liquid=smooth(-.58,1.32,degrees)
  const rain=precipitation*liquid,snow=precipitation-rain
  const storm=blend('charge')*smooth(6.5,15.2,degrees)
  const valley=Math.max(0,1-Math.abs(local-.261)*8.4)*moisture
  const mist=clamp(blend('haze')*.766+valley*.312+precipitation*.119)
  const sky=precipitation>.151?(snow>=rain?'Snow':storm>.427?'Storm':'Rain'):
    mist>.35?'Mist':clouds>.433?'Cloudy':'Clear'
  return {sky,degrees,frozen,ice,arid:moisture<.22,clouds,mist,rain,snow,storm,wind:[blend('east'),blend('south')]}
}

// Exploration controls and the still camera use the normal render path.
// In particular a photograph never writes to its source game or save.
const presets={
  Clear:[.17,.0,0,0,0,3.1],Cloudy:[.64,.082,0,0,0,5.9],Mist:[.45,1,0,0,0,1.4],
  Rain:[.83,.19,.81,0,0,8.3],Storm:[.987,.314,.994,0,1,15.3],Snow:[.873,.301,0,.94,0,5.44]
}
function override(f,sky){
  if(!Object.hasOwn(presets,sky))return f
  const [clouds,mist,rain,snow,storm,strength]=presets[sky]
  const gain=strength/(Math.hypot(...f.wind)||1)
  const degrees=snow?Math.min(-2.7,f.degrees):rain?Math.max(4,f.degrees):f.degrees
  return {...f,sky,clouds,mist,rain,snow,storm,degrees,frozen:rain?0:f.frozen,wind:f.wind.map(v=>v*gain)}
}
function environment(g,sector,p){
  if(!sector?.env)return g.localWeather?.env
  const base=sector.env
  if(!g.space.sectors)return base
  const x=p[0]/SIZE,z=p[1]/SIZE,i=Math.floor(x),j=Math.floor(z)
  let temperature=0,moisture=0,elevation=0
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){
    const env=g.space.sectors.get(tileKey(i+a,j+b))?.env||base
    const w=(a?x-i:1-x+i)*(b?z-j:1-z+j)
    temperature+=(env.temperature??.53)*w
    moisture+=(env.moisture??.54)*w
    elevation+=(env.elevation??0)*w
  }
  return {temperature,moisture,elevation,biome:base.biome}
}
export function climateAt(g){
  const p=g.p||[0,0],sector=g.space?.get(p)
  const sample=Math.floor(g.clock*8),prev=g.localWeather
  const sky=g.photo||g.mode==='explore'?g.climateControl?.sky:''
  // Sample sub-minute weather only a few times per second, including while
  // paused in noclip. Movement through unloaded cells retains the last biome.
  if(prev?.sample!==sample||prev.sector!==sector||prev.manual!==sky||
    Math.abs(prev.x-p[0])+Math.abs(prev.z-p[1])>12){
    const env=environment(g,sector,p)
    const f=override(forecast(g.seedInt,sample*.125,p,env),sky)
    g.localWeather={...f,env,sample,sector,manual:sky,x:p[0],z:p[1],
      dark:celestial(g.seedInt,sample*.125,p[1]).sun[1]<-.061}
  }
  return g.localWeather
}
export function seedClimate(g,relocate=true){
  const f=climateAt(g)
  if(relocate&&g.weatherMotion)g.weatherMotion.altitude=f.env?.elevation??0
  g.snow=f.snow;g.rain=f.rain
  g.packSnow=Math.max(f.frozen,g.snow*.88)
  g.wet=g.snow||f.ice?.06:f.rain?.66+f.rain*.32:f.arid?.071:f.mist>.35?.61:f.clouds>.44?.34:.117
  g.weatherFlow??=[roll(g.seedInt+18)*8192,roll(g.seedInt+19)*8192]
}
export function setWeather(g,{minute,sky,rate}={}){
  if(!g.photo&&g.mode!=='explore')return false
  if(!g.photo&&hasCalendar(g)&&(Number.isFinite(minute)||Number.isFinite(rate)))return false
  const source=g.photo?.game||g
  const from=source.clock
  const prev=g.climateControl
  g.climateControl={sky:sky===undefined?prev?.sky||'':skies.includes(sky)?sky:'',
    rate:Number.isFinite(rate)?clamp(rate,0,60):prev?.rate??1}
  if(Number.isFinite(minute)){
    const value=Math.floor(g.clock/dayLength)*dayLength+clamp(minute,0,1439.999999)
    // Photo scenes inherit Game.clock. Its setter changes the live tide
    // and navigation mesh. A local value can be removed by Restore.
    if(g.photo)Object.defineProperty(g,'clock',{value,writable:true,configurable:true})
    else g.clock=value
  }
  if(Number.isFinite(minute)||sky!==undefined){
    g.localWeather=null
    seedClimate(g,false)
    // Integrate from the original live clock on every slider edit. Moving
    // backwards and forwards gives the same picture. Applying the preview
    // to Exploration computes the same wind displacement and never jumps.
    const flow=g.weatherFlow=[...(source.weatherFlow||g.weatherFlow)]
    const steps=Math.ceil(Math.abs(g.clock-from)/3)
    if(steps){
      const minutes=(g.clock-from)/steps
      const env=climateAt(g).env,p=g.p||[0,0]
      for(let i=0;i<steps;i++){
        const f=forecast(g.seedInt,from+(i+.5)*minutes,p,env)
        advect(flow,override(f,g.climateControl.sky).wind,minutes/MINUTES_PER_SECOND)
      }
    }
  }
  return true
}
function advect(flow,wind,dt){
  for(let i=0;i<2;i++)flow[i]=(flow[i]+wind[i]*dt)%65536
}
export function evolveClimate(g,dt){
  const f=climateAt(g)
  advect(g.weatherFlow??=[0,0],f.wind,dt)
  g.rain=decay(g.rain,f.rain,g.rain>f.rain?.028:.137,dt)
  g.snow=decay(g.snow,f.snow,g.snow>f.snow?.055:.119,dt)
  const moisture=f.rain>.157?.701+.299*f.rain:f.arid||f.snow>.2?.073:.113+.18*f.clouds+.289*f.mist
  g.wet=decay(g.wet,moisture,f.rain>.16?.042:.0068,dt)
  const thaw=clamp((f.degrees+.5)*.073)
  g.packSnow=clamp(g.packSnow+dt*MINUTES_PER_SECOND*(g.snow*.0058-thaw*.012),f.frozen,1)
}
// Calendar ownership survives loss of either half of a delivery. A held
// frame, local time lapse or flight must never reactivate the legacy clock.
export const hasCalendar=g=>Object.hasOwn(g,'calendar')||Object.hasOwn(g,'calendarFrame')

function calendarWeather(g,dt){
  const step=seamAdvanceCalendar(g)
  if(!step.ok||!step.fresh)return step
  const prior=g.calendar
  const refuse=(reason,field)=>({ok:false,next:prior,events:[],reason,receipt:{field,previous:null},recovery:true})
  // Check the entire reservation before publishing even the first page.
  const end=step.next.pending?.gameMs??step.next.gameMs
  if(!Number.isSafeInteger(end)||end-prior.gameMs>180000)return refuse('catch_up_required','input.gameMs')
  if(!Object.getOwnPropertyDescriptor(g,'calendar').writable)return refuse('read_only','game.calendar')
  if(end>prior.gameMs){
    // Two distinct safe millisecond values can map to the same minute.
    // Decline before publishing a page that cannot advance the world.
    if(!(end/60000>g.clock))return refuse('clock_drift','input.gameMs')
    if(g.dead||!(g.health>0))return refuse('inactive','game.health')
    if(g.mode!=='explore'&&!g.benchmark){
      // A fatal Survival interval can end early. Check the existing personal
      // forecast before touching world time, needs, shelters or inventory.
      const {state}=projection(g,'here')
      for(const key of ['speed','sprint','flight','trainTrip','board','rideBoard','seat','support','velocity','focus'])
        state[key]=g[key]
      // The last observed biome still governs exposure between loaded cells.
      // Death at the exact endpoint consumes the full interval too.
      state.localWeather=g.localWeather
      const minutes=end/60000-g.clock
      const lived=advanceVitals(state,minutes,'awake',undefined,undefined,end/60000)
      if(!(state.health>0)||!(lived>=minutes-1e-9))return refuse('inactive','game.health')
    }
  }
  if(!step.deltaMs){
    g.calendar=step.next
    return step
  }
  // A shelter warning may call out to the UI synchronously. Defer alerts
  // until a save or retry can observe both the effects and their receipt.
  const sound=Object.getOwnPropertyDescriptor(g,'sound')
  if(sound&&(!sound.writable||typeof sound.value!=='function'))return refuse('read_only','game.sound')
  const alerts=[]
  if(sound)g.sound=(...args)=>{alerts.push(args)}
  try{
    const quantum=prior.policy==='exploration'?100:step.deltaMs
    const count=step.deltaMs/quantum
    for(let i=1;i<=count;i++){
      // Settle supplies and timers on the absolute tick, including the last
      // fraction of a minute, before writing the matching calendar record.
      const until=(prior.gameMs+i*quantum)/60000
      g.advance(until-g.clock,'awake',until)
      advanceDrift(g,dt/count)
    }
    g.calendar=step.next
  }finally{
    if(sound)g.sound=sound.value
  }
  for(const args of alerts)g.sound(...args)
  return step
}

export function tickWeather(g,dt){
  if(hasCalendar(g))return calendarWeather(g,dt)
  const control=g.mode==='explore'&&g.climateControl
  if(!g.flight&&(!control||control.rate===1)){
    g.advance(dt*MINUTES_PER_SECOND)
  }else{
    // Flight and accelerated exploration don't drain needs, age supplies or
    // starve a survivor who is scouting with the game clock stopped.
    const rate=control?.rate??0
    g.clock+=dt*MINUTES_PER_SECOND*rate
    evolveClimate(g,dt*Math.max(1,rate))
  }
  advanceDrift(g,dt)
}
function advanceDrift(g,dt){
  // Near-eye particles always move in physical seconds, even in a time
  // lapse. Approach the local cloud datum gradually over uneven terrain.
  const f=climateAt(g),altitude=f.env?.elevation??0
  const motion=g.weatherMotion??={drift:[0,0],altitude}
  advect(motion.drift,f.wind,dt)
  motion.altitude=decay(motion.altitude,altitude,.18,dt)
}

export function lightning(g,storm=climateAt(g).storm){
  if(storm<=.28)return null
  // One brief, soft-edged bolt followed by distant rolling thunder.
  // Key the sequence to simulation seconds so a time lapse never strobes.
  const t=g.time??0,id=Math.floor(t/21),key=g.seedInt+id
  const age=t-id*21-1.52-11.41*roll(key,12)
  if(age<0||age>6.62)return null
  const flash=smooth(0,.053,age)*(1-smooth(.054,.89,age))
  const bearing=TAU*roll(key,41)
  return {id,age,flash:flash*storm,bearing,delay:1.63+roll(key,68)*3.84}
}
export function weatherNow(g){
  const f=climateAt(g)
  if(g.snow>.151&&g.snow>=g.rain)return 'Snow'
  if(g.rain>.151)return f.storm>.427?'Storm':'Rain'
  return f.sky
}
export function sampleAtmosphere(g){
  const f=climateAt(g)
  const celestialState=celestial(g.seedInt,g.clock,g.p?.[1])
  const t=g.time??0,gust=.92+.14*Math.sin(t*1.729)+.094*Math.sin(t*.497)
  const wind=[f.wind[0]*gust,f.wind[1]*gust]
  const rain=g.rain??f.rain,snow=g.snow??f.snow
  const clouds=Math.max(f.clouds,smooth(.048,.476,rain+snow)*.77)
  const elevation=g.weatherMotion?.altitude??f.env?.elevation??0
  const deck=elevation+mix(1590,679,clouds)
  const above=g.flight?smooth(deck+113,deck+540,g.flight.y):0
  return {...celestialState,sky:weatherNow(g),clouds,rain,snow,mist:f.mist,storm:f.storm,
    wind,degrees:f.degrees,elevation,deck,above,bolt:lightning(g,f.storm)}
}
// Percentage points per awake game minute. Transit checks the same
// baseline before boarding. Only dehydration pauses during heat exposure.
export const consumption={food:.0076,water:.0101}
// Menus compare the same worn layers and state of repair as the outdoor
// simulation. Movement and the weather itself are independent of clothing.
export function rainProtection(g){
  const shield=g.equip.body==='coat'?1:issued[g.equip.body]?.rainShield??0
  return shield*garmentFit(g,g.equip.body)
}
export function insulation(g){
  return (issued[g.equip.body]?.insulation??(g.equip.body?4:0))*garmentFit(g,g.equip.body)+
    (issued[g.equip.neck]?.insulation??0)*garmentFit(g,g.equip.neck)+
    (issued[g.equip.head]?.insulation??0)*garmentFit(g,g.equip.head)+
    (issued[g.equip.socks]?.insulation??0)*garmentFit(g,g.equip.socks)+
    (issued[g.equip.base]?.insulation??0)*garmentFit(g,g.equip.base)+
    (issued[g.equip.shirt]?.insulation??0)*garmentFit(g,g.equip.shirt)+
    (issued[g.equip.mid]?.insulation??0)*garmentFit(g,g.equip.mid)+
    (issued[g.equip.armour]?.insulation??0)*garmentFit(g,g.equip.armour)+
    (issued[g.equip.suit]?.insulation??0)*garmentFit(g,g.equip.suit)
}

// A skip may end partway through a weather slice. Read the rates without
// charging for heat until the actual elapsed time is known.
export function exposureRates(g,running=exerting(g),activity,heated){
  // Paid travel runs before relocation. Do not inherit the departure
  // platform's fire, immersion, wind or heat for the entire journey.
  if(activity==='travel')return {warmth:.068,thirst:0}
  if(g.room||(heated??g.atFire))return {warmth:.27,thirst:0}
  const {degrees,wind,sector}=climateAt(g)
  if(g.swimming)return {warmth:degrees<5?-.86:-.51,thirst:0}
  if(closedRide(g))return {warmth:.068,thirst:0}
  const heat=insulation(g)+(running&&!g.driving&&!g.passenger?3:0)
  const cold=clamp((10-degrees-heat)/21)
  const exposed=1-rainProtection(g)
  const chill=exposed*clamp((Math.hypot(...wind)-5)*.094)*cold*.113
  const rain=exposed*(g.rain*.104+g.snow*.056)
  const damp=rain&&streetCover(g,g.p,g.y,sector)?0:rain
  return {warmth:.102-cold*.36-damp-chill,thirst:Math.max(0,degrees-26)*.00038}
}
export function exposure(g,awakeMinutes,running){
  const {warmth,thirst}=exposureRates(g,running)
  if(thirst)g.water=Math.max(0,g.water-thirst*awakeMinutes)
  return warmth
}

