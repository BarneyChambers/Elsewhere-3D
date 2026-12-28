// HM08 geometry and authored offsets. The skeleton, fitted garments and face
// all use original OBJ vertex IDs. UV seam duplicates only exist at upload.
import {foldGuard} from './folds.js'
import {modifiers} from '../../Elsewhere/characters/modifiers.js'
export {createSurface,surfacePositions,surfaceNormals} from './core-surface.js'

function check(ok){
  if(!ok)throw Error('Invalid or incompatible HM08 asset')
}
const positive=n=>Number.isInteger(n)&&n>0

function decodePart(input,adult,baseSize){
  const view=ArrayBuffer.isView(input)?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):new Uint8Array(input)
  check(view.byteLength>=12&&view.byteLength<=64*1024*1024&&view.byteLength%2===0)
  const head=new DataView(view.buffer,view.byteOffset,view.byteLength)
  check(head.getUint32(0)===0x484d3038&&head.getUint32(4,true)===1)
  const length=head.getUint32(8,true)
  check(length>0&&length<=1024*1024&&length+12<=view.byteLength)
  const meta=JSON.parse(new TextDecoder().decode(view.subarray(12,length+12)))
  check(meta.adult===adult&&/^[a-f0-9]{40}$/.test(meta.revision)&&Array.isArray(meta.counts)&&meta.counts.length<=4096)
  // The copy owns the decompressed columns. Reusing the input to enable the
  // optional pack must never decode already-expanded vertex indices twice.
  const bytes=view.slice(12+Math.ceil(length/4)*4)
  let offset=0
  function take(Type,count){
    const size=count*Type.BYTES_PER_ELEMENT
    check(Number.isSafeInteger(count)&&count>=0&&offset+size<=bytes.byteLength)
    const values=new Type(bytes.buffer,offset,count)
    offset+=size
    return values
  }
  const result={meta}
  if(!adult){
    const [vertices,corners,...levels]=meta.shape
    check(positive(vertices)&&vertices<=32767&&positive(corners)&&corners<=65535&&levels.length>=1&&levels.length<=8)
    baseSize=vertices
    result.base=take(Float32Array,vertices*3)
    result.uv=take(Float32Array,corners*2)
    result.vertex=take(Uint16Array,corners)
    result.lods=levels.map(n=>{
      check(positive(n)&&n%3===0)
      const index=take(Uint16Array,n)
      check(index.every(i=>i<corners))
      return index
    })
    result.index=result.lods[0]
    check(result.vertex.every(i=>i<vertices)&&result.base.every(Number.isFinite)&&result.uv.every(Number.isFinite))
    result.masks=new Uint8Array(vertices)
    result.contacts=(meta.contacts??[]).map(([name,count],k)=>{
      check(k<8&&positive(count))
      const rows=take(Int16Array,count*6),ids=new Set(),bit=1<<k
      for(let j=0;j<rows.length;j+=6){
        const a=rows[j],b=rows[j+1]
        check(a>=0&&b>=0&&a<vertices&&b<vertices&&a!==b&&rows[j+5]>=0)
        ids.add(a)
        ids.add(b)
        result.masks[a]|=bit
        result.masks[b]|=bit
      }
      return {name,rows,ids:Uint16Array.from(ids),bit}
    })
  }
  result.targets=meta.counts.map(n=>{
    check(n<=baseSize)
    const ids=take(Int16Array,n),x=take(Int16Array,n),y=take(Int16Array,n),z=take(Int16Array,n)
    let last=0
    for(let i=0;i<n;i++){
      const gap=ids[i]
      last+=gap
      if(last>=baseSize||gap<0||(!gap&&i))throw Error('Invalid HM08 displacement index')
      ids[i]=last
      if(i){
        x[i]+=x[i-1]
        y[i]+=y[i-1]
        z[i]+=z[i-1]
      }
    }
    return {ids,x,y,z}
  })
  check(offset===bytes.length)
  return result
}

