import {at,bounds,clamp,hash,hits,ringsIntersect,roll,scale} from './geo.js'
import {T} from './mesh.js'

// All coordinates are (distance along this particular wall, distance out,
// absolute height). Reuse the actual cut list, including omitted windows,
// instead of laying a second grid across a garage or the entrance.
const iron=0x33393b
const sides=[-1,1]

export function clearance(tile,f,{q,len,front}){
  // Include both returns. Checking isolated points here would miss a
  // narrow neighbouring wing crossing the middle of a gallery.
  const d=front?1.32:.75
  const apron=[q(.08,.02),q(len-.08,.02),q(len-.08,d),q(.08,d)]
  const box=bounds(apron)
  if(f.p.length>4&&ringsIntersect(apron,f.p))return false
  return !tile.blocks?.some(b=>b.id!==f.id&&b.tags.building&&hits(box,b.box)&&ringsIntersect(apron,b.p))
}

// Exposed pier intervals common to all storeys. Window cheeks, the door
// jambs and a shop's wider display case each take their own allowance.
function piers(w,holes){
  const cuts=[]
  for(const h of holes)if(h.door)cuts.push([h.x-h.w*.5-.21,h.x+h.w*.5+.21])
  for(const a of w.windows){
    const half=a.w*.5+(a.retail?.17:.095)
    cuts.push([a.x-half,a.x+half])
  }
  cuts.sort((a,b)=>a[0]-b[0])
  const runs=[]
  let x=.012
  for(const [left,right] of cuts){
    if(left>x+.106)runs.push([x,left])
    x=Math.max(x,right)
  }
  if(x<w.len-.118)runs.push([x,w.len-.012])
  return runs
}

