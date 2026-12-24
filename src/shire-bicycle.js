import {add,bounds,dist,dot,hash,hits,inShape,pad,random,segDist2,sub,surface,TAU,unit,water,width} from './geo.js'
import {T} from './mesh.js'

const halves=[-1,1],axle=.535,tyre=.355
const nickel=0xaaa997,steel=0x626963,brass=0xb68c48,rubber=0x201f1c,hide=0x68412a

// The atlas has reserved the strip behind this particular wall. Check for a
// later path, planting or water revision using survey data, never the order
// in which scenery and obstacles happen to have been emitted.
function clear(tile,f,p,u){
  const samples=[-.79,-.43,0,.43,.79].map(x=>add(p,u,x))
  if(tile.riverDepth&&samples.some(q=>{
    const depth=surface(tile.riverDepth,tile.origin,...q)
    return depth!==0&&depth>-.46
  }))return false
  const box=pad(bounds(samples),2.6)
  for(const g of tile.fs||[]){
    if(g.id===f.id||!hits(g.box,box))continue
    const t=g.tags
    if(g.kind==='area'&&(t.landuse==='flowerbed'||t.building||water(t))){
      if(samples.some(q=>inShape(q,g)))return false
    }else if(g.kind!=='line'||t.tunnel||!(t.highway||t.waterway||t.barrier))continue
    const gap=t.barrier==='hedge'?.74:t.highway||t.waterway?width(t)/2+.33:.39
    for(let i=g.kind==='area'?0:1;i<g.p.length;i++){
      const a=g.p[i?i-1:g.p.length-1],b=g.p[i]
      if(samples.some(q=>segDist2(q,a,b)<gap*gap))return false
    }
  }
  return true
}

// Rotate the whole roadster about the tyre contacts, then pitch it to the
// surveyed grade. Local +z always points into the garden on either frontage.
function pose(p,u,v,y,pitch,lean){
  const c=Math.cos(lean),s=Math.sin(lean),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const vector=(x,h,z=0)=>{
    const up=h*c+z*s,w=z*c-h*s,d=x*cp-up*sp
    return [u[0]*d+v[0]*w,x*sp+up*cp,u[1]*d+v[1]*w]
  }
  const q=(...a)=>{
    const d=vector(...a)
    return [p[0]+d[0],y+d[1],p[1]+d[2]]
  }
  q.vector=vector
  return q
}

export function villageBicycle(tile,f){
  const {bicycle,gate,field,inward}=f.shire||{},h=+f.tags.height
  if(bicycle!==true||!gate||field||f.tags['elsewhere:village']!=='english'||
    f.tags.barrier!=='wall'||f.tags.wall!=='dry_stone'||!(h>=.58&&h<=.96)||
    f.p.length!==2||!inward||Math.abs(Math.hypot(...inward)-1)>.001)return false
  const [a,b]=f.p,along=unit(sub(b,a)),v=unit(inward),u=[v[1],-v[0]]
  if(dist(a,b)<3.45-1e-6||Math.abs(dot(along,v))>.001)return false

  // The first end is the plot corner. Leave a full metre before the gate
  // pillar, even with the front wheel on the uphill side. The leather bag
  // and basket rest against the coping, keeping the spokes off the stone.
  const r=random(hash(f.id+'/roadster',tile.seed)),lean=r(.164,.191)
  const wall=add(a,along,1.27)
  const p=add(wall,v,.209+.203*Math.cos(lean)+Math.min(1.04,h+.113)*Math.sin(lean))
  if(!tile.owns(p))return false
  const y0=tile.h(add(p,u,-axle)),y1=tile.h(add(p,u,axle)),ym=(y0+y1)/2
  if(Math.abs(y1-y0)>.14||Math.abs(tile.h(p)-ym)>.057||
    Math.abs(tile.h(wall)-ym)>.098||!clear(tile,f,p,u))return false

  const q=pose(p,u,v,ym-.003,Math.atan((y1-y0)/(2*axle)),lean)
  const enamel=r.pick([0x223e30,0x272e2c,0x354456,0x602e2b,0x375048])
  const m=tile.base,n=tile.near
  for(const sign of halves)wheel(m,n,q,sign,enamel)
  frame(m,n,q,enamel,r()<.43)
  drivetrain(n,q)
  saddleAndRack(m,n,q,enamel)
  basket(m,n,q,r)

  const foot=add(p,v,-.071)
  tile.solid(add(foot,u,-.745),add(foot,u,.745),Math.min(y0,y1)-.024,1.154+Math.abs(y1-y0),null,.17)
  tile.solids.at(-1).garden=true
  tile.shadows.push([foot,1.024,.309,Math.atan2(u[1],u[0])])
  return true
}

