import {dist2} from '../geo.js'
import {prints} from './prints.js'
import {pages} from './stories.js'
import {spacing} from './sites.js'

const record=(v,keys)=>!!v&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Object.keys(v).every(k=>keys.includes(k))
const count=(n,min=0)=>Number.isSafeInteger(n)&&n>=min
const choice=v=>v==='pack'||v==='leave'
const label=s=>typeof s==='string'&&s.trim().length>0&&s.length<=160&&Array.from(s).length<=80&&!/[\p{Cc}\p{Bidi_Control}]/u.test(s)
const header=['key','kind','name','origin','tin','mask']
const separation=(a,b,min,max)=>dist2(a.p,b.p)>=min*min&&dist2(a.p,b.p)<=max*max

// Every third postmark sends a single reply back to either of the first
// two tins. This is a return trip, never a prize at the current tin.
export function hasReply(book,index){
  const first=index-index%3,all=book.pages
  return index>=0&&index%3!==2&&all.length>=first+3&&!all[first].reply&&!all[first+1].reply
}

export function validBoxes(book,point,mode){
  if(!record(book,['revision','pages','job'])||!count(book.revision,1)||book.revision>0xffffffff||
    !Array.isArray(book.pages)||book.pages.length>pages.length)return false
  const seen=new Set(),origins=[]
  const site=(s,mount)=>record(s,mount?['p','y','kerb']:['p','y'])&&point(s.p)&&
    Number.isFinite(s.y)&&Math.abs(s.y)<=2**30&&(s.kerb===undefined||s.kerb===true)
  let revision=0
  function card(s,active){
    if(!record(s,header.concat(active?['red','blue']:['choice','day','reply']))||
      typeof s.kind!=='string'||!Object.hasOwn(prints,s.kind)||!label(s.name)||
      !count(s.key)||s.key>0xffffffff||seen.has(s.key)||!site(s.origin,false)||
      origins.some(o=>dist2(o,s.origin.p)<spacing**2)||!count(s.mask)||s.mask>3)return false
    seen.add(s.key);origins.push(s.origin.p)
    const mounts=s.kind==='dam'
    const stop=t=>site(t,mounts)&&separation(s.origin,t,9,61)&&Math.abs(s.origin.y-t.y)<=90
    if(!stop(s.tin))return false
    revision+=1+(s.mask===3?2:s.mask?1:0)
    if(active)return stop(s.red)&&stop(s.blue)&&separation(s.red,s.blue,12,122)&&
      separation(s.red,s.tin,12,122)&&separation(s.blue,s.tin,12,122)
    revision+=s.reply?2:1
    return !!s.mask&&(choice(s.choice)||mode==='survival'&&s.choice==='flask')&&
      count(s.day,1)&&(s.reply===undefined||choice(s.reply))
  }
  for(let i=0;i<book.pages.length;i++){
    const s=book.pages[i]
    if(!card(s,false))return false
    if(s.reply&&(i%3===2||book.pages.length<i-i%3+3||i%3===1&&book.pages[i-1].reply))return false
  }
  if(book.job!==undefined&&(book.pages.length===pages.length||!card(book.job,true)))return false
  // Returned slips can account for additional revisions.
  return book.revision>=revision
}

// The bearings lead to a hidden tin. An exact map pin is a benefit of
// reading both signs. Completed tins remain available for a return walk.
export function boxPin(g,key){
  const book=g.trailBoxes,match=/^box\.(\d+)\.(red|blue|tin|origin|[0-8])$/.exec(key)
  if(!book||!match||book.revision!==Number(match[1]))return null
  const k=match[2],job=book.job
  if(k==='tin'&&job?.mask!==3)return null
  const stop=book.pages[Number(k)]?.tin||job?.[k]
  return stop?.p.slice()??null
}
