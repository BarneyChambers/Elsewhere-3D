import {at,add,basis,normal,rect,scale,TAU,random,hash} from './geo.js'
import {T} from './mesh.js'
import {skylineShapes} from './skyline-shapes.js'

const chalk=0xeee9d8,iron=0x38484c,teal=0x15636a,orange=0xdf632c,red=0xc64434
const yellow=0xf3bf47,slab=0xaaa99e,zinc=0x929e9f,glass=0x55829a
const rad=Math.PI/180

// Local x follows the frontage. The gate is at positive z. The survey
// supplies the datum even when the other half lies in the next sector.
function tools(tile,f){
  const a=f.yard,{centre:p,u,h}=a,q=basis(p,u),m=tile.base,n=tile.near
  function box(x,z,y,w,r,d,c,t=T.metal,solid=false){
    m.box(q(x,z),h+y,w,r,d,c,t,u,y>.2)
    if(solid)tile.obstacle(q(x,z),u,w,d,h+y,r)
  }
  const beam=(x,z,y,X,Z,Y,r,c)=>m.beam(at(q(x,z),h+y),at(q(X,Z),h+Y),r,c,T.metal,5)
  const sign=(x,z,y,w,r,text,c=teal,side=1)=>tile.label(q(x,z),u,h+y,w,r,text,c,side)
  return {tile,f,a,q,m,n,h,p,u,box,beam,sign}
}

function directory({a,box,sign}){
  const radio=a.code==='radio'
  for(const x of [-2.8,2.8])box(x,0,0,.27,4.58,.27,iron,T.metal,true)
  box(0,0,1.22,7,3.12,.38,radio?teal:iron,T.metal,true)
  box(0,0,4.34,7,.26,.51,radio?red:yellow)
  sign(0,.2,2.42,6.78,1.55,radio?'RELAY RIDGE':'RECOVERY PARK',radio?teal:iron)
  sign(0,.2,1.52,5.81,.63,radio?'SATELLITE  /  RADIO':'SCALE  /  RECYCLING',radio?teal:iron)
}

function serviceOffice({f,a,box,sign,m,n,q,u,h}){
  const {w,d}=a,top=+f.tags.height,front=d/2,radio=a.type==='operations'
  const c=radio?teal:orange
  box(0,0,-.1,w,top-.33,d,0xbfbab0,T.precast,true)
  box(0,0,top-.43,w,.43,d,c)
  for(const s of [-1,1]){
    const z=s*(front+.02)
    for(let i=0;i<(radio?2:1);i++){
      const y=i*3+1.17
      box(0,z,y,w-.58,1.64,.086,glass,T.glass)
      for(let x=1-w*.5;x<w*.5;x+=2.5)n.box(q(x,z+s*.05),h+y,.095,1.64,.14,iron,T.metal,u)
      box(0,z,y-.19,w-.45,.2,.3,iron)
    }
    box(s*(w*.5-.36),0,0,.7,top-.43,d+.01,c,T.seam)
  }
  box(0,front+.1,0,4.3,3.35,.32,iron)
  for(const s of [-1,1])n.panel(q(s*.94,front+.265),u,h+.04,1.78,2.69,chalk,T.door)
  box(0,front+.81,3.12,11.4,.28,1.7,c)
  sign(0,front+.18,3.46,radio?12.5:8.6,radio?1.03:.88,radio?'NETWORK OPERATIONS':'SCALE HOUSE',c)
  for(const x of [-.3,.3])m.pole(q(x*w,-2),h+top-.43,.39,.55,iron,T.metal,10)
}

function cooler({q,h,u,m,n,box}){
  box(0,0,0,9,3.1,6,0xc0c4bb,T.louver,true)
  for(const z of [-2.97,2.97])for(const x of [-4.4,0,4.4])box(x,z,0,.15,3.13,.15,teal)
  for(const x of [-2.2,2.2]){
    m.pole(q(x,0),h+3.1,.17,1.88,iron,T.metal,14)
    m.pole(q(x,0),h+3.26,.14,.38,zinc,T.metal,9)
    for(let i=0;i<4;i++){
      const t=i*Math.PI/4
      const axis=[u[0]*Math.cos(t)-u[1]*Math.sin(t),u[1]*Math.cos(t)+u[0]*Math.sin(t)]
      n.flat(q(x,0),axis,h+3.28,3.48,.18,slab)
    }
  }
}

