import {add,at,dir,hash,normal,random,scale,TAU} from './geo.js'
import {BatchLayout,T} from './mesh.js'

const roses=[0xbe3b48,0xcf595b,0xffd9c8,0xf7e7d1,0xdf9089,0xb52e39]
const leaves=[0x485d21,0x536927,0x3f632b,0x4e653d,0x576823]
const pickets=0x594331

// Small double flowers. Cupped petals turn away from the heart in a
// shallow cone, so the whole cluster reads from above as well as head on.
export function flower(m,p,u,y,s,c,r){
  const a=r(0,TAU),lift=r(.36,.89)
  // Replay only the batch ranges, preserving random draws for all
  // later plantings and the vertex offsets of breakable fixtures.
  if(m instanceof BatchLayout){
    for(let j=0;j<5;j++)m.quad()
    m.tri()
    return
  }
  const v=normal(u),d=Math.sqrt(1-lift*lift)
  const q=(x,t,h)=>at(add(add(p,u,x*s),v,(h*d-t*lift)*s),y+(h*lift+t*d)*s)
  const rim=q(0,0,.09)
  for(let j=0;j<5;j++){
    const b=a+j*TAU/5,x=Math.cos(b),w=Math.sin(b)
    const offset=(z,d,h)=>q(x*z-w*d,w*z+x*d,h)
    const col=scale(c,j%2?1.056:.878)
    m.quad(rim,offset(.68,-.59,.44),offset(1,.09,.647),offset(.61,.61,.46),col)
  }
  m.tri(q(-.28,-.137,.456),q(.31,-.233,.445),q(.026,.307,.463),0xf7cf74)
}

// A crest and a pendant spray made from separate cutout surfaces.
function bouquet(m,p,u,y,size,leaf,bud,r,heads=2){
  const v=normal(u),t=add(p,v,.104*size)
  const q=(x,z,h)=>at(add(add(t,u,x*size),v,z*size),y+h*size)
  m.quad(q(-.53,-.22,-.16),q(.56,-.217,-.12),q(.58,.18,.56),q(-.59,.26,.48),leaf,T.leaf)
  m.quad(q(.43,.186,-.61),q(-.47,.24,-.58),q(-.44,.07,.36),q(.5,.097,.35),scale(leaf,.87),T.ivy)
  m.quad(q(-.53,.33,.12),q(.63,.31,.12),q(.37,-.33,.45),q(-.41,-.36,.63),scale(leaf,1.24),T.leaf)
  for(let j=0;j<heads;j++)flower(m,add(add(t,u,r(-.38,.38)*size),v,.294*size),u,
    y+size*r(.014,.482),r(.083,.184)*size,scale(bud,r(.793,1.161)),r)
}

export function windowBox(tile,wall,light,r,bud){
  const {q,u,flip}=wall,{x,base,w}=light
  const y=base-.324,d=Math.min(w*.81,1.49),n=tile.near
  const axis=flip===1?u:[-u[0],-u[1]]
  const c=r.pick([0xa05536,0x694935,0x804a35,0x455139,0x524636])
  n.box(q(x,.24),y,d,.185,.278,c,T.woodwork,u,true)
  n.box(q(x,.251),y+.148,d+.057,.045,.306,scale(c,1.14),T.woodwork,u)
  n.flat(q(x,.25),u,y+.198,d-.034,.266,0x3c3327,T.gravel)
  for(const a of [-1,1]){
    const xx=x+a*d*.33
    n.beam(at(q(xx,.013),y-.173),at(q(xx,.34),y),.018,0x413a2c,T.metal,4)
  }
  const leaf=r.pick(leaves),count=Math.round(d/.309)
  for(let j=0;j<count;j++){
    const a=x+((j+.5)/count-.5)*d
    bouquet(n,q(a,.289),axis,y+.196,r(.379,.536),scale(leaf,r(.86,1.16)),bud,r)
  }
}