export function decodeCore(bytes,adultBytes=null){
  const core=linkPart(decodePart(bytes,false))
  return adultBytes==null?core:extendCore(core,adultBytes)
}

// The supplement owns only its displacement columns. A separate descriptor
// and slot list keeps previously issued public banks unchanged and lets the
// application release the supplement without decoding the base a second time.
export function extendCore(core,bytes){
  check(core?.adult===false)
  return linkPart(decodePart(bytes,true,core.base.length/3),core)
}

function linkPart(part,core){
  const {base,vertex,uv,index,lods,contacts,masks}=core??part
  const {meta,targets:bank}=part
  check(!core||meta.revision===core.revision)
  const active=modifiers.filter(m=>!m.adult||meta.adult)
  const descriptors=new Map(active.map(m=>[m.id,m]))
  const detail=core?.detail.slice()??[],macro=core?.macro.slice()??[],expressive=core?.expressive.slice()??[]
  const expressions=new Set(core?.expressions),profiles=new Set(core?.profiles)
  const start=core?.targets.length??0,targets=core?core.targets.concat(bank):bank
  const resolve=n=>{
    check(Number.isInteger(n)&&n>=0&&n<bank.length)
    return n+start
  }
  for(const [slot,id,sign] of [...meta.detail,...meta.fit]){
    check(descriptors.has(id)&&!!descriptors.get(id).adult===meta.adult&&(sign===-1||sign===1))
    detail.push({slot:resolve(slot),id,sign})
  }
  for(const [slot,...parts] of meta.macro){
    check(parts.length>=3&&parts.length<=6)
    macro.push({slot:resolve(slot),parts})
  }
  for(const [slot,id,profile] of meta.expression){
    check(descriptors.has(profile)&&typeof id==='string')
    expressions.add(id)
    profiles.add(profile)
    expressive.push({target:targets[resolve(slot)],id,profile})
  }
  const covered=new Set(detail.map(d=>d.id))
  check(active.every(m=>m.category==='macro'||covered.has(m.id)))
  return {base,vertex,uv,index,lods,revision:meta.revision,adult:meta.adult,modifiers:active,
    expressions:[...expressions],profiles:[...profiles],expressive,targets,detail,macro,contacts,masks}
}

// Project opposite points apart along their rest contact axis. Move both
// by half the penetration. Only static anatomy is corrected here, keeping
// expressions, animation and absolute slider endpoints independent.
function preserveSeparation(points,rows){
  for(let pass=0;pass<3;pass++){
    let moved=false
    for(let k=0;k<rows.length;k+=6){
      const a=rows[k]*3,b=rows[k+1]*3,x=rows[k+2],y=rows[k+3],z=rows[k+4]
      const gap=(points[a]-points[b])*x+(points[a+1]-points[b+1])*y+(points[a+2]-points[b+2])*z
      const overlap=rows[k+5]*.032767-gap
      if(overlap<=0)continue
      const d=overlap*(.5/(32767*32767))
      points[a]+=x*d
      points[a+1]+=y*d
      points[a+2]+=z*d
      points[b]-=x*d
      points[b+1]-=y*d
      points[b+2]-=z*d
      moved=true
    }
    if(!moved)break
  }
}

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
function axis(dst,value,low,middle,high){
  const x=value*2-1
  dst[low]=Math.max(0,-x)
  if(middle)dst[middle]=1-Math.abs(x)
  dst[high]=Math.max(0,x)
}

// Each source macro is a corner of a tensor-product grid. An omitted central
// shape contributes zero displacement, never renormalize its neighbours.
function factors(out,s,profiles){
  const age=(s.age-18)/72
  out.male=s.gender
  out.female=1-s.gender
  out.old=age
  out.young=1-age
  axis(out,s.muscle,'minmuscle','averagemuscle','maxmuscle')
  axis(out,s.weight,'minweight','averageweight','maxweight')
  axis(out,s.proportions,'uncommonproportions',null,'idealproportions')
  const h=s.height-.5
  axis(out,.5+h*(.5+Math.abs(h)),'minheight',null,'maxheight')
  axis(out,s.cupsize??.5,'mincup','averagecup','maxcup')
  axis(out,s.firmness??.5,'minfirmness','averagefirmness','maxfirmness')
  let sum=0
  for(const id of profiles)sum+=s[id]
  for(const id of profiles)out[id]=sum?s[id]/sum:1/profiles.length
}

