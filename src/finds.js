import {firstExpiry} from './food/freshness.js'
import {validPhotoFrame,printLimit,validPrint} from './photo-stamp.js'
import {salvageWheel,studyHandbook} from './motor-service.js'
import {recording,deckCommand} from './recordings.js'
import {addressNote,parcelContents,reserveParcel,deliveriesAt} from './stock/parcels.js'
import {paperStories} from './papers.js'
import {souvenirIds} from './souvenirs.js'
import {storyPin} from './neighbourhood/records.js'
import {boxPin} from './letterbox/records.js'
import {hash,dist,lerp,pad2} from './geo.js'
import {factory,fitSetup,setupName,validSetup} from './tuning.js'
import {celestial} from './climate.js'
import {nearbyBed,harvestTime} from './fieldwork.js'
import {noteAnimal} from './observations.js'
import {noteOccupation} from './infected-notes.js'
import {lookThrough} from './optics.js'
import {roomFor} from './packing.js'
import {items,change} from './items.js'

export const isPaper=id=>Object.hasOwn(paperStories,id)
const stamp=(g,p)=>({p:p.slice(),day:g.day,time:g.date,where:g.room?.name||g.street||g.town})
export function transcribe(g,f,id){
  if(!isPaper(id)||(!f.atShelf&&!f.stall&&!f.fitting&&!f.outfit&&!['car','bag','infected','library'].includes(f.kind)))return
  // Boots and yard exchanges can take deposits. Each original paper
  // can yield one lead, regardless of how often the item changes hands.
  if(f.storage||f.stall){
    const car=f.vehicle&&g.vehicles[f.vehicle]
    const originals=f.stall?g.exchangePapers?.[f.id]:car?.papers
    if(!originals?.includes(id))return
    originals.splice(originals.indexOf(id),1)
    if(!originals.length){
      if(f.stall)delete g.exchangePapers[f.id]
      else delete car.papers
    }
  }
  const seen=g.finds
  if(seen.some(n=>n.source===f.id&&n.item===id))return
  const note={...stamp(g,f.p),source:f.id,item:id,...addressNote(g,f,id)}
  const {title,target:shelf}=note
  const previous=seen.findIndex(n=>n.item===id&&n.title===title)
  if(previous!==-1){
    const old=seen[previous]
    if(!shelf||!old.found&&parcelContents(old)){
      g.message('Already in journal  ·  '+title+'  [J]',5)
      return
    }
    // A second copy can restore a faded address or begin a new delivery
    // after the last one was opened. Keep older outstanding leads intact.
    if(old.found)g.stats.archivedParcels=(g.stats.archivedParcels??0)+1
    seen.splice(previous,1)
  }
  seen.push(note)
  reserveParcel(g,note)
  g.log(title+(shelf?' · '+shelf.name:''))
  g.message('Journal  ·  '+title+(shelf?'  ·  '+shelf.name:'')+'  [J]',6)
}
export function includeParcel(g,f,bag){
  if(f.fitting!=='shelf'||Object.hasOwn(g.cache,f.id))return bag
  const packages=deliveriesAt(g,f.id)
  if(!packages.length)return bag
  const result={}
  for(const contents of [...packages,bag])for(const [id,n] of Object.entries(contents))change(result,id,n)
  return result
}
export function markSearched(g,f){
  if(!f.atShelf&&f.fitting!=='shelf')return
  const order=g.parcelOrders?.[f.id]
  if(order)delete g.parcelOrders[f.id]
  const readers=order&&g.parcelReaders?g.parcelReaders.values():[g]
  for(const reader of readers){
    for(const note of reader.finds){
      if(note.found||!!note.personal!==!!f.atShelf||note.target?.id!==(f.atShelf||f.id)||!parcelContents(note))continue
      note.found=true
      if(g!==reader){
        note.shared=true
        reader.log('Parcel opened by the group · '+note.title)
      }else{
        g.log('Located the parcel · '+note.title)
        g.message('Parcel found  ·  '+note.title,6)
        g.sound('page')
      }
    }
  }
}
export function setHome(g){
  if(!g.bag.compass||g.flight||g.driving||g.board||g.swimming||g.air){g.message('Set your home on foot');return false}
  g.homePin=stamp(g,g.p)
  g.log('Marked home · '+g.homePin.where)
  g.message('Home saved in your journal  [J]')
  g.sound('page')
  return true
}
export const clockText=m=>pad2(Math.floor(m/60)%24)+':'+pad2(Math.floor(m)%60)
export function nextRing(g){
  if(!g.bag.watch||!Number.isInteger(g.alarm)||g.alarm<0||g.alarm>=1440)return Infinity
  return g.clock+((g.alarm-g.clock%1440+1440)%1440||1440)
}
export function alarmSetting(g,v){
  if(!g.bag.watch||!Number.isInteger(v)||v< -1||v>=1440)return false
  g.alarm=v
  g.message(v===-1?'Alarm switched off':'Alarm set for '+clockText(v))
  g.sound('clock')
  return true
}

