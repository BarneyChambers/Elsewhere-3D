import {at,basis,lerp,normal,rect,scale,TAU} from './geo.js'
import {T} from './mesh.js'

const steel=0x353d3e,coal=0x222b30,white=0xe7e0c8,oxide=0xa84d32,amber=0xf1b74c
const stone=0x99998d,zinc=0x7d8989,glass=0x375565,cyan=0x91dfeb

// The two stations share the same operations floor. Positive local z
// faces the road. Leave the central aisle open right up to the issue case.
export function militaryTower(tile,p,y,u,code,signals=false){
  const m=tile.base,n=tile.near,q=basis(p,u),v=normal(u)
  const P=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,r,d,c,t=T.metal,b=m)=>b.box(q(x,z),y+h,w,r,d,c,t,u,h>.1)
  const cover=(x,z,w,r,d,c,t=T.precast)=>{
    box(x,z,0,w,r,d,c,t)
    tile.obstacle(q(x,z),u,w,d,y,r)
  }
  const post=(x,z,h,r,a,c,b=m)=>b.pole(q(x,z),y+h,r,a,c,T.metal,6)
  const k={tile,m,n,y,u,v,q,P,box,cover,post,signals,code}
  operations(k)
  if(signals)relay(k)
  else lookout(k)
}

function rail(k,x,z,h,w,d){
  const {m,n,q,u,y}=k,ps=rect(q(x,z),u,w,d)
  for(let i=0;i<4;i++){
    const a=ps[i],b=ps[(i+1)%4],count=Math.ceil((i%2?d:w)/2.3)
    m.beam(at(a,y+h+1.09),at(b,y+h+1.09),.056,steel,T.metal,4)
    n.beam(at(a,y+h+.52),at(b,y+h+.52),.039,zinc,T.metal,4)
    for(let j=0;j<count;j++)m.pole(lerp(a,b,j/count),y+h,1.09,.041,steel,T.metal,4,.041,false)
  }
}

