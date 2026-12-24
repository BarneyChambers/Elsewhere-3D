import {add,at,basis,dir,dist,hash,lerp,middle,normal,random,scale,sub,TAU,unit} from './geo.js'
import {T} from './surfaces.js'
import {tree} from './flora.js'
import {shireTreeMode} from './planting.js'
import {shireBoundary} from './shire-boundaries.js'
import {borderPlants,flower} from './shire-planting.js'

const roots=['potato','onion','leek','carrot','cabbage','beetroot','parsnip']
const greens=[0x70893b,0x536b28,0x718756,0x668334,0x849748,0x597242]
const sides=[-1,1],willow=0x87623f

function beanFrame(tile,p,u,w,r){
  const q=basis(p,u),n=tile.near,count=Math.ceil(w/.523)
  const tip=x=>at(q(x,0),tile.h(q(x,0))+1.524)
  const left=tip(-w*.5),right=tip(w*.5)
  tile.base.beam(left,right,.025,willow,T.wood,4,.015)
  for(let i=0;i<=count;i++){
    const x=w*(i/count-.5)
    const centre=tile.h(q(x,0))+1.605
    const legs=i===0||i===count?tile.base:n
    for(const s of sides){
      const a=q(x,s*.286),b=q(x,-s*.042),y=tile.h(a)+.065
      legs.beam(at(a,y),at(b,centre),.017,willow,T.wood,5,.012)
      const c=r.pick(greens)
      for(let j=0;j<4;j++){
        const start=lerp(a,b,j*.187)
        const leaves=j===1&&i%2===0?tile.base:n
        leaves.panel(start,u,y+j*.281,.418,.603,c,T.ivy)
        if(j===2&&i%2)flower(n,add(start,normal(u),-.063),u,y+.773,.044,0xed624d,r)
      }
    }
    n.pole(q(x,0),centre-.143,.083,.038,0xad8b4d,T.knit,4)
  }
  tile.solid(q(-w*.5,0),q(w*.5,0),Math.min(left[1],right[1])-1.596,1.667,null,.096)
  tile.solids.at(-1).garden=true
}

function rosette(n,p,y,r,c,high){
  const start=r(0,TAU)
  for(let j=0;j<6;j++){
    const u=dir(j*2.4+start),v=normal(u)
    const l=high?r(.048,.115):r(.117,.183),lift=high?r(.171,.359):r(.097,.195)
    const a=add(p,u,l),b=add(p,u,l*.517),w=high?.033:.068
    n.quad(at(p,y),at(add(b,v,w),y+lift*.617),at(a,y+lift),at(add(b,v,-w),y+lift*.528),
      scale(c,j%2?.89:1.157))
  }
}

function kitchenBed(tile,f,centre,u,span,r,index,beans){
  const v=normal(u),q=basis(centre,u)
  const {base:m,near:n}=tile
  const side=.412,soil=r.pick([0x574432,0x65513c,0x61462e])
  const sections=Math.ceil(span/1.64)
  for(let j=0;j<sections;j++){
    const p=q(span*((j+.5)/sections-.5),0)
    m.drape(tile,p,u,.07,span/sections+.007,side*2,soil,T.gravel,.916,.53)
    for(const s of sides){
      const a=add(p,v,s*side),lo=add(a,u,-span/sections*.5),hi=add(a,u,span/sections*.5)
      const x=tile.h(lo)+.048,z=tile.h(hi)+.048
      m.beam(at(lo,x),at(hi,z),.073,willow,T.wood,4)
      n.pole(lo,x-.117,.239,.04,0x795637,T.wood,5)
    }
  }
  for(const s of sides){
    const a=q(s*span*.5,-side),b=q(s*span*.5,side)
    n.beam(at(a,tile.h(a)+.051),at(b,tile.h(b)+.051),.064,willow,T.wood,4)
  }
  const crop=beans?'runner':r.pick(roots)
  const high=crop==='leek'||crop==='onion'||crop==='carrot'
  if(beans)beanFrame(tile,centre,u,span-.213,r)
  else{
    const color=r.pick(greens)
    const count=Math.floor(span/.36)
    for(let j=0;j<count;j++)for(const s of sides){
      const p=q(span*((j+.5)/count-.5),s*.18+r(-.033,.033))
      const y=tile.h(p)+.061
      m.panel(p,u,y,.481,high?.438:.315,color,T.weeds)
      rosette(n,p,y,r,color,high)
    }
  }
  // Use the normal search, picking, regrowth and save paths. Per-bed
  // keys stay the same as the plot moves between adjacent sectors.
  const point=q(0,beans?.317:0)
  tile.loot(f.id+'/bed'+index,point,tile.h(point)+(beans?.774:.331),'crops',
    beans?'Bean frame':'Kitchen garden',null,{gathering:crop})
}

function rearGarden(tile,f,p,r){
  const [a,b,c]=f.p,w=dist(a,b),d=dist(b,c),u=unit(sub(b,a))
  const q=basis(p,u)
  if(f.shire.kind==='vegetables'&&w>4.5&&d>=4.09){
    const span=Math.min(w-1.467,5.152)
    const beds=Math.min(3,Math.max(1,Math.floor((d-1.108)/1.49)))
    const beans=d>5.2&&r()<.609
    for(let i=0;i<beds;i++){
      const a=i-(beds-1)*.5
      kitchenBed(tile,f,q(0,a*1.55),u,span,r,i,beans&&i===beds-1)
    }
  }else if(w>4.81&&d>=2.29){
    const side=r()<.5?-1:1
    borderPlants(tile,q(side*(w*.5-.706),-.191),normal(u),d-1.379,r,false)
  }
}

export function shireGarden(tile,f){
  const {kind}=f.shire
  if(kind==='boundary')return shireBoundary(tile,f)
  // The terrain pass paves the surveyed apron right up to the sill.
  if(kind==='forecourt')return
  const p=kind==='tree'?f.p[0]:middle(f.p[0],f.p[2])
  if(!tile.owns(p))return
  if(kind==='tree'){
    const mode=shireTreeMode(f),apple=mode==='shireApple'
    if(tree(tile,p,f.id,+f.tags.height,mode,apple,false,null,f.shire.toWater)&&apple){
      const fruit=add(p,dir(hash(f.id,tile.seed)*.001),.586)
      tile.loot(f.id+'/windfall',fruit,tile.h(fruit)+.34,'crops','Apple tree',null,{gathering:'apple'})
    }
    return
  }
  const r=random(hash(f.id,tile.seed))
  if(kind==='border'){
    const [a,b]=f.p
    borderPlants(tile,p,unit(sub(b,a)),dist(a,b),r,true)
  }else rearGarden(tile,f,p,r)
}
