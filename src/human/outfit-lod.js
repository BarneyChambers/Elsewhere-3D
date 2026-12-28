const variants=new WeakMap()
const beardMask={stubble:15,sideburns:1,moustache:2,goatee:6,full:15}

// A fitted batch only needs vertices referenced at this distance. Compact
// anchors once per source/level, then share rig transfers across actors.
export function outfitDetail(source,lod,beard){
  const facial=source.slot==='beard',mask=facial?beardMask[beard]??15:0
  const level=Math.max(0,Math.min(3,lod|0))
  if(facial?!level&&mask===15:!level||!source.lods?.[level])return source
  let cache=variants.get(source)
  if(!cache){cache=new Map();variants.set(source,cache)}
  const key=mask*4+level
  if(cache.has(key))return cache.get(key)
  const index=facial?whiskers(source,level,mask):source.lods[level]
  const remap=new Uint16Array(source.vertices).fill(65535)
  let n=0
  const compact=index.map(v=>{
    if(remap[v]===65535)remap[v]=n++
    return remap[v]
  })
  const item={...source,vertices:n,index:compact}
  for(const [key,d] of [['ref',3],['blend',2],['delta',3],['uv',2],['zone',1]]){
    const src=source[key],dst=new src.constructor(n*d)
    for(let i=0;i<remap.length;i++){
      if(remap[i]===65535)continue
      for(let j=0;j<d;j++)dst[remap[i]*d+j]=src[i*d+j]
    }
    item[key]=dst
  }
  cache.set(key,item)
  return item
}

// Keep entire beard cards. Removing one triangle of a card punches jagged
// holes through the moustache and far more vertices survive than necessary.
function whiskers({index,zone},level,mask){
  const result=[],stride=[1,4,16,32][level]
  for(let k=0;k<index.length;k+=6*stride){
    if(!(mask&(1<<(zone[index[k]]-1))))continue
    for(let j=k;j<k+6;j++)result.push(index[j])
  }
  return Uint16Array.from(result)
}