function operations(k){
  const {tile,m,n,q,u,v,y,P,box,cover,post,signals,code}=k
  const wall=signals?0x87908a:0xa19a87,trim=signals?0x355961:0x695c44
  m.flat(q(0,-2),u,y+.026,13,11,0x788184,T.slab,4.2,3.6)
  cover(0,-7.33,13,4.1,.34,wall)
  for(const s of [-1,1]){
    cover(s*6.33,-2,.34,4.1,10.66,wall)
    cover(s*4.125,3.33,4.75,4.1,.34,wall)
    // Metal shutters have been pulled back
    // into the two pockets, with their guide rails still in the doorway.
    box(s*4.13,3.534,0,4.735,.77,.08,steel,T.slab)
    box(s*6.529,-2,0,.062,.76,10.95,steel,T.slab)
    box(s*4.5,3.565,1.28,2.9,1.46,.12,coal)
    box(s*4.5,3.638,1.39,2.67,1.24,.04,glass,T.glass)
    box(s*4.5,3.655,1.18,3.14,.12,.4,stone,T.precast)
    for(let i=-2;i<=2;i++)box(s*4.5+i*.49,3.694,1.3,.046,1.44,.057,steel,T.metal,n)
    box(s*4.5,3.68,2.11,2.9,.073,.046,steel,T.metal,n)
    box(s*2.14,3.625,0,.78,3.03,.22,trim)
    for(const t of [.12,1.55,2.93])box(s*2.14,3.752,t,.74,.086,.065,steel,T.metal,n)
    box(s*1.92,3.79,.93,.064,.49,.063,zinc,T.metal,n)
    n.panel(q(s*4.32,3.506),u,y+.72,3.45,.57,stone,T.grime)
    // Side elevation. A precast frame, sunshades and an exposed riser.
    for(const z of s<0?[1.29]:[-5.11,-1.91,1.29]){
      box(s*6.537,z,1.47,.115,1.63,2.37,coal)
      box(s*6.601,z,1.56,.04,1.45,2.18,glass,T.glass)
      box(s*6.659,z,3.09,.43,.12,2.66,stone,T.precast)
      n.panel(q(s*6.63,z),[-s*v[0],-s*v[1]],y+2.55,2.16,.46,zinc,T.louver)
    }
    post(s*6.64,2.94,.04,4.21,.099,steel)
    for(const h of [.33,1.82,3.55])box(s*6.625,2.94,h,.26,.059,.28,zinc,T.metal,n)
    // Protected entry bollards stand outside the open centre span.
    for(const z of [4.67,6.71]){
      const x=s*2.75
      post(x,z,0,1.04,.125,amber)
      tile.solid(q(x,z),q(x,z),y,1.04,null,.125)
      for(const h of [.37,.72])post(x,z,h,.144,.131,coal,n)
    }
    for(const z of [-4.95,.84]){
      box(s*2.87,z,3.94,2.42,.16,.38,steel)
      box(s*2.87,z,3.889,2.19,.051,.254,0xd4f1ef,T.light)
    }
    tile.lights.push({p:q(s*2.87,s<0?-4.95:.84),y:y+3.78,kind:'strip',ink:0xbde3e5})
  }
  box(0,3.33,3.07,3.5,1.03,.34,wall,T.precast)
  tile.solid(q(-1.75,3.33),q(1.75,3.33),y+3.07,1.03,null,.17)
  box(0,-2,4.1,13.82,.41,11.8,stone,T.precast)
  tile.obstacle(q(0,-2),u,13.82,11.8,y+4.1,.41)
  box(0,-2,4.51,13.97,.134,11.93,steel)
  box(0,4.32,3.13,5.93,.216,1.97,steel)
  box(0,5.282,3.27,5.92,.742,.207,trim,T.enamel)
  tile.label(q(0,5.393),u,y+3.34,5.15,.595,(signals?'SIGNALS':'CONTROL')+'   /   '+code,trim,1,{ink:white})
  for(const s of [-1,1]){
    m.beam(P(s*2.29,3.64,2.39),P(s*2.29,4.91,3.19),.08,steel,T.metal,4)
    box(s*2.78,5.39,3.4,.124,.47,.044,amber,T.display)
    box(s*1.35,4.281,3.07,1.19,.06,.19,0xffe9b9,T.light)
  }
  // Service wing with a louvred plant room and a pair of exhausts.
  cover(-9.15,-3.52,5.3,3.49,6.94,scale(wall,.84))
  box(-9.15,-3.52,3.49,5.61,.29,7.42,steel)
  for(const x of [-10.26,-8.08]){
    box(x,-.025,.59,1.74,2.34,.12,steel)
    m.panel(q(x,.043),u,y+.69,1.58,2.11,zinc,T.louver)
    post(x,-5.61,3.78,1.12,.34,zinc)
    post(x,-5.61,4.9,.27,.43,coal)
  }
  screens(k)
}

