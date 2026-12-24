import {at,dist,dist2,dot,normal,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {alongRun} from './room-runs.js'
import {shireHeadroom} from './shire-interiors-vault.js'

// Each stack projects onto its nearest solid pier. A central chimney
// may have no free wall near its pots. Never take a window or invent an
// inaccessible hob. Later fittings keep its working side reachable.
export function shireHearth(site){
  const {room,ceiling}=site
  if(room.level||!room.flueTargets?.length)return
  for(const [w,d] of [[1.756,.81],[1.052,.694]])for(const stack of room.flueTargets){
    let floods=0
    const result=alongRun(site,'hearth',[w,d,ceiling],stack,{
      pad:.091,step:.286,solid:true,gap:.102,
      make(f,x,edge){
        if(floods>=3||dist2(stack,f.p)>2.11**2)return
        if(edge.cuts.some(c=>Math.abs(c.x-x)<(w+c.w)/2+.157))return
        f.plate=.723
        f.wall=edge.wall
        floods++
        return site.commit(f,[f],{role:'hearth',p:f.p,u:f.u,w,d})
      }
    })
    if(result)return result
  }
}

// Carry the chimney breast through the plaster. Its head may run
// across the ridge, where interpolation between the two corners alone
// would leave daylight between the top of the breast and the liner.
function breast(g,f,room,b,w,d,c){
  const {m,y,q}=g,z=-f.d/2-.014
  const ps=[q(-w/2,z),q(w/2,z),q(w/2,z+d),q(-w/2,z+d)]
  const v=room.shireVault&&normal(room.roof.u)
  const ht=p=>at(p,y+(v?shireHeadroom(room,p)+.029:f.h))
  const wall=(p,r)=>m.quad(at(p,y+b),at(r,y+b),ht(r),ht(p),c,T.limewash,dist(p,r)/2.4,1)
  for(let i=0;i<4;i++){
    const a=ps[i],e=ps[(i+1)%4]
    if(!v){wall(a,e);continue}
    const from=dot(sub(a,room.roof.p),v),to=dot(sub(e,room.roof.p),v)
    if(from*to<0){
      const t=from/(from-to)
      const k=[a[0]+(e[0]-a[0])*t,a[1]+(e[1]-a[1])*t]
      wall(a,k)
      wall(k,e)
    }else wall(a,e)
  }
}

const iron=0x302f2b,black=0x201d1b,brass=0xb69259
function range(g,f,coarse){
  const {box,rod,disc,inset,face}=g
  const width=f.w<1.2?.512:.739,w=width*.5,z=f.d*.5-.053
  const h=f.plate
  box(0,z-.212,.194,width,.484,.402,iron,T.metal)
  box(0,z-.206,h-.054,width+.052,.054,.453,0x423e38,T.metal,0,true)
  box(0,z-.356,h,.35,.112,.069,iron,T.metal)
  g.pole(0,z-.345,h+.11,.477,.069,black,T.metal,7,.082,false)
  if(coarse)return
  for(const side of [-1,1]){
    box(side*(w-.055),z-.048,.109,.054,.137,.052,iron,T.metal)
    inset(side*w*.518,z-.139,h+.0015,w*.307,black,T.metal)
    inset(side*w*.518,z-.139,h+.003,w*.241,0x363531,T.metal)
    const x=side*w*.483
    box(x,z-.009,.306,w-.042,.307,.024,0x514c42,T.metal)
    face(x,z+.005,.331,w-.082,.251,0x272321,T.glass)
    for(let i=-1;i<=1;i++){
      const dx=x+i*(w-.098)*.223
      box(dx,z+.011,.324,.012,.261,.015,iron,T.metal)
    }
    disc(x,z+.023,.406,.026,brass,T.brass,7)
    box(side*(w-.046),z+.006,.611,.039,.034,.053,brass,T.brass)
    box(x,z-.003,.208,w-.026,.079,.031,black,T.metal)
    for(const a of [-1,0,1])disc(x+a*.04,z+.015,.247,.014,0x585248,T.metal,6)
  }
  rod(-w,z+.027,.629,w,z+.027,.629,.014,brass,T.brass,7,.014,true)
  g.pole(0,z-.345,h+.16,.033,.08,0x544c42,T.metal,8,.08,false)
}

function firebox(g,f,inner,z,c){
  // Shallow segmental arch with separately dressed voussoirs and
  // recessed firebrick reveals. The keystone stands slightly proud.
  const count=11,b=1.062,crown=.147,h=.205
  const jamb=inner*.5
  for(let i=0;i<count;i++){
    const x=i/count*2-1,X=(i+1)/count*2-1
    const front=z+(i===5?.015:0)
    const corner=(x,z,b)=>g.pt(x*jamb,z,b)
    const a=b+crown*(1-x*x),e=b+crown*(1-X*X)
    const p=corner(x,front,a),q=corner(X,front,e)
    const stone=scale(c,[.92,1.047,.89,1.1,1.02][i%5])
    const top=b+h+.052
    g.m.quad(p,q,corner(X,front,top),corner(x,front,top),stone,T.slab)
    g.m.quad(p,corner(x,-f.d*.39,a),corner(X,-f.d*.39,e),q,0x6f6051,T.brick)
    if(i===5)for(const [k,h] of [[x,a],[X,e]])
      g.m.quad(corner(k,z,h),corner(k,front,h),corner(k,front,top),corner(k,z,top),stone,T.slab)
    if(i)g.rod(x*jamb,front+.002,a,x*jamb,front+.002,top,.004,0x706454,T.solid,4)
  }
}

export function shireFireplace(g,f,room,s,coarse){
  const {w,d}=f,{box,face}=g
  const slim=w<1.2
  const jamb=slim?.127:.208
  const inner=w-2*jamb-.06
  const depth=d-.205,front=depth-d/2
  const stone=slim?0xc3ad88:0xb19c79
  box(0,0,.009,w,.114,d,0x716456,T.slab)
  box(0,-d/2+.053,.115,w-.066,1.285,.134,0x503f35,T.brick)
  if(!coarse)face(0,-d/2+.122,.13,inner,1.12,0x362d27,T.brick,0,inner/2.6,.46)
  for(const s of [-1,1]){
    const x=(w-jamb-.06)*s*.5
    box(x,-.106,.119,jamb,1.217,depth+.007,stone,T.limestone)
    if(coarse)continue
    box(x,-.091,.12,jamb+.037,.109,depth+.042,stone,T.slab)
    box(x,-.091,1.028,jamb+.039,.076,depth+.042,scale(stone,1.08),T.slab)
  }
  if(coarse)box(0,-.113,1.077,inner,.236,depth,stone,T.slab)
  else firebox(g,f,inner,front,stone)
  range(g,f,coarse)
  box(0,-.079,1.311,w,.116,d-.129,s.trim,T.wood,0,true)
  box(0,-.078,1.425,w,.048,d-.106,s.wood,T.wood,0,true)
  breast(g,f,room,1.47,w-.152,depth-.159,s.wall)
  if(coarse)return
  const edge=d/2-.232
  // An old eight-day mantel clock. Keep the face higher than the two
  // solid mouldings and a little behind their worn leading edge.
  box(0,edge,1.473,.305,.045,.14,s.trim,T.wood)
  box(0,edge,1.517,.234,.201,.11,s.wood,T.wood)
  g.rod(0,edge-.053,1.679,0,edge+.057,1.679,.116,s.wood,T.wood,14,.116,true)
  g.disc(0,edge+.059,1.671,.096,brass,T.brass,14)
  g.disc(0,edge+.061,1.671,.083,0xeee5cd,T.clock,16)
  if(!slim)for(const side of [-1,1]){
    const x=side*(w*.5-.223)
    g.pole(x,edge,1.473,.041,.067,brass,T.brass,8,.029)
    g.pole(x,edge,1.514,.159,.023,brass,T.brass,8,.019)
    g.pole(x,edge,1.673,.037,.041,brass,T.brass,8,.056)
    g.pole(x,edge,1.71,side>0?.123:.178,.022,0xdcc99d,T.solid,7)
  }
}