function frame(tile,d,w,runs,posts){
  const {q,u,y,top,dy,len,levels,ink,trim,c,seed}=w
  const m=tile.base,n=tile.near,system=d.structure
  const height=top-y-.24
  const steel=system==='steel',concrete=system==='concrete',stone=system==='masonry'
  const material=steel?T.metal:concrete?T.precast:stone?T.ashlar:T.wood
  const colour=steel?iron:concrete?scale(c,.89):stone?trim:ink
  if(system==='log'){
    if(posts)posts.push(...runs)
    // Hewn courses alternate the exposed end grain at each return. Only
    // the two faces visible from the street need geometry per course.
    const courses=clamp(Math.round(height/(.21+roll(seed,22)*.08)),4,32)
    const h=height/courses
    for(let i=0;i<courses;i++){
      const z=.096+.023*((i+w.index)%2),base=y+i*h
      const tint=scale(ink,.86+roll(seed,51+i)*.32)
      for(const [l,r] of runs){
        n.wall(q(l,z),q(r,z),base,h*.93,tint,T.wood,(r-l)/2,h/2)
        n.quad(at(q(l,.01),base),at(q(r,.01),base),at(q(r,z),base+.025),at(q(l,z),base+.025),scale(tint,.77),T.wood)
      }
    }
    return
  }
  for(const [l,r] of runs){
    const x=l<.02?l+Math.min(.157,(r-l)/2):r>len-.02?r-Math.min(.157,(r-l)/2):(l+r)*.5
    const width=Math.min(r-l,.29,.145+.08*roll(seed,2)+(stone||concrete?.09:0))
    if(posts){
      if(system==='braced')posts.push([l,r])
      else{
        const reach=system==='earth'?.155:width*.5
        posts.push([x-reach-.061,x+reach+.061])
      }
    }
    if(system==='earth'){
      // A tapering buttress, its foot wider and deeper than the head.
      const foot=Math.min(r-l,.31)*.5,head=foot*.57
      const p=(s,h,z)=>at(q(x+s*(h?head:foot),z),y+h)
      m.quad(p(-1,0,.266),p(1,0,.266),p(1,height,.096),p(-1,height,.096),c,T.limewash,.12,height/3)
      for(const s of sides)m.quad(p(s,0,0),p(s,0,.266),p(s,height,.096),p(s,height,0),c,T.limewash,.09,height/3)
    }else if(system==='bamboo'){
      const post=q(x,.08),radius=Math.min(width*.39,.066)
      m.pole(post,y,height,radius,ink,T.wood,6,radius*.86,false)
      const count=clamp(Math.round(height/.43),3,14)
      for(let i=1;i<count;i++)n.pole(post,y+i*height/count,.024,radius+.009,trim,T.wood,6,undefined,false)
    }else if(stone){
      m.wall(q(x-width*.5,.088),q(x+width*.5,.088),y,height,colour,T.quoin,.98,height/.61)
      for(const h of [0,height-.174])n.box(q(x,.067),y+h,Math.min(2*(x-l),2*(r-x),width+.106),.174,.132,trim,T.ashlar,u)
    }else{
      m.box(q(x,.082),y,width,height,.16,colour,material,u)
      if(steel)n.panel(q(x,.169),u,y,width*.53,height,scale(c,.66),T.metal,.1,height/2)
      if(system==='braced'&&r-l>.57){
        const end=x+(x>len*.5?-1:1)*Math.min(.74,(r-l)*.5-.068)
        for(let j=0;j<Math.min(4,levels);j++){
          const h=y+dy*(j+1)-.239
          n.beam(at(q(x,.079),h-.911),at(q(end,.079),h),.067,ink,T.wood,4)
        }
      }
    }
  }
  // Floor beams carry the wall above. The top beam doubles as an eave
  // plate, with projecting rafter ends over a bamboo frame.
  if(system==='earth'||stone)return
  for(let i=1;i<=levels;i++){
    const b=y+i*dy-(i===levels?.337:.124)
    if(b<y+2.55)continue
    m.panel(q(len*.5,.168),u,b,len,concrete?.186:.126,colour,material,len/2,.08)
    if(system==='braced'&&i<levels){
      for(let j=0;j<w.cols;j++){
        const span=len/w.cols,left=j*span+.112,right=left+span-.224
        const a=at(q(left,.113),b+.222),b1=at(q(right,.113),b+.688)
        n.beam(a,b1,.052,ink,T.wood,4)
        n.beam(at(q(left,.113),b+.688),at(q(right,.113),b+.222),.052,ink,T.wood,4)
      }
    }
  }
  if(system==='bamboo'&&d.plan!=='radial'){
    const count=clamp(Math.ceil(len/.64),2,16)
    for(let i=0;i<count;i++){
      const x=(i+.5)*len/count
      n.beam(at(q(x,0),top-.202),at(q(x,.37),top-.252),.052,ink,T.wood,6,.053,true)
    }
  }
}

