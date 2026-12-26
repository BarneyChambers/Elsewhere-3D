// A single date keeps the original save and wire format. A mixed stack
// carries [expiry minute, quantity] pairs, strictly oldest first. Splitting,
// merging and cooling always create new values so pending drops, receipts
// and earlier checkpoints cannot change when a player moves a portion.
export const firstExpiry=value=>Array.isArray(value)?value[0][0]:value
export const firstPortion=(value,total)=>Array.isArray(value)?value[0][1]:total

export function validExpiry(value,total,minute=Number.isFinite){
  if(!Array.isArray(value))return minute(value)
  if(!Number.isSafeInteger(total)||value.length<2||value.length>total)return false
  let prior=-Infinity,sum=0
  for(const row of value){
    if(!Array.isArray(row)||row.length!==2)return false
    const [time,n]=row
    if(!minute(time)||time<=prior||!Number.isSafeInteger(n)||n<1||n>total-sum)return false
    sum+=n
    prior=time
  }
  return sum===total
}

function dates(value,total){
  return Array.isArray(value)?value:[[value,total]]
}
const pack=entries=>entries.length>1?entries:entries[0]?.[0]
function ordered(entries){
  const merged=new Map()
  for(const [time,count] of entries)merged.set(time,(merged.get(time)||0)+count)
  return pack([...merged].sort(([a],[b])=>a-b))
}
export function mixExpiry(old,held,added,n){
  if(!held||old==null)return added
  if(!n||added==null||!Array.isArray(old)&&added===old)return old
  return ordered([...dates(old,held),...dates(added,n)])
}

export function splitExpiry(value,total,n){
  if(n>=total)return {taken:value}
  if(n<=0)return {left:value}
  if(!Array.isArray(value))return {taken:value,left:value}
  const take=[],keep=[]
  for(const [time,count] of value){
    const amount=Math.min(n,count)
    if(amount)take.push([time,amount])
    if(amount<count)keep.push([time,count-amount])
    n-=amount
  }
  return {taken:pack(take),left:pack(keep)}
}

export function coolExpiry(value,minutes,minimum=-Infinity){
  if(!Array.isArray(value))return Math.max(minimum,value+minutes)
  return ordered(value.map(([time,n])=>[Math.max(minimum,time+minutes),n]))
}

// Closed crates and packs awaiting their next tick keep the original
// dates. Never mutate the live stock to answer a workbench or journal
// query. Leave newer portions and their exact batch boundaries intact.
export function stockAt(stock,expiry,clock){
  const bag={...stock},dates={...expiry}
  for(const id of Object.keys(dates))spoil(bag,dates,id,clock)
  return {bag,dates}
}

// A shared clock may jump between two commands, before this survivor's
// first active tick. Use a detached view only when something has turned.
export function packAt(g){
  for(const id in g.perishable)if(firstExpiry(g.perishable[id])<=g.clock){
    const {bag,dates}=stockAt(g.bag,g.perishable,g.clock)
    return Object.assign(Object.create(g),{bag,perishable:dates})
  }
  return g
}

export function expiredCount(value,n,clock){
  if(!n||!(firstExpiry(value)<=clock))return 0
  if(!Array.isArray(value))return n
  let lost=0
  for(const [time,count] of value){
    if(time>clock)break
    lost+=count
  }
  return lost
}

// A long sleep may cross several dates. Only the portions that expired
// become compost. A later portion remains in the same inventory slot.
export function spoil(bag,times,id,clock){
  const value=times[id],n=bag[id]
  if(!n){delete times[id];return 0}
  const lost=expiredCount(value,n,clock)
  if(!lost)return 0
  if(lost===n){
    delete times[id]
    delete bag[id]
  }else{
    times[id]=splitExpiry(value,n,lost).left
    bag[id]-=lost
  }
  bag.spoiled=(bag.spoiled||0)+lost
  return lost
}
