import {T} from './surfaces.js'

const cream=0xf8e2b6,copper=0xc5824c,verdigris=0x276563,iron=0x293f41,cedar=0x704331
const sides=[-1,1]

// Transverse sections for the small platforms. A branch shelter slopes
// away from the rails. At a terminus the open fan above the gable board
// is carried by a curved steel truss under a zinc skin.
function trainshed(g,c){
  const {m,n,point,edge,half,end,halt,span}=g
  const section=end?[[-1,3.217],[-.92,3.556],[-.66,3.867],[-.344,4.051],[0,4.127],
    [.344,4.051],[.66,3.867],[.92,3.556],[1,3.217]]:
    halt?[[-1,3.624],[1,3.231]]:[[-1,3.226],[0,3.781],[1,3.226]]
  const at=(x,i,up=0)=>point(x,section[i][0]*edge,section[i][1]+up)
  const count=Math.ceil(span/(end?2.358:1.674))
  for(let i=1;i<section.length;i++){
    m.quad(at(-half,i-1),at(half,i-1),at(half,i),at(-half,i),c,T.seam,span*.579,.51)
    for(let j=0;j<=count;j++){
      const x=(j/count-.5)*(span-.121)
      m.beam(at(x,i-1,-.031),at(x,i,-.031),.064,end?iron:cedar,T.metal,5)
    }
    for(const s of sides){
      const x=s*(half-.061)
      if(!end){
        m.quad(at(x,i-1),at(x,i),point(x,section[i][0]*edge,3.19),
          point(x,section[i-1][0]*edge,3.19),cedar,T.woodwork)
      }else{
        m.tri(point(x,0,3.21),at(x,i-1),at(x,i),verdigris,T.screen,3,4)
        n.beam(point(x,0,3.21),at(x,i,-.018),.037,copper,T.brass,5)
      }
    }
  }
  if(halt){
    for(const s of sides)m.beam(at(-half,s<0?0:1,-.052),at(half,s<0?0:1,-.052),.065,iron,T.metal,6)
  }else m.beam(at(-half,(section.length-1)/2),at(half,(section.length-1)/2),.061,copper,T.brass,6)
}

// A raised, screened ridge vents the waiting hall during heavy rain.
// Keep the light well between the two outer pairs of canopy posts.
function monitor(g){
  const {q,u,y,span,half,edge,point,m,n}=g
  const c=.624,e=half-.061
  m.box(q(0,0),y+3.648,span-.126,.522,c*2,iron,T.louver,u,true)
  m.box(q(0,0),y+4.136,span-.035,.095,1.469,cream,T.woodwork,u,true)
  for(const s of sides){
    m.quad(point(-half,s*edge,3.226),point(half,s*edge,3.226),
      point(half,s*c,3.753),point(-half,s*c,3.753),verdigris,T.seam,span,.84)
    m.quad(point(-half,s*.722,4.221),point(half,s*.722,4.221),
      point(half,0,4.542),point(-half,0,4.542),verdigris,T.seam,span,.6)
    m.panel(q(0,s*.638),u,y+3.738,span-.186,.406,cream,T.screen,Math.ceil(span/.213),2)
    const x=s*e
    m.tri(point(x,-.721,4.21),point(x,.721,4.21),point(x,0,4.537),cedar,T.woodwork)
    for(const side of sides){
      m.tri(point(x,side*edge,3.22),point(x,side*c,3.689),point(x,side*c,3.22),iron,T.louver)
      n.beam(point(x,side*edge,3.244),point(x,side*c,3.757),.059,copper,T.brass,5)
    }
  }
  m.box(q(0,0),y+3.184,span-.12,.496,1.212,cedar,T.woodwork,u,true)
  m.beam(point(-half,0,4.492),point(half,0,4.492),.074,copper,T.brass,6)
  for(let i=0;i<=8;i++){
    const x=(i/8-.5)*(span-.292)
    for(const s of sides)n.box(q(x,s*.643),y+3.698,.076,.469,.119,cream,T.woodwork,u)
  }
}

// A row of shallow transverse vaults crowns the inland interchange.
function vaults(g){
  const {span,edge,half,m,n,point,colour}=g
  const count=span>9?3:2,w=span/count
  const profile=[[0,0],[.074,.332],[.257,.702],[.5,.822],[.743,.702],[.926,.332],[1,0]]
  for(let j=0;j<count;j++){
    const start=j*w-half
    const p=(i,z,t=0)=>point(start+profile[i][0]*w,z,3.212+profile[i][1]+t)
    for(let i=1;i<profile.length;i++){
      m.quad(p(i-1,-edge),p(i,-edge),p(i,edge),p(i-1,edge),0xb26341,T.seam,.631,1.841)
      for(const s of sides){
        const z=s*(edge-.034)
        const fan=point(start+w*.5,z,3.205)
        m.tri(fan,p(i-1,z),p(i,z),colour,T.screen,5,3)
        m.quad(p(i-1,s*edge,-.114),p(i,s*edge,-.114),p(i,s*edge,.041),p(i-1,s*edge,.041),cream,T.ashlar)
        if(i<profile.length-1)n.beam(fan,p(i,z,-.029),.034,copper,T.metal,5)
      }
    }
    n.beam(p(3,-edge),p(3,edge),.049,iron,T.metal,6)
  }
}

// The larger city trainshed has paired, triangulated shells on transverse
// outriggers. Each high point is tied to the centre of a support bay.
function folds(g){
  const {span,half,edge,point,m,n,colour}=g
  for(const s of sides){
    const centre=s*span*.31,peak=point(centre,0,4.619)
    const ends=[s*(half-.035),0]
    for(const side of sides){
      const z=side*edge,shoulder=point(centre,z,3.966),web=z-side*.067
      for(const x of ends){
        const corner=point(x,z,3.218),keel=point(x,0,3.462)
        m.tri(corner,peak,shoulder,cream,T.metal)
        m.tri(corner,keel,peak,colour,T.metal)
        if(x)m.tri(point(x,0,3.202),corner,keel,iron,T.louver)
        n.beam(corner,peak,.049,iron,T.metal,5)
        m.quad(corner,shoulder,point(centre,z,3.821),point(x,z,3.116),copper,T.brass)
        m.tri(point(centre,web,3.206),point(centre,web,3.939),point(x,web,3.212),iron,T.screen,7,3)
      }
      m.beam(point(centre,0,3.159),point(centre,web,3.859),.065,iron,T.metal,5)
      n.beam(point(centre,z,3.194),peak,.051,copper,T.metal,5)
    }
    m.beam(point(centre,0,3.157),point(centre,0,4.552),.081,iron,T.metal,6)
  }
}

export function platformRoof(g,city){
  if(!g.hub)return trainshed(g,city.port?verdigris:city.frozen?iron:0x944734)
  if(city.metro||g.f.railStop.size>14)return folds(g)
  if(city.humid||city.port||city.frozen)return monitor(g)
  vaults(g)
}