function ornament(tile,d,w){
  const {q,u,len,top,ink,trim,seed}=w
  const m=tile.base,n=tile.near,kind=d.ornament
  const y=top-.344
  if(kind==='none')return
  if(kind==='band'){
    m.box(q(len/2,.11),y,len,.12,.213,ink,T.slab,u,true)
    n.panel(q(len/2,.223),u,y+.071,len,.026,trim,T.plaster)
    return
  }
  if(kind==='tile'||kind==='fret'){
    const tiles=kind==='tile',count=Math.round(len/(tiles?.172:.37))
    m.panel(q(len/2,.219),u,y-.037,len,.184,tiles?0x235c81:trim,tiles?T.azulejo:T.fret,count,1)
    n.box(q(len/2,.121),y+.136,len,.048,.244,tiles?trim:ink,tiles?T.ceramic:T.wood,u,true)
    if(tiles)n.panel(q(len/2,.223),u,y-.058,len,.027,trim,T.ceramic)
    return
  }
  const dentil=kind==='dentil',chevron=kind==='chevron'
  const count=clamp(Math.round(len/((dentil?.249:chevron?.41:.89)+roll(seed,15)*.065)),2,42)
  const dx=len/count
  m.panel(q(len/2,.214),u,y,len,.18,ink,T.wood,len/2,.065)
  for(let i=0;i<count;i++){
    const x=(i+.5)*dx
    if(chevron){
      const p=(a,b)=>at(q(x+a*dx,.221),y+b)
      for(const s of sides)n.quad(p(.5*s,0),p(0,.119),p(0,.171),p(.5*s,.052),i%2?trim:0xd59348,T.plaster)
    }else if(dentil){
      const width=dx*.536
      n.wall(q(x-width*.5,.265),q(x+width*.5,.265),y+.019,.141,trim,T.slab)
      for(const s of sides)n.wall(q(x+s*width*.5,.21),q(x+s*width*.5,.265),y+.019,.141,trim,T.slab)
    }else{
      const half=Math.min(.104,dx*.28)
      const p=(s,z,h)=>at(q(x+s*half,z),y+h)
      n.quad(p(-1,.218,-.063),p(1,.218,-.063),p(1,.346,.168),p(-1,.346,.168),trim,T.wood)
      for(const s of sides)n.tri(p(s,.214,-.063),p(s,.346,.168),p(s,.214,.168),trim,T.wood)
    }
  }
}

// Screened transoms stay above the playable glazing. Their holes are cut
// by the spacing of the members and remain visible against a dark reveal.
function transom(n,kind,w,a,top,h){
  const {q,u,ink,trim}=w,{x,w:span}=a
  const left=x-span/2,right=left+span
  n.panel(q(x,.133),u,top,span,h,scale(ink,.46),T.dark)
  const p=(x,b,z=.158)=>at(q(x,z),top+b)
  if(kind==='louver'){
    const count=clamp(Math.round(h/.082),2,5)
    for(let j=0;j<count;j++){
      const b=j*h/count
      n.quad(p(left,b,.236),p(right,b,.236),p(right,b+h/count,.143),p(left,b+h/count,.143),ink,T.wood,span/2,.071)
    }
  }else if(kind==='jali'){
    // A row of open diamonds with diagonal stone ribs.
    const count=clamp(Math.round(span/(h*1.13)),2,7),dx=span/count
    for(let j=0;j<count;j++)for(const s of sides){
      const cx=left+(j+.5)*dx
      const end=cx+s*dx*.5
      for(const t of [0,h])n.quad(p(cx,t),p(end,h*.5),p(end-s*.031,h*.5),p(cx,t?h-.039:.039),trim,T.ashlar)
    }
  }else{
    const count=clamp(Math.round(span/.119),5,18)
    for(let j=1;j<count;j++)n.panel(q(left+span*j/count,.159),u,top,j%3?.024:.043,h,ink,T.wood)
    n.panel(q(x,.166),u,top+h*.36,span,.027,ink,T.wood)
  }
  for(const b of [top-.019,top+h])n.panel(q(x,.176),u,b,span+.094,.029,kind==='jali'?trim:ink,T.wood)
}

