import {T} from '../surfaces.js'
import {TAU,scale} from '../geo.js'

const sides=[-1,1],cream=0xffefce,bronze=0xc09759,glow=0xffd789
const enamel=[0x378789,0xcb783e,0xe2b448,0x446d8c,0x498464]

// The service towers use the end plant rooms already standing beside
// the two glasshouses. Open sides expose the crossed ventilation baffles.
function windTower(k,x,r,style){
  const {block,face,pt}=k,{stone,trim,accent}=style
  const start=1.73,middle=start+r*1.18,top=middle+r*1.62
  block(x,0,start,1.62*r,1.62*r,middle-start,stone,T.ashlar)
  block(x,0,middle-.193,1.91*r,1.91*r,.213,accent,T.azulejo)
  block(x,0,top,1.95*r,1.95*r,.266,stone,T.ashlar)
  block(x,0,top+.266,1.784*r,1.784*r,.159,trim,T.seam)
  const edge=r*.793,point=(i,j,h)=>pt(x+i*edge,j*edge,h)
  for(const i of sides){
    face(point(i,-1,middle),point(-i,1,middle),point(-i,1,top),point(i,-1,top),scale(stone,.72),T.limewash)
    for(const j of sides){
      const cx=x+i*edge,z=j*edge
      block(cx,z,middle,.147*r,.147*r,top-middle,stone,T.ashlar)
      if(!k.n)continue
      for(const h of [middle+.191,top-.23]){
        k.n.beam(pt(cx-.37,z,h),pt(cx+.37,z,h),.058,trim,T.wood,4)
        k.n.beam(pt(cx,z-.37,h),pt(cx,z+.37,h),.058,trim,T.wood,4)
      }
    }
  }
}

// The coloured shell wraps the plant at the end of the emergency
// building. Keep both the pad and the approach to it completely clear.
function hospitalPlant(k,style){
  const {w,d,block,pt,face}=k,{trim,stone}=style
  const x=-w*.314,W=w*.187,D=d*.513,base=6.83,height=Math.min(4.75,.563*W)
  const r=height*.327,mid=base+height*.494
  block(x,0,base,W,D,height,trim,T.louver)
  block(x,0,base+height,W+.063,D+.076,.219,stone,T.ashlar)
  for(const side of sides){
    const z=side*(D*.5+.039)
    const plaque=(b,t,width,depth,c,skin)=>{
      const p=(a,h)=>pt(x+a*width,z+side*depth,h)
      face(p(-1,b),p(1,b),p(1,t),p(-1,t),c,skin)
    }
    plaque(mid-r*1.348,mid+r*1.348,r*1.35,0,0x275b71,T.wallTile)
    plaque(mid-r,mid+r,r*.312,.026,cream,T.tube)
    plaque(mid-r*.312,mid+r*.312,r,.041,cream,T.tube)
    const end=(dz,h,offset=0)=>pt(x+side*(W*.5+offset),dz*D,h)
    const lower=base+.251,upper=base+height-.216
    face(end(-.381,lower,.047),end(.381,lower,.047),end(.381,upper,.047),end(-.381,upper,.047),stone,T.screen,14,6)
    face(end(-.46,upper,.059),end(.46,upper,.059),end(.46,upper+.133,.059),end(-.46,upper+.133,.059),glow,T.tube)
    if(k.n)for(let i=-2;i<=2;i++)k.n.beam(end(i*.193,lower,.074),end(i*.193,upper,.074),.064,stone,T.ashlar,4)
    for(const a of sides){
      block(x+a*(W*.5-.179),side*(D*.5-.211),base,.332,.458,height,stone,T.ashlar)
      if(k.n)for(let i=1;i<5;i++){
        const dx=r*1.354+(W*.5-r*1.354-.317)*i/5
        k.n.box(k.q(x+a*dx,z),k.top+base+.063,.081,height-.11,.162,bronze,T.brass,k.u)
      }
    }
  }
}

