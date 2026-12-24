import {add,at,basis,dir,hash,normal,TAU,unit} from './geo.js'
import {socket} from './lamp-impact.js'
import {T} from './surfaces.js'
import {clearLamp} from './streetlights.js'
import {fieldGate} from './shire-field-gate.js'

const paint=0xa22018,scarlet=0xc63325,iron=0x252a29,green=0x234139
const ivory=0xe1dac5,gold=0xbc9551,oak=0x6b4831,sides=[-1,1]

// Use the real lamp break and relight data. The heavy socket, below the
// bending joint, remains even when a car takes out the cast-iron column.
function lantern(tile,f,p,u,y){
  const {base:m,near:n}=tile,lit=hash(f.id,tile.seed)%5<2
  m.pole(p,y-.127,socket+.127,.203,iron,T.metal,8,.156)
  const base=m.n,near=n.n
  m.pole(p,y+socket,.647,.149,green,T.metal,8,.103)
  m.pole(p,y+.78,2.604,.095,green,T.metal,8,.052)
  for(const h of [.216,.72,.861,3.181,3.339])n.pole(p,y+h,.061,h>2?.099:.146,iron,T.metal,8)
  n.pole(p,y+.815,.025,.115,gold,T.brass,8)
  n.beam(at(add(p,u,-.468),y+3.034),at(add(p,u,.468),y+3.034),.023,iron,T.metal,6)
  m.pole(p,y+3.341,.163,.059,iron,T.metal,4,.251)
  m.pole(p,y+3.503,.479,.231,lit?0xffcc7f:0xb3afa0,lit?T.light:T.glass,4,.333)
  m.pole(p,y+3.982,.039,.389,iron,T.metal,4)
  m.pole(p,y+4.019,.196,.396,green,T.metal,4,.049)
  n.pole(p,y+4.187,.124,.042,iron,T.metal,6,.022)
  for(let i=0;i<4;i++){
    const v=dir(i*TAU/4)
    n.beam(at(add(p,v,.238),y+3.483),at(add(p,v,.344),y+4.001),.024,green,T.metal,4)
  }
  const source=lit?{p,y:y+3.741,kind:'lamp'}:null
  if(source)tile.lights.push(source)
  tile.solid(p,p,y,4.25,null,.133)
  tile.solids.at(-1).lamp={base,n:m.n-base,near,m:n.n-near,u,source}
}

function wayfinding(tile,f,p,u,y){
  const m=tile.base,n=tile.near
  if(f.shire.kind==='nameboard'){
    // Give the panel a slight cant to face arriving traffic, keeping
    // both legs on the same verge as the surveyed centre.
    const v=normal(u),side=f.shire.side
    const d=unit(add(u,v,-.49*side)),inward=normal(d)
    const a=add(p,d,-1.018),b=add(p,d,1.018)
    if(![a,b].every(t=>clearLamp(t,tile.fs,f.id)))return
    for(const q of [a,b]){
      const ground=tile.h(q)-.203
      m.box(q,ground,.128,y-ground+1.573,.137,iron,T.metal,d)
      n.box(q,y+1.542,.157,.052,.16,ivory,T.enamel,d)
    }
    m.box(p,y+.615,2.218,.83,.136,iron,T.metal,d,true)
    for(const s of sides)tile.label(add(p,inward,s*.072),d,y+.661,2.14,.737,f.tags.name.toUpperCase(),
      ivory,s,{ink:iron,subtitle:'PLEASE DRIVE CAREFULLY'})
    tile.solid(a,b,y-.108,1.693,null,.099)
  }else{
    const q=basis(p,u)
    m.pole(p,y-.16,1.239,.096,iron,T.metal,8)
    m.pole(p,y+1.076,1.759,.093,ivory,T.enamel,8,.076)
    for(const h of [1.025,2.138,2.531,2.724])n.pole(p,y+h,.064,.112,iron,T.metal,8)
    m.pole(p,y+2.807,.075,.109,green,T.metal,8,.06)
    n.pole(p,y+2.88,.118,.052,gold,T.brass,6,.026)
    const d=1.463
    m.box(q(d*.5,0),y+2.173,d,.323,.081,ivory,T.enamel,u,true)
    for(const s of sides){
      const z=.043*s
      m.tri(at(q(d,z),y+2.173),at(q(d+.22,z),y+2.335),at(q(d,z),y+2.496),ivory,T.enamel)
      const title=f.tags.destination.toUpperCase()
      tile.label(q(d*.5+.06,z),u,y+2.194,d-.174,.277,title,ivory,s,{ink:iron})
    }
    tile.solid(p,p,y,2.993,null,.116)
  }
  tile.solids.at(-1).sign=f.id
}