function windowTrim(tile,d,w,a){
  const {q,u,dy,y,levels,trim,ink,mid,dw,front,len,cols,seed,out}=w
  const {x,w:span,h,base,level,k}=a
  const m=tile.base,n=tile.near,kind=d.window,head=base+h
  const dx=len/cols,extended=Math.min(span+.29,dx-.184)
  const side=span*.5,variation=roll(seed,121+k+level*64)
  if(kind==='sash'){
    const rail=base+h*(.47+roll(seed,18)*.09)
    n.panel(q(x,.093),u,rail-.034,span,.068,trim,T.woodwork)
    for(const s of sides){
      n.panel(q(x+s*(side-.018),.084),u,base,.038,rail-base,trim,T.woodwork)
      n.panel(q(x+s*(side-.031),.076),u,rail,.05,head-rail,trim,T.woodwork)
    }
    if(span>1.27)n.panel(q(x,.081),u,rail,.024,head-rail,trim,T.woodwork)
  }else if(kind==='casement'){
    n.panel(q(x,.087),u,base,.062,h,ink,T.woodwork)
    n.panel(q(x,.094),u,head-.067,span,.065,ink,T.woodwork)
    for(const s of sides)for(const t of [.16,.81]){
      n.panel(q(x+s*(side+.021),.121),u,base+t*h,.046,.112,iron,T.metal)
    }
  }else if(kind==='jali'||kind==='lattice'||kind==='louver'){
    const height=Math.min(.279,y+dy*(level+1)-head-(level===levels-1?.557:.316))
    if(height>.084)transom(n,kind,w,a,head+.144,height)
    else transom(n,kind,w,a,base-.358,.209)
  }else if(kind==='shutter'){
    const width=Math.min(span*.44,(dx-span)*.5-.154)
    for(const s of sides){
      const hinge=x+s*(side+.098),cx=hinge+s*width*.5
      if(front&&!level&&Math.abs(cx-mid)<dw*.5+width*.5+.31)continue
      if(!level&&w.bay&&Math.abs(cx-mid-w.bay.offset)<w.bay.w*.5+width*.5+.105)continue
      const z=.137+variation*.06
      m.wall(q(hinge,.112),q(hinge+s*width,z),base,h,ink,T.shutter)
      for(const b of [base+.12,head-.16])n.wall(q(hinge,.124),q(hinge+s*width,z+.013),b,.042,iron,T.metal)
    }
  }else if(kind==='hood'||kind==='brise'){
    const z=(kind==='hood'?.415:.53)+variation*.172
    const p=(s,d,b)=>at(q(x+s*extended*.5,d),head+b)
    if(kind==='hood'){
      m.quad(p(-1,z,-.063),p(1,z,-.063),p(1,.042,.166),p(-1,.042,.166),ink,T.seam,extended/2,.24)
      n.wall(q(x-extended*.5,z),q(x+extended*.5,z),head-.118,.056,trim,T.wood)
      for(const s of sides)n.tri(p(s,z,-.063),p(s,.042,.166),p(s,.042,-.063),trim,T.wood)
    }else{
      // Low east/west sun warrants deep cheek fins. Horizontal blades
      // on the other exposures cast a shadow without closing the view.
      const lowSun=Math.abs(out[0])>.7071
      for(const s of sides){
        const bottom=lowSun?-h:-.32
        m.quad(p(s,.029,bottom),p(s,z,bottom),p(s,z,.157),p(s,.029,.157),trim,T.metal)
      }
      const count=lowSun?2:4
      for(let j=0;j<count;j++){
        const b=.143-j*.114
        n.quad(p(-1,z,b-.066),p(1,z,b-.066),p(1,.058,b),p(-1,.058,b),ink,T.metal)
      }
    }
  }
}