// Sweep an open or closed section around a hub. Share the vertices between
// angular steps so the tyres are round at walking distance without a torus
// per spoke. Each row stores radius, offset, tint and the two normal weights.
function arc(m,q,x,y,profile,steps,material,start=0,end=TAU,closed=true){
  const size=profile.length,base=m.n
  for(let i=0;i<=steps;i++){
    const theta=start+(end-start)*i/steps,a=Math.cos(theta),b=Math.sin(theta)
    for(let j=0;j<size;j++){
      const [r,z,colour,d,w]=profile[j]
      m.vertex(q(x+r*a,y+r*b,z),q.vector(a*d,b*d,w),i/steps,j/size,material,colour)
      if(!i||(!closed&&j===size-1))continue
      const k=base+i*size,l=k+j,t=k+(j+1)%size
      m.indices.push(l-size,l,t,l-size,t,t-size)
    }
  }
}

function wheel(m,n,q,sign,c){
  const x=sign*axle,y=tyre
  arc(m,q,x,y,[
    [.301,-.011,0x625849,-.8,-.6],[.329,-.022,0x322e29,0,-1],
    [tyre,-.01,rubber,.96,-.28],[tyre,.01,rubber,.96,.28],
    [.329,.022,0x322e29,0,1],[.301,.011,0x625849,-.8,.6]
  ],24,T.solid)
  arc(n,q,x,y,[[.308,-.014,nickel,0,-1],[.308,.014,nickel,0,1],[.294,0,steel,-1,0]],24,T.metal)
  m.beam(q(x,y,-.062),q(x,y,.062),.022,steel,T.metal,6,.022,'both')
  for(const s of halves)n.beam(q(x,y,s*.058),q(x,y,s*.075),.014,nickel,T.metal,6,.014,'both')

  // Tangential lacing alternates between the two hub flanges. Eight spokes
  // stay in the distant silhouette and the other sixteen arrive up close.
  for(let i=0;i<24;i++){
    const a=i*TAU/24,b=a+(i%4<2?.87:-.87),z=i%2?.032:-.032
    const spoke=(r,t,w,k)=>q(x+r*Math.cos(t)-Math.sin(t)*k,y+r*Math.sin(t)+Math.cos(t)*k,w)
    const batch=i%3?n:m
    batch.quad(spoke(.019,b,z,-.0017),spoke(.306,a,0,-.0015),
      spoke(.306,a,0,.0015),spoke(.019,b,z,.0017),0x86887f,T.metal)
  }
  const front=sign>0,start=front?.47:.88,end=front?3.85:3.5
  arc(m,q,x,y,[[.364,-.031,c,.6,-.8],[.377,0,c,1,0],[.364,.031,c,.6,.8]],16,T.metal,start,end,false)
  for(const s of halves){
    const a=front?.52:3.38
    n.beam(q(x,y,s*.049),q(x+.369*Math.cos(a),y+.369*Math.sin(a),s*.026),.004,steel,T.metal,4)
  }
  if(!front){
    arc(n,q,x,y,[[.369,-.027,0xded2b8,.8,-.6],[.383,0,0xe5d9c0,1,0],[.369,.027,0xded2b8,.8,.6]],
      5,T.metal,3.03,3.48,false)
    n.beam(q(-.904,.358),q(-.933,.358),.029,nickel,T.metal,8,.024,'both')
    n.beam(q(-.932,.358),q(-.942,.358),.022,0xbf241a,T.solid,8,.019,'both')
  }
}

