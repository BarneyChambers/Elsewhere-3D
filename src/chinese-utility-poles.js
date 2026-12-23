import {add,at,basis,gridHash,normal,segDist2,TAU} from './geo.js'
import {T} from './surfaces.js'
import {nearestQuarter} from './street-quarter.js'

const iron=0x394043,steel=0x717a7b,rubber=0x23272a,cream=0xe1dcc9,red=0x98442e
const sides=[-1,1],octagon=Array.from({length:8},(_,i)=>{
  const a=(i-.5)*TAU/8
  return [-Math.cos(a),Math.sin(a)]
})

// The weathered foot, hand-painted rings and reflective strips are part
// of the concrete itself. Keep the taper continuous at every paint edge.
function column(m,q,v,y,old,seed){
  const concrete=old?0x968d7b:0xa9aaa5,ochre=0xe4a041
  const coats=old?[[.777,cream],[.861,red],[.97,cream],[1.067,red],[8.13,concrete]]:
    [[.37,iron],[.563,ochre],[.751,iron],[.944,ochre],[8.13,concrete]]
  const line=(h,paint)=>octagon.map(([a,b],i)=>{
    const wave=old?.017*Math.sin(i*2.77+seed%17)+.013*Math.cos(h*14-i):b*.156
    const z=h+(paint?wave:0),r=.133-z*.0055
    return at(q(a*r,b*r),y+z)
  })
  let row=line(-.09,false)
  // Share the edges within each course. The change of colour is the
  // only place the truncated cone needs another set of vertices.
  let start
  for(const [h,c] of coats){
    const next=line(h,h<2),skin=h>2?T.concrete:old?T.limewash:T.enamel
    start=m.n
    for(let i=0;i<8;i++){
      const [a,b]=octagon[i],n=[a*v[0]-b*v[1],.0055,a*v[1]+b*v[0]]
      m.vertex(row[i],n,i*.089,0,skin,c)
      m.vertex(next[i],n,i*.089,h>2?2.59:.187,skin,c)
      const l=start+2*i,r=start+2*((i+1)%8)
      m.indices.push(l,r,r+1,r+1,l+1,l)
    }
    row=next
  }
  for(let i=2;i<8;i++)m.indices.push(start+1,start+2*i-1,start+2*i+1)
}

// Face the road on the flat between the first two arrises. The torn
// remnants on the adjacent facet follow the column round the bend.
function notice(tile,q,v,y,seed){
  const n=tile.near,tangent=normal(v)
  const base=y+1.298+(seed&1)*.217,stock=0xd7c89d
  const pt=(z,h,d=-.12)=>at(q(d,z),base+h)
  n.quad(pt(-.044,.013),pt(.043,0),pt(.044,.271),pt(-.043,.284),stock,T.limewash)
  n.tri(pt(-.043,.012),pt(.006,.006),pt(-.038,-.052,-.126),stock,T.limewash)
  n.quad(pt(.044,.058),pt(.096,.077,-.071),pt(.087,.18,-.08),pt(.044,.203),0xb5a786,T.limewash)
  const text=seed%2?'当心触电':'禁止攀登'
  tile.label?.(q(-.124,.009),tangent,base+.046,.052,.196,text,stock,1,{ink:red,vertical:true})
  for(let i=0;i<3;i++)n.panel(q(-.122,-.034+i*.006),tangent,base+.044,.003,.147+i*.018,0x776950,T.wood)
  n.panel(q(-.122,.009),tangent,base+.024,.059,.005,red,T.metal)
}

function closeWall(tile,p){
  for(const f of tile.blocks||[]){
    if(!f.tags.building)continue
    const [l,t,r,b]=f.box
    if(p[0]<l-.84||p[0]>r+.84||p[1]<t-.84||p[1]>b+.84)continue
    for(let i=0,j=f.p.length-1;i<f.p.length;j=i++)
      if(segDist2(p,f.p[j],f.p[i])<.84**2)return true
  }
  return false
}

