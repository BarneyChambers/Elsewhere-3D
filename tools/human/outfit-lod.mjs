import {MeshoptSimplifier} from 'meshoptimizer'
import {bodyCount} from '../../src/human/outfit-pack.js'
import {writeFit} from '../../src/human/outfit-fit.js'

// A single large triangle spanning two moving joints cuts through a
// bent knee. Spend the distance budget on hems and flexing panels first.
const panelTargets={
  shirt:[.42,.212,.095],longshirt:[.41,.21,.11],vest:[.48,.245,.14],
  pants:[.54,.32,.178],shorts:[.42,.23,.129],skirt:[.72,.46,.31],
  briefs:[.42,.2,.12],jacket:[.43,.185,.105]
}

export async function levelBuilder(coords){
  await MeshoptSimplifier.ready
  const base=Float32Array.from(coords.flat(),v=>v*.1)
  return ({info,arrays},source)=>{
    if(['mouth','beard','lashes'].includes(info.slot))return
    const [ref,blend,delta,uv,zone,index,mask]=arrays
    // Extra coverage belongs to each cut. Keep the outer leg below
    // the opening intact and use the common mask for a skirt lining.
    if(info.id==='shorts'||info.id==='briefs'){
      const rear=[4262,4402,10893,11020],fold=[]
      const common=new Set(mask)
      for(let i=0;i<bodyCount;i++){
        const y=base[3*i+1],z=base[3*i+2]
        if(y>(z>.065?-.081:-.063)&&y<-.015&&!common.has(i))fold.push(i)
      }
      info.lodMasks=[rear,rear,fold,fold]
    }
    if(info.id==='skirt')info.lodMasks=[[],[],[4402,11020],[]]
    const pos=new Float32Array(info.vertices*3)
    const attrs=Float32Array.from(uv,v=>v/65535)
    const item={...info,ref,blend,delta,uv,zone,index}
    writeFit(pos,0,item,base,{},{},{})
    const hair=info.slot==='hair',eye=info.slot==='eyes',brow=info.slot==='brows'
    // Wisp strips are a portrait-only layer. The drawn cap and authored
    // outer locks still cover the complete hairstyle at a distance.
    const length=source.obj.solidIndices??index.length
    const lock=eye?irisLock(attrs,zone):
      hair&&['afro01','braid01','long01','ponytail01','short01','short02','short03','short04'].includes(info.id)?
        crownLock(pos,zone,base,index,length):null
    if(info.id==='afro01')templeLock(pos,zone,base,lock)
    let current=Uint32Array.from(index.subarray(0,length))
    const ratios=panelTargets[info.id]??(hair?[.44,.13,.042]:eye?[.39,.153,.074]:[.37,.128,.052])
    const levels=[]
    for(const ratio of ratios){
      const count=Math.max(brow?12:24,Math.floor(length*ratio/3))
      const target=Math.min(current.length,count*3)
      const [smaller]=MeshoptSimplifier.simplifyWithAttributes(current,pos,3,attrs,2,
        eye?[.16,.16]:[.045,.045],lock,target,.08,['Prune','PreserveFolds','RegularizeLight'])
      if(!smaller.length||smaller.length>current.length||smaller.length%3)throw Error('Invalid clothing LOD: '+info.id)
      // The simplifier preserves input order. Small signed deltas compress
      // well and all levels address the same barycentric anchors.
      arrays.push(Int16Array.from(smaller,(v,i)=>v-(smaller[i-1]??0)))
      levels.push(smaller.length)
      current=smaller
    }
    info.indexDeltas=levels
  }
}

// Long locks and small braids can consume the entire distant triangle
// budget. Keep regularly spaced samples of the underlying crown. Select
// the inner sheet where the author supplied one, otherwise the surface
// nearest the scalp in each angular sector.
function crownLock(pos,zone,base,index,count){
  const top=base[881*3+1],height=top-base[791*3+1]
  const depth=(base[962*3+2]+base[5320*3+2])*.5
  const lock=new Uint8Array(zone.length),bins=new Map()
  for(let j=0;j<count;j++){
    const i=index[j],h=(top-pos[3*i+1])/height
    if(h<-.06||h>.66)continue
    const x=pos[3*i]/height,z=(pos[3*i+2]-depth)/height
    const angle=Math.atan2(x,z),radius=Math.hypot(x,z)
    const row=Math.round(h*8)
    const n=row<1?6:row===1?12:18
    const sector=Math.round(angle*n/(2*Math.PI))
    const key=row*32+(sector+n)%n
    const bias=(zone[i]>>6)===3?0:1
    const score=bias+Math.abs(h-row/8)+.14*Math.abs(angle-sector*2*Math.PI/n)+.15*Math.abs(radius-.39)
    const prev=bins.get(key)
    if(!prev||prev.score>score)bins.set(key,{score,i})
  }
  for(const {i} of bins.values())lock[i]=1
  return lock
}

// The inner curl shell meets the head along a short arc on each temple.
// Falling back to the nearest outer cards here opens a gap in silhouette.
// Keep both ends of the arc, including duplicate UVs on the same seam.
function templeLock(pos,zone,base,lock){
  const top=base[881*3+1],height=top-base[791*3+1]
  const depth=(base[962*3+2]+base[5320*3+2])*.5
  for(let i=0;i<zone.length;i++){
    if(zone[i]>>6!==1)continue
    const h=(top-pos[3*i+1])/height
    if(h>.185&&h<.425&&Math.abs(pos[3*i])>.021&&pos[3*i+2]-depth>.235*height)lock[i]=1
  }
}

function irisLock(uv,zone){
  const lock=new Uint8Array(zone.length)
  // Retain a central corneal sample in each eye, including the distant
  // level, or a broad triangle can recede through the eyelid rim.
  for(const side of [0,1]){
    let best=Infinity,selected=-1
    for(let i=0;i<zone.length;i++)if(zone[i]===side){
      const u=uv[i*2]-(side?.706:.294),v=uv[i*2+1]-(side?.704:.30)
      if(u*u+v*v<best){best=u*u+v*v;selected=i}
    }
    if(selected<0)throw Error('Expected both eyes')
    lock[selected]=1
  }
  return lock
}