function weighbridge({m,n,q,u,h,box,sign}){
  m.flat(q(0,0),u,h+.04,6,16,iron,T.iron,3,8)
  for(const s of [-1,1]){
    box(s*2.79,0,0,.36,.24,16,yellow,T.metal,true)
    m.flat(q(s*1.02,0),u,h+.055,.81,16,zinc,T.hatch,1,7)
    for(const z of [-7.8,7.8])box(s*2.78,z,0,.3,1.47,.3,orange,T.metal,true)
  }
  for(let z=-6;z<7;z+=2)n.flat(q(0,z),u,h+.069,5.12,.06,chalk)
  box(-2.7,-5,0,.18,2.5,.18,iron,T.metal,true)
  box(-2.7,-5,1.9,1.62,.8,.3,iron)
  sign(-2.7,-4.84,2.06,1.48,.5,'0.00 t',iron)
}

// Clear loading portals at both ends have the same width as the
// central aisle. Only the side bays contain equipment or baled stock.
function transfer({tile,p,u,q,m,n,h,box,beam,sign}){
  m.flat(p,u,h+.024,38,38,slab,T.slab,10,10)
  for(const s of [-1,1]){
    box(18.76*s,0,0,.45,9,38,teal,T.seam,true)
    box(18.45*s,0,0,.35,2.12,38,slab,T.precast,true)
    box(18.48*s,0,6.13,.17,1.95,37.8,glass,T.glass)
    box(0,18.79*s,7.22,38,1.78,.39,teal,T.seam,true)
    for(const x of [-13.17,13.17])box(x,18.79*s,0,11.3,7.23,.38,0x799292,T.seam,true)
    sign(0,19.02*s,7.43,13,1.33,s===1?'TRANSFER   01':'TRANSFER   02',teal,s)
    for(const x of [-7.44,7.44]){
      box(x,18.76*s,0,.51,7.4,.48,yellow,T.metal,true)
      for(let k=.4;k<3;k+=.68)box(x,s*18.76,k,.54,.32,.52,iron)
    }
    m.tri(at(q(-19*s,19*s),h+9),at(q(19*s,19*s),h+9),at(q(0,19*s),h+12),teal,T.seam,12,1.2)
    m.quad(at(q(0,-19*s),h+12),at(q(0,19*s),h+12),at(q(19*s,19*s),h+9),at(q(19*s,-19*s),h+9),0x6e8181,T.seam,12,6)
    m.flat(q(6*s,0),u,h+.049,.19,38,yellow)
    for(let z=-18;z<=18;z+=6){
      box(s*18.25,z,0,.31,9,.34,iron,T.metal,true)
      beam(18.25*s,z,8.68,0,z,11.7,.145,iron)
      beam(18.25*s,z,8.68,0,z,8.68,.11,iron)
      for(let k=0;k<3;k++){
        beam(k*s*6,z,11.7-k,6*(k+1)*s,z,8.68,.084,chalk)
      }
      n.box(q(9*s,z),h+8.5,2.91,.11,.32,chalk,T.light,u)
    }
  }
  tile.obstacle(p,u,38,38,h+9,3)
  for(const x of [-15.7,-11.3])for(let z=-13;z<=13;z+=4){
    const count=2+(hash(x+'/'+z)%3)
    box(x,z,.04,3.4,.2,3.23,0x8c6540,T.wood)
    for(let k=0;k<count;k++)box(x,z,.25+k*1.04,3.2,1,3.1,k%2?0xc1905a:0xb99570,T.boards)
    tile.obstacle(q(x,z),u,3.4,3.23,h,count*1.04+.24)
    for(const dx of [-.84,.84])n.box(q(x+dx,z),h+.24,.081,count*1.04+.03,3.14,iron,T.metal,u)
  }
  // Feed belt rises to the compactor over a rack of yellow trestles.
  box(13,-11,.04,7.5,5.55,7,teal,T.seam,true)
  box(13,-11,5.59,7.8,.41,7.38,yellow)
  m.quad(at(q(10,14),h+.8),at(q(16,14),h+.8),at(q(16,-8),h+4.8),at(q(10,-8),h+4.8),iron,T.hatch,4,11)
  for(const x of [10,16])beam(x,14,.8,x,-8,4.8,.19,orange)
  for(let k=0;k<=10;k++){
    const z=14-k*2.2,y=.8+k*.4
    for(const x of [10,16])box(x,z,0,.23,y,.23,yellow)
    n.box(q(13,z),h+y,5.94,.08,.1,zinc,T.metal,u)
    tile.obstacle(q(13,z),u,6.22,2.19,h,y+.1)
  }
}


