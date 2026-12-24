import {add,at,basis,normal,scale} from './geo.js'
import {T,faceNormal} from './mesh.js'
import {browX,hasBrow,pitches} from './shire-roof-form.js'

const wood=0x554333,lead=0x545653
const directed=(axis,sign)=>[sign*axis[0],sign*axis[1]]

// A loft window is a sealed light over the highest occupied storey.
// Its shaded recess and projecting mullion remain at middle distance.
// The glass shader discards back faces, so u always faces outwards.
function casement(tile,p,u,y,w,h,shire,stone){
  const {base:m,near:n}=tile,q=basis(p,u)
  const paint=shire.frame,c=stone??paint
  const tex=stone?T.slab:T.wood
  const count=w>1.48?3:w>.867?2:1,step=(w-.116)/count
  m.panel(q(0,.017),u,y,w,h,scale(c,.52),tex)
  m.panel(q(0,.028),u,y+.024,w-.034,h-.05,paint,T.wood)
  for(let i=0;i<count;i++){
    const x=(i+.5-count*.5)*step
    m.panel(q(x,.039),u,y+.078,step-.061,h-.156,0x939500|((shire.seed+i*41)&255),T.pane)
    if(i)n.box(q(x-step*.5,.066),y+.031,.054,h-.061,.086,c,tex,u)
  }
  for(const side of pitches)n.box(q(side*(w*.5-.039),.052),y,.078,h,.116,c,tex,u)
  n.box(q(0,.073),y-.022,w+.105,.076,.181,c,tex,u,true)
  n.box(q(0,.062),y+h-.047,w+.08,.085,.148,c,tex,u,true)
  if(stone)n.box(q(0,.081),y+h+.028,w+.16,.048,.185,stone,T.slab,u)
}

function gableLights(tile,shire,y,trim){
  const {form:f,gableLight,seed}=shire
  if(f.row==='end')return
  const v=normal(f.u)
  for(const s of pitches){
    const axis=directed(v,-s),p=add(f.p,f.u,s*f.w)
    if(gableLight){
      const h=Math.min(1.07,f.rise*.324),w=Math.min(1.29,f.d*.47)
      casement(tile,p,axis,y+.286,w,h,shire,trim)
    }else if(seed%3){
      // Slit vents let the hayloft breathe without a new floor or door.
      const z=y+f.rise*.302,count=seed%3===1?1:3
      const q=basis(p,axis)
      for(let i=0;i<count;i++){
        const x=(i-(count-1)*.5)*.237
        tile.base.panel(q(x,.014),axis,z,.107,.308,0x37302a,T.louver)
        tile.near.box(q(x,.037),z+.299,.21,.067,.101,trim,T.slab,axis,true)
      }
    }
  }
}

function eyebrows(tile,shire,y,reserve){
  const {form:f}=shire,{count,half,lift}=f.brows
  const q=basis(f.p,f.u)
  for(const side of pitches)if(hasBrow(f,side)){
    for(let i=0;i<count;i++){
      const x=browX(f,i),u=directed(f.u,side)
      casement(tile,q(x,side*f.d),u,y,half*1.57,.747*lift-.233,shire)
      reserve(q(x,side*(f.d-.2)),u,2.18*half,.443)
    }
  }
}

// Lay the roof courses parallel to the eave. Only the last tile of a
// course is cut in a valley. A rectangular UV at the heel would turn
// every tile on the pitch towards the join.
function hood(m,edge,tip,heel,rear,side,skin,c,run,depth,width){
  const n=side<0?faceNormal(edge,tip,rear):faceNormal(edge,heel,rear)
  const s=skin===T.stoneTile?1:skin===T.clay?1/3.34:1/2.94
  const a=m.vertex(edge,n,0,0,skin,c),b=m.vertex(tip,n,0,width*s,skin,c)
  const d=m.vertex(heel,n,run*s,0,skin,c),e=m.vertex(rear,n,depth*s,width*s,skin,c)
  if(side<0)m.indices.push(a,b,e,e,d,a)
  else m.indices.push(a,d,e,e,b,a)
}