// Only an open verge carries a connection box. Both cable runs end in
// fittings, with a small coil of spare cable tied under the upper strap.
function junction(tile,p,q,v,y,old){
  const m=tile.base,n=tile.near,u=normal(v)
  const paint=old?0x385554:0x979fa3
  const pt=(a,b,h)=>at(q(a,b),y+h)
  const h=old?3.172:3.643
  m.box(q(-.169,0),y+h,.337,.451,.176,paint,T.enamel,u,true)
  m.box(q(-.174,0),y+h+.447,.378,.046,.221,iron,T.metal,u,true)
  n.panel(q(-.263,0),u,y+h+.046,.277,.359,iron,T.metal)
  n.panel(q(-.269,0),u,y+h+.059,.255,.331,paint,T.enamel)
  n.panel(q(-.273,0),u,y+h+.289,.187,.077,iron,T.louver)
  n.box(q(-.281,-.068),y+h+.129,.045,.074,.032,0xccc6ae,T.metal,u)
  const rail=6.314
  m.box(q(-.119,0),y+rail,.457,.062,.086,steel,T.metal,u,true)
  for(const sign of sides){
    const k=.139*sign
    n.pole(q(-.144,k),y+rail+.042,.133,.044,old?cream:0x527174,T.ceramic,5,.059,false)
    n.beam(pt(-.144,k,rail+.019),pt(-.137,k*.391,rail-.216),.013,rubber,T.metal,4)
    n.pole(q(-.137,k*.391),y+h+.476,rail-.671-h,.014,rubber,T.metal,4,.014,false)
  }
  for(const z of [4.497,5.59]){
    n.box(q(-.121,0),y+z,.179,.048,.081,steel,T.metal,u)
    n.pole(p,y+z,.048,.127,steel,T.metal,6,.127,false)
  }
  n.box(q(-.15,.132),y+5.568,.117,.056,.08,iron,T.metal,u)
  const start=n.n
  for(let i=0;i<10;i++){
    const a=TAU*i/10,c=Math.cos(a),s=Math.sin(a)
    for(let j=0;j<3;j++){
      const x=-Math.cos(TAU*j/3),r=Math.sin(TAU*j/3)
      const pos=pt(-.16+.022*x,.153+(.169+.022*r)*s,5.418+(.179+.022*r)*c)
      n.vertex(pos,[x*v[0]+r*s*u[0],r*c,x*v[1]+r*s*u[1]],0,0,T.metal,rubber)
      const l=start+i*3,k=start+(i+1)%10*3,h=(j+1)%3
      n.indices.push(l+j,k+j,k+h,k+h,l+h,l+j)
    }
  }
}

function head(tile,p,q,v,y,pins,old,open){
  const m=tile.base,n=tile.near,paint=old?0x484640:steel
  const ceramic=old?0xb8c3ab:0x478689
  const shift=Math.max(0,pins[3])-.72,centre=add(p,v,shift*.5)
  m.box(centre,y+7.705,1.634+shift,.083,.11,paint,T.metal,v,true)
  n.box(centre,y+7.766,1.646+shift,.031,.149,steel,T.metal,v)
  m.pole(p,y+7.665,.144,.123,paint,T.metal,6,.123,false)
  for(const x of pins){
    const a=add(p,v,x)
    // The existing line passes through the neck between the porcelain
    // skirts at precisely 7.98 m, including on a sector boundary.
    m.pole(a,y+7.693,.347,.034,ceramic,T.ceramic,4,.028,false)
    n.pole(a,y+7.868,.08,.073,ceramic,T.ceramic,5,.032,'base')
    n.pole(a,y+7.994,.05,.052,ceramic,T.ceramic,5,.032,'base')
  }
  // A shortened crossarm can no longer carry the full-width braces.
  if(!open||shift<0)return
  if(old)m.box(p,y+7.223,1.257,.091,.093,paint,T.metal,v,true)
  for(const s of sides){
    m.beam(at(q(.054*s,0),y+6.882),at(q(.659*s,0),y+7.737),.036,paint,T.metal,4)
    if(old)n.pole(q(s*.535,0),y+7.302,.123,.045,cream,T.ceramic,5,.063,false)
  }
  n.pole(p,y+6.861,.094,.123,iron,T.metal,6,.123,false)
}

export function chineseMast(tile,p,v,y,pins,city=tile.district){
  const village=city.chinese==='lane',wharf=city.chinese==='wharf'
  const district=nearestQuarter(tile,p,'zh',village?'lilong':wharf?'quay':'gardens')
  const old=district==='lilong'||district==='quay'||district==='arcade'&&(village||wharf)
  const seed=gridHash(tile.seed,Math.round(p[0]),Math.round(p[1])),q=basis(p,v)
  const open=!closeWall(tile,p)
  column(tile.base,q,v,y,old,seed)
  if(tile.district&&old&&seed%3)notice(tile,q,v,y,seed)
  if(open&&seed%3===2)junction(tile,p,q,v,y,old)
  head(tile,p,q,v,y,pins,old,open)
}