// A skip has a solid packed load below the lip. Its contents and colour
// follow the sorting stream on the atlas rather than the sector seed.
function skip({a,f,box,m,n,q,h,u,sign,tile}){
  const c=a.colour,r=random(hash(f.id)),edge=scale(c,.72)
  box(0,0,0,8,.23,12,iron)
  box(0,0,.23,7.76,1.61,11.7,0x746c59,T.litter)
  tile.obstacle(q(0,0),u,8,12,h,2.8)
  for(const s of [-1,1]){
    box(3.9*s,0,.23,.19,2.38,12,c,T.seam)
    box(0,s*5.89,.23,7.82,2.38,.21,c,T.seam)
    box(0,s*5.83,2.61,8,.19,.33,edge)
    box(3.83*s,0,2.61,.33,.19,11.74,edge)
    sign(0,6.02*s,.88,6.86,.99,a.number+'   '+a.material.toUpperCase(),c,s)
    for(let z=-5;z<=5;z+=2)n.box(q(s*3.98,z),h+.3,.11,2.23,.19,edge,T.metal,u)
    for(const x of [-3.6,3.6])n.box(q(x,6*s),h+.46,.2,1.85,.06,yellow,T.metal,u)
  }
  for(let z=-4.96;z<5.4;z+=1.41)for(let x=-3.21;x<3.6;x+=1.27){
    const y=r(.24,.87),p=q(x+r(-.09,.09),z+r(-.1,.1))
    if(a.material==='metal')n.pole(p,h+1.83,y,.49,r.pick([iron,zinc,0xad6a4e]),T.rust,7,.38)
    else if(a.material==='glass')n.pole(p,h+1.83,y,.48,r.pick([0x428375,0x648e77,0x96b6b1]),T.glass,6,.24)
    else n.box(p,h+1.82,1.14,y,1.27,a.material==='paper'?r.pick([0xd6bf9f,chalk,0xad8561]):r.pick([red,teal,chalk,yellow,glass]),a.material==='paper'?T.paper:T.metal,u)
  }
}

function landfill({a,f,tile,p,u,q,m,n,h,box,sign}){
  const capped=a.capped,height=+f.tags.height,c=capped?0x8d9850:0x996b47
  const tex=capped?T.grass:T.gravel
  // Three lifts, separated by level service benches. Each has its own
  // collision envelope so the lower apron stays clear above the slope.
  let w=a.w,d=a.d
  for(let j=0;j<3;j++){
    const y=h+j*height/3
    const lo=rect(p,u,w,d),hi=rect(p,u,w-5,d-5)
    for(let i=0;i<4;i++){
      const k=(i+1)%4
      m.quad(at(lo[k],y),at(lo[i],y),at(hi[i],y+height/3),at(hi[k],y+height/3),scale(c,1-.063*j),tex,(i%2?d:w)/3,1.3)
    }
    tile.obstacle(p,u,w,d,y,height/3)
    m.flat(p,u,y+height/3,w-5,d-5,c,tex,w/3,d/3)
    w-=6;d-=6
  }
  // Gas wells and a manifold run across the finished crest.
  for(const x of [-8,0,8]){
    m.pole(q(x,-4),h+height,2.41,.23,iron,T.metal,8)
    n.pole(q(x,-4),h+height+1.96,.23,.37,yellow,T.metal,9)
    m.pole(q(x,-4),h+height+2.38,.3,.49,orange,T.metal,8,.13)
  }
  m.beam(at(q(-8,-4),h+height+.56),at(q(8,-4),h+height+.56),.13,zinc,T.metal,6)
  if(!capped){
    const r=random(hash(f.id))
    m.flat(q(0,3),u,h+height+.03,w,11,0x584f40,T.litter,8,4)
    for(let k=0;k<86;k++){
      const x=r(-10.6,10.6),z=r(-1.7,7.5)
      n.box(q(x,z),h+height+.02,r(.41,1.9),r(.18,.71),r(.43,1.04),r.pick([0xa4977c,0x746651,iron,slab,0x995639,0xb4a48d]),T.litter,u)
    }
  }
  box(0,18.78,0,5.82,1.82,.19,iron,T.metal,true)
  sign(0,18.9,.47,5.58,1.11,capped?'01   CAPPED':'02   ACTIVE',capped?teal:orange)
}