function gabledLight(tile,shire,d,y,style,skin,reserve){
  const {form:f,colour}=shire,{base:m,near:n}=tile
  const {x,side,z,half:w,height:h,peak,timber}=d
  const q=basis(f.p,f.u),u=directed(f.u,side),p=q(x,z*side)
  const atWindow=basis(p,u)
  const a=(x,z,h)=>at(atWindow(x,z),y+d.y+h)
  const wall=timber?wood:style.c,trim=timber?shire.frame:style.trim
  const finish=timber?T.siding:style.tex,edgeSkin=timber?T.wood:T.slab
  const run=z-d.foot,back=z-d.join,over=.148,e=w+.088
  const tip=a(0,over,h+peak),heel=a(0,-back,h+peak)
  reserve(atWindow(0,(over-back)*.5),u,e*2+.055,back+over+.069)
  const overlap=d.flush?0:.052
  m.panel(p,u,y+d.y-overlap,2*w,h+overlap,wall,finish,w*2,h)
  m.tri(a(-w,0,h),a(w,0,h),a(0,0,h+peak),wall,finish,w*2,peak)
  casement(tile,p,u,y+d.y+.087,2*w-.263,h-.186,shire,timber?undefined:style.trim)
  for(const s of pitches){
    const edge=a(s*e,over,h),end=a(s*e,-run,h)
    const cheek=a(s*w,0,0),top=a(s*w,0,h),foot=a(s*w,-run,h)
    m.tri(cheek,s>0?top:foot,s>0?foot:top,wall,finish,run,h)
    hood(m,edge,tip,end,heel,s,skin,colour,run+over,back+over,Math.hypot(e,peak))
    // Return the two projecting bargeboards to the stone or oak face.
    const low=a(s*e,over,h-.128),high=a(0,over,h+peak-.128)
    m.quad(low,high,tip,edge,trim,edgeSkin,e,.128)
    m.quad(low,edge,end,a(s*e,-run,h-.128),trim,edgeSkin,.128,run+over)
    n.quad(low,a(s*w,0,h-.128),a(0,0,h+peak-.128),high,wood,T.wood)
    n.quad(low,a(s*e,-run,h-.128),a(s*w,-run,h-.128),a(s*w,0,h-.128),wood,T.wood)
    // A thin strip of lead lines the valley and turns up the cheek.
    n.quad(a(s*e,-run-.055,h+.074),a(0,-back-.055,h+peak+.074),
      a(0,-back+.055,h+peak+.026),a(s*e,-run+.055,h+.026),lead,T.metal)
    n.quad(a(s*w,.008,.057),a(s*w,-run,h+.057),
      a(s*(w+.094),-run,h+.027),a(s*(w+.094),.025,.012),lead,T.metal)
    if(d.flush){
      // Close the short exposed tile return beside the cheek, from
      // the wall plate to the end of the interrupted gutter.
      m.quad(a(s*w,0,0),a(s*w,.157,.014-d.y),a(s*w,.157,-.091-d.y),
        a(s*w,0,-.056-d.y),wood,T.wood,.157,.17)
    }
  }
  n.beam(tip,heel,.051,scale(colour,1.26),T.slab,5,.05,'both')
}

export function roofLights(tile,shire,y,style,skin,reserve){
  gableLights(tile,shire,y,style.trim)
  if(shire.form.brows)eyebrows(tile,shire,y,reserve)
  for(const d of shire.openings)gabledLight(tile,shire,d,y,style,skin,reserve)
}

export function lightSkyline(shire,put,indices){
  const {form:f,colour}=shire,q=basis(f.p,f.u)
  for(const {x,side,z,half,y,height:h,peak,join,foot} of shire.openings){
    const a=(dx,dz,k,c=colour,skin=4)=>put(q(x+dx*side,dz*side),y+k,c,skin)
    const w=half+.088
    const l=a(-half,z,0,0x323537,78),r=a(half,z,0,0x323537,78)
    const b=a(-w,z+.148,h),c=a(w,z+.148,h)
    const p=a(0,z+.148,h+peak),m=a(0,join,h+peak)
    const e=a(-w,foot,h),v=a(w,foot,h)
    indices.push(l,r,c,c,b,l,b,c,p,l,b,e,r,v,c,b,p,m,m,e,b,c,v,m,m,p,c)
  }
}