function portal(tile,d,w){
  const {q,u,y,dy,mid:x,dw,trim,ink,seed,len}=w
  const kind=d.portal,m=tile.base,n=tile.near
  const base=y+2.545,half=dw/2+.061
  const room=Math.min(x,len-x)-half
  if(kind==='plain'||room<.112||dy<2.8)return
  const radius=half+Math.min(room-.01,.18)
  if(kind==='lintel'){
    m.box(q(x,.171),base-.063,radius*2,.168,.257,ink,T.wood,u,true)
    for(const s of sides)n.box(q(x+s*half,.227),base-.117,.169,.275,.206,trim,T.wood,u,true)
    return
  }
  if(kind==='canopy'){
    const depth=.72+roll(seed,16)*.337
    const p=(s,z,h)=>at(q(x+s*radius,z),base+h)
    m.quad(p(-1,depth,-.055),p(1,depth,-.055),p(1,.012,.167),p(-1,.012,.167),ink,T.seam,1,.47)
    n.panel(q(x,depth),u,base-.134,radius*2,.081,trim,T.wood)
    for(const s of sides)n.beam(p(s,.071,-.371),p(s,depth-.084,-.045),.041,ink,T.wood,4)
    return
  }
  // Segmental arch from its chord and rise. A pointed head uses two
  // meeting quadratics. A radial fanlight has a glazed spandrel.
  const rise=Math.min(.493+roll(seed,12)*.214,dy-.276-2.545)
  const fan=kind==='fanlight',pointed=kind==='pointed'
  const r=(half*half+rise*rise)/(2*rise),angle=Math.asin(half/r)
  const count=fan?10:pointed?8:9
  const p=(i,outer,z)=>{
    const t=2*i/count-1
    const a=pointed?t*(1.42-.42*Math.abs(t)):fan?Math.sin(t*Math.PI*.5):Math.sin(t*angle)*r/half
    const b=pointed?1-.76*Math.abs(t)-.24*t*t:fan?Math.cos(t*Math.PI*.5):1-(1-Math.cos(t*angle))*r/rise
    return at(q(x+a*(outer?radius:half),z),base+(rise-(outer?0:.088))*b)
  }
  const origin=at(q(x,.168),base)
  for(let i=0;i<count;i++){
    const colour=fan?ink:scale(trim,i%2?.896:1)
    const front=fan?.264:.287
    m.quad(p(i,false,front),p(i+1,false,front),p(i+1,true,front),p(i,true,front),colour,fan?T.wood:T.ashlar)
    n.quad(p(i,false,front),p(i+1,false,front),p(i+1,false,.154),p(i,false,.154),scale(colour,.74),T.slab)
    if(fan){
      n.tri(origin,p(i,false,.168),p(i+1,false,.168),0x455961,T.pane)
      if(i)n.beam(at(q(x,.194),base),p(i,false,.194),.012,trim,T.wood,4)
    }
  }
}

function balconies(tile,d,w){
  const kind=d.balcony
  const {q,u,y,len,dy,levels,cols,front,store,bay,seed,trim,ink}=w
  if(kind==='none'||!front||levels<2||len<3.2||dy<2.92)return
  const screened=kind==='screened',gallery=kind==='gallery',juliet=kind==='juliet'
  if((gallery||screened)&&(store||bay||len<3.4))return
  const m=tile.base,n=tile.near
  const depth=juliet?.248:screened?.743+roll(seed,92)*.19:gallery?1.003+roll(seed,92)*.202:.645+roll(seed,92)*.242
  const wood=gallery||screened,deck=wood?T.wood:T.concrete
  const rail=wood?ink:iron
  const offset=roll(seed,91)
  for(let level=1;level<Math.min(levels,7);level++){
    if(level===1&&store)continue
    const openings=w.windows.filter(a=>a.level===level)
    if(!openings.length)continue
    const a=openings[Math.floor(offset*openings.length)]
    const x=gallery?len*.5:a.x
    const span=gallery?len-.428:Math.min(len/cols-.228,a.w+(juliet?.304:.756))
    if(span<.86)continue
    const base=y+dy*level+(juliet?.566:.12),height=juliet?.662:.978
    const left=x-span/2,right=x+span/2
    if(!juliet)m.box(q(x,depth/2+.016),base-.124,span+.114,.124,depth+.031,trim,deck,u,true)
    const count=Math.max(1,Math.ceil(span/(gallery?2.21:1.53)))
    const top=base+height
    const crown=y+(level+1)*dy-.384
    for(const edge of [left,right]){
      m.wall(q(edge,.045),q(edge,depth),base,height,rail,wood?T.lace:T.iron,Math.ceil(depth/.154),1)
      n.beam(at(q(edge,.04),top),at(q(edge,depth),top),.036,rail,wood?T.wood:T.metal,4)
      if(screened)m.wall(q(edge,.037),q(edge,depth),top,crown-top,ink,T.screen,3,4)
    }
    m.panel(q(x,depth),u,base,span,height,rail,wood?T.lace:T.iron,Math.ceil(span/(wood?.357:.163)),1)
    m.panel(q(x,depth+.023),u,top-.063,span+.043,.079,rail,wood?T.wood:T.metal)
    for(let i=0;i<=count;i++){
      const along=left+span*i/count
      n.pole(q(along,depth),base,wood?crown-base:height,wood?.053:.029,rail,wood?T.wood:T.metal,wood?4:6)
      if(!juliet&&dy>=3.12){
        n.beam(at(q(along,.06),base-.484),at(q(along,depth-.079),base-.107),.056,rail,wood?T.wood:T.metal,4)
      }
    }
    if(wood){
      m.box(q(x,depth*.5+.049),crown,span+.17,.102,depth+.097,trim,T.wood,u,true)
      if(screened)m.panel(q(x,depth-.012),u,top,span,crown-top,ink,T.screen,Math.ceil(span/.301),5)
      else n.panel(q(x,depth+.014),u,crown-.188,span,.188,trim,T.fret,Math.ceil(span/.234),1)
    }
  }
}