export function hangingBasket(tile,wall,x,r,col){
  const {q,u,y,flip}=wall,n=tile.near
  const axis=flip===1?u:[-u[0],-u[1]],iron=0x322b29
  const top=y+2.893,base=top-.83
  n.beam(at(q(x,.036),top),at(q(x,.7),top),.023,iron,T.metal,5)
  n.beam(at(q(x,.036),top-.367),at(q(x,.494),top),.016,iron,T.metal,5)
  const p=q(x,.578)
  for(let j=0;j<3;j++)n.beam(at(p,top),at(add(p,dir(j*TAU/3),.257),base+.209),.009,iron,T.metal,4)
  n.pole(p,base,.197,.127,pickets,T.wood,8,.268)
  n.pole(p,base+.19,.032,.28,iron,T.metal,8)
  const leaf=r.pick(leaves)
  for(let j=0;j<5;j++){
    const a=j*TAU/5,spot=add(p,dir(a),.183)
    bouquet(n,spot,j?dir(a-Math.PI*.5):axis,base+.214,r(.383,.488),leaf,col,r)
  }
}

function stems(tile,wall,x,w,r,bud,leaf){
  const {q,flip,u,y,top}=wall,n=tile.near
  const axis=flip===1?u:[-u[0],-u[1]]
  const span=Math.min(1.814,w-.038),root=q(x,.183)
  let z=tile.h(root)-.121,last=at(root,z)
  const end=Math.min(top-.35,y+r(3.129,6.15))
  const count=Math.max(2,Math.ceil((end-z)/.363))
  for(let i=1;i<=count;i++){
    const next=z+(end-z)*i/count
    const a=x+span*(.107*Math.sin(i*1.467)+r(-.093,.093)),p=q(a,r(.132,.178))
    const shoot=at(p,next)
    n.beam(last,shoot,i===1?.038:.019,0x53442b,T.bark,4,.016)
    last=shoot
    if(next<y+.29)continue
    const d=Math.min(span,r(.746,1.468)),c=scale(leaf,r(.739,1.231))
    tile.base.panel(p,u,next-.633,d,.95,c,T.ivy)
    const arm=q(x+span*r(-.234,.234),r(.178,.249))
    n.panel(arm,u,next-.668,d*.943,.985,c,T.leaf)
    if(i%2||i===count){
      const sprig=q(x+span*r(-.125,.125),r(.205,.263))
      bouquet(n,sprig,axis,next-.276,Math.min(.843,d*.938),c,bud,r,r()<.191?0:3)
    }
  }
  // Train a branch around a lintel, without obscuring the opening.
  const head=Math.min(y+2.899,top-.327)
  if(wall.store||end<head-.443||head<y+2.618)return
  const first=x>wall.len*.5?-1:1
  for(const step of [first,-first]){
    let prev=at(q(x,.112),head-.23)
    const length=Math.min(wall.len*.483,r(1.73,4.765))
    for(let j=1;j<=Math.ceil(length/.39);j++){
      const a=x+step*j*.39
      if(a<.223||a>wall.len-.223||wall.front&&Math.abs(a-wall.mid)<wall.dw/2+.422)break
      const crest=head+.073*Math.sin(j*1.28)+r(-.035,.035)
      const p=q(a,r(.124,.206)),tip=at(p,crest)
      n.beam(prev,tip,.017,0x433b2c,T.bark,4,.011)
      const c=scale(leaf,r(.772,1.22))
      tile.base.panel(p,u,crest-.28,.983,.721,c,T.ivy)
      if(j%2===0)bouquet(n,p,axis,crest-.079,.684,c,bud,r,2)
      prev=tip
    }
  }
}

