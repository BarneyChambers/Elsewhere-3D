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

// Resolve an exact copy inside a bounded action. Moving an unworn garment
// from a grid cell must not swap the jacket on the mannequin, even if a
// second spare has the same colour as the first.
export function withDye(g,id,key,move){
  if(key===undefined)return move()
  const f=g.fabrics?.[id]
  if(!f||!g.bag[id]||typeof key!=='string')return false
  if(key===dyeKey(f))return move()
  const count=g.bag[id],original=g.fabrics
  if(!selectDye(g,id,key))return false
  // A counter can checkpoint inside move. Allow it to settle the selected
  // spare first, while leaving ordinary transfers to the usual finally.
  const restore=()=>{
    // These grid operations move precisely one piece. Restore even the
    // order of the old swatches when a storage or reach check fails.
    if(g.bag[id]===count)g.fabrics=original
    else if(g.bag[id]===count-1){
      const lots=dyeLots(f,count)
      const chosen=lots.find(d=>dyeKey(d)===key)
      const filtered=lots.map(d=>d===chosen?{...d,n:d.n-1}:d).filter(d=>d.n)
      g.fabrics={...g.fabrics,[id]:combine(filtered)}
    }
  }
  try{return move(restore)}
  finally{restore()}
}

export function fabricForCell(g,stack,worn){
  const {id,key}=stack,f=g.fabrics?.[id]
  if(!f?.spares)return
  // Stack keys number pocket cells only. One copy may be on the body.
  let skip=Number(key.split(':')[1]??0)+Number(!!worn)
  for(const dye of dyeLots(f,g.bag[id])){
    if(skip<dye.n)return dye
    skip-=dye.n
  }
}
