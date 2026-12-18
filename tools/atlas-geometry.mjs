import {clipFeatures} from '../Elsewhere/src/export.js'
import {booleanRings} from '../Elsewhere/src/geometry.js'
import {area,dist,hits,inside,sub,bounds,centerBox,HALF,GRID,segDist2} from '../src/geo.js'
import {createHash} from 'node:crypto'
import {World} from '../Elsewhere/src/world.js'
import {inventory} from '../Elsewhere/tools/feature-inventory.mjs'
import {Land} from '../src/tiles.js'
import {tile,tileKey} from '../src/geo.js'

export const tolerance={xy:.005,segment:.02,seam:.05,elevation:.02,area:.18}
const shapeArea=ps=>ps.length<3?0:Math.abs(area(ps.map(p=>sub(p,ps[0]))))
const footprint=([p,...holes])=>shapeArea(p)-holes.reduce((n,h)=>n+shapeArea(h),0)
const sum=fs=>fs.reduce((n,f)=>n+footprint([f.p,...(f.holes||[])]),0)
const hash=x=>createHash('sha256').update(JSON.stringify(x)??'undefined').digest('hex')
const has=(b,p)=>p[0]>=b[0]&&p[1]>=b[1]&&p[0]<=b[2]&&p[1]<=b[3]
const edges=box=>[[box[0],box[1]],[box[2],box[1]],[box[2],box[3]],[box[0],box[3]]]
function boundary(p,rings,box){
  for(const ring of rings)for(const [i,q] of ring.entries())
    if(segDist2(p,q,ring.at(i-1))<tolerance.xy**2)return true
  return box.some((v,i)=>Math.abs(p[i%2]-v)<tolerance.xy)
}
function length(ps){
  let n=0
  for(let i=1;i<ps.length;i++)n+=dist(ps[i-1],ps[i])
  return n
}
function segmentList(fs,box){
  const pieces=[]
  for(const f of fs)for(const piece of clipFeatures([{...f,box:bounds(f.p)}],box)){
    for(let i=1;i<piece.p.length;i++){
      const a=piece.p[i-1],b=piece.p[i]
      if(dist(a,b)>=tolerance.segment)pieces.push([a,b])
    }
  }
  return pieces
}
function shape(f,fs,box){
  const contains=has(box,[f.box[0],f.box[1]])&&has(box,[f.box[2],f.box[3]])
  const rings=[f.p,...(f.holes||[])]
  if(contains){
    if(fs.length!==1)return fs.length?'duplicate polygon':'missing polygon'
    const clipped=[fs[0].p,...(fs[0].holes||[])]
    if(rings.length!==clipped.length)return 'hole count'
    if(rings.some((r,i)=>r.length!==clipped[i].length||r.some((p,j)=>dist(p,clipped[i][j])>tolerance.xy)))return 'changed polygon'
    return
  }
  // Boolean clipping may split one nonconvex outline into several islands.
  // The local map may carry them as a winding with a return on the edge.
  const exact=booleanRings(rings,[[edges(box)]],'intersect')
  const total=exact.reduce((n,rs)=>n+footprint(rs),0)
  const budget=tolerance.area+.001*exact.flatMap(rs=>rs).reduce((n,r)=>n+length([...r,r[0]]),0)
  if(Math.abs(total-sum(fs))>budget)return 'area '+total.toFixed(3)+' vs '+sum(fs).toFixed(3)
  if(total>budget&&fs.length>1)return 'duplicate clipped area'
  for(const c of fs)for(const ring of [c.p,...(c.holes||[])])
    if(ring.some(p=>!has(box,p)||!boundary(p,rings,box)))return 'shifted crop'
  for(const r of rings)for(const p of r)if(has(box,p)&&!fs.some(c=>[c.p,...(c.holes||[])].some(ps=>ps.some(q=>dist(p,q)<=tolerance.xy))))return 'missing vertex'
}

