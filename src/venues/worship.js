import {T} from '../mesh.js'
import {add,at,clamp,scale,TAU} from '../geo.js'

const ash=0xcdbfa2,ivory=0xefe1bd,slate=0x394854,brass=0xc7994c,copper=0x4a796e
const dark=0x292f35,oak=0x674436,red=0xa6452c,jade=0x306c60,blue=0x355c86

function cross({m,pt},x,z,h,size){
  if(!m)return
  m.beam(pt(x,z,h),pt(x,z,h+size),size*.053,brass,T.brass,5)
  m.beam(pt(x-size*.31,z,h+.67*size),pt(x+size*.31,z,h+.67*size),size*.048,brass,T.brass,5)
}

function lantern({m,n,q,u,v,top},x,z,y,w,d,h,c,clock=false){
  if(!m)return
  for(const s of [-1,1]){
    for(const [axis,width,centre,normal] of [[u,w,q(x,z+s*d*.5),v],[v,d,q(x+s*w*.5,z),u]]){
      const face=(along,depth)=>add(add(centre,axis,along),normal,s*depth)
      if(clock){
        const dial=Math.min(width*.54,h*.85)
        m.panel(face(0,.032),axis,top+y+(h-dial)*.5,dial,dial,ivory,T.clock)
      }else for(const side of [-1,1]){
        const x=side*width*.19
        m.panel(face(x,.015),axis,top+y,width*.23,h*.8,dark,T.louver)
        n.panel(face(x,.018),axis,top+y+h*.79,width*.237,h*.21,c,T.arch)
      }
      for(const side of [-1,1])n.box(face(side*width*.411,.024),top+y-.12,.106,h+.24,.14,c,T.ashlar,axis)
    }
  }
}

// A cut-through bell gable sits astride the ridge. The two piers leave
// daylight around the bell and its transverse wooden axle.
function bellGable(k){
  const {w,d,rise,footprint,block,tiers,pt,m,n}=k
  const x=-w*.33,s=clamp(d/5,.63,1.28),y=rise+.24*s
  footprint(x,0,1.06*s,2.18*s)
  block(x,0,-.09,.74*s,1.94*s,y+.09,ivory,T.plaster)
  block(x,0,y,.91*s,2.08*s,.16*s,ash,T.slab)
  for(const sign of [-1,1])block(x,.76*s*sign,y+.16*s,.7*s,.43*s,1.27*s,ivory,T.plaster)
  tiers(x,0,[[y+1.43*s,.73*s,2*s],[y+1.68*s,.73*s,2*s,ivory,T.plaster],
    [y+1.69*s,1.02*s,2.24*s,ash],[y+2.29*s,1.02*s,.14*s,red,T.clay]])
  if(!m)return
  m.beam(pt(x,-.7*s,y+1.26*s),pt(x,.7*s,y+1.26*s),.08*s,oak,T.wood)
  const bell=(h,t,r,R)=>n.beam(pt(x,0,y+h*s),pt(x,0,y+t*s),r*s,brass,T.brass,10,R*s,true)
  bell(.46,.79,.4,.239);bell(.79,1.17,.239,.15);bell(.29,.61,.076,.051)
  cross(k,x,0,y+2.24*s,1.1*s)
}

function stave(k){
  const {w,d,rise,footprint,block,tiers,m,n,pt}=k
  const s=Math.min(w/21,d/9),h=rise+.69*s
  footprint(0,0,w*.62,d*.49)
  tiers(0,0,[[-.08,w*.52,d*.4],[h,w*.52,d*.4,oak,T.siding],
    [h+.01,w*.62,d*.49,dark,T.wood],[h+1.51*s,w*.43,d*.105,slate,T.seam]])
  let y=h+1.48*s
  for(const r of [3.55,2.25,1.34]){
    block(0,0,y-.65*s,r*s,r*s,1.48*s,oak,T.siding)
    tiers(0,0,[[y+.82*s,r*1.34*s,r*1.34*s],[y+2.12*s,r*.61*s,r*.61*s,slate,T.seam]])
    y+=2.11*s
  }
  cross(k,0,0,y-.06*s,1.51*s)
  if(!m)return
  for(const a of [-1,1])for(const b of [-1,1]){
    m.beam(pt(a*w*.312,b*d*.249,h-.02*s),pt(a*w*.212,b*d*.05,h+1.54*s),.094*s,brass,T.wood,4)
    for(let i=0;i<4;i++)n.box(k.q(a*(.055+.05*i)*w,b*d*.201),k.top+h-.61*s,.32*s,.47*s,.09*s,dark,T.louver,k.u)
  }
}