// The status wall reads as one dark bank at distance. A live sweep,
// range rings, station traces and indicator lamps arrive with the desks.
function screens({n,q,u,y,P,box,cover,signals}){
  const phosphor=signals?0x83dbc5:cyan
  box(0,-6.99,.71,6.05,2.67,.28,steel)
  box(0,-6.837,.87,2.76,2.37,.046,0x172c33,T.display)
  const line=(x,h,w,r,c=0x376067)=>n.panel(q(x,-6.801),u,y+h,w,r,c,T.display)
  for(let j=-4;j<=4;j++)line(j*.27,.91,.015,2.24)
  for(let j=-3;j<=3;j++)line(0,2.03+j*.27,2.59,.011)
  const scope=(a,r)=>P(Math.cos(a)*r,-6.779,2.03+Math.sin(a)*r)
  for(const r of [.46,.94])for(let j=0;j<20;j++)
    n.beam(scope(j*TAU/20,r),scope((j+1)*TAU/20,r),.012,0x538f88,T.display,3)
  n.beam(scope(0,0),scope(1.06,.94),.019,phosphor,T.display,4)
  for(const [x,h] of [[-.31,1.68],[.33,2.57],[-.62,2.36],[.67,2.16]])
    n.panel(q(x,-6.749),u,y+h,.075,.053,amber,T.display)
  for(const s of [-1,1]){
    for(const h of [.885,2.106]){
      box(s*2.16,-6.836,h,1.31,1.09,.05,0x263d47,T.display)
      for(let j=0;j<6;j++){
        const w=.33+.67*Math.abs(Math.sin((h+2*j)*s+.77))
        line(s*2.16-.535+w/2,h+.126+j*.148,w,.04,j===4?amber:phosphor)
      }
    }
    const x=s*4.49
    cover(x,-6.54,1.81,3.04,1.12,coal,T.metal)
    for(const h of [.33,1.15,1.97]){
      n.panel(q(x,-5.967),u,y+h,1.65,.52,zinc,T.louver)
      for(let i=0;i<5;i++)lineAt(x-.6+i*.122,-5.965,h+.589,.058,.037,i%4?phosphor:amber)
    }
    for(const z of [-3.45,.09]){
      cover(x,z,2.77,.81,1.16,steel,T.metal)
      box(x,z,.81,2.98,.096,1.32,0x9e9d8b,T.enamel)
      box(x,z-.22,.906,.22,.26,.16,coal)
      box(x,z-.22,1.13,1.18,.69,.101,coal)
      lineAt(x,z-.162,1.193,1.073,.555,0x214756)
      for(let j=0;j<4;j++)lineAt(x-.17+j*.033,z-.15,1.28+.098*j,.47+j*.071,.022,phosphor)
      box(x,z+.29,.907,.75,.046,.244,coal,T.metal,n)
      box(x+.711,z+.28,.918,.37,.018,.268,white,T.enamel,n)
      cover(x,z+1.19,.56,.51,.56,0x435152,T.cloth)
      box(x,z+1.435,.51,.61,.51,.103,0x36434a,T.cloth)
    }
  }
  function lineAt(x,z,h,w,d,c){n.panel(q(x,z),u,y+h,w,d,c,T.display)}
}

function ladder({m,n,P,post},x,z,foot,top){
  for(const s of [-1,1])post(x+s*.347,z,foot,top-foot+.93,.045,steel)
  const count=Math.ceil((top-foot)/.34)
  for(let j=0;j<=count;j++){
    const h=foot+(top-foot)*j/count
    n.beam(P(x-.357,z,h),P(x+.357,z,h),.032,zinc,T.metal,5)
    if(j%5===0)for(const side of [-.347,.347])
      m.beam(P(x+side,z,h),P(x+side,z+.42,h),.046,steel,T.metal,4)
  }
}

