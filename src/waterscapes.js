import {HALF,SIZE,clamp,hits} from './geo.js'
import {sampleWaterscape,riverStage,waterCycle} from '../Elsewhere/src/waterscapes.js'
import {boatWaterKind} from '../Elsewhere/src/boat-water.js'

// Preserve the depth already measured at a permanent wet survey cell.
// Two high bits identify sea, lake or river. Round down in 2.5 cm steps
// so transmission can never turn a marginal shoal into a safe passage.
const columnKinds=[null,'sea','lake','river']
export function packColumn(sample){
  const type=columnKinds.indexOf(boatWaterKind(sample.water))
  return (type<<14)|clamp(Math.floor(sample.depth*40),0,16383)
}
export function surveyedColumn(d,p){
  const data=d?.waterColumns
  if(!data)return
  const x=Math.floor(p[0]-d.origin[0]+HALF),z=Math.floor(p[1]-d.origin[1]+HALF)
  const raw=data.length===1?data[0]:data[z*SIZE+x]
  if(raw)return {kind:columnKinds[raw>>>14],depth:(raw&16383)/40,...(data.length===1?{estimated:true}:{})}
}

// One byte per metre. 0 leaves the original sector untouched, 1 is dry,
// 2 permanently wet. Tidal and river bands carry a percentage threshold.
// The same threshold travels in the terrain texture's unused alpha channel.
// Values 211..254 encode depth for the water colour. Ordinary ink is opaque.
const tideBase=3,floodBase=110
const surfaces={water:5,bare_rock:6,sand:7,snow:8,mud:9,wetland:18,gravel:27}
export function surveyBanks(tile){
  const site=tile.waterscapes.find(s=>hits(s.box,tile.box))
  if(!site)return
  const bands=new Uint8Array(SIZE*SIZE),ink=new Uint8Array(bands.length*4)
  const stages=new Set()
  const [x0,z0]=tile.box
  let touched=false,waterColumns
  for(let z=0,i=0;z<SIZE;z++)for(let x=0;x<SIZE;x++,i++){
    const s=sampleWaterscape(site,x0+x+.5,z0+z+.5)
    if(!s)continue
    touched=true
    let band=s.water?2:1
    if(s.inundation!=null){
      band=(riverStage(s.code)?floodBase:tideBase)+Math.round(100*s.inundation)
      stages.add(band)
    }
    bands[i]=band
    if(band===2&&s.depth>0){
      waterColumns??=new Uint16Array(bands.length)
      waterColumns[i]=packColumn(s)
    }
    const k=i*4
    ink[k]=(surfaces[s.cover]??1)*8+4
    ink[k+1]=s.cover==='mud'?170:195
    ink[k+2]=128
    ink[k+3]=band>2?band:s.water?211+Math.round(43*clamp(Math.log1p(s.depth)/4)):255
  }
  if(touched)return {bands,ink,waterColumns,stages:[...stages].sort((a,b)=>a-b)}
}

// Sample at pixel centres, including small masks used by distant sectors.
export function paintBanks(mask,res,{bands,ink}){
  const pixels=new Uint32Array(mask.buffer,mask.byteOffset,mask.length/4)
  const palette=new Uint32Array(ink.buffer)
  const col=new Uint8Array(res)
  for(let x=0;x<res;x++)col[x]=Math.floor((x+.5)*SIZE/res)
  for(let z=0,k=0;z<res;z++){
    const row=SIZE*col[z]
    for(let x=0;x<res;x++,k++){
      const i=row+col[x]
      if(bands[i])pixels[k]=palette[i]
    }
  }
}

export function surveyBand(d,p){
  if(!d?.bands)return 0
  const x=Math.floor(p[0]-d.origin[0]+HALF),z=Math.floor(p[1]-d.origin[1]+HALF)
  return d.bands[z*SIZE+x]||0
}

// Each sector belongs to just one reach. During play revisit its metre
// grid only when the water actually crosses one of its surveyed contours.
export function updateShore(d,minutes){
  const start=d.stages[0]>=floodBase?floodBase:tideBase
  const levels=waterCycle(minutes)
  const level=start+Math.floor(100*(start===floodBase?levels.flood:levels.tide)+1e-7)
  let limit=2
  for(const stage of d.stages)if(stage<=level)limit=stage
  if(d.wetLimit===limit)return false
  d.wetLimit=limit
  for(let i=0;i<d.bands.length;i++){
    const band=d.bands[i]
    if(band)d.shore[i]=band>=2&&band<=limit?1:0
  }
  return true
}
