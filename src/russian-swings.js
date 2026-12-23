import {at,basis,hash,normal} from './geo.js'
import {cityAt} from './regions.js'
import {T} from './surfaces.js'

const sides=[-1,1],cream=0xffedbf,iron=0x333e40,ochre=0xe8a435
const red=0xc93928,blue=0x136d8f,green=0x2c624f

// The brass strings sit between two curled steel horns. The two notes
// on the crossbar repeat the figure on the park's paving.
function music({m,n,q,pt,h}){
  const curve=[[.079,.094],[.275,.199],[.436,.388],[.467,.561],[.421,.687],[.332,.751],[.279,.669]]
  for(const s of sides){
    const a=i=>pt(s*curve[i][0],0,curve[i][1])
    for(let i=1;i<curve.length;i++)m.beam(a(i-1),a(i),.052,ochre,T.brass,6,.052,true)
    const x=s*1.808
    m.pole(q(x,0),h+.042,.448,.027,green,T.enamel,6)
    m.beam(pt(x-.089,-.064,.145),pt(x-.089,.064,.145),.103,ochre,T.brass,9,.103,true)
    m.tri(pt(x,0,.49),pt(x+.242,0,.351),pt(x,0,.313),green,T.metal)
  }
  m.beam(pt(-.374,0,.594),pt(.374,0,.594),.029,green,T.enamel,6)
  m.pole(q(0,0),h+.035,.14,.242,green,T.metal,8,.134)
  for(let i=-2;i<=2;i++)n.pole(q(i*.086,0),h+.144,.453,.012,ochre,T.brass,4)
}

function flight({m,n,pt}){
  const body=(x,y,z=0)=>pt(x*.936+y*.352-.124,z,y*.936-x*.352+.147)
  m.beam(body(0,-.139),body(0,.259),.081,ochre,T.enamel,7,.126)
  m.beam(body(0,.003),body(0,.612),.128,cream,T.enamel,9,.145,true)
  m.beam(body(0,.612),body(0,.946),.145,red,T.enamel,9,.006,true)
  m.beam(body(0,.433,-.147),body(0,.433,.147),.093,blue,T.enamel,9,.093,true)
  n.beam(body(0,.433,-.155),body(0,.433,.155),.058,iron,T.glass,9,.058,true)
  for(const s of sides){
    m.quad(body(.106*s,.356),body(.324*s,.177),body(.328*s,-.074),body(.106*s,.079),red,T.enamel)
    for(const z of sides){
      const stripe=(x,y)=>pt(s*x,.037*z,y)
      m.quad(stripe(.618,.068),stripe(1.039,.302),stripe(1.698,.369),stripe(1.621,.282),cream,T.enamel)
      m.quad(stripe(1.621,.282),stripe(1.698,.369),stripe(2.246,.092),stripe(2.118,.058),red,T.enamel)
      n.beam(stripe(1.127,.071),stripe(1.127,.283),.023,blue,T.enamel,4)
    }
  }
}

// Two carved horses face outwards, with contrasting bridles and manes.
// Their matching profiles fit on either side of a solid wooden block.
function horses({m,n,pt}){
  for(const s of sides){
    const face=(x,y,d)=>pt((x+1.896)*s,d,y)
    const edge=[[-.408,.055],[-.313,.327],[-.152,.528],[.084,.626],[.101,.744],
      [.183,.618],[.392,.471],[.373,.335],[.286,.299],[.134,.342],[.116,.062]]
    const a=i=>edge[i%edge.length]
    for(let i=0;i<edge.length;i++){
      const l=a(i),r=a(i+1)
      m.quad(face(...l,-.064),face(...r,-.064),face(...r,.064),face(...l,.064),
        i<3?red:ochre,T.woodwork)
    }
    for(const sign of sides){
      const p=(x,y)=>face(x,y,.064*sign)
      const t=i=>p(...a(i))
      for(const [i,j,k] of [[0,1,10],[1,2,10],[2,9,10],[2,3,9],[3,5,9],[3,4,5],[5,6,9],[6,7,9],[7,8,9]])
        m.tri(t(i),t(j),t(k),cream,T.woodwork)
      const trim=(x,y)=>face(x,y,.072*sign)
      for(let i=0;i<3;i++){
        const l=a(i),r=a(i+1)
        n.quad(trim(...l),trim(...r),trim(r[0]+.104,r[1]-.031),trim(l[0]+.104,l[1]-.031),red,T.woodwork)
      }
      n.beam(trim(.051,.577),trim(.159,.34),.016,green,T.enamel,5)
      n.beam(trim(.343,.505),trim(.257,.308),.024,red,T.enamel,5)
    }
    n.beam(face(.19,.521,-.074),face(.19,.521,.074),.028,iron,T.solid,7,.028,true)
  }
  for(const sign of sides){
    const sun=(i,r,z)=>pt(r*Math.cos(i*Math.PI/8),z*sign,.324+r*Math.sin(i*Math.PI/8))
    for(let i=0;i<16;i++){
      m.tri(sun(0,0,.022),sun(i,.17,.022),sun(i+1,.17,.022),ochre,T.woodwork)
      m.tri(sun(i,.17,.022),sun(i+.5,.298,.022),sun(i+1,.17,.022),i%2?cream:red,T.woodwork)
    }
  }
  m.beam(pt(0,0,.012),pt(0,0,.33),.039,green,T.metal,6)
}

