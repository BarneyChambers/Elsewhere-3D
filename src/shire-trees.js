import {add,at,clamp,dir,normal,scale,TAU} from './geo.js'
import {norm,plus,T} from './mesh.js'

const bark=0x574d3b

// A darker heart to each bough, under the wind-blown outer leaves.
// Two staggered whorls share all their vertices, including the lower
// surface you see walking under the oak or knocking a tree over.
function cloud(m,p,angle,w,h,c,sides=6){
  const low=m.vertex(plus(p,[0,-h,0]),[0,-1,0],0,0,T.fieldHedge,scale(c,.516))
  const top=m.vertex(plus(p,[0,h,0]),[0,1,0],0,1,T.fieldHedge,scale(c,1.107))
  for(let i=0;i<sides;i++){
    const t=angle+i*TAU/sides
    const bulge=Math.sin(3*t+.65*angle),k=Math.cos(t*2.3-angle)
    const ring=(a,d,b,g)=>{
      const [x,z]=dir(a)
      m.vertex(plus(p,[w*d*x,h*b,w*d*z]),norm([x,b*1.24,z]),i/sides,b,T.fieldHedge,scale(c,g))
    }
    ring(t,.847+bulge*.104,-.429+k*.113,.734+.053*k)
    ring(t+.239,.839-.085*k,.434+bulge*.133,.992+.074*bulge)
  }
  for(let i=0;i<sides;i++){
    const a=top+1+2*i,b=top+1+2*((i+1)%sides)
    m.indices.push(low,a,b,a,a+1,b+1,a,b+1,b,top,b+1,a+1)
  }
}

// Broad low scaffolds on an oak, a shorter open centre on a pruned
// apple tree. Keep the original draws per fork and twig so changes to
// the crown do not move the forage and undergrowth beside the trunk.
export function shireCrown(tile,mode,r,trunk,gap,h,rad,tint){
  const apple=mode==='shireApple',m=tile.base,n=tile.near
  const size=Math.min(h*(apple?.414:.467),gap*.632)
  const first=apple?.213:.256
  const branch=trunk(first)
  m.beam(trunk(-.034),branch,rad*1.38,bark,T.bark,8,rad,'base')
  m.beam(branch,trunk(apple?.653:.794),rad,bark,T.bark,7,rad*.239)
  const base=trunk(0),p=[base[0],base[2]]
  const off=r(0,TAU),count=apple?7:11
  for(let i=0;i<5;i++){
    const t=off+i*TAU*.2,b=add(p,dir(t),rad*r(1.678,2.29))
    n.beam(at(b,tile.h(b)-.018),trunk(.13),rad*.312,bark,T.bark,5,rad*.587)
  }
  // Fit the outside of the sprays to the same building clearance as
  // the trunk. A curved leader can lean towards the nearest cottage.
  const floor=base[1]+Math.min(apple?1.84:2.454,h*(apple?.397:.338))
  const limit=gap*.954
  const trim=a=>{
    const x=a[0]-p[0],z=a[2]-p[1]
    if(x*x+z*z>limit*limit){
      const k=limit/Math.hypot(x,z)
      a[0]=p[0]+x*k
      a[2]=p[1]+z*k
    }
    a[1]=Math.max(floor,a[1])
    return a
  }
  const apples=r.pick([0xc45526,0xb83c29,0xaeab33])
  cloud(m,trunk(apple?.632:.684),off,size*(apple?.497:.668),h*(apple?.208:.259),tint,8)
  for(let i=0;i<count;i++){
    const rise=(i+.5)/count,t=off+i*2.399+rise*.113,u=dir(t),v=normal(u)
    const level=first+(apple?.195:.122)+rise*(apple?.385:.445)
    const R=size*clamp(1.132-rise*rise*.977,.32,1)*r(.727,.943)
    const point=(x,d,y)=>plus(trunk(level+y),[R*(u[0]*x+v[0]*d),0,R*(u[1]*x+v[1]*d)])
    const a=i<3?branch:trunk(level-.18)
    const b=point(.391,-.129,-.078),c=point(.68,.061,-.023)
    m.beam(a,b,rad*(.583-.254*rise),bark,T.bark,5,rad*.329)
    m.beam(b,c,rad*.344,bark,T.bark,5,rad*.172)
    const hue=scale(tint,r(.838,1.101)*(.909+rise*.238))
    const width=size*(.389-.083*rise+.034*Math.sin(t))
    const heart=point(.793,0,.068)
    const depth=Math.min(Math.max(width*.931,h*.098),heart[1]-floor)
    cloud(m,heart,t,width,depth,hue)
    for(let j=-1;j<=1;j++){
      const z=j*.347,tip=point(.925-Math.abs(z)*.342,z,r(.021,.099))
      const d=r(.439,.618)*size
      const f=(x,t,l)=>trim(plus(tip,[d*(u[0]*x+v[0]*t),d*l,d*(u[1]*x+v[1]*t)]))
      // The central twig is hidden inside the cloud. Give its budget
      // to the volume and keep the outer two forks on the silhouette.
      if(j)m.beam(c,tip,rad*.178,bark,T.bark,3,rad*.061)
      const seed=r(-.156,.121),colour=scale(hue,r(.841,1.177))
      const light=norm([u[0]+v[0]*z,.417+.814*rise,u[1]+v[1]*z])
      // Positive U uses broad leaves. Layer a rising fan, a drooping
      // canopy skirt and a steeper face across the end of each fork.
      const card=(mesh,a,b,c,d,l)=>mesh.quad(a,b,c,d,scale(colour,l),T.leaf,1,1,light)
      card(m,f(-.694,-.639,.046),f(-.518,.717,.084),f(.432,.653,.647+seed),f(.501,-.713,.523+seed),1.137)
      card(m,f(.669,-.69,-.513),f(.711,.67,-.46),f(.036,.712,.396),f(-.21,-.636,.251),.964)
      card(m,f(.366,-.599,-.441),f(.278,.667,-.473),f(.685,.519,.413+seed),f(.547,-.56,.368),1.042)
      n.beam(tip,f(.527,z,-.165),rad*.064,bark,T.bark,4,.015)
      card(n,f(-.139,.214,-.449),f(.858,.177,-.356),f(.927,.31,.382),f(-.322,.287,.521),.921)
      card(n,f(.773,-.377,-.418),f(.806,.367,-.296),f(.762,.455,.141),f(.691,-.383,.226),1.104)
      if(apple&&i<count-2){
        const spot=f(.641,r(-.357,.33),-.191)
        const root=[spot[0],spot[2]],y=spot[1]
        n.pole(root,y-.104,.117,.009,bark,T.bark,4)
        n.pole(root,y-.184,.064,.019,apples,T.solid,5,.073)
        n.pole(root,y-.12,.056,.073,scale(apples,1.18),T.solid,5,.042)
      }
    }
  }
}