// Preserve single slider ranges and controlled exaggeration. Keep competing
// head shapes inside their convex hull. Reduce simultaneous high-amplitude
// offsets in the same region when many expert controls stack.
function constrain(core,values,s,energy){
  const adult=!Object.hasOwn(values,'age')||(Number.isFinite(values.age)&&values.age>=18)
  let shapeSum=0
  for(const m of core.modifiers){
    const v=values[m.id]
    const amount=Number.isFinite(v)&&(!m.adult||adult)?clamp(v,m.min,m.max):m.default
    s[m.id]=amount
    if(m.category==='head'&&m.min===0)shapeSum+=amount
    else if(m.category!=='macro')energy[m.category]=(energy[m.category]||0)+amount*amount
  }
  for(const m of core.modifiers){
    if(m.category==='head'&&m.min===0)s[m.id]/=Math.max(1,shapeSum)
    else if(energy[m.category]>4)s[m.id]*=2/Math.sqrt(energy[m.category])
  }
  for(const key in energy)energy[key]=0
}

// Integer ticks and fixed-point coefficients make undo and reordering exact,
// including after thousands of very small repeated edits. Float64 stores
// integer sums without rounding. Bake to Float32 only at affected vertices.
const unit=1048576,scale=.0001/unit
export function createMorph(core){
  const positions=core.base.slice(),accumulator=new Float64Array(positions.length)
  const weights=new Float64Array(core.targets.length),oldWeights=new Int32Array(core.targets.length)
  const changes=new Uint16Array(positions.length/3),marked=new Uint8Array(changes.length)
  const values=Object.create(null),energy=Object.create(null),factor=Object.create(null)
  const fitting=core.adult?foldGuard(core):null
  let count=0,version=0,torsoScale=1
  function set(input={}){
    constrain(core,input??{},values,energy)
    factors(factor,values,core.profiles)
    weights.fill(0)
    for(const {slot,id,sign} of core.detail){
      const value=sign*values[id]
      if(value>0)weights[slot]+=value
    }
    for(const {slot,parts} of core.macro){
      let weight=1
      for(let i=0;i<parts.length&&weight;i++)weight*=factor[parts[i]]
      weights[slot]+=weight
    }
    count=0
    let touched=0
    for(let slot=0;slot<weights.length;slot++){
      const current=Math.round(weights[slot]*unit),delta=current-oldWeights[slot]
      if(!delta)continue
      oldWeights[slot]=current
      const {ids,x,y,z}=core.targets[slot]
      for(let k=0;k<ids.length;k++){
        const i=ids[k],v=i*3
        accumulator[v]+=delta*x[k]
        accumulator[v+1]+=delta*y[k]
        accumulator[v+2]+=delta*z[k]
        if(!marked[i]){
          marked[i]=1
          touched|=core.masks[i]
          changes[count++]=i
        }
      }
    }
    // Restore the entire affected patch from exact integer sums before
    // solving. Thus corrections never compound across edits or undo.
    const guard=fitting?.check(oldWeights,changes,count)
    if(guard)for(const i of guard.ids)if(!marked[i]){
      marked[i]=1
      touched|=core.masks[i]
      changes[count++]=i
    }
    if(touched)for(const zone of core.contacts)if(touched&zone.bit){
      for(const i of zone.ids)if(!marked[i]){
        marked[i]=1
        changes[count++]=i
      }
    }
    for(let k=0;k<count;k++){
      const i=changes[k],v=i*3
      marked[i]=0
      positions[v]=core.base[v]+accumulator[v]*scale
      positions[v+1]=core.base[v+1]+accumulator[v+1]*scale
      positions[v+2]=core.base[v+2]+accumulator[v+2]*scale
    }
    if(guard)torsoScale=guard.project(positions,oldWeights,accumulator,scale)
    if(touched)for(const zone of core.contacts)if(touched&zone.bit)preserveSeparation(positions,zone.rows)
    if(count)version++
    return positions
  }
  set()
  const sample=expressionLayer(core,positions,factor)
  return {set,pose:input=>sample(input,version),positions,changes,get changedCount(){return count},get version(){return version},
    get torsoScale(){return torsoScale},bake:()=>positions.slice(),value:id=>values[id]}
}

