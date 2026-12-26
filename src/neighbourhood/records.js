import {dist2,hash} from '../geo.js'
import {placeKind,homeStory} from '../places.js'
import {editions} from './editions.js'

const titles=Object.keys(editions)
const byPlace=new Map()
for(const id of titles)for(const tag of editions[id].places){
  if(!byPlace.has(tag))byPlace.set(tag,[])
  byPlace.get(tag).push(id)
}
const subjects=new Set(['pastoral','menu','mural','sail','pines','cafe','pub','archive',
  'medical','salon','wheel','thread','bank'])

export const storyAt=(g,room)=>room?g.localStories?.find(s=>s.from.id===room||s.to?.id===room):undefined
export const finished=s=>s.stage>=2&&(!s.to||s.stage===3)
export const destination=s=>s.to&&(s.stage===0||s.stage===2)?s.to:s.from

export function storyPin(g,key){
  const parts=/^c\.([a-z]+)\.(from|to)$/.exec(key)
  const site=parts&&g.localStories?.find(s=>s.id===parts[1])?.[parts[2]]
  return site?.p?.slice()??null
}

// Prefer a distinctive location over the general shop or household theme.
// An exhausted subject can offer one of two street-wide prints. After
// that the gold corner remains an address plate and can still host a clue.
export function nextEdition(g,room){
  const place=placeKind(room),b=room.brief
  const tags=[room.shire&&'village',room.venue,room.business,b.coast&&'coast',
    b.hillside&&'hillside',b.rural&&'rural',place==='home'&&homeStory(room),
    place==='home'&&b.activity,place,'*']
  for(const tag of tags){
    const group=byPlace.get(tag)
    if(!group)continue
    const available=g.localStories?.length?group.filter(id=>!g.localStories.some(s=>s.id===id)):group
    if(!available.length)continue
    const seed=hash(room.id+'/print/'+g.nonce,g.seedInt)
    const id=available[seed%available.length]
    return {id,edition:hash(id,seed)%2}
  }
}

const record=(v,fields)=>v&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Object.keys(v).every(key=>fields.includes(key))
const label=(s,limit)=>typeof s==='string'&&s.trim().length>0&&
  s.length<=limit*2&&Array.from(s).length<=limit&&!/\p{Cc}/u.test(s)

// Stages encode, in order, the first reading, comparison, solution and
// optional return stamp. Clock edits never change this order or the edition.
export function validStories(book,point){
  if(!Array.isArray(book)||book.length>titles.length)return false
  const visited=new Set(),seen=new Set()
  function site(v){
    if(!record(v,['id','p','name','art','year','offset'])||!label(v.id,160)||
      v.id==='prototype'||Object.hasOwn(Object.prototype,v.id)||visited.has(v.id))return false
    visited.add(v.id)
    return point(v.p)&&label(v.name,72)&&subjects.has(v.art)&&
      Number.isSafeInteger(v.year)&&v.year>=1680&&v.year<=2025&&point(v.offset)&&
      v.offset.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1024)
  }
  for(const s of book){
    if(!record(s,['id','edition','from','to','minute','stage','hint'])||!titles.includes(s.id)||
      seen.has(s.id)||![0,1].includes(s.edition)||!site(s.from)||!Number.isSafeInteger(s.minute)||
      s.minute<0||![0,1,2,3].includes(s.stage)||s.hint!==undefined&&(s.hint!==true||!s.stage))return false
    seen.add(s.id)
    if(s.to!==undefined){
      if(!site(s.to))return false
      const distance=dist2(s.from.p,s.to.p)
      if(distance<9**2||distance>112**2)return false
    }else if(s.stage===3)return false
  }
  return true
}