// No menu re-rolls. A delivery advances only after every item fits.
const parcels=[
  {soap:1,sewing:1,scarf:1},{firstbox:1,wrap:1,salve:1},{postcard:1,watch:1,coins:3},
  {coffee:2,chocolate:2,sugar:1},{binoculars:1,ticket:1},{seed:6,herbs:1,compost:1},
  {cell:2,wire:1,fuse:1},{letter:1,boots:1},{silk:1,thread:2,cloth:2}
]
function exchangeGoods(g,take,put,expires){
  const delta={...put}
  for(const [id,n] of Object.entries(take)){
    if(!(g.bag[id]>=n)){g.message('Need '+n+' '+items[id].name);return false}
    delta[id]=(delta[id]||0)-n
  }
  const blocked=roomFor(g,delta)
  if(blocked){g.message(blocked);return false}
  const dates={}
  for(const key of Object.keys(put)){
    if(expires!=null&&items[key].perish)dates[key]=Math.min(firstExpiry(expires),g.clock+items[key].perish)
  }
  if(!g.exchange(delta,g.clock,dates))return false
  g.checkMission()
  return true
}
function unpack(g,id,put,label='Unpacked'){
  if(!exchangeGoods(g,{[id]:1},put,g.perishable[id]))return false
  g.sound('pack')
  g.message(label+'  ·  '+Object.entries(put).map(([key,n])=>n+' '+items[key].name).join('  ·  '),5)
  return true
}
// A sealed setup belongs to the car. Reusing the journal swaps the two
// profiles so neither a custom ride nor the factory settings are lost.
function serviceLog(g){
  const car=g.vehicles[g.driving]
  if(!car||g.board||car.rolling||Math.hypot(car.v,car.lateral||0)>.35){
    g.message('Stop the car to use the service log');return false
  }
  const saved=car.redline
  car.redline=(car.setup||factory).slice()
  if(validSetup(saved))fitSetup(car,saved)
  car.modified=true
  const text='Redline  ·  '+(saved?'Fitted ':'Saved ')+setupName(car)+' setup'
  g.log(text);g.message(text);g.sound('page')
  return true
}
function pearPlot(g){
  const plot=nearbyBed(g)
  if(!plot){g.message('Stand beside a bed of growing greens');return false}
  if(g.clock>=harvestTime(plot)){g.message('Harvest your greens first');return false}
  if(!g.give('winterpear',-1))return false
  plot.pear=true;plot.name='Winter pear plot';plot.created=g.clock
  g.sound('drop');g.message('Winter pears planted · first harvest in 18 hours')
  return true
}
function surveyRoute(g){
  if(!g.marker){g.message('Mark a destination on the map first');return false}
  const path=g.route?.length?g.route:[g.marker]
  let p=g.p,y=g.space.height(p),up=0,down=0,length=0
  // Never query beyond the streamed world or walk an entire intercity leg.
  survey:for(let i=g.navigator?.path===path?Math.max(0,g.navigator.index):0;i<path.length;i++){
    const q=path[i],span=dist(p,q),steps=Math.ceil(span/4)
    for(let j=1;j<=steps;j++){
      const at=lerp(p,q,j/steps)
      if(length>=512||!g.space.get(at))break survey
      const h=g.space.height(at)
      up+=Math.max(0,h-y);down+=Math.max(0,y-h)
      y=h;length+=span/steps
    }
    p=q
  }
  if(length<1){g.message('Choose a route over nearby ground');return false}
  const text='Next '+Math.round(length)+' m  ·  climb '+Math.round(up)+' m  ·  descend '+Math.round(down)+' m'
  g.log(text);g.message(text,6);g.sound('page')
  return true
}
export function useFind(g,id){
  if(items[id].salvage)return unpack(g,id,items[id].salvage,'Recovered')
  if(id==='jack')return salvageWheel(g)
  if(id==='handbook')return studyHandbook(g)
  if(items[id].vehiclePart)return g.serviceVehicle(id)
  if(recording(id))return deckCommand(g,id)
  if(isPaper(id)){
    g.onPanel('journal',{group:'Finds',paper:id})
    return true
  }
  switch(id){
    case 'redline':return serviceLog(g)
    case 'winterpear':return pearPlot(g)
    case 'ridgeline':return surveyRoute(g)
    case 'departure':{
      const {sunset}=celestial(g.seedInt,g.clock,g.p[1])
      g.message('Local sunset  ·  '+clockText(sunset));g.sound('clock')
      return true
    }
    case 'roadbook':g.onPanel('journal',{group:'Shops',roadbook:true});return true
    case 'toolbox':return unpack(g,id,{service:1,parts:2,scrap:1})
    case 'silk':return unpack(g,id,{cloth:3,thread:2})
    case 'bell':{
      if(g.rang>g.time-1.4){g.message('The bell is still ringing');return false}
      g.rang=g.time
      g.horde.hear(g.p.slice(),61,5,true)
      g.sound('cycleBell');g.message('Bell ringing  ·  Infected can hear you')
      return true
    }
    case 'toolroll':return unpack(g,id,{wrench:1,tape:1,wire:2})
    case 'flask':{
      if(g.atFire)return g.craft('brew')
      if(!exchangeGoods(g,{coffee:1,water:1},{brew:1}))return false
      g.train('cook',1);g.sound('pour');g.message('One cup of camp coffee')
      return true
    }
    case 'shortbread':return unpack(g,id,{crackers:3,chocolate:1})
    case 'lens':{
      if(!g.bag.camera){g.message('Find a rangefinder camera to fit this lens');return false}
      g.onPanel('photo',{telephoto:true});return true
    }
    case 'parcel':{
      const draw=g.stats.parcels||0
      const index=(hash('mail/run',g.seedInt)+draw)%parcels.length
      if(!unpack(g,id,parcels[index]))return false
      g.stats.parcels=draw+1
      for(const key of Object.keys(parcels[index])){
        if(isPaper(key))transcribe(g,{id:'parcel/'+draw,kind:'bag',p:g.p,room:g.room?.id},key)
      }
      return true
    }
    case 'citrus':return unpack(g,id,{orange:5})
    case 'valve':{
      if(!exchangeGoods(g,{valve:1,parts:1,wire:1},{radio:1}))return false
      g.train('craft',3);g.sound('radio');g.message('Radio restored  ·  Check the broadcast')
      return true
    }
    case 'dynamo':{
      if(g.charge>=99){g.message('Torch already charged');return false}
      if(g.energy<6){g.message('Need 6 energy to wind the handle · Walk to recover');return false}
      if(g.wound>g.time-1.5){g.message('Handle still turning');return false}
      g.wound=g.time;g.energy-=5;g.charge=Math.min(100,g.charge+35)
      g.horde.hear(g.p.slice(),14,2)
      g.sound('winder');g.message('Torch at '+Math.round(g.charge)+'%  ·  −5 energy')
      return true
    }
    case 'camera':g.onPanel('photo');return true
    case 'watch':g.onPanel('alarm');return true
    case 'keeper':case 'binoculars':return lookThrough(g)
    case 'coins':g.onPanel('exchange');return true
    case 'wrench':return g.serviceVehicle(id)
    case 'firstbox':return unpack(g,id,{bandage:2,tablets:1})
    case 'sewing':return unpack(g,id,{thread:3})
    case 'compass':return setHome(g)
    case 'perfume':case 'bouquet':{
      if(g.mood>=100){g.message('Already in good spirits');return false}
      const before=g.mood
      g.mood=Math.min(100,g.mood+(id==='perfume'?28:18))
      g.give(id,-1);g.sound('wear')
      g.message(items[id].name+'  ·  +'+Math.ceil(g.mood-before)+' mood')
      return true
    }
    case 'pier':case 'cassette':{
      if(g.deck)g.deck.playing=false
      const fresh=!(g.lastPlayed>g.clock-120)
      const concert=id==='pier'
      if(fresh){
        g.mood=Math.min(100,g.mood+(concert?25:13));g.lastPlayed=g.clock
        if(concert)g.energy=Math.min(100,g.energy+15)
      }
      g.sound('mixtape',null,1,undefined,{item:id})
      g.message(concert?items[id].name+(fresh?' · Mood and energy lifted':' · Encore'):
        fresh?'Side A  ·  Mood lifted':'Side B  ·  The late show')
      return true
    }
  }
  return false
}