function frame(m,n,q,c,stepThrough){
  const crank=q(-.09,.29),seat=q(-.235,.775),lower=q(.364,.729),upper=q(.316,.887)
  const tube=(a,b,r=.016)=>m.beam(a,b,r,c,T.metal,6)
  tube(crank,seat,.019)
  tube(crank,lower,.021)
  tube(lower,upper,.025)
  if(stepThrough){
    const elbow=q(-.033,.458)
    tube(q(-.136,.443),elbow)
    tube(elbow,q(.328,.842))
  }else tube(seat,q(.325,.856))
  m.beam(seat,q(-.266,.882),.014,nickel,T.metal,5)
  m.beam(upper,q(.269,1.045),.014,nickel,T.metal,5)
  m.beam(q(.269,1.042),q(.315,1.074),.016,nickel,T.metal,5)
  m.beam(q(.364,.729,-.042),q(.364,.729,.042),.022,c,T.metal,5,.022,'both')
  for(const s of halves){
    const rear=q(-axle,tyre,s*.05),front=q(axle,tyre,s*.05),toe=q(.447,.46,s*.049)
    const dropout=q(-.159,.301,s*.038),bridge=q(-.309,.69,s*.038)
    tube(rear,dropout,.012)
    tube(dropout,crank,.012)
    tube(rear,bridge,.011)
    tube(bridge,seat,.011)
    tube(q(.364,.729,s*.036),toe,.015)
    tube(toe,front,.011)

    // Upright swept bars with return grips, brake levers and cables.
    const grip=q(.227,1.131,s*.245),bend=q(.323,1.101,s*.181)
    m.beam(q(.315,1.074),bend,.012,nickel,T.metal,5)
    m.beam(bend,grip,.012,nickel,T.metal,5)
    m.beam(grip,q(.11,1.143,s*.26),.019,hide,T.solid,6,.021,'both')
    n.beam(grip,q(.146,1.083,s*.258),.006,nickel,T.metal,4)
    const loop=q(.365,.948,s*.113)
    n.beam(grip,loop,.003,rubber,T.solid,3)
    n.beam(loop,q(.38,.713,s*.03),.003,rubber,T.solid,3)
  }
  n.beam(q(.254,1.12,.226),q(.254,1.146,.226),.028,brass,T.brass,8,.017,'both')
  n.beam(q(.32,.876),upper,.028,brass,T.brass,7)
  n.beam(lower,q(.36,.745),.027,nickel,T.metal,7)
  n.beam(q(-.225,.742),seat,.022,nickel,T.metal,7)
}

function drivetrain(n,q){
  const x=-.09,y=.29,z=.079
  arc(n,q,x,y,[[.094,z-.006,steel,0,-1],[.094,z+.006,nickel,.8,.6],[.074,z+.006,steel,-.8,.6]],16,T.metal)
  for(let i=0;i<5;i++){
    const a=i*TAU/5
    n.beam(q(x,y,z),q(x+.081*Math.cos(a),y+.081*Math.sin(a),z),.009,nickel,T.metal,4)
  }
  n.beam(q(x,y,-.096),q(x,y,.096),.023,steel,T.metal,7,.023,'both')
  n.beam(q(-axle,tyre,.072),q(-axle,tyre,.085),.039,steel,T.metal,10,.039,'both')

  // Both chain runs share outer tangents with the front and rear sprockets.
  const dx=x+axle,dy=y-tyre,len=Math.hypot(dx,dy),t=(.039-.094)/len
  for(const s of halves){
    const k=s*Math.sqrt(1-t*t),a=(t*dx-k*dy)/len,b=(t*dy+k*dx)/len
    n.beam(q(-axle+a*.039,tyre+b*.039,z),q(x+a*.094,y+b*.094,z),.005,rubber,T.solid,4)
    const px=x+s*.128,py=y-s*.083
    n.beam(q(x,y,s*.095),q(px,py,s*.095),.013,nickel,T.metal,5)
    n.beam(q(px,py,s*.095),q(px,py,s*.189),.019,rubber,T.solid,4,.019,'both')
    n.beam(q(px,py,s*.184),q(px,py,s*.192),.015,0xc18736,T.solid,4,.015,'both')
  }
}

