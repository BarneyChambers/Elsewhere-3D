import {at} from './geo.js'
import {T} from './surfaces.js'
import {pressedPanels} from './russian-transfer.js'

// A late-Soviet administrative block has a central limestone frame.
// Later infill moves the frame to the high end of the plant screen.
// On glass offices the upper beam stops beneath the last row of panes.
export function officeAxis(a,w,t){
  const {cols,index,len,levels,dy,gap,y,top}=w
  if(a.quarter?.form!=='office'||index!==0||cols<4||levels<4||dy<3.025||gap<(a.glazed?1.51:1.82))return
  if(!Number.isFinite(dy+y+top))return
  const run=t.early?cols%2?3:cols>=8?4:2:Math.min(cols-2,2+(a.variant%2))
  const first=t.early?(cols-run)*.5:a.seed%2?1:cols-1-run
  const last=first+run,step=len/cols
  const half=a.glazed?.144:Math.min(.482,(step-1.68)*.5-.078)
  if(half<.133)return
  // The pressed podium has its own lighting rail. Stop short of every
  // illuminated service beam on the office curtain, including floor six.
  const cornice=levels-((levels-1)%6?1:2)
  const depth=Math.min(gap,a.glazed?1.6:2.15)*.456
  const start=y+(a.glazed?2:1)*dy+.438
  const low=a.glazed?y+cornice*dy-.395:top-.465
  const high=a.glazed?y+cornice*dy+.408:top+.107
  return {first,last,step,half,depth,start,low,high}
}

// Cast the two beveled piers and deep lintel as a single, continuous
// relief on the street elevation. The horizon keeps the leading facets
// and outer returns. The central glazing is still the office's own.
export function officePortal(a,w,t,axis,face,m){
  if(!axis)return
  const {q,dy,y}=w
  const {first,last,step,half,depth:d,start,low,high}=axis
  const left=first*step-half,right=last*step+half
  const p=(x,b,z)=>at(q(x,z),b)
  const stone=t.early?0xe5dac7:a.glazed?0xb5c3c8:0xe4e2d4
  const dark=t.early?0x834d3b:t.granite
  const material=a.glazed?T.metal:T.dressedStone
  for(const side of [-1,1]){
    const x=side<0?left:right,inner=x-2*side*half
    const z=d*(t.early?.836:.768)
    const front=p(x,start,z),b=p(inner,start,d),c=p(inner,low,d),e=p(x,low,z)
    // Beyond the street the wide stone bevel and its return read as
    // one plane. Join the real back and leading arrises directly.
    if(!m&&!a.glazed){
      face(p(x,start,.023),b,c,p(x,low,.023),stone,material)
      continue
    }
    face(front,b,c,e,stone,material,half,(low-start)*.476)
    face(p(x,start,.023),front,e,p(x,low,.023),dark,T.slab,d*.41,(low-start)*.41)
    if(!m)continue
    face(b,p(inner,start,.023),p(inner,low,.023),c,t.granite,T.dressedStone,d*.48,(low-start)*.48)
    face(front,p(x,start,.023),p(inner,start,.023),b,t.ink,T.slab)
  }
  const beam=(l,r,b,top,z,col,relief)=>{
    const e=p(l,b,z),f=p(r,b,z),g=p(r,top,z),h=p(l,top,z)
    if(relief&&m){
      const field={len:r-l,cols:last-first,q:(x,d)=>q(x+l,d)}
      pressedPanels(m,field,a.variant,b,top,z,Math.min(.212,z-.653))
    }else face(e,f,g,h,col,material,(r-l)*.48,(top-b)*.48)
    if(!m)return
    face(e,p(l,b,.023),p(r,b,.023),f,t.granite,T.slab)
    face(h,g,p(r,top,.023),p(l,top,.023),t.metal,T.metal)
    if(!relief){
      face(p(l,b,.023),e,h,p(l,top,.023),dark,T.slab)
      face(f,p(r,b,.023),p(r,top,.023),g,dark,T.slab)
    }
  }
  beam(left,right,low,high,d,stone,false)
  if(a.glazed)return
  const base=y+2*dy
  beam(left+2*half,right-2*half,base-.419,base+.562,d-.062,dark,true)
}