function pillar(tile,p,u,y){
  const m=tile.base,n=tile.near,q=basis(p,u)
  m.pole(p,y-.176,.478,.321,iron,T.metal,12,.302)
  m.pole(p,y+.297,.875,.284,paint,T.enamel,12,.289)
  for(const [a,b,c,d] of [[.285,.073,.313,.29],[1.138,.057,.323,.323],[1.186,.056,.347,.35],[1.24,.083,.365,.203]])
    m.pole(p,y+a,b,c,scarlet,T.enamel,12,d)
  n.pole(p,y+1.31,.039,.204,paint,T.enamel,12,.048)
  n.box(q(0,-.284),y+.957,.386,.113,.072,paint,T.enamel,u)
  n.panel(q(0,-.326),u,y+.991,.356,.065,0x1e1714)
  n.box(q(0,-.303),y+1.055,.407,.045,.085,scarlet,T.enamel,u,true)
  n.box(q(0,-.272),y+.623,.238,.304,.067,iron,T.metal,u)
  tile.label(q(0,-.308),u,y+.666,.225,.227,'POST',ivory,-1,{ink:iron,subtitle:'COLLECTIONS'})
  n.panel(q(0,-.298),u,y+.451,.137,.102,gold,T.brass)
  tile.solid(p,p,y,1.35,null,.331)
}

function telephone(tile,p,u,y){
  const {base:m,near:n}=tile,q=basis(p,u),v=normal(u),h=y+2.198
  const low=Math.min(...sides.flatMap(s=>sides.map(d=>tile.h(q(s*.639,d*.639)))))-.14
  m.box(p,low,1.395,y+.051-low,1.395,0x837864,T.slab,u)
  for(const a of sides)for(const b of sides){
    const col=q(a*.59,b*.59)
    m.box(col,y,.115,2.259,.115,paint,T.enamel,u)
    n.box(col,y+.042,.149,.26,.149,scarlet,T.enamel,u)
  }
  // Three glazed walls and an open doorway towards the public path.
  // Independent transparent panes are appended after the room slots.
  for(const side of [0,1,2,3]){
    const d=[u,v,[-u[0],-u[1]],[-v[0],-v[1]]][side]
    const a=basis(p,d)
    m.box(a(0,-.589),h-.082,1.224,.271,.116,scarlet,T.enamel,d,true)
    tile.label(a(0,-.652),d,h-.043,1.057,.195,'TELEPHONE',ivory,-1,{ink:iron})
    if(!side)continue
    m.box(a(0,-.587),y+.039,1.147,.379,.084,paint,T.enamel,d)
    n.panel(a(0,-.631),d,y+.09,.938,.264,scarlet,T.enamel)
    if(side!==2){
      ;(tile.weatherGlass??=[]).push([a(0,-.587),d,y+.413,1.081,1.718,0xb6c6c2,T.stairGlass,1,1])
      for(const x of [-.349,.349])m.box(a(x,-.587),y+.409,.032,1.712,.075,paint,T.enamel,d)
      for(let k=0;k<=8;k++)n.box(a(0,-.588),y+.393+k*.213,1.147,.033,.07,scarlet,T.enamel,d)
    }else m.box(a(0,-.587),y+.399,1.189,1.727,.086,paint,T.enamel,d)
    tile.solid(a(-.617,-.588),a(.617,-.588),y,2.39,null,.067)
  }
  m.box(p,h+.178,1.398,.066,1.398,paint,T.enamel,u,true)
  // Curved cast-metal cap, stepped crown and a pair of rain grooves.
  for(let i=0;i<8;i++){
    const x=1.357*(i/8-.5),xx=x+1.357/8
    const point=(x,z)=>at(q(x,z),h+.402-.366*x*x)
    m.quad(point(x,-.671),point(x,.671),point(xx,.671),point(xx,-.671),scarlet,T.enamel)
    for(const z of [-.669,.669])m.quad(at(q(x,z),h+.232),point(x,z),point(xx,z),at(q(xx,z),h+.232),paint,T.enamel)
  }
  for(const z of [-.676,.676]){
    n.beam(at(q(-.127,z),h+.264),at(q(.127,z),h+.264),.017,gold,T.brass,4)
    for(const x of [-.104,0,.104])n.pole(q(x,z),h+.264,.069,.016,gold,T.brass,5,.029)
  }
  n.box(q(0,.427),y+1.03,.529,.691,.192,iron,T.metal,u,true)
  n.panel(q(.061,.322),u,y+1.443,.281,.185,0xe9d6b0,T.paper)
  const centre=at(q(.077,.311),y+1.28)
  n.beam(at(q(.077,.339),y+1.28),centre,.123,0x746950,T.metal,12,.119,true)
  for(let i=0;i<10;i++){
    const a=i*TAU/10,x=.077+.083*Math.cos(a),b=y+1.28+.083*Math.sin(a)
    n.beam(at(q(x,.31),b),at(q(x,.306),b),.016,iron,T.metal,5,.016,true)
  }
  n.pole(q(-.184,.278),y+1.167,.364,.039,iron,T.metal,6)
  for(const b of [1.184,1.523])n.beam(at(q(-.184,.24),y+b),at(q(-.184,.352),y+b),.059,iron,T.metal,7,.074,true)
  n.box(q(0,.391),y+.922,.879,.058,.327,oak,T.wood,u,true)
}

