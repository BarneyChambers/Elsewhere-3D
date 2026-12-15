import {hash,random,dist2,pad2} from './geo.js'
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
  if(!isPaper(id)||f.storage||(!f.fitting&&!['car','bag','infected','library'].includes(f.kind)))return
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

function unpack(g,id,put){
  const blocked=roomFor(g,{[id]:-1,...put})
  if(blocked){g.message(blocked);return false}
  g.give(id,-1)
  for(const [key,n] of Object.entries(put))g.give(key,n)
  g.sound('pack')
  g.message('Unpacked  ·  '+Object.entries(put).map(([key,n])=>n+' '+items[key].name).join('  ·  '))
  return true
}
export function useFind(g,id){
  if(isPaper(id)){
    g.onPanel('journal',{group:'Finds',paper:id})
    return true
  }
  switch(id){
    case 'camera':g.onPanel('photo');return true
    case 'watch':g.onPanel('alarm');return true
    case 'binoculars':return lookThrough(g)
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
    case 'cassette':{
      const fresh=!(g.lastPlayed>g.clock-120)
      if(fresh){g.mood=Math.min(100,g.mood+13);g.lastPlayed=g.clock}
      g.sound('mixtape')
      g.message(fresh?'Side A  ·  Mood lifted':'Side B  ·  The late show')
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
export function keepPrint(g,jpeg,scene=g){
  if(!g.bag.camera||g.prints.length>=printLimit||!validPrint(jpeg))return false
  const p=g.flight?.p||g.p
  g.prints.push({...stamp(g,p),jpeg,time:scene.date,weather:scene.weather,day:scene.day})
  g.sound('shutter');g.onSave()
  return true
}

export function journalPoint(g,key){
  const i=Number(key.slice(1))
  const e=key==='home'?g.homePin:key[0]==='p'?g.prints[i]:key[0]==='n'?g.finds[i]?.target:null
  return Array.isArray(e?.p)&&e.p.length===2&&e.p.every(Number.isFinite)?e.p.slice():null
}
