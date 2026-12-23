import {salvageWheel,studyHandbook} from './motor-service.js'
import {recording,deckCommand} from './recordings.js'
import {souvenirIds} from './souvenirs.js'
import {hash,random,dist,dist2,lerp,pad2} from './geo.js'
import {factory,fitSetup,setupName,validSetup} from './tuning.js'
import {celestial} from './climate.js'
import {nearbyBed,harvestTime} from './fieldwork.js'
import {noteAnimal} from './observations.js'
import {lookThrough} from './optics.js'
import {roomFor} from './packing.js'
import {items,change} from './items.js'

// Keep these texts independent of fixed addresses. Each reference points to
// a real, as-yet unsearched shelf in this world, or stays a personal note.
const archives={
  letter:[
    ['A parcel for Kit','The morning shift ends at six. I have left your Sunday coat and something to eat where the conductor used to leave his keys. Don’t wait for me.','coat','bread'],
    ['To the night nurse','The boy is sleeping again. His mother sent back the tin with fresh supplies. I put it up high, out of the reach of small hands.','firstbox','soap'],
    ['Before the first frost','You were right about the draught under the back door. I took the blanket and left the last of the red wool, just as we agreed.','scarf','sewing'],
    ['With the last collection','It runs, if you wind it. The little hand still sticks at noon. It was his, and now I think it should be yours.','watch','coins'],
    ['I left a light on','I cannot get the upstairs light to stay on. The spares are just where you put them last summer. Come round before dark.','cell','fuse'],
    ['Return address','I know you have no wish to travel. Take the small bag anyway. This town has shrunk since the bridges closed.','satchel','compass']
  ],
  slides:[
    ['The mechanic’s day off','A small boy in an enormous cap sits at the wheel of a red estate. His father has left a box of spares under the stairs.','toolbox','gloves'],
    ['Airmail','A silver biplane crosses an empty sky. On the mount, a circle in blue ink marks the address of the girl who made the wings.','silk','sewing'],
    ['Ten seconds late','A bicycle race has just left the frame. Someone has scratched a little arrow into the glass, pointing to a torn finish ribbon.','bell','toolroll'],
    ['Showers at midday','Four faces in the glass of a café window, all looking out at the rain. A thermos sits untouched between them.','flask','coffee'],
    ['Contact sheet','Twelve portraits of the same cat, a scratched self-portrait and one long shadow of the tripod. The envelope names the camera shop.','lens','camera'],
    ['Last delivery','A postman on the step, holding a parcel to his ear. His bag turned up six weeks later. He never did.','parcel','postbag']
  ],
  diary:[
    ['Night inventory','Two bottles, a square of soap and the tin with the blue lid. I left the repair kit there too. We can walk the last mile.','service','water'],
    ['Sunday bake','The oven door fell off again. I carried the flour next door to keep it dry. For now we eat what we can pick.','flour','sugar'],
    ['Seven rolls left','Took a photograph of the empty market today. Hid the camera near the window. I will come back when the stalls open again.','camera','postcard'],
    ['Allotment book','The rain came through the roof last night. Moved the last of the packets up onto a high shelf. They may still take.','seed','compost'],
    ['Test signal','Someone whistled three notes over the static this morning. I packed a receiver and the last good cell for the afternoon watch.','radio','cell'],
    ['Table for two','There is a ring on the wood where your cup used to go. I hid the good coffee. This time it is our turn to keep something nice.','coffee','milk']
  ],
  postcard:[
    ['Two swifts','We counted twenty nests before the bell rang. We put the glasses back before the wardens noticed. Meet me at the same place tomorrow.','binoculars','apple'],
    ['A painted sunset','The sea is the wrong colour on this card. I am sending your perfume separately. I hope it gets there first.','perfume','chocolate'],
    ['The late programme','Recorded your favourite song off the wireless, with the weather forecast at the end. The tape is back on the shelf.','cassette','coins'],
    ['Wish you were here','The kettle is still warm and there is a piece of pie for you in the pantry. Mind the broken step.','pie','lemonade'],
    ['Handwritten directions','If you follow the needle home you will pass the old orchard. Pick up your things on the way. The front door sticks.','compass','pear'],
    ['In the margins','I sketched all the windows from memory. If I got one wrong, will you send another photograph? I left a book in return.','book','bouquet']
  ],
  ticket:[
    ['Last train north','A luggage claim is stapled to the back. One rucksack, canvas, buckles sound. Forwarded to the address below.','ruck','ticket'],
    ['Return fare','Two seats, one passenger. The fare for the empty seat has been left for collection in a brown envelope.','coins','watch'],
    ['Onward by road','A mechanic has written an address under the timetable. Pick up my tools here before you bring the car round.','wrench','scrap'],
    ['Third stop','The conductor has written in blunt pencil. Two parcels of food for the long ride. Nobody came to claim them.','sandwich','juice'],
    ['Transfers','A tiny hand-drawn lantern on the back. Supplies for the crossing have been moved to a new address.','matches','wood']
  ]
}
export const isPaper=id=>Object.hasOwn(archives,id)
const stamp=(g,p)=>({p:p.slice(),day:g.day,time:g.date,where:g.room?.name||g.street||g.town})
export function transcribe(g,f,id){
  if(!isPaper(id)||(!f.fitting&&!f.outfit&&!['car','bag','infected','library'].includes(f.kind)))return
  // A note found in its original shipment can yield a lead once. Moving
  // that same note between boots must never mint fresh parcel locations.
  if(f.storage){
    const car=f.vehicle&&g.vehicles[f.vehicle]
    if(!car?.papers?.includes(id))return
    car.papers.splice(car.papers.indexOf(id),1)
    if(!car.papers.length)delete car.papers
  }
  const seen=g.finds
  if(seen.some(n=>n.source===f.id&&n.item===id))return
  const options=archives[id],r=random(hash(f.id+'/memo/'+id,g.seedInt))
  const unused=options.filter(([title])=>!seen.some(n=>n.title===title))
  const [title,text,first,second]=r.pick(unused.length?unused:options)
  const note={...stamp(g,f.p),source:f.id,item:id,title,text}
  const nearby=g.space.nearby(f.p,'containers',182)
    .filter(s=>s.fitting==='shelf'&&s.room!==f.room&&!g.cache[s.id]&&!seen.some(n=>n.target?.id===s.id))
    .sort((a,b)=>dist2(a.p,f.p)-dist2(b.p,f.p)||a.id.localeCompare(b.id))
  const optionsFar=nearby.filter(s=>dist2(s.p,f.p)>28**2)
  const shelf=r.pick((optionsFar.length?optionsFar:nearby).slice(0,12))
  if(shelf){
    const room=g.space.room(shelf.p)
    // The pin is on the street entrance. Contents are claimed from the
    // shelf, never awarded remotely or by previewing the journal.
    note.target={p:(room?.id===shelf.room?room.door:shelf.p).slice(),id:shelf.id,name:shelf.name,
      goods:{[first]:first==='coins'?10:1,[second]:second==='coins'?4:1}}
  }
  seen.push(note)
  if(seen.length>48)seen.splice(Math.max(0,seen.findIndex(n=>!n.target||n.found)),1)
  g.log(title+(shelf?' · '+shelf.name:''))
  g.message('Journal  ·  '+title+(shelf?'  ·  '+shelf.name:'')+'  [J]',6)
}
export function includeParcel(g,f,bag){
  if(f.fitting!=='shelf'||!g.finds.length)return bag
  const note=g.finds.find(n=>!n.found&&n.target?.id===f.id)
  if(!note)return bag
  const result={}
  for(const [id,n] of Object.entries(note.target.goods))if(Object.hasOwn(items,id)&&Number.isSafeInteger(n)&&n>0&&n<=10)result[id]=n
  for(const [id,n] of Object.entries(bag))change(result,id,n)
  return result
}
export function markSearched(g,f){
  if(f.fitting!=='shelf'||!g.finds.length)return
  const note=g.finds.find(n=>!n.found&&n.target?.id===f.id)
  if(note){
    note.found=true
    g.log('Located the parcel · '+note.title)
    g.message('Parcel found  ·  '+note.title,6)
    g.sound('page')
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
  if(!g.exchange(delta))return false
  for(const key of Object.keys(put)){
    if(expires!=null&&items[key].perish)g.perishable[key]=Math.min(expires,g.perishable[key])
  }
  g.checkMission()
  return true
}
function unpack(g,id,put){
  if(!exchangeGoods(g,{[id]:1},put,g.perishable[id]))return false
  g.sound('pack')
  g.message('Unpacked  ·  '+Object.entries(put).map(([key,n])=>n+' '+items[key].name).join('  ·  '),5)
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
      if(g.energy<6){g.message('Rest before winding the handle');return false}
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
export const printLimit=12
export function validPrint(jpeg){
  return typeof jpeg==='string'&&jpeg.length>60&&jpeg.length<=28000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/u.test(jpeg)
}
export function keepPrint(g,jpeg,scene=g,seen=null,onSaved){
  if(!g.bag.camera||g.prints.length>=printLimit||!validPrint(jpeg))return false
  const p=g.flight?.p||g.p
  if(seen)noteAnimal(g,seen,true)
  g.prints.push({...stamp(g,p),jpeg,time:scene.date,weather:scene.weather,day:scene.day,...(seen&&{subject:seen.a.kind})})
  g.sound('shutter')
  // A print belongs to this album immediately. A checkpoint can fail or be
  // superseded independently. Never roll the album back or add a duplicate.
  let write
  try{write=g.onSave()}catch{}
  Promise.resolve(write).then(ok=>onSaved?.(ok===true),()=>onSaved?.(false))
  return true
}

export function journalPoint(g,key){
  const i=Number(key.slice(1))
  const souvenir=key.startsWith('k')&&souvenirIds.has(key.slice(1))?g.keepsakes?.[key.slice(1)]:null
  const e=souvenir??(key==='home'?g.homePin:key[0]==='p'?g.prints[i]:key[0]==='n'?g.finds[i]?.target:null)
  return Array.isArray(e?.p)&&e.p.length===2&&e.p.every(Number.isFinite)?e.p.slice():null
}
