import {patterns} from './catalogue.js'

// A bag entry owns the quantity. Its active dye is always first and has
// an implicit count, so single-dye stacks keep their original save shape.
// Only different dyes need extra records. Nothing here changes inventory.
const record=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const swatch=v=>record(v)&&Number.isInteger(v.color)&&v.color>=0&&v.color<=0xffffff&&patterns.includes(v.pattern)
export const dyeKey=({color,pattern})=>color.toString(16).padStart(6,'0')+'-'+pattern
export const firstDye=f=>f&&{color:f.color,pattern:f.pattern}
export function validDyes(f,count){
  if(!Number.isSafeInteger(count)||count<=0||!swatch(f))return false
  const keys=Object.keys(f).length
  if(!Object.hasOwn(f,'spares'))return keys===2
  if(keys!==3||!Array.isArray(f.spares)||!f.spares.length||f.spares.length>=count)return false
  const seen=new Set([dyeKey(f)])
  for(const d of f.spares){
    if(!swatch(d)||Object.keys(d).length!==3||seen.has(dyeKey(d))||
      !Number.isSafeInteger(d.n)||d.n<1||d.n>=count)return false
    count-=d.n
    seen.add(dyeKey(d))
  }
  return true
}

export function dyeLots(f,count){
  if(!f||!count)return []
  const rest=f.spares??[]
  return [{...firstDye(f),n:count-rest.reduce((sum,d)=>sum+d.n,0)},...rest]
}
function combine(lots){
  if(!lots.length)return
  const result=firstDye(lots[0])
  if(lots.length>1)result.spares=lots.slice(1)
  return result
}

export function joinDyes(a,total,b,count){
  if(!total)return b
  if(!count)return a
  const dyes=new Map()
  for(const d of [...dyeLots(a,total),...dyeLots(b,count)]){
    const key=dyeKey(d)
    if(dyes.has(key))dyes.get(key).n+=d.n
    else dyes.set(key,{...d})
  }
  return combine([...dyes.values()])
}

// Share no mutable arrays with a previous save, a reservation still in
// flight or the last copy of a stack rendered on the action bar.
export function splitDyes(f,total,count){
  if(!f||!count)return {left:f}
  if(total===count)return {taken:f}
  if(!f.spares)return {taken:f,left:f}
  const taken=[],left=[]
  for(const d of dyeLots(f,total)){
    const n=Math.min(count,d.n)
    if(n)taken.push({...d,n})
    if(n<d.n)left.push({...d,n:d.n-n})
    count-=n
  }
  return {taken:combine(taken),left:combine(left)}
}

export function selectDye(g,id,key){
  const f=g.fabrics?.[id],count=g.bag[id]
  if(!f?.spares||!count||typeof key!=='string')return false
  const lots=dyeLots(f,count)
  const i=lots.findIndex(d=>dyeKey(d)===key)
  if(i<1)return false
  lots.unshift(lots.splice(i,1)[0])
  g.fabrics={...g.fabrics,[id]:combine(lots)}
  return true
}