function saddleAndRack(m,n,q,c){
  // Padded cantle, narrow nose and the pair of springs below the saddle.
  const sections=[[-.385,.928,.076],[-.31,.935,.095],[-.209,.919,.033],[-.132,.923,.019]]
  const edge=(i,s,b=0)=>{
    const [x,y,w]=sections[i]
    return q(x,y-b,s*w)
  }
  for(let i=1;i<sections.length;i++){
    m.quad(edge(i-1,-1),edge(i-1,1),edge(i,1),edge(i,-1),hide)
    for(const s of halves)m.quad(edge(i-1,s),edge(i,s),edge(i,s,.034),edge(i-1,s,.034),0x4f3323)
  }
  for(const i of [0,3])m.quad(edge(i,-1),edge(i,1),edge(i,1,.034),edge(i,-1,.034),0x533523)
  for(const s of halves){
    n.beam(q(-.266,.88),q(-.33,.86,s*.054),.009,steel,T.metal,4)
    n.beam(q(-.33,.86,s*.054),q(-.33,.904,s*.054),.019,steel,T.metal,6,.015)
    n.beam(q(-.367,.927,s*.057),q(-.367,.934,s*.057),.006,brass,T.brass,5,.006,'both')
    const rack=q(-.777,.762,s*.076)
    m.beam(q(-axle,tyre,s*.057),rack,.008,steel,T.metal,4)
    m.beam(rack,q(-.353,.762,s*.076),.01,c,T.metal,4)
    n.beam(q(-.353,.762,s*.076),q(-.221,.729),.006,steel,T.metal,4)
  }
  for(const x of [-.777,-.63,-.5,-.353])m.beam(q(x,.762,-.076),q(x,.762,.076),.008,c,T.metal,4)

  // A single tapered pannier sits on the wall side, clear of the chain.
  const a=[q(-.711,.462,-.194),q(-.386,.462,-.194),q(-.386,.462,-.081),q(-.711,.462,-.081)]
  const b=[q(-.752,.751,-.201),q(-.375,.751,-.201),q(-.375,.751,-.077),q(-.752,.751,-.077)]
  for(let i=0;i<4;i++)m.quad(a[i],b[i],b[(i+1)%4],a[(i+1)%4],0x50392b)
  m.quad(...b,0x73523b)
  n.quad(q(-.754,.754,-.206),q(-.371,.754,-.206),q(-.396,.635,-.206),q(-.721,.635,-.206),hide)
  for(const x of [-.659,-.461]){
    n.beam(q(x,.754,-.202),q(x,.578,-.202),.012,0x372c24,T.solid,4)
    n.beam(q(x,.621,-.203),q(x,.602,-.203),.016,brass,T.brass,4)
  }
}

function basket(m,n,q,r){
  const sectors=12,centre=.584
  const cane=(i,t,out=0)=>{
    const a=i*TAU/sectors
    return q(centre+(.126+t*.047+out)*Math.cos(a),.768+t*.252,(.153+t*.046+out)*Math.sin(a))
  }
  // Open basket, dark inside floor, rolled rim and a weave alternating over
  // and under the willow stakes. Only the coarser shell persists at distance.
  const floor=q(centre,.768),tints=[0xbc9055,0xa88050,0xb5884d,0xc19960]
  for(let i=0;i<sectors;i++){
    const k=i+1
    m.tri(floor,cane(k,0),cane(i,0),0x624329)
    m.quad(cane(i,0),cane(i,1),cane(k,1),cane(k,0),0x775531)
    m.beam(cane(i,1),cane(k,1),.01,0xc4985e,T.solid,5)
    n.beam(cane(i,0,.004),cane(i,1,.004),.006,0xb08a54,T.solid,4)
    for(let row=0;row<8;row++){
      const a=(row+.053)/8,b=(row+.917)/8,out=(row+i)%2?.012:.003
      n.quad(cane(i,a,out),cane(i,b,out),cane(k,b,.015-out),cane(k,a,.015-out),r.pick(tints))
    }
  }
  for(const s of halves){
    m.beam(q(axle,tyre,s*.05),q(.68,.77,s*.094),.006,steel,T.metal,4)
    m.beam(q(.31,.921,s*.019),q(.452,.94,s*.112),.007,steel,T.metal,4)
    n.beam(q(.453,.771,s*.048),q(.7,.771,s*.048),.006,steel,T.metal,4)
  }
  // Unlit dynamo lamp. This is fixed garden scenery, never a light source
  // for the night-time spawn system or a rideable/lootable vehicle.
  m.beam(q(.705,.809),q(.793,.809),.021,steel,T.metal,8,.044,'both')
  n.beam(q(.784,.809),q(.797,.809),.047,nickel,T.metal,10,.046,'both')
  n.beam(q(.797,.809),q(.805,.809),.04,0xe3dabc,T.solid,10,.034,'both')
}
