import {add,at,dot,hash,normal,scale,sub} from './geo.js'
import {faceNormal,T} from './mesh.js'
import {timberPaint} from './russian-verges.js'

const chalk=0xe5d9ba,iron=0x485254
const enamel=[0x457064,0x3c5e6d,0x7e4940,0x4b6554]
const lead=[0x778786,0x627678,0x516767,0x596f81]

export function loftFinish(finish,a){
  const timber=a.quarter.form==='cottage'
  const paint=timber?timberPaint(a.block,a.seed):enamel[(a.block>>>7)&3]
  finish.dormer=loftWindow
  finish.casework=timber?paint:scale(a.trim??chalk,.95)
  finish.sheet=timber||finish.skin===T.clay?paint:lead[(a.block>>>5)&3]
  finish.carved=timber
}

// Both the single light and the wider pair have their own little folded
// iron roof. Cut the valleys on the parent pitch, including the projecting
// ends of the bargeboards. The top still meets the surveyed ridge return.
function profile(d){
  const {u,out,edge,apex,half:w,slope}=d
  const face=dot(normal(u),out)<0?[-u[0],-u[1]]:u
  const h=edge-.067,peak=edge+apex,e=w+.081
  const lip=h-(peak-h)*.081/w
  return {face,h,peak,e,lip,end:-lip/slope-.022,back:-d.returnAt-.022}
}

function loftWindow(tile,d,y,tex,colour,decor,plan){
  const {p,u,out,half:w,edge,slope}=d,{face,h,peak,e,lip,end,back}=profile(d)
  const {sheet,casework:paint,carved}=plan.finish
  const m=tile.base,n=tile.near,base=y+d.y0
  const q=(x,z)=>add(add(p,face,x),out,z)
  const pt=(x,z,b)=>at(q(x,z),base+b)
  const lining=carved?paint:scale(sheet,.72)
  m.panel(p,face,base-.038,2*w,h+.038,lining,carved?T.siding:T.seam)
  m.tri(pt(-w,0,h),pt(w,0,h),pt(0,0,peak),lining,T.wood)
  // A pane keeps its original size, facing, curtain sample and light
  // roll, even if the roof happens to run against the street direction.
  const count=d.wide&&w>1.02?2:1,glass=(2*w-.361)/count-.056
  const seed=hash(Math.round(p[0]*11)+'/'+Math.round(p[1]*11),tile.seed)
  for(let i=0;i<count;i++){
    const x=(i-(count-1)*.5)*(glass+.058),mid=add(p,u,x)
    m.panel(add(mid,out,.018),face,base+.092,glass+.047,edge-.184,chalk,T.woodwork)
    m.panel(add(mid,out,.032),face,base+.154,glass-.09,edge-.302,0x939500|((seed+i*47)&255),T.pane)
    n.panel(add(mid,out,.049),face,base+.135,.041,edge-.26,chalk,T.woodwork)
  }
  m.panel(q(0,.067),face,base+.041,2*w-.115,.063,chalk,T.slab)
  n.quad(pt(-w,.145,.063),pt(w,.145,.063),pt(w,.022,.115),pt(-w,.022,.115),sheet,T.metal)
  n.panel(q(0,.145),face,base+.034,2*w,.032,iron,T.metal)
  const tip=pt(0,.158,peak),rear=pt(0,back,peak),lipHeight=.092
  for(const sign of [-1,1]){
    const x=sign*w,outer=sign*e,corner=pt(outer,.158,lip),heel=pt(outer,end,lip)
    const head=pt(x,0,h),toe=pt(x,-h/slope,h)
    m.tri(pt(x,0,-.038),sign<0?head:toe,sign<0?toe:head,lining,carved?T.siding:T.seam)
    // The standing seams drain from the ridge to the painted edge.
    // Reverse the winding on the other side of the same fold.
    // Shorten the UVs at the cheek. The back of the sheet meets the
    // pitch on a diagonal, and a square UV would kink each standing seam.
    const normal=sign<0?faceNormal(heel,corner,tip):faceNormal(corner,heel,rear)
    const length=Math.hypot(peak-lip,e)/2.56
    const a=m.vertex(corner,normal,0,0,T.seam,sheet),b=m.vertex(tip,normal,0,length,T.seam,sheet)
    const c=m.vertex(rear,normal,(.158-back)/2.72,length,T.seam,sheet)
    const k=m.vertex(heel,normal,(.158-end)/2.72,0,T.seam,sheet)
    if(sign<0)m.indices.push(a,b,c,c,k,a)
    else m.indices.push(a,k,c,c,b,a)
    const fold=(mesh,a,b,c,d,paint,tex)=>{
      if(sign<0)mesh.quad(a,b,c,d,paint,tex)
      else mesh.quad(b,a,d,c,paint,tex)
    }
    const low=pt(outer,.158,lip-lipHeight),high=pt(0,.158,peak-lipHeight)
    fold(m,low,high,tip,corner,chalk,T.woodwork)
    fold(m,corner,heel,pt(outer,end,lip-lipHeight),low,paint,T.metal)
    fold(n,high,low,pt(x,0,h-lipHeight),pt(0,0,peak-lipHeight),paint,T.wood)
    fold(n,low,pt(outer,end,lip-lipHeight),pt(x,-h/slope,h-lipHeight),pt(x,0,h-lipHeight),paint,T.wood)
    fold(n,pt(x,.012,.06),pt(x,-h/slope,h+.039),pt(outer,-h/slope,h-.042),pt(outer,.056,-.02),iron,T.seam)
    n.panel(q(sign*(w-.067),.05),face,base,.091,h,paint,T.woodwork)
    n.panel(q(sign*(w-.067),.077),face,base+h-.185,.151,.176,chalk,T.woodwork)
  }
  const spring=h+.016
  if(carved){
    // Alternating cut boards echo the radiating fan on the main gable.
    const fan=t=>pt(t*w,.059,spring+(peak-h-.09)*(1-Math.abs(t)))
    for(const j of [-.61,0,.61])n.tri(pt(0,.059,spring),fan(j+.145),fan(j-.145),chalk,T.woodwork)
  }else{
    const s=(peak-spring)*.574
    n.quad(pt(-.178,.053,spring+s*.57),pt(0,.053,spring),pt(.178,.053,spring+s*.57),
      pt(0,.053,spring+s),chalk,T.woodwork)
  }
  m.panel(q(0,.083),face,base+h-.041,2*w,.05,chalk,T.woodwork)
}

