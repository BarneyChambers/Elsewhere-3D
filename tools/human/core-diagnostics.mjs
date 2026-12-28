// Offline shape and collision inspection. A normal rotation is a review
// signal. Direct triangle crossings below test actual geometric intersections.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {cpus} from 'node:os'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {generateAppearance} from '../../Elsewhere/characters/population.js'
import {createMorph,createSurface,decodeCore} from '../../src/human/core.js'
import {surfaceNormals,surfacePositions} from '../../src/human/core-surface.js'

const read=name=>readFileSync(new URL('../../assets/human/'+name+'.bin',import.meta.url))
const rounded=x=>Math.round(x*10000)/10000
const box=(p,start,end)=>{
  const span=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
  for(let i=start*3;i<end*3;i++){
    const c=i%3
    span[c]=Math.min(span[c],p[i])
    span[3+c]=Math.max(span[3+c],p[i])
  }
  return span
}

// Restrict to crossings through the interior of a segment, excluding
// coincident seams and contact between immediate neighbours.
function crosses(p,a,b,c,d,e){
  const ux=p[d]-p[c],uy=p[d+1]-p[c+1],uz=p[d+2]-p[c+2]
  const vx=p[e]-p[c],vy=p[e+1]-p[c+1],vz=p[e+2]-p[c+2]
  const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2]
  const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx
  const det=ux*px+uy*py+uz*pz
  if(Math.abs(det)<1e-14)return false
  const x=p[a]-p[c],y=p[a+1]-p[c+1],z=p[a+2]-p[c+2]
  const u=(x*px+y*py+z*pz)/det
  if(u<=0||u>=1)return false
  const qx=y*uz-z*uy,qy=z*ux-x*uz,qz=x*uy-y*ux
  const v=(dx*qx+dy*qy+dz*qz)/det
  if(v<=0||u+v>=1)return false
  const t=(vx*qx+vy*qy+vz*qz)/det
  return t>1e-6&&t<1-1e-6
}

export function crossings(points,triangles){
  const bins=new Map(),visited=new Int32Array(triangles.length).fill(-1),examples=[]
  const bounds=new Float64Array(triangles.length*2)
  let count=0
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i]*3,b=triangles[i+1]*3,c=triangles[i+2]*3
    const left=Math.min(points[a],points[b],points[c]),right=Math.max(points[a],points[b],points[c])
    const low=Math.min(points[a+1],points[b+1],points[c+1]),high=Math.max(points[a+1],points[b+1],points[c+1])
    const back=Math.min(points[a+2],points[b+2],points[c+2]),front=Math.max(points[a+2],points[b+2],points[c+2])
    bounds[2*i]=left
    bounds[2*i+1]=right
    bounds[2*i+2]=low
    bounds[2*i+3]=high
    bounds[2*i+4]=back
    bounds[2*i+5]=front
    const x0=Math.floor(50*left),x1=Math.floor(50*right)
    const y0=Math.floor(50*low),y1=Math.floor(50*high)
    const z0=Math.floor(50*back),z1=Math.floor(50*front)
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
      const key=x+512*(y+512*z)
      let ids=bins.get(key)
      if(!ids)bins.set(key,ids=[])
      for(const j of ids){
        if(visited[j]===i)continue
        visited[j]=i
        const k=2*j
        if(left>bounds[k+1]||right<bounds[k]||low>bounds[k+3]||high<bounds[k+2]||back>bounds[k+5]||front<bounds[k+4])continue
        const d=triangles[j]*3,e=triangles[j+1]*3,f=triangles[j+2]*3
        if(a===d||a===e||a===f||b===d||b===e||b===f||c===d||c===e||c===f)continue
        if(crosses(points,a,b,d,e,f)||crosses(points,b,c,d,e,f)||crosses(points,c,a,d,e,f)||
           crosses(points,d,e,a,b,c)||crosses(points,e,f,a,b,c)||crosses(points,f,d,a,b,c)){
          count++
          if(examples.length<8)examples.push([a/3,b/3,c/3,d/3,e/3,f/3])
        }
      }
      ids.push(i)
    }
  }
  return {count,examples}
}