export function compareGeometry(source,sector){
  const box=centerBox(sector.origin,HALF),actual=new Map(),seen=new Set()
  const issues=[],counts={point:0,line:0,area:0,holes:0,lines:0}
  for(const f of sector.features){
    if([f.p,...(f.holes||[])].some(ring=>ring.some(p=>!Number.isFinite(p[0])||!Number.isFinite(p[1]))))
      issues.push([f.id,'non-finite coordinates'])
    if(!actual.has(f.id))actual.set(f.id,[])
    actual.get(f.id).push(f)
  }
  for(const f of source){
    if(!hits(box,f.box)||f.localDrive||f.underworld?.kind==='station')continue
    const fs=actual.get(f.id)||[]
    if(seen.has(f.id))issues.push([f.id,'repeated source'])
    seen.add(f.id)
    counts[f.kind]++
    if(fs.some(c=>c.kind!==f.kind)){issues.push([f.id,'kind']);continue}
    if(f.kind==='point'){
      if(fs.length!==1||dist(f.p[0],fs[0].p[0])>tolerance.xy)issues.push([f.id,'point '+fs.length])
    }else if(f.kind==='area'){
      counts.holes+=f.holes?.length||0
      const issue=shape(f,fs,box)
      if(issue)issues.push([f.id,issue])
    }else{
      const expect=segmentList([f],box),got=segmentList(fs,box)
      counts.lines+=expect.length
      if(got.length!==expect.length)issues.push([f.id,'line segments '+expect.length+' vs '+got.length])
      else if(expect.some(([a,b],i)=>dist(a,got[i][0])>tolerance.xy||dist(b,got[i][1])>tolerance.xy))issues.push([f.id,'line position'])
    }
    if(f.structure&&fs.some(c=>!f.karst&&hash(f.structure)!==hash(c.structure)))issues.push([f.id,'vertical profile'])
  }
  for(const [id,fs] of actual)if(!seen.has(id)&&fs.some(f=>f.kind==='point'?inside(f.p[0],box):f.kind==='area'?sum([f])>tolerance.area:segmentList([f],box).length))issues.push([id,'unexpected'])
  return {issues,counts}
}
export function seam(a,b){
  const east=a.origin[0]!==b.origin[0],step=GRID+1
  let worst=0
  for(let i=0;i<=GRID;i++){
    const left=a.heights[east?i*step+GRID:GRID*step+i],right=b.heights[east?i*step:i]
    worst=Math.max(worst,Math.abs(left-right))
  }
  return worst
}
export function identity(d){
  const records=d.features.map(f=>[f.id,f.kind,f.p,f.holes,f.structure])
  const groups=['doors','fixtures','rooms','containers','spawns','vehicles','surfaces']
  return hash([records,...groups.map(k=>d[k].map(f=>[f.id,f.p,f.y,f.level])),[...d.heights]])
}

// A road refit must retain the source ID and move only the facade and its
// attached pin or the building end of a private spur. Record every exception.
export function refits(source,fs,box){
  const byId=new Map(fs.map(f=>[f.id,f]))
  const changes=[]
  for(const f of source){
    if(!hits(f.box,box))continue
    const row=byId.get(f.id)
    if(!row)throw Error('Omitted source '+f.id)
    if(row.kind!==f.kind)throw Error('Changed kind '+f.id)
    if(row.holes!==f.holes&&hash(row.holes)!==hash(f.holes))throw Error('Changed holes '+f.id)
    if(row.p===f.p||hash(row.p)===hash(f.p))continue
    const owner=f.tags.building?f.id:f.id.slice(0,f.id.lastIndexOf('/'))
    const path=f.kind==='line'&&/\/(drive|access)$/.test(f.id)
    const anchor=byId.get(owner)
    if(!anchor?.tags.building||!(f.tags.building||path||f.kind==='point')||
      row.p.length!==f.p.length||path&&row.p.slice(0,-1).some((p,i)=>dist(p,f.p[i])>tolerance.xy))
      throw Error('Unclassified movement '+f.id)
    const shift=Math.max(...row.p.map((p,i)=>dist(p,f.p[i])))
    if(!Number.isFinite(shift))throw Error('Invalid movement '+f.id)
    changes.push([f.id,Math.round(shift*1000)/1000])
  }
  return changes
}

