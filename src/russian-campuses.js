import {at,dot,scale} from './geo.js'
import {T} from './surfaces.js'
import {campusShade} from './venues/campus.js'
import {solidRuns} from './russian-timber.js'
import {campusBay} from './russian-campus-roof.js'

const sides=[-1,1],ivory=0xf3ead5,gold=0xe7ad3b,iron=0x454c4d,red=0xb04a38

function canopy(tile,hall,w,label,door,name){
  const {q,u,y,dw,mid,flip,len}=w,{enamel,id,hospital}=hall
  const {base:m,near:n}=tile
  const edge=2*Math.min(mid,len-mid)
  const shade=id?campusShade(tile,w,name,id,door):{w:Math.min(edge-.42,8.218),deep:1.064}
  if(!shade||shade.w<dw+.574)return
  const {w:span,deep}=shade
  const field=hospital?0x75392a:enamel
  const p=(x,z,h)=>at(q(mid+x,z),y+h)
  const half=span*.5
  m.box(q(mid,deep*.5),y+2.649,span,.306,deep,ivory,T.slab,u,true)
  m.box(q(mid,deep),y+2.629,span+.107,.765,.22,field,T.enamel,u,true)
  for(const s of sides){
    const x=mid+s*(dw*.5+.121)
    m.box(q(x,.167),y,.201,2.653,.296,field,T.enamel,u)
    const a=mid+s*span*.384
    n.beam(at(q(a,.061),y+3.876),at(q(a,deep-.048),y+3.467),.042,iron,T.metal,4)
    n.box(q(a,deep*.49),y+2.597,.113,.059,deep*.792,0xffe8a6,T.light,u,true)
    const centre=mid+s*(half-.38)
    if(hospital){
      const edge=s*(half+.117)
      const slope=(x,z)=>p(x,z,3.432+.431*x/edge)
      m.quad(slope(0,.019),slope(edge,.019),slope(edge,deep+.179),slope(0,deep+.179),ivory,T.seam)
      m.quad(p(0,deep+.118,3.355),p(edge,deep+.118,3.355),slope(edge,deep+.118),slope(0,deep+.118),ivory,T.slab)
      m.beam(slope(0,deep+.164),slope(edge,deep+.164),.071,red,T.enamel,4)
      for(const h of [2.87,3.125]){
        const i=s*(half-.348)
        n.beam(p(i+.127*s,deep+.163,h),p(i-.127*s,deep+.163,2.998),.054,ivory,T.tube,4)
      }
    }else for(let j=-1;j<=1;j++)n.panel(q(centre+j*.139,deep+.126),u,y+2.748,.076,.524,j?gold:ivory,T.enamel)
  }
  if(!hospital)m.box(q(mid,deep*.5),y+3.379,span+.207,.121,deep+.291,ivory,T.precast,u,true)
  tile.label(q(mid,deep+.126),u,y+2.718,span-1.238,.568,label,field,flip,{ink:ivory})
}

// The tall glazed strip extends the existing openings with dark glass
// spandrels. Omit the closure on the ground floor at a side entrance.
function stairLight(tile,hall,w){
  const {q,u,out,len,y,top,levels,dy,cols,windows,front,mid,dw}=w
  if(Math.abs(len-hall.w)>.012||Math.abs(dot(hall.u,u))<.999)return
  const side=dot(hall.v,out)>0?1:-1
  const {first,bays}=campusBay(len,hall.hospital)
  const start=side*dot(hall.u,u)>0?first:cols-first-bays
  const step=len/cols,l=start*step,r=l+bays*step
  const m=tile.base,n=tile.near,{trim}=hall.finish
  const glass=hall.hospital?0x657d75:0x557c86
  const overlap=front&&mid+dw*.5+.36>l&&mid-dw*.5-.36<r
  const low=overlap?1:0
  for(let j=start;j<=start+bays;j++){
    const x=j*step,border=j===start||j===start+bays
    const base=front&&Math.abs(x-mid)<dw*.5+.39?y+dy+.416:y+.511
    m.box(q(x,border?.291:.178),base,border?.373:.119,top-base-.069,
      border?.603:.331,border?trim:iron,border?T.slab:T.metal,u)
    n.panel(q(x,border?.611:.359),u,base,.068,top-base-.204,hall.enamel,T.enamel)
  }
  for(let level=low;level<levels;level++){
    const base=y+level*dy
    const edge=level?base-.653:y+.591
    m.panel(q((l+r)*.5,.321),u,edge,r-l,base+.809-edge,glass,T.curtain,bays,1)
    m.box(q((l+r)*.5,.301),base+.743,r-l,.062,.116,iron,T.metal,u)
    for(const o of windows){
      if(o.x<l||o.x>r||o.level!==level)continue
      const width=(step-o.w)*.5-.006
      for(const s of sides){
        const x=o.x+s*(o.w+width+.006)*.5
        m.panel(q(x,.134),u,o.base,width,o.h,glass,T.curtain,width/step,.684)
      }
    }
  }
  m.panel(q((l+r)*.5,.321),u,top-.65,r-l,.337,glass,T.curtain,bays,.341)
  return {l,r}
}