const towerBay=8
function lattice({tile,q,u,h,m,n,box,beam}){
  for(const x of [-6.6,6.6])for(const z of [-6.6,6.6]){
    box(x,z,0,2.65,1.35,2.65,slab,T.precast,true)
    box(x,z,1.35,1.47,.25,1.47,iron,T.metal,true)
  }
  // Four tapered legs leave the middle open. Start bracing over
  // people's heads so the entire ground bay is passable.
  for(let i=0;i<10;i++){
    const a=6.6-.565*i,b=a-.565,y=i*towerBay+1.5,top=y+towerBay,c=i%2?chalk:red
    const lower=rect(q(0,0),u,2*a,2*a),upper=rect(q(0,0),u,2*b,2*b)
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      const foot=lower[j],tip=upper[j]
      m.beam(at(foot,h+y),at(tip,h+top),.29,c,T.metal,6,.25)
      m.beam(at(tip,h+top),at(upper[k],h+top),.15,c,T.metal,5)
      const rise=i?0:2.05
      const low=i?lower:rect(q(0,0),u,2*(a-.565*rise/towerBay),2*(a-.565*rise/towerBay))
      for(const [s,t] of [[j,k],[k,j]])m.beam(at(low[s],h+y+rise),at(upper[t],h+top),.103,c,T.metal,4)
      tile.solid(foot,tip,h+y,towerBay,null,.28)
      tile.solid(low[j],low[k],h+y+rise,towerBay-rise,null,.12)
    }
    if(i===4||i===8){
      const span=b+.91
      box(0,0,top,2*span,.28,2*span,iron,T.metal,true)
      for(const side of [-1,1]){
        for(const k of [-span,0,span])beam(side*span,k,top,side*span,k,top+1.24,.05,yellow)
        beam(side*span,-span,top+1.24,side*span,span,top+1.24,.064,yellow)
        beam(-span,side*span,top+1.24,span,side*span,top+1.24,.064,yellow)
        box(0,side*(b+.02),top-4.1,1.05,3.55,.45,chalk,T.louver)
      }
    }
  }
  for(const x of [-.32,.32])m.pole(q(x,-.47),h+3.7,77.8,.066,iron,T.metal,5)
  for(let y=4;y<81;y+=.7)n.box(q(0,-.47),h+y,.72,.04,.06,slab,T.metal,u)
  for(let j=0;j<4;j++)m.pole(q(0,0),h+81.5+j*3.5,3.5,.51-.09*j,j%2?chalk:red,T.metal,8)
  m.pole(q(0,0),h+95.5,.5,.32,red,T.tail,8)
  tile.solid(q(0,0),q(.1,0),h+81.5,14.5,null,.46)
}

function cellular({p,q,h,u,m,n,box,tile}){
  box(0,0,0,4.9,.48,4.9,slab,T.concrete,true)
  m.pole(p,h+.47,34.5,.75,zinc,T.metal,12,.36)
  tile.solid(p,q(.03,0),h+.47,34.5,null,.71)
  for(const y of [22,30,34])m.pole(p,h+y,.24,1.51,iron,T.metal,10)
  for(let i=0;i<3;i++){
    const t=i*TAU/3,post=q(Math.sin(t)*2.18,Math.cos(t)*2.18)
    const axis=[u[0]*Math.cos(t)+u[1]*Math.sin(t),u[1]*Math.cos(t)-u[0]*Math.sin(t)]
    for(const y of [30.85,33.5]){
      m.beam(at(p,h+y),at(post,h+y),.127,iron,T.metal,6)
      m.box(post,h+y,1.95,.117,.16,iron,T.metal,axis,true)
    }
    for(const x of [-.69,0,.69])m.box(add(post,axis,x),h+30.27,.47,4.35,.29,chalk,T.enamel,axis,true)
    m.beam(at(p,h+22.56),at(post,h+22.56),.84,chalk,T.metal,10,.92,true)
  }
  m.pole(p,h+34.97,1.03,.16,red,T.tail,7)
  tile.obstacle(p,u,5.23,5.23,h+30,4.65)
  box(0,-2.86,0,2.6,1.85,1.17,teal,T.louver,true)
}


// A parabolic reflector in its own pitched frame. The feed is at
// r²/(4 * depth), not at the centre of a flat circular plate.
function dishFrame(a,height){
  const r=a.radius,b=a.bearing*rad,t=a.tilt*rad,cs=Math.cos(t),sn=Math.sin(t)
  const q=basis(a.centre,a.u),bottom=height-2*cs*r
  const axis=height-r*(cs+sn*.3125)
  function point(x,z,y){
    const p=q(x*Math.cos(b)+z*Math.sin(b),z*Math.cos(b)-x*Math.sin(b))
    return at(p,a.h+y)
  }
  const dish=(d,k,offset=0)=>{
    const x=r*d*Math.cos(k),y=r*d*Math.sin(k),z=r*d*d*.3125+offset
    return point(x,cs*z-sn*y,axis+cs*y+sn*z)
  }
  return {r,dish,point,axis,bottom}
}

