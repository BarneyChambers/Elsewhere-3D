import {gatheringFor} from './stock/gathering.js'
import {dist2,tileAt} from './geo.js'
import {roomFor} from './packing.js'
import {celestial} from './climate.js'
import {cultivars,packetCrops,packetFor} from './food/garden.js'

// Vegetable packets hold mixed seed. Choose one crop at sowing using the
// existing local weather and solar year. An unloaded bed keeps that choice.
const vegetables={
  ...cultivars,
  carrot:{name:'carrots',extra:1},potato:{name:'potatoes',extra:4},
  onion:{name:'onions',extra:2},tomato:{name:'tomatoes',extra:3}
}
export const seasonalCrop=id=>Object.hasOwn(vegetables,id)
export function nearbyBed(g){
  if(g.driving||g.flight||g.swimming||g.air)return
  let best,range=Infinity
  for(const b of g.structures){
    if(b.type!=='plot'||Math.abs(g.y-b.y)>=1.5)continue
    const d=dist2(b.p,g.p)
    if(d>2.75**2||g.space.cast(g.p,g.y+1.2,b.p,b.y+.35,.025)<=.98)continue
    // Never replace a different crop behind the player when the targeted
    // bed is farther away or has already been sown.
    if(g.prompt?.item===b)return b.pear||b.crop?undefined:b
    if(!b.pear&&!b.crop&&d<range){range=d;best=b}
  }
  return best
}
export function sowingPlan(g,packet='seed'){
  if(packet!=='seed'&&!Object.hasOwn(packetCrops,packet))return {note:'Select a seed packet.'}
  const plot=nearbyBed(g)
  if(!plot)return {note:'Stand beside a bed of growing greens to sow a seasonal crop.'}
  if(g.clock>=harvestTime(plot))return {note:'Harvest the greens first.'}
  const degrees=g.degrees
  if(degrees<=0)return {note:'Too cold to sow. Wait for a thaw.'}
  if(degrees>36)return {note:'Too hot to sow. Come back in the cool of the evening.'}
  if(packet!=='seed'){
    const crop=packetCrops[packet],{name,low,high,extra}=cultivars[crop]
    const range=`${low}–${high} °C`
    if(degrees<low||degrees>high)return {note:`${degrees<low?'Too cold':'Too hot'} for ${name}. Sow at ${range}.`}
    const hours=(plot.growHours??18)+extra
    return {plot,crop,hours,note:`Sow ${name} · ${hours} h · harvest ${plot.greens??3} and save one packet. Restarts the bed.`}
  }
  const {sunrise,sunset}=celestial(g.seedInt,g.clock,plot.p[1])
  const light=(sunset-sunrise)/60
  const crop=degrees<10||light<10.5?'potato':degrees>=20&&light>=12?'tomato':light>=13?'onion':'carrot'
  const hours=(plot.growHours??18)+vegetables[crop].extra
  const note='Sow '+vegetables[crop].name+' instead of greens for one harvest. Restarts the bed · '+hours+' h.'
  return {plot,crop,hours,note}
}
export function sow(g,packet='seed'){
  const {plot,crop,hours,note}=sowingPlan(g,packet)
  if(!plot){g.message(note);return false}
  if(!g.bag[packet]||!g.give(packet,-1))return false
  plot.crop=crop;plot.created=g.clock;plot.ripe=false;plot.watered=false
  g.sound('drop');g.gesture={name:'Farm_PlantSeed',length:1.07}
  g.message('Sowed '+vegetables[crop].name+' · harvest in '+hours+' h')
  return true
}

