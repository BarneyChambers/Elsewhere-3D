import {advanceVitals,campHeat} from '../metabolism.js'
import {climateAt} from '../climate.js'
import {firstExpiry,firstPortion,stockAt} from '../food/freshness.js'
import {items} from '../items.js'

export const forecastHours=12
export const forecastModes=['here','outside','inside']
export const forecastKeys=['health','warmth','water','food','energy']
const reading=g=>Object.fromEntries(forecastKeys.map(k=>[k,g[k]]))
const possible=g=>g.mode==='survival'&&!g.dead&&g.health>0&&!g.flight&&!g.trainTrip&&!g.benchmark

// No cloned world. Only personal conditions, weather and worn items move
// forward. Forecasts never write saves, fire an alarm or count as play.
export function projection(g,mode){
  const here=mode==='here'
  const fires=here?campHeat(g):0
  const heatedUntil=here&&g.hob?Infinity:fires
  const room=here?g.room:mode==='inside'
  const sector=g.space.get(g.p)
  const outdoors=mode==='outside'
  // Only Here inherits the actual roof, open-sided bay or road cabin.
  // Keep the same local climate in every scenario.
  const ground=sector&&{env:sector.env}
  const space=here?g.space:{sectors:g.space.sectors,get:()=>ground}
  const state={mode:g.mode,seedInt:g.seedInt,p:g.p,y:g.y,space,clock:g.clock,room,
    driving:here&&g.driving,passenger:here&&g.passenger,vehicles:here&&g.vehicles,
    swimming:here&&g.swimming,pilot:here&&g.pilot,helm:here&&g.helm,
    speed:outdoors?2.45:0,rules:g.rules,equip:g.equip,bag:g.bag,
    bleed:g.bleed,pain:g.pain,mood:g.mood,infection:g.infection,illness:g.illness,...reading(g),
    rain:g.rain,snow:g.snow,wet:g.wet,packSnow:g.packSnow,weatherFlow:g.weatherFlow?.slice(),
    wellbeing:{...g.wellbeing},garments:Object.fromEntries(Object.entries(g.garments||{}).map(([k,v])=>[k,{...v}])),
    wardrobe:g.wardrobe,heatedUntil,get atFire(){return this.heatedUntil>this.clock}}
  return {state,fires}
}

// Hold position and pace constant. Match the three-minute slices used
// when skipping time, including shortened final and fatal slices.
export function project(g,minutes=forecastHours*60,mode='here'){
  if(!possible(g)||!forecastModes.includes(mode)||!Number.isFinite(minutes)||minutes<=0||minutes>1440)return
  const {state:s,fires}=projection(g,mode)
  const rows=[],events=[]
  const stop=g.clock+minutes
  const push=()=>{
    const {degrees,sky}=climateAt(s)
    rows.push({at:s.clock,values:reading(s),degrees,sky})
  }
  push()
  let minimum=s.health,failed,damage,low=s.warmth,firstEmpty
  const seen=new Set()
  const trace={
    harm(at,key,hp){
      minimum=Math.min(minimum,hp)
      damage??={at,key}
    },
    empty(at,key){
      if(seen.has(key))return
      seen.add(key)
      if(!firstEmpty||at<firstEmpty.at)firstEmpty={at,key}
      events.push({at,key})
    }
  }
  for(let step=1;s.clock<stop&&s.health>0;step++){
    const start=s.clock
    advanceVitals(s,minutes<=3?minutes:Math.min(3,stop-start),'awake',null,trace)
    minimum=Math.min(minimum,s.health)
    low=Math.min(low,s.warmth)
    if(!s.health)failed={at:s.clock,reason:s.deathCause}
    if(!(step%10)||s.clock>=stop||!s.health)push()
  }
  if(fires&&fires<=s.clock)events.push({at:fires,key:'fire'})
  if(damage){
    const empty=events.find(e=>e.key===damage.key)
    if(empty)empty.harm=true
    else events.push({...damage,harm:true})
  }
  return {mode,rows,damage,minimum,low,failed,firstEmpty,events:events.sort((a,b)=>a.at-b.at),
    heat:fires,now:g.clock,until:stop,last:rows.at(-1)}
}

// Count safe, ready portions only. Each date in a mixed stack stands
// alone. Include salty foods' water cost. Do not rummage through storage.
export function packedFood(g){
  const {bag,dates:expiryDates}=stockAt(g.bag,g.perishable,g.clock)
  const result={food:0,water:0,portions:0,spoiled:bag.spoiled||0,unsafe:0,first:null}
  for(const [id,n] of Object.entries(bag)){
    const i=items[id]
    if(i?.group!=='Provisions'||id==='spoiled')continue
    if(i.risk)result.unsafe+=n
    const dates=expiryDates[id],expiry=firstExpiry(dates)
    if(expiry!=null&&(!result.first||expiry<result.first.at))
      result.first={id,at:expiry,n:firstPortion(dates,n),cook:!!(i.risk||i.ingredient)}
    if(i.risk||i.ingredient||!i.food&&!i.water)continue
    result.food+=(i.food||0)*n
    result.water+=(i.water||0)*n
    result.portions+=n
  }
  return result
}
