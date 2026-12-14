import {clamp,noise,roll,TAU,decay} from './geo.js'

// Elsewhere's normalized temperature already includes its elevation effect.
// Convert it to a game temperature and add a local day/night cycle. The same
// front passes over adjacent sectors with different humidity and snow lines.
export function forecast(seed,clock,p,env={}){
  const front=Math.floor(clock/227)
  const ice=env.biome==='ice'||env.biome==='glacier'
  const mountain=ice||env.biome==='alpine'
  const warm=env.temperature??.53,moisture=env.moisture??.54
  const weather=roll(seed+6484,front)+noise(seed+front,p[0]/62000-front*.4,p[1]/62000)*.071
  const wet=weather<.055+moisture*.34
  const cycle=Math.cos(TAU*(clock/1440-.633))
  const ambient=warm*56-14.5+cycle*(7.4-moisture*4.1)-(wet?1.2:0)-(mountain?2.7:0)
  const degrees=Math.round((ice?Math.min(-3,ambient):ambient)*10)/10
  const sky=wet?(degrees<.4?'Snow':'Rain'):weather<.17+.39*moisture?'Mist':weather<.51+moisture*.34?'Cloudy':'Clear'
  const frozen=ice?1:clamp((-degrees+1.9)/9)*(mountain?.78:.46)
  return {degrees,sky,frozen,ice,arid:moisture<.22}
}
export function climateAt(g){
  const minute=Math.floor(g.clock),sector=g.space?.get(g.p)
  if(g.localWeather?.minute!==minute||g.localWeather?.sector!==sector){
    g.localWeather={...forecast(g.seedInt,minute,g.p||[0,0],sector?.env),minute,sector}
  }
  return g.localWeather
}
export function seedClimate(g){
  const f=climateAt(g)
  g.snow=f.sky==='Snow'?.68:0
  g.rain=f.sky==='Rain'?.4:0
  g.packSnow=Math.max(f.frozen,g.snow*.88)
  g.wet=g.snow||f.ice?.06:f.arid?.08:g.rain?.84:f.sky==='Mist'?.68:f.sky==='Cloudy'?.49:.32
}
export function evolveClimate(g,dt){
  const {sky,arid}=climateAt(g)
  g.rain=decay(g.rain,sky==='Rain'?1:0,.055,dt)
  g.snow=decay(g.snow,sky==='Snow'?1:0,.067,dt)
  const moisture=sky==='Rain'?1:arid||sky==='Snow'?.081:sky==='Clear'?.19:.59
  g.wet=decay(g.wet,moisture,sky==='Rain'?.023:.006,dt)
}
export function exposure(g,minutes){
  const {degrees,frozen}=climateAt(g)
  const thaw=clamp((degrees+.5)*.073)
  g.packSnow=clamp(g.packSnow+minutes*(g.snow*.0058-thaw*.012),frozen,1)
  if(g.atFire||g.room)return .27
  if(g.swimming)return degrees<5?-.86:-.51
  if(g.driving)return .068
  const coat=g.equip.body==='coat'
  const heat=(coat?15:g.equip.body?4:0)+(g.speed>3?3:0)
  const cold=clamp((10-degrees-heat)/21)
  const damp=coat?0:g.rain*.104+g.snow*.056
  if(degrees>26)g.water=Math.max(0,g.water-(degrees-26)*.0038*minutes)
  return .102-cold*.36-damp
}