function parish(k){
  const {w,d,rise,footprint,block,tiers}=k
  const s=Math.min(w/31,d/13),x=-w*.34,b=5.51*s,h=rise+8.28*s
  footprint(x,0,b*1.1,b*1.1)
  block(x,0,-.02,b,b,h+.02,0xaf9d7d,T.ashlar)
  for(const y of [rise+.17*s,h-3.86*s,h-.37*s])block(x,0,y,b+.53*s,b+.53*s,.36*s,ash)
  lantern(k,x,0,rise+.83*s,b,b,3.14*s,ivory,true)
  lantern(k,x,0,h-3.19*s,b,b,2.32*s,ivory)
  for(const a of [-1,1])for(const c of [-1,1]){
    const xx=x+a*b*.46,z=c*b*.46
    tiers(xx,z,[[0,.72*s,.72*s],[h+1.24*s,.72*s,.72*s,ash,T.ashlar],[h+2.83*s,.11*s,.11*s,slate,T.seam]])
    for(let i=0;i<2;i++){
      const l=b*(.095+.19*i)
      block(x+a*l,c*b*.468,h,.59*s,.4*s,.71*s,ash,T.ashlar)
      block(x+a*b*.468,c*l,h,.4*s,.59*s,.71*s,ash,T.ashlar)
    }
  }
}

function basilica(k){
  const {w,d,rise,drum,tiers,footprint,pt,m}=k,s=Math.min(w/31,d/13)
  for(const side of [-1,1]){
    const x=-w*.362,z=side*d*.264,r=s*1.76,y=rise+7.88*s
    footprint(x,z,2.29*r,2.29*r)
    tiers(x,z,[[-.08,r*2,r*2],[y-3.6*s,r*2,r*2,ash,T.ashlar],
      [y-3.41*s,r*2.15,r*2.15,ivory],[y-.19*s,r*1.96,r*1.96,ivory,T.ashlar],
      [y,r*2.18,r*2.18,ash],[y+.69*s,r*1.65,r*1.65,slate,T.seam]])
    lantern(k,x,z,y-3.08*s,r*2.15,r*2.15,2.49*s,ash)
    drum(x,z,[[y+.28*s,1.77*s],[y+1.76*s,1.31*s,slate,T.seam],[y+9.55*s,.076*s,slate,T.seam]],8)
    cross(k,x,z,y+9.48*s,1.67*s)
    if(m)for(const a of [-1,1])for(const b of [-1,1])
      m.beam(pt(x+a*r,z+b*r,.1),pt(x+a*r,z+b*r,y+.61*s),.155*s,ivory,T.ashlar,4)
  }
  footprint(w*.173,0,6.3*s,6.3*s)
  drum(w*.173,0,[[-.07,3.05*s],[rise+1.89*s,3.05*s,ivory,T.ashlar],
    [rise+2.05*s,3.13*s,ash],[rise+4.82*s,1.13*s,copper,T.seam],[rise+7.28*s,.09*s,slate,T.seam]],8)
}

