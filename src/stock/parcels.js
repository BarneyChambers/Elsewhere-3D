import {dist2,hash,random} from '../geo.js'
import {paperStories} from '../papers.js'
import {homes} from './fixtures.js'
import {surfaceGoods} from './sources.js'

const pack=(a,b)=>({[a]:a==='coins'?10:1,[b]:b==='coins'?4:1})
// A shared shelf only needs the two public item keys. Neither the reader,
// the original paper nor its message are part of a delivery record.
const parcels=new Map(),deliveries=new Map()
for(const [id,stories] of Object.entries(paperStories)){
  for(const [title,,a,b] of stories){
    const goods=Object.freeze(pack(a,b)),code=a+'+'+b
    parcels.set(title,{id,goods,code})
    deliveries.set(code,goods)
  }
}

// A journal records where the sender put the parcel. Only the authored
// supplies for this note can be added to an unopened shelf. Already found
// objects, player deposits and ordinary stock use their own paths.
export function parcelContents(note){
  const original=parcels.get(note?.title),saved=note?.target?.goods
  if(!original||note.item!==original.id||!saved||Object.keys(saved).length!==2)return
  for(const [id,n] of Object.entries(original.goods)){
    if(!Object.hasOwn(saved,id)||saved[id]!==n)return
  }
  return original.goods
}

export function validDelivery(codes){
  return Array.isArray(codes)&&codes.length>0&&codes.length<=deliveries.size&&
    codes.every(c=>deliveries.has(c))&&new Set(codes).size===codes.length
}

// A browser-led room shares public stock by reservation. The other
// computer cannot issue a personal delivery. Keep a separate compartment
// at the reachable shelf, using the same private store as a personal drop.
const compartment=id=>'drop/mail/'+id
const personal=(g,id)=>g.finds?.find(n=>n.personal&&!n.found&&n.target?.id===id)

export function privateParcel(g,f){
  if(f.fitting!=='shelf'||g.serverReplica||g.parcelReaders)return
  const id=compartment(f.id),stored=g.cache[id]
  if(stored?!Object.keys(stored).length:!parcelContents(personal(g,f.id)))return
  return {id,p:f.p,y:f.y,room:f.room,kind:'dropped',name:'Your parcel',atShelf:f.id}
}

export function privateContents(g,f){
  if(!f.atShelf||compartment(f.atShelf)!==f.id)return {}
  return {...parcelContents(personal(g,f.atShelf))}
}

// A dedicated world can keep running after the reader disconnects. A
// legacy pair can also have two different promises at the same shelf.
// Merge distinct packages in that case and honour the first search once.
export function reserveParcel(g,note){
  if(note.found||!parcelContents(note))return
  if(g.coopWorld){
    if(g.parcelOrders)delete g.parcelOrders[note.target.id]
    note.personal=true
    return
  }
  if(!g.parcelOrders)return
  if(g.parcelReaders)delete note.personal
  const id=note.target.id
  if(typeof id!=='string'||!id.trim()||id==='prototype'||Object.hasOwn(Object.prototype,id))return
  if(Object.hasOwn(g.cache,id)){
    note.found=note.shared=true
    return
  }
  const code=parcels.get(note.title).code
  const codes=g.parcelOrders[id]??=[]
  if(!codes.includes(code))codes.push(code)
}

export function deliveriesAt(g,id){
  const codes=g.parcelOrders?.[id]
  if(validDelivery(codes))return codes.map(code=>deliveries.get(code))
  const note=g.finds.find(n=>!n.personal&&!n.found&&n.target?.id===id)
  const goods=parcelContents(note)
  return goods?[goods]:[]
}

function handoff(f){
  if(f.post||f.business==='post_office'||['post-office','sorting','freight'].includes(f.venue)||f.company===5)return 'mail'
  if(Object.hasOwn(homes,f.place)||f.kind==='home'&&!f.business)return 'home'
}
const openShelf=s=>s.fitting==='shelf'&&!s.issue&&!s.reserve&&!s.metro&&!s.storage&&!s.pickup&&
  !s.stall&&s.type!=='stash'&&s.kind!=='infected'