// Join the bargeboard projection directly to the wall at distance. All
// eight corners come from the walking mesh, including both valley ends.
export function dormerOutline(d,finish,put,indices,origin){
  const {p,out,half:w}=d,{face,peak,e,lip,end,back}=profile(d)
  const point=(x,z,y,c,kind)=>put(add(add(p,face,x),out,z),d.y0+y,c,kind)
  // An origin can trail the eye by 222 m on both axes. Cull a back
  // face only with a further 150 m of clearance along its own normal.
  const eye=sub(origin,p),front=dot(eye,out)>-470,x=dot(eye,face)
  const l=(front||x<470)&&point(-w,0,-.038,0x2b3941)
  const r=(front||x>-470)&&point(w,0,-.038,0x2b3941)
  const a=point(-e,.158,lip,chalk),b=point(e,.158,lip,chalk)
  const top=point(0,.158,peak,finish.casework)
  const sheet=(x,z,y)=>point(x,z,y,finish.sheet,4)
  const c=sheet(-e,end,lip),f=sheet(e,end,lip),backTop=sheet(0,back,peak)
  if(front)indices.push(l,r,b,b,a,l,a,b,top)
  if(x<470)indices.push(l,a,c)
  if(x>-470)indices.push(r,f,b)
  indices.push(a,top,backTop,backTop,c,a,top,b,f,f,backTop,top)
}
