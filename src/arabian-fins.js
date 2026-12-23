import {at} from './geo.js'
import {T} from './surfaces.js'
import {facadeSpace} from './facade-space.js'

// The main front can be completely clear but coplanar with another
// building's shopfront. Survey the return just behind the corner too.
export function cornerClearance(f,w,blocks,reach){
  const q=(x,d=0)=>w.q(-d,-x)
  const u=[-w.out[0],-w.out[1]],out=[-w.u[0],-w.u[1]]
  return facadeSpace(f,{q,u,out,len:.126},blocks,reach).rise
}

// Each blade folds out of an opaque mullion. The inner edge remains at
// the glass, even on a tower where the leading edge sweeps to one side.
function flutes(w,start,form,paint,face,detail){
  const {q,len,cols,y,dy,levels}=w,step=len/cols
  const {trim,edge,ink}=paint,arch=form==='portal',wind=form==='fork'
  const mid=(levels+start)/2,quarter=Math.max(1,Math.round(cols*.23))
  for(let k=1;k<cols;k++){
    const side=k*2<cols?1:-1
    const shoulder=k===quarter||k===cols-quarter
    if((arch||wind)&&!shoulder&&(!wind||k%2))continue
    if(!arch&&!wind&&k%2===0)continue
    const p=(x,z,h)=>at(q(k*step+x,z),y+h*dy)
    const rail=(level,dx,radius,d)=>{
      const l=p(dx-radius,d,level),r=p(dx+radius,d,level)
      return [p(-.113,.184,level),l,r,p(.113,.184,level)]
    }
    const strip=(a,b)=>{
      face(a[1],a[2],b[2],b[1],trim,T.metal)
      face(a[0],a[1],b[1],b[0],edge,T.metal)
      face(a[2],a[3],b[3],b[2],ink,T.metal)
    }
    const foot=rail(start,0,shoulder?.438:.167,.714)
    const waist=rail(mid,arch||wind?0:-.727*side,wind&&shoulder?.471:.278,1.166)
    const cap=rail(levels,arch?.903*side:wind?0:.469*side,shoulder?.533:.232,.791)
    strip(foot,waist)
    strip(waist,cap)
    if(detail){
      face(...foot,ink,T.metal)
      face(...cap,trim,T.metal)
    }
  }
}

// The projecting courses are hung off the spandrels. Step the terraces
// back at each service floor and finish the top slab with a grazing light.
function courses(w,start,form,paint,face,detail){
  const {q,len,y,dy,levels}=w,{trim,edge,ink,lamp}=paint
  const ledge=form==='terrace'||form==='slope'
  const spacing=ledge?3:6
  const p=(x,d,h)=>at(q(x,d),y+h)
  for(let j=levels;j>start;j-=spacing){
    const top=j*dy-.043,low=top-.364
    const d=ledge?.718+.441*(1-j/levels):1.187
    const lit=j===levels||ledge&&(levels-j)%12===0
    const b=lit?top-.101:top
    const front=(h,t,c,m)=>face(p(0,d,h),p(len,d,h),p(len,d,t),p(0,d,t),c,m)
    front(low,b,ledge?trim:edge,T.metal)
    if(lit)front(b,top,lamp,T.tube)
    face(p(0,.026,low),p(len,.026,low),p(len,d,low),p(0,d,low),ink,T.metal)
    if(detail){
      face(p(0,.026,top),p(len,.026,top),p(len,d,top),p(0,d,top),edge,T.metal)
      for(const x of [0,len])face(p(x,.026,low),p(x,d,low),p(x,d,top),p(x,.026,top),trim,T.metal)
    }
  }
}

export function towerFins(w,start,form,paint,face,detail){
  if(form!=='terrace'&&form!=='slope')flutes(w,start,form,paint,face,detail)
  courses(w,start,form,paint,face,detail)
}