function onion(k){
  const {w,d,rise,drum,footprint}=k,s=Math.min(w/31,d/13)
  function turret(x,z,r,h,cap){
    footprint(x,z,2.17*r,2.17*r)
    drum(x,z,[[-.03,.84*r],[h,.84*r,ivory,T.limewash],[h+.1*r,.92*r,brass,T.brass],
      [h+.33*r,.97*r,cap,T.seam],[h+.72*r,1.07*r,cap,T.seam],[h+1.04*r,.98*r,cap,T.seam],
      [h+1.43*r,.68*r,cap,T.seam],[h+1.86*r,.21*r,cap,T.seam],[h+2.24*r,.051*r,brass,T.brass]])
    cross(k,x,z,h+2.23*r,.71*r)
    if(k.m)for(let j=0;j<12;j++){
      const a=j*TAU/12,dx=Math.cos(a),dz=Math.sin(a)
      const p=k.q(x+dx*r*.823,z+dz*r*.823),axis=add([0,0],k.u,-dz)
      const u=add(axis,k.v,dx)
      k.m.panel(p,u,k.top+h-1.19*r,.21*r,.913*r,blue,T.louver)
      k.n.panel(add(p,[u[1],-u[0]],.021),u,k.top+h-.348*r,.251*r,.157*r,brass,T.arch)
      const dot=(scale,height)=>k.pt(x+dx*r*scale,z+dz*r*scale,h+r*height)
      if(j%2===0)k.n.beam(dot(1.046,.721),dot(.199,1.867),.027*r,brass,T.brass,4)
    }
  }
  turret(0,0,3.57*s,rise+4.76*s,blue)
  for(const i of [-1,1])for(const j of [-1,1])turret(i*7.64*s,j*3.47*s,1.966*s,rise+1.7*s,copper)
}

function folded(k){
  const {w,d,rise,tiers,block,footprint,m,n,pt}=k,s=Math.min(w/31,d/13),x=-w*.35
  footprint(x,0,4.47*s,5.61*s)
  for(const a of [-1,1]){
    const y=rise+(a===1?14.78:11.46)*s
    tiers(x+a*1.14*s,0,[[-.06,1.88*s,5.6*s],[y,1.88*s,.42*s,ivory,T.precast]])
  }
  block(x,0,rise+7.31*s,2.3*s,1.32*s,.43*s,copper,T.seam)
  cross(k,x+s*1.14,0,rise+14.73*s,2.35*s)
  if(!m)return
  for(let j=-2;j<=2;j++){
    const along=j*1.47*s
    m.beam(pt(x+along*.14,0,rise+.21*s),pt(x+along*.14,0,rise+7.36*s),.081*s,brass,T.brass,6)
    for(const sign of [-1,1])n.beam(pt(along,sign*d*.48,.29*s),pt(along,0,rise+.11*s),.083*s,ivory,T.concrete)
  }
}

function cupola(k,x,z,r,h,c){
  k.footprint(x,z,2.15*r,2.15*r)
  k.drum(x,z,[[-.06,.95*r],[h-.13*r,.95*r,ivory,T.limewash],[h,1.061*r,copper,T.azulejo],
    [h+.07*r,1.07*r,brass,T.brass],[h+.45*r,.967*r,c,T.seam],[h+.76*r,.741*r,c,T.seam],
    [h+1.02*r,.401*r,c,T.seam],[h+1.14*r,.092*r,c,T.seam],[h+1.47*r,.029*r,brass,T.brass]],16)
  if(k.n)for(let i=0;i<16;i+=2){
    const a=TAU*i/16,axis=add([0,0],k.u,-Math.sin(a))
    const u=add(axis,k.v,Math.cos(a))
    k.n.panel(k.q(x+Math.cos(a)*.94*r,z+Math.sin(a)*.94*r),u,k.top+h-.52*r,.29*r,.29*r,jade,T.arch)
  }
}