function analyse(p,triangles,reference,initial=false){
  let small=0,rotated=0,collapsed=0
  for(let k=0;k<triangles.length;k+=3){
    const a=3*triangles[k],b=3*triangles[k+1],c=3*triangles[k+2]
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2]
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2]
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    if(initial){
      reference[k]=x
      reference[k+1]=y
      reference[k+2]=z
      continue
    }
    const u=reference[k],v=reference[k+1],w=reference[k+2],area2=x*x+y*y+z*z
    if(!(area2>1e-24))collapsed++
    if(area2<(u*u+v*v+w*w)*.0025)small++
    if(x*u+y*v+z*w<0)rotated++
  }
  return {small,rotated,collapsed}
}
// A millimetre grid projected through the unposed face. The foremost
// triangle at each sample supplies depth and a barycentric shading normal.
// This catches both collapsed silhouettes and spurious shading creases.
const width=168,height=210
function facialSamples(core,lod){
  const p=surfacePositions(core,core.base),n=surfaceNormals(core,core.base,undefined,lod)
  const out=new Float32Array(width*height*4),tri=core.lods[lod]
  for(let k=0;k<tri.length;k+=3){
    const a=tri[k]*3,b=tri[k+1]*3,c=tri[k+2]*3
    if(p[a+1]<.56||p[a+2]<.035)continue
    const ax=(p[a]+.084)*1000,ay=(p[a+1]-.596)*1000
    const bx=(p[b]+.084)*1000,by=(p[b+1]-.596)*1000
    const cx=(p[c]+.084)*1000,cy=(p[c+1]-.596)*1000
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=dx*ey-ex*dy
    if(det<=1e-7)continue
    const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(width-1,Math.ceil(Math.max(ax,bx,cx)))
    const y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(height-1,Math.ceil(Math.max(ay,by,cy)))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=((x-ax)*ey-(y-ay)*ex)/det,v=((y-ay)*dx-(x-ax)*dy)/det,w=1-u-v
      if(u<0||v<0||w<0)continue
      const i=4*(y*width+x),z=p[a+2]*w+p[b+2]*u+p[c+2]*v
      if(z<=out[i])continue
      out[i]=z
      for(let h=0;h<3;h++)out[i+1+h]=n[a+h]*w+n[b+h]*u+n[c+h]*v
    }
  }
  return out
}
export function facialAccuracy(core,lod){
  const source=facialSamples(core,0),sample=facialSamples(core,lod)
  let points=0,error=0,angle=0,over6mm=0,lip=0,nose=0
  for(let i=0;i<source.length;i+=4){
    const x=Math.abs((i/4)%width-84),y=596+Math.floor(i/(4*width))
    if(source[i]<.102||x>64||y<622||y>781)continue
    points++
    const delta=Math.abs(sample[i]-source[i])*1000
    error+=Math.min(10,delta)
    if(delta>6){
      over6mm++
      if(y>=646&&y<=677&&x<36)lip++
      if(y>=678&&y<=719&&x<26)nose++
    }
    let dot=0,a=0,b=0
    for(let j=1;j<=3;j++){
      const s=sample[i+j],r=source[i+j]
      dot+=s*r
      a+=s*s
      b+=r*r
    }
    angle+=Math.acos(Math.max(-1,Math.min(1,dot/(Math.sqrt(a*b)||1))))*180/Math.PI
  }
  return {points,meanNormalDegrees:rounded(angle/points),meanCappedDepthMm:rounded(error/points),over6mm,lip,nose}
}

function quantiles(values){
  if(!values.length)return null
  values.sort((a,b)=>a-b)
  const at=t=>rounded(values[Math.floor((values.length-1)*t)])
  return {min:at(0),median:at(.5),p95:at(.95),max:at(1)}
}