// A projecting octagonal cab. Recessed, opaque inner glazing prevents
// the horizon shining through the far side when cheap reflections are on.
function lookout(k){
  const {m,n,q,u,P,y,tile,box,post,code}=k
  box(0,-2,4.644,8.94,5.43,7.74,0x999586,T.precast)
  tile.obstacle(q(0,-2),u,8.94,7.74,y+4.644,5.43)
  box(0,-2,9.5,9.04,.31,7.77,oxide)
  for(const s of [-1,1]){
    box(s*4.26,1.947,4.644,.42,5.3,.24,0x77766d,T.precast)
    box(s*2.76,1.91,6.08,1.71,1.89,.11,steel)
    m.panel(q(s*2.76,1.971),u,y+6.19,1.48,1.67,zinc,T.louver)
    box(s*4.5,-2,6.17,.12,1.61,5.61,glass,T.glass)
    for(let j=-2;j<=2;j++)box(s*4.568,j*1.02-2,6.17,.066,1.61,.079,steel)
    n.panel(q(s*2.76,1.881),u,y+4.66,2.24,1.42,stone,T.grime)
    post(s*3.87,2.048,4.644,5.42,.099,steel)
  }
  box(0,1.92,5.39,2.98,2.98,.145,oxide,T.enamel)
  tile.label(q(0,2.002),u,y+5.59,2.58,2.58,code,oxide,1,{ink:white})
  ladder(k,1.85,-6.231,4.67,9.84)
  box(0,-2,10.074,13.44,.51,12.27,stone,T.precast)
  box(0,-2,10.584,13.54,.167,12.37,steel)
  tile.obstacle(q(0,-2),u,13.54,12.37,y+10.074,.677)
  rail(k,0,-2,10.751,13.24,12.11)
  const ring=(a,b)=>[[-a+1.42,-b],[-a,-b+1.42],[-a,b-1.42],[-a+1.42,b],
    [a-1.42,b],[a,b-1.42],[a,-b+1.42],[a-1.42,-b]].map(([x,z])=>q(x,z-2))
  const sill=ring(4.69,4.09),high=ring(5.54,4.94),inner=ring(4.56,3.96),back=ring(5.41,4.81)
  const bottom=y+11.86,top=y+15.17
  for(let i=0;i<8;i++){
    const j=(i+1)%8,count=i%2?4:1
    const a=sill[i],b=sill[j],c=high[j],d=high[i]
    m.wall(a,b,y+10.751,.979,0x59605e,T.metal)
    m.wall(a,b,y+11.73,.13,oxide,T.enamel)
    tile.solid(a,b,y+10.75,4.42,null,.13)
    for(let t=0;t<count;t++){
      const s=t/count,e=(t+1)/count
      const p=at(lerp(a,b,s),bottom),r=at(lerp(d,c,s),top)
      m.quad(at(lerp(inner[i],inner[j],s),bottom-.025),at(lerp(inner[i],inner[j],e),bottom-.025),
        at(lerp(back[i],back[j],e),top),at(lerp(back[i],back[j],s),top),scale(glass,.83+.093*((i+t)%4)),T.glass)
      tile.glass?.quad(p,at(lerp(a,b,e),bottom),at(lerp(d,c,e),top),r,0x779ea7,T.stairGlass)
      m.beam(p,r,t?.068:.102,t?steel:0x606260,T.metal,5)
    }
    m.beam(at(a,bottom),at(b,bottom),.114,steel,T.metal,5)
    const split=t=>at(lerp(sill[t],high[t],.39),bottom+1.291)
    m.beam(split(i),split(j),.047,steel,T.metal,4)
  }
  box(0,-2,15.17,11.73,.21,10.54,oxide)
  box(0,-2,15.38,11.96,.41,10.73,stone,T.precast)
  box(0,-2,15.79,11.91,.095,10.68,steel)
  tile.obstacle(q(0,-2),u,11.96,10.73,y+15.17,.715)
  tile.obstacle(q(-1.18,-2.88),u,2.09,2.17,y+15.885,1.21)
  rail(k,0,-2,15.885,11.13,9.86)
  box(-1.18,-2.88,15.885,2.09,1.21,2.17,zinc,T.louver)
  for(const [x,z,h] of [[-4.68,-4.68,4.53],[-4.68,1.91,2.64],[4.77,-5.67,5.83],[4.77,1.91,2.7]]){
    post(x,z,15.885,h,.054,steel)
    tile.solid(q(x,z),q(x,z),y+15.885,h,null,.081)
    post(x,z,15.885,.42,.17,zinc)
  }
  mast(k,-1.18,-2.88,17.095,6.2,3)
  dish(k,2.16,-.48,15.885,1.59,.29,.52)
}

// Twin receivers at different elevations and a high lattice mast make
// the lower relay unmistakable beside the overhanging airfield cab.
function relay(k){
  const {q,u,tile,y,m,n,box,post}=k
  box(-1.23,-2.53,4.644,9.14,3.69,8.69,0x889391,T.precast)
  tile.obstacle(q(-1.23,-2.53),u,9.14,8.69,y+4.644,3.69)
  box(-1.23,-2.53,8.334,9.74,.35,9.37,steel)
  tile.obstacle(q(-1.23,-2.53),u,9.74,9.37,y+8.334,.35)
  rail(k,-1.23,-2.53,8.684,9.48,9.18)
  rail(k,0,-2,4.644,13.67,11.55)
  ladder(k,1.52,-7.24,4.74,8.63)
  for(const x of [-4.61,-2.31,-.01,2.29]){
    box(x,1.859,5.73,1.79,1.58,.13,steel)
    box(x,1.933,5.86,1.57,1.33,.054,glass,T.glass)
    box(x,1.968,5.87,.063,1.32,.054,zinc)
    box(x,2.04,7.31,2.01,.104,.53,zinc)
    n.panel(q(x,1.825),u,y+4.64,1.9,1.1,zinc,T.grime)
  }
  for(const z of [-4.91,-2.29,.33]){
    box(3.408,z,5.77,.157,1.47,1.98,steel)
    box(3.499,z,5.84,.059,1.33,1.83,glass,T.glass)
  }
  for(const x of [-5.36,2.91])post(x,-6.95,4.644,4.03,.112,zinc)
  mast(k,-3.5,-4.52,8.684,15.84,6)
  dish(k,.574,-1,8.684,3.24,-.58,.54)
  dish(k,5.11,.23,4.644,1.42,.94,.26)
  box(-4.28,-.32,8.684,2.14,1.14,1.91,steel)
  m.panel(q(-4.28,.643),u,y+8.812,1.94,.89,zinc,T.louver)
}

