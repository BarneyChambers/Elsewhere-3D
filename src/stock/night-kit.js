import {items,recipeFor} from '../items.js'
import {nightWatch,openWindows} from '../night-watch.js'
import {consumption,horizon} from '../climate.js'
import {recoveryFood,recoveryWater} from '../condition-guide.js'
import {activeRadius,lamps,visibleCamp} from '../camp-light.js'
import {dist2} from '../geo.js'

const lights=Object.keys(lamps).sort((a,b)=>lamps[b].radius-lamps[a].radius)
const dressings=Object.keys(items).filter(id=>items[id].bleed>=items.bandage.bleed)
const meal=it=>it.group==='Provisions'&&!it.risk&&!it.ingredient&&(it.food>0||it.water>0)

function throughDawn(g,dawn,id,count){
  if(!items[id].perish)return count
  const value=g.perishable?.[id]
  if(!Array.isArray(value))return value>dawn?count:0
  const keeps=value.reduce((n,[until,units])=>n+(until>dawn?units:0),0)
  // Recipes and transfers spend the oldest units first.
  return Math.min(keeps,count)
}

function nightLight(g,dawn){
  let best
  for(const b of visibleCamp(g)){
    const radius=activeRadius(b,dawn,g.y)
    if(radius>(best?.radius||0)&&dist2(g.p,b.p)<=radius*radius)best={radius,id:b.type}
  }
  return best
}

// Set aside only ready, safe portions that will still be edible at dawn.
// Use one serving at a time and charge dry rations for the water they cost.
// This is an indoor estimate at rest, without sprinting, sleeping or heat.
function reserveMeals(g,dawn,available){
  const minutes=(dawn-g.clock)*(g.rules?.needs??1)
  const target={food:Math.floor(recoveryFood+minutes*consumption.food)+1,
    water:Math.floor(recoveryWater+minutes*consumption.water)+1}
  let food=g.food,water=g.water
  const packed={},supplies=[]
  for(const id of Object.keys(g.bag).sort()){
    const it=items[id]
    if(!meal(it))continue
    const n=throughDawn(g,dawn,id,available(id))
    if(n)supplies.push({it,n})
  }
  function use(id,n){
    food=Math.min(100,food+n*(items[id].food||0))
    water=Math.min(100,water+n*(items[id].water||0))
  }
  function short(a,b){return Math.max(0,target.food-a)+Math.max(0,target.water-b)}
  while(short(food,water)>0){
    let best,score=short(food,water)
    for(const row of supplies){
      if(!row.n)continue
      const next=short(food+(row.it.food||0),water+(row.it.water||0))
      if(next<score){best=row;score=next}
    }
    if(!best)break
    best.n--
    const id=best.it.id
    packed[id]=(packed[id]||0)+1
    use(id,1)
  }
  const more={}
  if(food<target.food){
    more.beans=Math.ceil((target.food-food)/items.beans.food)
    use('beans',more.beans)
  }
  if(water<target.water)more.water=Math.ceil((target.water-water)/items.water.water)
  return {packed,more,target}
}

// Only consult the survivor, their own targets and the shelter around
// them. Never inspect a container, a spawn point or the rest of a party.
export function nightKit(g,plan){
  const watch=nightWatch(g)
  if(!watch)return
  const dawn=watch.night?watch.end:horizon(watch.seed,watch.evening+1,watch.south,false)
  const goals=[],rows=[]
  const target=(kind,id)=>plan.rows.find(row=>row.id===id&&row.kind===kind)?.n??0
  const planned=id=>target('item',id)>0||target('recipe',id)>0
  const reserved=id=>Math.max(0,(plan.need.get(id)?.wanted||0)-target('item',id))
  const available=id=>Math.max(0,(g.bag[id]||0)-reserved(id))
  function want(kind,id,n=1){
    const prior=target(kind,id)
    if(prior>=n)return false
    goals.push({kind,id,n,prior})
    return true
  }
  function line(id,title,note,state='packed',n=1){rows.push({id,title,note,state,n})}
  function prepare(id,title,note){
    const state=planned(id)?'listed':'needed'
    if(state==='needed')want('recipe',id)
    line(id,title,note,state)
  }

  const home=g.room?.stairs?.id||g.room?.id
  const sealed=!!home&&g.space.blocked.has(home)
  const open=!!home&&g.space.open.has(home)
  const light=nightLight(g,dawn)
  const lamp=lights.find(available)
  if(light)line(light.id,'Light here','Within '+light.radius+' m of a light through dawn.')
  else if(lamp)line(lamp,'Place your light','Set it down on the floor you want to protect.')
  else{
    const make=lights.find(planned)??(available('tape')&&!available('scrap')?'markerLamp':'lantern')
    prepare(make,'Light the room','Place on this floor to stop new arrivals within '+lamps[make].radius+' m.')
  }

  const hint=!home?'Find shelter and close the front door.':open?'Close the front door first.':'Aim at the closed front door.'
  if(sealed)line('board','Entrance sealed','Keep a way out in mind.')
  else if(available('board'))line('board','Seal the entrance',hint)
  else prepare('board','Seal the entrance',hint)

  const holes=home?openWindows(g,home):0
  if(holes){
    const boards=Math.max(0,available('board')-(sealed?0:1))
    const timber=Math.max(0,holes-available('pane')-boards)
    const cost=goals.some(row=>row.kind==='recipe'&&row.id==='board')?recipeFor('board').cost.wood:0
    const need=timber>Math.max(0,available('wood')-cost)
    const state=need?want('item','wood',timber)?'needed':'listed':'packed'
    const material=timber?'wood':available('pane')?'pane':'board'
    line(material,'Broken windows',holes+' on the ground floor. Fit glass or board each with one timber.',state,timber||1)
  }

  const aid=dressings.find(available)
  if(aid)line(aid,'Control bleeding','Keep a dressing within reach.')
  else if(dressings.some(planned))line(dressings.find(planned),'Control bleeding','Keep a dressing within reach.','listed')
  else if(available('cloth')&&available('soap'))prepare('bandage','Control bleeding','Make sterile bandages by hand.')
  else line('bandage','Control bleeding','Pack a dressing for a deep cut.',want('item','bandage')?'needed':'listed')

  const meals=reserveMeals(g,dawn,available)
  for(const [id,n] of Object.entries(meals.more)){
    const total=n+(meals.packed[id]||0)
    const state=want('item',id,total)?'needed':'listed'
    line(id,id==='water'?'Drinking water':'Food reserve','Set aside '+total+' in all. Any safe substitute can help.',state,total)
  }
  const token=goals.length?'night~'+goals.map(({kind,id,n,prior})=>[kind[0],id,prior,n].join('.')).join('~'):''
  return {watch,dawn,rows,goals,meals,token}
}
