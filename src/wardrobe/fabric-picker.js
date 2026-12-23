import {dyeKey,dyeLots} from './fabric-stack.js'
import {esc} from '../icons.js'
import {fabricAt} from '../stock/workwear.js'

const names=[
  ['Black',0x17191d],['Grey',0x85898a],['Silver',0xbdbfbf],['White',0xf6f5ef],['Cream',0xe5d9b5],
  ['Red',0xb33735],['Rust',0xa54e2a],['Maroon',0x592128],['Orange',0xe87b24],['Yellow',0xf4c044],
  ['Brown',0x573b2d],['Tan',0xbd9368],['Olive',0x6b713f],['Green',0x427246],['Forest',0x1f4231],
  ['Teal',0x227577],['Mint',0x8db6a4],['Pale blue',0x94bfd7],['Blue',0x2a6093],['Navy',0x233852],
  ['Purple',0x5e4483],['Violet',0x9674af],['Pink',0xe497af],['Plum',0x82385b]
]
function distance(a,b){
  const delta=bits=>((a>>bits&255)-(b>>bits&255))**2
  return delta(16)+delta(8)+delta(0)
}
export function dyeName({color,pattern}){
  const [name]=names.reduce((best,next)=>distance(color,next[1])<distance(color,best[1])?next:best)
  return name+' · '+pattern
}
export function picker(g,id,preview=false,source,chosen){
  const f=source?fabricAt(g,source,id):g.fabrics?.[id]
  if(!f?.spares)return ''
  const lots=dyeLots(f,source?g.cache[source.id]?.[id]:g.bag[id])
  const lines=lots.map((d,i)=>{
    const key=dyeKey(d),text=dyeName(d),count=d.n>1?' × '+d.n:''
    const active=chosen?key===dyeKey(chosen):!i
    const action=preview?'data-show-dye="'+key+'"':'data-inv="shade:'+id+':'+key+'"'
    return `<button type="button" ${action} aria-pressed="${active}" aria-label="${esc((preview?'Preview ':'Choose ')+text+count+', fabric '+(i+1))}" title="${text} #${key.slice(0,6)}">
      <i style="background:#${key.slice(0,6)}"></i>${text}${count}</button>`
  }).join('')
  return `<div class="fabricChoices" role="group" aria-label="${preview?'Preview fabrics':'Choose a fabric'}">
    <small>${preview?'Preview only':'Selected for wear, drop and storage'}</small>
    <div>${lines}</div></div>`
}