function mast({m,q,y,tile},x,z,h,size,count){
  // A pair of tapered collision proxies and a separate whip protect
  // the rotor without indexing every strut as a potential obstacle.
  const p=q(x,z),base=y+h+size,width=count===3?.54:1.24
  tile.solid(p,p,y+h,size*.5,null,width)
  tile.solid(p,p,y+h+size*.5,size*.5,null,width*.61)
  tile.solid(p,p,base,2.83,null,.143)
  const ring=i=>{
    const r=width*(1-i/count*.79)
    return [0,1,2].map(j=>at(q(x+Math.cos(j*TAU/3)*r,z+Math.sin(j*TAU/3)*r),y+h+size*i/count))
  }
  let low=ring(0)
  for(let i=0;i<count;i++){
    const high=ring(i+1),c=i%2?white:oxide
    for(let j=0;j<3;j++){
      const a=(j+1)%3
      m.beam(low[j],high[j],.079,c,T.metal,5)
      m.beam(high[j],high[a],.046,c,T.metal,4)
      m.beam(low[j],high[a],.045,c,T.metal,4)
    }
    low=high
  }
  m.pole(p,base-.05,.195,.362,zinc,T.metal,8)
  m.pole(p,base+.12,2.42,.082,steel,T.metal,6,.035)
  m.pole(p,base+2.54,.29,.143,0xe23428,T.red,7)
}

function dish({m,n,q,P,post,tile,y},x,z,h,r,yaw,pitch){
  const height=h+r*1.24,cs=Math.cos(pitch),sn=Math.sin(pitch),a=Math.cos(yaw),b=Math.sin(yaw)
  const point=(s,t,d)=>P(x+r*(s*a+d*b),z+r*(d*a-s*b),height+r*t)
  // A parabolic bowl with separate ribs on the back of the reflector.
  // For a depth of r/4 the horn sits one radius out along the pitched axis.
  const rim=(i,rho,lift=0)=>{
    const angle=TAU*i/16,lateral=rho*Math.cos(angle),rise=rho*Math.sin(angle),depth=.25*rho*rho+lift
    return point(lateral,cs*rise+sn*depth,cs*depth-sn*rise)
  }
  const edge=t=>q(x+r*t*a,z-r*t*b)
  tile.solid(edge(-.8),edge(.8),y+h,r*(1.24+cs+sn*.25),null,r*.52)
  post(x,z,h,r*.31,r*.45,steel)
  post(x,z,h+r*.31,r*.89,r*.17,zinc)
  for(const s of [-1,1]){
    m.beam(point(0,-.38,0),point(s*.31,0,-.16),r*.069,steel,T.metal,6)
    m.beam(point(s*.31,0,-.16),point(0,0,-.03),r*.052,steel,T.metal,6)
  }
  const feed=rim(0,0,1)
  for(let i=0;i<16;i++){
    const next=i+1,c=i%2?0xc6cdca:0xd8dcd6
    m.tri(rim(0,0),rim(i,.5),rim(next,.5),c,T.enamel)
    m.quad(rim(next,.5),rim(i,.5),rim(i,1),rim(next,1),c,T.enamel)
    m.beam(rim(i,1),rim(next,1),.015*r,zinc,T.metal,4)
    if(i%2===0){
      n.beam(rim(0,0,-.037),rim(i,.5,-.021),.019*r,steel,T.metal,4)
      n.beam(rim(i,.5,-.021),rim(i,1,-.007),.019*r,zinc,T.metal,4)
    }
    if(i%4===0)m.beam(rim(i,.81),feed,.017*r,steel,T.metal,4)
  }
  m.beam(feed,rim(0,0,1.14),r*.106,oxide,T.metal,8,r*.048,true)
}