export function auditShapes({samples=0,seed=1,lod=0,inspect='',adult=false,varyPrivate=false,intersections=false}={}){
  if(!Number.isInteger(samples)||samples<0||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
    throw Error('Supply a non-negative sample count and uint32 seed')
  if(varyPrivate&&!adult)throw Error('Use --adult with --vary-private to load the optional bank')
  const main=read('core'),extra=adult?read('core-adult'):null
  const start=performance.now()
  const core=decodeCore(gunzipSync(main),extra?gunzipSync(extra):null)
  const elapsed=performance.now()-start
  const morph=createMorph(core),surface=createSurface(core,lod)
  const triangles=core.lods[lod].map(i=>core.vertex[i])
  const reference=new Float32Array(triangles.length)
  analyse(morph.positions,triangles,reference,true)
  const optional=varyPrivate?core.modifiers.filter(m=>m.adult):[]
  // Only this offline geometry check exercises optional values. The shared
  // population generator never samples or transmits them.
  function sample(id){
    const person=generateAppearance(id)
    let counter=Math.imul(id^(id>>>16),0x9e3779b9)>>>0
    for(const m of optional){
      counter=(Math.imul(counter,1664525)+1013904223)>>>0
      const t=counter/4294967296
      person.morphs[m.id]=m.min+(m.max-m.min)*t
    }
    return person
  }
  const recipe=sample(seed)
  const selected=inspect&&core.modifiers.find(m=>m.id===inspect)
  if(inspect&&!selected)throw Error('Unknown or disabled modifier '+inspect)
  const report={node:process.version,cpu:cpus()[0]?.model.trim(),revision:core.revision,seed,lod,samples,
    gzipBytes:main.length+(extra?.length??0),inflateAndDecodeMs:rounded(elapsed),
    triangles:triangles.length/3,activeControls:core.modifiers.length,variedOptional:optional.length}
  if(selected){
    const neutral=morph.set(recipe.morphs).slice()
    report.inspect={...selected}
    for(const side of ['min','max']){
      const points=morph.set({...recipe.morphs,[inspect]:selected[side]})
      let max=0,index=0
      for(let id=0;id<13380;id++){
        const i=3*id,delta=Math.hypot(points[i]-neutral[i],points[i+1]-neutral[i+1],points[i+2]-neutral[i+2])
        if(delta>max){max=delta;index=id}
      }
      report.inspect[side+'Effect']={maxMetres:rounded(max),vertex:index}
    }
  }
  const current=morph.set(recipe.morphs)
  report.bounds=box(current,0,13380).map(rounded)
  report.shape=analyse(current,triangles,reference)
  report.restFace=facialAccuracy(core,lod)
  if(intersections)report.crossings=crossings(current,triangles)
  if(!samples)return report
  const times=[],height=[],turns=[],slivers=[],details=[],blinks=[],faceBytes=[]
  const contactAudit={clear:0,pairs:0,worst:null}
  let invalid=0,worst=null
  for(let i=0;i<samples;i++){
    const id=(seed+i)>>>0,person=sample(id)
    const start=performance.now()
    const p=morph.set(person.morphs)
    times.push(performance.now()-start)
    const bounds=box(p,0,13380)
    const score=analyse(p,triangles,reference)
    if(intersections){
      const result=i===0?report.crossings:crossings(p,triangles)
      if(!result.count)contactAudit.clear++
      contactAudit.pairs+=result.count
      if(result.count>(contactAudit.worst?.count??0))contactAudit.worst={seed:id,...result}
    }
    if(score.collapsed||!bounds.every(Number.isFinite))invalid++
    if(!worst||score.rotated>worst.rotated)worst={seed:id,...score}
    turns.push(score.rotated)
    slivers.push(score.small)
    height.push(bounds[4]-bounds[1])
  }
  if(intersections)report.contactAudit=contactAudit
  const face={...recipe.morphs}
  surface.update(morph)
  const expression={'eye-left-closure':0,'eye-right-closure':0}
  for(let i=0;i<Math.min(samples,256);i++){
    face['nose-scale-horiz-decr-incr']=Math.sin(i*.14)*.5
    // Isolate slider work from returning a prior blink to neutral.
    if(i)surface.update(morph)
    const t=performance.now()
    morph.set(face)
    surface.update(morph)
    details.push(performance.now()-t)
    expression['eye-left-closure']=expression['eye-right-closure']=Math.abs(Math.sin(i*.14))
    const start=performance.now()
    surface.update(morph,expression)
    blinks.push(performance.now()-start)
    faceBytes.push(surface.dirty.reduce((n,r)=>n+r.count*8,0))
  }
  Object.assign(report,{invalid,heights:quantiles(height),normalTurnsOver90:quantiles(turns),
    areaBelow5Percent:quantiles(slivers),worst,bakeMs:quantiles(times),noseEditMs:quantiles(details),
    blinkMs:quantiles(blinks),blinkUploadBytes:quantiles(faceBytes)})
  return report
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args={}
  for(const flag of process.argv.slice(2)){
    const [name,value]=flag.slice(2).split('=')
    if(name==='vary-private')args.varyPrivate=true
    else if(['adult','intersections'].includes(name))args[name]=true
    else if(['samples','seed','lod'].includes(name))args[name]=Number(value)
    else if(name==='inspect')args.inspect=value
    else throw Error('Unknown flag '+flag)
  }
  const report=auditShapes(args)
  console.log(JSON.stringify(report,null,2))
  if(report.invalid)process.exitCode=1
}
