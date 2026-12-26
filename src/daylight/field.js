import {area,bytes,side} from './layout.js'
import {fitPanels} from './plan.js'

// Farther than this the aperture occupies very little of the hemisphere.
// The renderer retains its ordinary sky fill and real shadow maps there.
const reach=7.8,bins=96

export function transferBuffer(data=new Uint8Array(bytes)){
  return {data,light:new Float32Array(area*4),
    stops:new Float32Array(bins+1),veils:new Float32Array(bins+1),
    scores:new Uint8Array(area*16)}
}

// Trace a horizontal fan once per opening, never per fragment. The near
// face of a cupboard receives light. Its far side and the next room do
// not. Curtains and glass screens attenuate the ray instead of killing it.
function visibility(field,plan,port){
  const {x,z,step,block,inside}=plan
  const {wall:{u,inward:v}}=port,p=port.source.centre||port.p
  const {stops,veils}=field
  const sx=(p[0]-x)/step,sz=(p[1]-z)/step
  const length=reach/step
  for(let i=0;i<=bins;i++){
    const a=i*(2/bins)-1,b=1-Math.abs(a)
    let dx=a*u[0]+b*v[0],dz=a*u[1]+b*v[1]
    const stride=.69/Math.max(Math.abs(dx),Math.abs(dz))
    const distance=stride*Math.sqrt(a*a+b*b)
    dx*=stride;dz*=stride
    let stop=reach,veil=reach,xx=sx+.5*dx,zz=sz+.5*dz
    for(let d=distance*.5;d<length;d+=distance,xx+=dx,zz+=dz){
      if(xx<0||zz<0||xx>=side||zz>=side){stop=d*step;break}
      const k=(zz|0)*side+(xx|0)
      if(!inside[k]){
        if(d<1.36)continue
        stop=d*step
        break
      }
      if(!block[k])continue
      if(block[k]===2){stop=d*step;break}
      if(veil===reach)veil=d*step
    }
    stops[i]=stop
    veils[i]=veil
  }
}

// Per-cell directional lookup for a polished floor or the low preset's
// sun. Encode positions in 16 bits within this floor, never in world UVs.
function record(data,plan,port,slot,rise){
  const {wall:{u},source:{width,clear,sill,beam,bars,rail}}=port,p=port.source.centre||port.p
  const i=4*((side*7+3*Math.floor(slot/side))*side+slot%side)
  const x=Math.round((p[0]-plan.x)/plan.span*65535),z=Math.round((p[1]-plan.z)/plan.span*65535)
  data[i]=x>>8;data[i+1]=z>>8;data[i+2]=x&255;data[i+3]=z&255
  const j=i+side*4,k=j+side*4
  data[j]=Math.round(128+u[0]*127);data[j+1]=Math.round(128+u[1]*127)
  data[j+2]=Math.min(255,Math.round(width*32));data[j+3]=Math.min(255,Math.round((clear-rise)*64))
  data[k]=Math.min(255,Math.round((sill+rise)*64));data[k+1]=Math.min(255,Math.round(Math.max(0,rail-rise)*64))
  data[k+2]=bars;data[k+3]=Math.round(beam*255)
}

function assign(field,k,slot,dx,dz,extent,brightness){
  // Sixteen directions around the unit diamond. Assign the best visible
  // opening for each slice of sky the aperture covers, including corners.
  let angle=4*Math.abs(dz)/(Math.abs(dx)+Math.abs(dz))
  if(dx<0)angle=8-angle
  if(dz<0)angle=16-angle
  const last=Math.floor(angle+extent)
  for(let i=Math.ceil(angle-extent);i<=last;i++){
    const j=i&15,index=(j>>2)*area*4+4*k+(j&3)
    const weight=Math.ceil(brightness*(1-Math.abs(i-angle)/extent))
    if(weight<=field.scores[index])continue
    field.scores[index]=weight
    field.data[area*12+index]=slot
  }
}