function frame({tile,m,n,pt,h,q,wood,paint,accent},side){
  const x=side*2.5,head=pt(x,0,0)
  for(const z of sides){
    const ground=tile.h(q(x,z)),start=ground-.093-h
    const leg=t=>pt(x,(1-t)*z,start*(1-t))
    const radius=wood?.087:.078
    m.beam(leg(0),head,radius,paint,wood?T.woodwork:T.metal,8,radius,true)
    n.beam(leg(.006),leg(.091),radius+.012,iron,T.metal,8,radius+.012,true)
    for(const t of [.114,.163,.787])n.beam(leg(t),leg(t+.034),radius+.006,t===.163?cream:accent,T.enamel,8)
  }
  m.beam(pt(x,-.256,-.728),pt(x,.256,-.728),.041,accent,T.enamel,6)
  m.beam(pt(x,0,-.723),pt(x-side*.613,0,-.026),.047,paint,T.metal,6)
  m.beam(pt(x-side*.077,0,0),pt(x+side*.121,0,0),.118,accent,T.enamel,8,.119,true)
}

// Each hanger has a cuff on the level bar and a fork over its slatted
// seat. The old swing dimensions and suspension stations are unchanged.
function seat({tile,m,n,q,pt,u,accent,paint},x){
  const low=tile.h(q(x,0))+.54,v=normal(u)
  m.box(q(x,0),low,.72,.056,.366,accent,T.enamel,u,true)
  for(let i=-1;i<=1;i++)m.box(q(x,i*.127),low+.052,.709,.036,.118,0xab693b,T.wood,u)
  for(const side of sides){
    const a=x+.3*side,top=pt(a,0,-.315)
    m.beam(pt(a,0,-.056),top,.023,iron,T.metal,6)
    m.beam(pt(a-.057,0,0),pt(a+.057,0,0),.114,accent,T.enamel,8,.114,true)
    m.beam(top,at(q(a,0),low+.59),.016,iron,T.metal,5)
    n.pole(q(a,0),low+.573,.274,.026,paint,T.enamel,6)
    m.box(q(a,0),low+.069,.358,.062,.044,accent,T.metal,v)
    for(const z of sides)n.beam(at(q(a,0),low+.604),at(q(a,.148*z),low+.094),.016,iron,T.metal,5)
    m.pole(q(a,0),low+.116,.486,.018,paint,T.metal,5)
  }
}

const crests=[music,flight,horses]
export function russianSwings(tile,f,p,u){
  if(!f.id.endsWith('/play'))return
  const lot=tile.ids?.get(f.id.slice(0,-5)+'/use')
  if(lot?.tags.leisure!=='park'||(cityAt(tile.world,lot.id,p)??tile.district)?.lang!=='ru')return
  // The neighbouring sector may own a corner of the sand even though
  // the other sector owns the whole swing. Keep its grass out as well.
  ;(tile.playAreas??=[]).push(f)
  if(!tile.owns(p))return true
  const m=tile.base,n=tile.near,q=basis(p,u),kind=hash(lot.id,tile.seed)%3
  const wood=kind===2,paint=kind===1?blue:wood?0x9a3c25:green,accent=kind===1?red:ochre
  let h=tile.h(p)+3
  for(const s of sides)for(const z of sides)h=Math.max(h,tile.h(q(2.5*s,z))+2.949)
  const pt=(x,z,a)=>at(q(x,z),h+a)
  const style={m,n,q,pt,u,h,tile,paint,accent,wood}
  m.beam(pt(-2.5,0,0),pt(2.5,0,0),.097,paint,wood?T.woodwork:T.metal,8)
  for(const s of sides){
    frame(style,s)
    seat(style,s)
  }
  crests[kind](style)
  return true
}