function friday(k){
  const {w,d,footprint,drum,m,n,pt}=k,s=Math.min(w/31,d/13)
  cupola(k,0,0,4.57*s,3.51*s,0x478584)
  for(const sign of [-1,1]){
    cupola(k,w*.298,sign*d*.222,2.37*s,1.85*s,copper)
    const x=-w*.387,z=sign*d*.304,r=1.1*s
    footprint(x,z,3.44*r,3.44*r)
    drum(x,z,[[-.031,1.31*r],[3.5*s,1.31*r,ash,T.ashlar],[4.28*s,r,ivory,T.slab],
      [9.83*s,.83*r,ivory,T.limewash],[10.41*s,1.59*r,jade,T.azulejo],
      [10.66*s,1.62*r,ash],[10.67*s,.84*r,ivory],[15.4*s,.72*r,ivory,T.limewash],
      [15.66*s,1.18*r,brass,T.brass],[15.81*s,1.22*r,ivory],[17.44*s,.73*r,ivory,T.limewash],
      [21.26*s,.09*r,copper,T.seam],[22.33*s,.043*r,brass,T.brass]],12)
    if(!m)continue
    for(let j=0;j<12;j++){
      const rail=(i,h)=>pt(x+1.46*r*Math.cos(i*TAU/12),z+1.46*r*Math.sin(i*TAU/12),h*s)
      n.beam(rail(j,10.66),rail(j,11.65),.043*s,brass,T.metal,4)
      n.beam(rail(j,11.65),rail(j+1,11.65),.063*s,brass,T.metal,4)
    }
  }
}

function squareMinaret(k){
  const {w,d,footprint,tiers,block}=k,s=Math.min(w/31,d/13),x=-w*.363
  footprint(x,0,4.95*s,4.95*s)
  block(x,0,0,4.42*s,4.42*s,12.4*s,0xd8aa79,T.limewash)
  lantern(k,x,0,7.44*s,4.42*s,4.42*s,3.31*s,jade)
  for(const h of [1.14,5.68,11.73])block(x,0,h*s,4.64*s,4.64*s,.53*s,jade,T.azulejo)
  tiers(x,0,[[12.4*s,4.87*s,4.87*s],[12.86*s,4.87*s,4.87*s,ivory],[12.88*s,2.17*s,2.17*s,ash],
    [15.47*s,2.17*s,2.17*s,ivory,T.plaster],[15.69*s,2.83*s,2.83*s,jade,T.azulejo],
    [17.31*s,.18*s,.18*s,jade,T.clay]])
  for(let i=-1;i<=1;i++)for(const side of [-1,1]){
    const xx=(i*6.72+3.45)*s
    cupola(k,xx,side*3.07*s,2.51*s,1.69*s,0xdfc088)
  }
}

function pagoda(k){
  const {w,d,rise,tiers,block,footprint,pt,m,n}=k,s=Math.min(w/31,d/13)
  footprint(0,0,10.01*s,10.01*s)
  for(let i=0;i<4;i++){
    const r=4.86-.84*i,y=rise+i*2.58*s,h=i?2.53*s:y+.12*s
    block(0,0,y-h,r*1.19*s,r*1.19*s,h+.72*s,red,T.siding)
    tiers(0,0,[[y+.65*s,r*1.31*s,r*1.31*s],[y+1.01*s,r*2*s,r*2*s,oak,T.wood],
      [y+1.23*s,r*2*s,r*2*s,jade,T.clay],[y+2.61*s,r*.68*s,r*.68*s,jade,T.clay]])
    if(m)for(const side of [-1,1])for(let j=-1;j<=1;j++){
      const p=k.q(j*r*.332*s,side*r*.598*s)
      m.panel(p,k.u,k.top+y-.15*s,r*.211*s,.76*s,dark,T.louver)
      n.box(p,k.top+y-.217*s,r*.247*s,.093*s,.159*s,brass,T.brass,k.u)
    }
    if(m)for(const a of [-1,1])for(const b of [-1,1]){
      const edge=(reach,h)=>pt(a*r*s*reach,b*r*s*reach,y+h*s)
      m.beam(edge(.34,2.62),edge(1,1.28),.097*s,brass,T.brass,5)
      m.beam(edge(1,1.28),edge(1.13,1.63),.082*s,brass,T.brass,5,.026*s)
      n.beam(edge(.597,-.15),edge(.597,.83),.102*s,red,T.wood)
    }
  }
  k.drum(0,0,[[rise+10.33*s,.63*s],[rise+11.27*s,.37*s,brass,T.brass],[rise+13.44*s,.04*s,brass,T.brass]],8)
}