function repairs(tile,d,w,runs){
  const {seed,q,u,y,dy,top,c}=w
  if(!runs.length||!d.wear&&!d.renovated)return
  const n=tile.near
  const target=Math.floor(roll(seed,3)*runs.length)
  for(let i=0;i<runs.length;i++){
    const [l,r]=runs[i],span=r-l
    const x=(l+r)/2
    if(d.renovated&&i===target){
      // A repaired ground floor rarely matches the older wall above.
      // Dressed flashing folds out over the top edge of the new panel.
      const h=Math.min(dy-.454,1.324+roll(seed,11)*1.76)
      const wood=['bamboo','timber','braced','log'].includes(d.structure)
      const colour=scale(c,wood?1.267:1.134)
      n.panel(q(x,.182),u,y+.091,span,h,colour,wood?T.siding:T.limewash,span/2,h/2)
      n.box(q(x,.106),y+h+.091,span,.063,.216,iron,T.metal,u,true)
    }else if(d.wear>0){
      const wear=clamp(d.wear)
      const depth=.189,height=.076+wear*(.384+roll(seed,i+6)*.684)
      const width=span*(.54+roll(seed,i+8)*.45)
      n.panel(q(x,depth),u,y+.029,width,height,scale(c,1-.67*wear),T.grime)
      const runoff=Math.min(top-y-.54,height*1.3)
      if(wear>.51)n.panel(q(x,depth+.012),u,top-.307-runoff,width*.68,runoff,scale(c,.63),T.grime)
    }
  }
}

// Every decision is keyed by parcel and edge. Neither the distant layout
// pass nor a change to an ornament can consume the building's RNG.
export function articulateFacade(tile,f,design,style,wall,holes,posts){
  if(wall.len<1.5||wall.dock||wall.top-wall.y<2.8||!clearance(tile,f,wall))return
  const seed=hash(f.id+'/aat/'+wall.index,tile.seed)
  const wood=['timber','braced','log','bamboo'].includes(design.structure)
  const w={...wall,seed,c:style.c,trim:style.trim,ink:wood?scale(0x67442d,.81+.46*roll(seed,4)):scale(style.c,.42)}
  const runs=piers(w,holes)
  frame(tile,design,w,runs,posts)
  // The thatched ring supplies its own projecting rafters and a lower
  // frieze. A high rectangular cornice here would pierce the cone.
  if(design.plan!=='radial')ornament(tile,design,w)
  if(w.front&&!w.store&&!w.bay)portal(tile,design,w)
  for(const a of w.windows)if(!a.retail&&a.level<3)windowTrim(tile,design,w,a)
  balconies(tile,design,w)
  repairs(tile,design,w,runs)
}
