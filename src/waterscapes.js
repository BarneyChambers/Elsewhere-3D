import {HALF,SIZE,clamp,hits} from './geo.js'
import {sampleWaterscape,riverStage,waterCycle} from '../Elsewhere/src/waterscapes.js'
import {stageDepth,waterCurrentAxis} from '../Elsewhere/src/water-current.js'
import {boatWaterKind} from '../Elsewhere/src/boat-water.js'
import {inletColumn} from '../Elsewhere/src/world-depth/coast/inlet.js'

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
  const k=z*SIZE+x,raw=data.length===1?data[0]:data[k]
  const estimated=data.length===1||!!(d.inletEstimates?.[k>>3]&(1<<(k&7)))
  if(raw)return {kind:columnKinds[raw>>>14],depth:(raw&16383)/40,...(estimated?{estimated:true}:{})}
}

// One byte per metre. 0 leaves the original sector untouched, 1 is dry,
// 2 permanently wet. Tidal and river bands carry a percentage threshold.
// The same threshold travels in the terrain texture's unused alpha channel.
// Values 211..254 encode depth for the water colour. Ordinary ink is opaque.
const tideBase=3,floodBase=110
export const CURRENT_GRID=4

// The local channel axis changes slowly compared with water depth. Keep
// 25 vectors per wet sector, sampled at shared boundaries in world metres.
function currentGrid(site,x0,z0){
  if(!site.channel&&!site.banks)return
  const pitch=SIZE/CURRENT_GRID,data=new Float32Array(2*(CURRENT_GRID+1)**2)
  let active=false
  for(let j=0,k=0;j<=CURRENT_GRID;j++)for(let i=0;i<=CURRENT_GRID;i++,k+=2){
    const axis=waterCurrentAxis(site,[x0+i*pitch,z0+j*pitch])
    if(!axis||!(axis[0]||axis[1]))continue
    active=true
    data[k]=axis[0];data[k+1]=axis[1]
  }
  if(active)return data
}

export function bankDepthAt(band,minutes=0){
  const river=band>=floodBase,levels=waterCycle(minutes)
  const contour=(band-(river?floodBase:tideBase))/100
  return stageDepth(river?levels.flood:levels.tide,contour)
}

const surfaces={water:5,bare_rock:6,sand:7,snow:8,mud:9,wetland:18,gravel:27}
function bankBand(s){
  if(s?.inundation!=null)return (riverStage(s.code)?floodBase:tideBase)+Math.round(100*s.inundation)
  return s?.water?2:1
}

// A metre cell can still be several hundred pixels across on foot. At
// each corner count the other three samples belonging to a different
// bank. Adjacent cells then reconstruct the same soft shoreline, without
// filtering material IDs or sampling the texture again. One extra row of
// survey points beyond each boundary keeps the corners shared by sectors.
const stride=SIZE+2,margin=new Uint8Array(stride*stride)
function outline(sample,x0,z0,bands,ink){
  for(let z=0,i=0;z<SIZE;z++)for(let x=0;x<SIZE;x++)margin[(z+1)*stride+x+1]=bands[i++]||1
  const at=(x,z)=>bankBand(sample(x0+x+.5,z0+z+.5))
  for(let i=0;i<stride;i++){
    margin[i]=at(i-1,-1)
    margin[i+stride*(SIZE+1)]=at(i-1,SIZE)
    if(i>0&&i<=SIZE){
      margin[i*stride]=at(-1,i-1)
      margin[i*stride+SIZE+1]=at(SIZE,i-1)
    }
  }
  for(let z=0,i=0;z<SIZE;z++)for(let x=0;x<SIZE;x++,i++){
    const a=bands[i]
    if(!a)continue
    const k=(z+1)*stride+x+1
    const l=+(margin[k-1]!==a),r=+(margin[k+1]!==a),t=+(margin[k-stride]!==a),b=+(margin[k+stride]!==a)
    const nw=l+t+(margin[k-stride-1]!==a),ne=r+t+(margin[k-stride+1]!==a)
    const sw=l+b+(margin[k+stride-1]!==a),se=r+b+(margin[k+stride+1]!==a)
    const corners=nw|(ne<<2)|(sw<<4)|(se<<6)
    if(!corners)continue
    // A temporary margin dries out. Its outer edge must not retain
    // patches of blue once the water retreats.
    const open=a===2||margin[k-1]===2||margin[k+1]===2||margin[k-stride]===2||margin[k+stride]===2||
      margin[k-stride-1]===2||margin[k-stride+1]===2||margin[k+stride-1]===2||margin[k+stride+1]===2
    // Green stays above the grass cutoff. Blue 124..127 provides the
    // last corner bit and margin type, clear of meadow and cliff codes.
    // On exposed soil subcells 3 and 4 both mean full coverage.
    const j=i*4
    if(a!==2)ink[j]--
    ink[j+1]=128+(corners&127)
    ink[j+2]=(open?126:124)+(corners>>7)
  }
}
export function surveyBanks(tile){
  const site=tile.waterscapes.find(s=>hits(s.box,tile.box))
  if(!site)return
  const bands=new Uint8Array(SIZE*SIZE),ink=new Uint8Array(bands.length*4)
  const stages=new Set()
  const [x0,z0]=tile.box
  // Use the same chart for the sector and its one-pixel halo. A measured
  // bank or surveyed column always wins over an inferred river continuation.
  const sample=(x,z)=>sampleWaterscape(site,x,z)??(site.banks?inletColumn(tile.world,site,x,z):null)
  let touched=false,waterColumns,inletEstimates
  for(let z=0,i=0;z<SIZE;z++)for(let x=0;x<SIZE;x++,i++){
    const s=sample(x0+x+.5,z0+z+.5)
    if(!s)continue
    touched=true
    const band=bankBand(s)
    if(band>2)stages.add(band)
    bands[i]=band
    if(band===2&&s.depth>0){
      waterColumns??=new Uint16Array(bands.length)
      waterColumns[i]=packColumn(s)
      if(s.estimated){
        inletEstimates??=new Uint8Array(bands.length/8)
        inletEstimates[i>>3]|=1<<(i&7)
      }
    }
    const k=i*4
    // A bank triangle can end at three anchored vertices. Keep the
    // water kind in the unused subcell bits even when all depths are zero.
    const kind=waterColumns?.[i]>>>14
    const sheltered=kind===1&&s.code!=='fjord'
    ink[k]=(surfaces[s.cover]??1)*8+(band===2?sheltered?5:kind:4)
    ink[k+1]=s.cover==='mud'?170:195
    ink[k+2]=128
    ink[k+3]=band>2?band:s.water?211+Math.round(43*clamp(Math.log1p(s.depth)/4)):255
  }
  if(touched){
    outline(sample,x0,z0,bands,ink)
    const waterCurrent=waterColumns&&currentGrid(site,x0,z0)
    return {bands,ink,waterColumns,inletEstimates,waterCurrent,stages:[...stages].sort((a,b)=>a-b)}
  }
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
