import {cashLimit,dispatch,stages,signedRun} from './dispatches.js'
import {yardFor,yardMinutes} from './yard.js'

export const postLimit=4
export const receiptLimit=signedRun+stages-1
export const day=1440
export const stampWindow=180
export const dayAt=minute=>Math.floor(minute/day)+1
export const nextOpening=at=>Math.max(dayAt(at)*day,at+360)
export const calendar=(b,stamp)=>stamp-(b?.offset||0)
export const postTime=g=>Math.floor(g.clock)+(g.postRun?.offset||0)
export const opens=book=>calendar(book,book.count?nextOpening(book.log.at(-1).at):book.opened)
export const currentPost=book=>book.posts.find(p=>p.no===book.letter?.from)
export const serial=g=>g.postRun?.revision??0

// A personal dispatch can finish ahead of an older room clock. Move the
// origin of *this book's* dates once, without changing receipt order,
// paying a second time or making a guest wait days to rejoin an older host.
export function alignPosts(g){
  const b=g.postRun
  if(!b)return
  // Older cards roll out of the retained log on long journeys.
  const last=b.letter?.sent??b.log?.[b.log.length-1]?.at??b.opened
  if(last>postTime(g)&&validPostRun(b,calendar(b,last)))
    g.postRun={...b,offset:last-Math.floor(g.clock)}
}

// Keep the entire last card until the next is signed. A site number is
// never reused, even after an older stop has given up its pennant.
export function lastCard(book,back=0){
  const end=book.log.length-book.count%stages-back*stages
  if(end<stages)return
  const card=book.log.slice(end-stages,end)
  const road=card.filter(line=>line.method==='road').length
  const relief=card.filter(line=>line.method==='relief').length
  return {card,road,relief,index:Math.floor(book.count/stages)-1-back}
}

const whole=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max
const exact=(o,fields)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k))
const name=s=>typeof s==='string'&&!!s.trim()&&Array.from(s).length<=64&&!/[\p{Cc}]/u.test(s)
const pair=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])
function validSite(site,rev){
  return exact(site,['no','name','p','u','y'])&&whole(site.no,rev)&&site.no>0&&name(site.name)&&
    pair(site.p)&&site.p.every(n=>Math.abs(n)<=2**39)&&pair(site.u)&&Math.abs(Math.hypot(...site.u)-1)<1e-5&&
    Number.isFinite(site.y)&&Math.abs(site.y)<=12000
}

function validRow(row,n,from,now){
  if(!row||!whole(row.at,now)||row.at<from||!name(row.place))return false
  const job=dispatch(n)
  if(row.method==='road')return exact(row,['at','place','method','metres','sent'])&&
    whole(row.sent,row.at)&&row.sent>=from&&whole(row.metres,2**41)&&row.metres>=job.metres
  if(row.method==='relief')return exact(row,['at','place','method'])&&row.at>=from+day
  if(row.method==='yard')return exact(row,['at','place','method','load'])&&!!yardFor(n)&&whole(row.load,1)&&
    row.at>=from+yardMinutes(row.load)
  return row.method==='stores'&&exact(row,['at','place','method','load'])&&whole(row.load,job.loads.length-1)
}

// The journal channel and local files have the same bounded schema. Never
// accept a fabricated stop list or arbitrary contents for the pay chest.
export function validPostRun(b,clock){
  const keys=['opened','revision','posts','stamps','log','count','distance','letter']
  if(b?.offset!==undefined){
    if(!whole(b.offset,2**40)||!b.offset)return false
    keys.push('offset')
  }
  const now=Math.floor(clock)+(b?.offset||0)
  if(!Number.isSafeInteger(now)||!exact(b,keys)||
    !whole(b.opened,now)||!whole(b.revision,2**40)||!whole(b.stamps,cashLimit)||
    !whole(b.count,b.revision-1)||b.count>dayAt(now)-dayAt(b.opened)+1||!whole(b.distance)||
    !Array.isArray(b.posts)||b.posts.length<1||b.posts.length>postLimit||
    !b.posts.every(p=>validSite(p,b.revision))||new Set(b.posts.map(p=>p.no)).size!==b.posts.length||
    !Array.isArray(b.log)||b.log.length!==Math.min(receiptLimit,b.count))return false
  let prior=b.opened,walked=0,earned=0
  for(let i=0;i<b.log.length;i++){
    const row=b.log[i]
    if(!validRow(row,b.count-b.log.length+i,prior,now))return false
    prior=nextOpening(row.at)
    if(row.method==='road')walked+=row.metres
    if(row.method==='stores')earned+=2
    if(row.method==='yard')earned++
    if(row.method==='road')earned+=row.at-row.sent<=stampWindow?2:1
  }
  if(walked>b.distance||b.log.length===b.count&&(b.distance!==walked||b.stamps>earned))return false
  return b.letter===null||exact(b.letter,['sent','from'])&&whole(b.letter.sent,now)&&
    b.letter.sent>=prior&&!!currentPost(b)
}
