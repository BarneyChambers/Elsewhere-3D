import {currentAtStage,currentSpeed} from '../Elsewhere/src/water-current.js'
import {GRID,HALF,SIZE,TAU,clamp} from './geo.js'
import {riverDepth} from './riverbed.js'
import {surveyBand,surveyedColumn,CURRENT_GRID} from './waterscapes.js'

const bearings=Array.from({length:256},(_,i)=>{
  const a=i*TAU/256
  return [Math.cos(a),Math.sin(a)]
})

// Interpolate vectors on the same two triangles as surface(). A pair of
// bearings either side of zero must not send a hull in the opposite direction.
// Dry vertices describe the bank and cannot divert the stream.
function channelCurrent(d,x,z,rate){
  const u=clamp(x*GRID,0,GRID-.000001),v=clamp(z*GRID,0,GRID-.000001)
  const i=Math.floor(u),j=Math.floor(v),k=j*(GRID+1)+i
  const a=u-i,b=v-j,lower=a+b<=1
  let sum=0,east=0,south=0
  function vertex(index,w){
    if(w<=0||d.riverDepth[index]<=0)return
    const dir=bearings[d.riverFlow[index]]
    east+=w*dir[0]
    south+=w*dir[1]
    sum+=w
  }
  vertex(lower?k:k+GRID+2,Math.abs(1-a-b))
  vertex(k+1,lower?a:1-b)
  vertex(k+GRID+1,lower?b:1-a)
  return sum?[rate*east/sum,rate*south/sum]:null
}

function bankCurrent(data,x,z,rate,out=[0,0]){
  const u=clamp(x*CURRENT_GRID,0,CURRENT_GRID-.000001),v=clamp(z*CURRENT_GRID,0,CURRENT_GRID-.000001)
  const row=(CURRENT_GRID+1)*2
  const i=Math.floor(u),j=Math.floor(v),base=j*row+i*2
  const a=u-i,b=v-j
  for(let k=base;k<base+2;k++){
    out[k-base]=rate*((1-b)*((1-a)*data[k]+a*data[k+2])+b*((1-a)*data[k+row]+a*data[k+row+2]))
  }
  return out
}

// The atlas multiplies a depth-dependent section by a signed stage
// factor. Store the first part once per surface vertex in two spare
// bytes. The second follows the clock, including slack and turning tides.
const fullDepth=4,section=currentAtStage('river',fullDepth,0),drift=[0,0]
const scales=Float32Array.from({length:fullDepth*40+1},(_,i)=>currentAtStage('river',i/40,0)*127/section)
export function bankDrift(data,x,z,sounding){
  bankCurrent(data,x,z,scales[Math.min(sounding,scales.length-1)],drift)
  return (Math.round(drift[0]+128)<<8)|Math.round(drift[1]+128)
}
export function bankRates(minutes,out){
  out.set(currentSpeed('river',fullDepth,minutes)/127,currentSpeed('sea',fullDepth,minutes)/127)
}

// No current on uncharted ocean, in closed basins, on an inundated bank or
// in an unloaded sector. Leave bridge deck selection to the caller so a boat
// passing underneath and a walker overhead see different support surfaces.
export function currentAt(space,p){
  const d=space?.get?.(p)
  if(!d?.waterCurrent&&!d?.riverFlow)return null
  const band=surveyBand(d,p)
  const x=(p[0]-d.origin[0]+HALF)/SIZE,z=(p[1]-d.origin[1]+HALF)/SIZE
  const time=space.waterClock??0
  if(band){
    if(band!==2||!d.waterCurrent)return null
    const q=surveyedColumn(d,p)
    const rate=q&&currentSpeed(q.kind,q.depth,time)
    return rate?bankCurrent(d.waterCurrent,x,z,rate):null
  }
  if(!d.riverFlow)return null
  const depth=riverDepth(d,p)
  if(!(depth>0))return null
  return channelCurrent(d,x,z,currentSpeed('river',depth,time))
}