// Terracotta pots and a soft border beneath a low casement. Leave the
// opening and the porch clear. Alternate the main foliage with short
// spires of delphinium or hollyhock above the wall flowers.
function footGarden(tile,wall,light,r,bloom){
  const {u,q,flip}=wall,{x,w}=light,leaf=r.pick(leaves)
  const axis=flip===1?u:[-u[0],-u[1]],n=tile.near,m=tile.base
  const p=q(x,.369),floor=tile.h(p)
  if(floor>light.base-.589)return
  const vase=r()<.346
  const d=vase?1:Math.max(2,Math.ceil(w/.436))
  if(vase){
    const pot=r.pick([0x98593c,0x885b47,0x876951,0x8b6556])
    m.pole(p,floor-.094,.443,.172,pot,T.clay,8,.251)
    n.pole(p,floor+.277,.075,.269,scale(pot,1.15),T.clay,8)
    n.pole(p,floor+.34,.021,.217,0x4d3825,T.gravel,8)
  }
  for(let j=0;j<d;j++){
    const a=x+((j+.5)/d-.5)*w*1.067
    const spot=q(a,vase?.36:r(.285,.419))
    const y=vase?floor+.279:tile.h(spot)-.043
    const h=vase?.384:r(.374,.728)
    const c=scale(leaf,r(.826,1.193))
    m.panel(spot,u,y,.806,h,c,T.leaf)
    m.panel(spot,normal(u),y,.676,h*.865,c,T.leaf)
    bouquet(n,spot,axis,y+h*.58,.621,c,bloom,r,j%2?3:2)
  }
}

// Pick an actual pier of solid wall, rather than projecting climbers
// over glass or choosing the position independently of the doorstep.
export function frontPlanting(tile,f,wall,finish){
  const {front,store,i,len,windows,mid,dw}=wall
  const r=random(hash(f.id+'/planting/'+i)),bloom=r.pick(roses)
  if(!front&&r()>.471)return
  const beds=[]
  let a=.382
  const openings=windows.filter(l=>!l.level).map(({x,w})=>({x,w:w+.27}))
  if(front)openings.push({x:mid,w:dw+.625})
  for(const {x,w} of openings.sort((a,b)=>a.x-b.x)){
    if(x-w*.5-a>.497)beds.push([a,x-w*.5])
    a=Math.max(a,x+w*.5)
  }
  if(len-.382-a>.497)beds.push([a,len-.382])
  const [bank,second]=beds.sort((a,b)=>b[1]-b[0]-a[1]+a[0])
  if(bank&&(store||r()<.897)){
    const base=(bank[0]+bank[1])*.5
    if(store&&front)hangingBasket(tile,wall,base,r,bloom)
    else stems(tile,wall,base,bank[1]-bank[0],r,bloom,r.pick(leaves))
    if(second&&front&&finish.pub)hangingBasket(tile,wall,(second[0]+second[1])*.5,r,bloom)
  }
  if(second&&front&&!store&&second[1]-second[0]>.697&&r()<.297)
    stems(tile,wall,(second[0]+second[1])*.5,second[1]-second[0],r,bloom,r.pick(leaves))
  if(!front||store&&!finish.pub)return
  const trays=r()<.51,roots=!store&&r()<.744
  for(const light of windows)if(!light.level&&light.w>1.042){
    if(trays&&r()<.704)windowBox(tile,wall,light,r,bloom)
    else if(roots&&Math.abs(light.x-mid)>dw/2+light.w*.5+.264)footGarden(tile,wall,light,r,bloom)
  }
}

export function borderPlants(tile,p,u,length,r,rich){
  const n=tile.near,m=tile.base
  const count=Math.max(2,Math.floor(length/.492))
  const leaf=r.pick(leaves),bloom=r.pick(roses),accent=r.pick([0x9b7db4,0xdeb23f,0xfbdcb9,0xf6e8d3])
  for(let i=0;i<count;i++){
    const spot=add(add(p,u,((i+.5)/count-.5)*length),normal(u),r(-.145,.145))
    const y=tile.h(spot)-.052,h=r(.367,.754)
    const c=scale(leaf,r(.863,1.153))
    m.panel(spot,u,y,.789,h,c,T.weeds)
    m.panel(spot,normal(u),y,.594,h*.93,scale(c,.9),T.weeds)
    bouquet(n,spot,dir(r(0,TAU)),y+h*.578,h*.89,c,i%5<3?bloom:accent,r,rich?3:1)
    if(rich&&i%4===0){
      for(let j=0;j<3;j++){
        const stalk=add(spot,u,r(-.17,.17)),k=y+r(.669,1.226)
        n.pole(stalk,y+.211,k-y-.222,.012,leaf,T.solid,3,.006)
        for(let b=0;b<4;b++){
          const a=dir(b*2.224)
          flower(n,add(stalk,a,.036),normal(a),k-b*.093,.047,accent,r)
        }
      }
    }
  }
}
