import {roll,scale} from './geo.js'
import {T} from './surfaces.js'
import {castCore} from './russian-cores.js'
import {crossWalls,insulatedOutline} from './russian-reveals.js'
import {windowStyles} from './horizon-windows.js'
import {facadeSpace,projection} from './facade-space.js'

export const estateApartment=q=>q?.region==='ru'&&
  (q.form==='slab'||q.form==='walkup'||q.form==='point')

// Thin gaps between parcels can hide just the foot of a taller block.
// Keep the whole stack above the shorter roof and its allowance for grade.
// The host's own returns still constrain it all the way to the eaves.
export function exposedFloor(f,w,blocks){
  if(w.gap>=1.206||w.levels<5||!blocks?.length)return 0
  const {rise}=facadeSpace(f,w,blocks,2.15)
  if(!rise)return 0
  const level=Math.ceil((rise+.285)/w.dy)
  if(level>=w.levels||projection(f,w,[])<2.15)return 0
  return level
}

const mosaic=[0x874a39,0x437f83,0x955947,0x7e8d97,0xac8854,0x4b738e,0x808964,0x557268]
// Use the same bay grid as buildings.js in the distant and street meshes.
// Each street shares a series. Its floor count, material, repairs and
// alterations to individual balconies still belong to the surveyed lot.
export function estatePlan(a,w,d,exposed=0){
  const {cols,len,levels,index,gap}=w,{form}=a.quarter
  const point=form==='point',slab=form==='slab',end=index%2===1
  const seed=(a.seed+index*1999)>>>0,series=(a.block>>>4)%8
  const renewed=!!d?.renovated
  const early=!point&&(d?d.year<1970:series<3)
  const masonry=d?.structure==='masonry'||a.tex===T.ashlar||a.tex===T.brick
  const wear=d?.wear??(.13+roll(seed,1)*.23)
  const juliet=d?.balcony==='juliet'
  const loggia=!early&&!juliet&&(point||slab||series%3!==1)
  const accent=mosaic[series],concrete=scale(a.trim,.949-wear*.237)
  const step=len/cols,start=Math.max(exposed,w.front&&w.store?2:1)
  const stacks=[]
  // Adjacent estates share the intervening space. Leave a strip for
  // coping and the downpipe at either end, including the folded returns.
  const depth=Math.min((exposed?2.15:gap)*.464,juliet?.281:point?1.012:early?.681+.029*series:.822+.041*(series%5))
  function stack(first,run=1){
    const last=first+run
    const left=first*step+(first===0?.337:.163),right=last*step-(last===cols?.337:.163)
    stacks.push({first,last,left,right,width:right-left,x:(left+right)*.5,depth})
  }
  if(cols>1&&start<levels&&d?.balcony!=='none'&&depth>=(juliet?.25:.559)){
    if(end){
      if(point&&cols>=4)stack(Math.floor((cols-1)*.5),cols>=6&&series%2?2:1)
    }else if(cols>=5){
      const run=!early&&!juliet&&cols>=7&&(slab||point||series%2)?2:1
      const stepIn=cols>=2*run+4&&series%3!==1?1:0
      stack(stepIn,run)
      if(slab&&cols>=13){
        const i=Math.floor(cols*.307)
        stack(i)
        stack(cols-i-1)
      }
      stack(cols-stepIn-run,run)
    }else{
      stack(index===0||series%2?0:cols-1)
    }
  }
  // A vertical run of recessed landing windows terminates in a louvred
  // vent box. It sits entirely on the street side of the roof edge.
  let stair
  if(!index&&levels>2&&cols>=3&&gap>.795){
    const span=cols%2?step:step*2
    const width=span-.378,mid=len*.5
    if(stacks.every(b=>b.right<=mid-width*.5||b.left>=mid+width*.5)){
      const rise=w.pitched?0:point?1.41+.157*(series%4):slab?.843+.163*(series%3):.651
      stair={mid,width,left:mid-width*.5,right:mid+width*.5,rise,projection:Math.min(.441*gap,point?.799:.631)}
    }
  }
  const plan={point,slab,early,masonry,loggia,renewed,wear,accent,concrete,juliet,seed,series,step,stacks,start,stair}
  crossWalls(a,w,plan,exposed)
  return plan
}

// Broad faces only. Each projecting stack has the same returns, top and
// depth as its detailed wall, with the panorama's lit apartment material.
export function estateOutline(a,w,base,height,d,quad,exposed=0,cap){
  const {q,levels}=w
  const plan=estatePlan(a,w,d,exposed)
  const {stacks,concrete,accent,start,stair,seed,loggia,juliet}=plan
  insulatedOutline(w,plan,base,height,quad,cap)
  const top=base+height,bottom=base+height*start/levels-.12
  // The tops of the two returns already supply all four corners of a
  // weather cap. Reuse them for the lid, even on an exposed upper floor.
  const returns=(bay,z,low,high,c,closed)=>{
    const back=bay.cheeks||bay
    const face=x=>quad(q(back[x]),q(bay[x],z),low,high,back.colour??c)
    const l=face('left'),r=face('right')
    if(closed)cap?.(l,r)
  }
  for(const b of stacks){
    const {left,right,depth:z}=b
    const style=loggia&&!juliet?windowStyles.loggia:windowStyles.balcony
    const high=top+(juliet?0:.028)
    quad(q(left,z),q(right,z),bottom,high,b.infill?scale(b.infill,1.293):scale(accent,1.31),6,{style,seed:seed+b.first,cols:b.last-b.first,start})
    returns(b,z,bottom,high,scale(concrete,.791),!juliet)
  }
  if(plan.core){
    castCore(w,plan,base,top,quad,cap)
    return stair
  }
  if(!stair)return
  const {left,right,rise,projection:z}=stair
  const low=base+height/levels+(w.front&&w.store?.34:0)
  returns(stair,z,low,top+rise,scale(accent,.696),rise>0)
  quad(q(left,z+.014),q(right,z+.014),top-.305,top+rise,accent)
  const cols=Math.max(1,Math.round((right-left)*w.cols/w.len))
  quad(q(left,.125),q(right,.125),low,top-.305,accent,6,{style:windowStyles.landing,seed,cols,start:1,end:levels-.1})
  return stair
}