export function rotating(round){
  if(!Number.isSafeInteger(round)||round<1||round>9999)throw Error('Expected a rotation from 1 to 9999')
  return Array.from({length:4},(_,i)=>({name:'rotating-'+i,seed:'Parity-'+String(round).padStart(2,'0')+'-'+i,p:[0,0]}))
}
export function surveyPoint(row,windows=[]){
  const offsets=[[0,0],[1,0],[0,1],[-1,0],[0,-1]]
  const [x,z]=row.p.map(tile),hashes=new Map(),loaded=new Map(),changes=new Map()
  const counts={},report=note=>{throw Error([row.name,row.seed,row.p,note].join(' · '))}
  // Keep a fixed camera when a portal moves into the next tile. Both the
  // clipped line and its playable surface must still exist in that tile.
  for(const [dx,dz] of row.surfaces||[]){
    if(!offsets.some(([a,b])=>a===dx&&b===dz))report('Unsurveyed offset '+[dx,dz])
  }
  for(const reverse of [false,true]){
    const land=new Land(new World(row.seed))
    for(const [dx,dz] of reverse?offsets.slice().reverse():offsets){
      const i=x+dx,j=z+dz
      const d=land.generate(i,j,0,'explore','coarse'),stamp=identity(d)
      if(reverse){
        if(hashes.get(d.key)!==stamp)report('Load order changed '+d.key)
        continue
      }
      for(const [a,b,kind,id] of row.surfaces||[]){
        if(a!==dx||b!==dz)continue
        if(!d.features.some(f=>f.id===id&&f.kind==='line')||!d.surfaces.some(f=>f.id===id&&f.kind===kind))
          report('Missing '+kind+' '+id+' at '+d.key)
      }
      if(!dx&&!dz){
        if(row.biome&&row.biome!==d.env.biome)report('Expected '+row.biome)
        if(row.source&&!d.features.some(f=>f.id===row.source))report('Lost '+row.source)
        if(row.interaction){
          const [kind,id]=row.interaction
          if(!d[kind].some(f=>f.id===id))report('Lost '+kind+' '+id)
          const landing=d.fixtures.find(f=>f.id===id&&f.viewing&&f.level===1)
          if(landing){
            const deck=d.surfaces.find(s=>s.kind==='observation'&&inside(landing.p,s.box))
            const top=landing.levels.find(l=>l.level===1)
            if(!deck||!top||!Number.isFinite(top.y)||!Number.isFinite(deck.structure?.start)||
              Math.abs(top.y-deck.structure.start)>tolerance.elevation)report('Incorrect viewing level '+id)
          }
        }
      }
      hashes.set(d.key,stamp)
      loaded.set(dx+','+dz,{heights:d.heights,origin:d.origin})
      const box=centerBox(d.origin,HALF)
      const data=land.regions.get(tileKey(Math.floor((i+1)/3),Math.floor((j+1)/3)))
      const raw=data.source.concat(data.boarding),fs=data.fs.concat(data.boarding)
      const result=compareGeometry(fs,d)
      if(result.issues.length)report(d.key+' '+JSON.stringify(result.issues.slice(0,4)))
      for(const [k,n] of Object.entries(result.counts))counts[k]=(counts[k]||0)+n
      for(const [id,shift] of refits(raw,fs,box)){
        if(changes.has(id)&&changes.get(id)!==shift)report('Inconsistent refit '+id)
        changes.set(id,shift)
      }
      windows.push({seed:row.seed,features:raw.filter(f=>hits(f.box,box)).map(f=>({tags:f.tags}))})
    }
  }
  const pairs=[['-1,0','0,0'],['0,0','1,0'],['0,-1','0,0'],['0,0','0,1']]
  const heightError=Math.max(...pairs.map(([a,b])=>seam(loaded.get(a),loaded.get(b))))
  if(!Number.isFinite(heightError)||heightError>tolerance.seam)report('Ground discontinuity '+heightError)
  return {name:row.name,counts,heightError,refits:[...changes].sort(),digest:hash([...hashes])}
}
export function geometrySurvey(rows,round,progress){
  return surveyRows(rows.concat(rotating(round)),round,progress)
}
export function surveyRows(rows,round,progress=()=>{}){
  const windows=[]
  const samples=rows.map(row=>{
    const sample=surveyPoint(row,windows)
    progress(sample)
    return sample
  })
  return {round,samples,inventory:inventory(windows)}
}