function carvedTemple(k){
  const {w,d,rise,tiers,footprint,drum,block}=k,s=Math.min(w/31,d/13)
  for(const step of [-1,0,1]){
    const count=step===0?9:5,size=step===0?1:.71,x=step*w*.319,base=rise+1.11*s
    let r=4.59*s*size
    footprint(x,0,2*r,2*r)
    const shape=[[-.071,1.89*r,1.89*r],[base,1.89*r,1.89*r,0xc58a56,T.ashlar]]
    for(let i=0;i<count;i++){
      const h=base+i*1.21*s*size
      shape.push([h+.14*s,r*2,r*2,ivory,T.slab],[h+1.18*s*size,r*1.69,r*1.69,0xc88855,T.ashlar])
      r*=.825
    }
    tiers(x,0,shape)
    const tip=shape.at(-1)[0]
    drum(x,0,[[tip-.16*s,r],[tip+.24*s,1.23*r,brass,T.brass],[tip+.82*s,.71*r,ivory],[tip+1.96*s,.054*r,brass,T.brass]],8)
    if(k.n)for(const sign of [-1,1])for(let i=-2;i<=2;i++){
      const r=4.59*s*size
      const xx=x+i*r*.33,z=sign*r*.948
      block(xx,z,rise-1.23*s,.28*s,.22*s,2.33*s,ivory,T.ashlar)
      for(const h of [rise-1.26*s,rise+.71*s])k.n.box(k.q(xx,z),k.top+h,.51*s,.294*s,.331*s,brass,T.slab,k.u)
      if(i!==2)k.n.panel(k.q(xx+r*.165,sign*r*.952),k.u,k.top+rise-.82*s,.133*r,1.33*s,red,T.arch)
    }
  }
}

// The first two are genuinely smaller mapped congregations. A large church
// keeps all of its mapped floor space and receives one coherent tower plan.
export const worship=[
  ['bell-gable','Wayside chapel',bellGable,ivory,red,T.plaster,oak],
  ['stave','Timber stave church',stave,0x815139,slate,T.siding,brass],
  ['parish','Clock tower parish church',parish,0xb8a985,slate,T.ashlar,ivory],
  ['basilica','Twin-spired basilica',basilica,0xb8b19d,slate,T.ashlar,ivory],
  ['onion','Five-domed church',onion,ivory,copper,T.limewash,blue],
  ['folded','Folded concrete church',folded,0xd5cec0,copper,T.precast,dark],
  ['friday','Twin-minaret mosque',friday,ivory,jade,T.limewash,copper],
  ['square-minaret','Square-minaret mosque',squareMinaret,0xd8aa79,0xbba588,T.limewash,jade],
  ['pagoda','Four-tier temple',pagoda,red,jade,T.siding,brass],
  ['carved-temple','Stepped stone temple',carvedTemple,0xc99269,red,T.ashlar,ivory]
].map(([id,title,draw,wall,roof,material,trim])=>({id,title,draw,wall,roof,material,trim}))

export function worshipModel(tags,{w,d},hash){
  if(tags.amenity!=='place_of_worship'||w<2*d||w>2.6*d)return
  // Retain some of the existing clock spires and traditional drums.
  if(w*d>360&&(hash>>>13)%7===0)return
  if(tags.building==='church'&&tags.religion==='christian')return worship[w*d<180?0:w*d<363?1:2+hash%4]
  if(tags.building==='mosque'&&tags.religion==='muslim')return worship[6+hash%2]
  if(tags.building==='temple'){
    if(tags.religion==='buddhist')return worship[8]
    if(tags.religion==='hindu')return worship[9]
  }
}