// A small roll travels with the survivor. Only store camera thumbnails,
// independently of the full quality download in photo mode.
export {printLimit,validPrint}
export function keepPrint(g,jpeg,scene=g,seen=null,onSaved,frame){
  if(!g.bag.camera||g.prints.length>=printLimit||!validPrint(jpeg)||frame!==undefined&&!validPhotoFrame(frame))return false
  const p=g.flight?.p||g.p
  if(seen?.job){
    if(!noteOccupation(g,seen,true))return false
  }else if(seen)noteAnimal(g,seen,true)
  g.prints.push({...stamp(g,p),jpeg,time:scene.date,weather:scene.weather,day:scene.day,
    ...(frame&&{frame:{...frame}}),...(seen&&{subject:seen.job??seen.a.kind})})
  g.sound('shutter')
  // A print belongs to this album immediately. A checkpoint can fail or be
  // superseded independently. Never roll the album back or add a duplicate.
  let write
  try{write=g.onSave()}catch{}
  Promise.resolve(write).then(ok=>onSaved?.(ok===true),()=>onSaved?.(false))
  return true
}

export function journalPoint(g,key){
  if(key.startsWith('c.'))return storyPin(g,key)
  if(key.startsWith('box.'))return boxPin(g,key)
  const i=Number(key.slice(1))
  const souvenir=key.startsWith('k')&&souvenirIds.has(key.slice(1))?g.keepsakes?.[key.slice(1)]:null
  const note=key[0]==='n'?g.finds[i]:null
  const e=souvenir??(key==='home'?g.homePin:key[0]==='p'?g.prints[i]:parcelContents(note)?note.target:null)
  return Array.isArray(e?.p)&&e.p.length===2&&e.p.every(Number.isFinite)?e.p.slice():null
}