export function campusWall(tile,f,hall,w,name,door){
  const {q,u,len,y,top,front,mid,dw,levels,dy,cols,windows}=w
  const {hospital,enamel,id,seed}=hall,{trim}=hall.finish
  const {base:m,near:n}=tile
  const accent=hospital?0xb4613f:id==='botanical'?0x799a6b:seed%2?gold:red
  const step=len/cols,shade=scale(enamel,.621)
  for(const [a,b] of solidRuns(w,false)){
    m.box(q((a+b)*.5,.091),y-.109,b-a,.654,.241,0x696765,T.ashlar,u)
    n.box(q((a+b)*.5,.13),y+.539,b-a,.092,.246,trim,T.slab,u)
  }
  const bay=stairLight(tile,hall,w)
  // Group classrooms and wards into ribbons ending at the stair lights.
  for(const [l,r] of bay?[[0,bay.l],[bay.r,len]]:[[0,len]]){
    const x=(l+r)*.5,b=r-l
    m.box(q(x,.112),top-.482,b+.168,.397,.433,trim,T.precast,u,true)
    n.panel(q(x,.347),u,top-.463,b,.158,enamel,T.enamel)
    for(let j=1;j<levels;j++){
      const h=y+j*dy
      m.box(q(x,.101),h-.423,b+.083,.842,.319,trim,T.precast,u)
      n.panel(q(x,.281),u,h+.182,b,.212,accent,T.wallTile,b,.221)
      n.box(q(x,.213),h-.437,b+.053,.098,.281,shade,T.slab,u)
    }
  }
  for(let i=1;i<cols;i++){
    const x=step*i
    if(bay&&x>=bay.l-.01&&x<=bay.r+.01)continue
    const base=front&&Math.abs(x-mid)<dw*.5+.387?y+dy+.381:y+.428
    if(top-base<.521)continue
    if(!hospital&&i%4===0){
      m.box(q(x,.183),base,.369,top-.181-base,.401,enamel,T.wallTile,u)
      n.panel(q(x,.397),u,base,.142,top-.181-base,accent,T.enamel)
    }else n.panel(q(x,.085),u,base,.069,top-.276-base,shade,T.metal)
  }
  for(const {x,base,h,w:b} of windows){
    if(bay&&x>bay.l&&x<bay.r)continue
    n.panel(q(x,.132),u,base-.119,b+.301,.119,shade,T.slab)
    n.panel(q(x,.131),u,base+h+.013,b+.243,.084,enamel,T.enamel)
    for(const s of sides)n.panel(q(x+s*(b*.5+.069),.129),u,base,.119,h+.031,trim,T.slab)
  }
  if(!front)return
  // The plot carries the name even at an ordinary, unequipped school.
  const label=id&&name!==f.tags.building?name:tile.ids.get(f.id.replace(/\/main$/,'/use'))?.tags.name||
    f.tags.name||(hospital?'БОЛЬНИЦА':'ШКОЛА')
  canopy(tile,hall,w,label,door,name)
}