function dish({tile,f,a,m,n,q,u,h,box,sign}){
  const {r,dish:rim,point,axis,bottom}=dishFrame(a,+f.tags.height)
  const sides=24,feed=rim(0,0,.8*r)
  box(0,0,0,7,.46,7,slab,T.concrete,true)
  m.pole(q(0,0),h+.46,axis-1.1,2.14,0xd2cdbb,T.precast,12,1.63)
  tile.obstacle(q(0,0),u,3.77,3.77,h+.42,axis-.42)
  for(const y of [1.13,axis-1.77])m.pole(q(0,0),h+y,.42,2.32,teal,T.metal,12)
  for(const s of [-1,1]){
    m.beam(point(s*1.26,0,axis-1.52),point(s*2.65,-.47,axis-.35),.34,iron,T.metal,8)
    m.beam(point(0,-.47,axis-.35),point(s*2.72,-.47,axis-.35),.5,orange,T.metal,10,.48,true)
  }
  for(let i=0;i<sides;i++){
    const k=i*TAU/sides,j=(i+1)*TAU/sides
    const c=i%2?0xedeade:0xf7f5ee
    m.tri(rim(0,0),rim(.25,k),rim(.25,j),c,T.enamel)
    for(let t=.25;t<1;t+=.25){
      m.quad(rim(t,j),rim(t,k),rim(t+.25,k),rim(t+.25,j),c,T.enamel)
    }
    m.beam(rim(1,k),rim(1,j),.124,iron,T.metal,5)
    if(i%2===0)for(let t=0;t<1;t+=.25)n.beam(rim(t,k,-.14),rim(t+.25,k,-.14),.095,zinc,T.metal,5)
    if(i%6===0)m.beam(rim(.93,k),feed,.094,zinc,T.metal,6)
    // The low edge can overhang the plinth. Keep the space below the
    // raised reflector open and give each edge its actual elevation.
    const p=rim(1,k),v=rim(1,j)
    tile.solid([p[0],p[2]],[v[0],v[2]],Math.min(p[1],v[1])-.13,Math.abs(p[1]-v[1])+.26,null,.14)
  }
  m.beam(rim(0,0,.71*r),feed,.57,teal,T.metal,9,.31,true)
  m.beam(feed,rim(0,0,.83*r),.34,orange,T.metal,9,.25,true)
  sign(0,2.19,1.65,2.1,.91,f.tags.ref,teal)
}

const builders={directory,transfer,scale:serviceOffice,operations:serviceOffice,cooler,weighbridge,skip,cell:landfill,lattice,cellular,dish}
export function buildYard(tile,f){
  const render=builders[f.yard.type]
  if(render)render(tools(tile,f))
}

// The horizon uses the same dish frame and mast tapers as the close mesh.
export function yardSkyline(f,origin,vertex,indices){
  const a=f.yard,{centre:p,u,h,type}=a
  if(!['lattice','cellular','dish','transfer','operations'].includes(type))return
  const {block,put,quad}=skylineShapes(origin,vertex,indices)
  const q=basis(p,u),top=+f.tags.height
  if(type==='dish'){
    const {dish,axis}=dishFrame(a,top)
    block(rect(p,u,3.8,3.8),h,h+axis,slab)
    const ring=d=>{
      const v=dish(1,d)
      return put([v[0],v[2]],v[1],chalk)
    }
    const centre=put(p,h+axis,chalk)
    for(let i=0;i<12;i++)indices.push(centre,ring(i*TAU/12),ring((i+1)*TAU/12))
  }else if(type==='lattice'){
    for(let i=0;i<10;i++){
      const color=i%2?chalk:red,lo=6.6-.565*i,hi=lo-.565,y=h+i*towerBay+1.5
      const lower=rect(p,u,lo*2,lo*2),upper=rect(p,u,hi*2,hi*2)
      for(let j=0;j<4;j++){
        const k=(j+1)%4,dim=j%2?u:normal(u)
        const ribbon=(s,t,r)=>quad(put(add(s,dim,-r),y,color),put(add(s,dim,r),y,color),put(add(t,dim,r),y+8,color),put(add(t,dim,-r),y+8,color))
        ribbon(lower[j],upper[j],.4)
        ribbon(lower[j],upper[k],.19)
      }
    }
    block(rect(q(0,0),u,.94,.94),h+81.5,h+top,red)
  }else if(type==='cellular'){
    block(rect(p,u,1,1),h,h+top,zinc)
    block(rect(p,u,4.3,4.3),h+30,h+34.5,chalk)
  }else block(f.p,h,h+top-(type==='transfer'?2:0),type==='transfer'?teal:slab,zinc)
}
