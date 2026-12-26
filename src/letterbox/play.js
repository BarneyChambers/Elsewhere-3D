import {dist2,dot,sub} from '../geo.js'
import {phrase} from '../message-format.js'
import {available,clearStop,currentSheet,outside} from './sites.js'
import {hasReply} from './records.js'
import {setTrail} from './route.js'
import {names,prints,stores} from './prints.js'
import {pages,replies} from './stories.js'

export const keys=['red','blue','tin']
export const found=(mask,index)=>!!(mask&(1<<index))
export const practice=mask=>mask===3?'fitness':'forage'
export const command=(g,step,where)=>[g.trailBoxes?.revision||0,step,where].join('/')
export const height=(stop,k)=>stop.y+(stop.kerb?.115:0)+(k==='red'||k==='blue'?.86:.24)

// The archive uses the same contact test as the world. A slope, another
// floor, water, closed door or vehicle between the player and the stamp
// can invalidate a button that was enabled when the journal opened.
export function contact(g,k){
  const b=g.trailBoxes
  if(!b)return
  const job=b.job
  if(k==='tin'&&!job?.mask)return
  const stop=keys.includes(k)?job?.[k]:/^[0-8]$/.test(k)&&b.pages[Number(k)]?.tin
  if(!stop||dist2(g.p,stop.p)>2.6**2||Math.abs(g.y-stop.y)>.78||!outside(g))return
  const s=g.space
  if(!clearStop(s,stop))return
  const y=height(stop,k)
  if(s.cast(g.p,g.y+(g.crouch?.9:1.26),stop.p,y,.035)>.995)return {stop,y}
}

export function offerBox(g,view,choices){
  const b=g.trailBoxes
  if(!b||!available(g))return
  // Let all ordinary nearby choices keep their priority. In particular,
  // adding a side pick must not take the default away from a lone bicycle.
  if(choices.length&&!choices.some(f=>f.tier<4))return
  const test=k=>{
    const here=contact(g,k)
    if(!here)return
    const {stop,y}=here,p=stop.p,d=Math.sqrt(dist2(g.p,p))
    const axis=[view.axis[0],view.axis[2]],to=sub(p,view.p)
    if(d>.6&&dot(axis,to)<.69*Math.hypot(...axis)*Math.hypot(...to))return
    if(g.space.cast(view.p,view.y,p,y,.018)<.994)return
    const i=keys.indexOf(k)
    const label=i<0?hasReply(b,Number(k))?phrase('box.mail','Collect a reply'):phrase('box.old','Revisit the stamp tin'):
      i===2?phrase('box.open','Open the stamp tin'):phrase('box.sign','Read · {sign}',{sign:names[i]})
    const item={id:'letterbox/'+b.revision+'/'+k,p,y,k}
    choices.push({item,action:'letterbox',label,tier:choices.length?4:3,score:d+10,d})
    return true
  }
  if(b.job)for(const k of keys)if(test(k))return
  for(let i=0;i<b.pages.length;i++)if(test(String(i)))return
}

function receipt(g,b,note){
  g.trailBoxes={...b,revision:(g.trailBoxes?.revision||0)+1}
  if(note)g.log(note)
  g.updateContext()
  g.onSave()
  return true
}
function blocked(g,text){
  g.message(text,5,'letterbox')
  return false
}
function settle(g,b,step){
  const {job}=b,entry=prints[job.kind],index=b.pages.length
  if(step==='pack'&&!g.exchange(stores(job.kind)))return blocked(g,phrase('box.bag','Make room in your pack or leave the supplies for the next walker.'))
  if(step==='flask'&&!g.give('brew'))return blocked(g,phrase('box.noFlask','Make room in your pack for the coffee.'))
  if(step==='leave')g.train(entry.skill,7)
  g.train(practice(job.mask),5)
  const {key,kind,name,origin,tin,mask}=job
  const page={key,kind,name,origin,tin,mask,choice:step,day:g.day}
  const note=phrase('box.award','Stamped {title} at {place}.',{title:pages[index].title,place:name})
  return receipt(g,{pages:[...b.pages,page]},note)
}

// Both a journal action and the server use this path. The packet contains
// a revision, a verb and a local key, never points or requested stock.
export function boxAction(g,order){
  if(!available(g)||g.serverReplica||typeof order!=='string')return false
  const b=g.trailBoxes||{revision:0,pages:[]},index=b.pages.length
  const [version,step,k,...extra]=order.split('/')
  if(extra.length||!k||version!==String(b.revision)||b.revision>=0xffffffff)return false
  const job=b.job
  if(step==='start'&&!job&&index<pages.length){
    const {sheet}=currentSheet(g)
    if(!sheet||String(sheet.key)!==k)return false
    const trail=setTrail(g,sheet)
    if(!trail)return blocked(g,phrase('box.noroute','No three clear walks here. Try another bank or a wider patch of ground.'))
    const note=phrase('box.begin','Picked up a trail slip at {name}.',{name:sheet.name})
    return receipt(g,{...b,job:{...sheet,...trail}},note)
  }
  if(job&&step==='discard'&&k===String(job.key)){
    return receipt(g,{pages:b.pages},phrase('box.removed','Returned the unfinished slip. The next letter is still waiting.'))
  }
  if(step==='flask'){
    if(k!=='tin'||g.mode!=='survival')return false
  }else if(!['read','pack','leave'].includes(step))return false
  if(!contact(g,k))return false
  if(step==='read'){
    const i=keys.indexOf(k)
    if(!job||i<0||i>1||found(job.mask,i))return false
    const mask=job.mask|(1<<i)
    const note=mask===3?phrase('box.cross','Both signs read. The tin is marked in Finds.'):
      phrase('box.first','Read {name}. Follow the bearing or find the second sign.',{name:names[i]})
    return receipt(g,{...b,job:{...job,mask}},note)
  }
  if(k==='tin')return settle(g,b,step)
  const i=Number(k)
  if(!Number.isInteger(i)||!hasReply(b,i))return false
  const gift=replies[Math.floor(i/3)]
  if(step==='pack'&&!g.give(gift.stock))return blocked(g,phrase('box.full','Make room in your pack or leave the parcel.'))
  if(step==='leave')g.train(gift.skill,7)
  const list=b.pages.slice()
  list[i]={...list[i],reply:step}
  return receipt(g,{...b,pages:list},phrase('box.received','A reply was waiting at {place}.',{place:list[i].name}))
}

export function readBox(g,item){
  const k=item.k
  if(item.id!=='letterbox/'+g.trailBoxes?.revision+'/'+k||!contact(g,k))return false
  const i=keys.indexOf(k)
  if(!g.serverReplica&&(i===0||i===1)&&!found(g.trailBoxes.job.mask,i))
    boxAction(g,command(g,'read',k))
  g.onPanel('journal',{group:'Finds',letterbox:k})
  return true
}