function addresses(g,f){
  const taken=new Set(g.finds.map(n=>n.target?.id))
  const all=[]
  for(const s of g.space.nearby(f.p,'containers',182)){
    if(!openShelf(s)||s.room===f.room||s.id===f.id||s.id===g.mission?.cache||
       Object.hasOwn(g.cache,s.id)||Object.hasOwn(g.cache,compartment(s.id))||taken.has(s.id)||g.parcelOrders?.[s.id])continue
    const distance=dist2(s.p,f.p)
    if(!(distance<=182**2))continue
    all.push({s,distance,delivery:handoff(s),stock:new Set(surfaceGoods(s))})
    taken.add(s.id)
  }
  // Keep the selection stable if two streamed sectors arrive in reverse.
  return all.sort((a,b)=>a.distance-b.distance||a.s.id.localeCompare(b.s.id))
}

// Prefer a shop with both goods. If the area lacks a matching trade,
// a real post desk or household can receive a package for the recipient.
// The information here is public. No search, preview or restock occurs.
function destination(row,sites){
  const [,,a,b]=row
  let best=0,choices=[]
  for(const site of sites){
    const first=site.stock.has(a),second=site.stock.has(b)
    const score=first&&second?5:first?4:second?3:site.delivery==='mail'?2:site.delivery==='home'?1:0
    if(!score||score<best)continue
    if(score>best){best=score;choices=[]}
    choices.push(site)
  }
  return {row,best,choices}
}

export function addressNote(g,f,id){
  const seeded=random(hash(f.id+'/memo/'+id,g.seedInt))
  const stories=paperStories[id]
  // Keep one live address per story. Collect unseen entries first, then
  // revisit a faded address or replace a delivery that has been opened.
  const read=g.finds
  const fresh=stories.filter(([title])=>!read.some(n=>n.title===title))
  const choicesLeft=fresh.length?fresh:stories.filter(([title])=>!read.some(n=>n.title===title&&!n.found&&parcelContents(n)))
  if(!choicesLeft.length){
    const [title,text]=seeded.pick(stories)
    return {title,text}
  }
  const sites=addresses(g,f)
  const options=choicesLeft.map(row=>destination(row,sites))
  const quality=Math.max(...options.map(t=>t.best))
  const {row,choices}=seeded.pick(options.filter(t=>t.best===quality))
  const [title,text,a,b]=row
  if(!choices.length)return {title,text}
  const farther=choices.filter(t=>t.distance>28**2)
  const {s,delivery}=seeded.pick((farther.length?farther:choices).slice(0,12))
  const room=g.space.room(s.p)
  const door=room?.id===s.room?room.door:null
  const name=door&&room.name||s.name
  const via=quality>2?'stock':delivery
  return {title,text,target:{id:s.id,p:(door??s.p).slice(),name,via,goods:pack(a,b)}}
}

// Known parcels and possible shop supplies have different meanings.
// Only inspect addresses this survivor has actually read. A distant
// delivery remains valid when its neighbourhood leaves the loaded map.
export function parcelLeads(g){
  const leads=new Map()
  for(const note of g.finds||[]){
    if(note.found)continue
    const goods=parcelContents(note)
    if(!goods)continue
    const {id:key,p,name}=note.target
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))continue
    const distance=dist2(g.p,p)
    for(const [id,count] of Object.entries(goods)){
      if(leads.has(id)&&leads.get(id).distance<=distance)continue
      leads.set(id,{key,p:p.slice(),name,distance,count,title:note.title})
    }
  }
  return leads
}

export function inJournal(g,id){
  return g.finds.some(n=>n.item===id||Object.hasOwn(parcelContents(n)??{},id))
}