// Legacy plots and winter pears keep their original cycle. A newly placed
// vegetable bed remembers its survey so it can ripen far outside the stream.
export function surveyPlot(g,plot){
  const field=g.space.get(plot.p)?.fieldwork
  if(field){plot.growHours=field.growHours;plot.greens=field.greens}
}
export function harvestTime(plot){
  const hours=plot.pear?18:(plot.growHours??18)+(vegetables[plot.crop]?.extra??0)
  return plot.created+hours*60
}
function irrigation(g,plot){
  if(plot.watered||plot.pear)return
  return g.structures.find(b=>b.type==='collector'&&b.litres>=1&&Math.abs(b.y-plot.y)<1.5&&
    dist2(b.p,plot.p)<=16&&g.space.cast(plot.p,plot.y+.45,b.p,b.y+.8,.02,b.id)>.98)
}
export function plotPrompt(g,plot){
  const remaining=harvestTime(plot)-g.clock
  const name=plot.pear?'winter pears':vegetables[plot.crop]?.name??'greens'
  if(remaining<=0)return 'Harvest '+(plot.pear?3:plot.greens??3)+' '+name
  const task=g.bag.compost?'Add compost':irrigation(g,plot)?'Water from barrel · 1 L':'Tend '+name
  return task+' · '+Math.ceil(remaining/60)+' h left'
}
export function tendPlot(g,plot){
  if(g.clock>=harvestTime(plot)){
    const packet=Object.hasOwn(cultivars,plot.crop)?packetFor(plot.crop):null
    const crop=plot.pear?{pear:3}:{[plot.crop??'greens']:plot.greens??3,[packet??'seed']:packet?1:2}
    // Keep the whole crop on the plant if the seeds would not fit.
    if(!g.exchange(crop)){g.message('Make room for the harvest');return}
    plot.created=g.clock;plot.ripe=false;plot.watered=false;g.train('forage',4)
    const name=vegetables[plot.crop]?.name??'greens'
    g.message(plot.pear?'Harvested winter pears':'Harvested '+(plot.greens??3)+' '+name+(packet?' and a seed packet':' and 2 seeds'))
    delete plot.crop
    g.sound('take')
    return
  }
  if(g.bag.compost){
    g.give('compost',-1);plot.created-=360;g.message('Added compost');g.sound('drop')
  }else{
    const barrel=irrigation(g,plot)
    if(barrel){
      barrel.litres--;plot.watered=true;plot.created-=180;g.sound('pour')
      g.message('Watered from the barrel · up to 3 h sooner')
    }else g.message(plot.pear?'Add compost to speed growth':
      plot.watered?'Already watered · add compost':'Use compost or a rain barrel within 4 m')
  }
  plot.ripe=g.clock>=harvestTime(plot)
}

// Only true gathering sites regenerate. A cupboard, a player stash or
// a partly emptied plant always retains its saved contents.
const renewal={woodland:{wood:1,herbs:1,worms:1},berry:{berries:2},crops:{greens:2,seed:1}}
export function pickedClean(g,f){
  if(f.storage||f.pickup||!Object.hasOwn(renewal,f.kind)||Object.keys(g.cache[f.id]).length)return
  const hours=g.space.get(f.p)?.fieldwork?.regrowHours??48
  g.harvest.regrowth[f.id]=g.clock+hours*60
  g.message('Picked clean · regrows in '+hours+' h')
}
export function hasRegrown(g,f){
  return !f.storage&&!f.pickup&&Object.hasOwn(renewal,f.kind)&&g.harvest.regrowth[f.id]<=g.clock&&
    !Object.keys(g.cache[f.id]||{}).length
}
export function newGrowth(f){return {...(gatheringFor(f)?.regrowth??renewal[f.kind])}}

// Fruit belongs to a living shrub, separate from the static leaves. Picking
// just the berries removes the clusters even when herbs are left behind.
// Never roll loot or write to a survivor's cache from a render pass.
export function fruiting(g,out){
  for(const f of g.space.nearby(g.p,'containers',17,g.room)){
    if(!f.sprays||f.kind!=='berry')continue
    const table=gatheringFor(f)
    if(!table)continue
    const [crop]=Object.keys(table.stock)
    if(g.cache[f.id]&&!g.cache[f.id][crop]&&!hasRegrown(g,f))continue
    out.push({id:'fruit/'+f.id,type:'fruit',crop,p:f.p,y:f.y-.45,u:[1,0],sprays:f.sprays})
  }
}

// Each successful catch adds one interval to the time the square will be
// fully stocked. Advancing a clock, even across a save, needs no fish ticks.
export function fishingStock(g,field){
  const key=tileAt(field?.centre??g.p),capacity=field?.stock??3,interval=(field?.fishHours??4)*60
  const fullAt=Math.max(g.clock,g.harvest.shoals[key]??0)
  const missing=Math.ceil((fullAt-g.clock)/interval)
  const available=Math.max(0,capacity-missing)
  const next=missing?Math.ceil(fullAt-g.clock-(capacity-available-1)*interval):0
  return {key,capacity,interval,available,next}
}
export function fish(g){
  if(!g.nearWater()){g.message('Find a river, lake or coast');return false}
  const field=g.space.get(g.p)?.fieldwork
  const {key,interval,available,next}=fishingStock(g,field)
  if(!available){g.message('Fished out · move along the bank or wait '+next+' min');return false}
  if(!g.bag.worms){g.message('Find bait by foraging');return false}
  if(roomFor(g,{worms:-1,freshfish:1})){g.message('Backpack full');return false}
  g.give('worms',-1)
  if(!g.advance(12,'fishing'))return false
  const {shoals}=g.harvest
  for(const [k,until] of Object.entries(shoals))if(until<=g.clock)delete shoals[k]
  shoals[key]=(shoals[key]??g.clock)+interval
  // An older stack can spoil during the cast, taking the last slot.
  if(g.give('freshfish'))g.message('Caught a fish · '+fishingStock(g,field).available+' left nearby')
  else{
    g.addDrop(g.p,'dropped',null,{freshfish:1})
    g.message('Caught a fish · Left at your feet')
  }
  g.train('forage',3);g.sound('swim')
  return true
}