function board(tile,f,p,u,y){
  const q=basis(p,u),n=tile.near
  for(const s of sides){
    for(const x of [-.342,.342])n.beam(at(q(x,.286*s),y-.04),at(q(x,0),y+1.076),.043,oak,T.woodwork,4)
    const bottom=y+.201,top=y+1.017
    tile.base.quad(at(q(-.341,.231*s),bottom),at(q(.341,.231*s),bottom),
      at(q(.341,.019*s),top),at(q(-.341,.019*s),top),0x23312e,T.slab)
    const text=f.shire.trade==='cafe'?'Cream Tea':f.shire.trade==='bakery'?'Fresh Bread':
      hash(f.id,tile.seed)%2?'Sunday Roast':'Ploughman’s'
    tile.label(q(0,s*.232),u,bottom+.024,.586,.765,text,0x23312e,s,{chalk:true,rake:.199})
    for(const z of [.24,.999])n.box(q(0,s*(.241-.26*(z-.205))),y+z,.69,.047,.037,oak,T.woodwork,u)
    n.beam(at(q(-.341,s*.227),bottom),at(q(.341,s*.227),bottom),.024,oak,T.woodwork,4)
  }
  n.box(p,y+1.016,.783,.068,.109,oak,T.wood,u,true)
  tile.solid(q(-.342,0),q(.342,0),y,1.08,null,.169)
}

const streetItems=new Set(['lantern','fingerpost','nameboard'])
export function villageFixture(tile,f){
  const {kind,u}=f.shire,p=f.p[0]
  if(!tile.owns(p))return
  const y=tile.h(p)
  if(streetItems.has(kind)){
    if(!clearLamp(p,tile.fs,f.id))return
    if(kind==='lantern')lantern(tile,f,p,u,y)
    else wayfinding(tile,f,p,u,y)
  }else if(kind==='pillar')pillar(tile,p,u,y)
  else if(kind==='callbox')telephone(tile,p,u,y)
  else if(kind==='board')board(tile,f,p,u,y)
  else if(kind==='farmgate')fieldGate(tile,f)
}
