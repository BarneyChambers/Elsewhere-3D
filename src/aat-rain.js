import {rainCatalog as ids,rainConcepts} from '../Elsewhere/src/rain.js'
import {add,at,clamp,dot,inShape,scale,segDist2} from './geo.js'
import {T} from './mesh.js'
import {runoff} from './wall-rain.js'

const mouth=.44

// Leave a real break through the parapet down to deck level. The ordinary
// coping remains continuous above this short lintel.
export function parapetOutlet(m,a,u,len,y,c){
  const piece=(l,r,h)=>m.box(add(a,u,(l+r)/2),y+h,r-l,.47-h,.144,c,T.plaster,u)
  piece(0,mouth-.146,0)
  piece(mouth-.146,mouth+.146,.229)
  piece(mouth+.146,len,0)
}

// Only attach to a low edge. Sections can be rotated to run across a
// narrow lot. An asymmetric saltbox has a raised first eave.
function eave(plan,w){
  const p=w.q(w.len/2)
  for(const part of plan.parts||[plan]){
    const [a,b,c,d]=part.ps
    if(Math.abs(dot(w.u,part.u))<.999)continue
    if(segDist2(p,a,b)<.0001){
      if(plan.shell?.shape==='saltbox'&&(!plan.parts||part===plan.parts[0]))
        return w.top+part.rise*(.29+.13*plan.shell.variation)
      return w.top
    }
    if(segDist2(p,c,d)<.0001&&plan.shell?.shape!=='skillion')return w.top
  }
}

function channel(n,w,h,x,wood,c){
  const {q,len}=w
  const material=wood?T.wood:T.metal
  const level=t=>h-.086+Math.min(.063,Math.abs(t-x)*.004)
  const profile=wood?[[.019,.037],[.139,-.068],[.259,.037]]:
    [[.019,.043],[.073,-.058],[.202,-.058],[.258,.043]]
  const point=(t,[d,y])=>at(q(t,d),level(t)+y)
  for(let i=1;i<profile.length;i++){
    const a=profile[i-1],b=profile[i]
    n.quad(point(0,a),point(len,a),point(len,b),point(0,b),c,material,len/2,.12)
  }
  const count=clamp(Math.ceil(len/1.57),2,10)
  for(let i=0;i<count;i++){
    const t=(i+.5)*len/count,y=level(t)
    n.tri(at(q(t,.021),y-.272),at(q(t,.021),y-.048),at(q(t,.229),y-.048),c,material)
    if(!wood){
      n.beam(at(q(t),y+.012),at(q(t,.282),y+.012),.012,0x515658,T.metal,4)
      n.beam(at(q(t,.253),y+.012),at(q(t,.281),y+.012),.029,0xb0b3a7,T.metal,6,.029,true)
    }
  }
}

// Open three-sided chute with a descending invert and a clear throat.
function chute(n,q,top,earth){
  const end=earth?.836:.318,c=earth?0x755038:0x676a62
  const p=(x,t,z)=>at(q(mouth+x,t),top+.015+z-.069*t)
  const sides=[[-.134,.123],[-.134,0],[.134,0],[.134,.123]]
  for(let i=1;i<sides.length;i++){
    const [x,h]=sides[i-1],[r,s]=sides[i]
    n.quad(p(x,-.173,h),p(x,end,h),p(r,end,s),p(r,-.173,s),c,earth?T.wood:T.metal)
  }
}

function vessel(tile,w,side,ground){
  const {q,len}=w,x=side===1?.37:len-.37,p=q(x,.459)
  const n=tile.near
  n.box(p,ground-.066,.621,.206,.621,0x777871,T.slab,w.u)
  n.pole(p,ground+.137,.782,.273,0x774d33,T.boards,9,.298)
  for(const y of [.181,.752,.925])n.pole(p,ground+y,.041,.306,0x323738,T.metal,9)
  n.pole(p,ground+.967,.008,.23,0x324845,T.dark,9)
  n.beam(at(p,ground+.836),at(q(x,.862),ground+.798),.042,0x707572,T.metal,5)
  tile.solid(p,p,ground,1,null,.31)
  return at(p,ground+.98)
}

export function rainDetail(tile,f,d,w,plan){
  const {q,len,index,top,y,front,mid,dw,windows,bay}=w,flat=d.roof==='flat'
  if(len<3.4||flat&&index!==0||!flat&&!plan.rise)return
  const h=flat?top:eave(plan,w)
  if(h===undefined)return
  const codes=rainConcepts(d)
  if(!codes.length)return
  const has=id=>codes.includes(String(id)),wood=has(ids.arris)
  const n=tile.near
  const chain=d.tradition==='japanese'
  const c=scale(wood?0x765037:chain?0x477968:has(ids.castIron)?0x3c4341:0x858988,1-.24*d.wear)
  const free=x=>(!front||Math.abs(x-mid)>dw*.5+.178)&&
    windows.every(b=>Math.abs(b.x-x)>b.w*.5+.078)
  const side=free(.138)?1:-1,x=side===1?.138:len-.138
  if(flat)chute(n,q,h,d.cover==='earth')
  else channel(n,w,h,x,wood,c)
  if(!free(x)||flat&&!has(ids.downspout))return
  const p=q(x,.207),ground=tile.h(p)
  if(ground>h-1.5)return
  if(chain){
    const count=clamp(Math.round((h-ground)/.24),6,28)
    n.pole(p,ground,h-ground-.097,.018,c,T.metal,4)
    for(let i=0;i<count;i++)n.pole(p,ground+(i+.35)*(h-ground-.165)/count,.103,.033,c,T.metal,5,.092,false)
    runoff(tile,w,x,h-.097,.207,d.foundation)
    return
  }
  const head=has(ids.head),outlet=flat?q(mouth,.283):q(x,.162)
  const start=h-(head?.432:.286)
  if(head){
    n.pole(outlet,h-.314,.204,.065,c,T.metal,6,.176,false)
    n.pole(outlet,h-.118,.041,.188,c,T.metal,6,.188,false)
  }
  n.beam(at(outlet,h-(head?.314:.131)),at(p,start),.055,c,T.metal,6)
  const bx=side===1?.37:len-.37,bp=q(bx,.459)
  const collect=has(ids.rainBarrel)&&!bay&&!front&&len>4.3&&
    !windows.some(b=>Math.abs(b.x-bx)<b.w/2+.305&&b.level===0)&&
    Math.abs(tile.h(bp)-ground)<.112&&!tile.blocks?.some(b=>b!==f&&b.tags.building&&inShape(bp,b))
  const toe=q(x,.391)
  const shoe=collect?vessel(tile,w,side,ground):at(toe,tile.h(toe)+.069)
  runoff(tile,w,x,start,.391,d.foundation,collect)
  const base=shoe[1]+.136
  n.pole(p,base,start-base,.053,c,T.metal,6)
  n.beam(at(p,base),shoe,.053,c,T.metal,6)
  const joints=clamp(Math.ceil((start-base)/2.74),1,7)
  for(let j=0;j<joints;j++){
    const z=base+(j+.5)*(start-base)/joints
    if(has(ids.castIron)){
      n.pole(p,z,.118,.066,c,T.metal,7,.085)
      n.pole(p,z+.117,.029,.092,c,T.metal,7)
    }else n.pole(p,z,.082,.071,c,T.metal,6)
    n.beam(at(q(x),z+.04),at(p,z+.04),.025,c,T.metal,4)
  }
}
