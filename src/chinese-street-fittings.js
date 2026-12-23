import {add,at,basis,normal} from './geo.js'
import {T} from './surfaces.js'
import {nearestQuarter} from './street-quarter.js'
import {bentArm,latticeLamp,marketLamp} from './chinese-lantern-posts.js'

const sides=[-1,1],iron=0x343b3c,bronze=0xb09355,jade=0x285d54,silver=0xa8b8b4
function neighbourhood(tile,p,city=tile.district){
  const kind=city.chinese
  return nearestQuarter(tile,p,'zh',kind==='wharf'?'quay':kind==='lane'?'lilong':'gardens')
}

// A porcelain enamel reflector for the factory and work-unit streets.
// The lower diffuser sits in the throw of the existing night light.
function reflector(tile,f,mill){
  const m=tile.base,n=tile.near,{p,end,y,point,lit,metal}=f
  const paint=mill?0x9f4934:jade
  const arm=[[0,-.261],[.227,.194],[.603,.397],[1.058,.397],[1.21,.275]]
  bentArm(m,f,arm,.039,metal)
  bentArm(m,f,[[0,-.874],[.181,-.282],[.406,.182],[.679,.397]],.033,paint)
  n.pole(p,y-.378,.29,.073,paint,T.enamel,7)
  m.pole(end,y+.171,.155,.101,paint,T.enamel,7,.067)
  const ring=(i,x,z,h)=>{
    const angle=i*Math.PI*.2
    return point(1.21+x*Math.cos(angle),h,z*Math.sin(angle))
  }
  const crown=i=>ring(i,.107,.092,.238),rim=i=>ring(i,.319,.178,.086),lip=i=>ring(i,.317,.178,.047)
  for(let i=0;i<10;i++){
    m.quad(crown(i),crown(i+1),rim(i+1),rim(i),paint,T.enamel)
    m.quad(rim(i),rim(i+1),lip(i+1),lip(i),0xe1d2ae,T.enamel)
    m.tri(lip(i),lip(i+1),point(1.21,-.049),lit?0xffcc73:0xbac3bb,lit?T.light:T.frosted)
  }
  for(const a of [-.193,0,.193]){
    const d=a?.136:.17
    for(const sign of sides)n.beam(point(1.21+a,.054,d*sign),point(1.21+a,-.061),.011,iron,T.metal,4)
  }
}

function solar(tile,f){
  const m=tile.base,n=tile.near,{p,u,y,point}=f
  m.pole(p,y-.063,.613,.064,jade,T.enamel,7,.043,false)
  const corner=(a,s,t)=>point(.201+a*.646,.623+a*.163+t,s*.174)
  m.quad(corner(-1,1,0),corner(1,1,0),corner(1,-1,0),corner(-1,-1,0),0x405b70,T.photovoltaic)
  m.quad(corner(-1,-1,-.045),corner(1,-1,-.045),corner(1,1,-.045),corner(-1,1,-.045),silver,T.metal)
  for(const s of sides){
    m.quad(corner(s,s,0),corner(-s,s,0),corner(-s,s,-.045),corner(s,s,-.045),silver,T.metal)
    m.quad(corner(s,-s,0),corner(s,s,0),corner(s,s,-.045),corner(s,-s,-.045),silver,T.metal)
    m.beam(point(0,.248),corner(s*.73,0,-.034),.026,iron,T.metal,5)
  }
  n.box(p,y+.433,.153,.105,.14,silver,T.metal,u)
}

function avenueLight(tile,f,finance){
  const {u,point,y,end,q,lit}=f,m=tile.base,n=tile.near
  const trim=finance?bronze:jade,body=finance?iron:silver
  const curve=finance?[[0,-.556],[.169,-.242],[.473,.031],[.832,.138]]:
    [[0,-.49],[.199,-.151],[.458,.053],[.703,.133],[.93,.133]]
  bentArm(m,f,curve,.053,body)
  if(finance)n.beam(point(0,-.773),point(.693,.116),.024,trim,T.enamel,5)
  else bentArm(m,f,[[0,.314],[.199,.219],[.524,.143],[.868,.133]],.039,0x2d6791)
  m.box(end,y+.096,.894,.092,.313,body,T.metal,u,true)
  m.box(end,y+.038,.768,.069,.255,lit?0xffedcb:0xc2ccce,lit?T.light:T.frosted,u,true)
  for(const s of sides){
    n.panel(q(1.21,s*.161),u,y+.111,.875,.029,trim,T.enamel)
    n.box(q(1.21+s*.266,0),y+.026,.029,.082,.272,body,T.metal,u,true)
  }
  if(finance){
    // A second, upswept blade shields the back of the driver housing.
    const profile=[[.386,-.048,.011,.046],[.721,.165,.224,.102],[1.187,.193,.226,.132],
      [1.497,.227,.261,.128],[1.676,.307,.335,.082]]
    let last
    for(const [x,b,t,z] of profile){
      const row=[point(x,b,z),point(x,t,z),point(x,t,-z),point(x,b,-z)]
      if(last)for(let j=0;j<4;j++){
        const k=(j+1)%4
        m.quad(last[j],row[j],row[k],last[k],silver,T.metal)
      }
      last=row
    }
    m.quad(...last,bronze,T.brass)
    n.box(q(.985,0),y+.187,.299,.026,.177,body,T.metal,u)
  }else solar(tile,f)
}

// Keep every component in the post's bend ranges and the lens 1.21 m
// along the arm. Its narrow transverse section fits when the arm lands.
export function chineseLamp(tile,p,u,y,metal,lit,city){
  const kind=neighbourhood(tile,p,city),q=basis(p,u),end=add(p,u,1.21)
  const f={p,u,y,q,end,metal,lit,point:(x,h,z=0)=>at(q(x,z),y+h)}
  if(kind==='lilong'||kind==='quay')latticeLamp(tile,f,kind==='quay')
  else if(kind==='arcade')marketLamp(tile,f)
  else if(kind==='mill'||kind==='workUnits')reflector(tile,f,kind==='mill')
  else avenueLight(tile,f,kind==='finance')
  return end
}

// A cast end panel fits between the arm and the seat rail. The original
// slats, raked back, seated pose and front approach remain in use.
export function chineseBench(tile,p,u,y){
  const n=tile.near,q=basis(p,u),v=normal(u),kind=neighbourhood(tile,p)
  const carved=['lilong','quay','arcade'].includes(kind),trim=carved?bronze:jade
  for(const s of sides){
    const arm=(z,h)=>at(q(.883*s,z),y+h)
    n.beam(arm(-.223,.754),arm(-.139,.805),.031,trim,T.enamel,6)
    n.beam(arm(-.146,.805),arm(.171,.805),.032,carved?0x824827:trim,T.woodwork,6,.032,true)
    n.panel(q(.912*s,-.02),v,y+.554,.282,.173,trim,carved?T.fret:T.iron,carved?2:3,1)
    for(const z of [-.163,.123])n.box(q(.886*s,z),y+.464,.057,.334,.023,trim,T.metal,u)
    for(const z of [-.282,.182]){
      const foot=q(.884*s,z),bottom=Math.min(y,tile.h(foot))-.027
      n.box(foot,bottom,.069,y+.089-bottom,.088,iron,T.metal,u)
    }
  }
}
