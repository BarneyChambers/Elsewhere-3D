import {add,at,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const slate=0x414c51,bronze=0xb38954,cream=0xf4d8a8,soffit=0x855634
const sides=[-1,1]

// The hip, bellcast and underside use the same radial ribs. Each facet
// dips between the raised corners, with a pronounced kick on the last row.
function parasol(tile,q,y,sides,radius,depth,rise,lift,roof){
  const m=tile.base,n=tile.near
  const ends=t=>[Math.cos(t)*radius,Math.sin(t)*depth]
  const step=TAU/sides
  for(let i=0;i<sides;i++){
    const a=ends((i+.5)*step),b=ends((i+1.5)*step)
    let last
    for(const t of [0,.22,.5,.78,1]){
      const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t
      const tip=(2*t-1)**4*lift
      const p=(r,h)=>at(q(x*r,z*r),y+h)
      const row=[p(.024,rise),p(.453,rise*.338+tip*.136),p(.782,rise*.091+tip*.5),
        p(1,tip),p(1,tip-.113),p(.814,rise*.071+tip*.424-.138),p(.023,rise*.761)]
      if(last){
        const du=(t-last.t)*radius*1.21/sides*2
        for(let j=0;j<6;j++){
          const eave=j===3,skin=eave?T.metal:j<3?T.greyTile:T.wood
          const c=eave?slate:j<3?roof:soffit
          m.quad(last.row[j],row[j],row[j+1],last.row[j+1],c,skin,du,eave?.101:j===5?.69:.349,null,
            last.t*radius*1.21/sides*2,[0,.349,.698,0,0,.349][j])
        }
      }else{
        for(let j=0;j<3;j++){
          n.beam(row[j],row[j+1],j?.072:.088,slate,T.greyTile,6,.077,j===2)
        }
      }
      last={row,t}
    }
  }
}

// Two columns sit on the back uprights of a real seat. Nothing reaches
// into the seat, the standing space in front or either side approach.
export function parkPavilion(tile,seat,theme){
  const {p,front,floor:y}=seat,u=normal(front)
  const q=(x,z)=>add(add(p,u,x),front,z)
  const m=tile.base,n=tile.near
  const square=theme%2===1,double=!square&&(theme&2)!==0
  const red=double?0x983927:square?0x743d2a:0x39595b
  const blue=double?0x265c59:square?0x37464e:0x603b2e
  const roof=double?0x465c55:square?0x494f51:0x455b5c
  const count=square?4:double?8:6
  const span=1.854/Math.cos(Math.PI/count),depth=span*(square?.776:.902)
  const eave=y+(double?2.964:2.819)
  for(const s of sides){
    const x=s*.811,back=q(x,-.224)
    m.pole(back,y+.925,eave-y-.801,.094,red,T.wood,8)
    n.pole(back,y+.979,.119,.102,bronze,T.brass,8)
    m.box(back,eave-.611,.258,.242,.244,blue,T.wood,u)
    n.box(back,eave-.612,.261,.038,.253,bronze,T.brass,u)
    m.box(q(x,0),eave-.254,.198,.181,1.923,red,T.wood,u,true)
    for(const z of sides){
      const knee=at(back,eave-.639)
      m.beam(knee,at(q(x,z*.919),eave-.197),.078,red,T.wood,5,.051)
      n.box(q(x,z*.903),eave-.254,.222,.173,.157,blue,T.wood,u,true)
      n.box(q(x,z*.861),eave-.177,.398,.078,.362,soffit,T.wood,u,true)
    }
    m.beam(at(back,eave-.707),at(q(x+s*.634,-.224),eave-.167),.073,red,T.wood,4,.063)
    m.box(q(0,s*.886),eave-.092,2.509,.178,.161,blue,T.wood,u,true)
    n.panel(q(0,s*.985),u,eave-.066,2.28,.121,cream,T.fret,11,1)
    m.box(q(s*1.135,0),eave-.053,.168,.194,1.92,blue,T.wood,u,true)
  }
  m.box(q(0,-.224),eave-.437,2.204,.194,.204,red,T.wood,u,true)
  n.panel(q(0,-.222),u,eave-.755,1.49,.335,bronze,T.screen,5,1)
  n.box(q(0,-.224),eave-.778,1.611,.051,.107,red,T.wood,u,true)
  const rise=double?.761:square?1.172:1.442
  m.box(p,eave-.017,2.264,.133,1.837,soffit,T.wood,u,true)
  // Lift the four purlin corners clear of the lowest part of the bellcast.
  const deck=eave+.237
  m.pole(p,eave+.101,(double?.551:.646)*rise+.237,.192,blue,T.wood,8)
  for(const s of sides)for(const z of sides)
    m.beam(at(q(0,0),eave+.106),at(q(s*.923,z*.743),deck-.022),.084,soffit,T.wood,4,.066)
  parasol(tile,q,deck,count,span,depth,rise,square?.412:.264,roof)
  const top=deck+rise
  let cap=top
  if(double){
    m.pole(p,top-.367,.652,.527,blue,T.wood,count)
    for(let i=0;i<count;i++){
      const t=i*TAU/count,a=Math.cos(t),b=Math.sin(t)
      const axis=[-u[0]*b+front[0]*a,-u[1]*b+front[1]*a]
      n.panel(q(a*.545,b*.545),axis,top-.096,.417,.204,bronze,T.screen,2,1)
    }
    m.pole(p,top+.112,.139,.64,red,T.wood,count)
    parasol(tile,q,top+.317,count,1.138,.991,.807,.156,roof)
    cap=top+1.124
  }
  m.pole(p,cap-.164,.231,.193,slate,T.greyTile,8,.119)
  m.pole(p,cap+.051,.109,.144,bronze,T.brass,8,.074)
  m.pole(p,cap+.159,.226,.076,scale(bronze,1.12),T.brass,7,.017)
  tile.shadows.push([p,2.12,1.615,Math.atan2(u[1],u[0])])
}
