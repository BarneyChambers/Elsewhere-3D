import {climateAt,forecast} from '../climate.js'
import {clamp} from '../geo.js'
import {streetCover} from '../weather-cover.js'

// A barrel stays behind when the survivor boards a train or crosses a
// climate boundary. Keep only the terrain values used to predict rain.
// Neither a sector reference nor the survivor's weather belongs in a save.
export function coveredBarrel(g,s){
  return !!streetCover({space:g.space},s.p,s.y)
}
export function surveyRain(g,s){
  const sector=g.space?.get(s.p)
  if(!sector)return
  if(coveredBarrel(g,s))return 'covered'
  if(!sector.env)return
  const {env}=climateAt({space:g.space,p:s.p,seedInt:g.seedInt,clock:g.clock})
  // [temperature, moisture, cold biome?] also travels in the shared
  // structures channel. Four decimals resolve less than 0.01 °C.
  const site=[env.temperature??.53,env.moisture??.54].map(v=>Math.round(clamp(v)*1e4)/1e4)
  if(['ice','glacier','alpine'].includes(env.biome))site.push(env.biome)
  return site
}
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
export function validCatchment(v){
  return v==='covered'||Array.isArray(v)&&unit(v[0])&&unit(v[1])&&
    (v.length===2||v.length===3&&['ice','glacier','alpine'].includes(v[2]))
}

// Use the same midpoint for every part of a world minute. A saved game,
// a partial sleep and a different frame rate then collect the same water.
// Cache only that minute, only while the barrel exists.
const samples=new WeakMap()
const rate=.031
const manual=g=>g.mode==='explore'&&g.climateControl?.sky
function rainfall(g,s,minute){
  const [temperature,moisture,biome]=s.catchment||[]
  return forecast(g.seedInt,minute+.5,s.p,{temperature,moisture,biome}).rain
}

export function collectRain(g,s,start){
  if(s.litres>=7||g.clock<=start)return
  // Legacy camps can be outside the stream on first load. Start with the
  // regional front there and survey the exact ground when it returns.
  const unsurveyed=!s.catchment&&g.space?.get(s.p)
  if(unsurveyed){
    const site=surveyRain(g,s)
    if(site)s.catchment=site
  }
  if(s.catchment==='covered')return
  if(manual(g)||unsurveyed&&!s.catchment){
    s.litres=Math.min(7,s.litres+(g.clock-start)*g.rain*rate)
    return
  }
  let row=samples.get(s)
  while(start<g.clock){
    const minute=Math.floor(start),end=Math.min(minute+1,g.clock)
    if(end<=start)break
    if(row?.minute!==minute||row.site!==s.catchment||row.seed!==g.seedInt)
      samples.set(s,row={minute,rain:rainfall(g,s,minute),site:s.catchment,seed:g.seedInt})
    s.litres=Math.min(7,s.litres+(end-start)*row.rain*rate)
    if(s.litres>=7)break
    start=end
  }
}

// A workbench estimate only. No future water is credited to the barrel.
export function nextBottle(g,s){
  if(!s.catchment||s.catchment==='covered'||s.litres>=7)return
  const end=g.clock+720
  let remaining=Math.floor(s.litres)+1-s.litres
  if(manual(g)){
    const wait=remaining/(rate*g.rain)
    return wait<=720?wait:Infinity
  }
  if(s.catchment[2]==='ice'||s.catchment[2]==='glacier')return Infinity
  for(let t=g.clock;t<end;){
    const minute=Math.floor(t),until=Math.min(minute+1,end)
    if(until<=t)break
    const flow=rate*rainfall(g,s,minute)
    if(flow*(until-t)>=remaining)return t-g.clock+remaining/flow
    remaining-=flow*(until-t)
    t=until
  }
  return Infinity
}