// Immutable crowd fits receive only a worker's baked coordinates. Their
// optional facial layer shares action targets with the editor and needs no
// time history, dirty solver buffers or full anatomical accumulator.
export function bakedMorph(core,positions,descriptor){
  check(!core.adult&&positions instanceof Float32Array&&positions.length===core.base.length)
  for(let i=0;i<positions.length;i++)check(Number.isFinite(positions[i])&&Math.abs(positions[i])<10)
  const values=Object.create(null),factor=Object.create(null)
  constrain(core,descriptor,values,Object.create(null))
  factors(factor,values,core.profiles)
  const original={...descriptor}
  function set(input){
    for(const {id} of core.modifiers)if(original[id]!==input[id])throw Error('Cannot change a baked crowd shape')
    return positions
  }
  return {positions,set,pose:expressionLayer(core,positions,factor),version:1,changedCount:0,
    bake:()=>positions.slice(),value:id=>values[id]}
}

// HM08 centre, outside and inside lid margins. Scale the four authored
// vertical excursions to the sculpted aperture plus the small overlap of
// the original folded seam. Apply the same travel to the lash helpers.
function lidTravel(p,offset){
  const centre=p[3*(1+offset)+1]-p[3*(44+offset)+1]
  const outer=p[3*offset+1]-p[3*(41+offset)+1]
  const inner=p[3*(54+offset)+1]-p[3*(47+offset)+1]
  const corner=p[3*(57+offset)+1]-p[3*(50+offset)+1]
  return Math.min(1.88,Math.max(.63,(centre+.0015)/.0102,(outer+.0015)/.0098,
    (inner+.0015)/.0091,(corner+.0012)/.0073))
}

function expressionLayer(core,positions,factor){
  let posed=null,poseIds,poseMarks,poseCount=0,poseVersion=-1
  let left,right
  return function pose(input={},version=1){
    if(!posed){
      posed=new Float32Array(positions.length)
      poseIds=new Uint16Array(positions.length/3)
      poseMarks=new Uint8Array(positions.length/3)
    }
    if(poseVersion!==version){
      posed.set(positions)
      poseMarks.fill(0)
      poseVersion=version
      left=lidTravel(positions,6784)
      right=lidTravel(positions,0)
    }else for(let k=0;k<poseCount;k++){
      const i=poseIds[k],v=i*3
      poseMarks[i]=0
      posed[v]=positions[v]
      posed[v+1]=positions[v+1]
      posed[v+2]=positions[v+2]
    }
    poseCount=0
    for(const {target,id,profile} of core.expressive){
      const amount=input?.[id]
      if(!Number.isFinite(amount)||amount<=0||!factor[profile])continue
      const gain=Math.min(1,amount)*factor[profile]*.0001
      const vertical=id==='eye-left-closure'?gain*left:id==='eye-right-closure'?gain*right:gain
      const {ids,x,y,z}=target
      for(let k=0;k<ids.length;k++){
        const i=ids[k],v=i*3
        posed[v]+=x[k]*gain
        posed[v+1]+=y[k]*vertical
        posed[v+2]+=z[k]*gain
        if(!poseMarks[i]){
          poseMarks[i]=1
          poseIds[poseCount++]=i
        }
      }
    }
    return posed
  }
}
