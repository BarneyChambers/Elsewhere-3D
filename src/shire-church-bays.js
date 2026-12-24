import {dot} from './geo.js'
import {T} from './surfaces.js'

// Set out the nave from the actual door and tower. Keeping both jambs
// of the porch fixed lets the two sides have different bay counts when
// the atlas moves a doorway away from a garden path or a street corner.
export function parishBays(hall,wall){
  const {out,len,front,mid,dw}=wall
  const {width,sign,s}=hall.tower
  const end=Math.abs(dot(out,hall.u))>.99
  const west=end&&dot(out,hall.u)*sign>0
  const piers=[],bays=[]
  function pier(x,corner=false,tower=false){
    const b=corner?.563:tower?.921:.793
    if(front&&Math.abs(x-mid)<dw*.5+b*.5+.344)return
    piers.push({x,b,corner,tower})
  }
  function bay(lo,hi,central=false){
    const step=hi-lo
    if(step<2.79)return
    const x=(lo+hi)*.5
    const span=Math.min(central?3.736:2.518,step-1.68)
    const lights=central&&span>=3.52?3:span>=2.26?2:1
    const gap=.201,w=Math.min(lights===1?1.342:1.185,(span-gap*(lights-1))/lights)
    const full=w*lights+gap*(lights-1)
    const entries=[]
    for(let i=0;i<lights;i++)entries.push(x+(i-(lights-1)*.5)*(w+gap))
    bays.push({k:bays.length,x,w,full,entries,gap})
  }
  const start=.292,finish=len-start
  pier(start,true)
  if(west&&!front&&len>7.9){
    const span=width*.5-.158*s
    const left=len*.5-span,right=len*.5+span
    pier(left,false,true)
    pier(right,false,true)
    bay(start,left)
    bay(left,right,true)
    bay(right,finish)
  }else if(end&&!front&&len>10.9){
    const left=(len-5.662)*.5,right=len-left
    pier(left)
    pier(right)
    bay(start,left)
    bay(left,right,true)
    bay(right,finish)
  }else{
    function row(l,h){
      const count=Math.min(9,Math.max(1,Math.round((h-l)/(end?4.41:4.715))))
      for(let i=0;i<count;i++){
        const a=l+(h-l)*i/count,b=l+(h-l)*(i+1)/count
        if(i)pier(a)
        bay(a,b)
      }
    }
    if(front){
      const left=mid-1.897,right=mid+1.897
      if(left>start+1.3){
        row(start,left)
        pier(left)
      }
      if(right<finish-1.3){
        pier(right)
        row(right,finish)
      }
    }else row(start,finish)
  }
  pier(finish,true)
  return {end,west,piers,bays}
}

// One glass quad per light, per occupied storey. Wall lining, hits,
// boarding and shattering all consume the same slots. The mullion is
// real masonry. Breaking a light never leaves a bar across its opening.
export function parishOpenings(tile,hall,wall,interior,stairs,glazing){
  const {q,u,index,flip,y,top,levels,dy,windows}=wall
  const {bays}=parishBays(hall,wall)
  const axis=flip===1?u:[-u[0],-u[1]]
  for(let level=0;level<levels;level++){
    const high=level===levels-1
    const cuts=level===0?interior?.holes:stairs?(stairs.windows[level][index]??=[]):null
    if(cuts)glazing.levels[level]=cuts
    const floor=y+dy*level
    for(const bay of bays){
      const {k,entries,w}=bay
      const b=level?.515:.815
      const headroom=high?(entries.length>1?1.596:1.431):.145
      const head=Math.min(top-headroom,floor+dy-.155,floor+(stairs?.ceiling||2.92)-.122)
      const base=floor+b,h=head-base
      if(h<.595)continue
      for(const [j,x] of entries.entries()){
        const jewel=hall.panes[(k+index+j)%hall.panes.length]
        windows.push({x,w,h,base,k,level,jewel})
        if(cuts){
          cuts.push({x,w,b,h,slot:tile.glass.n})
          tile.glass.panel(q(x,.053),axis,base,w,h,jewel,T.lancet)
        }else tile.base.panel(q(x,.053),axis,base,w,h,jewel,T.glass)
      }
    }
  }
}