// Screen the base of the children's lantern or the observatory drum,
// keeping a gap beneath the instrument slit and its projecting telescope.
function drumScreen(k,style){
  const {w,d,pt,face}=k
  const school=style.id==='observatory'
  const s=school?Math.min(1.15,d/17,w/30):1
  const r=school?5.55*s:Math.min(w/9,d*.28,5.55),x=w*(school?-.24:.297)
  const count=16,top=(school?2.813:3.281)*s
  const point=(i,h,t)=>pt(x+r*t*Math.cos(i*TAU/count),r*t*Math.sin(i*TAU/count),h)
  for(let i=0;i<count;i++){
    const width=school?1.024:1.069
    const panel=(b,t,R,c,skin,repeat)=>face(point(i,b,R),point(i+1,b,R),point(i+1,t,R),point(i,t,R),c,skin,repeat,4)
    panel(.231*s,top,width,school?style.trim:enamel[i%5],T.screen,3)
    panel(top,top+.143,width+.004,school?bronze:cream,T.enamel,1)
    if(!k.n)continue
    k.n.beam(point(i,.077,width),point(i,top+.198,width),.077,style.stone,T.ashlar,5)
  }
}

function arts(k,style){
  const {w,d,block,pt,face}=k
  if(style.id==='ateliers'){
    const step=Math.min(w*.84,51)/5
    for(let i=0;i<5;i++){
      const x=step*(i-2),top=2.73+2.41+(i%2?.61:0)
      block(x,0,top,step*.141,d*.627,.317,enamel[i],T.enamel)
      for(const sign of sides){
        const edge=(a,b)=>pt(x+a*step,sign*(d*.32+.019),b)
        face(edge(-.481,2.114),edge(.481,2.114),edge(.073,top-.117),edge(-.073,top-.117),enamel[i],T.screen,7,4)
      }
    }
    return
  }
  const s=Math.min(w/41,d/17,1.12),length=w*.347
  for(const side of sides){
    const x=-.166*w+side*(length*.5-.176)
    for(let i=-2;i<=2;i++){
      const z=i*d*.12,h=2.1+3.156*s*Math.sqrt(1-(i*.387)**2)
      block(x,z,0,.327,d*.119,h,style.stone,T.ashlar)
      block(x,z,h,.338,d*.119,.229,style.trim,T.azulejo)
    }
  }
}

// Keep the survey landmark and all of its original collision rectangles.
// The outer courses sit on the wall edge and leave the deck walkable.
export function campusRoof(course,model,style){
  // Use identical stations at both distances. Reconstructing box corners
  // after rotating their centre can lose precision on an oblique site.
  const block=(x,z,h,w,d,r,c,t)=>course.tiers(x,z,[[h,w,d],[h+r,w,d,c,t]])
  const k={...course,block}
  const {w,d}=k
  if(model){
    // Every third side of a 24-sided drum agrees with the octagonal
    // distant mesh, even where the shell has an illuminated collar.
    model.draw({...k,drum:(x,z,bands,n)=>k.drum(x,z,bands,n===16?24:n)})
    if(style.id==='botanical')for(const a of sides)windTower(k,w*.413*a,Math.min(w*.042,d*.121,2.56),style)
    else if(style.id==='emergency')hospitalPlant(k,style)
    else if(style.id==='observatory'||style.id==='children')drumScreen(k,style)
    else arts(k,style)
  }
  for(const side of sides){
    block(0,side*(d*.5-.097),-.008,w-.032,.161,.309,style.trim,T.slab)
    block(side*(w*.5-.097),0,-.008,.161,d-.36,.309,style.trim,T.slab)
    const z=side*(d*.5-.062),width=w*.187
    for(const end of sides){
      const x=end*(w*.5-width*.5-.024)
      block(x,z,.298,width,.074,.55,style.stone,T.ashlar)
      block(x,z,.842,width,.074,.089,glow,T.brass)
    }
  }
}