function illuminate(field,plan,port,slot,through){
  const {x,z,step,inside}=plan
  const {wall:{u,inward:v},source}=port,p=source.centre||port.p
  const {light,stops,veils}=field
  const ox=p[0]-x,oz=p[1]-z
  const first=Math.max(1,Math.floor((ox-reach)/step)),last=Math.min(side-1,Math.ceil((ox+reach)/step))
  const start=Math.max(1,Math.floor((oz-reach)/step)),end=Math.min(side-1,Math.ceil((oz+reach)/step))
  const soft=.485+.143*source.width*source.width,luminous=source.area*through
  const open=port.door||source===port.broken
  visibility(field,plan,port)
  for(let j=start;j<end;j++){
    const dz=(j+.5)*step-oz
    for(let i=first;i<last;i++){
      const k=j*side+i
      if(!inside[k])continue
      const dx=(i+.5)*step-ox,q=dx*dx+dz*dz
      const deep=dx*v[0]+dz*v[1]
      if(deep<=0||q>=reach*reach)continue
      const across=dx*u[0]+dz*u[1]
      const ray=(.5+.5*across/(Math.abs(across)+deep))*bins
      const lo=ray|0,hi=Math.min(bins,lo+1),t=ray-lo
      const far=stops[lo]+(stops[hi]-stops[lo])*t
      if(q>(far+step)**2)continue
      const d=Math.sqrt(q),clear=d<veils[lo]
      const fade=Math.min(1,(far+step-d)/(.15+step))
      const cos=Math.min(1,(deep+.044)/d)
      const fall=1-q/(reach*reach)
      // Projected luminous area. The softened denominator bounds nearby
      // panes. Store the first directional moment as well as irradiance.
      const power=luminous*cos*fall*fall/(q+soft)*fade*(clear?1:.364)
      light[k]+=power
      light[k+area]-=power*dx/d
      light[k+2*area]-=power*dz/d
      if(open&&clear&&deep<1.78){
        // Only exposed thresholds and actual breaks admit driving rain.
        // Keep the spill local even with several doors in one entry hall.
        const drip=Math.max(0,Math.abs(across)-source.width*.34)
        const wet=1-deep/(port.door?1.78:1.06)-drip*drip*2.91
        light[k+3*area]=Math.max(light[k+3*area],wet*fade*through)
      }
      if(slot&&clear&&d<=far&&cos>.15){
        const extent=Math.min(4,.721+1.587*source.width*cos/d)
        assign(field,k,slot,-dx,-dz,extent,Math.min(255,244*source.width/(.37+d)))
      }
    }
  }
}

// Small cross filter over occupied samples only. This keeps the response
// continuous under a slow pan without inventing emitters outside a room.
function writeLight({data,light},{inside}){
  for(let k=0;k<area;k++){
    const i=k*4
    if(!inside[k]){
      data[i]=data[i+3]=0
      data[i+1]=data[i+2]=128
      continue
    }
    const sum=light[k]*4+light[k-1]+light[k+1]+light[k-side]+light[k+side]
    const w=4+inside[k-1]+inside[k+1]+inside[k-side]+inside[k+side]
    const gain=127/(sum+.046)
    const m=k+area,n=k+2*area
    const x=light[m]*4+light[m-1]+light[m+1]+light[m-side]+light[m+side]
    const z=light[n]*4+light[n-1]+light[n+1]+light[n-side]+light[n+side]
    data[i]=Math.round(255*sum/(sum+.58*w))
    data[i+1]=Math.round(128+gain*x)
    data[i+2]=Math.round(128+gain*z)
    // Outside is zero. The top quarter of alpha stores exposure to
    // airborne spray and can blend along with light when the door shuts.
    data[i+3]=192+Math.round(63*light[k+3*area])
  }
}

export function transfer(field,plan,fresh=false){
  const {data,light,scores}=field
  if(!fresh)data.copyWithin(area*4,0,area*4)
  light.fill(0);scores.fill(0)
  data.fill(0,area*12)
  fitPanels(plan)
  let slot=0
  for(const port of plan.items){
    const {source,cut,covered=0}=port
    if(!source||covered>=cut.h-.009)continue
    const rise=Math.max(0,(cut.b||0)+covered-source.sill)
    // A very large campus still receives diffuse fill from all windows.
    const beam=source.beam&&source.clear>rise+.018&&slot<255?++slot:0
    if(beam)record(data,plan,port,beam,rise)
    illuminate(field,plan,port,beam,1-covered/cut.h)
  }
  writeLight(field,plan)
  if(fresh){
    data.copyWithin(area*4,0,area*4)
    data.set(plan.paint,area*8)
  }
}
